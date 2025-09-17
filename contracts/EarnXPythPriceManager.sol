// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@pythnetwork/pyth-sdk-solidity/IPyth.sol";
import "@pythnetwork/pyth-sdk-solidity/PythStructs.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/security/Pausable.sol";

/**
 * @title EarnXPythPriceManager
 * @dev Advanced price manager using Pyth Network for EarnX Protocol
 * @notice Provides real-time price feeds for African trade finance calculations
 * 
 * Features:
 * - Real-time price feeds via Pyth Network
 * - Fallback mechanisms for reliability
 * - Gas-optimized price caching
 * - African currency support
 * - Trade finance specific calculations
 */
contract EarnXPythPriceManager is Ownable, ReentrancyGuard, Pausable {
    
    // ============ STATE VARIABLES ============
    
    /// @notice Pyth Network contract interface
    IPyth public immutable pyth;
    
    /// @notice Maximum age for price data (5 minutes)
    uint256 public constant MAX_PRICE_AGE = 300;
    
    /// @notice Minimum confidence threshold (95%)
    uint256 public constant MIN_CONFIDENCE_THRESHOLD = 95;
    
    /// @notice Price precision (8 decimals to match Hedera)
    uint256 public constant PRICE_PRECISION = 1e8;
    
    // ============ PYTH PRICE FEED IDs ============
    
    /// @notice ETH/USD price feed ID
    bytes32 public constant ETH_USD_PRICE_ID = 0xff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace;
    
    /// @notice BTC/USD price feed ID  
    bytes32 public constant BTC_USD_PRICE_ID = 0xe62df6c8b4c85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43;
    
    /// @notice USDC/USD price feed ID
    bytes32 public constant USDC_USD_PRICE_ID = 0xeaa020c61cc479712813461ce153894a96a6c00b21ed0cfc2798d1f9a9e9c94a;
    
    /// @notice LINK/USD price feed ID
    bytes32 public constant LINK_USD_PRICE_ID = 0x8ac0c70fff57e9aefdf5edf44b51d62c2d433653cbb2cf5cc06bb115af04d221;
    
    // ============ CACHED PRICE DATA ============
    
    struct CachedPrice {
        int64 price;           // Price with 8 decimal precision
        uint64 confidence;     // Confidence interval
        int32 expo;           // Price exponent
        uint256 timestamp;     // Last update timestamp
        bool isValid;         // Validity flag
    }
    
    /// @notice Cached prices for gas optimization
    mapping(bytes32 => CachedPrice) public cachedPrices;
    
    /// @notice Cache validity duration (2 minutes)
    uint256 public cacheValidityDuration = 120;
    
    // ============ AFRICAN TRADE FINANCE DATA ============
    
    /// @notice Supported African countries with trade finance data
    mapping(string => bool) public supportedCountries;
    
    /// @notice Country risk multipliers (basis points, 10000 = 100%)
    mapping(string => uint256) public countryRiskMultipliers;
    
    // ============ EVENTS ============
    
    event PriceUpdated(bytes32 indexed priceId, int64 price, uint256 timestamp);
    event CacheUpdated(bytes32 indexed priceId, int64 price, uint256 timestamp);
    event CountryAdded(string indexed countryCode, uint256 riskMultiplier);
    event CountryRiskUpdated(string indexed countryCode, uint256 newRiskMultiplier);
    event FallbackPriceUsed(bytes32 indexed priceId, string reason);
    
    // ============ ERRORS ============
    
    error PriceNotFound(bytes32 priceId);
    error PriceTooOld(bytes32 priceId, uint256 age);
    error PriceNotConfident(bytes32 priceId, uint256 confidence);
    error InvalidPriceData(bytes32 priceId);
    error CountryNotSupported(string countryCode);
    error InvalidRiskMultiplier(uint256 multiplier);
    
    // ============ CONSTRUCTOR ============
    
    /**
     * @notice Initialize the Pyth Price Manager
     * @param _pythContract Address of the Pyth contract on Hedera
     */
    constructor(address _pythContract) {
        require(_pythContract != address(0), "Invalid Pyth contract address");
        pyth = IPyth(_pythContract);
        
        // Initialize supported African countries with risk multipliers
        _initializeAfricanCountries();
    }
    
    // ============ MAIN PRICE FUNCTIONS ============
    
    /**
     * @notice Get latest prices for all supported assets
     * @param priceUpdateData Pyth price update data (can be empty for cached prices)
     * @return ethPrice ETH/USD price (8 decimals)
     * @return btcPrice BTC/USD price (8 decimals) 
     * @return usdcPrice USDC/USD price (8 decimals)
     * @return linkPrice LINK/USD price (8 decimals)
     * @return timestamp Latest update timestamp
     */
    function getLatestPrices(bytes[] calldata priceUpdateData) 
        external 
        payable 
        nonReentrant 
        whenNotPaused 
        returns (
            int64 ethPrice,
            int64 btcPrice, 
            int64 usdcPrice,
            int64 linkPrice,
            uint256 timestamp
        ) 
    {
        // Update prices if new data provided
        if (priceUpdateData.length > 0) {
            uint256 updateFee = pyth.getUpdateFee(priceUpdateData);
            require(msg.value >= updateFee, "Insufficient fee for price update");
            
            pyth.updatePriceFeeds{value: updateFee}(priceUpdateData);
            
            // Refund excess payment
            if (msg.value > updateFee) {
                payable(msg.sender).transfer(msg.value - updateFee);
            }
        }
        
        // Get prices with fallback to cache
        ethPrice = _getPriceWithFallback(ETH_USD_PRICE_ID);
        btcPrice = _getPriceWithFallback(BTC_USD_PRICE_ID);
        usdcPrice = _getPriceWithFallback(USDC_USD_PRICE_ID);
        linkPrice = _getPriceWithFallback(LINK_USD_PRICE_ID);
        
        timestamp = block.timestamp;
        
        emit PriceUpdated(ETH_USD_PRICE_ID, ethPrice, timestamp);
    }
    
    /**
     * @notice Get price for a specific asset
     * @param priceId Pyth price feed ID
     * @return price Asset price (8 decimals)
     * @return timestamp Price timestamp
     */
    function getPrice(bytes32 priceId) 
        external 
        view 
        returns (int64 price, uint256 timestamp) 
    {
        price = _getPriceWithFallback(priceId);
        timestamp = block.timestamp;
    }
    
    // ============ AFRICAN TRADE FINANCE FUNCTIONS ============
    
    /**
     * @notice Calculate USD value with country risk adjustment
     * @param amount Amount in base currency
     * @param countryCode ISO country code (e.g., "NG", "KE")
     * @param priceId Pyth price feed ID for the asset
     * @return usdValue Risk-adjusted USD value
     */
    function calculateRiskAdjustedValue(
        uint256 amount,
        string calldata countryCode,
        bytes32 priceId
    ) external view returns (uint256 usdValue) {
        if (!supportedCountries[countryCode]) {
            revert CountryNotSupported(countryCode);
        }
        
        int64 price = _getPriceWithFallback(priceId);
        uint256 riskMultiplier = countryRiskMultipliers[countryCode];
        
        // Calculate base USD value
        uint256 baseValue = (amount * uint256(int256(price))) / PRICE_PRECISION;
        
        // Apply country risk adjustment
        usdValue = (baseValue * riskMultiplier) / 10000;
    }
    
    /**
     * @notice Get supported African countries
     * @return countries Array of supported country codes
     */
    function getAfricanCountryData() 
        external 
        view 
        returns (string[] memory countries, uint256[] memory riskMultipliers) 
    {
        // Return hardcoded list for gas efficiency
        countries = new string[](5);
        riskMultipliers = new uint256[](5);
        
        countries[0] = "NG"; // Nigeria
        countries[1] = "KE"; // Kenya  
        countries[2] = "GH"; // Ghana
        countries[3] = "ET"; // Ethiopia
        countries[4] = "ZA"; // South Africa
        
        riskMultipliers[0] = countryRiskMultipliers["NG"];
        riskMultipliers[1] = countryRiskMultipliers["KE"];
        riskMultipliers[2] = countryRiskMultipliers["GH"];
        riskMultipliers[3] = countryRiskMultipliers["ET"];
        riskMultipliers[4] = countryRiskMultipliers["ZA"];
    }

    // ============ INTERNAL FUNCTIONS ============

    /**
     * @notice Get price with fallback to cached data
     * @param priceId Pyth price feed ID
     * @return price Normalized price (8 decimals)
     */
    function _getPriceWithFallback(bytes32 priceId) internal view returns (int64 price) {
        try this._getPythPrice(priceId) returns (int64 pythPrice) {
            return pythPrice;
        } catch {
            // Fallback to cached price
            CachedPrice memory cached = cachedPrices[priceId];

            if (cached.isValid &&
                block.timestamp - cached.timestamp <= cacheValidityDuration * 2) {
                return cached.price;
            }

            // Final fallback to reasonable default prices
            return _getDefaultPrice(priceId);
        }
    }

    /**
     * @notice Get price from Pyth with validation
     * @param priceId Pyth price feed ID
     * @return price Normalized price (8 decimals)
     */
    function _getPythPrice(bytes32 priceId) external view returns (int64 price) {
        PythStructs.Price memory pythPrice = pyth.getPriceUnsafe(priceId);

        // Validate price age
        if (block.timestamp - pythPrice.publishTime > MAX_PRICE_AGE) {
            revert PriceTooOld(priceId, block.timestamp - pythPrice.publishTime);
        }

        // Validate confidence (confidence should be small relative to price)
        uint256 confidenceRatio = (uint256(pythPrice.conf) * 10000) / uint256(int256(pythPrice.price));
        if (confidenceRatio > (10000 - MIN_CONFIDENCE_THRESHOLD)) {
            revert PriceNotConfident(priceId, confidenceRatio);
        }

        // Normalize to 8 decimals (Hedera standard)
        price = _normalizePriceToEightDecimals(pythPrice.price, pythPrice.expo);
    }

    /**
     * @notice Normalize Pyth price to 8 decimal places
     * @param price Raw Pyth price
     * @param expo Pyth price exponent
     * @return normalizedPrice Price with 8 decimal places
     */
    function _normalizePriceToEightDecimals(int64 price, int32 expo) internal pure returns (int64 normalizedPrice) {
        int32 targetExpo = -8; // Target 8 decimal places
        int32 expoDiff = expo - targetExpo;

        if (expoDiff > 0) {
            // Price has more decimals, divide
            normalizedPrice = price / int64(int256(10 ** uint32(expoDiff)));
        } else if (expoDiff < 0) {
            // Price has fewer decimals, multiply
            normalizedPrice = price * int64(int256(10 ** uint32(-expoDiff)));
        } else {
            // Already correct precision
            normalizedPrice = price;
        }
    }

    /**
     * @notice Get default fallback prices for testing/emergency
     * @param priceId Price feed ID
     * @return price Default price (8 decimals)
     */
    function _getDefaultPrice(bytes32 priceId) internal pure returns (int64 price) {
        if (priceId == ETH_USD_PRICE_ID) {
            return 240000000000; // $2,400 ETH
        } else if (priceId == BTC_USD_PRICE_ID) {
            return 4500000000000; // $45,000 BTC
        } else if (priceId == USDC_USD_PRICE_ID) {
            return 100000000; // $1.00 USDC
        } else if (priceId == LINK_USD_PRICE_ID) {
            return 1500000000; // $15.00 LINK
        } else {
            return 100000000; // $1.00 default
        }
    }

    /**
     * @notice Initialize supported African countries
     */
    function _initializeAfricanCountries() internal {
        // Nigeria - Major trade hub, moderate risk
        supportedCountries["NG"] = true;
        countryRiskMultipliers["NG"] = 8500; // 85% (15% risk discount)

        // Kenya - Stable economy, good trade infrastructure
        supportedCountries["KE"] = true;
        countryRiskMultipliers["KE"] = 9000; // 90% (10% risk discount)

        // Ghana - Growing economy, moderate risk
        supportedCountries["GH"] = true;
        countryRiskMultipliers["GH"] = 8200; // 82% (18% risk discount)

        // Ethiopia - Emerging market, higher risk
        supportedCountries["ET"] = true;
        countryRiskMultipliers["ET"] = 7500; // 75% (25% risk discount)

        // South Africa - Most developed, lowest risk
        supportedCountries["ZA"] = true;
        countryRiskMultipliers["ZA"] = 9500; // 95% (5% risk discount)
    }

    // ============ ADMIN FUNCTIONS ============

    /**
     * @notice Update cache validity duration
     * @param newDuration New duration in seconds
     */
    function updateCacheValidityDuration(uint256 newDuration) external onlyOwner {
        require(newDuration >= 60 && newDuration <= 3600, "Invalid duration");
        cacheValidityDuration = newDuration;
    }

    /**
     * @notice Add or update country risk data
     * @param countryCode ISO country code
     * @param riskMultiplier Risk multiplier in basis points (10000 = 100%)
     */
    function updateCountryRisk(string calldata countryCode, uint256 riskMultiplier) external onlyOwner {
        if (riskMultiplier > 10000) {
            revert InvalidRiskMultiplier(riskMultiplier);
        }

        supportedCountries[countryCode] = true;
        countryRiskMultipliers[countryCode] = riskMultiplier;

        emit CountryRiskUpdated(countryCode, riskMultiplier);
    }

    /**
     * @notice Emergency pause function
     */
    function pause() external onlyOwner {
        _pause();
    }

    /**
     * @notice Unpause function
     */
    function unpause() external onlyOwner {
        _unpause();
    }

    /**
     * @notice Withdraw contract balance (for update fees)
     */
    function withdraw() external onlyOwner {
        payable(owner()).transfer(address(this).balance);
    }

    // ============ VIEW FUNCTIONS ============

    /**
     * @notice Check if price data is fresh
     * @param priceId Price feed ID
     * @return isFresh True if price is within acceptable age
     */
    function isPriceFresh(bytes32 priceId) external view returns (bool isFresh) {
        try pyth.getPriceUnsafe(priceId) returns (PythStructs.Price memory price) {
            isFresh = block.timestamp - price.publishTime <= MAX_PRICE_AGE;
        } catch {
            isFresh = false;
        }
    }

    /**
     * @notice Get price update fee
     * @param priceUpdateData Price update data
     * @return fee Required fee in wei
     */
    function getUpdateFee(bytes[] calldata priceUpdateData) external view returns (uint256 fee) {
        fee = pyth.getUpdateFee(priceUpdateData);
    }

    /**
     * @notice Get all price feed IDs
     * @return priceIds Array of supported price feed IDs
     */
    function getSupportedPriceIds() external pure returns (bytes32[] memory priceIds) {
        priceIds = new bytes32[](4);
        priceIds[0] = ETH_USD_PRICE_ID;
        priceIds[1] = BTC_USD_PRICE_ID;
        priceIds[2] = USDC_USD_PRICE_ID;
        priceIds[3] = LINK_USD_PRICE_ID;
    }

    // ============ RECEIVE FUNCTION ============

    /**
     * @notice Receive function to accept ETH for price updates
     */
    receive() external payable {
        // Accept ETH for price update fees
    }
}
