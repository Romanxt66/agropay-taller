// SPDX-License-Identifier: MIT
pragma solidity =0.8.34;

import "./Pagos.sol";

/// @title CertificadoMiel
/// @notice La cooperativa registra el lote, el laboratorio dictamina y el comprador adquiere el certificado.
/// La cooperativa paga el análisis al registrar y el comprador paga el precio del certificado.
/// @dev Dentro de la cadena: dictamen, certificado, pagos y la huella del informe. El informe completo vive
/// fuera. Los umbrales son del ejercicio y no certifican la calidad de un alimento.
contract CertificadoMiel is Pagos {
    struct Lote {
        bool registrado;
        bool dictaminado;
        bool aprobado;
        uint8 incumplimientos; // bits: 1 humedad, 2 HMF, 4 delta de carbono
        bytes32 huellaInforme;
        address comprador;
        uint96 precio; // wei que paga el comprador
        bool cancelado;
    }

    uint16 public constant HUMEDAD_MAXIMA = 2000; // centésimas de %: 20,00 %
    uint16 public constant HMF_MAXIMO = 400; // décimas de mg/kg: 40,0
    int16 public constant DELTA_MAXIMO = -2450; // centésimas de por mil: -24,50
    uint256 public constant TARIFA_ANALISIS = 0.05 ether;

    address public immutable cooperativa;
    address public immutable laboratorio;
    address public immutable comprador;

    mapping(uint256 => Lote) public lotes;

    error DireccionInvalida();
    error SoloCooperativa(address llamador);
    error SoloLaboratorio(address llamador);
    error SoloComprador(address llamador);
    error LoteYaRegistrado(uint256 idLote);
    error LoteInexistente(uint256 idLote);
    error LoteYaDictaminado(uint256 idLote);
    error HuellaInvalida();
    error CertificadoNoAprobado(uint256 idLote);
    error CertificadoYaAdquirido(uint256 idLote);
    error AnalisisCancelado(uint256 idLote);

    event LoteRegistrado(uint256 indexed idLote);
    event DictamenEmitido(uint256 indexed idLote, bool aprobado, uint8 incumplimientos, bytes32 huellaInforme);
    event CertificadoAdquirido(uint256 indexed idLote, address indexed comprador);
    event AnalisisCanceladoPorCooperativa(uint256 indexed idLote);

    constructor(address cooperativa_, address laboratorio_, address comprador_) {
        if (cooperativa_ == address(0) || laboratorio_ == address(0) || comprador_ == address(0)) revert DireccionInvalida();
        cooperativa = cooperativa_;
        laboratorio = laboratorio_;
        comprador = comprador_;
    }

    /// @notice Registra el lote, fija su precio y deja en custodia la tarifa del análisis.
    function registrarLote(uint256 idLote, uint96 precio) external payable {
        if (msg.sender != cooperativa) revert SoloCooperativa(msg.sender);
        if (lotes[idLote].registrado) revert LoteYaRegistrado(idLote);
        if (precio == 0) revert MontoInvalido();
        if (msg.value != TARIFA_ANALISIS) revert MontoIncorrecto(TARIFA_ANALISIS, msg.value);
        lotes[idLote].registrado = true;
        lotes[idLote].precio = precio;
        emit LoteRegistrado(idLote);
    }

    /// @notice Si todavía no hay dictamen, la cooperativa puede cancelar y recuperar la tarifa.
    function cancelarAnalisis(uint256 idLote) external {
        if (msg.sender != cooperativa) revert SoloCooperativa(msg.sender);
        Lote storage lote = lotes[idLote];
        if (!lote.registrado) revert LoteInexistente(idLote);
        if (lote.dictaminado) revert LoteYaDictaminado(idLote);
        if (lote.cancelado) revert AnalisisCancelado(idLote);
        lote.cancelado = true;
        _abonar(cooperativa, TARIFA_ANALISIS);
        emit AnalisisCanceladoPorCooperativa(idLote);
    }

    /// @notice El contrato aplica las reglas; el laboratorio no puede escribir el dictamen a mano.
    function dictaminar(uint256 idLote, uint16 humedad, uint16 hmf, int16 delta, bytes32 huellaInforme) external {
        if (msg.sender != laboratorio) revert SoloLaboratorio(msg.sender);
        Lote storage lote = lotes[idLote];
        if (!lote.registrado) revert LoteInexistente(idLote);
        if (lote.dictaminado) revert LoteYaDictaminado(idLote);
        if (lote.cancelado) revert AnalisisCancelado(idLote);
        if (huellaInforme == bytes32(0)) revert HuellaInvalida();

        uint8 fallos = 0;
        if (humedad > HUMEDAD_MAXIMA) fallos |= 1;
        if (hmf > HMF_MAXIMO) fallos |= 2;
        if (delta > DELTA_MAXIMO) fallos |= 4;

        lote.dictaminado = true;
        lote.aprobado = fallos == 0;
        lote.incumplimientos = fallos;
        lote.huellaInforme = huellaInforme;
        // La tarifa se paga por el trabajo hecho, apruebe o no
        _abonar(laboratorio, TARIFA_ANALISIS);
        emit DictamenEmitido(idLote, fallos == 0, fallos, huellaInforme);
    }

    function adquirir(uint256 idLote) external payable {
        if (msg.sender != comprador) revert SoloComprador(msg.sender);
        Lote storage lote = lotes[idLote];
        if (!lote.registrado) revert LoteInexistente(idLote);
        if (!lote.aprobado) revert CertificadoNoAprobado(idLote);
        if (lote.comprador != address(0)) revert CertificadoYaAdquirido(idLote);
        if (msg.value != lote.precio) revert MontoIncorrecto(lote.precio, msg.value);
        lote.comprador = msg.sender;
        _abonar(cooperativa, msg.value);
        emit CertificadoAdquirido(idLote, msg.sender);
    }

    /// @notice Comprueba que un informe guardado fuera es el mismo que respaldó el dictamen.
    function verificarInforme(uint256 idLote, bytes32 huella) external view returns (bool) {
        return lotes[idLote].dictaminado && lotes[idLote].huellaInforme == huella;
    }
}
