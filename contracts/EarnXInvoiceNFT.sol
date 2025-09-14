// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/**
 * @title EarnXInvoiceNFT
 * @notice NFT contract for tokenized African export invoices on Hedera DLT
 * @dev Each NFT represents a real-world trade invoice with embedded metadata
 */
contract EarnXInvoiceNFT {
    string public name = "EarnX Invoice NFT";
    string public symbol = "EXNFT";
    
    uint256 private _tokenIdCounter = 1;
    address public protocol;
    
    // IPFS metadata structure for Pinata integration
    struct IPFSMetadata {
        string imageHash;      // IPFS hash for NFT image
        string metadataHash;   // IPFS hash for complete metadata JSON
        string documentHash;   // IPFS hash for original invoice document
        uint256 lastUpdated;
        bool isUploaded;
    }
    
    // Core NFT data mappings
    mapping(uint256 => address) public tokenOwner;
    mapping(uint256 => string) public commodity;
    mapping(uint256 => uint256) public amount;
    mapping(uint256 => string) public exporterName;
    mapping(uint256 => string) public buyerName;
    mapping(uint256 => string) public destination;
    mapping(uint256 => uint256) public dueDate;
    mapping(uint256 => uint8) public status; 
    // Status: 0=Pending, 1=Chainlink Verified, 2=Committee Approved, 3=Investment Live, 4=Funded, 5=Completed
    mapping(uint256 => uint256) public createdAt;
    mapping(uint256 => uint256) public riskScore;
    mapping(uint256 => uint256) public finalAPR;
    
    // IPFS data mapping
    mapping(uint256 => IPFSMetadata) public ipfsData;
    
    // Approval mappings for ERC721 compatibility
    mapping(uint256 => address) private _tokenApprovals;
    mapping(address => mapping(address => bool)) private _operatorApprovals;
    
    // Events
    event InvoiceNFTMinted(uint256 indexed tokenId, address indexed to, string commodity, uint256 amount);
    event InvoiceStatusUpdated(uint256 indexed tokenId, uint8 newStatus);
    event InvoiceVerified(uint256 indexed tokenId, uint256 riskScore, uint256 apr);
    event IPFSMetadataUpdated(uint256 indexed tokenId, string imageHash, string metadataHash);
    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Approval(address indexed owner, address indexed approved, uint256 indexed tokenId);
    event ApprovalForAll(address indexed owner, address indexed operator, bool approved);
    
    modifier onlyProtocol() {
        require(msg.sender == protocol, "Only protocol can call this function");
        _;
    }
    
    modifier tokenExists(uint256 tokenId) {
        require(tokenOwner[tokenId] != address(0), "Token does not exist");
        _;
    }
    
    constructor() {
        // Protocol will be set after deployment
    }
    
    function setProtocolAddress(address _protocol) external {
        require(protocol == address(0), "Protocol already set");
        require(_protocol != address(0), "Invalid protocol address");
        protocol = _protocol;
    }
    
    // ============ MINTING FUNCTIONS ============
    
    function mintToSupplier(
        address to,
        uint256 invoiceId,
        string memory _commodity,
        uint256 _amount,
        string memory _exporterName,
        string memory _buyerName,
        string memory _destination,
        uint256 _dueDate,
        uint8 _status,
        uint256 _createdAt,
        uint256 _riskScore,
        uint256 _finalAPR
    ) external onlyProtocol returns (uint256) {
        require(to != address(0), "Cannot mint to zero address");
        
        uint256 tokenId = _tokenIdCounter;
        _tokenIdCounter++;
        
        // Set NFT data
        tokenOwner[tokenId] = to;
        commodity[tokenId] = _commodity;
        amount[tokenId] = _amount;
        exporterName[tokenId] = _exporterName;
        buyerName[tokenId] = _buyerName;
        destination[tokenId] = _destination;
        dueDate[tokenId] = _dueDate;
        status[tokenId] = _status;
        createdAt[tokenId] = _createdAt;
        riskScore[tokenId] = _riskScore;
        finalAPR[tokenId] = _finalAPR;
        
        emit Transfer(address(0), to, tokenId);
        emit InvoiceNFTMinted(tokenId, to, _commodity, _amount);
        
        return tokenId;
    }
    
    // ============ STATUS MANAGEMENT ============
    
    function updateStatus(uint256 tokenId, uint8 newStatus) external onlyProtocol tokenExists(tokenId) {
        require(newStatus <= 5, "Invalid status");
        status[tokenId] = newStatus;
        emit InvoiceStatusUpdated(tokenId, newStatus);
    }
    
    function verifyInvoice(uint256 tokenId, uint256 _riskScore, uint256 _apr) external onlyProtocol tokenExists(tokenId) {
        riskScore[tokenId] = _riskScore;
        finalAPR[tokenId] = _apr;
        status[tokenId] = 1; // Chainlink Verified
        emit InvoiceVerified(tokenId, _riskScore, _apr);
    }
    
    // ============ IPFS INTEGRATION ============
    
    function updateIPFSMetadata(
        uint256 tokenId,
        string memory imageHash,
        string memory metadataHash,
        string memory documentHash
    ) external onlyProtocol tokenExists(tokenId) {
        ipfsData[tokenId] = IPFSMetadata({
            imageHash: imageHash,
            metadataHash: metadataHash,
            documentHash: documentHash,
            lastUpdated: block.timestamp,
            isUploaded: true
        });
        
        emit IPFSMetadataUpdated(tokenId, imageHash, metadataHash);
    }
    
    // ============ ERC721 COMPATIBILITY ============
    
    function balanceOf(address owner) external view returns (uint256) {
        require(owner != address(0), "Query for zero address");
        uint256 count = 0;
        for (uint256 i = 1; i < _tokenIdCounter; i++) {
            if (tokenOwner[i] == owner) {
                count++;
            }
        }
        return count;
    }
    
    function ownerOf(uint256 tokenId) external view tokenExists(tokenId) returns (address) {
        return tokenOwner[tokenId];
    }
    
    function approve(address to, uint256 tokenId) external tokenExists(tokenId) {
        address owner = tokenOwner[tokenId];
        require(to != owner, "Approval to current owner");
        require(msg.sender == owner || _operatorApprovals[owner][msg.sender], "Not owner or approved");
        
        _tokenApprovals[tokenId] = to;
        emit Approval(owner, to, tokenId);
    }
    
    function getApproved(uint256 tokenId) external view tokenExists(tokenId) returns (address) {
        return _tokenApprovals[tokenId];
    }
    
    function setApprovalForAll(address operator, bool approved) external {
        require(operator != msg.sender, "Approve to caller");
        _operatorApprovals[msg.sender][operator] = approved;
        emit ApprovalForAll(msg.sender, operator, approved);
    }
    
    function isApprovedForAll(address owner, address operator) external view returns (bool) {
        return _operatorApprovals[owner][operator];
    }
    
    // ============ VIEW FUNCTIONS ============
    
    function totalSupply() external view returns (uint256) {
        return _tokenIdCounter - 1;
    }
    
    function tokenURI(uint256 tokenId) external view tokenExists(tokenId) returns (string memory) {
        IPFSMetadata memory metadata = ipfsData[tokenId];
        if (bytes(metadata.metadataHash).length > 0) {
            return string(abi.encodePacked("https://gateway.pinata.cloud/ipfs/", metadata.metadataHash));
        }
        return "";
    }
    
    function getInvoiceData(uint256 tokenId) external view tokenExists(tokenId) returns (
        string memory _commodity,
        uint256 _amount,
        string memory _exporterName,
        string memory _buyerName,
        string memory _destination,
        uint256 _dueDate,
        uint8 _status,
        uint256 _createdAt,
        uint256 _riskScore,
        uint256 _finalAPR
    ) {
        return (
            commodity[tokenId],
            amount[tokenId],
            exporterName[tokenId],
            buyerName[tokenId],
            destination[tokenId],
            dueDate[tokenId],
            status[tokenId],
            createdAt[tokenId],
            riskScore[tokenId],
            finalAPR[tokenId]
        );
    }
    
    function getIPFSData(uint256 tokenId) external view tokenExists(tokenId) returns (
        string memory imageHash,
        string memory metadataHash,
        string memory documentHash,
        uint256 lastUpdated,
        bool isUploaded
    ) {
        IPFSMetadata memory metadata = ipfsData[tokenId];
        return (
            metadata.imageHash,
            metadata.metadataHash,
            metadata.documentHash,
            metadata.lastUpdated,
            metadata.isUploaded
        );
    }
    
    // ============ UTILITY FUNCTIONS ============
    
    function exists(uint256 tokenId) external view returns (bool) {
        return tokenOwner[tokenId] != address(0);
    }
    
    function getTokensByOwner(address owner) external view returns (uint256[] memory) {
        uint256 tokenCount = 0;
        for (uint256 i = 1; i < _tokenIdCounter; i++) {
            if (tokenOwner[i] == owner) {
                tokenCount++;
            }
        }
        
        uint256[] memory tokens = new uint256[](tokenCount);
        uint256 index = 0;
        for (uint256 i = 1; i < _tokenIdCounter; i++) {
            if (tokenOwner[i] == owner) {
                tokens[index] = i;
                index++;
            }
        }
        
        return tokens;
    }
    
    // ============ PROTOCOL INFO ============
    
    function version() external pure returns (string memory) {
        return "EarnXInvoiceNFT v1.0.0 - Hedera DLT";
    }
}
