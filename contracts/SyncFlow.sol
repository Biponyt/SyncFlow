// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title SyncFlow
/// @notice Forwards native USDC on Arc Testnet; amounts use 18 decimals.
/// @dev Successful payments retain no funds. Forced native transfers cannot be prevented.
contract SyncFlow is ReentrancyGuard {
    /// @notice The recipient cannot be the zero address.
    error ZeroAddress();

    /// @notice Payments must include a nonzero amount.
    error ZeroAmount();

    /// @notice The contract cannot be its own recipient.
    error InvalidRecipient();

    /// @notice The recipient's native transfer failed.
    error TransferFailed();

    /// @notice The memo exceeds 140 bytes.
    error MemoTooLong();

    /// @notice Records a successful native USDC payment.
    /// @param from The payer.
    /// @param to The recipient.
    /// @param amount Native USDC paid, in 18-decimal base units.
    /// @param timestamp The block timestamp.
    /// @param memo The payment memo, empty for sendFunds.
    event Transfer(
        address indexed from,
        address indexed to,
        uint256 amount,
        uint256 timestamp,
        string memo
    );

    /// @notice Forwards the attached native USDC with an empty memo.
    /// @param to The payment recipient.
    function sendFunds(address to) external payable nonReentrant {
        _sendFunds(to, "");
    }

    /// @notice Forwards the attached native USDC with a memo of at most 140 bytes.
    /// @param to The payment recipient.
    /// @param memo The payment memo, measured in bytes rather than characters.
    function sendFundsWithMemo(address to, string calldata memo) external payable nonReentrant {
        if (bytes(memo).length > 140) revert MemoTooLong();
        _sendFunds(to, memo);
    }

    /// @dev Shared forwarding logic; reached only through nonReentrant entry points.
    function _sendFunds(address to, string memory memo) private {
        if (to == address(0)) revert ZeroAddress();
        if (msg.value == 0) revert ZeroAmount();
        if (to == address(this)) revert InvalidRecipient();

        emit Transfer(msg.sender, to, msg.value, block.timestamp, memo);

        (bool success, ) = payable(to).call{value: msg.value}("");
        if (!success) revert TransferFailed();
    }
}
