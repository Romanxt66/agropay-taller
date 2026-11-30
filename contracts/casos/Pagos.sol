// SPDX-License-Identifier: MIT
pragma solidity =0.8.34;

/// @title Pagos
/// @notice Pagos en ETH por retiro: el contrato anota cuánto le debe a cada cuenta y cada una cobra lo suyo.
abstract contract Pagos {
    error MontoInvalido();
    error MontoIncorrecto(uint256 esperado, uint256 recibido);
    error SinSaldoPendiente();
    error FalloTransferencia();

    event PagoAbonado(address indexed cuenta, uint256 monto);
    event PagoRetirado(address indexed cuenta, uint256 monto);

    mapping(address => uint256) public saldoPendiente;

    function _abonar(address cuenta, uint256 monto) internal {
        if (monto == 0) return;
        saldoPendiente[cuenta] += monto;
        emit PagoAbonado(cuenta, monto);
    }

    /// @notice Orden revisar, actualizar, transferir: una llamada reentrante encuentra el saldo en cero.
    function retirar() external {
        uint256 monto = saldoPendiente[msg.sender];
        if (monto == 0) revert SinSaldoPendiente();
        saldoPendiente[msg.sender] = 0;
        (bool exito, ) = msg.sender.call{value: monto}("");
        if (!exito) revert FalloTransferencia();
        emit PagoRetirado(msg.sender, monto);
    }
}
