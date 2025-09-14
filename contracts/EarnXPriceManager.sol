// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

interface AggregatorV3Interface {
    function latestRoundData() external view returns (
        uint80 roundId,
        int256 answer,
        uint256 startedAt,
        uint256 updatedAt,
        uint80 answeredInRound
    );
}

/**
 * @title EarnXPriceManager
 * @notice Manages Chainlink price feeds for African currencies and commodities on Hedera DLT
 */
contract EarnXPriceManager {
    // Chainlink Price Feeds for African Trade Finance
    AggregatorV3Interface public hbarUsdFeed;    // HBAR/USD for Hedera native token
    AggregatorV3Interface public usdcUsdFeed;    // USDC/USD
    AggregatorV3Interface public btcUsdFeed;     // BTC/USD
    AggregatorV3Interface public ethUsdFeed;     // ETH/USD for cross-chain
    
    // African Currency Feeds (when available)
    AggregatorV3Interface public usdNgnFeed;     // USD/NGN (Nigerian Naira)
    AggregatorV3Interface public usdKesFeed;     // USD/KES (Kenyan Shilling)
    AggregatorV3Interface public usdGhsFeed;     // USD/GHS (Ghanaian Cedi)
    
    // Price State with African focus
    int256 public lastHBARPrice = 8 * 10**6;      // $0.08 default (6 decimals for HBAR)
    int256 public lastUSDCPrice = 100000000;      // $1.00 default
    int256 public lastBTCPrice = 65000 * 10**8;   // $65,000 default
    int256 public lastETHPrice = 3200 * 10**8;    // $3,200 default
    
    // African currency rates (inverted - how many local currency per USD)
    int256 public lastNGNRate = 1500 * 10**8;     // 1500 NGN per USD
    int256 public lastKESRate = 150 * 10**8;      // 150 KES per USD
    int256 public lastGHSRate = 12 * 10**8;       // 12 GHS per USD
    
    uint256 public lastMarketUpdate;
    bool public initialPricesFetched = false;
    
    address public owner;
    
    event PricesUpdated(int256 hbarPrice, int256 usdcPrice, int256 btcPrice, int256 ethPrice);
    event AfricanRatesUpdated(int256 ngnRate, int256 kesRate, int256 ghsRate);
    event PriceFeedError(string feed, string error);
    
    constructor() {
        owner = msg.sender;
        lastMarketUpdate = block.timestamp;
        
        // Initialize with Hedera testnet addresses (will be updated)
        // These are placeholder addresses - actual Hedera Chainlink feeds will be different
        hbarUsdFeed = AggregatorV3Interface(0x0000000000000000000000000000000000000000);
        usdcUsdFeed = AggregatorV3Interface(0x0000000000000000000000000000000000000000);
        btcUsdFeed = AggregatorV3Interface(0x0000000000000000000000000000000000000000);
        ethUsdFeed = AggregatorV3Interface(0x0000000000000000000000000000000000000000);
    }
    
    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner");
        _;
    }
    
    // ============ PRICE FEED CONFIGURATION ============
    function setPriceFeeds(
        address _hbarUsdFeed,
        address _usdcUsdFeed,
        address _btcUsdFeed,
        address _ethUsdFeed
    ) external onlyOwner {
        hbarUsdFeed = AggregatorV3Interface(_hbarUsdFeed);
        usdcUsdFeed = AggregatorV3Interface(_usdcUsdFeed);
        btcUsdFeed = AggregatorV3Interface(_btcUsdFeed);
        ethUsdFeed = AggregatorV3Interface(_ethUsdFeed);
    }
    
    function setAfricanCurrencyFeeds(
        address _usdNgnFeed,
        address _usdKesFeed,
        address _usdGhsFeed
    ) external onlyOwner {
        usdNgnFeed = AggregatorV3Interface(_usdNgnFeed);
        usdKesFeed = AggregatorV3Interface(_usdKesFeed);
        usdGhsFeed = AggregatorV3Interface(_usdGhsFeed);
    }
    
    // ============ PRICE FETCHING ============
    function updateAllPrices() external {
        _updateCryptoPrices();
        _updateAfricanRates();
        lastMarketUpdate = block.timestamp;
        initialPricesFetched = true;
    }
    
    function _updateCryptoPrices() internal {
        // Update HBAR price
        try hbarUsdFeed.latestRoundData() returns (
            uint80,
            int256 price,
            uint256,
            uint256 updatedAt,
            uint80
        ) {
            if (updatedAt > 0 && price > 0) {
                lastHBARPrice = price;
            }
        } catch {
            emit PriceFeedError("HBAR/USD", "Failed to fetch price");
        }
        
        // Update USDC price
        try usdcUsdFeed.latestRoundData() returns (
            uint80,
            int256 price,
            uint256,
            uint256 updatedAt,
            uint80
        ) {
            if (updatedAt > 0 && price > 0) {
                lastUSDCPrice = price;
            }
        } catch {
            emit PriceFeedError("USDC/USD", "Failed to fetch price");
        }
        
        // Update BTC price
        try btcUsdFeed.latestRoundData() returns (
            uint80,
            int256 price,
            uint256,
            uint256 updatedAt,
            uint80
        ) {
            if (updatedAt > 0 && price > 0) {
                lastBTCPrice = price;
            }
        } catch {
            emit PriceFeedError("BTC/USD", "Failed to fetch price");
        }
        
        // Update ETH price
        try ethUsdFeed.latestRoundData() returns (
            uint80,
            int256 price,
            uint256,
            uint256 updatedAt,
            uint80
        ) {
            if (updatedAt > 0 && price > 0) {
                lastETHPrice = price;
            }
        } catch {
            emit PriceFeedError("ETH/USD", "Failed to fetch price");
        }
        
        emit PricesUpdated(lastHBARPrice, lastUSDCPrice, lastBTCPrice, lastETHPrice);
    }
    
    function _updateAfricanRates() internal {
        // Update Nigerian Naira rate
        if (address(usdNgnFeed) != address(0)) {
            try usdNgnFeed.latestRoundData() returns (
                uint80,
                int256 rate,
                uint256,
                uint256 updatedAt,
                uint80
            ) {
                if (updatedAt > 0 && rate > 0) {
                    lastNGNRate = rate;
                }
            } catch {
                emit PriceFeedError("USD/NGN", "Failed to fetch rate");
            }
        }
        
        // Update Kenyan Shilling rate
        if (address(usdKesFeed) != address(0)) {
            try usdKesFeed.latestRoundData() returns (
                uint80,
                int256 rate,
                uint256,
                uint256 updatedAt,
                uint80
            ) {
                if (updatedAt > 0 && rate > 0) {
                    lastKESRate = rate;
                }
            } catch {
                emit PriceFeedError("USD/KES", "Failed to fetch rate");
            }
        }
        
        // Update Ghanaian Cedi rate
        if (address(usdGhsFeed) != address(0)) {
            try usdGhsFeed.latestRoundData() returns (
                uint80,
                int256 rate,
                uint256,
                uint256 updatedAt,
                uint80
            ) {
                if (updatedAt > 0 && rate > 0) {
                    lastGHSRate = rate;
                }
            } catch {
                emit PriceFeedError("USD/GHS", "Failed to fetch rate");
            }
        }
        
        emit AfricanRatesUpdated(lastNGNRate, lastKESRate, lastGHSRate);
    }
    
    // ============ VIEW FUNCTIONS ============
    function getHBARPrice() external view returns (int256) {
        return lastHBARPrice;
    }
    
    function getUSDCPrice() external view returns (int256) {
        return lastUSDCPrice;
    }
    
    function getBTCPrice() external view returns (int256) {
        return lastBTCPrice;
    }
    
    function getETHPrice() external view returns (int256) {
        return lastETHPrice;
    }
    
    function getAfricanRates() external view returns (int256 ngn, int256 kes, int256 ghs) {
        return (lastNGNRate, lastKESRate, lastGHSRate);
    }
    
    function getAllPrices() external view returns (
        int256 hbar,
        int256 usdc,
        int256 btc,
        int256 eth,
        uint256 lastUpdate
    ) {
        return (lastHBARPrice, lastUSDCPrice, lastBTCPrice, lastETHPrice, lastMarketUpdate);
    }
    
    // ============ UTILITY FUNCTIONS ============
    function convertUSDToLocalCurrency(uint256 usdAmount, string memory currency) 
        external view returns (uint256) {
        bytes32 currencyHash = keccak256(abi.encodePacked(currency));
        
        if (currencyHash == keccak256(abi.encodePacked("NGN"))) {
            return (usdAmount * uint256(lastNGNRate)) / 10**8;
        } else if (currencyHash == keccak256(abi.encodePacked("KES"))) {
            return (usdAmount * uint256(lastKESRate)) / 10**8;
        } else if (currencyHash == keccak256(abi.encodePacked("GHS"))) {
            return (usdAmount * uint256(lastGHSRate)) / 10**8;
        }
        
        return usdAmount; // Return USD if currency not supported
    }
    
    function isPriceStale(uint256 maxAge) external view returns (bool) {
        return (block.timestamp - lastMarketUpdate) > maxAge;
    }
    
    function getMarketStatus() external view returns (
        bool pricesInitialized,
        uint256 lastUpdate,
        uint256 timeSinceUpdate
    ) {
        return (
            initialPricesFetched,
            lastMarketUpdate,
            block.timestamp - lastMarketUpdate
        );
    }
    
    // ============ VERSION INFO ============
    function version() external pure returns (string memory) {
        return "EarnXPriceManager v1.0.0 - Hedera DLT African Trade Finance";
    }
}
