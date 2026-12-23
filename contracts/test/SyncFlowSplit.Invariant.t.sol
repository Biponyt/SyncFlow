// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {SyncFlowSplitTestBase} from "./SyncFlowSplit.Base.t.sol";
import {SyncFlowSplit} from "../SyncFlowSplit.sol";
import {MockERC20} from "../test-helpers/MockERC20.sol";

contract SplitHandler is Test {
    SyncFlowSplit public split;
    MockERC20 public usdc;
    address public payer;
    uint256 public successes;
    uint256 public ghostPaid;

    constructor(SyncFlowSplit s, MockERC20 u, address p) {
        split = s;
        usdc = u;
        payer = p;
    }

    function pay(uint8 n, uint256 seed) external {
        uint256 count = bound(n, 1, 50);
        address[] memory r = new address[](count);
        uint256[] memory a = new uint256[](count);
        uint256 total;
        for (uint256 i = 0; i < count; ++i) {
            r[i] = address(uint160(0x10000 + (uint256(keccak256(abi.encode(seed, i))) % 100)));
            a[i] = bound(uint256(keccak256(abi.encode(i, seed))), 1, 1e6);
            total += a[i];
        }
        vm.prank(payer);
        split.splitPay(r, a, bytes32(seed));
        successes++;
        ghostPaid += total;
    }

    /// Attempts that must fail atomically (zero amount in the last slot).
    function badPay(uint8 n) external {
        uint256 count = bound(n, 1, 50);
        (address[] memory r, uint256[] memory a) = (new address[](count), new uint256[](count));
        for (uint256 i = 0; i < count; ++i) {
            r[i] = address(uint160(0x10000 + i));
            a[i] = i + 1 == count ? 0 : 1;
        }
        vm.prank(payer);
        try split.splitPay(r, a, bytes32(0)) {
            revert("bad split succeeded");
        } catch {}
    }
}

contract SyncFlowSplitInvariantTest is SyncFlowSplitTestBase {
    SplitHandler internal handler;

    function setUp() public override {
        super.setUp();
        handler = new SplitHandler(split, usdc, payer);
        targetContract(address(handler));
    }

    /// The contract never holds USDC.
    function invariant_ContractHoldsNoBalance() public view {
        assertEq(usdc.balanceOf(address(split)), 0);
    }

    /// splitId counter equals 1 + number of successful splits.
    function invariant_CounterMatchesSuccesses() public view {
        assertEq(split.nextSplitId(), 1 + handler.successes());
    }

    /// Payer's spend equals the sum of totals of successful splits; supply conserved.
    function invariant_ConservationOfFunds() public view {
        assertEq(usdc.balanceOf(payer), FUNDS - handler.ghostPaid());
        assertEq(usdc.totalSupply(), FUNDS);
    }
}
