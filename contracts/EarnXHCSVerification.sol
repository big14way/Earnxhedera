// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "./interfaces/IHederaConsensusService.sol";

/**
 * @title EarnXHCSVerification
 * @notice Automated invoice verification using Hedera Consensus Service
 * @dev Leverages HCS for decentralized, consensus-based verification
 */
contract EarnXHCSVerification is ReentrancyGuard, Ownable {
    
    // ============ HEDERA CONSENSUS SERVICE ============
    IHederaConsensusService public immutable hcs;
    
    // ============ HCS TOPICS ============
    bytes32 public verificationTopic;      // Main verification consensus topic
    bytes32 public auditTopic;             // Audit trail topic
    bytes32 public oracleTopic;            // External data oracle topic
    
    // ============ VERIFICATION PARAMETERS ============
    uint256 public constant VERIFICATION_THRESHOLD = 3;     // Minimum consensus messages needed
    uint256 public constant VERIFICATION_WINDOW = 300;      // 5 minutes verification window
    uint256 public constant MIN_STAKE_AMOUNT = 1000e6;      // 1000 USDC minimum stake
    
    // ============ STRUCTS ============
    struct VerificationRequest {
        uint256 invoiceId;
        address supplier;
        uint256 amount;
        string commodity;
        string supplierCountry;
        string buyerCountry;
        bytes32[] documentHashes;
        uint256 submittedAt;
        uint256 consensusDeadline;
        VerificationStatus status;
        bytes32[] consensusMessages;
        uint256 positiveVotes;
        uint256 negativeVotes;
        address verifiedBuyer;
    }
    
    struct VerificationValidator {
        address validator;
        uint256 stakeAmount;
        uint256 reputation;
        bool active;
        uint256 totalVerifications;
        uint256 successfulVerifications;
        uint256 lastActivity;
    }
    
    struct ConsensusMessage {
        bytes32 messageId;
        address validator;
        uint256 invoiceId;
        bool approved;
        string reason;
        bytes32[] evidenceHashes;
        uint256 timestamp;
        bytes32 auditTrail;
    }
    
    enum VerificationStatus {
        PENDING,
        CONSENSUS_REACHED,
        VERIFIED,
        REJECTED,
        EXPIRED
    }
    
    // ============ MAPPINGS ============
    mapping(uint256 => VerificationRequest) public verificationRequests;
    mapping(address => VerificationValidator) public validators;
    mapping(bytes32 => ConsensusMessage) public consensusMessages;
    mapping(uint256 => bytes32[]) public invoiceConsensusMessages;
    mapping(address => uint256) public validatorStakes;
    
    // ============ ARRAYS ============
    address[] public activeValidators;
    uint256[] public pendingVerifications;
    
    // ============ EVENTS ============
    event VerificationRequested(
        uint256 indexed invoiceId,
        address indexed supplier,
        bytes32 indexed topicId,
        uint256 consensusDeadline
    );
    
    event ConsensusMessageReceived(
        bytes32 indexed messageId,
        uint256 indexed invoiceId,
        address indexed validator,
        bool approved,
        uint256 timestamp
    );
    
    event VerificationCompleted(
        uint256 indexed invoiceId,
        bool approved,
        uint256 positiveVotes,
        uint256 negativeVotes,
        bytes32 auditTrail
    );
    
    event ValidatorRegistered(
        address indexed validator,
        uint256 stakeAmount,
        uint256 timestamp
    );
    
    event ValidatorSlashed(
        address indexed validator,
        uint256 slashAmount,
        string reason
    );
    
    // ============ PROTOCOL INTEGRATION ============
    address public earnxProtocol;

    // ============ CONSTRUCTOR ============
    constructor(
        address _hcs,
        address _owner
    ) payable {
        hcs = IHederaConsensusService(_hcs);
        _transferOwnership(_owner);

        // Initialize HCS topics (simplified for testing)
        verificationTopic = keccak256(abi.encodePacked("EARNX_VERIFICATION", block.timestamp));
        auditTopic = keccak256(abi.encodePacked("EARNX_AUDIT", block.timestamp));
        oracleTopic = keccak256(abi.encodePacked("EARNX_ORACLE", block.timestamp));
    }

    /**
     * @notice Set the EarnX protocol contract address
     * @param _earnxProtocol The protocol contract address
     */
    function setEarnXProtocol(address _earnxProtocol) external onlyOwner {
        earnxProtocol = _earnxProtocol;
    }
    
    // ============ VERIFICATION FUNCTIONS ============
    
    /**
     * @notice Submit invoice for automated HCS verification
     * @param invoiceId The invoice ID to verify
     * @param supplier The supplier address
     * @param amount Invoice amount
     * @param commodity Trade commodity
     * @param supplierCountry Origin country
     * @param buyerCountry Destination country
     * @param documentHashes Array of document hashes
     * @return requestId The verification request ID
     */
    function requestVerification(
        uint256 invoiceId,
        address supplier,
        uint256 amount,
        string memory commodity,
        string memory supplierCountry,
        string memory buyerCountry,
        bytes32[] memory documentHashes
    ) external payable nonReentrant returns (bytes32 requestId) {
        require(amount > 0, "Invalid amount");
        require(documentHashes.length > 0, "Documents required");
        require(activeValidators.length >= VERIFICATION_THRESHOLD, "Insufficient validators");
        
        // Create verification request
        uint256 consensusDeadline = block.timestamp + VERIFICATION_WINDOW;
        
        verificationRequests[invoiceId] = VerificationRequest({
            invoiceId: invoiceId,
            supplier: supplier,
            amount: amount,
            commodity: commodity,
            supplierCountry: supplierCountry,
            buyerCountry: buyerCountry,
            documentHashes: documentHashes,
            submittedAt: block.timestamp,
            consensusDeadline: consensusDeadline,
            status: VerificationStatus.PENDING,
            consensusMessages: new bytes32[](0),
            positiveVotes: 0,
            negativeVotes: 0,
            verifiedBuyer: address(0)
        });
        
        pendingVerifications.push(invoiceId);
        
        // Submit verification request to HCS
        bytes memory verificationData = abi.encode(
            "VERIFICATION_REQUEST",
            invoiceId,
            supplier,
            amount,
            commodity,
            supplierCountry,
            buyerCountry,
            documentHashes,
            consensusDeadline
        );
        
        (bytes32 messageId, uint256 consensusTimestamp) = hcs.submitMessage{value: msg.value}(
            verificationTopic,
            verificationData
        );
        
        requestId = messageId;
        
        // Create audit trail
        bytes32 auditId = hcs.submitAuditTrail(
            auditTopic,
            "VERIFICATION_REQUESTED",
            abi.encode(invoiceId, supplier, consensusTimestamp)
        );
        
        emit VerificationRequested(invoiceId, supplier, verificationTopic, consensusDeadline);
        
        return requestId;
    }
    
    /**
     * @notice Submit consensus message for invoice verification
     * @param invoiceId The invoice to verify
     * @param approved Whether to approve the invoice
     * @param reason Verification reason/notes
     * @param evidenceHashes Supporting evidence hashes
     * @return messageId The consensus message ID
     */
    function submitConsensusMessage(
        uint256 invoiceId,
        bool approved,
        string memory reason,
        bytes32[] memory evidenceHashes
    ) external payable nonReentrant returns (bytes32 messageId) {
        require(validators[msg.sender].active, "Not an active validator");
        require(verificationRequests[invoiceId].status == VerificationStatus.PENDING, "Invalid status");
        require(block.timestamp <= verificationRequests[invoiceId].consensusDeadline, "Verification expired");
        
        // Create consensus message data
        bytes memory consensusData = abi.encode(
            "CONSENSUS_MESSAGE",
            invoiceId,
            msg.sender,
            approved,
            reason,
            evidenceHashes,
            block.timestamp
        );
        
        // Submit to HCS
        (messageId, ) = hcs.submitMessage{value: msg.value}(
            verificationTopic,
            consensusData
        );
        
        // Store consensus message
        consensusMessages[messageId] = ConsensusMessage({
            messageId: messageId,
            validator: msg.sender,
            invoiceId: invoiceId,
            approved: approved,
            reason: reason,
            evidenceHashes: evidenceHashes,
            timestamp: block.timestamp,
            auditTrail: bytes32(0)
        });
        
        // Add to invoice consensus messages
        verificationRequests[invoiceId].consensusMessages.push(messageId);
        invoiceConsensusMessages[invoiceId].push(messageId);
        
        // Update vote counts
        if (approved) {
            verificationRequests[invoiceId].positiveVotes++;
        } else {
            verificationRequests[invoiceId].negativeVotes++;
        }
        
        // Update validator stats
        validators[msg.sender].totalVerifications++;
        validators[msg.sender].lastActivity = block.timestamp;
        
        emit ConsensusMessageReceived(messageId, invoiceId, msg.sender, approved, block.timestamp);
        
        // Check if consensus reached
        _checkConsensusReached(invoiceId);
        
        return messageId;
    }

    // ============ CONSENSUS LOGIC ============

    /**
     * @notice Check if consensus has been reached for an invoice
     * @param invoiceId The invoice to check
     */
    function _checkConsensusReached(uint256 invoiceId) internal {
        VerificationRequest storage request = verificationRequests[invoiceId];

        uint256 totalVotes = request.positiveVotes + request.negativeVotes;

        // Check if minimum threshold reached
        if (totalVotes >= VERIFICATION_THRESHOLD) {
            bool approved = request.positiveVotes > request.negativeVotes;

            // Update status
            request.status = approved ? VerificationStatus.VERIFIED : VerificationStatus.REJECTED;

            // Create final audit trail
            bytes32 auditId = hcs.submitAuditTrail(
                auditTopic,
                approved ? "INVOICE_VERIFIED" : "INVOICE_REJECTED",
                abi.encode(invoiceId, request.positiveVotes, request.negativeVotes, block.timestamp)
            );

            // Remove from pending
            _removePendingVerification(invoiceId);

            // Update validator reputations
            _updateValidatorReputations(invoiceId, approved);

            // Notify main protocol if connected
            if (earnxProtocol != address(0)) {
                _notifyProtocol(invoiceId, approved, request.verifiedBuyer);
            }

            emit VerificationCompleted(
                invoiceId,
                approved,
                request.positiveVotes,
                request.negativeVotes,
                auditId
            );
        }
    }

    /**
     * @notice Manually process verification result (for testing)
     * @param invoiceId The invoice ID
     * @param approved Whether approved
     * @param buyerAddress The buyer address
     */
    function processHCSVerificationResult(
        uint256 invoiceId,
        bool approved,
        address buyerAddress
    ) external onlyOwner {
        require(earnxProtocol != address(0), "Protocol not set");

        // Update the verification request
        VerificationRequest storage request = verificationRequests[invoiceId];
        request.status = approved ? VerificationStatus.VERIFIED : VerificationStatus.REJECTED;
        request.verifiedBuyer = buyerAddress;

        // Notify the main protocol
        _notifyProtocol(invoiceId, approved, buyerAddress);
    }

    /**
     * @notice Process expired verification requests
     * @param invoiceId The invoice to expire
     */
    function expireVerification(uint256 invoiceId) external {
        VerificationRequest storage request = verificationRequests[invoiceId];
        require(request.status == VerificationStatus.PENDING, "Not pending");
        require(block.timestamp > request.consensusDeadline, "Not expired");

        request.status = VerificationStatus.EXPIRED;
        _removePendingVerification(invoiceId);

        // Slash validators who didn't participate
        _slashInactiveValidators(invoiceId);

        // Create audit trail
        hcs.submitAuditTrail(
            auditTopic,
            "VERIFICATION_EXPIRED",
            abi.encode(invoiceId, block.timestamp)
        );
    }

    // ============ VALIDATOR MANAGEMENT ============

    /**
     * @notice Register as a verification validator
     * @param stakeAmount Amount to stake (minimum 1000 USDC)
     */
    function registerValidator(uint256 stakeAmount) external payable {
        require(stakeAmount >= MIN_STAKE_AMOUNT, "Insufficient stake");
        require(!validators[msg.sender].active, "Already registered");

        // Transfer stake (assuming USDC token integration)
        validatorStakes[msg.sender] = stakeAmount;

        validators[msg.sender] = VerificationValidator({
            validator: msg.sender,
            stakeAmount: stakeAmount,
            reputation: 1000, // Starting reputation
            active: true,
            totalVerifications: 0,
            successfulVerifications: 0,
            lastActivity: block.timestamp
        });

        activeValidators.push(msg.sender);

        // Create audit trail
        hcs.submitAuditTrail(
            auditTopic,
            "VALIDATOR_REGISTERED",
            abi.encode(msg.sender, stakeAmount, block.timestamp)
        );

        emit ValidatorRegistered(msg.sender, stakeAmount, block.timestamp);
    }

    /**
     * @notice Deactivate a validator
     */
    function deactivateValidator() external {
        require(validators[msg.sender].active, "Not active");

        validators[msg.sender].active = false;
        _removeActiveValidator(msg.sender);

        // Return stake (minus any slashing)
        uint256 stakeToReturn = validatorStakes[msg.sender];
        validatorStakes[msg.sender] = 0;

        // Transfer stake back (implementation depends on token integration)

        hcs.submitAuditTrail(
            auditTopic,
            "VALIDATOR_DEACTIVATED",
            abi.encode(msg.sender, stakeToReturn, block.timestamp)
        );
    }

    // ============ INTERNAL FUNCTIONS ============

    function initializeTopics() external payable onlyOwner {
        // Create verification topic
        verificationTopic = hcs.createTopic{value: msg.value / 3}(
            "EarnX Invoice Verification Consensus",
            address(this),
            address(0), // Public submission
            365 days
        );

        // Create audit topic
        auditTopic = hcs.createTopic{value: msg.value / 3}(
            "EarnX Verification Audit Trail",
            address(this),
            address(this), // Only this contract can submit
            365 days
        );

        // Create oracle topic
        oracleTopic = hcs.createTopic{value: msg.value / 3}(
            "EarnX External Data Oracle",
            address(this),
            address(0), // Public submission for oracles
            365 days
        );
    }

    function _updateValidatorReputations(uint256 invoiceId, bool finalResult) internal {
        bytes32[] memory messages = invoiceConsensusMessages[invoiceId];

        for (uint256 i = 0; i < messages.length; i++) {
            ConsensusMessage memory message = consensusMessages[messages[i]];
            VerificationValidator storage validator = validators[message.validator];

            if (message.approved == finalResult) {
                // Correct vote - increase reputation
                validator.reputation += 10;
                validator.successfulVerifications++;
            } else {
                // Incorrect vote - decrease reputation
                if (validator.reputation > 10) {
                    validator.reputation -= 10;
                }
            }
        }
    }

    function _slashInactiveValidators(uint256 invoiceId) internal {
        // Implementation for slashing validators who didn't participate
        // This would reduce their stake and reputation
    }

    function _notifyProtocol(uint256 invoiceId, bool approved, address buyerAddress) internal {
        // Call the main protocol's processHCSVerificationResult function
        (bool success, bytes memory returnData) = earnxProtocol.call(
            abi.encodeWithSignature(
                "processHCSVerificationResult(uint256,bool,address)",
                invoiceId,
                approved,
                buyerAddress
            )
        );

        if (!success) {
            // If returnData has content, it's a revert reason
            if (returnData.length > 0) {
                // Bubble up the revert reason
                assembly {
                    let returnDataSize := mload(returnData)
                    revert(add(32, returnData), returnDataSize)
                }
            } else {
                revert("Failed to notify protocol");
            }
        }
    }

    function _removePendingVerification(uint256 invoiceId) internal {
        for (uint256 i = 0; i < pendingVerifications.length; i++) {
            if (pendingVerifications[i] == invoiceId) {
                pendingVerifications[i] = pendingVerifications[pendingVerifications.length - 1];
                pendingVerifications.pop();
                break;
            }
        }
    }

    function _removeActiveValidator(address validator) internal {
        for (uint256 i = 0; i < activeValidators.length; i++) {
            if (activeValidators[i] == validator) {
                activeValidators[i] = activeValidators[activeValidators.length - 1];
                activeValidators.pop();
                break;
            }
        }
    }

    // ============ VIEW FUNCTIONS ============

    function getVerificationRequest(uint256 invoiceId) external view returns (VerificationRequest memory) {
        return verificationRequests[invoiceId];
    }

    function getActiveValidators() external view returns (address[] memory) {
        return activeValidators;
    }

    function getPendingVerifications() external view returns (uint256[] memory) {
        return pendingVerifications;
    }

    function getConsensusMessages(uint256 invoiceId) external view returns (bytes32[] memory) {
        return invoiceConsensusMessages[invoiceId];
    }
}
