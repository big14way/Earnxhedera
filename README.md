# EarnX Protocol – African Trade Finance on Hedera

[![Built on Hedera](https://img.shields.io/badge/Built%20on-Hedera-7E3799?style=for-the-badge)](https://hedera.com)
[![Powered by Pyth](https://img.shields.io/badge/Oracle-Pyth%20Network-4A3DF3?style=for-the-badge)](https://pyth.network)
[![Status](https://img.shields.io/badge/Status-Testnet%20Live-success?style=for-the-badge)]()

EarnX unlocks working-capital for African exporters by tokenizing verified invoices on Hedera Hashgraph and pricing risk with live Pyth Network data. SMEs get instant liquidity, global investors access real-world yields, and every transaction is auditable, low-cost, and final within seconds.

## End-to-End Flow

1. **Submit & Verify** – Exporters upload trade documents through the React portal. The NestJS verification API fingerprints each file, writes proofs to Hedera Consensus Service (HCS), and stores artifacts via Hedera File Service (HFS).
2. **Tokenize Collateral** – Once verified, `EarnXNativeSimple.sol` mints an invoice NFT on Hedera Token Service (HTS), encoding risk scores, terms, and due dates.
3. **Price the Opportunity** – The `EarnXPythPriceManager` contract and frontend hooks fetch live FX and commodity prices from Pyth Hermes API, with cached fallbacks on-chain for deterministic execution.
4. **Invest & Settle** – Liquidity providers approve USDC, invest through the contract, and receive instant settlement with $0.0001 fees and 3‑5 second finality. All events are logged to HCS for compliance.

## Why Hedera for African Trade

- **Predictable Fees & Speed** – Enterprise-grade throughput, sub-second consensus finality, and fixed-dollar micro-fees make hedging affordable for SMEs.
- **Native Services** – HTS for custodial-free tokenization, HCS for audit trails, and HFS for sovereign-grade document retention eliminate bespoke infra.
- **Regulatory-Ready** – Public, append-only messaging plus role-aware topics simplify cross-border compliance and reporting.

## Pyth Network Integration

- **Live Feeds** – ETH, BTC, USDC, and commodity prices are streamed from Hermes, normalized, and displayed on the dashboard (`useEarnX.ts`).
- **On-Chain Fallbacks** – `EarnXPythPriceManager.sol` stores cached price updates, guaranteeing deterministic pricing when APIs throttle or traders are offline.
- **Risk Modelling** – Investors see spreads backed by institutional-grade data, enabling transparent underwriting for invoices from Lagos to Nairobi.

## Architecture Snapshot

| Layer | Components |
|-------|------------|
| Smart Contracts | `EarnXNativeSimple.sol`, `EarnXPythPriceManager.sol`, HTS/HCS integrations |
| Backend | NestJS verification API, MongoDB Atlas, Hedera SDK |
| Frontend | React 19 + TypeScript, Tailwind, Wagmi/RainbowKit, custom hooks (`useEarnX`, `useEarnXFixed`) |
| Tooling | Hardhat, Craco, Vercel CLI, Pyth Hermes, HashConnect |

Key contracts on Hedera Testnet:

- Main Protocol: `0.0.6910489` ([HashScan](https://hashscan.io/testnet/contract/0.0.6910489))
- Invoice NFT Token: `0.0.6903867`
- Investment Token: `0.0.6903868`
- Pyth Price Manager: `0.0.058aF11c3593ee587DB6a95b50424811d257ef30`

## Local Development

```bash
git clone https://github.com/big14way/Earnxhedera.git
cd Earnxhedera

# Root dependencies
npm install

# Frontend
cd frontend1 && npm install

# Backend API
cd ../earnx-verification-api && npm install
```

Create the following environment variables before running services:

```env
# Hedera
HEDERA_ACCOUNT_ID=0.0.xxxxx
HEDERA_PRIVATE_KEY=302e020100...
HEDERA_NETWORK=testnet

# MongoDB
MONGODB_URI=mongodb+srv://...

# Verification API
PORT=3001
PYTH_HERMES_URL=https://hermes.pyth.network
```

Start the stack:

```bash
# Deploy contracts (requires configured keys)
npm run deploy:hedera

# Backend
cd earnx-verification-api
npm run start:dev

# Frontend
cd ../frontend1
npm start
```

## Deploying the Frontend with Vercel CLI

1. Install the CLI and authenticate:
   ```bash
   npm install -g vercel
   vercel login
   ```
2. Build the production bundle:
   ```bash
   npm run build --prefix frontend1
   ```
3. From the project root, link the frontend directory and deploy:
   ```bash
   cd frontend1
   vercel link --project earnx-frontend
   vercel env pull
   vercel deploy --prebuilt
   ```
4. Promote once validated:
   ```bash
   vercel deploy --prod
   ```

> Keep Hedera keys, MongoDB URIs, and API secrets in Vercel environment variables—never commit them to the repository.

## Security Checklist

- Remove debug logging before production releases (`useEarnX`, `SubmitInvoice`, contract scripts).
- Validate document MIME types and enforce 10 MB limits server-side and client-side.
- Require wallet signature for every investment; confirmations wait for finality in `useEarnXFixed`.
- Monitor Pyth Hermes rate limits and fall back to on-chain cache when unavailable.
- Rotate API and Hedera credentials via environment variables only.

## Testing

```bash
# Contract tests
npm test

# Frontend lint + build
npm run build --prefix frontend1

# API tests
cd earnx-verification-api
npm run test
```

## Repository Layout

```
.
├── contracts/
│   ├── EarnXNativeSimple.sol
│   ├── EarnXPythPriceManager.sol
│   └── interfaces/
├── frontend1/
│   └── src/
│       ├── components/
│       ├── hooks/
│       └── services/
├── earnx-verification-api/
│   └── src/
│       ├── hedera/
│       ├── verification/
│       └── analytics/
└── scripts/ & test/
```

## Contributing

1. Fork the repository
2. Create a feature branch `git checkout -b feature/my-update`
3. Commit with context
4. Push and open a PR against `main`

---

Built with purpose for the founders, farmers, and financiers closing Africa’s $81B trade finance gap.