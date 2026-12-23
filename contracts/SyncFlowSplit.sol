// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title SyncFlowSplit
/// @notice Atomic, direct payer-to-recipient USDC split payments for SyncFlow.
/// @dev Uses the ERC-20 interface, not native gas payments. No custody or admin functions.
contract SyncFlowSplit is ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant MAX_RECIPIENTS = 50;
    IERC20 public immutable usdc;
    uint256 public nextSplitId = 1;

    error ZeroUSDCAddress();
    error ArrayLengthMismatch();
    error EmptyRecipients();
    error TooManyRecipients();
    error ZeroRecipient(uint256 index);
    error SelfRecipient(uint256 index);
    error ZeroAmount(uint256 index);

    event SplitPaid(
        address indexed payer,
        uint256 indexed splitId,
        uint256 total,
        uint256 recipientCount,
        bytes32 memo
    );

    event SplitTransfer(
        uint256 indexed splitId,
        address indexed payer,
        address indexed recipient,
        uint256 amount
    );

    /// @param usdc_ USDC ERC-20 address; on Arc Testnet, 0x3600000000000000000000000000000000000000.
    constructor(address usdc_) {
        if (usdc_ == address(0)) revert ZeroUSDCAddress();
        usdc = IERC20(usdc_);
    }

    /// @notice Pays each recipient directly from the caller's approved USDC balance.
    /// @dev All validation and sums precede transfers; any failure reverts the entire split.
    /// @param recipients Between 1 and 50 nonzero recipients, excluding this contract.
    /// @param amounts Positive amounts in USDC base units (6 decimals on Arc Testnet).
    /// @param memo Application-defined reference recorded in the summary event.
    /// @return splitId The unique identifier assigned to this successful split.
    function splitPay(
        address[] calldata recipients,
        uint256[] calldata amounts,
        bytes32 memo
    ) external nonReentrant returns (uint256 splitId) {
        uint256 count = recipients.length;
        if (count != amounts.length) revert ArrayLengthMismatch();
        if (count == 0) revert EmptyRecipients();
        if (count > MAX_RECIPIENTS) revert TooManyRecipients();

        uint256 total;
        for (uint256 i = 0; i < count; ++i) {
            if (recipients[i] == address(0)) revert ZeroRecipient(i);
            if (recipients[i] == address(this)) revert SelfRecipient(i);
            if (amounts[i] == 0) revert ZeroAmount(i);
            total += amounts[i];
        }

        splitId = nextSplitId;
        nextSplitId = splitId + 1;

        for (uint256 i = 0; i < count; ++i) {
            usdc.safeTransferFrom(msg.sender, recipients[i], amounts[i]);
            emit SplitTransfer(splitId, msg.sender, recipients[i], amounts[i]);
        }

        emit SplitPaid(msg.sender, splitId, total, count, memo);
    }

    /// @notice Sums amounts in token base units using checked arithmetic.
    /// @param amounts Amounts to sum; an empty array returns zero.
    /// @return total The sum of all supplied amounts.
    function totalOf(uint256[] calldata amounts) external pure returns (uint256 total) {
        for (uint256 i = 0; i < amounts.length; ++i) {
            total += amounts[i];
        }
    }
}
