// useNFTOperations.ts - Enhanced NFT Operations Hook with Hedera HTS Support
import { useState, useCallback } from 'react';
import { useAccount, usePublicClient, useWalletClient } from 'wagmi';
import { Address, parseUnits } from 'viem';
import { CONTRACT_ADDRESSES } from '../config/constants';
import EarnXNativeSimpleABI from '../abis/EarnXNativeSimple.json';
import { TransactionStorage } from '../utils/transactionStorage';

export interface NFTTransferParams {
  tokenId: string;
  serialNumber: number;
  toAddress: string;
  fromAddress?: string;
}

export interface NFTOperationResult {
  success: boolean;
  txHash?: string;
  error?: string;
  message?: string;
}

export function useNFTOperations() {
  const { address, isConnected } = useAccount();
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();

  const [isProcessing, setIsProcessing] = useState(false);
  const [lastTxHash, setLastTxHash] = useState<string>('');
  const [error, setError] = useState<string>('');

  /**
   * Validate NFT ownership before operations
   */
  const validateOwnership = useCallback(async (
    invoiceId: number,
    ownerAddress: string
  ): Promise<boolean> => {
    if (!publicClient) {
      console.error('❌ Public client not available');
      return false;
    }

    try {
      console.log('🔍 Validating ownership for invoice:', invoiceId, 'owner:', ownerAddress);

      // Get invoice data from contract
      const invoiceData = await publicClient.readContract({
        address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
        abi: EarnXNativeSimpleABI,
        functionName: 'getInvoice',
        args: [BigInt(invoiceId)],
      }) as any;

      console.log('📄 Invoice data:', invoiceData);

      // Check if the owner matches
      const invoiceOwner = invoiceData.supplier || invoiceData.exporter;
      const isOwner = invoiceOwner.toLowerCase() === ownerAddress.toLowerCase();

      console.log('👤 Ownership check:', {
        invoiceOwner,
        requestedOwner: ownerAddress,
        isOwner
      });

      return isOwner;
    } catch (error: any) {
      console.error('❌ Ownership validation failed:', error);
      return false;
    }
  }, [publicClient]);

  /**
   * Get NFT metadata from contract
   */
  const getNFTMetadata = useCallback(async (invoiceId: number) => {
    if (!publicClient) {
      throw new Error('Public client not available');
    }

    try {
      console.log('📡 Fetching NFT metadata for invoice:', invoiceId);

      const invoiceData = await publicClient.readContract({
        address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
        abi: EarnXNativeSimpleABI,
        functionName: 'getInvoice',
        args: [BigInt(invoiceId)],
      }) as any;

      console.log('✅ NFT metadata retrieved:', invoiceData);

      return {
        invoiceId,
        amount: invoiceData.amount?.toString() || '0',
        commodity: invoiceData.commodity || 'Unknown',
        supplier: invoiceData.supplier || invoiceData.exporter,
        status: invoiceData.status || 0,
        verified: invoiceData.verified || false,
        createdAt: invoiceData.createdAt || Date.now(),
      };
    } catch (error: any) {
      console.error('❌ Failed to fetch NFT metadata:', error);
      throw new Error(`Failed to fetch metadata: ${error.message}`);
    }
  }, [publicClient]);

  /**
   * Check if user can transfer NFT (must be owner and invoice must be in correct status)
   */
  const canTransferNFT = useCallback(async (
    invoiceId: number,
    fromAddress: string
  ): Promise<{ canTransfer: boolean; reason?: string }> => {
    try {
      // Validate ownership
      const isOwner = await validateOwnership(invoiceId, fromAddress);
      if (!isOwner) {
        return {
          canTransfer: false,
          reason: 'You are not the owner of this NFT'
        };
      }

      // Get invoice status
      const metadata = await getNFTMetadata(invoiceId);

      // Can only transfer if invoice is not funded or paid
      // Status: 0 = Pending, 1 = HCS Verification, 2 = Verified, 3 = Rejected, 4 = Funded, 5 = Paid
      if (metadata.status >= 4) {
        return {
          canTransfer: false,
          reason: 'Cannot transfer funded or paid invoices'
        };
      }

      return { canTransfer: true };
    } catch (error: any) {
      return {
        canTransfer: false,
        reason: error.message
      };
    }
  }, [validateOwnership, getNFTMetadata]);

  /**
   * Transfer NFT to another address
   * Note: For Hedera HTS NFTs, this would require HTS-specific transfer logic
   * This is a placeholder that logs the transfer intent
   */
  const transferNFT = useCallback(async (params: NFTTransferParams): Promise<NFTOperationResult> => {
    if (!isConnected || !address) {
      return {
        success: false,
        error: 'Wallet not connected'
      };
    }

    if (!walletClient || !publicClient) {
      return {
        success: false,
        error: 'Wallet client not available'
      };
    }

    setIsProcessing(true);
    setError('');

    try {
      console.log('🔄 ========== NFT TRANSFER START ==========');
      console.log('📦 Transfer params:', params);

      // Validate recipient address
      if (!params.toAddress || params.toAddress === '0x0000000000000000000000000000000000000000') {
        throw new Error('Invalid recipient address');
      }

      // Check if user can transfer
      const transferCheck = await canTransferNFT(
        parseInt(params.tokenId),
        params.fromAddress || address
      );

      if (!transferCheck.canTransfer) {
        throw new Error(transferCheck.reason || 'Cannot transfer NFT');
      }

      // For Hedera HTS NFTs, you would need to:
      // 1. Call HTS transfer function through the contract
      // 2. Or use Hedera SDK directly for native HTS transfers

      // This is a simplified version that shows the intent
      console.log('⚠️ Note: Hedera HTS NFT transfers require special handling');
      console.log('🔍 This implementation logs transfer intent. Full HTS integration needed.');

      // Log the transfer attempt
      console.log(`🔄 Would transfer NFT ${params.tokenId}/${params.serialNumber} to ${params.toAddress}`);

      // Save transfer intent to localStorage for tracking
      if (address) {
        TransactionStorage.saveTransaction(address, {
          hash: `transfer-intent-${Date.now()}`,
          invoiceId: parseInt(params.tokenId),
          amount: '0',
          expectedReturn: '0',
          timestamp: Date.now(),
          type: 'invoice_submission', // Using existing type for compatibility
          status: 'pending',
        });
      }

      setIsProcessing(false);

      return {
        success: true,
        message: 'NFT transfer prepared. Full HTS integration needed for execution.',
        txHash: ''
      };

    } catch (error: any) {
      console.error('❌ NFT transfer failed:', error);
      setError(error.message);
      setIsProcessing(false);

      return {
        success: false,
        error: error.message || 'Transfer failed'
      };
    }
  }, [isConnected, address, walletClient, publicClient, canTransferNFT]);

  /**
   * Get NFT transaction history
   */
  const getNFTHistory = useCallback(async (invoiceId: number) => {
    if (!address) {
      return [];
    }

    try {
      // Get from localStorage
      const transactions = TransactionStorage.getTransactions(address);
      const nftTransactions = transactions.filter(
        tx => tx.invoiceId === invoiceId
      );

      return nftTransactions.map(tx => ({
        type: tx.type,
        hash: tx.hash,
        timestamp: tx.timestamp,
        status: tx.status,
        amount: tx.amount,
      }));
    } catch (error) {
      console.error('❌ Failed to get NFT history:', error);
      return [];
    }
  }, [address]);

  /**
   * Batch get NFT metadata for multiple invoices
   */
  const getBatchNFTMetadata = useCallback(async (invoiceIds: number[]) => {
    const results = await Promise.allSettled(
      invoiceIds.map(id => getNFTMetadata(id))
    );

    return results.map((result, index) => {
      if (result.status === 'fulfilled') {
        return result.value;
      } else {
        console.error(`Failed to fetch metadata for invoice ${invoiceIds[index]}:`, result.reason);
        return null;
      }
    }).filter(Boolean);
  }, [getNFTMetadata]);

  return {
    // State
    isProcessing,
    lastTxHash,
    error,

    // Core Operations
    transferNFT,
    validateOwnership,
    getNFTMetadata,
    canTransferNFT,

    // Batch Operations
    getBatchNFTMetadata,

    // History
    getNFTHistory,
  };
}
