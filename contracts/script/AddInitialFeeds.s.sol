// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Script.sol";
import "../src/ProofOfAlpha.sol";

/// @notice Adds the first reviewed BNB Chain feed set after a dry run.
/// @dev Run without --broadcast first. Every address and heartbeat was copied
/// from Chainlink's BNB Chain mainnet reference-data directory.
contract AddInitialFeeds is Script {
    struct FeedConfig {
        string asset;
        address source;
        uint32 maxStaleness;
    }

    function run() external {
        ProofOfAlpha poa = ProofOfAlpha(vm.envAddress("POA_ADDRESS"));

        FeedConfig[10] memory feeds = [
            // Crypto: heartbeat 60s + 60s buffer.
            FeedConfig("ETH", 0x20583d40675F169FAD64c7fF9f3d754607e13ba0, 120),
            // Crypto: heartbeat 27s + 60s buffer.
            FeedConfig("BNB", 0x0567F2323251f0Aab15c8dFb1967E4e8A7D42aeE, 87),
            // Crypto: heartbeat 600s + 60s buffer.
            FeedConfig("LINK", 0xca236E327F629f9Fc2c30A4E95775EbF0B89fac8, 660),
            FeedConfig("AAVE", 0xA8357BF572460fC40f4B0aCacbB2a6A61c89f475, 660),
            FeedConfig("SOL", 0x0E8a53DD9c13589df6382F13dA6B3Ec8F919B323, 660),
            FeedConfig("XRP", 0x93A67D414896A280bF8FFB3b389fE3686E014fda, 660),
            // Commodities: heartbeat 600s + 60s buffer.
            FeedConfig("XAU", 0x86896fEB19D8A607c3b11f2aF50A0f239Bd71CD0, 660),
            FeedConfig("WTI", 0xb1BED6C1fC1adE2A975F54F24851c7F410e27718, 660),
            // Equities: NYSE market-hours feeds, heartbeat 86400s + 100s buffer.
            FeedConfig("AAPL", 0xb7Ed5bE7977d61E83534230f3256C021e0fae0B6, 86500),
            FeedConfig("NVDA", 0xea5c2Cbb5cD57daC24E26180b19a929F3E9699B8, 86500)
        ];

        vm.startBroadcast();
        for (uint256 i = 0; i < feeds.length; i++) {
            poa.addFeed(bytes32(bytes(feeds[i].asset)), feeds[i].source, feeds[i].maxStaleness);
        }
        vm.stopBroadcast();
    }
}
