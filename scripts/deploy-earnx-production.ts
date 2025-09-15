import { ethers } from "hardhat";
import fs from "fs";

async function main() {
    console.log("🚀 Deploying EarnX Protocol to Hedera Testnet...");
    
    const [deployer] = await ethers.getSigners();
    console.log("Deploying with account:", deployer.address);
    console.log("Account balance:", ethers.formatEther(await deployer.provider.getBalance(deployer.address)), "ETH");
    
    // ============ DEPLOYMENT CONFIGURATION ============
    const CHAINLINK_SUBSCRIPTION_ID = process.env.CHAINLINK_SUBSCRIPTION_ID || "1";
    const CHAINLINK_ROUTER = process.env.CHAINLINK_ROUTER || "0xb83E47C2bC239B3bf370bc41e1459A34b41238D0"; // Hedera testnet
    const DON_ID = process.env.DON_ID || "0x66756e2d657468657265756d2d7365706f6c69612d3100000000000000000000"; // Sepolia for testing

    // Hedera Chainlink Price Feeds (December 2024 integration)
    const HEDERA_PRICE_FEEDS = {
        ETH_USD: process.env.HEDERA_ETH_USD_FEED || "0x694AA1769357215DE4FAC081bf1f309aDC325306",
        USDC_USD: process.env.HEDERA_USDC_USD_FEED || "0xA2F78ab2355fe2f984D808B5CeE7FD0A93D5270E",
        BTC_USD: process.env.HEDERA_BTC_USD_FEED || "0x1b44F3514812d835EB1BDB0acB33d3fA3351Ee43",
        LINK_USD: process.env.HEDERA_LINK_USD_FEED || "0xc59E3633BAAC79493d908e63626716e204A45EdF"
    };
    
    console.log("📋 Configuration:");
    console.log("- Chainlink Subscription ID:", CHAINLINK_SUBSCRIPTION_ID);
    console.log("- Chainlink Router:", CHAINLINK_ROUTER);
    console.log("- DON ID:", DON_ID);
    console.log("- Hedera Price Feeds:");
    console.log("  • ETH/USD:", HEDERA_PRICE_FEEDS.ETH_USD);
    console.log("  • USDC/USD:", HEDERA_PRICE_FEEDS.USDC_USD);
    console.log("  • BTC/USD:", HEDERA_PRICE_FEEDS.BTC_USD);
    console.log("  • LINK/USD:", HEDERA_PRICE_FEEDS.LINK_USD);
    
    // ============ DEPLOY MOCK HEDERA SERVICES (for testnet) ============
    console.log("\n📦 Deploying Mock Hedera Services...");
    
    const MockHTS = await ethers.getContractFactory("MockHederaTokenService");
    const mockHTS = await MockHTS.deploy();
    await mockHTS.waitForDeployment();
    console.log("✅ MockHederaTokenService deployed to:", await mockHTS.getAddress());
    
    const MockHCS = await ethers.getContractFactory("MockHederaConsensusService");
    const mockHCS = await MockHCS.deploy();
    await mockHCS.waitForDeployment();
    console.log("✅ MockHederaConsensusService deployed to:", await mockHCS.getAddress());
    
    const MockHFS = await ethers.getContractFactory("MockHederaFileService");
    const mockHFS = await MockHFS.deploy();
    await mockHFS.waitForDeployment();
    console.log("✅ MockHederaFileService deployed to:", await mockHFS.getAddress());

    // ============ DEPLOY HEDERA PRICE MANAGER ============
    console.log("\n💰 Deploying Hedera Price Manager...");

    const EarnXHederaPriceManager = await ethers.getContractFactory("EarnXHederaPriceManager");
    const priceManager = await EarnXHederaPriceManager.deploy(
        HEDERA_PRICE_FEEDS.ETH_USD,
        HEDERA_PRICE_FEEDS.USDC_USD,
        HEDERA_PRICE_FEEDS.BTC_USD,
        HEDERA_PRICE_FEEDS.LINK_USD
    );
    await priceManager.waitForDeployment();
    console.log("✅ EarnXHederaPriceManager deployed to:", await priceManager.getAddress());

    // ============ DEPLOY VERIFICATION OPTIONS ============
    console.log("\n🔗 Deploying Verification Systems...");

    // Option 1: Chainlink Verification (requires subscription)
    const EarnXChainlinkVerification = await ethers.getContractFactory("EarnXChainlinkVerification");
    const chainlinkVerification = await EarnXChainlinkVerification.deploy(
        CHAINLINK_SUBSCRIPTION_ID,
        CHAINLINK_ROUTER,
        DON_ID
    );
    await chainlinkVerification.waitForDeployment();
    console.log("✅ EarnXChainlinkVerification deployed to:", await chainlinkVerification.getAddress());

    // Option 2: Pure Hedera Verification (no external dependencies)
    const EarnXHederaVerification = await ethers.getContractFactory("EarnXHederaVerification");
    const hederaVerification = await EarnXHederaVerification.deploy(
        await mockHCS.getAddress(),
        await mockHFS.getAddress()
    );
    await hederaVerification.waitForDeployment();
    console.log("✅ EarnXHederaVerification deployed to:", await hederaVerification.getAddress());
    
    // ============ DEPLOY EARNX NATIVE SIMPLE ============
    console.log("\n🌟 Deploying EarnX Native Protocol...");
    
    const EarnXNativeSimple = await ethers.getContractFactory("EarnXNativeSimple");
    const earnxProtocol = await EarnXNativeSimple.deploy(
        await mockHCS.getAddress(),
        await mockHFS.getAddress(),
        ethers.ZeroAddress // No USDC needed for native HTS
    );
    await earnxProtocol.waitForDeployment();
    console.log("✅ EarnXNativeSimple deployed to:", await earnxProtocol.getAddress());
    
    // ============ INITIALIZE INTEGRATION ============
    console.log("\n🔧 Setting up integrations...");
    
    // Set EarnX protocol in Chainlink verification
    await chainlinkVerification.setEarnXProtocol(await earnxProtocol.getAddress());
    console.log("✅ Chainlink verification linked to EarnX protocol");
    
    // Initialize native tokens (this will create HTS tokens)
    console.log("🪙 Initializing native Hedera tokens...");
    try {
        await earnxProtocol.initializeNativeTokens();
        console.log("✅ Native HTS tokens initialized");
    } catch (error) {
        console.log("⚠️ Token initialization may require manual setup on mainnet");
    }
    
    // ============ DEPLOYMENT SUMMARY ============
    const deploymentInfo = {
        network: "hedera-testnet",
        timestamp: new Date().toISOString(),
        deployer: deployer.address,
        contracts: {
            EarnXNativeSimple: await earnxProtocol.getAddress(),
            EarnXChainlinkVerification: await chainlinkVerification.getAddress(),
            EarnXHederaVerification: await hederaVerification.getAddress(),
            EarnXHederaPriceManager: await priceManager.getAddress(),
            MockHederaTokenService: await mockHTS.getAddress(),
            MockHederaConsensusService: await mockHCS.getAddress(),
            MockHederaFileService: await mockHFS.getAddress()
        },
        chainlink: {
            subscriptionId: CHAINLINK_SUBSCRIPTION_ID,
            router: CHAINLINK_ROUTER,
            donId: DON_ID,
            priceFeeds: HEDERA_PRICE_FEEDS
        },
        backend: {
            apiUrl: "https://earnx-hedera-protocol.onrender.com",
            healthCheck: "https://earnx-hedera-protocol.onrender.com/api/v1/hedera/health"
        }
    };
    
    // Save deployment info
    const deploymentPath = `deployments/earnx-production-${Date.now()}.json`;
    fs.writeFileSync(deploymentPath, JSON.stringify(deploymentInfo, null, 2));
    
    console.log("\n🎉 DEPLOYMENT COMPLETE!");
    console.log("=====================================");
    console.log("📋 EarnX Protocol:", await earnxProtocol.getAddress());
    console.log("🔗 Chainlink Verification:", await chainlinkVerification.getAddress());
    console.log("🌟 Hedera Native Verification:", await hederaVerification.getAddress());
    console.log("💰 Hedera Price Manager:", await priceManager.getAddress());
    console.log("📄 Deployment saved to:", deploymentPath);
    console.log("");
    console.log("🔗 Next Steps:");
    console.log("1. Add consumer to Chainlink subscription:", await chainlinkVerification.getAddress());
    console.log("2. Fund Chainlink subscription with LINK tokens");
    console.log("3. Test verification with: npx hardhat run scripts/test-verification.ts");
    console.log("4. Update frontend with contract addresses");
    console.log("");
    console.log("🌍 Backend API:", "https://earnx-hedera-protocol.onrender.com");
    console.log("📊 Health Check:", "https://earnx-hedera-protocol.onrender.com/api/v1/hedera/health");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("❌ Deployment failed:", error);
        process.exit(1);
    });
