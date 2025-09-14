// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.19;

import "../interfaces/IHederaTokenService.sol";

/**
 * @title MockHederaTokenService
 * @notice Mock implementation of Hedera Token Service for testing
 */
contract MockHederaTokenService is IHederaTokenService {
    
    uint256 private tokenCounter = 1;
    uint256 private serialCounter = 1;
    
    mapping(address => TokenInfo) private tokenInfos;
    mapping(address => mapping(address => int64)) private allowances;
    mapping(address => mapping(int64 => address)) private nftApprovals;
    mapping(address => mapping(address => bool)) private operatorApprovals;
    mapping(address => int64) private tokenSupplies;
    
    // Mock response code for success
    int64 private constant SUCCESS = 22;
    
    function createFungibleToken(
        HederaToken memory token,
        int64 initialTotalSupply,
        int32 decimals
    ) external payable override returns (int64 responseCode, address tokenAddress) {
        tokenAddress = address(uint160(tokenCounter));
        tokenCounter++;
        
        tokenInfos[tokenAddress] = TokenInfo({
            token: token,
            totalSupply: initialTotalSupply,
            deleted: false,
            defaultKycStatus: true,
            pauseStatus: false,
            fixedFees: new FixedFee[](0),
            fractionalFees: new FractionalFee[](0),
            royaltyFees: new RoyaltyFee[](0),
            ledgerId: "testnet"
        });
        
        tokenSupplies[tokenAddress] = initialTotalSupply;
        
        return (SUCCESS, tokenAddress);
    }
    
    function createNonFungibleToken(
        HederaToken memory token
    ) external payable override returns (int64 responseCode, address tokenAddress) {
        tokenAddress = address(uint160(tokenCounter));
        tokenCounter++;
        
        tokenInfos[tokenAddress] = TokenInfo({
            token: token,
            totalSupply: 0,
            deleted: false,
            defaultKycStatus: true,
            pauseStatus: false,
            fixedFees: new FixedFee[](0),
            fractionalFees: new FractionalFee[](0),
            royaltyFees: new RoyaltyFee[](0),
            ledgerId: "testnet"
        });
        
        return (SUCCESS, tokenAddress);
    }
    
    function createFungibleTokenWithCustomFees(
        HederaToken memory token,
        int64 initialTotalSupply,
        int32 decimals,
        FixedFee[] memory fixedFees,
        FractionalFee[] memory fractionalFees
    ) external payable override returns (int64 responseCode, address tokenAddress) {
        (responseCode, tokenAddress) = this.createFungibleToken(token, initialTotalSupply, decimals);
        
        // Store custom fees
        tokenInfos[tokenAddress].fixedFees = fixedFees;
        tokenInfos[tokenAddress].fractionalFees = fractionalFees;
        
        return (responseCode, tokenAddress);
    }
    
    function createNonFungibleTokenWithCustomFees(
        HederaToken memory token,
        FixedFee[] memory fixedFees,
        RoyaltyFee[] memory royaltyFees
    ) external payable override returns (int64 responseCode, address tokenAddress) {
        (responseCode, tokenAddress) = this.createNonFungibleToken(token);
        
        // Store custom fees
        tokenInfos[tokenAddress].fixedFees = fixedFees;
        tokenInfos[tokenAddress].royaltyFees = royaltyFees;
        
        return (responseCode, tokenAddress);
    }
    
    function mintToken(
        address token,
        int64 amount,
        bytes[] memory metadata
    ) external override returns (int64 responseCode, int64 newTotalSupply, int64[] memory serialNumbers) {
        require(tokenInfos[token].token.treasury != address(0), "Token does not exist");
        
        if (amount > 0) {
            // Fungible token mint
            tokenInfos[token].totalSupply += amount;
            tokenSupplies[token] += amount;
            newTotalSupply = tokenInfos[token].totalSupply;
            serialNumbers = new int64[](0);
        } else {
            // NFT mint
            serialNumbers = new int64[](metadata.length);
            for (uint i = 0; i < metadata.length; i++) {
                serialNumbers[i] = int64(uint64(serialCounter));
                serialCounter++;
            }
            tokenInfos[token].totalSupply += int64(uint64(metadata.length));
            newTotalSupply = tokenInfos[token].totalSupply;
        }
        
        return (SUCCESS, newTotalSupply, serialNumbers);
    }
    
    function burnToken(
        address token,
        int64 amount,
        int64[] memory serialNumbers
    ) external override returns (int64 responseCode, int64 newTotalSupply) {
        require(tokenInfos[token].token.treasury != address(0), "Token does not exist");
        
        if (amount > 0) {
            // Fungible token burn
            tokenInfos[token].totalSupply -= amount;
            tokenSupplies[token] -= amount;
        } else {
            // NFT burn
            tokenInfos[token].totalSupply -= int64(uint64(serialNumbers.length));
        }
        
        newTotalSupply = tokenInfos[token].totalSupply;
        return (SUCCESS, newTotalSupply);
    }
    
    function associateTokens(
        address account,
        address[] memory tokens
    ) external override returns (int64 responseCode) {
        // Mock implementation - always succeeds
        return SUCCESS;
    }
    
    function associateToken(
        address account,
        address token
    ) external override returns (int64 responseCode) {
        // Mock implementation - always succeeds
        return SUCCESS;
    }
    
    function dissociateTokens(
        address account,
        address[] memory tokens
    ) external override returns (int64 responseCode) {
        // Mock implementation - always succeeds
        return SUCCESS;
    }
    
    function dissociateToken(
        address account,
        address token
    ) external override returns (int64 responseCode) {
        // Mock implementation - always succeeds
        return SUCCESS;
    }
    
    function cryptoTransfer(
        TokenTransferList[] memory tokenTransfers
    ) external override returns (int64 responseCode) {
        // Mock implementation - always succeeds
        return SUCCESS;
    }
    
    function transferTokens(
        address token,
        address[] memory accountIds,
        int64[] memory amounts
    ) external override returns (int64 responseCode) {
        // Mock implementation - always succeeds
        return SUCCESS;
    }
    
    function transferToken(
        address token,
        address sender,
        address receiver,
        int64 amount
    ) external override returns (int64 responseCode) {
        // Mock implementation - always succeeds
        return SUCCESS;
    }
    
    function transferNFTs(
        address token,
        address[] memory senders,
        address[] memory receivers,
        int64[] memory serialNumbers
    ) external override returns (int64 responseCode) {
        // Mock implementation - always succeeds
        return SUCCESS;
    }
    
    function transferNFT(
        address token,
        address sender,
        address receiver,
        int64 serialNumber
    ) external override returns (int64 responseCode) {
        // Mock implementation - always succeeds
        return SUCCESS;
    }
    
    function freezeToken(
        address token,
        address account
    ) external override returns (int64 responseCode) {
        return SUCCESS;
    }
    
    function unfreezeToken(
        address token,
        address account
    ) external override returns (int64 responseCode) {
        return SUCCESS;
    }
    
    function grantTokenKyc(
        address token,
        address account
    ) external override returns (int64 responseCode) {
        return SUCCESS;
    }
    
    function revokeTokenKyc(
        address token,
        address account
    ) external override returns (int64 responseCode) {
        return SUCCESS;
    }
    
    function pauseToken(
        address token
    ) external override returns (int64 responseCode) {
        tokenInfos[token].pauseStatus = true;
        return SUCCESS;
    }
    
    function unpauseToken(
        address token
    ) external override returns (int64 responseCode) {
        tokenInfos[token].pauseStatus = false;
        return SUCCESS;
    }
    
    function wipeTokenAccount(
        address token,
        address account,
        int64 amount
    ) external override returns (int64 responseCode) {
        return SUCCESS;
    }
    
    function wipeTokenAccountNFT(
        address token,
        address account,
        int64[] memory serialNumbers
    ) external override returns (int64 responseCode) {
        return SUCCESS;
    }
    
    function deleteToken(
        address token
    ) external override returns (int64 responseCode) {
        tokenInfos[token].deleted = true;
        return SUCCESS;
    }
    
    function getTokenInfo(
        address token
    ) external view override returns (int64 responseCode, TokenInfo memory tokenInfo) {
        return (SUCCESS, tokenInfos[token]);
    }
    
    function getFungibleTokenInfo(
        address token
    ) external view override returns (int64 responseCode, TokenInfo memory tokenInfo) {
        return (SUCCESS, tokenInfos[token]);
    }
    
    function getNonFungibleTokenInfo(
        address token,
        int64 serialNumber
    ) external view override returns (int64 responseCode, TokenInfo memory tokenInfo) {
        return (SUCCESS, tokenInfos[token]);
    }
    
    function getTokenCustomFees(
        address token
    ) external view override returns (
        int64 responseCode,
        FixedFee[] memory fixedFees,
        FractionalFee[] memory fractionalFees,
        RoyaltyFee[] memory royaltyFees
    ) {
        TokenInfo memory info = tokenInfos[token];
        return (SUCCESS, info.fixedFees, info.fractionalFees, info.royaltyFees);
    }
    
    function getTokenDefaultFreezeStatus(
        address token
    ) external view override returns (int64 responseCode, bool freezeStatus) {
        return (SUCCESS, tokenInfos[token].token.freezeDefault);
    }
    
    function getTokenDefaultKycStatus(
        address token
    ) external view override returns (int64 responseCode, bool kycStatus) {
        return (SUCCESS, tokenInfos[token].defaultKycStatus);
    }
    
    function isToken(
        address token
    ) external view override returns (int64 responseCode, bool isTokenFlag) {
        return (SUCCESS, tokenInfos[token].token.treasury != address(0));
    }
    
    function getTokenType(
        address token
    ) external view override returns (int64 responseCode, int32 tokenType) {
        // 0 = FUNGIBLE_COMMON, 1 = NON_FUNGIBLE_UNIQUE
        bool isNFT = tokenInfos[token].totalSupply == 0 ||
                     bytes(tokenInfos[token].token.symbol).length > 0;
        return (SUCCESS, isNFT ? int32(1) : int32(0));
    }
    
    function getTokenExpiryInfo(
        address token
    ) external view override returns (int64 responseCode, Expiry memory expiry) {
        return (SUCCESS, tokenInfos[token].token.expiry);
    }
    
    function getTokenKey(
        address token,
        uint keyType
    ) external view override returns (int64 responseCode, KeyValue memory key) {
        // Mock implementation
        KeyValue memory mockKey = KeyValue({
            inheritAccountKey: false,
            contractId: address(0),
            ed25519: "",
            ECDSA_secp256k1: "",
            delegatableContractId: address(0)
        });
        return (SUCCESS, mockKey);
    }
    
    function approve(
        address token,
        address spender,
        int64 amount
    ) external override returns (int64 responseCode) {
        allowances[token][spender] = amount;
        return SUCCESS;
    }
    
    function approveNFT(
        address token,
        address approved,
        int64 serialNumber
    ) external override returns (int64 responseCode) {
        nftApprovals[token][serialNumber] = approved;
        return SUCCESS;
    }
    
    function setApprovalForAll(
        address token,
        address operator,
        bool approved
    ) external override returns (int64 responseCode) {
        operatorApprovals[token][operator] = approved;
        return SUCCESS;
    }
    
    function allowance(
        address token,
        address owner,
        address spender
    ) external view override returns (int64 responseCode, int64 allowanceValue) {
        return (SUCCESS, allowances[token][spender]);
    }
    
    function getApproved(
        address token,
        int64 serialNumber
    ) external view override returns (int64 responseCode, address approved) {
        return (SUCCESS, nftApprovals[token][serialNumber]);
    }
    
    function isApprovedForAll(
        address token,
        address owner,
        address operator
    ) external view override returns (int64 responseCode, bool approved) {
        return (SUCCESS, operatorApprovals[token][operator]);
    }
}
