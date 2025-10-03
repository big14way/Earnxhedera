// utils/hederaTransaction.ts - Hedera-specific transaction utilities
import { Address, PublicClient, WalletClient } from 'viem';
import { HEDERA_TESTNET } from '../config/constants';
import { hederaTestnet } from '../wagmiConfig';

interface HederaTransactionOptions {
  address: Address;
  abi: any;
  functionName: string;
  args: any[]; // require args for TS simplicity
  value?: bigint;
  gas?: bigint;
  account: Address;
}

interface TransactionResult {
  hash?: string;
  success: boolean;
  error?: string;
  receipt?: any;
}

// Hedera-specific transaction handling
export async function sendHederaTransaction(
  publicClient: PublicClient,
  walletClient: WalletClient,
  options: HederaTransactionOptions
): Promise<TransactionResult> {
  try {
    console.log('🔧 Hedera transaction:', {
      to: options.address,
      function: options.functionName,
      value: options.value?.toString(),
    });

    // First, estimate gas for Hedera
    let gasEstimate: bigint;
    try {
      // @ts-ignore - types may mismatch across viem/wagmi versions
      gasEstimate = await publicClient.estimateContractGas({
        ...options,
        args: options.args || [],
        account: options.account,
      });
      // Add 20% buffer for Hedera
      gasEstimate = (gasEstimate * 120n) / 100n;
      console.log('⛽ Gas estimate:', gasEstimate.toString());
    } catch (error) {
      console.warn('⚠️ Gas estimation failed, using default');
      gasEstimate = options.gas || 1000000n;
    }

    // Simulate the contract call first
    // @ts-ignore - types may mismatch across viem/wagmi versions
    const { request } = await publicClient.simulateContract({
      ...options,
      args: options.args || [],
      gas: gasEstimate,
    });

    console.log('✅ Simulation successful');

    // Send the transaction with proper Hedera parameters
    // @ts-ignore - wallet client writeContract type may differ
    const hash = await walletClient.writeContract({
      ...request,
      chain: hederaTestnet,
    });

    console.log('📤 Transaction submitted:', hash);

    // For Hedera, we need to handle the transaction confirmation differently
    if (hash) {
      // Try to get receipt with retries
      let receipt;
      let attempts = 0;
      const maxAttempts = 30; // 30 seconds max

      while (attempts < maxAttempts) {
        try {
          // @ts-ignore - viem client method types mismatch
          receipt = await publicClient.getTransactionReceipt({ hash: hash as `0x${string}` });
          if (receipt) {
            console.log('📋 Transaction receipt:', receipt);
            break;
          }
        } catch (error) {
          // Receipt not ready yet
        }

        await new Promise(resolve => setTimeout(resolve, 1000));
        attempts++;
      }

      return {
        hash,
        success: true,
        receipt,
      };
    }

    // If no hash returned, transaction might still be processing
    return {
      success: true,
      error: 'Transaction submitted but hash not immediately available',
    };
  } catch (error: any) {
    console.error('❌ Hedera transaction error:', error);
    
    // Parse specific Hedera errors
    let errorMessage = 'Transaction failed';
    if (error.message) {
      if (error.message.includes('INSUFFICIENT_PAYER_BALANCE')) {
        errorMessage = 'Insufficient HBAR balance for transaction fees';
      } else if (error.message.includes('CONTRACT_REVERT_EXECUTED')) {
        errorMessage = 'Smart contract execution failed';
      } else if (error.message.includes('user rejected')) {
        errorMessage = 'Transaction rejected by user';
      } else {
        errorMessage = error.shortMessage || error.message;
      }
    }

    return {
      success: false,
      error: errorMessage,
    };
  }
}

// Alternative: Direct RPC call for Hedera
export async function sendHederaTransactionRPC(
  walletClient: WalletClient,
  options: {
    to: Address;
    data: string;
    value?: bigint;
    gas?: bigint;
    from: Address;
  }
): Promise<TransactionResult> {
  try {
    console.log('🔧 Sending raw Hedera transaction via RPC');

    // Use eth_sendTransaction directly
    // Use eth_sendTransaction with the correct types
    const txRequest = {
      from: options.from,
      to: options.to,
      data: options.data,
      value: options.value ? `0x${options.value.toString(16)}` : '0x0',
      gas: options.gas ? `0x${options.gas.toString(16)}` : '0xF4240', // 1,000,000 default
    };
    
    // Force-cast to bypass strict type constraints across versions
    const hash = await (walletClient as any).request({
      method: 'eth_sendTransaction',
      params: [txRequest] as any,
    });

    console.log('📤 Transaction hash:', hash);

    return {
      hash,
      success: true,
    };
  } catch (error: any) {
    console.error('❌ RPC transaction error:', error);
    return {
      success: false,
      error: error.message || 'RPC transaction failed',
    };
  }
}

// Get transaction status for Hedera
export async function getHederaTransactionStatus(
  publicClient: PublicClient,
  hash: string,
  maxWaitTime: number = 30000
): Promise<{ confirmed: boolean; receipt?: any }> {
  const startTime = Date.now();
  
  while (Date.now() - startTime < maxWaitTime) {
    try {
      const receipt = await publicClient.getTransactionReceipt({ 
        hash: hash as `0x${string}` 
      });
      
      if (receipt) {
        return {
          confirmed: receipt.status === 'success',
          receipt,
        };
      }
    } catch (error) {
      // Transaction not yet confirmed
    }

    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  return { confirmed: false };
}