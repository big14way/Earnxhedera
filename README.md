# EarnX Protocol – African Trade Finance on Hedera

[![Built on Hedera](https://img.shields.io/badge/Built%20on-Hedera-7E3799?style=for-the-badge)](https://hedera.com)
[![Powered by Pyth](https://img.shields.io/badge/Oracle-Pyth%20Network-4A3DF3?style=for-the-badge)](https://pyth.network)
[![Status](https://img.shields.io/badge/Status-Testnet%20Live-success?style=for-the-badge)]()
[![License](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge)]()

> **Unlocking $81 Billion in African Trade Finance Through Blockchain Innovation**

EarnX is a revolutionary DeFi protocol that transforms African trade finance by tokenizing verified export invoices on Hedera Hashgraph. We bridge the massive financing gap that prevents African SMEs from accessing affordable working capital, while offering global investors transparent, real-world yield opportunities backed by tangible trade assets.

## 🌍 The Problem We're Solving

### Africa's Trade Finance Crisis

African small and medium enterprises (SMEs) face critical challenges that prevent economic growth:

- **$81B Financing Gap**: African exporters are rejected for 45-55% of trade finance requests, compared to 5-10% globally
- **High Capital Costs**: Traditional banks charge 15-30% interest rates for trade credit, making exports unprofitable
- **60-90 Day Payment Terms**: Exporters must wait months for payment, creating severe cash flow constraints
- **Opaque Processes**: Manual document verification, slow settlements, and lack of transparency increase costs
- **Limited Investor Access**: Global investors have no transparent way to access African trade opportunities

### Real-World Impact

A Nigerian coffee exporter shipping $50,000 worth of beans to Kenya faces:
- ❌ 90-day payment wait from the buyer
- ❌ 25% annual interest from local banks (if approved)
- ❌ $2,000+ in verification and banking fees
- ❌ No working capital for the next harvest

**With EarnX:**
- ✅ Instant liquidity within 24 hours
- ✅ 8-12% APR from global DeFi investors
- ✅ $0.0001 transaction fees on Hedera
- ✅ Automated verification via Hedera Consensus Service
- ✅ Full transparency and compliance

## 🎯 How EarnX Works: End-to-End Flow

### 1. **Invoice Submission & Document Verification**

**Exporter Actions:**
- Uploads trade documents through React web portal:
  - Commercial invoice
  - Export license
  - Quality certificate
  - Insurance certificate
- Submits invoice details (commodity, amount, buyer country, due date)
- Pays minimal 0.1 HBAR submission fee (~$0.006)

**Hedera Integration:**
- Documents are hashed using `keccak256` and stored as `bytes[]` on-chain
- Invoice data is submitted to `EarnXNativeSimple.sol` contract on Hedera
- Transaction settled in 3-5 seconds with finality
- All proofs written to **Hedera Consensus Service (HCS)** for immutable audit trail

**Backend Verification (NestJS API):**
- Validates document authenticity and format
- Checks exporter credentials against compliance database
- Calculates risk scores based on:
  - Country trade volume and political risk
  - Commodity price volatility (via Pyth feeds)
  - Historical payment performance
- Stores verification results in MongoDB Atlas

### 2. **Invoice Tokenization via Hedera Token Service**

Once verified, the protocol automatically:

**NFT Minting:**
- Calls `EarnXNativeSimple.sol` contract's `submitInvoice` function
- Mints unique Invoice NFT on **Hedera Token Service (HTS)** - Token ID: `0.0.6903867`
- NFT metadata includes:
  - Invoice amount (USDC with 6 decimals)
  - Commodity type (Coffee, Cocoa, Gold, etc.)
  - Supplier/buyer countries
  - Due date timestamp
  - Document hashes array
  - Risk score and APR basis points
  - Verification status

**Smart Contract Storage:**
```solidity
struct Invoice {
    uint256 id;
    uint256 tokenId;
    address supplier;
    address buyer;
    uint256 amount;
    string commodity;
    string supplierCountry;
    string buyerCountry;
    uint256 dueDate;
    uint8 status;
    uint16 aprBasisPoints;
    bool verified;
    uint256 createdAt;
    bytes[] documents;
}
```

### 3. **Real-Time Pricing via Pyth Network**

**Live Oracle Integration:**
- Frontend hooks (`useEarnX.ts`) fetch live prices from **Pyth Hermes API v2**:
  - ETH/USD: `0xff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace`
  - BTC/USD: `0xe62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43`
  - USDC/USD: `0xeaa020c61cc479712813461ce153894a96a6c00b21ed0cfc2798d1f9a9e9c94a`

**Price Update Flow:**
```typescript
// Fetch from Pyth Hermes v2 API
GET https://hermes.pyth.network/v2/updates/price/latest?ids[]=0xff61...

// Parse response and update UI
interface FormattedPrice {
  symbol: string;      // "ETH/USD"
  price: number;       // 3245.67
  confidence: number;  // ±10.5
  publishTime: number; // Unix timestamp
  isStale: boolean;    // Age check
}
```

**On-Chain Fallback:**
- `EarnXPythPriceManager.sol` caches price updates on Hedera
- Guarantees deterministic pricing when APIs are throttled
- Enables offline invoice valuation for risk modeling

**Risk Calculation:**
- Commodity price volatility impacts APR
- FX exposure between supplier/buyer currencies
- Country risk premiums
- Time-to-maturity discounting

### 4. **Investment & Settlement**

**Investor Flow:**
- Browse verified invoices on Investment Opportunities page
- See transparent metrics:
  - Expected APR (8-15% typical)
  - Invoice amount and commodity
  - Days until maturity
  - Risk score (0-100)
  - Verification timestamp
- Approve USDC spending via MetaMask/HashPack
- Invest with one-click transaction

**Smart Contract Execution:**
```solidity
function investInInvoice(uint256 invoiceId, uint256 amount) external {
    // Transfer USDC from investor
    usdc.transferFrom(msg.sender, address(this), amount);

    // Update invoice funding
    invoices[invoiceId].funders.push(msg.sender);
    investments[msg.sender][invoiceId] += amount;

    // Emit event to HCS
    emit InvestmentMade(invoiceId, msg.sender, amount);

    // If fully funded, transfer to exporter
    if (getTotalInvested(invoiceId) >= invoices[invoiceId].amount) {
        usdc.transfer(invoices[invoiceId].supplier, invoices[invoiceId].amount);
        invoices[invoiceId].status = Status.Funded;
    }
}
```

**Settlement Benefits:**
- **3-5 Second Finality**: Hedera's hashgraph consensus
- **$0.0001 Transaction Fees**: Fixed USD-denominated costs
- **Instant Liquidity**: Exporters receive funds immediately upon full funding
- **Automated Repayment**: Smart contract enforces due date settlements
- **HCS Audit Trail**: Every transaction logged to consensus service

## 🏗️ Hedera Protocol Integration Deep Dive

### Why Hedera for Trade Finance?

| Feature | Traditional Banks | Ethereum L2 | Hedera | EarnX Benefit |
|---------|------------------|-------------|--------|---------------|
| **Transaction Speed** | 3-5 days | 2-10 minutes | 3-5 seconds | Real-time liquidity |
| **Cost per Tx** | $25-50 | $0.50-5.00 | $0.0001 | Affordable for SMEs |
| **Finality** | Days (reconciliation) | Minutes (reorganization risk) | Instant (aBFT) | Settlement guarantee |
| **Throughput** | Manual processing | 50-100 TPS | 10,000+ TPS | Scalable across Africa |
| **Energy Efficiency** | N/A | High | Carbon-negative | ESG-compliant |
| **Compliance** | Opaque | Pseudonymous | Audit-ready (HCS) | Regulatory-friendly |

### Hedera Native Services Used

#### 1. **Hedera Token Service (HTS)**
- **Invoice NFTs**: Each verified trade invoice becomes a unique, tradable NFT
- **Investment Tokens**: Fractionalized ownership of invoice portfolios
- **Zero Custody Risk**: Tokens managed by smart contracts, not intermediaries
- **Instant Transfers**: Sub-second settlement between global investors

**Contract Integration:**
```solidity
// Mint Invoice NFT via HTS
IHederaTokenService.mintToken(
    invoiceTokenId,
    0,
    new bytes[](0)
) returns (int64 responseCode, uint64 newTotalSupply, int64[] memory serialNumbers);
```

#### 2. **Hedera Consensus Service (HCS)**
- **Immutable Audit Trail**: Every invoice submission, verification, and investment logged
- **Compliance Reporting**: Regulators can replay message history for audits
- **Decentralized Verification**: Validator nodes confirm document proofs
- **Timestamping**: Cryptographic proof of document submission time

**Backend Integration (NestJS):**
```typescript
// Submit verification proof to HCS
const topicMessage = {
  invoiceId: invoice.id,
  documentHashes: documentHashes,
  verificationStatus: 'APPROVED',
  timestamp: Date.now(),
  verifier: validatorAddress
};

await hcsService.submitMessage(HCS_TOPIC_ID, JSON.stringify(topicMessage));
```

#### 3. **Hedera File Service (HFS)**
- **Document Storage**: Encrypted trade documents stored on Hedera's distributed network
- **Permanent Retention**: Files persist for regulatory compliance (7+ years)
- **Access Control**: Only authorized parties can decrypt and view documents
- **Cost-Effective**: $0.00001 per KB storage

**Document Upload Flow:**
```typescript
const fileId = await hfsService.createFile(
  encryptedDocument,
  invoice.supplier,
  [invoice.buyer, adminAddress] // access list
);
```

#### 4. **Hedera Smart Contract Service (HSCS)**
- Solidity contracts compiled and deployed on Hedera EVM
- Gas fees paid in HBAR with predictable costs
- Deterministic execution with instant finality
- Interoperable with Ethereum tooling (Hardhat, Wagmi, Viem)

## 📊 Pyth Network Price Feed Integration

### Why Pyth for African Trade?

Traditional price oracles fail for African commodities:
- ❌ No real-time data for African agricultural exports
- ❌ High latency (5-15 minutes) causes arbitrage losses
- ❌ Expensive oracle fees ($0.10-1.00 per update)

**Pyth Network solves this:**
- ✅ Sub-second price updates from institutional sources
- ✅ 450+ price feeds including commodities, FX, crypto
- ✅ Free pull-based model (pay only on-chain storage)
- ✅ Confidence intervals for risk management

### Price Feeds Used

```typescript
export const PYTH_CONFIG = {
  PRICE_IDS: {
    ETH_USD: '0xff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace',
    BTC_USD: '0xe62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43',
    USDC_USD: '0xeaa020c61cc479712813461ce153894a96a6c00b21ed0cfc2798d1f9a9e9c94a',
    // Future: Coffee, Cocoa, Gold, etc.
  },
  HERMES_API_URL: 'https://hermes.pyth.network',
  UPDATE_INTERVAL: 30000, // 30 seconds
};
```

### Frontend Integration

**Live Price Fetching (`pythService.ts`):**
```typescript
class PythService {
  async getPriceUpdateData(priceIds: string[]): Promise<string[]> {
    const idsParam = priceIds.map(id => `ids[]=${id}`).join('&');
    const response = await fetch(
      `${PYTH_CONFIG.HERMES_API_URL}/v2/updates/price/latest?${idsParam}`
    );

    const data = await response.json();
    return data.binary.data; // VAA updates for on-chain verification
  }

  async getFormattedPrices(priceIds: string[]): Promise<FormattedPrice[]> {
    // Returns human-readable prices for UI display
    // Includes confidence intervals for risk assessment
  }
}
```

**React Hook (`useEarnX.ts`):**
```typescript
useEffect(() => {
  const fetchPythPrices = async () => {
    const prices = await pythService.getAllPrices();
    setPythPrices(prices);

    const updateData = await pythService.getAllPriceUpdateData();
    setPriceUpdateData(updateData);
  };

  fetchPythPrices();
  const interval = setInterval(fetchPythPrices, 30000);
  return () => clearInterval(interval);
}, []);
```

### Smart Contract Integration

**Price Manager Contract:**
```solidity
contract EarnXPythPriceManager {
    // Cache latest prices on-chain
    function getLatestPrices(bytes[] calldata priceUpdateData)
        external
        returns (
            uint256 ethPrice,
            uint256 btcPrice,
            uint256 usdcPrice,
            uint256 timestamp
        )
    {
        // Update prices from Pyth VAA if provided
        if (priceUpdateData.length > 0) {
            pyth.updatePriceFeeds(priceUpdateData);
        }

        // Fetch and return cached prices
        PythStructs.Price memory ethPriceData = pyth.getPrice(ETH_PRICE_ID);
        return (ethPriceData.price, ...);
    }
}
```

**Invoice Risk Pricing:**
- Commodity volatility increases APR (e.g., coffee price swings)
- FX exposure between supplier/buyer currencies
- Confidence intervals used for conservative valuations
- Stale price detection triggers on-chain fallbacks

## 🏛️ Architecture Overview

### System Components

```
┌─────────────────────────────────────────────────────────────────┐
│                        Frontend (React 19 + TypeScript)          │
│  ┌──────────────┬──────────────┬──────────────┬──────────────┐  │
│  │  Dashboard   │ Submit       │ Investment   │  NFT Gallery │  │
│  │              │ Invoice      │ Opportunities│              │  │
│  └──────────────┴──────────────┴──────────────┴──────────────┘  │
│         │                │               │               │       │
│         ├────────────────┴───────────────┴───────────────┤       │
│         │         Custom Hooks (useEarnX, useWagmi)      │       │
│         └────────────────┬───────────────┬───────────────┘       │
└──────────────────────────┼───────────────┼─────────────────────┘
                           │               │
              ┌────────────┘               └────────────┐
              │                                         │
┌─────────────▼────────────────┐         ┌─────────────▼──────────┐
│  Hedera Network (Testnet)    │         │  Pyth Network          │
│  ┌──────────────────────┐    │         │  ┌──────────────────┐  │
│  │ Smart Contracts      │    │         │  │ Hermes API       │  │
│  │ - EarnXNativeSimple  │    │         │  │ - Price Feeds    │  │
│  │ - PythPriceManager   │    │         │  │ - VAA Updates    │  │
│  └──────────────────────┘    │         │  └──────────────────┘  │
│  ┌──────────────────────┐    │         └─────────────────────────┘
│  │ Native Services      │    │
│  │ - HTS (Tokens)       │    │         ┌──────────────────────────┐
│  │ - HCS (Consensus)    │    │         │  Backend API (NestJS)    │
│  │ - HFS (Files)        │    │         │  ┌────────────────────┐  │
│  │ - HSCS (Contracts)   │    │         │  │ Verification       │  │
│  └──────────────────────┘    │         │  │ Service            │  │
└───────────────────────────────┘         │  └────────────────────┘  │
                                          │  ┌────────────────────┐  │
                                          │  │ Hedera Integration │  │
                                          │  │ - HCS Messages     │  │
                                          │  │ - Document Proofs  │  │
                                          │  └────────────────────┘  │
                                          │  ┌────────────────────┐  │
                                          │  │ MongoDB Atlas      │  │
                                          │  │ - Invoices         │  │
                                          │  │ - Verifications    │  │
                                          │  └────────────────────┘  │
                                          └──────────────────────────┘
```

### Technology Stack

| Layer | Technologies |
|-------|-------------|
| **Blockchain** | Hedera Hashgraph (HTS, HCS, HFS, HSCS) |
| **Smart Contracts** | Solidity 0.8.20, Hardhat, OpenZeppelin |
| **Oracle** | Pyth Network Hermes API v2 |
| **Frontend** | React 19, TypeScript, Tailwind CSS, Viem, Wagmi |
| **Wallet Integration** | RainbowKit, MetaMask, HashPack |
| **Backend** | NestJS, MongoDB Atlas, Hedera SDK |
| **Deployment** | Vercel (Frontend), Railway (Backend) |
| **Testing** | Jest, Hardhat Tests, React Testing Library |

### Smart Contract Deployments (Hedera Testnet)

```javascript
const CONTRACT_ADDRESSES = {
  EARNX_PROTOCOL: '0x8383ECdE0b48F0b6bbF01e5a18B60965daA4FE9f',  // Main contract
  INVOICE_NFT_TOKEN: '0.0.6903867',                              // HTS Token ID
  INVESTMENT_TOKEN: '0.0.6903868',                               // HTS Token ID
  PYTH_PRICE_MANAGER: '0x058aF11c3593ee587DB6a95b50424811d257ef30',
  MOCK_USDC: '0x9f5ED4B5E8d12d1f7E390b7dF3E8D5e8C3e7c0F9'        // Testnet USDC
};
```

View on HashScan:
- [Main Protocol Contract](https://hashscan.io/testnet/contract/0.0.6910489)
- [Invoice NFT Token](https://hashscan.io/testnet/token/0.0.6903867)

## 🚀 Getting Started

### Prerequisites

- Node.js 18+ and npm
- MetaMask or HashPack wallet
- Hedera testnet account ([Create one free](https://portal.hedera.com))
- Git

### Installation

```bash
# Clone the repository
git clone https://github.com/big14way/Earnxhedera.git
cd Earnxhedera

# Install root dependencies
npm install

# Install frontend dependencies
cd frontend1 && npm install

# Install backend dependencies
cd ../earnx-verification-api && npm install
```

### Environment Configuration

Create `.env` files in the appropriate directories:

**Root `.env` (for contract deployment):**
```env
HEDERA_ACCOUNT_ID=0.0.xxxxx
HEDERA_PRIVATE_KEY=302e020100...
HEDERA_NETWORK=testnet
```

**Backend `.env` (`earnx-verification-api/.env`):**
```env
# Hedera
HEDERA_ACCOUNT_ID=0.0.xxxxx
HEDERA_PRIVATE_KEY=302e020100...
HEDERA_NETWORK=testnet

# MongoDB
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/earnx

# API
PORT=3002
API_VERSION=v1

# Pyth
PYTH_HERMES_URL=https://hermes.pyth.network

# HCS Topics
HCS_VERIFICATION_TOPIC_ID=0.0.xxxxx
```

**Frontend `.env` (`frontend1/.env`):**
```env
REACT_APP_HEDERA_NETWORK=testnet
REACT_APP_API_BASE_URL=http://localhost:3002/api/v1
REACT_APP_HEDERA_RPC_URL=https://testnet.hashio.io/api
REACT_APP_DEBUG=false
```

### Running Locally

**1. Deploy Smart Contracts (First Time Only):**
```bash
npm run deploy:hedera
```

**2. Start Backend API:**
```bash
cd earnx-verification-api
npm run start:dev
```

**3. Start Frontend:**
```bash
cd frontend1
npm start
```

Visit `http://localhost:3000` to see the application.

### Testing with Testnet

1. **Get Test HBAR**: Visit [Hedera Faucet](https://portal.hedera.com)
2. **Connect Wallet**: Use MetaMask with Hedera Testnet (Chain ID: 296)
3. **Submit Test Invoice**:
   - Click "Fill Test Data" button
   - Upload 4 sample documents (or use auto-generated dummy docs)
   - Submit and confirm transaction
4. **View on HashScan**: Transaction link will appear after confirmation
5. **Invest in Invoices**: Browse verified opportunities and invest USDC

## 📦 Building for Production

### Frontend Build

```bash
cd frontend1

# Install dependencies
npm install

# Create optimized production build
npm run build

# Output will be in frontend1/build/
```

**Build optimizations:**
- Code splitting and lazy loading
- Tree shaking to remove unused code
- Minification and compression
- Source maps for debugging
- Environment-specific configurations

### Backend Build

```bash
cd earnx-verification-api

# Build NestJS application
npm run build

# Output will be in dist/
```

## 🌐 Deploying to Vercel

### Prerequisites

```bash
# Install Vercel CLI globally
npm install -g vercel

# Login to Vercel
vercel login
```

### Initial Setup

```bash
cd frontend1

# Link to Vercel project
vercel link

# Configure environment variables
vercel env add REACT_APP_HEDERA_NETWORK
vercel env add REACT_APP_API_BASE_URL
vercel env add REACT_APP_HEDERA_RPC_URL
```

### Deploy Preview (Staging)

```bash
# Build production bundle
npm run build

# Deploy preview from build directory
vercel deploy --prebuilt
```

### Deploy Production

```bash
# Deploy to production domain
vercel deploy --prod

# Or use alias
vercel alias <deployment-url> earnx-protocol.vercel.app
```

### Post-Deployment Checklist

- ✅ Verify environment variables are set
- ✅ Test wallet connection on production
- ✅ Submit test invoice end-to-end
- ✅ Check Pyth price feeds loading
- ✅ Validate HashScan links work
- ✅ Monitor error logs in Vercel dashboard

**Live Demo:** [https://earnx-protocol.vercel.app](https://earnx-protocol.vercel.app)

## 🔐 Security Best Practices

### Smart Contract Security

- ✅ All contracts use OpenZeppelin libraries (audited)
- ✅ ReentrancyGuard on all financial functions
- ✅ Access control with role-based permissions
- ✅ SafeMath operations for overflow protection
- ✅ Input validation and sanitization
- ✅ Emergency pause functionality for admin

### Frontend Security

- ✅ HTTPS enforced on all deployments
- ✅ CSP headers configured
- ✅ XSS protection via React's JSX escaping
- ✅ Document upload validation (type, size, count)
- ✅ Private keys never stored in browser
- ✅ API calls authenticated with signed messages

### Backend Security

- ✅ Rate limiting on all endpoints
- ✅ CORS configured for specific origins
- ✅ MongoDB injection prevention
- ✅ Hedera keys stored in environment variables
- ✅ Document encryption before HFS upload
- ✅ Helmet.js security headers

### Operational Security

- ✅ Rotate API keys quarterly
- ✅ Monitor Hedera account balance
- ✅ Set up alerts for unusual transactions
- ✅ Regular dependency updates (Dependabot)
- ✅ Audit logs via HCS for compliance
- ✅ Backup MongoDB database daily

**Critical:** Never commit private keys or API secrets to the repository!

## 🧪 Testing

### Run All Tests

```bash
# Smart contract tests
npm test

# Frontend tests
cd frontend1 && npm test

# Backend tests
cd earnx-verification-api && npm run test

# E2E tests
npm run test:e2e
```

### Contract Test Coverage

```bash
npm run coverage
```

Target: >90% coverage on all financial functions

### Manual Testing Checklist

- [ ] Submit invoice with valid documents
- [ ] Submit invoice with invalid document types (should fail)
- [ ] Submit invoice without wallet connected (should prompt)
- [ ] Verify Pyth prices update every 30 seconds
- [ ] Invest in verified invoice with USDC
- [ ] Check NFT appears in gallery
- [ ] Validate HashScan transaction links
- [ ] Test MetaMask and HashPack wallets
- [ ] Verify HCS messages on HashScan

## 📊 Project Metrics

### Impact Goals (2024-2025)

- 🎯 **1,000+** African exporters onboarded
- 🎯 **$50M+** in trade invoices tokenized
- 🎯 **500+** global investors participating
- 🎯 **15%** average APR reduction for SMEs
- 🎯 **72 hours** average time-to-liquidity

### Current Status (Testnet)

- ✅ Smart contracts deployed and verified
- ✅ Frontend live on Vercel
- ✅ Backend API operational
- ✅ Pyth price feeds integrated
- ✅ HCS audit trail functional
- 🚧 Mainnet deployment pending regulatory approval

## 🗂️ Repository Structure

```
EarnXProtocol/
├── contracts/                    # Solidity smart contracts
│   ├── EarnXNativeSimple.sol    # Main protocol logic
│   ├── EarnXPythPriceManager.sol # Oracle integration
│   ├── interfaces/               # Contract interfaces
│   └── mocks/                    # Testing mocks
│
├── frontend1/                    # React frontend application
│   ├── public/                   # Static assets
│   ├── src/
│   │   ├── components/           # React components
│   │   │   ├── pages/            # Page components
│   │   │   └── shared/           # Reusable UI components
│   │   ├── hooks/                # Custom React hooks
│   │   │   ├── useEarnX.ts       # Main protocol hook
│   │   │   └── useWagmi.ts       # Wallet connection
│   │   ├── services/             # External services
│   │   │   └── pythService.ts    # Pyth integration
│   │   ├── utils/                # Utility functions
│   │   │   ├── hederaTransaction.ts
│   │   │   └── debugContract.ts
│   │   ├── abis/                 # Contract ABIs
│   │   └── config/               # Configuration files
│   └── package.json
│
├── earnx-verification-api/       # NestJS backend API
│   ├── src/
│   │   ├── hedera/               # Hedera SDK integration
│   │   │   ├── hedera.service.ts
│   │   │   ├── hcs.service.ts    # Consensus Service
│   │   │   └── hfs.service.ts    # File Service
│   │   ├── verification/         # Document verification
│   │   ├── analytics/            # Protocol analytics
│   │   └── main.ts
│   └── package.json
│
├── scripts/                      # Deployment scripts
│   ├── deploy.js                 # Contract deployment
│   └── initialize-tokens.js      # HTS token setup
│
├── test/                         # Contract tests
│   └── EarnXNativeSimple.test.js
│
├── hardhat.config.js             # Hardhat configuration
├── package.json                  # Root dependencies
└── README.md                     # This file
```

## 🤝 Contributing

We welcome contributions from developers passionate about DeFi and financial inclusion!

### How to Contribute

1. **Fork the repository**
   ```bash
   git fork https://github.com/big14way/Earnxhedera.git
   ```

2. **Create a feature branch**
   ```bash
   git checkout -b feature/amazing-feature
   ```

3. **Make your changes**
   - Follow existing code style
   - Add tests for new features
   - Update documentation as needed

4. **Commit with descriptive messages**
   ```bash
   git commit -m "feat: add commodity price volatility calculation"
   ```

5. **Push to your fork**
   ```bash
   git push origin feature/amazing-feature
   ```

6. **Open a Pull Request**
   - Describe what your PR does
   - Reference any related issues
   - Include screenshots for UI changes

### Development Guidelines

- **Code Style**: Use Prettier and ESLint configurations
- **Commits**: Follow [Conventional Commits](https://www.conventionalcommits.org/)
- **Testing**: Maintain >80% test coverage
- **Documentation**: Update README for significant changes
- **Security**: Never commit private keys or secrets

### Areas We Need Help

- 🔧 Smart contract gas optimizations
- 🎨 UI/UX improvements for African markets
- 🌍 Localization (French, Swahili, Arabic)
- 📊 Advanced analytics dashboards
- 🔐 Security audits and penetration testing
- 📱 Mobile app development (React Native)

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- **Hedera Hashgraph**: For providing enterprise-grade DLT infrastructure
- **Pyth Network**: For institutional-quality price feeds
- **OpenZeppelin**: For battle-tested smart contract libraries
- **African Trade Community**: For invaluable feedback and testing

## 📞 Contact & Support

- **Website**: [earnx-protocol.vercel.app](https://earnx-protocol.vercel.app)
- **Email**: support@earnxprotocol.com
- **Twitter**: [@EarnXProtocol](https://twitter.com/EarnXProtocol)
- **Discord**: [Join our community](https://discord.gg/earnx)
- **GitHub Issues**: [Report bugs or request features](https://github.com/big14way/Earnxhedera/issues)

## 🌟 Star the Repo

If EarnX is helping solve real problems or you find the architecture interesting, please ⭐ star the repository to show your support!

---

**Built with purpose for the founders, farmers, and financiers closing Africa's $81B trade finance gap.**

*Powered by Hedera Hashgraph • Secured by Pyth Network • Built for Africa*
