// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.19;

/**
 * @title IHederaTokenService
 * @notice Interface for Hedera Token Service (HTS) precompiled contract
 * @dev Address: 0x167 (359 decimal)
 */
interface IHederaTokenService {
    
    // ============ STRUCTS ============
    
    struct TokenKey {
        uint keyType; // Bit field for key types
        KeyValue key;
    }
    
    struct KeyValue {
        bool inheritAccountKey;
        address contractId;
        bytes ed25519;
        bytes ECDSA_secp256k1;
        address delegatableContractId;
    }
    
    struct HederaToken {
        string name;
        string symbol;
        address treasury;
        string memo;
        bool tokenSupplyType; // true for INFINITE, false for FINITE
        int64 maxSupply;
        bool freezeDefault;
        TokenKey[] tokenKeys;
        Expiry expiry;
    }
    
    struct Expiry {
        int64 second;
        address autoRenewAccount;
        int64 autoRenewPeriod;
    }
    
    struct TokenInfo {
        HederaToken token;
        int64 totalSupply;
        bool deleted;
        bool defaultKycStatus;
        bool pauseStatus;
        FixedFee[] fixedFees;
        FractionalFee[] fractionalFees;
        RoyaltyFee[] royaltyFees;
        string ledgerId;
    }
    
    struct FixedFee {
        int64 amount;
        address tokenId;
        bool useHbarsForPayment;
        bool useCurrentTokenForPayment;
        address feeCollector;
    }
    
    struct FractionalFee {
        int64 numerator;
        int64 denominator;
        int64 minimumAmount;
        int64 maximumAmount;
        bool netOfTransfers;
        address feeCollector;
    }
    
    struct RoyaltyFee {
        int64 numerator;
        int64 denominator;
        int64 amount;
        address tokenId;
        bool useHbarsForPayment;
        address feeCollector;
    }
    
    struct AccountAmount {
        address accountID;
        int64 amount;
        bool isApproval;
    }
    
    struct NftTransfer {
        address senderAccountID;
        address receiverAccountID;
        int64 serialNumber;
        bool isApproval;
    }
    
    struct TokenTransferList {
        address token;
        AccountAmount[] transfers;
        NftTransfer[] nftTransfers;
    }
    
    struct TransferList {
        AccountAmount[] transfers;
    }
    
    // ============ TOKEN CREATION ============
    
    function createFungibleToken(
        HederaToken memory token,
        int64 initialTotalSupply,
        int32 decimals
    ) external payable returns (int64 responseCode, address tokenAddress);
    
    function createNonFungibleToken(
        HederaToken memory token
    ) external payable returns (int64 responseCode, address tokenAddress);
    
    function createFungibleTokenWithCustomFees(
        HederaToken memory token,
        int64 initialTotalSupply,
        int32 decimals,
        FixedFee[] memory fixedFees,
        FractionalFee[] memory fractionalFees
    ) external payable returns (int64 responseCode, address tokenAddress);
    
    function createNonFungibleTokenWithCustomFees(
        HederaToken memory token,
        FixedFee[] memory fixedFees,
        RoyaltyFee[] memory royaltyFees
    ) external payable returns (int64 responseCode, address tokenAddress);
    
    // ============ TOKEN OPERATIONS ============
    
    function mintToken(
        address token,
        int64 amount,
        bytes[] memory metadata
    ) external returns (int64 responseCode, int64 newTotalSupply, int64[] memory serialNumbers);
    
    function burnToken(
        address token,
        int64 amount,
        int64[] memory serialNumbers
    ) external returns (int64 responseCode, int64 newTotalSupply);
    
    function associateTokens(
        address account,
        address[] memory tokens
    ) external returns (int64 responseCode);
    
    function associateToken(
        address account,
        address token
    ) external returns (int64 responseCode);
    
    function dissociateTokens(
        address account,
        address[] memory tokens
    ) external returns (int64 responseCode);
    
    function dissociateToken(
        address account,
        address token
    ) external returns (int64 responseCode);
    
    // ============ TOKEN TRANSFERS ============
    
    function cryptoTransfer(
        TokenTransferList[] memory tokenTransfers
    ) external returns (int64 responseCode);
    
    function transferTokens(
        address token,
        address[] memory accountIds,
        int64[] memory amounts
    ) external returns (int64 responseCode);
    
    function transferToken(
        address token,
        address sender,
        address receiver,
        int64 amount
    ) external returns (int64 responseCode);
    
    function transferNFTs(
        address token,
        address[] memory senders,
        address[] memory receivers,
        int64[] memory serialNumbers
    ) external returns (int64 responseCode);
    
    function transferNFT(
        address token,
        address sender,
        address receiver,
        int64 serialNumber
    ) external returns (int64 responseCode);
    
    // ============ TOKEN MANAGEMENT ============
    
    function freezeToken(
        address token,
        address account
    ) external returns (int64 responseCode);
    
    function unfreezeToken(
        address token,
        address account
    ) external returns (int64 responseCode);
    
    function grantTokenKyc(
        address token,
        address account
    ) external returns (int64 responseCode);
    
    function revokeTokenKyc(
        address token,
        address account
    ) external returns (int64 responseCode);
    
    function pauseToken(
        address token
    ) external returns (int64 responseCode);
    
    function unpauseToken(
        address token
    ) external returns (int64 responseCode);
    
    function wipeTokenAccount(
        address token,
        address account,
        int64 amount
    ) external returns (int64 responseCode);
    
    function wipeTokenAccountNFT(
        address token,
        address account,
        int64[] memory serialNumbers
    ) external returns (int64 responseCode);
    
    function deleteToken(
        address token
    ) external returns (int64 responseCode);
    
    // ============ TOKEN QUERIES ============
    
    function getTokenInfo(
        address token
    ) external returns (int64 responseCode, TokenInfo memory tokenInfo);
    
    function getFungibleTokenInfo(
        address token
    ) external returns (int64 responseCode, TokenInfo memory tokenInfo);
    
    function getNonFungibleTokenInfo(
        address token,
        int64 serialNumber
    ) external returns (int64 responseCode, TokenInfo memory tokenInfo);
    
    function getTokenCustomFees(
        address token
    ) external returns (
        int64 responseCode,
        FixedFee[] memory fixedFees,
        FractionalFee[] memory fractionalFees,
        RoyaltyFee[] memory royaltyFees
    );
    
    function getTokenDefaultFreezeStatus(
        address token
    ) external returns (int64 responseCode, bool freezeStatus);
    
    function getTokenDefaultKycStatus(
        address token
    ) external returns (int64 responseCode, bool kycStatus);
    
    function isToken(
        address token
    ) external returns (int64 responseCode, bool isTokenFlag);
    
    function getTokenType(
        address token
    ) external returns (int64 responseCode, int32 tokenType);
    
    function getTokenExpiryInfo(
        address token
    ) external returns (int64 responseCode, Expiry memory expiry);
    
    function getTokenKey(
        address token,
        uint keyType
    ) external returns (int64 responseCode, KeyValue memory key);
    
    // ============ ALLOWANCES ============
    
    function approve(
        address token,
        address spender,
        int64 amount
    ) external returns (int64 responseCode);
    
    function approveNFT(
        address token,
        address approved,
        int64 serialNumber
    ) external returns (int64 responseCode);
    
    function setApprovalForAll(
        address token,
        address operator,
        bool approved
    ) external returns (int64 responseCode);
    
    function allowance(
        address token,
        address owner,
        address spender
    ) external returns (int64 responseCode, int64 allowanceValue);
    
    function getApproved(
        address token,
        int64 serialNumber
    ) external returns (int64 responseCode, address approved);
    
    function isApprovedForAll(
        address token,
        address owner,
        address operator
    ) external returns (int64 responseCode, bool approved);
}
