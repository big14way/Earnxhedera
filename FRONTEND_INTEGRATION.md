# 🚀 EarnX Protocol - Frontend Integration Guide

## ✅ **DEPLOYMENT COMPLETE - CONTRACTS LIVE ON HEDERA TESTNET!**

### 📋 **Live Contract Addresses**

All contracts are deployed and verified on Hedera Testnet:

| Contract | Address | HashScan Link |
|----------|---------|---------------|
| **EarnX Protocol** | `0xE4993DBF1FB3c88f938DCCD8a4a1c5aB2dF29770` | [View on HashScan](https://hashscan.io/testnet/contract/0xE4993DBF1FB3c88f938DCCD8a4a1c5aB2dF29770) |
| **Hedera Verification** | `0x18c8722962602633172DF8FcBFD843C417e7Be16` | [View on HashScan](https://hashscan.io/testnet/contract/0x18c8722962602633172DF8FcBFD843C417e7Be16) |
| **Chainlink Verification** | `0x278caB9520AfDE19Cffc4Ce7534756FD1C415964` | [View on HashScan](https://hashscan.io/testnet/contract/0x278caB9520AfDE19Cffc4Ce7534756FD1C415964) |
| **Price Manager** | `0x2f62E21A177924f2Dc491395fab8f5C61AB50CE4` | [View on HashScan](https://hashscan.io/testnet/contract/0x2f62E21A177924f2Dc491395fab8f5C61AB50CE4) |

### 🌐 **Network Details**
- **Network**: Hedera Testnet
- **Chain ID**: 296
- **RPC URL**: https://testnet.hashio.io/api
- **Explorer**: https://hashscan.io/testnet

## 📁 **Frontend Files Ready**

### **Generated Files:**
```
frontend-abis/
├── EarnXNativeSimple.json          # Main protocol ABI
├── EarnXHederaVerification.json    # Native verification ABI
├── EarnXChainlinkVerification.json # Chainlink verification ABI
└── EarnXHederaPriceManager.json    # Price manager ABI

frontend-hooks/
├── contractAddresses.js            # Contract addresses & network config
├── useEarnXProtocol.js             # Main protocol React hook
└── usePriceManager.js              # Price manager React hook
```

## 🔧 **Integration Steps**

### **Step 1: Copy Files to Your Frontend**

```bash
# Copy ABIs to your React project
cp -r frontend-abis/ your-frontend-project/src/abis/

# Copy hooks to your React project  
cp -r frontend-hooks/ your-frontend-project/src/hooks/
```

### **Step 2: Install Dependencies**

```bash
cd your-frontend-project
npm install ethers
```

### **Step 3: Add Hedera Testnet to MetaMask**

```javascript
import { addHederaTestnetToMetaMask } from './hooks/contractAddresses';

// Add network to MetaMask
const addNetwork = async () => {
  const success = await addHederaTestnetToMetaMask();
  if (success) {
    console.log('Hedera Testnet added to MetaMask!');
  }
};
```

**Or manually add to MetaMask:**
- **Network Name**: Hedera Testnet
- **RPC URL**: `https://testnet.hashio.io/api`
- **Chain ID**: `296`
- **Currency Symbol**: `HBAR`
- **Block Explorer**: `https://hashscan.io/testnet`

### **Step 4: Use in Your React Components**

```jsx
import React, { useEffect, useState } from 'react';
import { useEarnXProtocol } from './hooks/useEarnXProtocol';
import { usePriceManager } from './hooks/usePriceManager';
import { getTransactionUrl, getContractUrl } from './hooks/contractAddresses';

function EarnXDashboard() {
  const {
    account,
    loading,
    error,
    submitInvoice,
    verifyInvoice,
    investInInvoice,
    getInvoice,
    getProtocolStats,
    isConnected
  } = useEarnXProtocol();
  
  const { prices, getPrices } = usePriceManager();
  const [stats, setStats] = useState(null);

  useEffect(() => {
    if (isConnected) {
      loadData();
    }
  }, [isConnected]);

  const loadData = async () => {
    const protocolStats = await getProtocolStats();
    setStats(protocolStats);
    await getPrices();
  };

  const handleSubmitInvoice = async () => {
    const invoiceData = {
      amount: 10000, // $10,000 USDC
      commodity: "COFFEE",
      supplierCountry: "NG", // Nigeria
      buyerCountry: "DE", // Germany
      dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
      description: "Premium Nigerian coffee export"
    };

    const result = await submitInvoice(invoiceData);
    
    if (result.success) {
      alert(`Invoice submitted! View on HashScan: ${result.txUrl}`);
      // Refresh data
      loadData();
    } else {
      alert(`Error: ${result.error}`);
    }
  };

  const handleVerifyInvoice = async () => {
    const invoiceId = 1; // Example invoice ID
    const buyerAddress = "0x90F79bf6EB2c4f870365E785982E1f101E93b906";
    
    const result = await verifyInvoice(invoiceId, buyerAddress);
    
    if (result.success) {
      alert(`Invoice verified! View on HashScan: ${result.txUrl}`);
      loadData();
    } else {
      alert(`Error: ${result.error}`);
    }
  };

  const handleInvest = async () => {
    const invoiceId = 1; // Example invoice ID
    const amount = 5000; // $5,000 USDC
    
    const result = await investInInvoice(invoiceId, amount);
    
    if (result.success) {
      alert(`Investment successful! View on HashScan: ${result.txUrl}`);
      loadData();
    } else {
      alert(`Error: ${result.error}`);
    }
  };

  if (!isConnected) {
    return (
      <div className="earnx-dashboard">
        <h1>EarnX Protocol - African Trade Finance</h1>
        <p>Connect your wallet to interact with the protocol</p>
        <button 
          onClick={() => window.ethereum?.request({ method: 'eth_requestAccounts' })}
          className="connect-button"
        >
          Connect Wallet
        </button>
        <p>
          <small>
            Make sure you're connected to Hedera Testnet (Chain ID: 296)
          </small>
        </p>
      </div>
    );
  }

  return (
    <div className="earnx-dashboard">
      <header>
        <h1>🌍 EarnX Protocol Dashboard</h1>
        <p>Connected: {account}</p>
        <p>Network: Hedera Testnet</p>
      </header>

      {loading && <div className="loading">Processing transaction...</div>}
      {error && <div className="error">Error: {error}</div>}

      <div className="stats-section">
        <h2>📊 Protocol Statistics</h2>
        {stats && (
          <div className="stats-grid">
            <div className="stat-card">
              <h3>Total Invoices</h3>
              <p>{stats.totalInvoices}</p>
            </div>
            <div className="stat-card">
              <h3>Total Volume</h3>
              <p>${stats.totalVolume} USDC</p>
            </div>
            <div className="stat-card">
              <h3>Total Investments</h3>
              <p>${stats.totalInvestments} USDC</p>
            </div>
            <div className="stat-card">
              <h3>Active Invoices</h3>
              <p>{stats.activeInvoices}</p>
            </div>
          </div>
        )}
      </div>

      <div className="prices-section">
        <h2>💰 Current Prices</h2>
        {prices.ETH && (
          <div className="prices-grid">
            <div className="price-card">ETH: ${prices.ETH}</div>
            <div className="price-card">USDC: ${prices.USDC}</div>
            <div className="price-card">BTC: ${prices.BTC}</div>
            <div className="price-card">LINK: ${prices.LINK}</div>
          </div>
        )}
      </div>

      <div className="actions-section">
        <h2>🚀 Actions</h2>
        <div className="actions-grid">
          <button onClick={handleSubmitInvoice} className="action-button">
            📄 Submit Invoice
          </button>
          <button onClick={handleVerifyInvoice} className="action-button">
            ✅ Verify Invoice
          </button>
          <button onClick={handleInvest} className="action-button">
            💰 Make Investment
          </button>
          <button onClick={loadData} className="action-button">
            🔄 Refresh Data
          </button>
        </div>
      </div>

      <div className="links-section">
        <h2>🔗 Useful Links</h2>
        <div className="links-grid">
          <a 
            href={getContractUrl("0xE4993DBF1FB3c88f938DCCD8a4a1c5aB2dF29770")} 
            target="_blank" 
            rel="noopener noreferrer"
          >
            📋 View Main Contract on HashScan
          </a>
          <a 
            href="https://hashscan.io/testnet" 
            target="_blank" 
            rel="noopener noreferrer"
          >
            🔍 HashScan Explorer
          </a>
          <a 
            href="https://portal.hedera.com/faucet" 
            target="_blank" 
            rel="noopener noreferrer"
          >
            🚰 Get Testnet HBAR
          </a>
        </div>
      </div>
    </div>
  );
}

export default EarnXDashboard;
```

## 🧪 **Testing Your Integration**

### **Test Transactions:**
1. **Submit Invoice**: Creates a new trade invoice
2. **Verify Invoice**: Admin verification of submitted invoice  
3. **Make Investment**: Invest in verified invoices
4. **View Stats**: Check protocol statistics

### **Expected Results:**
- All transactions should appear on HashScan
- Gas costs should be reasonable (~0.01-0.1 HBAR per transaction)
- Contract interactions should work smoothly

## 🔍 **Verification on HashScan**

Visit these links to verify your contracts are live:

1. **Main Protocol**: https://hashscan.io/testnet/contract/0xE4993DBF1FB3c88f938DCCD8a4a1c5aB2dF29770
2. **Verification System**: https://hashscan.io/testnet/contract/0x18c8722962602633172DF8FcBFD843C417e7Be16
3. **Price Manager**: https://hashscan.io/testnet/contract/0x2f62E21A177924f2Dc491395fab8f5C61AB50CE4

## 🎉 **Success!**

Your EarnX Protocol is now:
- ✅ **Deployed** to Hedera Testnet
- ✅ **Verified** on HashScan  
- ✅ **Ready** for frontend integration
- ✅ **Tested** with real transactions

**All transactions will be visible on HashScan for complete transparency!** 🌟

---

**Need help?** Check the contract addresses and transaction hashes on HashScan to verify everything is working correctly.
