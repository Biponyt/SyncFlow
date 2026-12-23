// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {stdError} from "forge-std/StdError.sol";
import {SyncFlowSplitTestBase} from "./SyncFlowSplit.Base.t.sol";
import {SyncFlowSplit} from "../SyncFlowSplit.sol";

contract SyncFlowSplitFuzzTest is SyncFlowSplitTestBase {
    /// PROPERTY: for any valid split, each distinct recipient gets its amount,
    /// payer loses exactly the total, contract holds nothing, totalOf matches.
    function testFuzz_SplitPay_BalancesAndTotal(uint8 n, uint256 seed, bytes32 memo) public {
        uint256 count = bound(n, 1, 50);
        address[] memory r = new address[](count);
        uint256[] memory a = new uint256[](count);
        uint256 total;
        for (uint256 i = 0; i < count; ++i) {
            r[i] = address(uint160(0x10000 + i)); // distinct, nonzero
            a[i] = bound(uint256(keccak256(abi.encode(seed, i))), 1, FUNDS / 50);
            total += a[i];
        }
        assertEq(split.totalOf(a), total);

        uint256 payerBefore = usdc.balanceOf(payer);

        vm.expectEmit(true, true, false, true, address(split));
        emit SplitPaid(payer, 1, total, count, memo);
        vm.prank(payer);
        uint256 id = split.splitPay(r, a, memo);

        assertEq(id, 1);
        assertEq(usdc.balanceOf(payer), payerBefore - total);
        assertEq(usdc.balanceOf(address(split)), 0);
        uint256 received;
        for (uint256 i = 0; i < count; ++i) {
            assertEq(usdc.balanceOf(r[i]), a[i]);
            received += usdc.balanceOf(r[i]);
        }
        assertEq(received, total);
        assertEq(usdc.totalSupply(), FUNDS);
    }

    /// PROPERTY: totalOf of two values equals their sum, or reverts iff it overflows.
    function testFuzz_TotalOf_TwoValues(uint256 x, uint256 y) public {
        uint256[] memory a = new uint256[](2);
        a[0] = x;
        a[1] = y;
        unchecked {
            if (x + y < x) {
                vm.expectRevert(stdError.arithmeticError);
                split.totalOf(a);
                return;
            }
        }
        assertEq(split.totalOf(a), x + y);
    }

    /// PROPERTY: if payer's balance is below the total, nobody is paid and counter unchanged.
    function testFuzz_InsufficientBalance_Atomic(uint256 funds, uint256 amt0, uint256 amt1) public {
        amt0 = bound(amt0, 1, 1e12);
        amt1 = bound(amt1, 1, 1e12);
        funds = bound(funds, 0, amt0 + amt1 - 1);
        address fresh = makeAddr("fresh");
        usdc.mint(fresh, funds);
        vm.prank(fresh);
        usdc.approve(address(split), type(uint256).max);

        (address[] memory r, uint256[] memory a) = _arrs2(alice, amt0, bob, amt1);
        vm.prank(fresh);
        vm.expectRevert();
        split.splitPay(r, a, MEMO);

        assertEq(usdc.balanceOf(alice), 0);
        assertEq(usdc.balanceOf(bob), 0);
        assertEq(usdc.balanceOf(fresh), funds);
        assertEq(split.nextSplitId(), 1);
    }

    /// PROPERTY: any count above 50 reverts TooManyRecipients.
    function testFuzz_TooManyRecipients(uint256 n) public {
        n = bound(n, 51, 120);
        (address[] memory r, uint256[] memory a) = _many(n, 1);
        vm.prank(payer);
        vm.expectRevert(SyncFlowSplit.TooManyRecipients.selector);
        split.splitPay(r, a, MEMO);
    }
}
