import fs from "fs";
import path from "path";

function generateReactHooks() {
    console.log("🔧 Generating React Hooks for EarnX Protocol...");
    
    const abisDir = "frontend-abis";
    const hooksDir = "frontend-hooks";
    
    if (!fs.existsSync(hooksDir)) {
        fs.mkdirSync(hooksDir, { recursive: true });
    }
    
    // Read deployment info
    const deploymentsDir = "deployments";
    const deploymentFiles = fs.readdirSync(deploymentsDir)
        .filter(f => f.includes("hedera-testnet"))
        .sort()
        .reverse();
    
    if (deploymentFiles.length === 0) {
        console.error("❌ No deployment files found. Run deployment first.");
        return;
    }
    
    const latestDeployment = JSON.parse(
        fs.readFileSync(path.join(deploymentsDir, deploymentFiles[0]), 'utf8')
    );
    
    console.log("📋 Using deployment:", deploymentFiles[0]);
    
    // Generate contract addresses config
    const contractAddresses = `// EarnX Protocol Contract Addresses - Hedera Testnet
export const EARNX_CONTRACTS = {
  CHAIN_ID: 296,
  NETWORK: "hedera-testnet",
  RPC_URL: "https://testnet.hashio.io/api",
  HASHSCAN_URL: "https://hashscan.io/testnet",
  
  // Core Protocol
  EARNX_PROTOCOL: "${latestDeployment.contracts.EarnXNativeSimple}",
  
  // Verification Systems
  HEDERA_VERIFICATION: "${latestDeployment.contracts.EarnXHederaVerification}",
  CHAINLINK_VERIFICATION: "${latestDeployment.contracts.EarnXChainlinkVerification}",
  
  // Price Management
  PRICE_MANAGER: "${latestDeployment.contracts.EarnXHederaPriceManager}",
  
  // Mock Services (for testing)
  MOCK_HTS: "${latestDeployment.contracts.MockHederaTokenService}",
  MOCK_HCS: "${latestDeployment.contracts.MockHederaConsensusService}",
  MOCK_HFS: "${latestDeployment.contracts.MockHederaFileService}",
};

// Transaction URLs for HashScan
export const getTransactionUrl = (txHash) => 
  \`\${EARNX_CONTRACTS.HASHSCAN_URL}/transaction/\${txHash}\`;

export const getContractUrl = (address) => 
  \`\${EARNX_CONTRACTS.HASHSCAN_URL}/contract/\${address}\`;
`;
    
    fs.writeFileSync(path.join(hooksDir, "contractAddresses.js"), contractAddresses);
    console.log("✅ Generated: contractAddresses.js");
    
    // Generate main EarnX Protocol hook
    const earnxHook = `import { useState, useEffect } from 'react';
import { ethers } from 'ethers';
import { EARNX_CONTRACTS, getTransactionUrl } from './contractAddresses';

// Import ABI (you'll need to copy this from frontend-abis/)
import EarnXNativeSimpleABI from '../abis/EarnXNativeSimple.json';

export const useEarnXProtocol = () => {
  const [contract, setContract] = useState(null);
  const [provider, setProvider] = useState(null);
  const [signer, setSigner] = useState(null);
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Initialize connection
  useEffect(() => {
    initializeConnection();
  }, []);

  const initializeConnection = async () => {
    try {
      if (typeof window.ethereum !== 'undefined') {
        const provider = new ethers.BrowserProvider(window.ethereum);
        const signer = await provider.getSigner();
        const account = await signer.getAddress();
        
        const contract = new ethers.Contract(
          EARNX_CONTRACTS.EARNX_PROTOCOL,
          EarnXNativeSimpleABI.abi,
          signer
        );
        
        setProvider(provider);
        setSigner(signer);
        setAccount(account);
        setContract(contract);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  // Submit Invoice
  const submitInvoice = async (invoiceData) => {
    if (!contract) throw new Error('Contract not initialized');
    
    setLoading(true);
    setError(null);
    
    try {
      const { amount, commodity, supplierCountry, buyerCountry, dueDate, description } = invoiceData;
      
      const tx = await contract.submitInvoice(
        ethers.parseUnits(amount.toString(), 6), // USDC has 6 decimals
        commodity,
        supplierCountry,
        buyerCountry,
        Math.floor(new Date(dueDate).getTime() / 1000),
        description
      );
      
      const receipt = await tx.wait();
      
      return {
        success: true,
        txHash: receipt.hash,
        txUrl: getTransactionUrl(receipt.hash),
        gasUsed: receipt.gasUsed.toString(),
        invoiceId: receipt.logs.length > 0 ? 1 : null // Simplified - parse events properly
      };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  // Verify Invoice
  const verifyInvoice = async (invoiceId, buyerAddress) => {
    if (!contract) throw new Error('Contract not initialized');
    
    setLoading(true);
    setError(null);
    
    try {
      const tx = await contract.verifyInvoice(invoiceId, buyerAddress);
      const receipt = await tx.wait();
      
      return {
        success: true,
        txHash: receipt.hash,
        txUrl: getTransactionUrl(receipt.hash),
        gasUsed: receipt.gasUsed.toString()
      };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  // Invest in Invoice
  const investInInvoice = async (invoiceId, amount) => {
    if (!contract) throw new Error('Contract not initialized');
    
    setLoading(true);
    setError(null);
    
    try {
      const tx = await contract.investInInvoice(
        invoiceId,
        ethers.parseUnits(amount.toString(), 6)
      );
      const receipt = await tx.wait();
      
      return {
        success: true,
        txHash: receipt.hash,
        txUrl: getTransactionUrl(receipt.hash),
        gasUsed: receipt.gasUsed.toString()
      };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  // Get Invoice Details
  const getInvoice = async (invoiceId) => {
    if (!contract) throw new Error('Contract not initialized');
    
    try {
      const invoice = await contract.getInvoice(invoiceId);
      return {
        id: invoice.id.toString(),
        tokenId: invoice.tokenId.toString(),
        supplier: invoice.supplier,
        buyer: invoice.buyer,
        amount: ethers.formatUnits(invoice.amount, 6),
        commodity: invoice.commodity,
        supplierCountry: invoice.supplierCountry,
        buyerCountry: invoice.buyerCountry,
        dueDate: new Date(Number(invoice.dueDate) * 1000),
        status: invoice.status,
        description: invoice.description
      };
    } catch (err) {
      setError(err.message);
      return null;
    }
  };

  // Get Protocol Stats
  const getProtocolStats = async () => {
    if (!contract) throw new Error('Contract not initialized');
    
    try {
      const stats = await contract.getProtocolStats();
      return {
        totalInvoices: stats.totalInvoices.toString(),
        totalVolume: stats.totalVolume ? ethers.formatUnits(stats.totalVolume, 6) : "0",
        totalInvestments: stats.totalInvestments ? ethers.formatUnits(stats.totalInvestments, 6) : "0",
        activeInvoices: stats.activeInvoices.toString()
      };
    } catch (err) {
      setError(err.message);
      return null;
    }
  };

  // Get African Countries
  const getAfricanCountries = async () => {
    if (!contract) throw new Error('Contract not initialized');
    
    try {
      const countries = ["NG", "KE", "GH", "ET", "ZA", "TZ"]; // Common African countries
      const countryData = [];
      
      for (const code of countries) {
        try {
          const country = await contract.africanCountries(code);
          if (country.supported) {
            countryData.push({
              code: country.countryCode,
              riskScore: country.riskScore.toString(),
              tradeVolume: ethers.formatUnits(country.tradeVolume, 6),
              supported: country.supported
            });
          }
        } catch (err) {
          // Country not found, skip
        }
      }
      
      return countryData;
    } catch (err) {
      setError(err.message);
      return [];
    }
  };

  return {
    // State
    contract,
    provider,
    signer,
    account,
    loading,
    error,
    
    // Actions
    initializeConnection,
    submitInvoice,
    verifyInvoice,
    investInInvoice,
    
    // Queries
    getInvoice,
    getProtocolStats,
    getAfricanCountries,
    
    // Utils
    isConnected: !!contract,
    networkInfo: {
      chainId: EARNX_CONTRACTS.CHAIN_ID,
      network: EARNX_CONTRACTS.NETWORK,
      rpcUrl: EARNX_CONTRACTS.RPC_URL
    }
  };
};
`;
    
    fs.writeFileSync(path.join(hooksDir, "useEarnXProtocol.js"), earnxHook);
    console.log("✅ Generated: useEarnXProtocol.js");
    
    // Generate price manager hook
    const priceHook = `import { useState, useEffect } from 'react';
import { ethers } from 'ethers';
import { EARNX_CONTRACTS } from './contractAddresses';

// Import ABI
import EarnXHederaPriceManagerABI from '../abis/EarnXHederaPriceManager.json';

export const usePriceManager = () => {
  const [contract, setContract] = useState(null);
  const [prices, setPrices] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    initializeContract();
  }, []);

  const initializeContract = async () => {
    try {
      if (typeof window.ethereum !== 'undefined') {
        const provider = new ethers.BrowserProvider(window.ethereum);
        const contract = new ethers.Contract(
          EARNX_CONTRACTS.PRICE_MANAGER,
          EarnXHederaPriceManagerABI.abi,
          provider
        );
        setContract(contract);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const getPrices = async () => {
    if (!contract) return;
    
    setLoading(true);
    try {
      const [ethPrice, usdcPrice, btcPrice, linkPrice] = await Promise.all([
        contract.getETHPrice(),
        contract.getUSDCPrice(),
        contract.getBTCPrice(),
        contract.getLINKPrice()
      ]);
      
      const priceData = {
        ETH: ethers.formatUnits(ethPrice, 8),
        USDC: ethers.formatUnits(usdcPrice, 8),
        BTC: ethers.formatUnits(btcPrice, 8),
        LINK: ethers.formatUnits(linkPrice, 8),
        lastUpdated: new Date().toISOString()
      };
      
      setPrices(priceData);
      return priceData;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setLoading(false);
    }
  };

  return {
    contract,
    prices,
    loading,
    error,
    getPrices,
    isConnected: !!contract
  };
};
`;
    
    fs.writeFileSync(path.join(hooksDir, "usePriceManager.js"), priceHook);
    console.log("✅ Generated: usePriceManager.js");
    
    // Generate README for frontend integration
    const readme = `# EarnX Protocol Frontend Integration

## 🚀 Quick Start

### 1. Copy Files to Your Frontend Project

\`\`\`bash
# Copy ABIs
cp -r frontend-abis/ your-frontend-project/src/abis/

# Copy Hooks
cp -r frontend-hooks/ your-frontend-project/src/hooks/
\`\`\`

### 2. Install Dependencies

\`\`\`bash
npm install ethers
\`\`\`

### 3. Use in Your React Components

\`\`\`jsx
import { useEarnXProtocol } from './hooks/useEarnXProtocol';
import { usePriceManager } from './hooks/usePriceManager';

function EarnXDashboard() {
  const {
    account,
    loading,
    error,
    submitInvoice,
    verifyInvoice,
    investInInvoice,
    getProtocolStats,
    isConnected
  } = useEarnXProtocol();
  
  const { prices, getPrices } = usePriceManager();
  
  useEffect(() => {
    if (isConnected) {
      getPrices();
    }
  }, [isConnected]);
  
  const handleSubmitInvoice = async () => {
    const result = await submitInvoice({
      amount: 10000,
      commodity: "COFFEE",
      supplierCountry: "NG",
      buyerCountry: "DE", 
      dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      description: "Premium Nigerian coffee export"
    });
    
    if (result.success) {
      console.log("Invoice submitted:", result.txUrl);
    }
  };
  
  return (
    <div>
      <h1>EarnX Protocol Dashboard</h1>
      {isConnected ? (
        <div>
          <p>Connected: {account}</p>
          <button onClick={handleSubmitInvoice}>Submit Invoice</button>
        </div>
      ) : (
        <button onClick={() => window.ethereum?.request({ method: 'eth_requestAccounts' })}>
          Connect Wallet
        </button>
      )}
    </div>
  );
}
\`\`\`

## 📋 Contract Addresses (Hedera Testnet)

- **EarnX Protocol**: \`${latestDeployment.contracts.EarnXNativeSimple}\`
- **Hedera Verification**: \`${latestDeployment.contracts.EarnXHederaVerification}\`
- **Price Manager**: \`${latestDeployment.contracts.EarnXHederaPriceManager}\`

## 🔍 Verify Transactions

All transactions can be verified on HashScan:
https://hashscan.io/testnet

## 🌐 Network Configuration

Add Hedera Testnet to MetaMask:
- **Network Name**: Hedera Testnet
- **RPC URL**: https://testnet.hashio.io/api
- **Chain ID**: 296
- **Currency Symbol**: HBAR
- **Block Explorer**: https://hashscan.io/testnet

## 📚 Available Hooks

### useEarnXProtocol()
- \`submitInvoice(invoiceData)\` - Submit new invoice
- \`verifyInvoice(invoiceId, buyerAddress)\` - Verify invoice
- \`investInInvoice(invoiceId, amount)\` - Invest in invoice
- \`getInvoice(invoiceId)\` - Get invoice details
- \`getProtocolStats()\` - Get protocol statistics
- \`getAfricanCountries()\` - Get supported countries

### usePriceManager()
- \`getPrices()\` - Get current crypto prices
- \`prices\` - Current price data

## 🧪 Test Data

Use these test transactions to verify everything is working:
${latestDeployment.transactions.map(tx => `- ${tx.type}: ${tx.hash}`).join('\n')}
`;
    
    fs.writeFileSync(path.join(hooksDir, "README.md"), readme);
    console.log("✅ Generated: README.md");
    
    console.log("\n🎉 Frontend hooks generated successfully!");
    console.log("📁 Files created in:", hooksDir);
    console.log("📋 Next steps:");
    console.log("1. Copy frontend-abis/ and frontend-hooks/ to your React project");
    console.log("2. Install ethers: npm install ethers");
    console.log("3. Import and use the hooks in your components");
    console.log("4. Test with the deployed contracts on Hedera testnet");
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
    generateReactHooks();
}

export { generateReactHooks };
