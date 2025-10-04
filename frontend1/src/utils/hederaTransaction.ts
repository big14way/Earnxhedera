// utils/hederaTransaction.ts - Hedera-specific transaction utilities
import { Address, PublicClient, WalletClient, encodeFunctionData } from 'viem';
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

    const finalizeTransaction = async (hash?: string): Promise<TransactionResult> => {
      if (!hash) {
        return {
          success: true,
          error: 'Transaction submitted but hash not immediately available',
        };
      }

      const normalizedHash = hash.startsWith('0x') ? hash : `0x${hash}`;
      console.log('📤 Transaction submitted:', normalizedHash);

      let receipt;
      let attempts = 0;
      const maxAttempts = 30; // 30 seconds max

      while (attempts < maxAttempts) {
        try {
          // @ts-ignore - viem client method types mismatch
          receipt = await publicClient.getTransactionReceipt({ hash: normalizedHash as `0x${string}` });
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
        hash: normalizedHash,
        success: true,
        receipt,
      };
    };

    const txGas = options.gas ?? gasEstimate;

    // Encode the function call once so we can reuse it across fallbacks
    console.log('🔍 Encoding function data:', {
      functionName: options.functionName,
      argsLength: options.args?.length,
      abiExists: !!options.abi,
      abiLength: Array.isArray(options.abi) ? options.abi.length : 'not-array'
    });

    // Validate ABI before encoding
    if (!options.abi || !Array.isArray(options.abi)) {
      throw new Error('Invalid ABI provided to sendHederaTransaction');
    }

    // Find the function in ABI to validate it exists
    const functionAbi = options.abi.find((item: any) =>
      item.type === 'function' && item.name === options.functionName
    );

    if (!functionAbi) {
      console.error('❌ Function not found in ABI:', options.functionName);
      console.error('Available functions:', options.abi.filter((item: any) => item.type === 'function').map((item: any) => item.name));
      throw new Error(`Function ${options.functionName} not found in contract ABI`);
    }

    console.log('✅ Function found in ABI:', functionAbi.name, 'inputs:', functionAbi.inputs?.length);

    let encodedData: string;
    try {
      encodedData = encodeFunctionData({
        abi: options.abi,
        functionName: options.functionName,
        args: options.args || [],
      });
      console.log('✅ Function data encoded successfully:', encodedData.slice(0, 10) + '...');
    } catch (encodeError: any) {
      console.error('❌ Failed to encode function data:', encodeError);
      console.error('Function inputs:', functionAbi.inputs);
      console.error('Provided args:', options.args);
      throw new Error(`Failed to encode function ${options.functionName}: ${encodeError.message}`);
    }

    console.log('🚀 Attempting direct Hedera RPC send (skipping simulation)...');
    const directRpcResult = await sendHederaTransactionRPC(walletClient, {
      from: options.account,
      to: options.address,
      data: encodedData,
      value: options.value,
      gas: txGas,
    });

    if (directRpcResult.success && directRpcResult.hash) {
      console.log('✅ Direct Hedera RPC send succeeded, skipping simulation.');
      return await finalizeTransaction(directRpcResult.hash);
    }

    if (directRpcResult.error) {
      console.warn('⚠️ Direct Hedera RPC send failed, falling back to other methods:', directRpcResult.error);
    }

    // Try walletClient.sendTransaction with encoded data before simulation
    if (typeof (walletClient as any).sendTransaction === 'function') {
      try {
        console.log('🚀 Attempting walletClient.sendTransaction fallback...');
        const directHash = await (walletClient as any).sendTransaction({
          account: options.account,
          to: options.address,
          data: encodedData,
          value: options.value,
          gas: txGas,
          chain: hederaTestnet,
        });

        if (directHash) {
          console.log('✅ walletClient.sendTransaction succeeded:', directHash);
          return await finalizeTransaction(directHash as string);
        }
      } catch (sendError: any) {
        console.error('❌ walletClient.sendTransaction fallback failed:', sendError);
      }
    }

    // Simulate the contract call first
    console.log('🔄 Simulating contract call...');
    console.log('📋 Simulation params:', {
      address: options.address,
      functionName: options.functionName,
      argsLength: options.args?.length,
      gas: gasEstimate.toString(),
      value: options.value?.toString()
    });

    let request;
    try {
      // @ts-ignore - types may mismatch across viem/wagmi versions
      const simResult = await publicClient.simulateContract({
        ...options,
        args: options.args || [],
        gas: txGas,
      });
      request = simResult.request;
      console.log('✅ Simulation successful');
    } catch (simError: any) {
      console.error('❌ ========== CONTRACT SIMULATION FAILED ==========');
      console.error('Error type:', simError?.constructor?.name);
      console.error('Error message:', simError?.message);
      console.error('Error shortMessage:', simError?.shortMessage);
      console.error('Error details:', simError?.details);
      console.error('Error data:', simError?.data);
      console.error('Full error:', simError);
      console.error('==================================================');

      // Extract meaningful error message with null checks
      let errorMsg = 'Contract simulation failed';

      // Try different error message sources
      if (simError?.shortMessage) {
        errorMsg = simError.shortMessage;
      } else if (simError?.message) {
        errorMsg = simError.message;
      } else if (simError?.details) {
        errorMsg = simError.details;
      } else if (simError?.data?.message) {
        errorMsg = simError.data.message;
      } else if (typeof simError === 'string') {
        errorMsg = simError;
      }

      console.error('📊 Parsed simulation error:', errorMsg);

      const MALFORMED_RPC_HINT = 'Hedera RPC returned malformed data. Please retry or configure a different RPC endpoint via REACT_APP_HEDERA_RPC_URL.';

      const isMalformedRpcResponse = typeof errorMsg === 'string' && (
        errorMsg.includes("Cannot read properties of undefined (reading '0')") ||
        errorMsg.includes("Cannot read properties of undefined (reading 'result')") ||
        simError?.name === 'TypeError'
      );

      if (isMalformedRpcResponse) {
        console.warn('⚠️ Simulation returned malformed RPC response, attempting direct RPC fallback...');
        const directWriteParams = {
          address: options.address,
          abi: options.abi,
          functionName: options.functionName,
          args: options.args || [],
          value: options.value,
          account: options.account,
          gas: txGas,
          chain: hederaTestnet,
        } as const;

        try {
          const directHash = await walletClient.writeContract(directWriteParams as any);
          console.log('✅ Direct writeContract fallback successful:', directHash);
          return await finalizeTransaction(directHash as string);
        } catch (directError: any) {
          console.error('❌ Direct writeContract fallback failed:', directError);
        }

        try {
          const fallbackResult = await sendHederaTransactionRPC(walletClient, {
            from: options.account,
            to: options.address,
            data: encodedData,
            value: options.value,
            gas: txGas,
          });

          if (fallbackResult.success && fallbackResult.hash) {
            console.log('✅ Fallback RPC transaction successful:', fallbackResult.hash);
            return await finalizeTransaction(fallbackResult.hash);
          }

          const fallbackErrorMsg = fallbackResult.error || MALFORMED_RPC_HINT;
          console.error('❌ Fallback RPC transaction failed:', fallbackErrorMsg);
          return {
            success: false,
            error: fallbackErrorMsg,
          };
        } catch (fallbackError: any) {
          console.error('❌ Fallback RPC transaction threw error:', fallbackError);
          return {
            success: false,
            error: fallbackError?.message || MALFORMED_RPC_HINT,
          };
        }
      }

      return {
        success: false,
        error: isMalformedRpcResponse ? MALFORMED_RPC_HINT : errorMsg,
      };
    }

    // Send the transaction with proper Hedera parameters
    // @ts-ignore - wallet client writeContract type may differ
    const hash = await walletClient.writeContract({
      ...request,
      chain: hederaTestnet,
    });

    return await finalizeTransaction(hash as string);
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