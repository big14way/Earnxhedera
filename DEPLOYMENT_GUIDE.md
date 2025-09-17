# 🚀 EarnX Protocol - Hedera Testnet Deployment Guide

## 📋 Prerequisites

### 1. Hedera Testnet Account Setup

1. **Create Hedera Account**:
   - Go to [Hedera Portal](https://portal.hedera.com/)
   - Create a testnet account
   - Note your Account ID (format: 0.0.xxxxx)
   - Get your private key

2. **Fund Your Account**:
   - Visit [Hedera Faucet](https://portal.hedera.com/faucet)
   - Request testnet HBAR (you need ~50 HBAR for deployment)

### 2. Environment Setup

```bash
# Copy environment template
cp .env.example .env

# Edit .env with your credentials
nano .env
```

**Required .env variables:**
```bash
# Your Hedera testnet account details
HEDERA_ACCOUNT_ID=0.0.your_account_id
HEDERA_PRIVATE_KEY=your_hedera_private_key_here
HEDERA_NETWORK=testnet

# Optional: Chainlink subscription (can be set to 1 for testing)
HEDERA_CHAINLINK_SUBSCRIPTION_ID=1
```

## 🚀 Deployment Steps

### Step 1: Deploy to Hedera Testnet

```bash
# Deploy all contracts and run tests
npx hardhat run scripts/deploy-and-verify-testnet.js --network hedera-testnet
```

**Expected Output:**
```
🚀 DEPLOYING EARNX TO HEDERA TESTNET
🔗 All transactions will be visible on HashScan!
============================================================
👤 Deploying with account: 0xYourAddress
💰 Account balance: 45.5 HBAR

🔧 STEP 1: Deploying Mock Hedera Services...
✅ MockHederaTokenService deployed: 0x...
✅ MockHederaConsensusService deployed: 0x...
✅ MockHederaFileService deployed: 0x...

💰 STEP 2: Deploying Price Manager...
✅ EarnXHederaPriceManager deployed: 0x...

🔍 STEP 3: Deploying Hedera Native Verification...
✅ EarnXHederaVerification deployed: 0x...

🔗 STEP 4: Deploying Chainlink Verification...
✅ EarnXChainlinkVerification deployed: 0x...

🌟 STEP 5: Deploying EarnX Native Protocol...
✅ EarnXNativeSimple deployed: 0x...

⚙️ STEP 6: Initializing Contracts...
✅ Native tokens initialized! Tx hash: 0x...
✅ Chainlink verification linked! Tx hash: 0x...

🧪 STEP 7: Testing with Real Transactions...
📄 Testing invoice submission...
✅ Invoice submitted! Tx hash: 0x...
🔍 Testing invoice verification...
✅ Invoice verified! Tx hash: 0x...
💰 Testing investment...
✅ Investment made! Tx hash: 0x...

📋 STEP 8: Generating ABIs for Frontend...
✅ Generated ABI: frontend-abis/EarnXNativeSimple.json
✅ Generated ABI: frontend-abis/EarnXHederaVerification.json
✅ Generated ABI: frontend-abis/EarnXChainlinkVerification.json
✅ Generated ABI: frontend-abis/EarnXHederaPriceManager.json

💾 STEP 9: Saving Deployment Information...
✅ Deployment info saved: deployments/hedera-testnet-1234567890.json

🎉 DEPLOYMENT COMPLETE!
============================================================
🌐 Network: Hedera Testnet (Chain ID: 296)
🔗 HashScan: https://hashscan.io/testnet

📋 DEPLOYED CONTRACTS:
🌟 EarnX Protocol: 0x...
🔍 Hedera Verification: 0x...
🔗 Chainlink Verification: 0x...
💰 Price Manager: 0x...

🧪 TEST TRANSACTIONS SUBMITTED:
1. initialization: 0x... (123456 gas)
2. chainlink_link: 0x... (67890 gas)
3. invoice_submission: 0x... (345678 gas)
4. invoice_verification: 0x... (123456 gas)
5. investment: 0x... (234567 gas)

📁 FRONTEND FILES GENERATED:
📋 ABIs Directory: frontend-abis
   • EarnXNativeSimple: frontend-abis/EarnXNativeSimple.json
   • EarnXHederaVerification: frontend-abis/EarnXHederaVerification.json
   • EarnXChainlinkVerification: frontend-abis/EarnXChainlinkVerification.json
   • EarnXHederaPriceManager: frontend-abis/EarnXHederaPriceManager.json

🔍 VERIFY ON HASHSCAN:
Visit https://hashscan.io/testnet and search for:
   • 0x... (initialization)
   • 0x... (invoice_submission)
   • 0x... (invoice_verification)
   • 0x... (investment)

🚀 READY FOR FRONTEND INTEGRATION!
```

### Step 2: Verify Transactions on HashScan

```bash
# Verify all transactions are on-chain
npx hardhat run scripts/verify-hashscan-transactions.js --network hedera-testnet
```

### Step 3: Generate Frontend Hooks

```bash
# Generate React hooks for frontend integration
node scripts/generate-frontend-hooks.js
```

## 🔍 HashScan Verification

### Contract Verification
Visit [HashScan Testnet](https://hashscan.io/testnet) and search for your contract addresses:

1. **EarnX Protocol**: Search for main contract address
2. **Verification Contracts**: Check verification system deployments
3. **Price Manager**: Verify price feed integration

### Transaction Verification
Each deployment step creates transactions you can verify:

1. **Contract Deployments**: 5 deployment transactions
2. **Initialization**: Protocol setup transactions
3. **Test Transactions**: Invoice submission, verification, investment

**Example HashScan URLs:**
- Contract: `https://hashscan.io/testnet/contract/0xYourContractAddress`
- Transaction: `https://hashscan.io/testnet/transaction/0xYourTxHash`

## 📁 Frontend Integration

### Generated Files Structure
```
frontend-abis/
├── EarnXNativeSimple.json
├── EarnXHederaVerification.json
├── EarnXChainlinkVerification.json
└── EarnXHederaPriceManager.json

frontend-hooks/
├── contractAddresses.js
├── useEarnXProtocol.js
├── usePriceManager.js
└── README.md

deployments/
└── hedera-testnet-[timestamp].json
```

### Copy to Your Frontend Project

```bash
# Copy ABIs
cp -r frontend-abis/ your-frontend-project/src/abis/

# Copy hooks
cp -r frontend-hooks/ your-frontend-project/src/hooks/

# Install dependencies in your frontend
cd your-frontend-project
npm install ethers
```

### Example React Component

```jsx
import { useEarnXProtocol } from './hooks/useEarnXProtocol';

function EarnXDashboard() {
  const {
    account,
    loading,
    submitInvoice,
    getProtocolStats,
    isConnected
  } = useEarnXProtocol();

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
      console.log("Transaction:", result.txUrl);
      // Open HashScan to show transaction
      window.open(result.txUrl, '_blank');
    }
  };

  return (
    <div>
      <h1>EarnX Protocol</h1>
      {isConnected ? (
        <div>
          <p>Connected: {account}</p>
          <button onClick={handleSubmitInvoice}>
            Submit Invoice
          </button>
        </div>
      ) : (
        <button onClick={() => window.ethereum?.request({ method: 'eth_requestAccounts' })}>
          Connect Wallet
        </button>
      )}
    </div>
  );
}
```

## 🌐 MetaMask Configuration

Add Hedera Testnet to MetaMask:

- **Network Name**: Hedera Testnet
- **RPC URL**: `https://testnet.hashio.io/api`
- **Chain ID**: `296`
- **Currency Symbol**: `HBAR`
- **Block Explorer**: `https://hashscan.io/testnet`

## 🧪 Testing Checklist

### ✅ On-Chain Verification
- [ ] All contracts deployed to Hedera testnet
- [ ] Contract addresses visible on HashScan
- [ ] Test transactions confirmed on HashScan
- [ ] Gas costs reasonable for Hedera network

### ✅ Frontend Integration
- [ ] ABIs generated and copied to frontend
- [ ] React hooks working with deployed contracts
- [ ] MetaMask connected to Hedera testnet
- [ ] Transactions submitting successfully
- [ ] HashScan links opening correctly

### ✅ Protocol Functionality
- [ ] Invoice submission working
- [ ] Invoice verification working
- [ ] Investment flow working
- [ ] Protocol stats retrievable
- [ ] African countries data accessible
- [ ] Price feeds functional

## 🚀 Next Steps

1. **Deploy to Hedera Testnet** ✅
2. **Verify on HashScan** ✅
3. **Generate Frontend Files** ✅
4. **Integrate with Frontend** 🔄
5. **Test Complete Flow** 🔄
6. **Deploy to Hedera Mainnet** 🔄

## 🆘 Troubleshooting

### Common Issues

1. **Insufficient HBAR Balance**
   - Get more testnet HBAR from faucet
   - Each deployment needs ~10-20 HBAR

2. **Network Connection Issues**
   - Check RPC URL: `https://testnet.hashio.io/api`
   - Verify Chain ID: `296`

3. **Transaction Failures**
   - Check gas limits in hardhat.config.cjs
   - Verify account has sufficient balance

4. **Frontend Connection Issues**
   - Add Hedera testnet to MetaMask
   - Check contract addresses in hooks
   - Verify ABI files are correctly imported

### Support Resources

- **Hedera Documentation**: https://docs.hedera.com/
- **HashScan Explorer**: https://hashscan.io/testnet
- **Hedera Discord**: https://discord.gg/hedera
- **Portal & Faucet**: https://portal.hedera.com/

---

**Ready to deploy? Run the deployment command and watch your contracts go live on Hedera! 🚀**
