// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {stdError} from "forge-std/StdError.sol";
import {SyncFlowSplitTestBase} from "./SyncFlowSplit.Base.t.sol";
import {SyncFlowSplit} from "../SyncFlowSplit.sol";

contract SyncFlowSplitHappyTest is SyncFlowSplitTestBase {
    function test_Constructor_StoresUsdcAndDefaults() public view {
        assertEq(address(split.usdc()), address(usdc));
        assertEq(split.nextSplitId(), 1);
        assertEq(split.MAX_RECIPIENTS(), 50);
    }

    function test_Constructor_RevertsOnZeroAddress() public {
        vm.expectRevert(SyncFlowSplit.ZeroUSDCAddress.selector);
        new SyncFlowSplit(address(0));
    }

    function test_SplitPay_MultipleRecipientsMovesBalances() public {
        address[] memory r = new address[](3);
        uint256[] memory a = new uint256[](3);
        r[0] = alice; a[0] = 10e6;
        r[1] = bob; a[1] = 20e6;
        r[2] = carol; a[2] = 30e6;

        vm.prank(payer);
        uint256 id = split.splitPay(r, a, MEMO);

        assertEq(id, 1);
        assertEq(usdc.balanceOf(alice), 10e6);
        assertEq(usdc.balanceOf(bob), 20e6);
        assertEq(usdc.balanceOf(carol), 30e6);
        assertEq(usdc.balanceOf(payer), FUNDS - 60e6);
        assertEq(usdc.balanceOf(address(split)), 0);
        assertEq(split.nextSplitId(), 2);
    }

    function test_SplitPay_EmitsTransferEventsThenPaid() public {
        (address[] memory r, uint256[] memory a) = _arrs2(alice, 5e6, bob, 7e6);

        vm.expectEmit(true, true, true, true, address(split));
        emit SplitTransfer(1, payer, alice, 5e6);
        vm.expectEmit(true, true, true, true, address(split));
        emit SplitTransfer(1, payer, bob, 7e6);
        vm.expectEmit(true, true, false, true, address(split));
        emit SplitPaid(payer, 1, 12e6, 2, MEMO);

        vm.prank(payer);
        split.splitPay(r, a, MEMO);
    }

    function test_SplitPay_SplitIdIncrementsFromOne() public {
        (address[] memory r, uint256[] memory a) = _arrs2(alice, 1e6, bob, 1e6);
        for (uint256 i = 1; i <= 4; ++i) {
            vm.expectEmit(true, true, false, true, address(split));
            emit SplitPaid(payer, i, 2e6, 2, MEMO);
            vm.prank(payer);
            uint256 id = split.splitPay(r, a, MEMO);
            assertEq(id, i);
            assertEq(split.nextSplitId(), i + 1);
        }
        assertEq(usdc.balanceOf(alice), 4e6);
    }

    function test_SplitPay_SingleRecipient() public {
        address[] memory r = new address[](1);
        uint256[] memory a = new uint256[](1);
        r[0] = alice;
        a[0] = 1;
        vm.prank(payer);
        split.splitPay(r, a, bytes32(0));
        assertEq(usdc.balanceOf(alice), 1);
    }

    function test_SplitPay_MaxRecipientsAllowed() public {
        (address[] memory r, uint256[] memory a) = _many(50, 1e6);
        vm.prank(payer);
        split.splitPay(r, a, MEMO);
        assertEq(usdc.balanceOf(payer), FUNDS - 50e6);
        assertEq(usdc.balanceOf(address(uint160(0x1000))), 1e6);
        assertEq(usdc.balanceOf(address(uint160(0x1000 + 49))), 1e6);
    }

    function test_SplitPay_DuplicateRecipientsAccumulate() public {
        (address[] memory r, uint256[] memory a) = _arrs2(alice, 3e6, alice, 4e6);
        vm.prank(payer);
        split.splitPay(r, a, MEMO);
        assertEq(usdc.balanceOf(alice), 7e6);
    }

    function test_SplitPay_PayerCanBeRecipient() public {
        (address[] memory r, uint256[] memory a) = _arrs2(payer, 3e6, alice, 4e6);
        vm.prank(payer);
        split.splitPay(r, a, MEMO);
        assertEq(usdc.balanceOf(payer), FUNDS - 4e6);
        assertEq(usdc.balanceOf(alice), 4e6);
    }

    function test_SplitPay_DifferentPayersSharedCounter() public {
        usdc.mint(bob, 10e6);
        vm.prank(bob);
        usdc.approve(address(split), 10e6);
        (address[] memory r, uint256[] memory a) = _arrs2(alice, 1e6, carol, 1e6);

        vm.prank(payer);
        assertEq(split.splitPay(r, a, MEMO), 1);
        vm.prank(bob);
        assertEq(split.splitPay(r, a, MEMO), 2);
    }

    function test_SplitPay_ExactAllowanceAndBalance() public {
        address fresh = makeAddr("fresh");
        usdc.mint(fresh, 5e6);
        vm.prank(fresh);
        usdc.approve(address(split), 5e6);
        (address[] memory r, uint256[] memory a) = _arrs2(alice, 2e6, bob, 3e6);
        vm.prank(fresh);
        split.splitPay(r, a, MEMO);
        assertEq(usdc.balanceOf(fresh), 0);
        assertEq(usdc.allowance(fresh, address(split)), 0);
    }

    function test_TotalOf_SumsAmounts() public view {
        uint256[] memory a = new uint256[](3);
        a[0] = 1; a[1] = 2e6; a[2] = 3e6;
        assertEq(split.totalOf(a), 5e6 + 1);
    }

    function test_TotalOf_EmptyIsZero() public view {
        uint256[] memory a = new uint256[](0);
        assertEq(split.totalOf(a), 0);
    }

    function test_TotalOf_RevertsOnOverflow() public {
        uint256[] memory a = new uint256[](2);
        a[0] = type(uint256).max;
        a[1] = 1;
        vm.expectRevert(stdError.arithmeticError);
        split.totalOf(a);
    }
}
