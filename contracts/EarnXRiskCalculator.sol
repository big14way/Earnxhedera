// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/**
 * @title EarnXRiskCalculator
 * @notice Advanced risk assessment for African trade finance on Hedera DLT
 */
contract EarnXRiskCalculator {
    
    // ============ RISK FACTORS ============
    struct RiskFactors {
        uint256 countryRisk;        // 0-100 (country stability)
        uint256 commodityRisk;      // 0-100 (commodity volatility)
        uint256 supplierRisk;       // 0-100 (supplier creditworthiness)
        uint256 buyerRisk;          // 0-100 (buyer creditworthiness)
        uint256 durationRisk;       // 0-100 (payment term length)
        uint256 amountRisk;         // 0-100 (transaction size)
        uint256 seasonalRisk;       // 0-100 (seasonal factors)
    }
    
    // ============ COUNTRY RISK MAPPING ============
    mapping(string => uint256) public countryRiskScores;
    mapping(string => uint256) public commodityRiskScores;
    mapping(address => uint256) public supplierCreditScores;
    mapping(address => uint256) public buyerCreditScores;
    
    address public owner;
    address public coreContract;
    
    // ============ EVENTS ============
    event RiskCalculated(uint256 indexed invoiceId, uint256 totalRisk, uint256 recommendedAPR);
    event CountryRiskUpdated(string country, uint256 riskScore);
    event CommodityRiskUpdated(string commodity, uint256 riskScore);
    
    // ============ MODIFIERS ============
    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner");
        _;
    }
    
    modifier onlyCoreContract() {
        require(msg.sender == coreContract, "Only core contract");
        _;
    }
    
    // ============ CONSTRUCTOR ============
    constructor() {
        owner = msg.sender;
        _initializeAfricanCountryRisks();
        _initializeCommodityRisks();
    }
    
    function setCoreContract(address _coreContract) external onlyOwner {
        coreContract = _coreContract;
    }
    
    // ============ INITIALIZATION ============
    function _initializeAfricanCountryRisks() internal {
        // Lower scores = lower risk (better)
        countryRiskScores["Nigeria"] = 35;
        countryRiskScores["Kenya"] = 25;
        countryRiskScores["Ghana"] = 20;
        countryRiskScores["South Africa"] = 15;
        countryRiskScores["Egypt"] = 30;
        countryRiskScores["Morocco"] = 18;
        countryRiskScores["Ethiopia"] = 40;
        countryRiskScores["Tanzania"] = 28;
        countryRiskScores["Uganda"] = 32;
        countryRiskScores["Rwanda"] = 22;
        countryRiskScores["Botswana"] = 12;
        countryRiskScores["Mauritius"] = 10;
    }
    
    function _initializeCommodityRisks() internal {
        // Agricultural commodities (seasonal, weather-dependent)
        commodityRiskScores["Coffee"] = 25;
        commodityRiskScores["Cocoa"] = 20;
        commodityRiskScores["Tea"] = 22;
        commodityRiskScores["Cotton"] = 30;
        commodityRiskScores["Cashew"] = 28;
        
        // Minerals (more stable)
        commodityRiskScores["Gold"] = 15;
        commodityRiskScores["Diamonds"] = 18;
        commodityRiskScores["Copper"] = 20;
        commodityRiskScores["Iron Ore"] = 25;
        
        // Oil & Gas
        commodityRiskScores["Crude Oil"] = 35;
        commodityRiskScores["Natural Gas"] = 30;
        
        // Manufactured goods
        commodityRiskScores["Textiles"] = 20;
        commodityRiskScores["Electronics"] = 25;
    }
    
    // ============ RISK CALCULATION ============
    function calculateRisk(
        uint256 invoiceId,
        string memory supplierCountry,
        string memory commodity,
        uint256 amount,
        uint256 durationDays,
        address supplier,
        address buyer
    ) external returns (uint256 totalRisk, uint256 recommendedAPR) {
        
        RiskFactors memory factors;
        
        // 1. Country Risk (25% weight)
        factors.countryRisk = countryRiskScores[supplierCountry];
        if (factors.countryRisk == 0) factors.countryRisk = 35; // Default for unknown countries
        
        // 2. Commodity Risk (20% weight)
        factors.commodityRisk = commodityRiskScores[commodity];
        if (factors.commodityRisk == 0) factors.commodityRisk = 25; // Default for unknown commodities
        
        // 3. Supplier Risk (20% weight)
        factors.supplierRisk = supplierCreditScores[supplier];
        if (factors.supplierRisk == 0) factors.supplierRisk = 30; // Default for new suppliers
        
        // 4. Buyer Risk (15% weight)
        factors.buyerRisk = buyerCreditScores[buyer];
        if (factors.buyerRisk == 0) factors.buyerRisk = 25; // Default for new buyers
        
        // 5. Duration Risk (10% weight)
        factors.durationRisk = _calculateDurationRisk(durationDays);
        
        // 6. Amount Risk (5% weight)
        factors.amountRisk = _calculateAmountRisk(amount);
        
        // 7. Seasonal Risk (5% weight)
        factors.seasonalRisk = _calculateSeasonalRisk(commodity);
        
        // Calculate weighted total risk
        totalRisk = (
            (factors.countryRisk * 25) +
            (factors.commodityRisk * 20) +
            (factors.supplierRisk * 20) +
            (factors.buyerRisk * 15) +
            (factors.durationRisk * 10) +
            (factors.amountRisk * 5) +
            (factors.seasonalRisk * 5)
        ) / 100;
        
        // Calculate recommended APR based on risk
        recommendedAPR = _calculateAPRFromRisk(totalRisk);
        
        emit RiskCalculated(invoiceId, totalRisk, recommendedAPR);
        
        return (totalRisk, recommendedAPR);
    }
    
    // ============ RISK FACTOR CALCULATIONS ============
    function _calculateDurationRisk(uint256 durationDays) internal pure returns (uint256) {
        if (durationDays <= 30) return 10;      // 1 month: low risk
        if (durationDays <= 60) return 20;      // 2 months: medium risk
        if (durationDays <= 90) return 30;      // 3 months: higher risk
        if (durationDays <= 180) return 45;     // 6 months: high risk
        return 60;                              // >6 months: very high risk
    }
    
    function _calculateAmountRisk(uint256 amount) internal pure returns (uint256) {
        if (amount < 10000 * 10**6) return 10;      // <$10k: low risk
        if (amount < 50000 * 10**6) return 15;      // <$50k: medium risk
        if (amount < 100000 * 10**6) return 20;     // <$100k: higher risk
        if (amount < 500000 * 10**6) return 30;     // <$500k: high risk
        return 40;                                  // >$500k: very high risk
    }
    
    function _calculateSeasonalRisk(string memory commodity) internal view returns (uint256) {
        uint256 baseRisk = commodityRiskScores[commodity];
        
        // Get current month (simplified)
        uint256 month = (block.timestamp / 86400 / 30) % 12 + 1;
        
        // Agricultural commodities have seasonal variations
        bytes32 commodityHash = keccak256(abi.encodePacked(commodity));
        
        if (commodityHash == keccak256(abi.encodePacked("Coffee")) ||
            commodityHash == keccak256(abi.encodePacked("Cocoa"))) {
            // Harvest seasons: Oct-Dec (months 10-12)
            if (month >= 10 || month <= 2) return baseRisk - 5; // Lower risk during harvest
            return baseRisk + 5; // Higher risk off-season
        }
        
        return baseRisk; // No seasonal adjustment for other commodities
    }
    
    function _calculateAPRFromRisk(uint256 riskScore) internal pure returns (uint256) {
        // Base APR: 8% + risk premium
        uint256 baseAPR = 8;
        uint256 riskPremium = (riskScore * 20) / 100; // 0.2% per risk point
        
        uint256 totalAPR = baseAPR + riskPremium;
        
        // Cap APR between 5% and 25%
        if (totalAPR < 5) totalAPR = 5;
        if (totalAPR > 25) totalAPR = 25;
        
        return totalAPR;
    }
    
    // ============ CREDIT SCORE MANAGEMENT ============
    function updateSupplierCreditScore(address supplier, uint256 score) external onlyOwner {
        require(score <= 100, "Score must be <= 100");
        supplierCreditScores[supplier] = score;
    }
    
    function updateBuyerCreditScore(address buyer, uint256 score) external onlyOwner {
        require(score <= 100, "Score must be <= 100");
        buyerCreditScores[buyer] = score;
    }
    
    function updateCountryRisk(string memory country, uint256 riskScore) external onlyOwner {
        require(riskScore <= 100, "Risk score must be <= 100");
        countryRiskScores[country] = riskScore;
        emit CountryRiskUpdated(country, riskScore);
    }
    
    function updateCommodityRisk(string memory commodity, uint256 riskScore) external onlyOwner {
        require(riskScore <= 100, "Risk score must be <= 100");
        commodityRiskScores[commodity] = riskScore;
        emit CommodityRiskUpdated(commodity, riskScore);
    }
    
    // ============ VIEW FUNCTIONS ============
    function getCountryRisk(string memory country) external view returns (uint256) {
        uint256 risk = countryRiskScores[country];
        return risk == 0 ? 35 : risk; // Default if not found
    }
    
    function getCommodityRisk(string memory commodity) external view returns (uint256) {
        uint256 risk = commodityRiskScores[commodity];
        return risk == 0 ? 25 : risk; // Default if not found
    }
    
    function getSupplierCreditScore(address supplier) external view returns (uint256) {
        uint256 score = supplierCreditScores[supplier];
        return score == 0 ? 30 : score; // Default if not found
    }
    
    function getBuyerCreditScore(address buyer) external view returns (uint256) {
        uint256 score = buyerCreditScores[buyer];
        return score == 0 ? 25 : score; // Default if not found
    }
    
    function getRiskBreakdown(
        string memory supplierCountry,
        string memory commodity,
        uint256 amount,
        uint256 durationDays,
        address supplier,
        address buyer
    ) external view returns (
        uint256 countryRisk,
        uint256 commodityRisk,
        uint256 supplierRisk,
        uint256 buyerRisk,
        uint256 durationRisk,
        uint256 amountRisk,
        uint256 seasonalRisk
    ) {
        countryRisk = this.getCountryRisk(supplierCountry);
        commodityRisk = this.getCommodityRisk(commodity);
        supplierRisk = this.getSupplierCreditScore(supplier);
        buyerRisk = this.getBuyerCreditScore(buyer);
        durationRisk = _calculateDurationRisk(durationDays);
        amountRisk = _calculateAmountRisk(amount);
        seasonalRisk = _calculateSeasonalRisk(commodity);
    }
    
    // ============ VERSION INFO ============
    function version() external pure returns (string memory) {
        return "EarnXRiskCalculator v1.0.0 - African Trade Finance Risk Assessment";
    }
}
