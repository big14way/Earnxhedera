// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/Pausable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "./interfaces/IHederaTokenService.sol";
import "./interfaces/IHederaConsensusService.sol";
import "./interfaces/IHederaFileService.sol";
import "./EarnXChainlinkVerification.sol";
import "./EarnXHCSVerification.sol";

/**
 * @title EarnXNativeSimple
 * @notice Simplified Native Hedera DLT protocol for African trade finance
 * @dev Demonstrates HTS, HCS, HFS integration without complex initialization
 */
contract EarnXNativeSimple is ReentrancyGuard, Ownable, Pausable {
    
    // ============ HEDERA NATIVE SERVICES ============
    IHederaTokenService public immutable hts;
    IHederaConsensusService public immutable hcs;
    IHederaFileService public immutable hfs;
    
    // ============ NATIVE HEDERA TOKENS ============
    address public invoiceToken;        // HTS NFT for invoices
    address public earnxToken;          // HTS fungible token for governance
    address public usdcToken;           // HTS-wrapped USDC
    
    // ============ HCS TOPICS ============
    bytes32 public auditTopic;          // Audit trail topic
    bytes32 public verificationTopic;   // Document verification topic
    bytes32 public investmentTopic;     // Investment activity topic

    // ============ VERIFICATION SYSTEMS ============
    EarnXChainlinkVerification public chainlinkVerification;
    EarnXHCSVerification public hcsVerification;
    
    // ============ STATE VARIABLES ============
    uint256 public invoiceCounter;
    uint256 public totalValueLocked;
    uint256 public totalInvestments;
    bool public autoApproveInvoices;
    
    // ============ STRUCTS ============
    struct Invoice {
        uint256 id;
        int64 tokenId;              // HTS NFT serial number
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
        bytes32 documentFileId;     // HFS file ID for documents
        bytes32 auditTrailId;       // HCS audit trail ID
        bool verified;
        bytes32 hcsVerificationId;  // HCS verification request ID
        VerificationMethod verificationMethod;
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
        uint256 riskScore;          // 0-1000 (lower is better)
        uint256 tradeVolume;
        bool supported;
    }
    
    enum InvoiceStatus {
        PENDING,
        HCS_VERIFICATION_REQUESTED,
        VERIFIED,
        REJECTED,
        FUNDED,
        PAID,
        DEFAULTED
    }

    enum VerificationMethod {
        MANUAL_ADMIN,
        HCS_CONSENSUS,
        CHAINLINK_ORACLE,
        HYBRID
    }
    
    // ============ MAPPINGS ============
    mapping(uint256 => Invoice) public invoices;
    mapping(uint256 => Investment[]) public invoiceInvestments;
    mapping(address => uint256[]) public supplierInvoices;
    mapping(address => uint256[]) public investorInvestments;
    mapping(string => AfricanCountryData) public africanCountries;
    mapping(bytes32 => bool) public processedAudits;
    
    // ============ EVENTS ============
    event InvoiceCreated(
        uint256 indexed invoiceId,
        int64 indexed tokenId,
        address indexed supplier,
        uint256 amount,
        string commodity,
        string country,
        bytes32 documentFileId
    );
    
    event InvoiceVerified(
        uint256 indexed invoiceId,
        bytes32 indexed auditTrailId,
        address verifier,
        uint256 timestamp
    );

    event InvoiceRejected(
        uint256 indexed invoiceId,
        bytes32 indexed auditTrailId,
        address verifier,
        uint256 timestamp
    );

    event InvestmentMade(
        uint256 indexed invoiceId,
        address indexed investor,
        uint256 amount,
        uint256 expectedReturn,
        bytes32 auditTrailId
    );
    
    event DocumentStored(
        uint256 indexed invoiceId,
        bytes32 indexed fileId,
        string documentType,
        uint256 size
    );
    
    event AuditTrailCreated(
        bytes32 indexed auditId,
        bytes32 indexed topicId,
        string action,
        address actor
    );
    
    event AutoApproveInvoicesUpdated(bool enabled);
    
    event NativeTokensInitialized(
        address indexed invoiceToken,
        address indexed earnxToken,
        bytes32 indexed auditTopic
    );
    
    // ============ CONSTRUCTOR ============
    constructor(
        address _hts,
        address _hcs,
        address _hfs,
        address _usdcToken,
        address _hcsVerification
    ) {
        hts = IHederaTokenService(_hts);
        hcs = IHederaConsensusService(_hcs);
        hfs = IHederaFileService(_hfs);
        usdcToken = _usdcToken;
        hcsVerification = EarnXHCSVerification(_hcsVerification);

        // Initialize African countries data
        _initializeAfricanCountries();

        // Set mock values for testing
        invoiceToken = address(uint160(uint256(keccak256("EARNX_INVOICE_NFT"))));
        earnxToken = address(uint160(uint256(keccak256("EARNX_TOKEN"))));
        auditTopic = keccak256("EARNX_AUDIT_TOPIC");
        verificationTopic = keccak256("EARNX_VERIFICATION_TOPIC");
        investmentTopic = keccak256("EARNX_INVESTMENT_TOPIC");

        emit NativeTokensInitialized(invoiceToken, earnxToken, auditTopic);
    }
    
    // ============ INITIALIZATION FUNCTIONS ============
    
    /**
     * @notice Initialize native Hedera tokens (call after deployment)
     * @dev Separated from constructor to avoid deployment issues
     */
    function initializeNativeTokens() external payable onlyOwner {
        // Create invoice NFT token using HTS
        IHederaTokenService.HederaToken memory invoiceTokenInfo = IHederaTokenService.HederaToken({
            name: "EarnX Invoice NFT",
            symbol: "EXNFT",
            treasury: address(this),
            memo: "African Trade Finance Invoice NFTs on Hedera",
            tokenSupplyType: true, // INFINITE
            maxSupply: 0,
            freezeDefault: false,
            tokenKeys: new IHederaTokenService.TokenKey[](0),
            expiry: IHederaTokenService.Expiry({
                second: 0,
                autoRenewAccount: address(this),
                autoRenewPeriod: 31536000
            })
        });
        
        (int64 responseCode, address tokenAddress) = hts.createNonFungibleToken(invoiceTokenInfo);
        require(responseCode == 22, string(abi.encodePacked("Invoice NFT creation failed with code: ", uint256(uint64(responseCode)))));
        require(tokenAddress != address(0), "Invoice NFT address is zero");
        invoiceToken = tokenAddress;

        // Create EarnX governance token
        IHederaTokenService.HederaToken memory earnxTokenInfo = IHederaTokenService.HederaToken({
            name: "EarnX Protocol Token",
            symbol: "EARNX",
            treasury: address(this),
            memo: "Governance token for EarnX African Trade Finance Protocol",
            tokenSupplyType: false, // FINITE
            maxSupply: 1000000000, // 1B tokens
            freezeDefault: false,
            tokenKeys: new IHederaTokenService.TokenKey[](0),
            expiry: IHederaTokenService.Expiry({
                second: 0,
                autoRenewAccount: address(this),
                autoRenewPeriod: 31536000
            })
        });

        (responseCode, tokenAddress) = hts.createFungibleToken(earnxTokenInfo, 1000000000, 18);
        require(responseCode == 22, string(abi.encodePacked("EarnX token creation failed with code: ", uint256(uint64(responseCode)))));
        require(tokenAddress != address(0), "EarnX token address is zero");
        earnxToken = tokenAddress;
        
        emit NativeTokensInitialized(invoiceToken, earnxToken, auditTopic);
    }
    
    /**
     * @notice Initialize HCS topics (call after deployment)
     * @dev Separated from constructor to avoid deployment issues
     */
    function initializeHCSTopics() external payable onlyOwner {
        // Create audit trail topic
        auditTopic = hcs.createTopic(
            "EarnX Protocol Audit Trail",
            address(this),
            address(0), // Public submissions
            31536000    // 1 year auto-renewal
        );
        
        // Create verification topic
        verificationTopic = hcs.createTopic(
            "EarnX Document Verification",
            address(this),
            address(this), // Only contract can submit
            31536000
        );
        
        // Create investment topic
        investmentTopic = hcs.createTopic(
            "EarnX Investment Activity",
            address(this),
            address(0), // Public submissions
            31536000
        );
    }
    
    // ============ CORE FUNCTIONS ============
    
    /**
     * @notice Submit an African export invoice for tokenization
     * @param amount Invoice amount in USDC
     * @param commodity Type of commodity being exported
     * @param supplierCountry African country of origin
     * @param buyerCountry Destination country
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
        require(africanCountries[supplierCountry].supported, "Country not supported");
        require(documents.length > 0, "Documents required");
        
        invoiceCounter++;
        invoiceId = invoiceCounter;

        // Process documents into hashes for HCS verification
        bytes32[] memory documentHashes = new bytes32[](documents.length);
        for (uint256 i = 0; i < documents.length; i++) {
            documentHashes[i] = keccak256(documents[i]);
        }

        // Store documents on HFS
        bytes32 documentFileId = _storeDocumentsOnHFS(invoiceId, documents);

        // Mint real HTS NFT for invoice
        int64 tokenId = _mintInvoiceNFT(invoiceId, msg.sender, amount, commodity, supplierCountry);

        // Create invoice record
        invoices[invoiceId] = Invoice({
            id: invoiceId,
            tokenId: tokenId,
            supplier: msg.sender,
            buyer: address(0), // To be set during verification
            amount: amount,
            commodity: commodity,
            supplierCountry: supplierCountry,
            buyerCountry: buyerCountry,
            dueDate: dueDate,
            aprBasisPoints: _calculateAPR(supplierCountry, commodity, amount),
            status: InvoiceStatus.HCS_VERIFICATION_REQUESTED,
            createdAt: block.timestamp,
            documentFileId: documentFileId,
            auditTrailId: bytes32(0),
            verified: false,
            hcsVerificationId: bytes32(0),
            verificationMethod: VerificationMethod.HCS_CONSENSUS
        });
        
        // Add to supplier's invoices
        supplierInvoices[msg.sender].push(invoiceId);

        if (autoApproveInvoices) {
            invoices[invoiceId].status = InvoiceStatus.VERIFIED;
            invoices[invoiceId].buyer = msg.sender;
            invoices[invoiceId].verified = true;
            invoices[invoiceId].verificationMethod = VerificationMethod.MANUAL_ADMIN;

            bytes32 autoAuditId = hcs.submitAuditTrail(
                auditTopic,
                "INVOICE_AUTO_VERIFIED",
                abi.encode(invoiceId, msg.sender, block.timestamp)
            );
            invoices[invoiceId].auditTrailId = autoAuditId;
            processedAudits[autoAuditId] = true;

            emit InvoiceVerified(
                invoiceId,
                autoAuditId,
                owner(),
                block.timestamp
            );

            emit AuditTrailCreated(autoAuditId, auditTopic, "INVOICE_AUTO_VERIFIED", owner());
            return invoiceId;
        }

        // Submit to HCS for automated verification
        bytes32 hcsRequestId = hcsVerification.requestVerification{value: 0.01 ether}(
            invoiceId,
            msg.sender,
            amount,
            commodity,
            supplierCountry,
            buyerCountry,
            documentHashes
        );

        invoices[invoiceId].hcsVerificationId = hcsRequestId;

        // Create audit trail
        bytes32 auditId = hcs.submitAuditTrail(
            auditTopic,
            "INVOICE_SUBMITTED_FOR_HCS_VERIFICATION",
            abi.encode(invoiceId, msg.sender, hcsRequestId, block.timestamp)
        );
        invoices[invoiceId].auditTrailId = auditId;
        processedAudits[auditId] = true;
        
        emit InvoiceCreated(
            invoiceId,
            tokenId,
            msg.sender,
            amount,
            commodity,
            supplierCountry,
            documentFileId
        );
        
        emit DocumentStored(invoiceId, documentFileId, "INVOICE_DOCUMENTS", documents.length);
        emit AuditTrailCreated(auditId, auditTopic, "INVOICE_CREATED", msg.sender);
        
        return invoiceId;
    }

    function setAutoApproveInvoices(bool enabled) external onlyOwner {
        autoApproveInvoices = enabled;
        emit AutoApproveInvoicesUpdated(enabled);
    }
    
    /**
     * @notice Invest in a verified African trade invoice
     * @param invoiceId The invoice to invest in
     * @param amount Amount to invest in USDC
     * @return success Whether investment was successful
     */
    function investInInvoice(
        uint256 invoiceId,
        uint256 amount
    ) external nonReentrant whenNotPaused returns (bool success) {
        require(invoices[invoiceId].id != 0, "Invoice does not exist");
        require(invoices[invoiceId].status == InvoiceStatus.VERIFIED, "Invoice not verified");
        require(amount > 0, "Amount must be positive");
        
        Invoice storage invoice = invoices[invoiceId];
        
        // Calculate expected return based on APR
        uint256 timeToMaturity = invoice.dueDate - block.timestamp;
        uint256 expectedReturn = amount + (amount * invoice.aprBasisPoints * timeToMaturity) / (10000 * 365 days);
        
        bool transferSuccess = IERC20(usdcToken).transferFrom(msg.sender, address(this), amount);
        require(transferSuccess, "USDC transfer failed");
        
        // Create investment record
        Investment memory investment = Investment({
            invoiceId: invoiceId,
            investor: msg.sender,
            amount: amount,
            expectedReturn: expectedReturn,
            investedAt: block.timestamp,
            claimed: false
        });
        
        invoiceInvestments[invoiceId].push(investment);
        investorInvestments[msg.sender].push(invoiceId);
        
        // Update totals
        totalValueLocked += amount;
        totalInvestments++;
        
        // Update invoice status if fully funded
        uint256 totalInvested = _getTotalInvested(invoiceId);
        if (totalInvested >= invoice.amount) {
            invoice.status = InvoiceStatus.FUNDED;
        }

        // Create audit trail on HCS
        bytes32 auditId = _createInvestmentAuditTrail(invoiceId, msg.sender, amount, expectedReturn);

        emit InvestmentMade(invoiceId, msg.sender, amount, expectedReturn, auditId);
        emit AuditTrailCreated(auditId, investmentTopic, "INVESTMENT_MADE", msg.sender);

        return true;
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
        uint256 riskAdjustment = (countryData.riskScore * 10) / 100; // 0-100 basis points
        
        // Commodity adjustment
        uint256 commodityAdjustment = 0;
        if (keccak256(bytes(commodity)) == keccak256(bytes("COCOA"))) {
            commodityAdjustment = 50; // Lower risk
        } else if (keccak256(bytes(commodity)) == keccak256(bytes("COFFEE"))) {
            commodityAdjustment = 30;
        } else if (keccak256(bytes(commodity)) == keccak256(bytes("GOLD"))) {
            commodityAdjustment = 20; // Very low risk
        } else {
            commodityAdjustment = 100; // Higher risk for other commodities
        }
        
        // Size adjustment (larger invoices get better rates)
        uint256 sizeAdjustment = 0;
        if (amount >= 1000000 * 1e6) { // $1M+
            sizeAdjustment = 50; // 0.5% discount
        } else if (amount >= 500000 * 1e6) { // $500K+
            sizeAdjustment = 25; // 0.25% discount
        }
        
        aprBasisPoints = baseAPR + riskAdjustment + commodityAdjustment - sizeAdjustment;
        
        // Ensure APR is within reasonable bounds (5% - 15%)
        if (aprBasisPoints < 500) aprBasisPoints = 500;   // Min 5%
        if (aprBasisPoints > 1500) aprBasisPoints = 1500; // Max 15%
        
        return aprBasisPoints;
    }
    
    function _getTotalInvested(uint256 invoiceId) private view returns (uint256 total) {
        Investment[] memory investments = invoiceInvestments[invoiceId];
        for (uint i = 0; i < investments.length; i++) {
            total += investments[i].amount;
        }
        return total;
    }

    /**
     * @notice Store invoice documents on Hedera File Service
     * @param invoiceId The invoice ID
     * @param documents Array of document contents
     * @return fileId The HFS file ID
     */
    function _storeDocumentsOnHFS(
        uint256 invoiceId,
        bytes[] memory documents
    ) private returns (bytes32 fileId) {
        // Fallback to hash if HFS not initialized (for testing/local dev)
        if (address(hfs) == address(0)) {
            return keccak256(abi.encodePacked("DOCUMENT", invoiceId, block.timestamp));
        }

        // Combine all documents into single file
        bytes memory combinedDocs;
        for (uint256 i = 0; i < documents.length; i++) {
            combinedDocs = abi.encodePacked(combinedDocs, documents[i]);
        }

        // Create file on HFS
        address[] memory keys = new address[](1);
        keys[0] = address(this);

        fileId = hfs.createFileWithMetadata(
            combinedDocs,
            string(abi.encodePacked("Invoice #", _uint2str(invoiceId), " Documents")),
            string(abi.encodePacked("invoice-", _uint2str(invoiceId), ".pdf")),
            "application/pdf",
            keys
        );

        return fileId;
    }

    /**
     * @notice Mint HTS NFT for invoice
     * @param invoiceId The invoice ID
     * @param supplier The supplier address
     * @param amount Invoice amount
     * @param commodity Commodity type
     * @param country Country code
     * @return serialNumber The minted NFT serial number
     */
    function _mintInvoiceNFT(
        uint256 invoiceId,
        address supplier,
        uint256 amount,
        string memory commodity,
        string memory country
    ) private returns (int64 serialNumber) {
        // Check if using mock/uninitialized token (for testing/local dev)
        if (invoiceToken == address(0) || invoiceToken == address(uint160(uint256(keccak256("EARNX_INVOICE_NFT"))))) {
            // Return mock serial number
            return int64(uint64(invoiceId));
        }

        // Create NFT metadata
        bytes memory metadata = abi.encodePacked(
            '{"invoiceId":', _uint2str(invoiceId),
            ',"supplier":"', _addressToString(supplier),
            '","amount":', _uint2str(amount),
            ',"commodity":"', commodity,
            '","country":"', country,
            '","timestamp":', _uint2str(block.timestamp),
            '}'
        );

        bytes[] memory metadataArray = new bytes[](1);
        metadataArray[0] = metadata;

        // Mint NFT using HTS
        (int64 responseCode, , int64[] memory serialNumbers) = hts.mintToken(
            invoiceToken,
            0, // amount (for NFT this is 0)
            metadataArray
        );

        require(responseCode == 22, "NFT minting failed");
        require(serialNumbers.length > 0, "No serial number returned");

        return serialNumbers[0];
    }

    /**
     * @notice Convert uint to string
     * @param value The number to convert
     * @return String representation
     */
    function _uint2str(uint256 value) private pure returns (string memory) {
        if (value == 0) {
            return "0";
        }
        uint256 temp = value;
        uint256 digits;
        while (temp != 0) {
            digits++;
            temp /= 10;
        }
        bytes memory buffer = new bytes(digits);
        while (value != 0) {
            digits -= 1;
            buffer[digits] = bytes1(uint8(48 + uint256(value % 10)));
            value /= 10;
        }
        return string(buffer);
    }

    /**
     * @notice Convert address to string
     * @param addr The address to convert
     * @return String representation
     */
    function _addressToString(address addr) private pure returns (string memory) {
        bytes32 value = bytes32(uint256(uint160(addr)));
        bytes memory alphabet = "0123456789abcdef";
        bytes memory str = new bytes(42);
        str[0] = '0';
        str[1] = 'x';
        for (uint256 i = 0; i < 20; i++) {
            str[2+i*2] = alphabet[uint8(value[i + 12] >> 4)];
            str[3+i*2] = alphabet[uint8(value[i + 12] & 0x0f)];
        }
        return string(str);
    }

    /**
     * @notice Create investment audit trail on HCS
     * @param invoiceId The invoice ID
     * @param investor The investor address
     * @param amount Investment amount
     * @param expectedReturn Expected return
     * @return auditId The audit trail ID
     */
    function _createInvestmentAuditTrail(
        uint256 invoiceId,
        address investor,
        uint256 amount,
        uint256 expectedReturn
    ) private returns (bytes32 auditId) {
        require(address(hcs) != address(0), "HCS not initialized");

        bytes memory auditData = abi.encode(
            invoiceId,
            investor,
            amount,
            expectedReturn,
            block.timestamp
        );

        auditId = hcs.submitAuditTrail(
            investmentTopic,
            "INVESTMENT_MADE",
            auditData
        );

        processedAudits[auditId] = true;
        return auditId;
    }

    // ============ VIEW FUNCTIONS ============
    
    function getInvoice(uint256 invoiceId) external view returns (Invoice memory) {
        return invoices[invoiceId];
    }
    
    function getInvoiceInvestments(uint256 invoiceId) external view returns (Investment[] memory) {
        return invoiceInvestments[invoiceId];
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
        uint256 totalInvestments_,
        uint256 activeInvoices
    ) {
        totalInvoices = invoiceCounter;
        totalValueLocked_ = totalValueLocked;
        totalInvestments_ = totalInvestments;
        
        // Count active invoices
        for (uint i = 1; i <= invoiceCounter; i++) {
            if (invoices[i].status == InvoiceStatus.VERIFIED || 
                invoices[i].status == InvoiceStatus.FUNDED) {
                activeInvoices++;
            }
        }
        
        return (totalInvoices, totalValueLocked_, totalInvestments_, activeInvoices);
    }
    
    // ============ HCS VERIFICATION FUNCTIONS ============

    /**
     * @notice Process HCS verification result (called by HCS verification contract)
     * @param invoiceId The invoice that was verified
     * @param approved Whether the invoice was approved
     * @param buyer The verified buyer address
     */
    function processHCSVerificationResult(
        uint256 invoiceId,
        bool approved,
        address buyer
    ) external {
        require(msg.sender == address(hcsVerification), "Only HCS verification contract");
        require(invoices[invoiceId].id != 0, "Invoice does not exist");
        require(invoices[invoiceId].status == InvoiceStatus.HCS_VERIFICATION_REQUESTED, "Invalid status");

        if (approved) {
            invoices[invoiceId].status = InvoiceStatus.VERIFIED;
            invoices[invoiceId].buyer = buyer;
            invoices[invoiceId].verified = true;

            // Create audit trail for successful verification
            bytes32 auditId = hcs.submitAuditTrail(
                auditTopic,
                "INVOICE_VERIFIED_BY_HCS_CONSENSUS",
                abi.encode(invoiceId, buyer, block.timestamp)
            );

            emit InvoiceVerified(invoiceId, auditId, address(hcsVerification), block.timestamp);
        } else {
            invoices[invoiceId].status = InvoiceStatus.REJECTED;

            // Create audit trail for rejection
            bytes32 auditId = hcs.submitAuditTrail(
                auditTopic,
                "INVOICE_REJECTED_BY_HCS_CONSENSUS",
                abi.encode(invoiceId, block.timestamp)
            );

            emit InvoiceRejected(invoiceId, auditId, address(hcsVerification), block.timestamp);
        }
    }

    /**
     * @notice Check HCS verification status for an invoice
     * @param invoiceId The invoice to check
     * @return status Current verification status
     * @return hcsRequestId The HCS verification request ID
     */
    function getHCSVerificationStatus(uint256 invoiceId) external view returns (
        InvoiceStatus status,
        bytes32 hcsRequestId
    ) {
        Invoice memory invoice = invoices[invoiceId];
        return (invoice.status, invoice.hcsVerificationId);
    }

    // ============ ADMIN FUNCTIONS ============

    /**
     * @notice Manual admin verification (fallback method)
     * @param invoiceId The invoice to verify
     * @param buyer The buyer address
     */
    function verifyInvoiceManual(uint256 invoiceId, address buyer) external onlyOwner {
        require(invoices[invoiceId].id != 0, "Invoice does not exist");
        require(
            invoices[invoiceId].status == InvoiceStatus.PENDING ||
            invoices[invoiceId].status == InvoiceStatus.HCS_VERIFICATION_REQUESTED,
            "Invoice already processed"
        );

        invoices[invoiceId].status = InvoiceStatus.VERIFIED;
        invoices[invoiceId].buyer = buyer;
        invoices[invoiceId].verified = true;
        invoices[invoiceId].verificationMethod = VerificationMethod.MANUAL_ADMIN;

        // Create audit trail using HCS
        bytes32 auditId = hcs.submitAuditTrail(
            auditTopic,
            "INVOICE_VERIFIED_MANUALLY",
            abi.encode(invoiceId, buyer, msg.sender, block.timestamp)
        );
        processedAudits[auditId] = true;

        emit InvoiceVerified(invoiceId, auditId, msg.sender, block.timestamp);
        emit AuditTrailCreated(auditId, verificationTopic, "INVOICE_VERIFIED_MANUAL", msg.sender);
    }
    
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
    
    function version() external pure returns (string memory) {
        return "EarnXNativeSimple v1.0.0 - Native Hedera DLT Integration (Simplified)";
    }
}
