// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.19;

/**
 * @title IHederaConsensusService
 * @notice Interface for Hedera Consensus Service (HCS) integration
 * @dev HCS provides immutable audit trails and consensus messaging
 */
interface IHederaConsensusService {
    
    // ============ EVENTS ============
    
    event MessageSubmitted(
        bytes32 indexed topicId,
        address indexed sender,
        bytes32 indexed messageHash,
        uint256 timestamp,
        bytes message
    );
    
    event TopicCreated(
        bytes32 indexed topicId,
        address indexed creator,
        string memo,
        uint256 timestamp
    );
    
    event TopicUpdated(
        bytes32 indexed topicId,
        address indexed updater,
        string newMemo,
        uint256 timestamp
    );
    
    // ============ STRUCTS ============
    
    struct TopicInfo {
        bytes32 topicId;
        string memo;
        address adminKey;
        address submitKey;
        uint64 autoRenewPeriod;
        address autoRenewAccount;
        uint256 sequenceNumber;
        uint256 runningHash;
        uint256 expirationTime;
        bool deleted;
    }
    
    struct ConsensusMessage {
        bytes32 topicId;
        uint256 consensusTimestamp;
        bytes message;
        bytes32 runningHash;
        uint256 sequenceNumber;
        address sender;
    }
    
    struct AuditTrail {
        bytes32 messageId;
        bytes32 topicId;
        address actor;
        string action;
        bytes data;
        uint256 timestamp;
        bytes32 previousHash;
        bytes32 currentHash;
    }
    
    // ============ TOPIC MANAGEMENT ============
    
    /**
     * @notice Create a new HCS topic for consensus messaging
     * @param memo Description of the topic
     * @param adminKey Address that can manage the topic
     * @param submitKey Address that can submit messages (address(0) for public)
     * @param autoRenewPeriod Auto-renewal period in seconds
     * @return topicId The created topic ID
     */
    function createTopic(
        string memory memo,
        address adminKey,
        address submitKey,
        uint64 autoRenewPeriod
    ) external payable returns (bytes32 topicId);
    
    /**
     * @notice Update topic information
     * @param topicId The topic to update
     * @param newMemo New description
     * @param newAdminKey New admin key (address(0) to remove)
     * @param newSubmitKey New submit key (address(0) for public)
     */
    function updateTopic(
        bytes32 topicId,
        string memory newMemo,
        address newAdminKey,
        address newSubmitKey
    ) external;
    
    /**
     * @notice Delete a topic
     * @param topicId The topic to delete
     */
    function deleteTopic(bytes32 topicId) external;
    
    /**
     * @notice Get topic information
     * @param topicId The topic to query
     * @return info Topic information
     */
    function getTopicInfo(bytes32 topicId) external view returns (TopicInfo memory info);
    
    // ============ MESSAGE SUBMISSION ============
    
    /**
     * @notice Submit a message to HCS topic
     * @param topicId The topic to submit to
     * @param message The message content
     * @return messageId Unique message identifier
     * @return consensusTimestamp When consensus was reached
     */
    function submitMessage(
        bytes32 topicId,
        bytes memory message
    ) external payable returns (bytes32 messageId, uint256 consensusTimestamp);
    
    /**
     * @notice Submit a structured audit trail message
     * @param topicId The audit topic
     * @param action Description of the action
     * @param data Associated data
     * @return auditId Unique audit trail identifier
     */
    function submitAuditTrail(
        bytes32 topicId,
        string memory action,
        bytes memory data
    ) external payable returns (bytes32 auditId);
    
    /**
     * @notice Submit multiple messages atomically
     * @param topicId The topic to submit to
     * @param messages Array of messages
     * @return messageIds Array of message identifiers
     */
    function submitMessages(
        bytes32 topicId,
        bytes[] memory messages
    ) external payable returns (bytes32[] memory messageIds);
    
    // ============ MESSAGE QUERIES ============
    
    /**
     * @notice Get a specific consensus message
     * @param messageId The message identifier
     * @return message The consensus message
     */
    function getMessage(bytes32 messageId) external view returns (ConsensusMessage memory message);
    
    /**
     * @notice Get messages from a topic within a time range
     * @param topicId The topic to query
     * @param startTime Start timestamp
     * @param endTime End timestamp
     * @param limit Maximum number of messages
     * @return messages Array of consensus messages
     */
    function getMessages(
        bytes32 topicId,
        uint256 startTime,
        uint256 endTime,
        uint256 limit
    ) external view returns (ConsensusMessage[] memory messages);
    
    /**
     * @notice Get audit trail for a specific entity
     * @param topicId The audit topic
     * @param entityId The entity identifier
     * @param limit Maximum number of entries
     * @return trails Array of audit trail entries
     */
    function getAuditTrail(
        bytes32 topicId,
        bytes32 entityId,
        uint256 limit
    ) external view returns (AuditTrail[] memory trails);
    
    /**
     * @notice Verify message integrity using running hash
     * @param messageId The message to verify
     * @param expectedHash Expected running hash
     * @return isValid Whether the message is valid
     */
    function verifyMessage(
        bytes32 messageId,
        bytes32 expectedHash
    ) external view returns (bool isValid);
    
    // ============ SUBSCRIPTION MANAGEMENT ============
    
    /**
     * @notice Subscribe to topic messages (for off-chain listeners)
     * @param topicId The topic to subscribe to
     * @param callback Callback contract address
     */
    function subscribeTopic(bytes32 topicId, address callback) external;
    
    /**
     * @notice Unsubscribe from topic messages
     * @param topicId The topic to unsubscribe from
     */
    function unsubscribeTopic(bytes32 topicId) external;
    
    /**
     * @notice Get topic subscribers
     * @param topicId The topic to query
     * @return subscribers Array of subscriber addresses
     */
    function getSubscribers(bytes32 topicId) external view returns (address[] memory subscribers);
    
    // ============ UTILITY FUNCTIONS ============
    
    /**
     * @notice Calculate message hash for verification
     * @param message The message content
     * @param previousHash Previous running hash
     * @return messageHash The calculated hash
     */
    function calculateMessageHash(
        bytes memory message,
        bytes32 previousHash
    ) external pure returns (bytes32 messageHash);
    
    /**
     * @notice Get current network consensus timestamp
     * @return timestamp Current consensus timestamp
     */
    function getConsensusTimestamp() external view returns (uint256 timestamp);
    
    /**
     * @notice Check if an address can submit to a topic
     * @param topicId The topic to check
     * @param sender The address to check
     * @return canSubmit Whether the address can submit
     */
    function canSubmitToTopic(
        bytes32 topicId,
        address sender
    ) external view returns (bool canSubmit);
}
