// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.19;

import "../interfaces/IHederaConsensusService.sol";

/**
 * @title MockHederaConsensusService
 * @notice Mock implementation of Hedera Consensus Service for testing
 */
contract MockHederaConsensusService is IHederaConsensusService {
    
    uint256 private topicCounter = 1;
    uint256 private messageCounter = 1;
    uint256 private auditCounter = 1;
    
    mapping(bytes32 => TopicInfo) private topics;
    mapping(bytes32 => ConsensusMessage) private messages;
    mapping(bytes32 => AuditTrail) private auditTrails;
    mapping(bytes32 => address[]) private topicSubscribers;
    mapping(bytes32 => bytes32[]) private topicMessages;
    
    function createTopic(
        string memory memo,
        address adminKey,
        address submitKey,
        uint64 autoRenewPeriod
    ) external payable override returns (bytes32 topicId) {
        topicId = keccak256(abi.encodePacked(block.timestamp, topicCounter, msg.sender));
        topicCounter++;
        
        topics[topicId] = TopicInfo({
            topicId: topicId,
            memo: memo,
            adminKey: adminKey,
            submitKey: submitKey,
            autoRenewPeriod: autoRenewPeriod,
            autoRenewAccount: msg.sender,
            sequenceNumber: 0,
            runningHash: 0,
            expirationTime: block.timestamp + autoRenewPeriod,
            deleted: false
        });
        
        emit TopicCreated(topicId, msg.sender, memo, block.timestamp);
        return topicId;
    }
    
    function updateTopic(
        bytes32 topicId,
        string memory newMemo,
        address newAdminKey,
        address newSubmitKey
    ) external override {
        require(topics[topicId].adminKey == msg.sender, "Not authorized");
        
        topics[topicId].memo = newMemo;
        topics[topicId].adminKey = newAdminKey;
        topics[topicId].submitKey = newSubmitKey;
        
        emit TopicUpdated(topicId, msg.sender, newMemo, block.timestamp);
    }
    
    function deleteTopic(bytes32 topicId) external override {
        require(topics[topicId].adminKey == msg.sender, "Not authorized");
        topics[topicId].deleted = true;
    }
    
    function getTopicInfo(bytes32 topicId) external view override returns (TopicInfo memory info) {
        return topics[topicId];
    }
    
    function submitMessage(
        bytes32 topicId,
        bytes memory message
    ) external payable override returns (bytes32 messageId, uint256 consensusTimestamp) {
        require(!topics[topicId].deleted, "Topic deleted");
        require(
            topics[topicId].submitKey == address(0) || 
            topics[topicId].submitKey == msg.sender ||
            topics[topicId].adminKey == msg.sender,
            "Not authorized to submit"
        );
        
        messageId = keccak256(abi.encodePacked(block.timestamp, messageCounter, topicId, message));
        messageCounter++;
        consensusTimestamp = block.timestamp;
        
        // Update topic sequence and running hash
        topics[topicId].sequenceNumber++;
        topics[topicId].runningHash = uint256(keccak256(abi.encodePacked(
            topics[topicId].runningHash,
            message,
            consensusTimestamp
        )));
        
        // Store message
        messages[messageId] = ConsensusMessage({
            topicId: topicId,
            consensusTimestamp: consensusTimestamp,
            message: message,
            runningHash: bytes32(topics[topicId].runningHash),
            sequenceNumber: topics[topicId].sequenceNumber,
            sender: msg.sender
        });
        
        // Add to topic messages
        topicMessages[topicId].push(messageId);
        
        emit MessageSubmitted(topicId, msg.sender, messageId, consensusTimestamp, message);
        
        return (messageId, consensusTimestamp);
    }
    
    function submitAuditTrail(
        bytes32 topicId,
        string memory action,
        bytes memory data
    ) external payable override returns (bytes32 auditId) {
        auditId = keccak256(abi.encodePacked(block.timestamp, auditCounter, topicId, action));
        auditCounter++;
        
        // Get previous audit hash for chaining
        bytes32 previousHash = bytes32(0);
        if (auditCounter > 1) {
            // In a real implementation, this would be the hash of the previous audit
            previousHash = keccak256(abi.encodePacked(auditCounter - 1));
        }
        
        bytes32 currentHash = keccak256(abi.encodePacked(
            previousHash,
            msg.sender,
            action,
            data,
            block.timestamp
        ));
        
        auditTrails[auditId] = AuditTrail({
            messageId: auditId,
            topicId: topicId,
            actor: msg.sender,
            action: action,
            data: data,
            timestamp: block.timestamp,
            previousHash: previousHash,
            currentHash: currentHash
        });
        
        // Also submit as regular message
        bytes memory auditMessage = abi.encode(msg.sender, action, data, block.timestamp);
        this.submitMessage{value: msg.value}(topicId, auditMessage);
        
        return auditId;
    }
    
    function submitMessages(
        bytes32 topicId,
        bytes[] memory messageList
    ) external payable override returns (bytes32[] memory messageIds) {
        messageIds = new bytes32[](messageList.length);
        
        for (uint i = 0; i < messageList.length; i++) {
            (bytes32 messageId, ) = this.submitMessage{value: msg.value / messageList.length}(
                topicId, 
                messageList[i]
            );
            messageIds[i] = messageId;
        }
        
        return messageIds;
    }
    
    function getMessage(bytes32 messageId) external view override returns (ConsensusMessage memory message) {
        return messages[messageId];
    }
    
    function getMessages(
        bytes32 topicId,
        uint256 startTime,
        uint256 endTime,
        uint256 limit
    ) external view override returns (ConsensusMessage[] memory messageList) {
        bytes32[] memory topicMessageIds = topicMessages[topicId];
        uint256 count = 0;
        
        // Count messages in time range
        for (uint i = 0; i < topicMessageIds.length && count < limit; i++) {
            ConsensusMessage memory message = messages[topicMessageIds[i]];
            if (message.consensusTimestamp >= startTime && message.consensusTimestamp <= endTime) {
                count++;
            }
        }

        // Create result array
        messageList = new ConsensusMessage[](count);
        uint256 index = 0;

        for (uint i = 0; i < topicMessageIds.length && index < count; i++) {
            ConsensusMessage memory message = messages[topicMessageIds[i]];
            if (message.consensusTimestamp >= startTime && message.consensusTimestamp <= endTime) {
                messageList[index] = message;
                index++;
            }
        }
        
        return messageList;
    }
    
    function getAuditTrail(
        bytes32 topicId,
        bytes32 entityId,
        uint256 limit
    ) external view override returns (AuditTrail[] memory trails) {
        // Simplified implementation - return all audit trails for the topic
        bytes32[] memory topicMessageIds = topicMessages[topicId];
        uint256 count = 0;
        
        // Count audit trails
        for (uint i = 0; i < topicMessageIds.length && count < limit; i++) {
            if (auditTrails[topicMessageIds[i]].messageId != bytes32(0)) {
                count++;
            }
        }
        
        // Create result array
        trails = new AuditTrail[](count);
        uint256 index = 0;
        
        for (uint i = 0; i < topicMessageIds.length && index < count; i++) {
            AuditTrail memory trail = auditTrails[topicMessageIds[i]];
            if (trail.messageId != bytes32(0)) {
                trails[index] = trail;
                index++;
            }
        }
        
        return trails;
    }
    
    function verifyMessage(
        bytes32 messageId,
        bytes32 expectedHash
    ) external view override returns (bool isValid) {
        ConsensusMessage memory message = messages[messageId];
        return message.runningHash == expectedHash;
    }
    
    function subscribeTopic(bytes32 topicId, address callback) external override {
        topicSubscribers[topicId].push(callback);
    }
    
    function unsubscribeTopic(bytes32 topicId) external override {
        address[] storage subscribers = topicSubscribers[topicId];
        for (uint i = 0; i < subscribers.length; i++) {
            if (subscribers[i] == msg.sender) {
                subscribers[i] = subscribers[subscribers.length - 1];
                subscribers.pop();
                break;
            }
        }
    }
    
    function getSubscribers(bytes32 topicId) external view override returns (address[] memory subscribers) {
        return topicSubscribers[topicId];
    }
    
    function calculateMessageHash(
        bytes memory message,
        bytes32 previousHash
    ) external pure override returns (bytes32 messageHash) {
        return keccak256(abi.encodePacked(previousHash, message));
    }
    
    function getConsensusTimestamp() external view override returns (uint256 timestamp) {
        return block.timestamp;
    }
    
    function canSubmitToTopic(
        bytes32 topicId,
        address sender
    ) external view override returns (bool canSubmit) {
        TopicInfo memory topic = topics[topicId];
        return !topic.deleted && (
            topic.submitKey == address(0) || 
            topic.submitKey == sender ||
            topic.adminKey == sender
        );
    }
}
