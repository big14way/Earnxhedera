// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/Pausable.sol";

/**
 * @title EarnXSimplified
 * @notice Simplified version of EarnX protocol that works without HTS/HCS dependencies
 * @dev Focuses on core invoice submission and investment functionality
 */
contract EarnXSimplified is ReentrancyGuard, Ownable, Pausable {
    
    // ============ STATE VARIABLES ============
    uint256 public invoiceCounter;
    uint256 public totalValueLocked;
    uint256 public totalInvestments;
    
    // ============ STRUCTS ============
    struct Invoice {
        uint256 id;
        address supplier;
        address buyer;
        uint256 amount;
        string commodity;
        string supplierCountry;
        string buyerCountry;
        uint256 dueDate;
        uint256 aprBasisPoints;
        InvoiceStatus status;
        uint256 createdAt;
        bytes32[] documentHashes;
        bool verified;
    }
    
    struct Investment {
        uint256 invoiceId;
        address investor;
        uint256 amount;
        uint256 expectedReturn;
        uint256 investedAt;
        bool claimed;
    }
    
    struct AfricanCountryData {
        string countryCode;
        uint256 riskScore;
        uint256 tradeVolume;
        bool supported;
    }
    
    enum InvoiceStatus {
        PENDING,
        VERIFICATION_REQUESTED,
        VERIFIED,
        REJECTED,
        FUNDED,
        PAID,
        DEFAULTED
    }
    
    // ============ MAPPINGS ============
    mapping(uint256 => Invoice) public invoices;
    mapping(uint256 => Investment[]) public invoiceInvestments;
    mapping(address => uint256[]) public supplierInvoices;
    mapping(address => uint256[]) public investorInvestments;
    mapping(string => AfricanCountryData) public africanCountries;
    
    // ============ EVENTS ============
    event InvoiceCreated(
        uint256 indexed invoiceId,
        address indexed supplier,
        uint256 amount,
        string commodity,
        string supplierCountry,
        string buyerCountry
    );
    
    event InvoiceVerified(uint256 indexed invoiceId, bool verified);
    event InvestmentMade(uint256 indexed invoiceId, address indexed investor, uint256 amount);
    event InvoicePaid(uint256 indexed invoiceId, uint256 amount);
    
    // ============ CONSTRUCTOR ============
    constructor() {
        _initializeAfricanCountries();
    }
    
    // ============ MAIN FUNCTIONS ============
    
    /**
     * @notice Submit an invoice for verification and funding
     * @param amount Invoice amount in USDC (6 decimals)
     * @param commodity Type of commodity being traded
     * @param supplierCountry Supplier's country code
     * @param buyerCountry Buyer's country code
     * @param dueDate When payment is due
     * @param documents Invoice and supporting documents
     * @return invoiceId The created invoice ID
     */
    function submitInvoice(
        uint256 amount,
        string memory commodity,
        string memory supplierCountry,
        string memory buyerCountry,
        uint256 dueDate,
        bytes[] memory documents
    ) external payable nonReentrant whenNotPaused returns (uint256 invoiceId) {
        require(amount > 0, "Amount must be positive");
        require(dueDate > block.timestamp, "Due date must be in future");
        require(africanCountries[supplierCountry].supported, "Supplier country not supported");
        require(documents.length > 0, "Documents required");
        
        invoiceCounter++;
        invoiceId = invoiceCounter;
        
        // Process documents into hashes
        bytes32[] memory documentHashes = new bytes32[](documents.length);
        for (uint256 i = 0; i < documents.length; i++) {
            documentHashes[i] = keccak256(documents[i]);
        }

        // Create invoice record
        invoices[invoiceId] = Invoice({
            id: invoiceId,
            supplier: msg.sender,
            buyer: address(0), // To be set during verification
            amount: amount,
            commodity: commodity,
            supplierCountry: supplierCountry,
            buyerCountry: buyerCountry,
            dueDate: dueDate,
            aprBasisPoints: _calculateAPR(supplierCountry, commodity, amount),
            status: InvoiceStatus.VERIFICATION_REQUESTED,
            createdAt: block.timestamp,
            documentHashes: documentHashes,
            verified: false
        });

        // Add to supplier's invoices
        supplierInvoices[msg.sender].push(invoiceId);
        
        // Update total value locked
        totalValueLocked += amount;

        emit InvoiceCreated(invoiceId, msg.sender, amount, commodity, supplierCountry, buyerCountry);
        
        return invoiceId;
    }

    /**
     * @notice Verify an invoice (admin only for now)
     * @param invoiceId The invoice to verify
     * @param verified Whether the invoice is verified
     */
    function verifyInvoiceManual(uint256 invoiceId, bool verified) external onlyOwner {
        require(invoiceId <= invoiceCounter, "Invoice does not exist");
        
        Invoice storage invoice = invoices[invoiceId];
        require(invoice.status == InvoiceStatus.VERIFICATION_REQUESTED, "Invoice not pending verification");
        
        invoice.verified = verified;
        invoice.status = verified ? InvoiceStatus.VERIFIED : InvoiceStatus.REJECTED;
        
        emit InvoiceVerified(invoiceId, verified);
    }

    /**
     * @notice Invest in a verified invoice
     * @param invoiceId The invoice to invest in
     */
    function investInInvoice(uint256 invoiceId) external payable nonReentrant {
        require(invoiceId <= invoiceCounter, "Invoice does not exist");
        require(msg.value > 0, "Investment amount must be positive");
        
        Invoice storage invoice = invoices[invoiceId];
        require(invoice.verified, "Invoice not verified");
        require(invoice.status == InvoiceStatus.VERIFIED, "Invoice not available for investment");
        
        // Calculate expected return
        uint256 expectedReturn = msg.value + (msg.value * invoice.aprBasisPoints) / 10000;
        
        // Create investment record
        Investment memory investment = Investment({
            invoiceId: invoiceId,
            investor: msg.sender,
            amount: msg.value,
            expectedReturn: expectedReturn,
            investedAt: block.timestamp,
            claimed: false
        });
        
        invoiceInvestments[invoiceId].push(investment);
        investorInvestments[msg.sender].push(invoiceId);
        
        // Update invoice status if fully funded
        if (address(this).balance >= invoice.amount) {
            invoice.status = InvoiceStatus.FUNDED;
        }
        
        totalInvestments += msg.value;
        
        emit InvestmentMade(invoiceId, msg.sender, msg.value);
    }

    // ============ VIEW FUNCTIONS ============
    
    function getInvoice(uint256 invoiceId) external view returns (Invoice memory) {
        return invoices[invoiceId];
    }
    
    function getSupplierInvoices(address supplier) external view returns (uint256[] memory) {
        return supplierInvoices[supplier];
    }
    
    function getInvestorInvestments(address investor) external view returns (uint256[] memory) {
        return investorInvestments[investor];
    }
    
    function getAfricanCountryData(string memory countryCode) external view returns (AfricanCountryData memory) {
        return africanCountries[countryCode];
    }
    
    function getProtocolStats() external view returns (
        uint256 totalInvoices,
        uint256 totalValueLocked_,
        uint256 totalInvestments_
    ) {
        return (invoiceCounter, totalValueLocked, totalInvestments);
    }

    // ============ PRIVATE FUNCTIONS ============
    
    function _initializeAfricanCountries() private {
        // Initialize supported African countries with risk scores
        africanCountries["NG"] = AfricanCountryData({
            countryCode: "NG",
            riskScore: 300,
            tradeVolume: 50000000000, // $50B
            supported: true
        });
        
        africanCountries["KE"] = AfricanCountryData({
            countryCode: "KE",
            riskScore: 250,
            tradeVolume: 15000000000, // $15B
            supported: true
        });
        
        africanCountries["GH"] = AfricanCountryData({
            countryCode: "GH",
            riskScore: 280,
            tradeVolume: 12000000000, // $12B
            supported: true
        });
    }
    
    function _calculateAPR(
        string memory country,
        string memory commodity,
        uint256 amount
    ) private view returns (uint256 aprBasisPoints) {
        AfricanCountryData memory countryData = africanCountries[country];
        
        // Base APR: 8% (800 basis points)
        uint256 baseAPR = 800;
        
        // Risk adjustment based on country risk score
        uint256 riskAdjustment = (countryData.riskScore * 10) / 100; // Convert to basis points
        
        // Commodity adjustment
        uint256 commodityAdjustment = 0;
        if (keccak256(bytes(commodity)) == keccak256(bytes("COFFEE"))) {
            commodityAdjustment = 50; // +0.5%
        } else if (keccak256(bytes(commodity)) == keccak256(bytes("COCOA"))) {
            commodityAdjustment = 75; // +0.75%
        }
        
        // Amount adjustment (larger amounts get better rates)
        uint256 amountAdjustment = 0;
        if (amount >= 100000 * 10**6) { // >= $100k
            amountAdjustment = 50; // -0.5%
        }
        
        aprBasisPoints = baseAPR + riskAdjustment + commodityAdjustment - amountAdjustment;
        
        // Ensure minimum 5% APR
        if (aprBasisPoints < 500) {
            aprBasisPoints = 500;
        }
        
        return aprBasisPoints;
    }

    // ============ ADMIN FUNCTIONS ============
    
    function addAfricanCountry(
        string memory countryCode,
        uint256 riskScore,
        uint256 tradeVolume
    ) external onlyOwner {
        africanCountries[countryCode] = AfricanCountryData({
            countryCode: countryCode,
            riskScore: riskScore,
            tradeVolume: tradeVolume,
            supported: true
        });
    }
    
    function pause() external onlyOwner {
        _pause();
    }
    
    function unpause() external onlyOwner {
        _unpause();
    }
    
    // Emergency withdrawal function
    function emergencyWithdraw() external onlyOwner {
        payable(owner()).transfer(address(this).balance);
    }
}
