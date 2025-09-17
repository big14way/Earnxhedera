// EarnX Protocol Contract Addresses - Hedera Testnet
export const EARNX_CONTRACTS = {
  CHAIN_ID: 296,
  NETWORK: "hedera-testnet",
  RPC_URL: "https://testnet.hashio.io/api",
  HASHSCAN_URL: "https://hashscan.io/testnet",
  
  // Core Protocol
  EARNX_PROTOCOL: "0xE4993DBF1FB3c88f938DCCD8a4a1c5aB2dF29770",
  
  // Verification Systems
  HEDERA_VERIFICATION: "0x18c8722962602633172DF8FcBFD843C417e7Be16",
  CHAINLINK_VERIFICATION: "0x278caB9520AfDE19Cffc4Ce7534756FD1C415964",
  
  // Price Management
  PRICE_MANAGER: "0x2f62E21A177924f2Dc491395fab8f5C61AB50CE4",
  
  // Mock Services (for testing)
  MOCK_HTS: "0x7558DE0cf5d7ae75cD76Ed204cb8372Dc73552bF",
  MOCK_HCS: "0x1310215C9c294C88603565928f0c0e319e11f889",
  MOCK_HFS: "0x22c7f042541A3EFc8aB376E10b223Fe4C4055C78",
};

// Transaction URLs for HashScan
export const getTransactionUrl = (txHash) => 
  `${EARNX_CONTRACTS.HASHSCAN_URL}/transaction/${txHash}`;

export const getContractUrl = (address) => 
  `${EARNX_CONTRACTS.HASHSCAN_URL}/contract/${address}`;
