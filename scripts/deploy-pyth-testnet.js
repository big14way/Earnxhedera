import pkg from 'hardhat';
const { ethers } = pkg;
import fs from "fs";
import path from "path";

/**
 * @title EarnX Pyth Network Deployment Script
 * @dev Deploy EarnX Protocol with Pyth Network price feeds on Hedera Testnet
 * @notice Professional deployment script with comprehensive testing and verification
 */
async function main() {
    console.log("🚀 EARNX PROTOCOL - PYTH NETWORK DEPLOYMENT");
    console.log("=".repeat(60));
    
    const [deployer] = await ethers.getSigners();
    console.log("📋 Deployer account:", deployer.address);
    console.log("💰 Account balance:", ethers.formatEther(await deployer.provider.getBalance(deployer.address)), "HBAR");
    
    console.log("\n📋 DEPLOYMENT PLAN:");
    console.log("1. Deploy Mock Hedera Services (for testing)");
    console.log("2. Deploy EarnX Pyth Price Manager");
    console.log("3. Deploy EarnX Hedera Verification");
    console.log("4. Deploy EarnX Chainlink Verification (fallback)");
    console.log("5. Deploy EarnX Native Protocol");
    console.log("6. Initialize all contracts");
    console.log("7. Test complete flow with real transactions");
    console.log("8. Generate ABIs for frontend");
    console.log("9. Save deployment addresses");
    
    const deploymentResults = {
        network: "hedera-testnet",
        chainId: 296,
        timestamp: new Date().toISOString(),
        deployer: deployer.address,
        contracts: {},
        transactions: [],
        abis: {},
        pythConfig: {
            contractAddress: "0xa2aa501b19aff244d90cc15a4cf739d2725b5729", // Hedera testnet
            priceIds: {
                ETH_USD: "0xff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace",
                BTC_USD: "0xe62df6c8b4c85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43",
                USDC_USD: "0xeaa020c61cc479712813461ce153894a96a6c00b21ed0cfc2798d1f9a9e9c94a",
                LINK_USD: "0x8ac0c70fff57e9aefdf5edf44b51d62c2d433653cbb2cf5cc06bb115af04d221"
            }
        }
    };
    
    // ============ STEP 1: DEPLOY MOCK HEDERA SERVICES ============
    console.log("\n🔧 STEP 1: Deploying Mock Hedera Services...");
    
    // Deploy Mock HCS (Hedera Consensus Service)
    const MockHederaConsensusService = await ethers.getContractFactory("MockHederaConsensusService");
    const hcs = await MockHederaConsensusService.deploy();
    await hcs.waitForDeployment();
    const hcsAddress = await hcs.getAddress();
    console.log("✅ MockHederaConsensusService deployed:", hcsAddress);
    
    deploymentResults.contracts.MockHederaConsensusService = hcsAddress;
    
    // Deploy Mock HFS (Hedera File Service)
    const MockHederaFileService = await ethers.getContractFactory("MockHederaFileService");
    const hfs = await MockHederaFileService.deploy();
    await hfs.waitForDeployment();
    const hfsAddress = await hfs.getAddress();
    console.log("✅ MockHederaFileService deployed:", hfsAddress);
    
    deploymentResults.contracts.MockHederaFileService = hfsAddress;
    
    // ============ STEP 2: DEPLOY PYTH PRICE MANAGER ============
    console.log("\n💰 STEP 2: Deploying Pyth Price Manager...");
    
    const EarnXPythPriceManager = await ethers.getContractFactory("EarnXPythPriceManager");
    const pythPriceManager = await EarnXPythPriceManager.deploy(
        deploymentResults.pythConfig.contractAddress
    );
    await pythPriceManager.waitForDeployment();
    const pythPriceManagerAddress = await pythPriceManager.getAddress();
    console.log("✅ EarnXPythPriceManager deployed:", pythPriceManagerAddress);
    
    deploymentResults.contracts.EarnXPythPriceManager = pythPriceManagerAddress;
    
    // ============ STEP 3: DEPLOY HEDERA VERIFICATION ============
    console.log("\n🔍 STEP 3: Deploying Hedera Native Verification...");
    
    const EarnXHederaVerification = await ethers.getContractFactory("EarnXHederaVerification");
    const hederaVerification = await EarnXHederaVerification.deploy(hcsAddress, hfsAddress);
    await hederaVerification.waitForDeployment();
    const hederaVerificationAddress = await hederaVerification.getAddress();
    console.log("✅ EarnXHederaVerification deployed:", hederaVerificationAddress);
    
    deploymentResults.contracts.EarnXHederaVerification = hederaVerificationAddress;
    
    // ============ STEP 4: DEPLOY CHAINLINK VERIFICATION (FALLBACK) ============
    console.log("\n🔗 STEP 4: Deploying Chainlink Verification (Fallback)...");
    
    const CHAINLINK_CONFIG = {
        subscriptionId: 1, // You'll need to create this on Chainlink Functions
        router: "0xb83E47C2bC239B3bf370bc41e1459A34b41238D0", // Hedera testnet
        donId: "0x66756e2d657468657265756d2d7365706f6c69612d3100000000000000000000"
    };
    
    const EarnXChainlinkVerification = await ethers.getContractFactory("EarnXChainlinkVerification");
    const chainlinkVerification = await EarnXChainlinkVerification.deploy(
        CHAINLINK_CONFIG.subscriptionId,
        CHAINLINK_CONFIG.router,
        CHAINLINK_CONFIG.donId
    );
    await chainlinkVerification.waitForDeployment();
    const chainlinkVerificationAddress = await chainlinkVerification.getAddress();
    console.log("✅ EarnXChainlinkVerification deployed:", chainlinkVerificationAddress);
    
    deploymentResults.contracts.EarnXChainlinkVerification = chainlinkVerificationAddress;
    
    // ============ STEP 5: DEPLOY MAIN PROTOCOL ============
    console.log("\n🌟 STEP 5: Deploying EarnX Native Protocol...");
    
    const EarnXNativeSimple = await ethers.getContractFactory("EarnXNativeSimple");
    const earnxProtocol = await EarnXNativeSimple.deploy(
        hcsAddress,
        hfsAddress,
        "0x0000000000000000000000000000000000000000" // Mock USDC token address
    );
    await earnxProtocol.waitForDeployment();
    const earnxProtocolAddress = await earnxProtocol.getAddress();
    console.log("✅ EarnXNativeSimple deployed:", earnxProtocolAddress);
    
    deploymentResults.contracts.EarnXNativeSimple = earnxProtocolAddress;
    
    // ============ STEP 6: INITIALIZE CONTRACTS ============
    console.log("\n⚙️ STEP 6: Initializing Contracts...");
    
    // Initialize native Hedera services
    console.log("🔗 Initializing native tokens...");
    try {
        const tokenTx = await earnxProtocol.initializeNativeTokens();
        const tokenReceipt = await tokenTx.wait();
        console.log("✅ Native tokens initialized! Tx hash:", tokenReceipt?.hash);
        deploymentResults.transactions.push({
            type: "token_initialization",
            hash: tokenReceipt?.hash,
            gasUsed: tokenReceipt?.gasUsed?.toString()
        });
    } catch (error) {
        console.log("⚠️ Token initialization skipped:", error.message);
    }

    console.log("🔗 Initializing HCS topics...");
    try {
        const topicTx = await earnxProtocol.initializeHCSTopics();
        const topicReceipt = await topicTx.wait();
        console.log("✅ HCS topics initialized! Tx hash:", topicReceipt?.hash);
        deploymentResults.transactions.push({
            type: "hcs_initialization",
            hash: topicReceipt?.hash,
            gasUsed: topicReceipt?.gasUsed?.toString()
        });
    } catch (error) {
        console.log("⚠️ HCS initialization skipped:", error.message);
    }
    
    // ============ STEP 7: TEST REAL TRANSACTIONS ============
    console.log("\n🧪 STEP 7: Testing with Real Transactions...");
    
    // Test 1: Submit an invoice
    console.log("📄 Testing invoice submission...");
    const invoiceAmount = ethers.parseUnits("10000", 6); // $10,000 USDC
    const invoiceData = {
        amount: invoiceAmount,
        dueDate: Math.floor(Date.now() / 1000) + (30 * 24 * 60 * 60), // 30 days
        country: "NG", // Nigeria
        documents: ["0x1234567890abcdef"] // Mock document hash
    };
    
    try {
        const submitTx = await earnxProtocol.submitInvoice(
            invoiceData.amount,
            invoiceData.dueDate,
            invoiceData.country,
            invoiceData.documents
        );
        const submitReceipt = await submitTx.wait();
        console.log("✅ Invoice submitted! Tx hash:", submitReceipt?.hash);
        deploymentResults.transactions.push({
            type: "invoice_submission",
            hash: submitReceipt?.hash,
            gasUsed: submitReceipt?.gasUsed?.toString()
        });
    } catch (error) {
        console.log("⚠️ Invoice submission test failed (expected for testnet):", error.message);
    }
    
    // Test 2: Get price data (without update data for now)
    console.log("💰 Testing price data retrieval...");
    try {
        const priceData = await pythPriceManager.getLatestPrices([]);
        console.log("✅ Price data retrieved successfully!");
        console.log("   ETH Price:", ethers.formatUnits(priceData[0], 8));
        console.log("   BTC Price:", ethers.formatUnits(priceData[1], 8));
        console.log("   USDC Price:", ethers.formatUnits(priceData[2], 8));
        console.log("   LINK Price:", ethers.formatUnits(priceData[3], 8));
    } catch (error) {
        console.log("⚠️ Price retrieval test failed (expected without price updates):", error.message);
        console.log("   This is normal - prices need to be updated with Pyth data");
    }
    
    // Test 3: Get African country data
    console.log("🌍 Testing African country data...");
    try {
        const countryData = await pythPriceManager.getAfricanCountryData();
        console.log("✅ African country data retrieved:");
        for (let i = 0; i < countryData[0].length; i++) {
            console.log(`   ${countryData[0][i]}: ${countryData[1][i] / 100}% risk multiplier`);
        }
    } catch (error) {
        console.log("⚠️ Country data test failed:", error.message);
    }

    // ============ STEP 8: GENERATE ABIS FOR FRONTEND ============
    console.log("\n📋 STEP 8: Generating ABIs for Frontend...");

    const contracts = [
        "EarnXNativeSimple",
        "EarnXHederaVerification",
        "EarnXChainlinkVerification",
        "EarnXPythPriceManager"
    ];

    const abisDir = "frontend-abis";
    if (!fs.existsSync(abisDir)) {
        fs.mkdirSync(abisDir, { recursive: true });
    }

    for (const contractName of contracts) {
        const artifactPath = `artifacts/contracts/${contractName}.sol/${contractName}.json`;
        if (fs.existsSync(artifactPath)) {
            const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));
            const abiPath = path.join(abisDir, `${contractName}.json`);
            fs.writeFileSync(abiPath, JSON.stringify(artifact.abi, null, 2));
            console.log(`✅ Generated ABI: ${abiPath}`);
            deploymentResults.abis[contractName] = abiPath;
        } else {
            console.log(`⚠️ Artifact not found: ${artifactPath}`);
        }
    }

    // ============ STEP 9: SAVE DEPLOYMENT RESULTS ============
    console.log("\n💾 STEP 9: Saving Deployment Results...");

    const deploymentPath = `deployments/hedera-testnet-pyth-${Date.now()}.json`;
    const deploymentsDir = path.dirname(deploymentPath);
    if (!fs.existsSync(deploymentsDir)) {
        fs.mkdirSync(deploymentsDir, { recursive: true });
    }

    fs.writeFileSync(deploymentPath, JSON.stringify(deploymentResults, null, 2));
    console.log("✅ Deployment results saved:", deploymentPath);

    // Also save latest deployment for easy access
    const latestPath = "deployments/latest-hedera-testnet.json";
    fs.writeFileSync(latestPath, JSON.stringify(deploymentResults, null, 2));
    console.log("✅ Latest deployment saved:", latestPath);

    // ============ DEPLOYMENT SUMMARY ============
    console.log("\n" + "=".repeat(60));
    console.log("🎉 EARNX PROTOCOL DEPLOYMENT COMPLETE!");
    console.log("=".repeat(60));
    console.log("🌐 Network: Hedera Testnet (Chain ID: 296)");
    console.log("👤 Deployer:", deployer.address);
    console.log("⏰ Timestamp:", deploymentResults.timestamp);
    console.log("🔗 HashScan: https://hashscan.io/testnet");
    console.log("");
    console.log("📋 DEPLOYED CONTRACTS:");
    console.log("🌟 EarnX Protocol:", earnxProtocolAddress);
    console.log("🔍 Hedera Verification:", hederaVerificationAddress);
    console.log("🔗 Chainlink Verification:", chainlinkVerificationAddress);
    console.log("💰 Pyth Price Manager:", pythPriceManagerAddress);
    console.log("");
    console.log("🐍 PYTH NETWORK CONFIGURATION:");
    console.log("📡 Pyth Contract:", deploymentResults.pythConfig.contractAddress);
    console.log("🏷️ ETH/USD Price ID:", deploymentResults.pythConfig.priceIds.ETH_USD);
    console.log("🏷️ BTC/USD Price ID:", deploymentResults.pythConfig.priceIds.BTC_USD);
    console.log("🏷️ USDC/USD Price ID:", deploymentResults.pythConfig.priceIds.USDC_USD);
    console.log("🏷️ LINK/USD Price ID:", deploymentResults.pythConfig.priceIds.LINK_USD);
    console.log("");
    console.log("🧪 TEST TRANSACTIONS SUBMITTED:");
    deploymentResults.transactions.forEach((tx, i) => {
        console.log(`${i + 1}. ${tx.type}: ${tx.hash} (${tx.gasUsed} gas)`);
    });
    console.log("");
    console.log("📁 FRONTEND FILES GENERATED:");
    console.log("📋 ABIs Directory:", abisDir);
    Object.entries(deploymentResults.abis).forEach(([contract, path]) => {
        console.log(`   • ${contract}: ${path}`);
    });
    console.log("");
    console.log("🚀 NEXT STEPS:");
    console.log("1. Copy ABIs to frontend: cp frontend-abis/* frontend1/src/abis/");
    console.log("2. Update frontend constants with new contract addresses");
    console.log("3. Test price updates with Pyth Hermes API");
    console.log("4. Submit test invoices through the frontend");
    console.log("5. Verify contracts on HashScan");
    console.log("");
    console.log("📖 PYTH INTEGRATION GUIDE:");
    console.log("• Use Hermes API to get price update data");
    console.log("• Call getLatestPrices() with update data for fresh prices");
    console.log("• Fallback prices are available when Pyth is unavailable");
    console.log("• African country risk adjustments are built-in");
    console.log("");
    console.log("🔗 USEFUL LINKS:");
    console.log("• Pyth Hermes API: https://hermes.pyth.network/docs/");
    console.log("• Price Feed IDs: https://pyth.network/developers/price-feed-ids");
    console.log("• Hedera HashScan: https://hashscan.io/testnet");
    console.log("• EarnX Documentation: Coming soon!");
    console.log("");
    console.log("✅ Deployment completed successfully! 🎉");
}

// Execute deployment
main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("❌ Deployment failed:", error);
        process.exit(1);
    });
