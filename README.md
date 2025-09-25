# EarnX Protocol - African Trade Finance on Hedera

[![Built on Hedera](https://img.shields.io/badge/Built%20on-Hedera-7E3799?style=for-the-badge)](https://hedera.com)
[![Chainlink Oracle](https://img.shields.io/badge/Oracle-Chainlink-375BD2?style=for-the-badge)](https://chain.link)
[![Status](https://img.shields.io/badge/Status-Live%20on%20Testnet-success?style=for-the-badge)]()

## Overview

EarnX Protocol is a decentralized finance platform that tokenizes African trade receivables on Hedera Hashgraph, enabling instant liquidity for SMEs and attractive yields (8-15% APR) for DeFi investors.

### Key Features
- 🌍 **African Trade Focus**: Tailored for African SME export financing
- ⚡ **Native Hedera Integration**: Leverages HTS, HCS, and HFS for optimal performance
- 💰 **Real Asset Backing**: All investments backed by verified trade invoices
- 🔐 **Chainlink Oracles**: Real-time verification and price feeds
- 📊 **Instant Settlement**: 3-5 second finality with $0.0001 transaction costs

## Architecture

### Smart Contracts
- **EarnXNativeSimple.sol** - Main protocol with native Hedera services integration
- **Hedera Token Service (HTS)** - Native tokenization of invoices into NFTs
- **Hedera Consensus Service (HCS)** - Immutable audit trails for compliance
- **Hedera File Service (HFS)** - Secure document storage

### Tech Stack
- **Blockchain**: Hedera Testnet (primary), Ethereum Sepolia, Polygon Mumbai
- **Smart Contracts**: Solidity 0.8.20, Hardhat
- **Backend**: NestJS, MongoDB Atlas, Hedera SDK
- **Frontend**: React 18, TypeScript, Tailwind CSS, HashConnect
- **Oracles**: Chainlink Functions, Price Feeds, VRF, Automation

## Why Hedera?

### Performance & Cost
- **Speed**: 10,000+ TPS with instant finality (3-5 seconds)
- **Cost**: ~$0.0001 per transaction (vs $50+ on Ethereum)
- **Scalability**: Enterprise-grade performance for African markets

### Native Services Integration

#### Hedera Token Service (HTS)
```solidity
// Native token creation without smart contracts
function createInvoiceNFT(bytes memory metadata) external {
    (int response, address tokenAddress) = HederaTokenService.createNonFungibleToken(
        IHederaTokenService.HederaToken(
            name: "Invoice NFT",
            symbol: "INV",
            treasury: address(this)
        )
    );
}
```

#### Hedera Consensus Service (HCS)
```solidity
// Immutable audit logging
function logVerification(string memory documentHash) external {
    HederaConsensusService.submitMessage(
        verificationTopicId,
        abi.encode(documentHash, block.timestamp, msg.sender)
    );
}
```

#### Hedera File Service (HFS)
```solidity
// Decentralized document storage
function storeDocument(bytes memory document) external returns (address) {
    return HederaFileService.createFile(document, msg.sender);
}
```

## Quick Start

### Prerequisites
- Node.js 18+
- Hedera Testnet Account
- MongoDB Atlas Account

### Installation

```bash
# Clone repository
git clone https://github.com/big14way/Earnxhedera.git
cd Earnxhedera

# Install dependencies
npm install
cd frontend1 && npm install
cd ../earnx-verification-api && npm install
```

### Environment Setup

Create `.env` file:
```env
# Hedera Configuration
HEDERA_ACCOUNT_ID=0.0.xxxxx
HEDERA_PRIVATE_KEY=302e020100...
HEDERA_NETWORK=testnet

# MongoDB
MONGODB_URI=mongodb+srv://...
```

### Deploy & Run

```bash
# Deploy contracts
npm run deploy:hedera

# Start backend (Terminal 1)
cd earnx-verification-api
npm run start:dev

# Start frontend (Terminal 2)  
cd frontend1
npm start
```

## Live Deployment

### Smart Contracts (Hedera Testnet)
- **Main Contract**: `0.0.6910489` [View on HashScan](https://hashscan.io/testnet/contract/0.0.6910489)
- **Invoice NFT Token**: `0.0.6903867`
- **Investment Token**: `0.0.6903868`

### HCS Topics
- **Verification Topic**: `0.0.6841731`
- **Audit Trail Topic**: `0.0.6841730`
- **Investment Topic**: `0.0.6841732`

### API Endpoints
- Production: `https://earnx-verification-api.onrender.com`
- Health Check: `/api/v1/hedera/health`

## API Documentation

### Hedera Integration
```typescript
// Create invoice NFT
POST /api/v1/hedera/create-nft
{
  "invoiceId": "INV-2024-001",
  "amount": "50000",
  "exporter": "Kenya Coffee Co",
  "maturityDate": "2024-12-31"
}

// Submit to HCS for verification
POST /api/v1/hedera/submit-message
{
  "topicId": "0.0.6841731",
  "message": "Document verification data"
}
```

### Investment Flow
```typescript
// Get investment opportunities
GET /api/v1/investments/opportunities

// Make investment
POST /api/v1/investments/invest
{
  "invoiceId": "INV-2024-001",
  "amount": "1000",
  "accountId": "0.0.xxxxx"
}
```

## Testing

All tests passing (14/14) ✅

```bash
# Run contract tests
npm test

# Run specific test
npx hardhat test test/EarnXNativeSimple.HCS.test.js
```

## Project Structure

```
.
├── contracts/              # Smart contracts
│   ├── EarnXNativeSimple.sol
│   └── interfaces/
├── frontend1/              # React frontend
│   ├── src/
│   │   ├── components/
│   │   ├── services/
│   │   └── hooks/
├── earnx-verification-api/ # NestJS backend
│   ├── src/
│   │   ├── hedera/
│   │   ├── verification/
│   │   └── analytics/
└── test/                   # Contract tests
```

## Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing`)
5. Open Pull Request

## License

MIT License - see [LICENSE](LICENSE) file

## Contact

- GitHub: [@big14way](https://github.com/big14way)
- Repository: [Earnxhedera](https://github.com/big14way/Earnxhedera)

---

**Built with ❤️ for African Trade Finance on Hedera Hashgraph**