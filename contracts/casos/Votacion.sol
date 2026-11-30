// SPDX-License-Identifier: MIT
pragma solidity =0.8.34;

import "./Firmas.sol";
import "./Pagos.sol";

/// @title Votacion
/// @notice Vota quien prueba pertenecer al grupo (prueba de Merkle y firma), una sola vez por proceso.
/// El organizador paga en ETH a quien entrega cada voto; quien vota no paga ni recibe nada.
/// @dev Dentro de la cadena: prueba verificada, marca contra repetición, conteo y pagos. El censo y los datos
/// personales viven fuera. NO es de conocimiento cero ni secreto frente a quien conoce las llaves del censo,
/// y no resuelve la coerción ni todos los requisitos de una elección pública.
contract Votacion is Pagos {
    struct Proceso {
        bytes32 raiz;
        uint8 opciones;
        bool abierto;
        uint32 votos;
        uint128 presupuesto; // wei disponibles para pagar entregas
    }

    uint256 private constant PRUEBA_MAXIMA = 32;
    uint128 public constant RECOMPENSA = 0.001 ether; // por cada voto entregado y contado

    address public immutable organizador;

    mapping(uint256 => Proceso) public procesos;
    mapping(uint256 => mapping(uint8 => uint32)) public conteo;
    mapping(bytes32 => bool) public marcaUsada;

    error DireccionInvalida();
    error SoloOrganizador(address llamador);
    error ProcesoYaExiste(uint256 idProceso);
    error ProcesoInexistente(uint256 idProceso);
    error ProcesoCerrado(uint256 idProceso);
    error RaizInvalida();
    error OpcionesInvalidas();
    error OpcionInvalida(uint8 opcion);
    error NoPerteneceAlGrupo();
    error YaVoto(bytes32 marca);
    error SinPresupuesto(uint256 idProceso);

    event ProcesoCreado(uint256 indexed idProceso, bytes32 raiz, uint8 opciones);
    event VotoContado(uint256 indexed idProceso, bytes32 indexed marca, uint8 opcion);
    event ProcesoCerradoPorOrganizador(uint256 indexed idProceso, uint32 votos);
    event ProcesoFinanciado(uint256 indexed idProceso, uint256 monto);

    constructor(address organizador_) {
        if (organizador_ == address(0)) revert DireccionInvalida();
        organizador = organizador_;
    }

    function crearProceso(uint256 idProceso, bytes32 raiz, uint8 opciones) external payable {
        if (msg.sender != organizador) revert SoloOrganizador(msg.sender);
        if (procesos[idProceso].raiz != bytes32(0)) revert ProcesoYaExiste(idProceso);
        if (raiz == bytes32(0)) revert RaizInvalida();
        if (opciones < 2 || opciones > 10) revert OpcionesInvalidas();
        if (msg.value < RECOMPENSA) revert MontoIncorrecto(RECOMPENSA, msg.value);
        procesos[idProceso] = Proceso(raiz, opciones, true, 0, uint128(msg.value));
        emit ProcesoCreado(idProceso, raiz, opciones);
        emit ProcesoFinanciado(idProceso, msg.value);
    }

    function financiar(uint256 idProceso) external payable {
        if (msg.sender != organizador) revert SoloOrganizador(msg.sender);
        Proceso storage proceso = procesos[idProceso];
        if (proceso.raiz == bytes32(0)) revert ProcesoInexistente(idProceso);
        if (!proceso.abierto) revert ProcesoCerrado(idProceso);
        if (msg.value == 0) revert MontoInvalido();
        proceso.presupuesto += uint128(msg.value);
        emit ProcesoFinanciado(idProceso, msg.value);
    }

    /// @notice Resumen que firma la persona votante: atado al contrato, la red, el proceso y la opción.
    function resumenVoto(uint256 idProceso, uint8 opcion) public view returns (bytes32) {
        return keccak256(abi.encode(address(this), block.chainid, idProceso, opcion));
    }

    /// @notice Cualquiera puede entregar el voto; vale por la firma y la prueba de pertenencia.
    function votar(uint256 idProceso, uint8 opcion, bytes32[] calldata prueba, bytes calldata firma) external {
        Proceso storage proceso = procesos[idProceso];
        if (proceso.raiz == bytes32(0)) revert ProcesoInexistente(idProceso);
        if (!proceso.abierto) revert ProcesoCerrado(idProceso);
        if (opcion >= proceso.opciones) revert OpcionInvalida(opcion);

        address votante = Firmas.recuperar(resumenVoto(idProceso, opcion), firma);
        if (!_pertenece(prueba, proceso.raiz, votante)) revert NoPerteneceAlGrupo();

        bytes32 marca = keccak256(abi.encode(idProceso, votante));
        if (marcaUsada[marca]) revert YaVoto(marca);

        if (proceso.presupuesto < RECOMPENSA) revert SinPresupuesto(idProceso);

        marcaUsada[marca] = true;
        proceso.presupuesto -= RECOMPENSA;
        _abonar(msg.sender, RECOMPENSA);
        conteo[idProceso][opcion] += 1;
        proceso.votos += 1;
        emit VotoContado(idProceso, marca, opcion);
    }

    function cerrar(uint256 idProceso) external {
        if (msg.sender != organizador) revert SoloOrganizador(msg.sender);
        Proceso storage proceso = procesos[idProceso];
        if (proceso.raiz == bytes32(0)) revert ProcesoInexistente(idProceso);
        if (!proceso.abierto) revert ProcesoCerrado(idProceso);
        proceso.abierto = false;
        uint256 sobrante = proceso.presupuesto;
        proceso.presupuesto = 0;
        _abonar(organizador, sobrante);
        emit ProcesoCerradoPorOrganizador(idProceso, proceso.votos);
    }

    /// @notice Conteo por opción, visible para cualquier observador.
    function resultados(uint256 idProceso) external view returns (uint32[] memory totales) {
        totales = new uint32[](procesos[idProceso].opciones);
        for (uint8 i = 0; i < totales.length; i++) totales[i] = conteo[idProceso][i];
    }

    function _pertenece(bytes32[] calldata prueba, bytes32 raiz, address votante) private pure returns (bool) {
        if (prueba.length > PRUEBA_MAXIMA) return false;
        // Doble hash en la hoja: un nodo intermedio no puede hacerse pasar por hoja
        bytes32 nodo = keccak256(bytes.concat(keccak256(abi.encode(votante))));
        for (uint256 i = 0; i < prueba.length; i++) {
            bytes32 otro = prueba[i];
            nodo = nodo < otro ? keccak256(bytes.concat(nodo, otro)) : keccak256(bytes.concat(otro, nodo));
        }
        return nodo == raiz;
    }
}
