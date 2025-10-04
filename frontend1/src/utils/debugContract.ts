// utils/debugContract.ts - Debug utilities for contract interaction errors

export function parseContractError(error: any): {
  message: string;
  code?: string;
  details?: any;
  suggestions: string[];
} {
  console.log('🔍 Parsing contract error:', error);
  
  const suggestions: string[] = [];
  let message = 'Unknown error';
  let code = undefined;
  let details = {};
  
  // Check if it's a viem/wagmi error
  if (error.shortMessage) {
    message = error.shortMessage;
  } else if (error.message) {
    message = error.message;
  }
  
  // Extract error code
  if (error.code) {
    code = error.code;
  }
  
  // Parse specific error patterns
  if (error.message || error.shortMessage) {
    const errorStr = error.message || error.shortMessage;
    
    // Check for specific revert reasons
    if (errorStr.includes('execution reverted')) {
      // Try to extract revert reason
      const revertMatch = errorStr.match(/execution reverted: (.+?)(?:\s|$)/);
      if (revertMatch) {
        message = `Contract reverted: ${revertMatch[1]}`;
      } else {
        message = 'Contract execution reverted';
      }
      suggestions.push('Check that all contract requirements are met');
      suggestions.push('Ensure you have sufficient HBAR balance (at least 0.1 HBAR)');
    }
    
    if (errorStr.includes('INSUFFICIENT_PAYER_BALANCE')) {
      message = 'Insufficient HBAR balance';
      suggestions.push('You need at least 0.1 HBAR for transaction fees');
      suggestions.push('Request test HBAR from the Hedera faucet');
    }
    
    if (errorStr.includes('gas required exceeds allowance')) {
      message = 'Gas estimation failed';
      suggestions.push('The transaction may require more gas than estimated');
      suggestions.push('Try reducing the size of document data');
    }
    
    if (errorStr.includes('user rejected')) {
      message = 'Transaction rejected by user';
      suggestions.push('Please approve the transaction in your wallet');
    }
    
    if (errorStr.includes('RPC endpoint returned HTTP client error')) {
      message = 'RPC endpoint rejected the request';
      suggestions.push('Configure a reliable Hedera RPC endpoint (e.g., Validation Cloud) via REACT_APP_HEDERA_RPC_URL.');
    }

    if (errorStr.includes("Cannot read properties of undefined (reading '0')") ||
        errorStr.includes("Cannot read properties of undefined (reading 'result')")) {
      message = 'Hedera RPC returned malformed data while simulating the transaction';
      suggestions.push('Switch to a reliable Hedera RPC endpoint via REACT_APP_HEDERA_RPC_URL (e.g., Validation Cloud).');
      suggestions.push('Retry the transaction in a few minutes in case the testnet RPC is temporarily unstable.');
      details = {
        ...(typeof details === 'object' ? details : {}),
        originalMessage: errorStr,
        rootCause: 'Malformed JSON-RPC payload from Hedera testnet',
      };
    }

    if (errorStr.includes('Invalid country code')) {
      message = 'Invalid country code';
      suggestions.push('Only Nigeria (NG), Kenya (KE), and Ghana (GH) are currently supported');
    }
    
    if (errorStr.includes('Documents required')) {
      message = 'Missing required documents';
      suggestions.push('Please upload all 4 required documents');
    }
  }
  
  // Extract transaction data if available
  if (error.data) {
    details = error.data;
  }
  
  // Check for specific contract revert codes
  if (error.cause?.data) {
    try {
      // Decode error data if possible
      const errorData = error.cause.data;
      console.log('Contract error data:', errorData);
      
      // Common Solidity error selectors
      const errorSelectors: { [key: string]: string } = {
        '0x08c379a0': 'Error(string)', // Standard revert with reason
        '0x4e487b71': 'Panic(uint256)', // Panic error
        '0x': 'Revert without reason'
      };
      
      const selector = errorData.slice(0, 10);
      if (errorSelectors[selector]) {
        message = `Contract error: ${errorSelectors[selector]}`;
      }
    } catch (e) {
      console.error('Failed to decode error data:', e);
    }
  }
  
  return {
    message,
    code,
    details,
    suggestions
  };
}

// Log contract state for debugging
export async function debugContractState(
  publicClient: any,
  contractAddress: string,
  userAddress?: string
): Promise<void> {
  console.log('🔍 Debugging contract state...');
  console.log('Contract:', contractAddress);
  console.log('User:', userAddress);
  
  try {
    // Check contract code
    const code = await publicClient.getBytecode({ address: contractAddress });
    console.log('Contract deployed:', code ? 'Yes' : 'No');
    
    if (userAddress) {
      // Check user balance
      const balance = await publicClient.getBalance({ address: userAddress });
      console.log('User HBAR balance:', (Number(balance) / 1e18).toFixed(4), 'HBAR');
      
      // Check if balance is sufficient
      if (Number(balance) < 0.1e18) {
        console.warn('⚠️ Insufficient HBAR balance for transaction fees');
      }
    }
    
    // Get current block
    const block = await publicClient.getBlock();
    console.log('Current block:', block.number);
  } catch (error) {
    console.error('Failed to debug contract state:', error);
  }
}