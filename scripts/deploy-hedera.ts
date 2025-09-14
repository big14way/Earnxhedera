import { ethers } from "hardhat";
import { Client, AccountId, PrivateKey, ContractCreateFlow } from "@hashgraph/sdk";
import * as dotenv from "dotenv";

dotenv.config();

// Hedera Configuration
const HEDERA_ACCOUNT_ID = process.env.HEDERA_ACCOUNT_ID || "";
const HEDERA_PRIVATE_KEY = process.env.HEDERA_PRIVATE_KEY || "";
const HEDERA_NETWORK = process.env.HEDERA_NETWORK || "testnet";

// Chainlink Configuration for Hedera
const HEDERA_CHAINLINK_ROUTER = "0xb83E47C2bC239B3bf370bc41e1459A34b41238D0"; // Hedera testnet
const CHAINLINK_SUBSCRIPTION_ID = process.env.HEDERA_CHAINLINK_SUBSCRIPTION_ID || "1";

async function main() {
  console.log("🚀 Deploying EarnX Protocol to Hedera DLT...");
  
  // Initialize Hedera client
  const client = Client.forTestnet();
  client.setOperator(
    AccountId.fromString(HEDERA_ACCOUNT_ID),
    PrivateKey.fromString(HEDERA_PRIVATE_KEY)
  );

  console.log(`📡 Connected to Hedera ${HEDERA_NETWORK}`);
  console.log(`👤 Operator Account: ${HEDERA_ACCOUNT_ID}`);

  // Get contract factories
  const MockUSDC = await ethers.getContractFactory("MockUSDC");
  const EarnXInvoiceNFT = await ethers.getContractFactory("EarnXInvoiceNFT");
  const EarnXPriceManager = await ethers.getContractFactory("EarnXPriceManager");
  const EarnXVerificationModule = await ethers.getContractFactory("EarnXVerificationModule");
  const EarnXInvestmentModule = await ethers.getContractFactory("EarnXInvestmentModule");
  const EarnXVRFModule = await ethers.getContractFactory("EarnXVRFModule");
  const EarnXRiskCalculator = await ethers.getContractFactory("EarnXRiskCalculator");
  const EarnXCore = await ethers.getContractFactory("EarnXCore");

  console.log("\n📋 Deployment Plan:");
  console.log("1. MockUSDC (Test Token)");
  console.log("2. EarnXInvoiceNFT (Invoice Tokenization)");
  console.log("3. EarnXPriceManager (Chainlink Price Feeds)");
  console.log("4. EarnXVerificationModule (Chainlink Functions)");
  console.log("5. EarnXInvestmentModule (Investment Logic)");
  console.log("6. EarnXVRFModule (Chainlink VRF)");
  console.log("7. EarnXRiskCalculator (Risk Assessment)");
  console.log("8. EarnXCore (Main Protocol)");

  // Deploy contracts
  console.log("\n🔨 Starting deployment...");

  // 1. Deploy MockUSDC
  console.log("1️⃣ Deploying MockUSDC...");
  const mockUSDC = await MockUSDC.deploy();
  await mockUSDC.waitForDeployment();
  const mockUSDCAddress = await mockUSDC.getAddress();
  console.log(`✅ MockUSDC deployed: ${mockUSDCAddress}`);

  // 2. Deploy EarnXInvoiceNFT
  console.log("2️⃣ Deploying EarnXInvoiceNFT...");
  const invoiceNFT = await EarnXInvoiceNFT.deploy();
  await invoiceNFT.waitForDeployment();
  const invoiceNFTAddress = await invoiceNFT.getAddress();
  console.log(`✅ EarnXInvoiceNFT deployed: ${invoiceNFTAddress}`);

  // 3. Deploy EarnXPriceManager
  console.log("3️⃣ Deploying EarnXPriceManager...");
  const priceManager = await EarnXPriceManager.deploy();
  await priceManager.waitForDeployment();
  const priceManagerAddress = await priceManager.getAddress();
  console.log(`✅ EarnXPriceManager deployed: ${priceManagerAddress}`);

  // 4. Deploy EarnXVerificationModule
  console.log("4️⃣ Deploying EarnXVerificationModule...");
  const verificationModule = await EarnXVerificationModule.deploy(CHAINLINK_SUBSCRIPTION_ID);
  await verificationModule.waitForDeployment();
  const verificationModuleAddress = await verificationModule.getAddress();
  console.log(`✅ EarnXVerificationModule deployed: ${verificationModuleAddress}`);

  // 5. Deploy EarnXInvestmentModule
  console.log("5️⃣ Deploying EarnXInvestmentModule...");
  const investmentModule = await EarnXInvestmentModule.deploy(mockUSDCAddress);
  await investmentModule.waitForDeployment();
  const investmentModuleAddress = await investmentModule.getAddress();
  console.log(`✅ EarnXInvestmentModule deployed: ${investmentModuleAddress}`);

  // 6. Deploy EarnXVRFModule
  console.log("6️⃣ Deploying EarnXVRFModule...");
  const vrfModule = await EarnXVRFModule.deploy(CHAINLINK_SUBSCRIPTION_ID);
  await vrfModule.waitForDeployment();
  const vrfModuleAddress = await vrfModule.getAddress();
  console.log(`✅ EarnXVRFModule deployed: ${vrfModuleAddress}`);

  // 7. Deploy EarnXRiskCalculator
  console.log("7️⃣ Deploying EarnXRiskCalculator...");
  const riskCalculator = await EarnXRiskCalculator.deploy();
  await riskCalculator.waitForDeployment();
  const riskCalculatorAddress = await riskCalculator.getAddress();
  console.log(`✅ EarnXRiskCalculator deployed: ${riskCalculatorAddress}`);

  // 8. Deploy EarnXCore (Main Protocol)
  console.log("8️⃣ Deploying EarnXCore (Main Protocol)...");
  const earnXCore = await EarnXCore.deploy(
    invoiceNFTAddress,
    mockUSDCAddress,
    priceManagerAddress,
    verificationModuleAddress,
    investmentModuleAddress,
    vrfModuleAddress,
    riskCalculatorAddress
  );
  await earnXCore.waitForDeployment();
  const earnXCoreAddress = await earnXCore.getAddress();
  console.log(`✅ EarnXCore deployed: ${earnXCoreAddress}`);

  // Initialize protocol
  console.log("\n🔧 Initializing protocol...");
  await earnXCore.initializeProtocol();
  console.log("✅ Protocol initialized");

  // Save deployment addresses
  const deployment = {
    network: "hedera-testnet",
    chainId: 296,
    timestamp: new Date().toISOString(),
    contracts: {
      EarnXCore: earnXCoreAddress,
      EarnXInvoiceNFT: invoiceNFTAddress,
      EarnXPriceManager: priceManagerAddress,
      EarnXVerificationModule: verificationModuleAddress,
      EarnXInvestmentModule: investmentModuleAddress,
      EarnXVRFModule: vrfModuleAddress,
      EarnXRiskCalculator: riskCalculatorAddress,
      MockUSDC: mockUSDCAddress
    },
    chainlink: {
      router: HEDERA_CHAINLINK_ROUTER,
      subscriptionId: CHAINLINK_SUBSCRIPTION_ID
    }
  };

  // Write deployment file
  const fs = require('fs');
  const deploymentFile = `deployments/earnx-hedera-testnet-${Date.now()}.json`;
  fs.writeFileSync(deploymentFile, JSON.stringify(deployment, null, 2));

  console.log("\n🎉 EarnX Protocol Deployment Complete!");
  console.log("📄 Deployment saved to:", deploymentFile);
  console.log("\n📋 Contract Addresses:");
  console.log(`EarnXCore (Main):           ${earnXCoreAddress}`);
  console.log(`EarnXInvoiceNFT:           ${invoiceNFTAddress}`);
  console.log(`EarnXVerificationModule:   ${verificationModuleAddress}`);
  console.log(`EarnXInvestmentModule:     ${investmentModuleAddress}`);
  console.log(`MockUSDC:                  ${mockUSDCAddress}`);

  console.log("\n🔗 Next Steps:");
  console.log("1. Fund Chainlink subscription");
  console.log("2. Test invoice submission");
  console.log("3. Update frontend configuration");
  console.log("4. Deploy to Hedera mainnet when ready");

  // Close Hedera client
  client.close();
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("❌ Deployment failed:", error);
    process.exit(1);
  });
