// SPDX-License-Identifier: MIT
pragma solidity =0.8.34;

import "./Firmas.sol";
import "./Pagos.sol";

/// @title CadenaFrio
/// @notice Estado de lotes refrigerados entre laboratorio, transportista y hospital. Una lectura firmada
/// por la sonda fuera de 2 a 8 grados deja el lote en cuarentena y ya no puede salir.
/// El hospital deja el pago en custodia antes del despacho: al recibir cobran laboratorio y transportista;
/// si el lote cae en cuarentena, el pago vuelve al hospital.
/// @dev Dentro de la cadena: estado del lote, lecturas firmadas y pagos. El historial detallado, los reportes y las
/// alertas viven fuera. No sustituye la vigilancia sanitaria ni prueba que la sonda estuviera bien ubicada.
contract CadenaFrio is Pagos {
    enum Estado { Inexistente, EnLaboratorio, EnTransito, Recibido, Cuarentena }

    enum Pago { Pendiente, EnCustodia, Liberado, Reembolsado }

    struct Lote {
        Estado estado;
        uint32 lecturas;
        int16 ultimaTemperatura; // décimas de grado Celsius
        Pago pago;
        uint96 precio; // wei para el laboratorio
        uint96 flete; // wei para el transportista
    }

    int16 public constant TEMPERATURA_MINIMA = 20; // 2,0 grados
    int16 public constant TEMPERATURA_MAXIMA = 80; // 8,0 grados

    address public immutable laboratorio;
    address public immutable transportista;
    address public immutable hospital;
    address public immutable sonda;

    mapping(uint256 => Lote) public lotes;

    error DireccionInvalida();
    error SoloLaboratorio(address llamador);
    error SoloTransportista(address llamador);
    error SoloHospital(address llamador);
    error LoteYaRegistrado(uint256 idLote);
    error LoteInexistente(uint256 idLote);
    error LoteEnCuarentena(uint256 idLote);
    error EstadoInvalido(Estado actual);
    error SecuenciaInvalida(uint32 esperada, uint32 recibida);
    error SinLecturas(uint256 idLote);
    error FirmaNoEsDeLaSonda(address firmante);
    error PagoPendiente(uint256 idLote);
    error LoteYaPagado(uint256 idLote);

    event LoteRegistrado(uint256 indexed idLote);
    event LecturaRegistrada(uint256 indexed idLote, int16 temperatura, uint32 secuencia);
    event CuarentenaActivada(uint256 indexed idLote, int16 temperatura);
    event LoteDespachado(uint256 indexed idLote);
    event LoteRecibido(uint256 indexed idLote);
    event PagoEnCustodia(uint256 indexed idLote, uint256 monto);
    event PagoReembolsado(uint256 indexed idLote, uint256 monto);

    constructor(address laboratorio_, address transportista_, address hospital_, address sonda_) {
        if (laboratorio_ == address(0) || transportista_ == address(0) || hospital_ == address(0) || sonda_ == address(0)) {
            revert DireccionInvalida();
        }
        laboratorio = laboratorio_;
        transportista = transportista_;
        hospital = hospital_;
        sonda = sonda_;
    }

    function registrarLote(uint256 idLote, uint96 precio, uint96 flete) external {
        if (msg.sender != laboratorio) revert SoloLaboratorio(msg.sender);
        if (lotes[idLote].estado != Estado.Inexistente) revert LoteYaRegistrado(idLote);
        if (precio == 0 || flete == 0) revert MontoInvalido();
        lotes[idLote].estado = Estado.EnLaboratorio;
        lotes[idLote].precio = precio;
        lotes[idLote].flete = flete;
        emit LoteRegistrado(idLote);
    }

    /// @notice El hospital deja en custodia el precio más el flete, exactos.
    function pagar(uint256 idLote) external payable {
        if (msg.sender != hospital) revert SoloHospital(msg.sender);
        Lote storage lote = lotes[idLote];
        _exigirEstado(idLote, lote.estado, Estado.EnLaboratorio);
        if (lote.pago != Pago.Pendiente) revert LoteYaPagado(idLote);
        uint256 total = uint256(lote.precio) + lote.flete;
        if (msg.value != total) revert MontoIncorrecto(total, msg.value);
        lote.pago = Pago.EnCustodia;
        emit PagoEnCustodia(idLote, total);
    }

    /// @notice Resumen que firma la sonda. Incluye contrato y red: una firma no sirve en otro despliegue.
    function resumenLectura(uint256 idLote, int16 temperatura, uint32 secuencia) public view returns (bytes32) {
        return keccak256(abi.encode(address(this), block.chainid, idLote, temperatura, secuencia));
    }

    /// @notice Cualquiera puede entregar la lectura; vale por la firma de la sonda, no por quién la envía.
    function registrarLectura(uint256 idLote, int16 temperatura, uint32 secuencia, bytes calldata firma) external {
        Lote storage lote = lotes[idLote];
        if (lote.estado == Estado.Inexistente) revert LoteInexistente(idLote);
        if (lote.estado == Estado.Recibido) revert EstadoInvalido(lote.estado);
        // La secuencia exacta impide repetir o saltar lecturas
        if (secuencia != lote.lecturas + 1) revert SecuenciaInvalida(lote.lecturas + 1, secuencia);
        address firmante = Firmas.recuperar(resumenLectura(idLote, temperatura, secuencia), firma);
        if (firmante != sonda) revert FirmaNoEsDeLaSonda(firmante);

        lote.lecturas = secuencia;
        lote.ultimaTemperatura = temperatura;
        emit LecturaRegistrada(idLote, temperatura, secuencia);

        bool fueraDeRango = temperatura < TEMPERATURA_MINIMA || temperatura > TEMPERATURA_MAXIMA;
        if (fueraDeRango && lote.estado != Estado.Cuarentena) {
            lote.estado = Estado.Cuarentena; // sin retorno: una buena lectura posterior no la levanta
            emit CuarentenaActivada(idLote, temperatura);
            if (lote.pago == Pago.EnCustodia) {
                uint256 total = uint256(lote.precio) + lote.flete;
                lote.pago = Pago.Reembolsado;
                _abonar(hospital, total);
                emit PagoReembolsado(idLote, total);
            }
        }
    }

    function despachar(uint256 idLote) external {
        if (msg.sender != transportista) revert SoloTransportista(msg.sender);
        Lote storage lote = lotes[idLote];
        _exigirEstado(idLote, lote.estado, Estado.EnLaboratorio);
        if (lote.lecturas == 0) revert SinLecturas(idLote);
        if (lote.pago != Pago.EnCustodia) revert PagoPendiente(idLote);
        lote.estado = Estado.EnTransito;
        emit LoteDespachado(idLote);
    }

    function recibir(uint256 idLote) external {
        if (msg.sender != hospital) revert SoloHospital(msg.sender);
        Lote storage lote = lotes[idLote];
        _exigirEstado(idLote, lote.estado, Estado.EnTransito);
        lote.estado = Estado.Recibido;
        lote.pago = Pago.Liberado;
        _abonar(laboratorio, lote.precio);
        _abonar(transportista, lote.flete);
        emit LoteRecibido(idLote);
    }

    function _exigirEstado(uint256 idLote, Estado actual, Estado requerido) private pure {
        if (actual == Estado.Inexistente) revert LoteInexistente(idLote);
        if (actual == Estado.Cuarentena) revert LoteEnCuarentena(idLote);
        if (actual != requerido) revert EstadoInvalido(actual);
    }
}
