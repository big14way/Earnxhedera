import hre from "hardhat";
import fs from "fs";
import path from "path";

const { ethers } = hre;

async function main() {
    console.log("🚀 DEPLOYING EARNX TO HEDERA TESTNET");
    console.log("🔗 All transactions will be visible on HashScan!");
    console.log("=" .repeat(60));
    
    const [deployer] = await ethers.getSigners();
    console.log("👤 Deploying with account:", deployer.address);
    
    // Check balance
    const balance = await ethers.provider.getBalance(deployer.address);
    console.log("💰 Account balance:", ethers.formatEther(balance), "HBAR");
    
    if (balance < ethers.parseEther("10")) {
        console.log("⚠️  WARNING: Low balance. You may need more HBAR for deployment.");
        console.log("💡 Get testnet HBAR from: https://portal.hedera.com/faucet");
    }
    
    console.log("\n📋 DEPLOYMENT PLAN:");
    console.log("1. Deploy Mock Hedera Services (for testing)");
    console.log("2. Deploy EarnX Price Manager");
    console.log("3. Deploy EarnX Hedera Verification");
    console.log("4. Deploy EarnX Chainlink Verification");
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
        transactions: [],
        contracts: {},
        abis: {}
    };
    
    // ============ STEP 1: DEPLOY MOCK HEDERA SERVICES ============
    console.log("\n🔧 STEP 1: Deploying Mock Hedera Services...");
    
    const MockHTS = await ethers.getContractFactory("MockHederaTokenService");
    const mockHTS = await MockHTS.deploy();
    await mockHTS.waitForDeployment();
    const htsAddress = await mockHTS.getAddress();
    console.log("✅ MockHederaTokenService deployed:", htsAddress);
    
    const MockHCS = await ethers.getContractFactory("MockHederaConsensusService");
    const mockHCS = await MockHCS.deploy();
    await mockHCS.waitForDeployment();
    const hcsAddress = await mockHCS.getAddress();
    console.log("✅ MockHederaConsensusService deployed:", hcsAddress);
    
    const MockHFS = await ethers.getContractFactory("MockHederaFileService");
    const mockHFS = await MockHFS.deploy();
    await mockHFS.waitForDeployment();
    const hfsAddress = await mockHFS.getAddress();
    console.log("✅ MockHederaFileService deployed:", hfsAddress);
    
    deploymentResults.contracts.MockHederaTokenService = htsAddress;
    deploymentResults.contracts.MockHederaConsensusService = hcsAddress;
    deploymentResults.contracts.MockHederaFileService = hfsAddress;
    
    // ============ STEP 2: DEPLOY PRICE MANAGER ============
    console.log("\n💰 STEP 2: Deploying Price Manager...");
    
    // Hedera testnet Chainlink price feeds (these are real addresses)
    const HEDERA_PRICE_FEEDS = {
        ETH_USD: "0x694AA1769357215DE4FAC081bf1f309aDC325306",
        USDC_USD: "0xA2F78ab2355fe2f984D808B5CeE7FD0A93D5270E", 
        BTC_USD: "0x1b44F3514812d835EB1BDB0acB33d3fA3351Ee43",
        LINK_USD: "0xc59E3633BAAC79493d908e63626716e204A45EdF"
    };
    
    const EarnXHederaPriceManager = await ethers.getContractFactory("EarnXHederaPriceManager");
    const priceManager = await EarnXHederaPriceManager.deploy(
        HEDERA_PRICE_FEEDS.ETH_USD,
        HEDERA_PRICE_FEEDS.USDC_USD,
        HEDERA_PRICE_FEEDS.BTC_USD,
        HEDERA_PRICE_FEEDS.LINK_USD
    );
    await priceManager.waitForDeployment();
    const priceManagerAddress = await priceManager.getAddress();
    console.log("✅ EarnXHederaPriceManager deployed:", priceManagerAddress);
    
    deploymentResults.contracts.EarnXHederaPriceManager = priceManagerAddress;
    
    // ============ STEP 3: DEPLOY HEDERA VERIFICATION ============
    console.log("\n🔍 STEP 3: Deploying Hedera Native Verification...");
    
    const EarnXHederaVerification = await ethers.getContractFactory("EarnXHederaVerification");
    const hederaVerification = await EarnXHederaVerification.deploy(hcsAddress, hfsAddress);
    await hederaVerification.waitForDeployment();
    const hederaVerificationAddress = await hederaVerification.getAddress();
    console.log("✅ EarnXHederaVerification deployed:", hederaVerificationAddress);
    
    deploymentResults.contracts.EarnXHederaVerification = hederaVerificationAddress;
    
    // ============ STEP 4: DEPLOY CHAINLINK VERIFICATION ============
    console.log("\n🔗 STEP 4: Deploying Chainlink Verification...");
    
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
    
    // Initialize native tokens (this creates HCS topics and sets up the protocol)
    console.log("🔧 Initializing native tokens...");
    const initTx = await earnxProtocol.initializeNativeTokens();
    const initReceipt = await initTx.wait();
    console.log("✅ Native tokens initialized! Tx hash:", initReceipt?.hash);
    deploymentResults.transactions.push({
        type: "initialization",
        hash: initReceipt?.hash,
        gasUsed: initReceipt?.gasUsed?.toString()
    });
    
    // Link Chainlink verification
    console.log("🔗 Linking Chainlink verification...");
    const linkTx = await earnxProtocol.setChainlinkVerification(chainlinkVerificationAddress);
    const linkReceipt = await linkTx.wait();
    console.log("✅ Chainlink verification linked! Tx hash:", linkReceipt?.hash);
    deploymentResults.transactions.push({
        type: "chainlink_link",
        hash: linkReceipt?.hash,
        gasUsed: linkReceipt?.gasUsed?.toString()
    });
    
    // ============ STEP 7: TEST REAL TRANSACTIONS ============
    console.log("\n🧪 STEP 7: Testing with Real Transactions...");
    
    // Test 1: Submit an invoice
    console.log("📄 Testing invoice submission...");
    const invoiceAmount = ethers.parseUnits("10000", 6); // $10,000 USDC
    const dueDate = Math.floor(Date.now() / 1000) + (30 * 24 * 60 * 60); // 30 days
    
    const submitTx = await earnxProtocol.submitInvoice(
        invoiceAmount,
        "COFFEE",
        "NG", // Nigeria
        "DE", // Germany
        dueDate,
        "Premium Nigerian coffee export to Germany"
    );
    const submitReceipt = await submitTx.wait();
    console.log("✅ Invoice submitted! Tx hash:", submitReceipt?.hash);
    console.log("⛽ Gas used:", submitReceipt?.gasUsed?.toString());
    deploymentResults.transactions.push({
        type: "invoice_submission",
        hash: submitReceipt?.hash,
        gasUsed: submitReceipt?.gasUsed?.toString(),
        invoiceId: 1
    });
    
    // Test 2: Verify the invoice
    console.log("🔍 Testing invoice verification...");
    const buyerAddress = "0x90F79bf6EB2c4f870365E785982E1f101E93b906"; // Test buyer
    const verifyTx = await earnxProtocol.verifyInvoice(1, buyerAddress);
    const verifyReceipt = await verifyTx.wait();
    console.log("✅ Invoice verified! Tx hash:", verifyReceipt?.hash);
    console.log("⛽ Gas used:", verifyReceipt?.gasUsed?.toString());
    deploymentResults.transactions.push({
        type: "invoice_verification",
        hash: verifyReceipt?.hash,
        gasUsed: verifyReceipt?.gasUsed?.toString(),
        invoiceId: 1
    });
    
    // Test 3: Make an investment
    console.log("💰 Testing investment...");
    const investmentAmount = ethers.parseUnits("5000", 6); // $5,000 USDC
    const investTx = await earnxProtocol.investInInvoice(1, investmentAmount);
    const investReceipt = await investTx.wait();
    console.log("✅ Investment made! Tx hash:", investReceipt?.hash);
    console.log("⛽ Gas used:", investReceipt?.gasUsed?.toString());
    deploymentResults.transactions.push({
        type: "investment",
        hash: investReceipt?.hash,
        gasUsed: investReceipt?.gasUsed?.toString(),
        invoiceId: 1,
        amount: "5000"
    });
    
    // ============ STEP 8: GENERATE ABIS ============
    console.log("\n📋 STEP 8: Generating ABIs for Frontend...");
    
    const contracts = [
        "EarnXNativeSimple",
        "EarnXHederaVerification", 
        "EarnXChainlinkVerification",
        "EarnXHederaPriceManager"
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
            
            const contractData = {
                contractName,
                abi: artifact.abi,
                bytecode: artifact.bytecode,
                address: deploymentResults.contracts[contractName],
                network: "hedera-testnet",
                chainId: 296
            };
            
            fs.writeFileSync(abiPath, JSON.stringify(contractData, null, 2));
            deploymentResults.abis[contractName] = abiPath;
            console.log(`✅ Generated ABI: ${abiPath}`);
        }
    }
    
    // ============ STEP 9: SAVE DEPLOYMENT INFO ============
    console.log("\n💾 STEP 9: Saving Deployment Information...");
    
    const deploymentPath = `deployments/hedera-testnet-${Date.now()}.json`;
    if (!fs.existsSync("deployments")) {
        fs.mkdirSync("deployments", { recursive: true });
    }
    
    fs.writeFileSync(deploymentPath, JSON.stringify(deploymentResults, null, 2));
    console.log("✅ Deployment info saved:", deploymentPath);
    
    // ============ FINAL SUMMARY ============
    console.log("\n🎉 DEPLOYMENT COMPLETE!");
    console.log("=" .repeat(60));
    console.log("🌐 Network: Hedera Testnet (Chain ID: 296)");
    console.log("🔗 HashScan: https://hashscan.io/testnet");
    console.log("");
    console.log("📋 DEPLOYED CONTRACTS:");
    console.log("🌟 EarnX Protocol:", earnxProtocolAddress);
    console.log("🔍 Hedera Verification:", hederaVerificationAddress);
    console.log("🔗 Chainlink Verification:", chainlinkVerificationAddress);
    console.log("💰 Price Manager:", priceManagerAddress);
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
    console.log("🔍 VERIFY ON HASHSCAN:");
    console.log("Visit https://hashscan.io/testnet and search for:");
    deploymentResults.transactions.forEach(tx => {
        console.log(`   • ${tx.hash}`);
    });
    console.log("");
    console.log("🚀 READY FOR FRONTEND INTEGRATION!");
    console.log("Copy the ABIs from frontend-abis/ to your frontend project");
    
    return deploymentResults;
}

main()
    .then((results) => {
        console.log("\n✅ Deployment successful!");
        console.log("📄 Results saved to deployments/");
        process.exit(0);
    })
    .catch((error) => {
        console.error("❌ Deployment failed:", error);
        process.exit(1);
    });
