// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@chainlink/contracts/src/v0.8/shared/interfaces/AggregatorV3Interface.sol";

/**
 * @title EarnXHederaPriceManager
 * @notice Native Hedera price feeds using Chainlink Data Feeds (December 2024 integration)
 * @dev Integrates with Hedera's native Chainlink oracle services for African trade finance
 */
contract EarnXHederaPriceManager {
    
    // ============ CHAINLINK PRICE FEEDS ON HEDERA ============
    AggregatorV3Interface public immutable ethUsdFeed;
    AggregatorV3Interface public immutable usdcUsdFeed;
    AggregatorV3Interface public immutable btcUsdFeed;
    AggregatorV3Interface public immutable linkUsdFeed;
    
    // ============ STATE VARIABLES ============
    address public owner;
    uint256 public constant PRICE_DECIMALS = 8;
    uint256 public constant STALENESS_THRESHOLD = 3600; // 1 hour
    
    // Price storage for gas optimization
    struct PriceData {
        int256 price;
        uint256 timestamp;
        uint80 roundId;
    }
    
    mapping(string => PriceData) public cachedPrices;
    
    // ============ EVENTS ============
    event PricesUpdated(
        int256 ethPrice,
        int256 usdcPrice,
        int256 btcPrice,
        int256 linkPrice,
        uint256 timestamp
    );
    
    event PriceFeedError(string feed, string error);
    
    // ============ MODIFIERS ============
    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner");
        _;
    }
    
    // ============ CONSTRUCTOR ============
    constructor(
        address _ethUsdFeed,
        address _usdcUsdFeed,
        address _btcUsdFeed,
        address _linkUsdFeed
    ) {
        owner = msg.sender;
        
        // Initialize Hedera Chainlink price feeds
        ethUsdFeed = AggregatorV3Interface(_ethUsdFeed);
        usdcUsdFeed = AggregatorV3Interface(_usdcUsdFeed);
        btcUsdFeed = AggregatorV3Interface(_btcUsdFeed);
        linkUsdFeed = AggregatorV3Interface(_linkUsdFeed);
    }
    
    // ============ PRICE FEED FUNCTIONS ============
    
    /**
     * @notice Get latest price from a specific feed
     * @param feed The price feed aggregator
     * @param feedName Name for error reporting
     * @return price Latest price
     * @return timestamp When price was updated
     */
    function getLatestPrice(AggregatorV3Interface feed, string memory feedName) 
        public view returns (int256 price, uint256 timestamp) {
        try feed.latestRoundData() returns (
            uint80 roundId,
            int256 answer,
            uint256 startedAt,
            uint256 updatedAt,
            uint80 answeredInRound
        ) {
            require(answer > 0, "Invalid price");
            require(updatedAt > 0, "Invalid timestamp");
            require(block.timestamp - updatedAt <= STALENESS_THRESHOLD, "Price too stale");
            
            return (answer, updatedAt);
        } catch Error(string memory reason) {
            revert(string(abi.encodePacked("Price feed error for ", feedName, ": ", reason)));
        }
    }
    
    /**
     * @notice Get all latest prices from Hedera Chainlink feeds
     * @return ethPrice ETH/USD price (8 decimals)
     * @return usdcPrice USDC/USD price (8 decimals)
     * @return btcPrice BTC/USD price (8 decimals)
     * @return linkPrice LINK/USD price (8 decimals)
     * @return timestamp Latest update timestamp
     */
    function getLatestPrices() external view returns (
        int256 ethPrice,
        int256 usdcPrice,
        int256 btcPrice,
        int256 linkPrice,
        uint256 timestamp
    ) {
        uint256 latestTimestamp = 0;
        
        (ethPrice, timestamp) = getLatestPrice(ethUsdFeed, "ETH/USD");
        if (timestamp > latestTimestamp) latestTimestamp = timestamp;
        
        (usdcPrice, timestamp) = getLatestPrice(usdcUsdFeed, "USDC/USD");
        if (timestamp > latestTimestamp) latestTimestamp = timestamp;
        
        (btcPrice, timestamp) = getLatestPrice(btcUsdFeed, "BTC/USD");
        if (timestamp > latestTimestamp) latestTimestamp = timestamp;
        
        (linkPrice, timestamp) = getLatestPrice(linkUsdFeed, "LINK/USD");
        if (timestamp > latestTimestamp) latestTimestamp = timestamp;
        
        return (ethPrice, usdcPrice, btcPrice, linkPrice, latestTimestamp);
    }
    
    /**
     * @notice Update and cache all prices (gas-optimized for frequent calls)
     */
    function updateAndCachePrices() external {
        (int256 ethPrice, int256 usdcPrice, int256 btcPrice, int256 linkPrice, uint256 timestamp) = 
            this.getLatestPrices();
        
        // Cache prices for gas optimization
        cachedPrices["ETH"] = PriceData(ethPrice, timestamp, 0);
        cachedPrices["USDC"] = PriceData(usdcPrice, timestamp, 0);
        cachedPrices["BTC"] = PriceData(btcPrice, timestamp, 0);
        cachedPrices["LINK"] = PriceData(linkPrice, timestamp, 0);
        
        emit PricesUpdated(ethPrice, usdcPrice, btcPrice, linkPrice, timestamp);
    }
    
    // ============ AFRICAN TRADE FINANCE UTILITIES ============
    
    /**
     * @notice Calculate USD value of an amount in ETH
     * @param ethAmount Amount in ETH (18 decimals)
     * @return usdValue USD value (6 decimals for USDC compatibility)
     */
    function calculateUSDValue(uint256 ethAmount) external view returns (uint256 usdValue) {
        (int256 ethPrice,) = getLatestPrice(ethUsdFeed, "ETH/USD");
        require(ethPrice > 0, "Invalid ETH price");
        
        // Convert: ethAmount (18 decimals) * ethPrice (8 decimals) / 1e18 / 1e8 * 1e6
        // Simplified: ethAmount * ethPrice / 1e20
        usdValue = (ethAmount * uint256(ethPrice)) / 1e20;
    }
    
    /**
     * @notice Calculate market volatility based on price feeds
     * @return volatility Volatility percentage (2 decimals, e.g., 250 = 2.50%)
     */
    function calculateMarketVolatility() external view returns (uint256 volatility) {
        // Simple volatility calculation based on price feed variance
        // In production, this would use historical data
        (int256 ethPrice,) = getLatestPrice(ethUsdFeed, "ETH/USD");
        (int256 btcPrice,) = getLatestPrice(btcUsdFeed, "BTC/USD");
        
        // Calculate relative volatility between ETH and BTC
        uint256 ethBtcRatio = uint256(ethPrice) * 1e8 / uint256(btcPrice);
        
        // Simple volatility estimate (this is a placeholder - use proper calculation in production)
        if (ethBtcRatio > 4000) { // ETH > 0.04 BTC
            volatility = 300; // 3.00% high volatility
        } else if (ethBtcRatio > 3000) { // ETH > 0.03 BTC
            volatility = 200; // 2.00% medium volatility
        } else {
            volatility = 150; // 1.50% low volatility
        }
    }
    
    /**
     * @notice Check if prices are fresh (not stale)
     * @return allFresh True if all prices are within staleness threshold
     * @return oldestAge Age of oldest price in seconds
     */
    function checkPriceFreshness() external view returns (bool allFresh, uint256 oldestAge) {
        uint256 maxAge = 0;
        allFresh = true;
        
        // Check each feed
        try ethUsdFeed.latestRoundData() returns (uint80, int256, uint256, uint256 updatedAt, uint80) {
            uint256 age = block.timestamp - updatedAt;
            if (age > maxAge) maxAge = age;
            if (age > STALENESS_THRESHOLD) allFresh = false;
        } catch {
            allFresh = false;
        }
        
        try usdcUsdFeed.latestRoundData() returns (uint80, int256, uint256, uint256 updatedAt, uint80) {
            uint256 age = block.timestamp - updatedAt;
            if (age > maxAge) maxAge = age;
            if (age > STALENESS_THRESHOLD) allFresh = false;
        } catch {
            allFresh = false;
        }
        
        try btcUsdFeed.latestRoundData() returns (uint80, int256, uint256, uint256 updatedAt, uint80) {
            uint256 age = block.timestamp - updatedAt;
            if (age > maxAge) maxAge = age;
            if (age > STALENESS_THRESHOLD) allFresh = false;
        } catch {
            allFresh = false;
        }
        
        try linkUsdFeed.latestRoundData() returns (uint80, int256, uint256, uint256 updatedAt, uint80) {
            uint256 age = block.timestamp - updatedAt;
            if (age > maxAge) maxAge = age;
            if (age > STALENESS_THRESHOLD) allFresh = false;
        } catch {
            allFresh = false;
        }
        
        oldestAge = maxAge;
    }
    
    // ============ ADMIN FUNCTIONS ============
    
    /**
     * @notice Emergency function to update staleness threshold
     */
    function updateStalenessThreshold(uint256 newThreshold) external onlyOwner {
        require(newThreshold >= 300, "Threshold too low"); // Minimum 5 minutes
        require(newThreshold <= 86400, "Threshold too high"); // Maximum 24 hours
        // Note: This would require a storage variable in a full implementation
    }
    
    // ============ VIEW FUNCTIONS ============
    
    function version() external pure returns (string memory) {
        return "EarnXHederaPriceManager v1.0.0 - Native Hedera Chainlink Integration";
    }
    
    function getOwner() external view returns (address) {
        return owner;
    }
    
    function getPriceDecimals() external pure returns (uint256) {
        return PRICE_DECIMALS;
    }
    
    function getStalenessThreshold() external pure returns (uint256) {
        return STALENESS_THRESHOLD;
    }
}
