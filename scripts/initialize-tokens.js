import hre from "hardhat";

async function main() {
    console.log("🚀 Initializing EarnX Native Tokens on Hedera Testnet...\n");

    // Get deployed contract address from environment or hardcode
    const CONTRACT_ADDRESS = process.env.EARNX_CONTRACT_ADDRESS || "YOUR_CONTRACT_ADDRESS_HERE";

    if (CONTRACT_ADDRESS === "YOUR_CONTRACT_ADDRESS_HERE") {
        console.error("❌ Please set EARNX_CONTRACT_ADDRESS environment variable or update the script");
        console.error("   export EARNX_CONTRACT_ADDRESS=0xYourContractAddress");
        process.exit(1);
    }

    // Get signer (contract owner)
    const [deployer] = await hre.ethers.getSigners();
    const balance = await hre.ethers.provider.getBalance(deployer.address);

    console.log("📋 Deployment Info:");
    console.log("   Deployer address:", deployer.address);
    console.log("   Deployer balance:", hre.ethers.formatEther(balance), "HBAR");
    console.log("   Contract address:", CONTRACT_ADDRESS);
    console.log();

    // Check balance
    if (balance < hre.ethers.parseEther("50")) {
        console.error("❌ Insufficient balance! Need at least 50 HBAR for token initialization");
        console.error("   Current balance:", hre.ethers.formatEther(balance), "HBAR");
        process.exit(1);
    }

    // Load contract
    const EarnXNativeSimple = await hre.ethers.getContractFactory("EarnXNativeSimple");
    const contract = EarnXNativeSimple.attach(CONTRACT_ADDRESS);

    // Verify we're the owner
    try {
        const owner = await contract.owner();
        console.log("📋 Contract owner:", owner);

        if (owner.toLowerCase() !== deployer.address.toLowerCase()) {
            console.error("❌ You are not the contract owner!");
            console.error("   Contract owner:", owner);
            console.error("   Your address:", deployer.address);
            process.exit(1);
        }
    } catch (error) {
        console.error("❌ Failed to get contract owner:", error.message);
        process.exit(1);
    }

    // Check current token status
    console.log("\n📊 Current Token Status:");
    try {
        const invoiceToken = await contract.invoiceToken();
        const earnxToken = await contract.earnxToken();

        console.log("   Invoice NFT Token:", invoiceToken);
        console.log("   EarnX Token:", earnxToken);

        // Check if tokens are already initialized (not mock addresses)
        const mockInvoiceAddress = hre.ethers.keccak256(
            hre.ethers.toUtf8Bytes("EARNX_INVOICE_NFT")
        );

        // Check if current address contains the mock pattern
        const isMock = invoiceToken.toLowerCase().includes(
            mockInvoiceAddress.slice(2, 12).toLowerCase()
        );

        if (!isMock && invoiceToken !== hre.ethers.ZeroAddress) {
            console.log("\n✅ Tokens are already initialized!");
            console.log("\n📍 Token Addresses:");
            console.log("   Invoice NFT:", invoiceToken);
            console.log("   EarnX Token:", earnxToken);
            console.log("\n🔍 View on HashScan:");
            console.log(`   Invoice NFTs: https://hashscan.io/testnet/token/${invoiceToken}`);
            console.log(`   EarnX Token: https://hashscan.io/testnet/token/${earnxToken}`);
            return;
        }

        console.log("\n⚠️  Tokens are using MOCK addresses!");
        console.log("   Need to initialize real HTS tokens...\n");

    } catch (error) {
        console.error("❌ Failed to check token status:", error.message);
        process.exit(1);
    }

    // Confirm before proceeding
    console.log("⚡ About to initialize tokens:");
    console.log("   • Will create 2 HTS tokens (Invoice NFT + EarnX Token)");
    console.log("   • Will create 3 HCS topics (Audit + Verification + Investment)");
    console.log("   • Required fee: ~20 HBAR");
    console.log("   • Estimated gas: 3,000,000");
    console.log();

    // Initialize tokens
    console.log("💰 Initializing Native Tokens with 20 HBAR...");
    console.log("⏳ This may take 30-60 seconds...\n");

    try {
        const tx = await contract.initializeNativeTokens({
            value: hre.ethers.parseEther("20"), // 20 HBAR for token creation fees
            gasLimit: 3000000 // High gas limit for HTS operations
        });

        console.log("📝 Transaction submitted!");
        console.log("   Hash:", tx.hash);
        console.log("   HashScan:", `https://hashscan.io/testnet/transaction/${tx.hash}`);
        console.log("\n⏳ Waiting for confirmation...");

        const receipt = await tx.wait();

        console.log("\n✅ Transaction confirmed!");
        console.log("   Block:", receipt.blockNumber);
        console.log("   Gas used:", receipt.gasUsed.toString());
        console.log("   Status:", receipt.status === 1 ? "Success" : "Failed");

        if (receipt.status !== 1) {
            console.error("\n❌ Transaction failed!");
            process.exit(1);
        }

    } catch (error) {
        console.error("\n❌ Transaction failed:", error.message);
        if (error.error) {
            console.error("   Error details:", error.error.message || error.error);
        }
        process.exit(1);
    }

    // Verify initialization
    console.log("\n📊 Verifying Token Initialization...");

    try {
        const invoiceToken = await contract.invoiceToken();
        const earnxToken = await contract.earnxToken();
        const auditTopic = await contract.auditTopic();
        const verificationTopic = await contract.verificationTopic();
        const investmentTopic = await contract.investmentTopic();

        console.log("\n✅ Token Initialization Complete!");
        console.log("\n📍 Created Assets:");
        console.log("   Invoice NFT Token:", invoiceToken);
        console.log("   EarnX Governance Token:", earnxToken);
        console.log("   Audit Topic:", auditTopic);
        console.log("   Verification Topic:", verificationTopic);
        console.log("   Investment Topic:", investmentTopic);

        console.log("\n🔍 View on HashScan:");
        console.log(`   Invoice NFTs: https://hashscan.io/testnet/token/${invoiceToken}`);
        console.log(`   EarnX Token: https://hashscan.io/testnet/token/${earnxToken}`);

        console.log("\n🎨 Next Steps:");
        console.log("   1. Submit an invoice through the UI");
        console.log("   2. NFT will be automatically minted!");
        console.log("   3. Check NFT gallery after 30 seconds");
        console.log("   4. View on HashScan using the links above");

    } catch (error) {
        console.error("\n❌ Failed to verify initialization:", error.message);
        process.exit(1);
    }

    console.log("\n🎉 Setup Complete! NFTs will now mint when invoices are submitted.\n");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("\n💥 Fatal Error:", error);
        process.exit(1);
    });

export default main;
