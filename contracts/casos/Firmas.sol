// SPDX-License-Identifier: MIT
pragma solidity =0.8.34;

/// @title Firmas
/// @notice Recupera quién firmó (firma estándar de mensajes de Ethereum) un resumen de 32 bytes.
library Firmas {
    error FirmaInvalida();

    function recuperar(bytes32 resumen, bytes calldata firma) internal pure returns (address) {
        if (firma.length != 65) revert FirmaInvalida();
        bytes32 r = bytes32(firma[0:32]);
        bytes32 s = bytes32(firma[32:64]);
        uint8 v = uint8(firma[64]);
        // Solo la mitad baja de la curva: evita que una firma tenga una segunda forma válida
        if (uint256(s) > 0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0) revert FirmaInvalida();
        bytes32 mensaje = keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32", resumen));
        address firmante = ecrecover(mensaje, v, r, s);
        if (firmante == address(0)) revert FirmaInvalida();
        return firmante;
    }
}
