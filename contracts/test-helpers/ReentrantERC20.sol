// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

interface ISplit {
    function splitPay(address[] calldata, uint256[] calldata, bytes32) external returns (uint256);
}

/// @dev Test-only token that re-enters splitPay during transferFrom.
contract ReentrantERC20 is ERC20 {
    ISplit public target;
    bool public armed;

    constructor() ERC20("Evil", "EVIL") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function arm(address t) external {
        target = ISplit(t);
        armed = true;
    }

    function _update(address from, address to, uint256 value) internal override {
        super._update(from, to, value);
        if (armed) {
            armed = false;
            address[] memory r = new address[](1);
            uint256[] memory a = new uint256[](1);
            r[0] = address(0xBEEF);
            a[0] = 1;
            target.splitPay(r, a, bytes32(0));
        }
    }
}
