// src/wagmi.ts - Wagmi v2.9+ Config with Hedera Testnet
import '@rainbow-me/rainbowkit/styles.css';
import { getDefaultWallets, connectorsForWallets } from '@rainbow-me/rainbowkit';
import { configureChains, createConfig } from 'wagmi';
import { sepolia } from 'wagmi/chains';
import { jsonRpcProvider } from 'wagmi/providers/jsonRpc';
import { defineChain } from 'viem';
import { HEDERA_TESTNET } from './config/constants';

export const hederaTestnet = defineChain({
  id: HEDERA_TESTNET.chainId,
  network: 'hedera-testnet',
  name: HEDERA_TESTNET.name,
  nativeCurrency: HEDERA_TESTNET.nativeCurrency,
  rpcUrls: {
    default: {
      http: HEDERA_TESTNET.rpcUrls,
    },
    public: {
      http: HEDERA_TESTNET.rpcUrls,
    },
  },
  blockExplorers: {
    default: {
      name: 'HashScan',
      url: HEDERA_TESTNET.blockExplorer,
    },
  },
  testnet: true,
});

const { chains, publicClient, webSocketPublicClient } = configureChains(
  [hederaTestnet, sepolia],
  [
    jsonRpcProvider({
      rpc: (chain) => {
        if (chain.id === hederaTestnet.id) {
          return { http: hederaTestnet.rpcUrls.default.http[0] };
        }
        return { http: chain.rpcUrls.default.http[0] };
      },
    }),
  ],
);

// Get WalletConnect project ID - suppress connection if not provided
const projectId = process.env.REACT_APP_WALLETCONNECT_PROJECT_ID || '1eebe528ca0ce94a99ceaa2e915058d7';

// Configure wallets with error handling
let connectors;
try {
  const { wallets } = getDefaultWallets({
    appName: 'EarnX Protocol',
    projectId,
    chains,
  });
  
  connectors = connectorsForWallets([...wallets]);
} catch (error) {
  console.warn('WalletConnect configuration warning (non-critical):', error);
  // Fallback to basic configuration without WalletConnect
  connectors = connectorsForWallets([]);
}

export const config = createConfig({
  autoConnect: false, // Changed to false to prevent automatic WalletConnect attempts
  connectors,
  publicClient,
  webSocketPublicClient,
});

export { chains };
