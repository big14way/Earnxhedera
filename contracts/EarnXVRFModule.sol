// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import {VRFConsumerBaseV2Plus} from "@chainlink/contracts/src/v0.8/vrf/dev/VRFConsumerBaseV2Plus.sol";
import {VRFV2PlusClient} from "@chainlink/contracts/src/v0.8/vrf/dev/libraries/VRFV2PlusClient.sol";

/**
 * @title EarnXVRFModule
 * @notice Chainlink VRF integration for EarnX on Hedera DLT
 */
contract EarnXVRFModule is VRFConsumerBaseV2Plus {
    
    // ============ VRF CONFIGURATION ============
    uint256 public immutable i_subscriptionId;
    bytes32 public immutable i_keyHash;
    uint32 public callbackGasLimit = 100000;
    uint16 public requestConfirmations = 3;
    uint32 public numWords = 1;
    
    address public coreContract;
    
    // ============ STATE VARIABLES ============
    mapping(uint256 => uint256) public requestToInvoice;
    mapping(uint256 => uint256) public invoiceRandomness;
    mapping(uint256 => bool) public randomnessGenerated;
    
    uint256 public lastRequestId;
    uint256 public lastRandomWord;
    
    // ============ EVENTS ============
    event RandomnessRequested(uint256 indexed invoiceId, uint256 indexed requestId);
    event RandomnessGenerated(uint256 indexed invoiceId, uint256 randomness);
    event VRFResponse(uint256 indexed requestId, uint256[] randomWords);
    
    // ============ MODIFIERS ============
    modifier onlyCoreContract() {
        require(msg.sender == coreContract, "Only core contract");
        _;
    }
    
    // ============ CONSTRUCTOR ============
    constructor(
        uint256 _subscriptionId
    ) VRFConsumerBaseV2Plus(0xb83E47C2bC239B3bf370bc41e1459A34b41238D0) { // Hedera VRF Coordinator
        i_subscriptionId = _subscriptionId;
        // Hedera testnet key hash (placeholder - will be updated)
        i_keyHash = 0x787d74caea10b2b357790d5b5247c2f63d1d91572a9846f780606e4d953677ae;
    }
    
    function setCoreContract(address _coreContract) external {
        require(coreContract == address(0), "Core contract already set");
        coreContract = _coreContract;
    }
    
    // ============ VRF REQUEST ============
    function requestRandomnessForInvoice(uint256 invoiceId) external onlyCoreContract returns (uint256) {
        require(!randomnessGenerated[invoiceId], "Randomness already generated");
        
        uint256 requestId = s_vrfCoordinator.requestRandomWords(
            VRFV2PlusClient.RandomWordsRequest({
                keyHash: i_keyHash,
                subId: i_subscriptionId,
                requestConfirmations: requestConfirmations,
                callbackGasLimit: callbackGasLimit,
                numWords: numWords,
                extraArgs: VRFV2PlusClient._argsToBytes(
                    VRFV2PlusClient.ExtraArgsV1({nativePayment: false})
                )
            })
        );
        
        requestToInvoice[requestId] = invoiceId;
        lastRequestId = requestId;
        
        emit RandomnessRequested(invoiceId, requestId);
        
        return requestId;
    }
    
    // ============ VRF FULFILLMENT ============
    function fulfillRandomWords(uint256 requestId, uint256[] calldata randomWords) internal override {
        uint256 invoiceId = requestToInvoice[requestId];
        require(invoiceId != 0, "Invalid request ID");
        
        uint256 randomness = randomWords[0];
        
        invoiceRandomness[invoiceId] = randomness;
        randomnessGenerated[invoiceId] = true;
        lastRandomWord = randomness;
        
        emit VRFResponse(requestId, randomWords);
        emit RandomnessGenerated(invoiceId, randomness);
        
        // Callback to core contract if needed
        if (coreContract != address(0)) {
            try IEarnXCoreVRF(coreContract).onRandomnessGenerated(invoiceId, randomness) {
                // Success
            } catch {
                // Failed but continue
            }
        }
    }
    
    // ============ UTILITY FUNCTIONS ============
    function generateRiskVariation(uint256 invoiceId, uint256 baseRisk) external view returns (uint256) {
        require(randomnessGenerated[invoiceId], "Randomness not generated");
        
        uint256 randomness = invoiceRandomness[invoiceId];
        
        // Generate variation between -5% to +5%
        uint256 variation = (randomness % 11); // 0-10
        int256 adjustment = int256(variation) - 5; // -5 to +5
        
        int256 adjustedRisk = int256(baseRisk) + adjustment;
        
        // Ensure risk stays within bounds (5% to 95%)
        if (adjustedRisk < 5) adjustedRisk = 5;
        if (adjustedRisk > 95) adjustedRisk = 95;
        
        return uint256(adjustedRisk);
    }
    
    function generateAPRVariation(uint256 invoiceId, uint256 baseAPR) external view returns (uint256) {
        require(randomnessGenerated[invoiceId], "Randomness not generated");
        
        uint256 randomness = invoiceRandomness[invoiceId];
        
        // Generate variation between -2% to +3% for APR
        uint256 variation = ((randomness / 1000) % 6); // 0-5
        int256 adjustment = int256(variation) - 2; // -2 to +3
        
        int256 adjustedAPR = int256(baseAPR) + adjustment;
        
        // Ensure APR stays within reasonable bounds (3% to 25%)
        if (adjustedAPR < 3) adjustedAPR = 3;
        if (adjustedAPR > 25) adjustedAPR = 25;
        
        return uint256(adjustedAPR);
    }
    
    function generateInvestorSelection(uint256 invoiceId, uint256 maxInvestors) external view returns (uint256) {
        require(randomnessGenerated[invoiceId], "Randomness not generated");
        require(maxInvestors > 0, "Max investors must be positive");
        
        uint256 randomness = invoiceRandomness[invoiceId];
        
        // Select random number of investors (1 to maxInvestors)
        return (randomness % maxInvestors) + 1;
    }
    
    // ============ VIEW FUNCTIONS ============
    function getRandomness(uint256 invoiceId) external view returns (uint256) {
        require(randomnessGenerated[invoiceId], "Randomness not generated");
        return invoiceRandomness[invoiceId];
    }
    
    function isRandomnessGenerated(uint256 invoiceId) external view returns (bool) {
        return randomnessGenerated[invoiceId];
    }
    
    function getVRFConfig() external view returns (
        uint256 subscriptionId,
        bytes32 keyHash,
        uint32 gasLimit,
        uint16 confirmations,
        uint32 words
    ) {
        return (
            i_subscriptionId,
            i_keyHash,
            callbackGasLimit,
            requestConfirmations,
            numWords
        );
    }
    
    function getLastRequest() external view returns (
        uint256 requestId,
        uint256 randomWord
    ) {
        return (lastRequestId, lastRandomWord);
    }
    
    // ============ CONFIGURATION ============
    function updateVRFConfig(
        uint32 _callbackGasLimit,
        uint16 _requestConfirmations,
        uint32 _numWords
    ) external onlyCoreContract {
        require(_callbackGasLimit >= 50000, "Gas limit too low");
        require(_requestConfirmations >= 1, "Confirmations too low");
        require(_numWords >= 1 && _numWords <= 10, "Invalid word count");
        
        callbackGasLimit = _callbackGasLimit;
        requestConfirmations = _requestConfirmations;
        numWords = _numWords;
    }
    
    // ============ VERSION INFO ============
    function version() external pure returns (string memory) {
        return "EarnXVRFModule v1.0.0 - Hedera DLT";
    }
}

// Interface for core contract callback
interface IEarnXCoreVRF {
    function onRandomnessGenerated(uint256 invoiceId, uint256 randomness) external;
}
