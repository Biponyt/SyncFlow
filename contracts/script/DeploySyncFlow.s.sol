// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Script, console} from "forge-std/Script.sol";
import {SyncFlow} from "../SyncFlow.sol";

/// Deploys SyncFlow to whichever chain --rpc-url points at (Arc Testnet in the README).
/// Usage: see README "Deploy the contract".
contract DeploySyncFlow is Script {
    function run() external returns (SyncFlow syncFlow) {
        vm.startBroadcast(vm.envUint("PRIVATE_KEY"));
        syncFlow = new SyncFlow();
        vm.stopBroadcast();
        console.log("SyncFlow deployed at:", address(syncFlow));
    }
}
