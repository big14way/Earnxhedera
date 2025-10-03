import { HEDERA_TESTNET_CONFIG, HEDERA_TESTNET } from '../config/constants';

export async function addHederaTestnetToMetaMask() {
  try {
    // Check if MetaMask is installed
    if (!window.ethereum) {
      throw new Error('MetaMask is not installed');
    }

    // Request to add Hedera Testnet
    await window.ethereum.request({
      method: 'wallet_addEthereumChain',
      params: [
        {
          chainId: HEDERA_TESTNET_CONFIG.chainId,
          chainName: HEDERA_TESTNET_CONFIG.chainName,
          nativeCurrency: HEDERA_TESTNET_CONFIG.nativeCurrency,
          rpcUrls: HEDERA_TESTNET_CONFIG.rpcUrls,
          blockExplorerUrls: [HEDERA_TESTNET.blockExplorer],
        },
      ],
    });

    console.log('✅ Hedera Testnet added to MetaMask');
    return true;
  } catch (error: any) {
    if (error.code === 4001) {
      console.log('User rejected the request to add Hedera Testnet');
    } else {
      console.error('Error adding Hedera Testnet to MetaMask:', error);
    }
    return false;
  }
}

export async function switchToHederaTestnet() {
  try {
    if (!window.ethereum) {
      throw new Error('MetaMask is not installed');
    }

    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: HEDERA_TESTNET_CONFIG.chainId }],
    });

    console.log('✅ Switched to Hedera Testnet');
    return true;
  } catch (error: any) {
    if (error.code === 4902) {
      // Chain not added yet, try to add it
      console.log('Hedera Testnet not found, adding it...');
      return await addHederaTestnetToMetaMask();
    } else if (error.code === 4001) {
      console.log('User rejected the request to switch network');
    } else {
      console.error('Error switching to Hedera Testnet:', error);
    }
    return false;
  }
}

// Declare ethereum on window
declare global {
  interface Window {
    ethereum?: any;
  }
}