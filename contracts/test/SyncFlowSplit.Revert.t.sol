// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {stdError} from "forge-std/StdError.sol";
import {SyncFlowSplitTestBase} from "./SyncFlowSplit.Base.t.sol";
import {SyncFlowSplit} from "../SyncFlowSplit.sol";
import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ReentrantERC20} from "../test-helpers/ReentrantERC20.sol";

contract SyncFlowSplitRevertTest is SyncFlowSplitTestBase {
    function test_Revert_LengthMismatch() public {
        address[] memory r = new address[](2);
        uint256[] memory a = new uint256[](1);
        r[0] = alice; r[1] = bob; a[0] = 1;
        vm.prank(payer);
        vm.expectRevert(SyncFlowSplit.ArrayLengthMismatch.selector);
        split.splitPay(r, a, MEMO);
    }

    function test_Revert_LengthMismatchRecipientsEmptyAmountsNot() public {
        address[] memory r = new address[](0);
        uint256[] memory a = new uint256[](1);
        a[0] = 1;
        vm.prank(payer);
        vm.expectRevert(SyncFlowSplit.ArrayLengthMismatch.selector);
        split.splitPay(r, a, MEMO);
    }

    function test_Revert_Empty() public {
        address[] memory r = new address[](0);
        uint256[] memory a = new uint256[](0);
        vm.prank(payer);
        vm.expectRevert(SyncFlowSplit.EmptyRecipients.selector);
        split.splitPay(r, a, MEMO);
    }

    function test_Revert_TooManyRecipients() public {
        (address[] memory r, uint256[] memory a) = _many(51, 1e6);
        vm.prank(payer);
        vm.expectRevert(SyncFlowSplit.TooManyRecipients.selector);
        split.splitPay(r, a, MEMO);
    }

    function test_Revert_ZeroRecipientReportsIndex() public {
        (address[] memory r, uint256[] memory a) = _arrs2(alice, 1e6, address(0), 1e6);
        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(SyncFlowSplit.ZeroRecipient.selector, 1));
        split.splitPay(r, a, MEMO);
        assertEq(usdc.balanceOf(alice), 0);
    }

    function test_Revert_SelfRecipientReportsIndex() public {
        (address[] memory r, uint256[] memory a) = _arrs2(alice, 1e6, address(split), 1e6);
        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(SyncFlowSplit.SelfRecipient.selector, 1));
        split.splitPay(r, a, MEMO);
        assertEq(usdc.balanceOf(alice), 0);
    }

    function test_Revert_ZeroAmountReportsIndex() public {
        (address[] memory r, uint256[] memory a) = _arrs2(alice, 1e6, bob, 0);
        vm.prank(payer);
        vm.expectRevert(abi.encodeWithSelector(SyncFlowSplit.ZeroAmount.selector, 1));
        split.splitPay(r, a, MEMO);
        assertEq(usdc.balanceOf(alice), 0);
    }

    function test_Revert_TotalOverflow() public {
        (address[] memory r, uint256[] memory a) = _arrs2(alice, type(uint256).max, bob, 1);
        vm.prank(payer);
        vm.expectRevert(stdError.arithmeticError);
        split.splitPay(r, a, MEMO);
        assertEq(split.nextSplitId(), 1);
    }

    function test_Revert_NoAllowance_NoPartialTransfers() public {
        address fresh = makeAddr("fresh");
        usdc.mint(fresh, 100e6);
        (address[] memory r, uint256[] memory a) = _arrs2(alice, 1e6, bob, 1e6);
        vm.prank(fresh);
        vm.expectRevert(
            abi.encodeWithSelector(
                IERC20Errors.ERC20InsufficientAllowance.selector, address(split), 0, 1e6
            )
        );
        split.splitPay(r, a, MEMO);
        assertEq(usdc.balanceOf(alice), 0);
        assertEq(usdc.balanceOf(fresh), 100e6);
        assertEq(split.nextSplitId(), 1);
    }

    function test_Revert_PartialAllowance_AtomicNoPartialTransfers() public {
        address fresh = makeAddr("fresh");
        usdc.mint(fresh, 100e6);
        vm.prank(fresh);
        usdc.approve(address(split), 25e6); // covers first two of three
        address[] memory r = new address[](3);
        uint256[] memory a = new uint256[](3);
        r[0] = alice; a[0] = 10e6;
        r[1] = bob; a[1] = 10e6;
        r[2] = carol; a[2] = 10e6;

        vm.prank(fresh);
        vm.expectRevert(
            abi.encodeWithSelector(
                IERC20Errors.ERC20InsufficientAllowance.selector, address(split), 5e6, 10e6
            )
        );
        split.splitPay(r, a, MEMO);

        assertEq(usdc.balanceOf(alice), 0);
        assertEq(usdc.balanceOf(bob), 0);
        assertEq(usdc.balanceOf(carol), 0);
        assertEq(usdc.balanceOf(fresh), 100e6);
        assertEq(usdc.allowance(fresh, address(split)), 25e6);
        assertEq(split.nextSplitId(), 1);
    }

    function test_Revert_InsufficientBalance_AtomicNoPartialTransfers() public {
        address fresh = makeAddr("fresh");
        usdc.mint(fresh, 15e6);
        vm.prank(fresh);
        usdc.approve(address(split), type(uint256).max);
        address[] memory r = new address[](3);
        uint256[] memory a = new uint256[](3);
        r[0] = alice; a[0] = 10e6;
        r[1] = bob; a[1] = 10e6;
        r[2] = carol; a[2] = 10e6;

        vm.prank(fresh);
        vm.expectRevert(
            abi.encodeWithSelector(
                IERC20Errors.ERC20InsufficientBalance.selector, fresh, 5e6, 10e6
            )
        );
        split.splitPay(r, a, MEMO);

        assertEq(usdc.balanceOf(alice), 0);
        assertEq(usdc.balanceOf(bob), 0);
        assertEq(usdc.balanceOf(fresh), 15e6);
        assertEq(usdc.balanceOf(address(split)), 0);
        assertEq(split.nextSplitId(), 1);
    }

    function test_Revert_FailedSplitDoesNotConsumeId() public {
        (address[] memory bad, uint256[] memory badA) = _arrs2(alice, 1e6, bob, 0);
        vm.prank(payer);
        vm.expectRevert();
        split.splitPay(bad, badA, MEMO);

        (address[] memory r, uint256[] memory a) = _arrs2(alice, 1e6, bob, 1e6);
        vm.prank(payer);
        assertEq(split.splitPay(r, a, MEMO), 1);
    }

    function test_Revert_ReentrancyBlocked() public {
        ReentrantERC20 evil = new ReentrantERC20();
        SyncFlowSplit s = new SyncFlowSplit(address(evil));
        evil.mint(payer, 100e6);
        vm.prank(payer);
        evil.approve(address(s), type(uint256).max);
        evil.arm(address(s));

        (address[] memory r, uint256[] memory a) = _arrs2(alice, 1e6, bob, 1e6);
        vm.prank(payer);
        vm.expectRevert(ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        s.splitPay(r, a, MEMO);
        assertEq(evil.balanceOf(alice), 0);
    }
}
