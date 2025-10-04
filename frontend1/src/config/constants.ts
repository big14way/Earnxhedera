const DEFAULT_HEDERA_RPC_URL = 'https://testnet.hashio.io/api';

const primaryRpcFromEnv = process.env.REACT_APP_HEDERA_RPC_URL?.trim();
const fallbackRpcEnv = process.env.REACT_APP_HEDERA_RPC_FALLBACK_URLS || '';

const resolvedRpcUrls = Array.from(
  new Set(
    [
      primaryRpcFromEnv && primaryRpcFromEnv.length > 0 ? primaryRpcFromEnv : DEFAULT_HEDERA_RPC_URL,
      ...fallbackRpcEnv
        .split(',')
        .map(url => url.trim())
        .filter(Boolean),
      DEFAULT_HEDERA_RPC_URL,
    ].filter(Boolean)
  )
);

export const HEDERA_RPC_URLS = resolvedRpcUrls;
export const HEDERA_PRIMARY_RPC_URL = resolvedRpcUrls[0] || DEFAULT_HEDERA_RPC_URL;

export const COMMODITIES = [
  { value: '', label: 'Select commodity' },
  { value: 'COCOA', label: 'Cocoa' },
  { value: 'COFFEE', label: 'Coffee' },
  { value: 'WHEAT', label: 'Wheat' },
  { value: 'COTTON', label: 'Cotton' },
  { value: 'PALM_OIL', label: 'Palm Oil' },
  { value: 'TEA', label: 'Tea' },
  { value: 'SUGAR', label: 'Sugar' },
];

export const COUNTRIES = [
  { value: 'NG', label: 'Nigeria', supported: true }, // ✅ Contract verified
  { value: 'KE', label: 'Kenya', supported: true },   // ✅ Contract verified
  { value: 'GH', label: 'Ghana', supported: true },   // ✅ Contract verified
  { value: 'ET', label: 'Ethiopia', supported: false }, // ❌ Contract rejected
  { value: 'ZA', label: 'South Africa', supported: false }, // ❌ Contract rejected
  { value: 'TZ', label: 'Tanzania', supported: false },
  { value: 'UG', label: 'Uganda', supported: false },
  { value: 'RW', label: 'Rwanda', supported: false },
  { value: 'SN', label: 'Senegal', supported: false },
];

// Hedera Testnet Contract Addresses (REAL HTS/HCS/HFS INTEGRATION - LIVE)
export const CONTRACT_ADDRESSES = {
  // Core Protocol (Real Hedera Native Services Integration)
  EARNX_PROTOCOL: "0x8383ECdE0b48F0b6bbF01e5a18B60965daA4FE9f", // ✅ Deployed 2025-10-03 with real HTS NFT minting

  // HCS Verification System (Automated Consensus Verification)
  HCS_VERIFICATION: "0xcc4Df62Be7675059997eAC6aA56900674708f9a5",

  // Legacy Verification Systems (Hedera Native)
  HEDERA_VERIFICATION: "0x81b5F85ea76c109243C110acF376670C5a408fF4",

  // Price Management (Pyth Network - LIVE)
  PYTH_PRICE_MANAGER: "0x058aF11c3593ee587DB6a95b50424811d257ef30",
  PRICE_MANAGER: "0x058aF11c3593ee587DB6a95b50424811d257ef30", // Alias for compatibility

  // Hedera Native Services (Mock for Testing)
  MOCK_HTS: "0x167", // Native HTS address
  MOCK_HCS: "0x4ef80A772950708269c4f9a991143E97fD28bB34",
  MOCK_HFS: "0x71f1F3719E90F56969334553aC38eF043E6161F3",

  // Test Tokens
  MOCK_USDC: "0xb3Dd2e6E5DcBFF6F2dAa568375b8467cAD363f01",
};

export const PROTOCOL_FEATURES = {
  AUTO_APPROVE_INVOICES: true,
};

// Pyth Network Configuration
export const PYTH_CONFIG = {
  CONTRACT_ADDRESS: '0xa2aa501b19aff244d90cc15a4cf739d2725b5729', // Hedera testnet
  HERMES_API_URL: 'https://hermes.pyth.network',
  PRICE_IDS: {
    ETH_USD: '0xff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace',
    BTC_USD: '0xe62df6c8b4c85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43',
    USDC_USD: '0xeaa020c61cc479712813461ce153894a96a6c00b21ed0cfc2798d1f9a9e9c94a',
  },
  UPDATE_INTERVAL: 30000, // 30 seconds
  MAX_PRICE_AGE: 300, // 5 minutes
} as const;

// Network Configuration
export const HEDERA_TESTNET = {
  chainId: 296,
  name: "Hedera Testnet",
  rpcUrl: HEDERA_PRIMARY_RPC_URL,
  rpcUrls: HEDERA_RPC_URLS,
  blockExplorer: "https://hashscan.io/testnet",
  nativeCurrency: {
    name: "HBAR",
    symbol: "HBAR",
    decimals: 18,
  },
};

// HashScan URLs
export const getTransactionUrl = (txHash: string) =>
  `${HEDERA_TESTNET.blockExplorer}/contract/${CONTRACT_ADDRESSES.EARNX_PROTOCOL}`;

export const getContractUrl = (address: string) =>
  `${HEDERA_TESTNET.blockExplorer}/contract/${address}`;

// MetaMask Network Configuration
export const HEDERA_TESTNET_CONFIG = {
  chainId: '0x128', // 296 in hex
  chainName: 'Hedera Testnet',
  nativeCurrency: HEDERA_TESTNET.nativeCurrency,
  rpcUrls: HEDERA_TESTNET.rpcUrls,
  blockExplorerUrls: [HEDERA_TESTNET.blockExplorer],
};
