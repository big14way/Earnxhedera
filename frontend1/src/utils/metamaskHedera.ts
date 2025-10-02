// utils/metamaskHedera.ts - MetaMask-specific Hedera transaction handling
import { HEDERA_TESTNET, HEDERA_TESTNET_CONFIG } from '../config/constants';

async function refreshMetaMaskHederaNetwork(): Promise<boolean> {
  if (!window.ethereum) {
    return false;
  }

  const rpcUrls: string[] = Array.isArray(HEDERA_TESTNET_CONFIG.rpcUrls)
    ? HEDERA_TESTNET_CONFIG.rpcUrls
    : [HEDERA_TESTNET.rpcUrl];

  for (const rpcUrl of rpcUrls) {
    try {
      await window.ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: HEDERA_TESTNET_CONFIG.chainId,
            chainName: HEDERA_TESTNET_CONFIG.chainName,
            nativeCurrency: HEDERA_TESTNET_CONFIG.nativeCurrency,
            rpcUrls: [rpcUrl],
            blockExplorerUrls: [HEDERA_TESTNET.blockExplorer],
          },
        ],
      });

      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: HEDERA_TESTNET_CONFIG.chainId }],
      });

      console.log('✅ MetaMask Hedera network refreshed with RPC:', rpcUrl);
      return true;
    } catch (networkError) {
      console.warn('⚠️ Failed to refresh MetaMask network with RPC', rpcUrl, networkError);
    }
  }

  return false;
}

interface MetaMaskTransactionOptions {
  to: string;
  data: string;
  value?: string;
  gas?: string;
  gasPrice?: string;
}

interface MetaMaskTransactionResult {
  success: boolean;
  hash?: string;
  error?: string;
}

// MetaMask-specific transaction handler for Hedera
export async function sendMetaMaskHederaTransaction(
  options: MetaMaskTransactionOptions
): Promise<MetaMaskTransactionResult> {
  try {
    if (!window.ethereum) {
      return {
        success: false,
        error: 'MetaMask not detected'
      };
    }

    console.log('🦊 MetaMask Hedera transaction:', options);

    // Get current account
    const accounts = await window.ethereum.request({
      method: 'eth_requestAccounts'
    });

    if (!accounts || accounts.length === 0) {
      return {
        success: false,
        error: 'No MetaMask accounts available'
      };
    }

    const from = accounts[0];
    console.log('📝 From account:', from);

    // Prepare transaction parameters for Hedera
    const txParams: any = {
      from,
      to: options.to,
      data: options.data,
      value: options.value || '0x0',
    };

    // For Hedera, we need to be careful with gas parameters
    // Don't include gasPrice for EIP-1559 transactions
    if (options.gas) {
      txParams.gas = options.gas;
    } else {
      // Use a reasonable default for Hedera contract calls
      txParams.gas = '0x1E8480'; // 2,000,000 in hex
    }

    // Try legacy transaction first (non-EIP-1559)
    if (options.gasPrice) {
      txParams.gasPrice = options.gasPrice;
    } else {
      // Use a reasonable gas price for Hedera testnet (in wei)
      txParams.gasPrice = '0x9502F9000'; // 40 Gwei
    }

    console.log('📋 Transaction params:', txParams);

    // Send the transaction
    const attemptSend = async () => {
      return window.ethereum.request({
        method: 'eth_sendTransaction',
        params: [txParams],
      });
    };

    let txHash: string;

    try {
      txHash = await attemptSend();
    } catch (sendError: any) {
      const errorMessage: string = sendError?.message || '';

      if (errorMessage.includes('RPC endpoint returned HTTP client error')) {
        console.warn('⚠️ RPC client error detected, attempting network refresh...');
        const refreshed = await refreshMetaMaskHederaNetwork();

        if (refreshed) {
          txHash = await attemptSend();
        } else {
          throw sendError;
        }
      } else {
        throw sendError;
      }
    }

    console.log('✅ MetaMask transaction sent:', txHash);

    return {
      success: true,
      hash: txHash
    };

  } catch (error: any) {
    console.error('❌ MetaMask transaction error:', error);
    
    let errorMessage = 'MetaMask transaction failed';
    
    if (error.message) {
      if (error.message.includes('User denied')) {
        errorMessage = 'Transaction was rejected by user';
      } else if (error.message.includes('insufficient funds')) {
        errorMessage = 'Insufficient HBAR balance';
      } else if (error.message.includes('gas')) {
        errorMessage = 'Gas estimation failed - try increasing gas limit';
      } else if (error.message.includes('nonce')) {
        errorMessage = 'Transaction nonce error - try resetting MetaMask account';
      } else if (error.message.includes('RPC endpoint returned HTTP client error')) {
        errorMessage = 'Configured Hedera RPC endpoint rejected the request. Please switch to a reliable RPC URL via REACT_APP_HEDERA_RPC_URL.';
      } else {
        errorMessage = error.message;
      }
    }

    return {
      success: false,
      error: errorMessage
    };
  }
}

// Check if we're using MetaMask
export function isMetaMaskWallet(): boolean {
  return !!(window.ethereum && window.ethereum.isMetaMask);
}

// Get MetaMask account
export async function getMetaMaskAccount(): Promise<string | null> {
  try {
    if (!window.ethereum) return null;
    
    const accounts = await window.ethereum.request({
      method: 'eth_requestAccounts'
    });
    
    return accounts && accounts.length > 0 ? accounts[0] : null;
  } catch (error) {
    console.error('Failed to get MetaMask account:', error);
    return null;
  }
}

// Check MetaMask network
export async function checkMetaMaskNetwork(): Promise<{
  chainId: string;
  isHedera: boolean;
}> {
  try {
    if (!window.ethereum) {
      return { chainId: '0x0', isHedera: false };
    }

    const chainId = await window.ethereum.request({
      method: 'eth_chainId'
    });

    return {
      chainId,
      isHedera: chainId === HEDERA_TESTNET_CONFIG.chainId
    };
  } catch (error) {
    console.error('Failed to check MetaMask network:', error);
    return { chainId: '0x0', isHedera: false };
  }
}

// Switch to Hedera network in MetaMask
export async function switchToHederaInMetaMask(): Promise<boolean> {
  try {
    if (!window.ethereum) return false;

    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: HEDERA_TESTNET_CONFIG.chainId }]
    });

    return true;
  } catch (error: any) {
    // If network doesn't exist, add it
    if (error.code === 4902) {
      try {
        await window.ethereum.request({
          method: 'wallet_addEthereumChain',
          params: [{
            chainId: HEDERA_TESTNET_CONFIG.chainId,
            chainName: HEDERA_TESTNET_CONFIG.chainName,
            nativeCurrency: HEDERA_TESTNET_CONFIG.nativeCurrency,
            rpcUrls: HEDERA_TESTNET_CONFIG.rpcUrls,
            blockExplorerUrls: [HEDERA_TESTNET.blockExplorer]
          }]
        });
        return true;
      } catch (addError) {
        console.error('Failed to add Hedera network:', addError);
        return false;
      }
    }
    
    console.error('Failed to switch to Hedera network:', error);
    return false;
  }
}

// Encode contract function call
export function encodeContractCall(
  abi: any[],
  functionName: string,
  args: any[]
): string {
  try {
    // Find the function in ABI
    const func = abi.find(item => 
      item.type === 'function' && item.name === functionName
    );
    
    if (!func) {
      throw new Error(`Function ${functionName} not found in ABI`);
    }

    // Simple encoding - for more complex cases, use ethers or viem
    // This is a basic implementation
    const signature = `${functionName}(${func.inputs.map((input: any) => input.type).join(',')})`;
    const selector = window.ethereum.utils?.keccak256(signature)?.slice(0, 10) || '0x';
    
    console.log('📝 Function signature:', signature);
    console.log('📝 Selector:', selector);
    
    // For now, return just the selector - in production you'd need proper encoding
    // This is where you'd use ethers.js or similar to encode parameters
    return selector;
    
  } catch (error) {
    console.error('Failed to encode contract call:', error);
    throw error;
  }
}

declare global {
  interface Window {
    ethereum?: any;
  }
}