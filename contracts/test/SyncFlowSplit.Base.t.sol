// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {SyncFlowSplit} from "../SyncFlowSplit.sol";
import {MockERC20} from "../test-helpers/MockERC20.sol";

abstract contract SyncFlowSplitTestBase is Test {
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

    SyncFlowSplit internal split;
    MockERC20 internal usdc;

    address internal payer = makeAddr("payer");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");

    uint256 internal constant FUNDS = 1_000_000e6;
    bytes32 internal constant MEMO = bytes32("invoice-1");

    function setUp() public virtual {
        usdc = new MockERC20("Mock USDC", "mUSDC", 6);
        split = new SyncFlowSplit(address(usdc));
        usdc.mint(payer, FUNDS);
        vm.prank(payer);
        usdc.approve(address(split), type(uint256).max);
    }

    function _arrs2(address r0, uint256 a0, address r1, uint256 a1)
        internal
        pure
        returns (address[] memory r, uint256[] memory a)
    {
        r = new address[](2);
        a = new uint256[](2);
        r[0] = r0;
        r[1] = r1;
        a[0] = a0;
        a[1] = a1;
    }

    /// @dev n distinct recipients (addresses 0x1000+i), each paid `amt`.
    function _many(uint256 n, uint256 amt)
        internal
        pure
        returns (address[] memory r, uint256[] memory a)
    {
        r = new address[](n);
        a = new uint256[](n);
        for (uint256 i = 0; i < n; ++i) {
            r[i] = address(uint160(0x1000 + i));
            a[i] = amt;
        }
    }
}
