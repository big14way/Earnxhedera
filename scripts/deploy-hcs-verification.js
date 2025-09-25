import pkg from "hardhat";
const { ethers } = pkg;
import fs from "fs";
import path from "path";
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {
    console.log("🚀 Deploying EarnX HCS Verification System...");
    
    const [deployer] = await ethers.getSigners();
    console.log("📝 Deploying with account:", deployer.address);
    console.log("💰 Account balance:", ethers.formatEther(await deployer.provider.getBalance(deployer.address)), "HBAR");
    
    // Load existing deployment data
    const deploymentPath = path.join(__dirname, "../deployments/latest-hedera-testnet.json");
    let deploymentData = {};
    
    if (fs.existsSync(deploymentPath)) {
        deploymentData = JSON.parse(fs.readFileSync(deploymentPath, "utf8"));
        console.log("📂 Loaded existing deployment data");
    }
    
    // Get existing contract addresses
    const hcsAddress = deploymentData.contracts?.MockHederaConsensusService;
    const earnxProtocolAddress = deploymentData.contracts?.EarnXNativeSimple;
    
    if (!hcsAddress) {
        throw new Error("❌ HCS contract not found in deployment data");
    }
    
    console.log("🔗 Using HCS contract:", hcsAddress);
    
    // Deploy EarnXHCSVerification
    console.log("\n📋 Deploying EarnXHCSVerification...");
    const EarnXHCSVerification = await ethers.getContractFactory("EarnXHCSVerification");
    
    const hcsVerification = await EarnXHCSVerification.deploy(
        hcsAddress,
        deployer.address,
        {
            value: ethers.parseEther("1.0"), // 1 HBAR for HCS topic creation
            gasLimit: 3000000
        }
    );
    
    await hcsVerification.deployed();
    console.log("✅ EarnXHCSVerification deployed to:", hcsVerification.address);
    
    // Wait for a few confirmations
    console.log("⏳ Waiting for confirmations...");
    await hcsVerification.deployTransaction.wait(3);
    
    // Register some initial validators for testing
    console.log("\n👥 Registering initial validators...");
    
    const validators = [
        {
            name: "African Trade Authority",
            address: "0x1234567890123456789012345678901234567890", // Mock address
            stake: ethers.parseUnits("5000", 6) // 5000 USDC
        },
        {
            name: "Nigerian Export Council",
            address: "0x2345678901234567890123456789012345678901", // Mock address
            stake: ethers.parseUnits("3000", 6) // 3000 USDC
        },
        {
            name: "Kenyan Trade Board",
            address: "0x3456789012345678901234567890123456789012", // Mock address
            stake: ethers.parseUnits("2000", 6) // 2000 USDC
        }
    ];
    
    // Note: In production, validators would register themselves
    // For testing, we'll just log the addresses
    for (const validator of validators) {
        console.log(`📋 Validator: ${validator.name} - ${validator.address} (${ethers.formatUnits(validator.stake, 6)} USDC)`);
    }
    
    // Update existing EarnXNativeSimple contract if it exists
    if (earnxProtocolAddress) {
        console.log("\n🔄 Updating EarnXNativeSimple contract...");
        console.log("⚠️  Note: You'll need to redeploy EarnXNativeSimple with HCS verification integration");
        console.log("🔗 HCS Verification Address:", hcsVerification.address);
    }
    
    // Get HCS topics
    console.log("\n📡 Getting HCS Topics...");
    try {
        const verificationTopic = await hcsVerification.verificationTopic();
        const auditTopic = await hcsVerification.auditTopic();
        const oracleTopic = await hcsVerification.oracleTopic();
        
        console.log("✅ Verification Topic:", verificationTopic);
        console.log("✅ Audit Topic:", auditTopic);
        console.log("✅ Oracle Topic:", oracleTopic);
    } catch (error) {
        console.log("⚠️  Topics not yet initialized (will be created on first use)");
    }
    
    // Update deployment data
    deploymentData.contracts = {
        ...deploymentData.contracts,
        EarnXHCSVerification: hcsVerification.address
    };
    
    deploymentData.hcsConfig = {
        verificationContract: hcsVerification.address,
        verificationThreshold: 3,
        verificationWindow: 300, // 5 minutes
        minStakeAmount: "1000000000", // 1000 USDC (6 decimals)
        validators: validators.map(v => ({
            name: v.name,
            address: v.address,
            requiredStake: ethers.formatUnits(v.stake, 6)
        }))
    };
    
    deploymentData.lastUpdated = new Date().toISOString();
    
    // Save deployment data
    fs.writeFileSync(deploymentPath, JSON.stringify(deploymentData, null, 2));
    console.log("💾 Updated deployment data");
    
    // Generate ABI file
    const abiPath = path.join(__dirname, "../frontend1/src/abis/EarnXHCSVerification.json");
    const artifact = await ethers.getContractFactory("EarnXHCSVerification");
    fs.writeFileSync(abiPath, JSON.stringify(artifact.interface.format("json"), null, 2));
    console.log("📄 Generated ABI file");
    
    // Display summary
    console.log("\n🎉 HCS Verification System Deployment Complete!");
    console.log("=" .repeat(60));
    console.log("📋 Contract Addresses:");
    console.log("   EarnXHCSVerification:", hcsVerification.address);
    console.log("   HCS Service:", hcsAddress);
    console.log("\n🔧 Configuration:");
    console.log("   Verification Threshold:", 3, "validators");
    console.log("   Verification Window:", 5, "minutes");
    console.log("   Minimum Stake:", "1,000 USDC");
    console.log("\n👥 Validator Setup:");
    console.log("   Initial Validators:", validators.length);
    console.log("   Total Required Stake:", ethers.formatUnits(
        validators.reduce((sum, v) => sum + v.stake, 0n), 6
    ), "USDC");
    
    console.log("\n📡 HCS Integration:");
    console.log("   ✅ Automated consensus-based verification");
    console.log("   ✅ Immutable audit trails on HCS");
    console.log("   ✅ Decentralized validator network");
    console.log("   ✅ Reputation-based validation");
    
    console.log("\n🚀 Next Steps:");
    console.log("1. Redeploy EarnXNativeSimple with HCS integration");
    console.log("2. Register real validators with USDC stakes");
    console.log("3. Test automated verification flow");
    console.log("4. Update frontend to show HCS verification status");
    
    console.log("\n🔗 HashScan Links:");
    console.log(`   HCS Verification: https://hashscan.io/testnet/contract/${hcsVerification.address}`);
    
    return {
        hcsVerification: hcsVerification.address,
        hcs: hcsAddress,
        validators: validators.length
    };
}

main()
    .then((result) => {
        console.log("\n✅ Deployment successful!");
        console.log("📊 Result:", result);
        process.exit(0);
    })
    .catch((error) => {
        console.error("\n❌ Deployment failed:");
        console.error(error);
        process.exit(1);
    });
