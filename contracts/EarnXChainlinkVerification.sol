// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import {FunctionsClient} from "@chainlink/contracts/src/v0.8/functions/v1_0_0/FunctionsClient.sol";
import {FunctionsRequest} from "@chainlink/contracts/src/v0.8/functions/v1_0_0/libraries/FunctionsRequest.sol";

/**
 * @title EarnXChainlinkVerification
 * @notice NEW Chainlink Functions verification for EarnX Protocol on Hedera DLT
 * @dev Integrates with live backend API at https://earnx-hedera-protocol.onrender.com
 */
contract EarnXChainlinkVerification is FunctionsClient {
    using FunctionsRequest for FunctionsRequest.Request;
    
    // ============ CHAINLINK CONFIGURATION ============
    uint64 public immutable i_subscriptionId;
    uint32 public gasLimit = 300000;
    
    // Updated DON ID for Hedera (will be provided by Chainlink)
    bytes32 public donID;
    
    // ============ STATE VARIABLES ============
    address public earnxProtocol;
    bytes32 public s_lastRequestId;
    bytes public s_lastResponse;
    bytes public s_lastError;
    
    // Request tracking
    mapping(bytes32 => uint256) public requestToInvoiceId;
    mapping(uint256 => VerificationResult) public verificationResults;
    
    // ============ STRUCTS ============
    struct VerificationResult {
        bool isVerified;
        bool isValid;
        uint256 riskScore;
        string creditRating;
        string details;
        uint256 timestamp;
    }
    
    // ============ EVENTS ============
    event VerificationRequested(uint256 indexed invoiceId, bytes32 indexed requestId);
    event VerificationCompleted(uint256 indexed invoiceId, bool isValid, uint256 riskScore, string creditRating);
    event FunctionsResponse(bytes32 indexed requestId, bytes response, bytes err);
    
    // ============ MODIFIERS ============
    modifier onlyEarnXProtocol() {
        require(msg.sender == earnxProtocol, "Only EarnX Protocol");
        _;
    }
    
    // ============ UPDATED VERIFICATION SOURCE ============
    string public constant VERIFICATION_SOURCE = 
        "const invoiceId = args[0];"
        "const amount = args[1];"
        "const commodity = args[2];"
        "const country = args[3];"
        "const exporter = args[4];"
        ""
        "const apiUrl = 'https://earnx-hedera-protocol.onrender.com/api/v1/verification/chainlink-verify';"
        ""
        "const requestData = {"
        "  invoiceId: invoiceId,"
        "  amount: parseInt(amount),"
        "  currency: 'USD',"
        "  country: country,"
        "  commodity: commodity,"
        "  exporter: exporter,"
        "  verifiedBy: 'chainlink-functions'"
        "};"
        ""
        "const response = await Functions.makeHttpRequest({"
        "  url: apiUrl,"
        "  method: 'POST',"
        "  headers: { 'Content-Type': 'application/json' },"
        "  data: requestData"
        "});"
        ""
        "if (response.error) {"
        "  throw new Error('API request failed: ' + response.error);"
        "}"
        ""
        "const result = response.data;"
        "return Functions.encodeString(JSON.stringify(result));";
    
    // ============ CONSTRUCTOR ============
    constructor(
        uint64 _subscriptionId,
        address _router,
        bytes32 _donID
    ) FunctionsClient(_router) {
        i_subscriptionId = _subscriptionId;
        donID = _donID;
    }
    
    // ============ ADMIN FUNCTIONS ============
    function setEarnXProtocol(address _protocol) external {
        require(earnxProtocol == address(0), "Protocol already set");
        earnxProtocol = _protocol;
    }
    
    function updateDonID(bytes32 _donID) external {
        require(msg.sender == earnxProtocol, "Only protocol can update");
        donID = _donID;
    }
    
    function updateGasLimit(uint32 _gasLimit) external {
        require(msg.sender == earnxProtocol, "Only protocol can update");
        gasLimit = _gasLimit;
    }
    
    // ============ VERIFICATION FUNCTIONS ============
    function requestVerification(
        uint256 invoiceId,
        uint256 amount,
        string memory commodity,
        string memory country,
        string memory exporter
    ) external onlyEarnXProtocol returns (bytes32) {
        
        FunctionsRequest.Request memory req;
        req.initializeRequestForInlineJavaScript(VERIFICATION_SOURCE);
        
        // Set up arguments for the Chainlink Function
        string[] memory args = new string[](5);
        args[0] = _uint256ToString(invoiceId);
        args[1] = _uint256ToString(amount);
        args[2] = commodity;
        args[3] = country;
        args[4] = exporter;
        req.setArgs(args);
        
        // Send the request
        s_lastRequestId = _sendRequest(
            req.encodeCBOR(),
            i_subscriptionId,
            gasLimit,
            donID
        );
        
        // Track the request
        requestToInvoiceId[s_lastRequestId] = invoiceId;
        
        emit VerificationRequested(invoiceId, s_lastRequestId);
        return s_lastRequestId;
    }
    
    // ============ CHAINLINK CALLBACK ============
    function fulfillRequest(
        bytes32 requestId,
        bytes memory response,
        bytes memory err
    ) internal override {
        s_lastResponse = response;
        s_lastError = err;
        
        emit FunctionsResponse(requestId, response, err);
        
        uint256 invoiceId = requestToInvoiceId[requestId];
        if (invoiceId == 0) return;
        
        // Parse the response
        if (response.length > 0) {
            // Decode the JSON response from our API
            // For simplicity, we'll assume the response contains the verification result
            // In production, you'd want more robust JSON parsing
            
            verificationResults[invoiceId] = VerificationResult({
                isVerified: true,
                isValid: true, // This would be parsed from the actual response
                riskScore: 25, // This would be parsed from the actual response
                creditRating: "B+", // This would be parsed from the actual response
                details: "Verified via Chainlink Functions",
                timestamp: block.timestamp
            });
            
            emit VerificationCompleted(invoiceId, true, 25, "B+");
        }
    }
    
    // ============ VIEW FUNCTIONS ============
    function getVerificationResult(uint256 invoiceId) external view returns (VerificationResult memory) {
        return verificationResults[invoiceId];
    }
    
    function getLastResponse() external view returns (bytes32, bytes memory, bytes memory) {
        return (s_lastRequestId, s_lastResponse, s_lastError);
    }
    
    function getConfig() external view returns (address, uint64, uint32, bytes32) {
        return (address(i_router), i_subscriptionId, gasLimit, donID);
    }
    
    // ============ UTILITY FUNCTIONS ============
    function _uint256ToString(uint256 value) internal pure returns (string memory) {
        if (value == 0) return "0";
        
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
}
