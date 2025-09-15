// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "./interfaces/IHederaConsensusService.sol";
import "./interfaces/IHederaFileService.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title EarnXHederaVerification
 * @notice Pure Hedera-native verification using HCS and HFS
 * @dev No external oracles needed - uses Hedera's native consensus and file services
 */
contract EarnXHederaVerification is Ownable {
    
    // ============ HEDERA SERVICES ============
    IHederaConsensusService public immutable hcs;
    IHederaFileService public immutable hfs;
    
    // ============ HCS TOPICS ============
    bytes32 public verificationTopic;
    bytes32 public documentTopic;
    bytes32 public auditTopic;
    
    // ============ VERIFICATION STATES ============
    enum VerificationStatus {
        PENDING,
        DOCUMENT_UPLOADED,
        CONSENSUS_REACHED,
        VERIFIED,
        REJECTED
    }
    
    // ============ STRUCTURES ============
    struct VerificationRequest {
        uint256 invoiceId;
        address requester;
        address[] validators;
        mapping(address => bool) validatorApprovals;
        uint256 approvalCount;
        uint256 requiredApprovals;
        VerificationStatus status;
        bytes32 documentHash;
        bytes32 hfsFileId;
        uint256 timestamp;
        string metadata;
    }
    
    struct Validator {
        address validatorAddress;
        string name;
        uint256 reputation;
        bool active;
        uint256 verificationsCompleted;
    }
    
    // ============ STATE VARIABLES ============
    mapping(uint256 => VerificationRequest) public verificationRequests;
    mapping(address => Validator) public validators;
    address[] public validatorList;
    
    uint256 public verificationCounter;
    uint256 public minimumValidators = 3;
    uint256 public consensusThreshold = 67; // 67% consensus required
    
    // ============ EVENTS ============
    event VerificationRequested(
        uint256 indexed verificationId,
        uint256 indexed invoiceId,
        address indexed requester,
        bytes32 documentHash
    );
    
    event DocumentUploaded(
        uint256 indexed verificationId,
        bytes32 indexed hfsFileId,
        bytes32 documentHash
    );
    
    event ValidatorApproval(
        uint256 indexed verificationId,
        address indexed validator,
        bool approved,
        string reason
    );
    
    event VerificationCompleted(
        uint256 indexed verificationId,
        uint256 indexed invoiceId,
        VerificationStatus status,
        uint256 approvalCount,
        uint256 totalValidators
    );
    
    event HCSMessageSubmitted(
        bytes32 indexed topicId,
        bytes32 indexed messageHash,
        string messageType
    );
    
    // ============ CONSTRUCTOR ============
    constructor(
        address _hcs,
        address _hfs
    ) {
        hcs = IHederaConsensusService(_hcs);
        hfs = IHederaFileService(_hfs);
        
        _initializeHCSTopics();
    }
    
    // ============ INITIALIZATION ============
    function _initializeHCSTopics() private {
        // Create verification consensus topic
        verificationTopic = hcs.createTopic(
            "EarnX Verification Consensus",
            address(this),
            address(this),
            31536000 // 1 year
        );
        
        // Create document verification topic
        documentTopic = hcs.createTopic(
            "EarnX Document Verification",
            address(this),
            address(0), // Public readable
            31536000
        );
        
        // Create audit trail topic
        auditTopic = hcs.createTopic(
            "EarnX Verification Audit",
            address(this),
            address(0), // Public readable
            31536000
        );
    }
    
    // ============ VALIDATOR MANAGEMENT ============
    function addValidator(
        address validatorAddress,
        string memory name
    ) external onlyOwner {
        require(!validators[validatorAddress].active, "Validator already exists");
        
        validators[validatorAddress] = Validator({
            validatorAddress: validatorAddress,
            name: name,
            reputation: 100, // Starting reputation
            active: true,
            verificationsCompleted: 0
        });
        
        validatorList.push(validatorAddress);
    }
    
    function removeValidator(address validatorAddress) external onlyOwner {
        require(validators[validatorAddress].active, "Validator not active");
        validators[validatorAddress].active = false;
    }
    
    // ============ VERIFICATION PROCESS ============
    
    /**
     * @notice Request verification for an invoice using Hedera consensus
     * @param invoiceId The invoice ID to verify
     * @param documentHash Hash of the supporting documents
     * @param metadata Additional verification metadata
     */
    function requestVerification(
        uint256 invoiceId,
        bytes32 documentHash,
        string memory metadata
    ) external returns (uint256 verificationId) {
        verificationCounter++;
        verificationId = verificationCounter;
        
        VerificationRequest storage request = verificationRequests[verificationId];
        request.invoiceId = invoiceId;
        request.requester = msg.sender;
        request.status = VerificationStatus.PENDING;
        request.documentHash = documentHash;
        request.timestamp = block.timestamp;
        request.metadata = metadata;
        
        // Select validators (simplified - in production, use more sophisticated selection)
        uint256 validatorCount = validatorList.length;
        require(validatorCount >= minimumValidators, "Insufficient validators");
        
        uint256 selectedValidators = validatorCount > 5 ? 5 : validatorCount;
        request.requiredApprovals = (selectedValidators * consensusThreshold) / 100;
        
        for (uint256 i = 0; i < selectedValidators; i++) {
            request.validators.push(validatorList[i]);
        }
        
        // Submit to HCS for transparency
        bytes memory message = abi.encode(
            "VERIFICATION_REQUESTED",
            verificationId,
            invoiceId,
            msg.sender,
            documentHash,
            block.timestamp
        );
        
        (bytes32 messageHash, ) = hcs.submitMessage(verificationTopic, message);
        
        emit VerificationRequested(verificationId, invoiceId, msg.sender, documentHash);
        emit HCSMessageSubmitted(verificationTopic, messageHash, "VERIFICATION_REQUESTED");
        
        return verificationId;
    }
    
    /**
     * @notice Upload supporting documents to HFS
     * @param verificationId The verification request ID
     * @param documentContent The document content to store
     */
    function uploadDocument(
        uint256 verificationId,
        bytes memory documentContent
    ) external {
        VerificationRequest storage request = verificationRequests[verificationId];
        require(request.requester == msg.sender, "Only requester can upload");
        require(request.status == VerificationStatus.PENDING, "Invalid status");
        
        // Store document on HFS
        address[] memory keys = new address[](1);
        keys[0] = msg.sender;
        bytes32 fileId = hfs.createFile(
            documentContent,
            "EarnX Invoice Verification Document",
            keys,
            block.timestamp + 31536000 // 1 year expiry
        );
        
        request.hfsFileId = fileId;
        request.status = VerificationStatus.DOCUMENT_UPLOADED;
        
        // Submit to HCS
        bytes memory message = abi.encode(
            "DOCUMENT_UPLOADED",
            verificationId,
            fileId,
            request.documentHash,
            block.timestamp
        );
        
        (bytes32 messageHash, ) = hcs.submitMessage(documentTopic, message);
        
        emit DocumentUploaded(verificationId, fileId, request.documentHash);
        emit HCSMessageSubmitted(documentTopic, messageHash, "DOCUMENT_UPLOADED");
    }
    
    /**
     * @notice Validator submits approval/rejection
     * @param verificationId The verification request ID
     * @param approved Whether the validator approves
     * @param reason Reason for the decision
     */
    function submitValidation(
        uint256 verificationId,
        bool approved,
        string memory reason
    ) external {
        VerificationRequest storage request = verificationRequests[verificationId];
        require(validators[msg.sender].active, "Not an active validator");
        require(!request.validatorApprovals[msg.sender], "Already validated");
        require(
            request.status == VerificationStatus.DOCUMENT_UPLOADED || 
            request.status == VerificationStatus.CONSENSUS_REACHED,
            "Invalid status for validation"
        );
        
        // Check if validator is assigned to this request
        bool isAssigned = false;
        for (uint256 i = 0; i < request.validators.length; i++) {
            if (request.validators[i] == msg.sender) {
                isAssigned = true;
                break;
            }
        }
        require(isAssigned, "Validator not assigned to this request");
        
        request.validatorApprovals[msg.sender] = approved;
        if (approved) {
            request.approvalCount++;
        }
        
        // Update validator stats
        validators[msg.sender].verificationsCompleted++;
        if (approved) {
            validators[msg.sender].reputation += 1;
        }
        
        // Check if consensus reached
        if (request.approvalCount >= request.requiredApprovals) {
            request.status = VerificationStatus.VERIFIED;
        } else if (request.validators.length - request.approvalCount < request.requiredApprovals) {
            // Not enough remaining validators to reach consensus
            request.status = VerificationStatus.REJECTED;
        } else {
            request.status = VerificationStatus.CONSENSUS_REACHED;
        }
        
        // Submit to HCS
        bytes memory message = abi.encode(
            "VALIDATOR_DECISION",
            verificationId,
            msg.sender,
            approved,
            reason,
            request.approvalCount,
            block.timestamp
        );
        
        (bytes32 messageHash, ) = hcs.submitMessage(verificationTopic, message);
        
        emit ValidatorApproval(verificationId, msg.sender, approved, reason);
        emit HCSMessageSubmitted(verificationTopic, messageHash, "VALIDATOR_DECISION");
        
        // If verification completed, emit final event
        if (request.status == VerificationStatus.VERIFIED || request.status == VerificationStatus.REJECTED) {
            emit VerificationCompleted(
                verificationId,
                request.invoiceId,
                request.status,
                request.approvalCount,
                request.validators.length
            );
            
            // Final audit message
            bytes memory auditMessage = abi.encode(
                "VERIFICATION_COMPLETED",
                verificationId,
                request.invoiceId,
                request.status,
                request.approvalCount,
                request.validators.length,
                block.timestamp
            );
            
            (bytes32 auditHash, ) = hcs.submitMessage(auditTopic, auditMessage);
            emit HCSMessageSubmitted(auditTopic, auditHash, "VERIFICATION_COMPLETED");
        }
    }
    
    // ============ VIEW FUNCTIONS ============
    
    function getVerificationStatus(uint256 verificationId) external view returns (
        uint256 invoiceId,
        address requester,
        VerificationStatus status,
        uint256 approvalCount,
        uint256 requiredApprovals,
        uint256 totalValidators,
        bytes32 documentHash,
        bytes32 hfsFileId
    ) {
        VerificationRequest storage request = verificationRequests[verificationId];
        return (
            request.invoiceId,
            request.requester,
            request.status,
            request.approvalCount,
            request.requiredApprovals,
            request.validators.length,
            request.documentHash,
            request.hfsFileId
        );
    }
    
    function getValidatorInfo(address validatorAddress) external view returns (
        string memory name,
        uint256 reputation,
        bool active,
        uint256 verificationsCompleted
    ) {
        Validator memory validator = validators[validatorAddress];
        return (
            validator.name,
            validator.reputation,
            validator.active,
            validator.verificationsCompleted
        );
    }
    
    function getActiveValidators() external view returns (address[] memory) {
        uint256 activeCount = 0;
        for (uint256 i = 0; i < validatorList.length; i++) {
            if (validators[validatorList[i]].active) {
                activeCount++;
            }
        }
        
        address[] memory activeValidators = new address[](activeCount);
        uint256 index = 0;
        for (uint256 i = 0; i < validatorList.length; i++) {
            if (validators[validatorList[i]].active) {
                activeValidators[index] = validatorList[i];
                index++;
            }
        }
        
        return activeValidators;
    }
    
    // ============ ADMIN FUNCTIONS ============
    
    function updateConsensusThreshold(uint256 newThreshold) external onlyOwner {
        require(newThreshold > 50 && newThreshold <= 100, "Invalid threshold");
        consensusThreshold = newThreshold;
    }
    
    function updateMinimumValidators(uint256 newMinimum) external onlyOwner {
        require(newMinimum >= 1, "Invalid minimum");
        minimumValidators = newMinimum;
    }
    
    // ============ VERSION INFO ============
    function version() external pure returns (string memory) {
        return "EarnXHederaVerification v1.0.0 - Pure Hedera Native Verification";
    }
}
