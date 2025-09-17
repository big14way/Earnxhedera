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
  { value: 'NG', label: 'Nigeria', supported: true },
  { value: 'KE', label: 'Kenya', supported: true },
  { value: 'GH', label: 'Ghana', supported: true },
  { value: 'ET', label: 'Ethiopia', supported: true },
  { value: 'ZA', label: 'South Africa', supported: true },
  { value: 'TZ', label: 'Tanzania', supported: false },
  { value: 'UG', label: 'Uganda', supported: false },
  { value: 'RW', label: 'Rwanda', supported: false },
  { value: 'SN', label: 'Senegal', supported: false },
];

// Hedera Testnet Contract Addresses (LIVE PYTH DEPLOYMENT)
export const CONTRACT_ADDRESSES = {
  // Core Protocol (Updated with Pyth Integration)
  EARNX_PROTOCOL: "0xa984D5cFa42D3264EC11A0F43B6140b0496338AC",

  // Verification Systems (Hedera Native)
  HEDERA_VERIFICATION: "0x81b5F85ea76c109243C110acF376670C5a408fF4",

  // Price Management (Pyth Network - LIVE)
  PYTH_PRICE_MANAGER: "0x058aF11c3593ee587DB6a95b50424811d257ef30",
  PRICE_MANAGER: "0x058aF11c3593ee587DB6a95b50424811d257ef30", // Alias for compatibility

  // Mock Services (for testing)
  MOCK_HTS: "0x7558DE0cf5d7ae75cD76Ed204cb8372Dc73552bF",
  MOCK_HCS: "0x1310215C9c294C88603565928f0c0e319e11f889",
  MOCK_HFS: "0x22c7f042541A3EFc8aB376E10b223Fe4C4055C78",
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
  rpcUrl: "https://testnet.hashio.io/api",
  blockExplorer: "https://hashscan.io/testnet",
  nativeCurrency: {
    name: "HBAR",
    symbol: "HBAR",
    decimals: 18,
  },
};

// HashScan URLs
export const getTransactionUrl = (txHash: string) =>
  `${HEDERA_TESTNET.blockExplorer}/transaction/${txHash}`;

export const getContractUrl = (address: string) =>
  `${HEDERA_TESTNET.blockExplorer}/contract/${address}`;

// MetaMask Network Configuration
export const HEDERA_TESTNET_CONFIG = {
  chainId: '0x128', // 296 in hex
  chainName: 'Hedera Testnet',
  nativeCurrency: HEDERA_TESTNET.nativeCurrency,
  rpcUrls: [HEDERA_TESTNET.rpcUrl],
  blockExplorerUrls: [HEDERA_TESTNET.blockExplorer],
};
