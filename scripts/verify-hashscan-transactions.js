import hre from "hardhat";
import fs from "fs";
import path from "path";

const { ethers } = hre;

async function main() {
    console.log("🔍 VERIFYING HEDERA TESTNET TRANSACTIONS");
    console.log("🌐 All transactions will be visible on HashScan!");
    console.log("=" .repeat(60));
    
    // Check if we're on Hedera testnet
    const network = await ethers.provider.getNetwork();
    console.log("📡 Connected to network:", network.name);
    console.log("🔗 Chain ID:", network.chainId.toString());
    
    if (network.chainId !== 296n) {
        console.log("⚠️  WARNING: Not connected to Hedera testnet (Chain ID: 296)");
        console.log("💡 Make sure you're using: --network hedera-testnet");
    }
    
    const [deployer] = await ethers.getSigners();
    console.log("👤 Account:", deployer.address);
    
    const balance = await ethers.provider.getBalance(deployer.address);
    console.log("💰 Balance:", ethers.formatEther(balance), "HBAR");
    
    // Load latest deployment
    const deploymentsDir = "deployments";
    if (!fs.existsSync(deploymentsDir)) {
        console.log("❌ No deployments found. Run deployment first.");
        return;
    }
    
    const deploymentFiles = fs.readdirSync(deploymentsDir)
        .filter(f => f.includes("hedera-testnet"))
        .sort()
        .reverse();
    
    if (deploymentFiles.length === 0) {
        console.log("❌ No Hedera testnet deployments found.");
        return;
    }
    
    const latestDeployment = JSON.parse(
        fs.readFileSync(path.join(deploymentsDir, deploymentFiles[0]), 'utf8')
    );
    
    console.log("📋 Using deployment:", deploymentFiles[0]);
    console.log("📅 Deployed:", latestDeployment.timestamp);
    
    // Verify contract deployments
    console.log("\n🏗️ VERIFYING CONTRACT DEPLOYMENTS:");
    
    const contracts = [
        { name: "EarnX Protocol", address: latestDeployment.contracts.EarnXNativeSimple },
        { name: "Hedera Verification", address: latestDeployment.contracts.EarnXHederaVerification },
        { name: "Chainlink Verification", address: latestDeployment.contracts.EarnXChainlinkVerification },
        { name: "Price Manager", address: latestDeployment.contracts.EarnXHederaPriceManager }
    ];
    
    for (const contract of contracts) {
        try {
            const code = await ethers.provider.getCode(contract.address);
            const isDeployed = code !== "0x";
            console.log(`${isDeployed ? "✅" : "❌"} ${contract.name}: ${contract.address}`);
            if (isDeployed) {
                console.log(`   🔗 HashScan: https://hashscan.io/testnet/contract/${contract.address}`);
            }
        } catch (error) {
            console.log(`❌ ${contract.name}: Error checking deployment`);
        }
    }
    
    // Verify previous transactions
    console.log("\n🧾 VERIFYING PREVIOUS TRANSACTIONS:");
    
    if (latestDeployment.transactions && latestDeployment.transactions.length > 0) {
        for (const tx of latestDeployment.transactions) {
            try {
                const receipt = await ethers.provider.getTransactionReceipt(tx.hash);
                if (receipt) {
                    console.log(`✅ ${tx.type}: ${tx.hash}`);
                    console.log(`   ⛽ Gas Used: ${receipt.gasUsed.toString()}`);
                    console.log(`   📦 Block: ${receipt.blockNumber}`);
                    console.log(`   🔗 HashScan: https://hashscan.io/testnet/transaction/${tx.hash}`);
                } else {
                    console.log(`❌ ${tx.type}: Transaction not found`);
                }
            } catch (error) {
                console.log(`❌ ${tx.type}: Error verifying transaction`);
            }
        }
    } else {
        console.log("ℹ️  No previous transactions found in deployment record");
    }
    
    // Test new transactions
    console.log("\n🧪 TESTING NEW TRANSACTIONS:");
    
    try {
        // Connect to the deployed protocol
        const EarnXNativeSimple = await ethers.getContractFactory("EarnXNativeSimple");
        const earnxProtocol = EarnXNativeSimple.attach(latestDeployment.contracts.EarnXNativeSimple);
        
        console.log("📋 Connected to EarnX Protocol");
        
        // Test 1: Get protocol stats (read-only)
        console.log("\n📊 Testing Protocol Stats (Read-Only):");
        try {
            const stats = await earnxProtocol.getProtocolStats();
            console.log("✅ Protocol Stats Retrieved:");
            console.log(`   📄 Total Invoices: ${stats.totalInvoices.toString()}`);
            console.log(`   💰 Total Volume: ${stats.totalVolume ? ethers.formatUnits(stats.totalVolume, 6) : "0"} USDC`);
            console.log(`   📈 Total Investments: ${stats.totalInvestments ? ethers.formatUnits(stats.totalInvestments, 6) : "0"} USDC`);
            console.log(`   🔄 Active Invoices: ${stats.activeInvoices.toString()}`);
        } catch (error) {
            console.log("❌ Error getting protocol stats:", error.message);
        }
        
        // Test 2: Add missing African countries
        console.log("\n🌍 Adding Missing African Countries:");
        try {
            console.log("📋 Adding Ethiopia (ET)...");
            const addETTx = await earnxProtocol.addAfricanCountry("ET", 320, ethers.parseUnits("8000", 6));
            await addETTx.wait();
            console.log("✅ Ethiopia added successfully");

            console.log("📋 Adding South Africa (ZA)...");
            const addZATx = await earnxProtocol.addAfricanCountry("ZA", 200, ethers.parseUnits("25000", 6));
            await addZATx.wait();
            console.log("✅ South Africa added successfully");
        } catch (error) {
            console.log("⚠️ Error adding countries (may already exist):", error.message);
        }

        // Test 3: Check African countries (read-only)
        console.log("\n🌍 Testing African Countries Support:");
        const countries = ["NG", "KE", "GH", "ET", "ZA"];
        for (const countryCode of countries) {
            try {
                const country = await earnxProtocol.africanCountries(countryCode);
                if (country.supported) {
                    console.log(`✅ ${countryCode}: Risk ${country.riskScore.toString()}%, Volume $${ethers.formatUnits(country.tradeVolume, 6)}`);
                } else {
                    console.log(`❌ ${countryCode}: Not supported`);
                }
            } catch (error) {
                console.log(`❌ ${countryCode}: Error checking support`);
            }
        }
        
        // Test 3: Submit a new test invoice (write transaction)
        console.log("\n📄 Testing Invoice Submission (Write Transaction):");
        try {
            const invoiceAmount = ethers.parseUnits("15000", 6); // $15,000 USDC
            const dueDate = Math.floor(Date.now() / 1000) + (45 * 24 * 60 * 60); // 45 days
            
            console.log("📋 Submitting test invoice...");
            console.log(`   💰 Amount: $15,000 USDC`);
            console.log(`   🌾 Commodity: COCOA`);
            console.log(`   🇳🇬 From: Nigeria (NG)`);
            console.log(`   🇩🇪 To: Germany (DE)`);
            
            // Create mock documents array
            const documents = [
                ethers.toUtf8Bytes("Invoice Document: Premium Nigerian Cocoa Export"),
                ethers.toUtf8Bytes("Export License: EXP-NG-2024-001"),
                ethers.toUtf8Bytes("Quality Certificate: QC-COCOA-2024-001")
            ];

            const submitTx = await earnxProtocol.submitInvoice(
                invoiceAmount,
                "COCOA",
                "NG", // Nigeria
                "DE", // Germany
                dueDate,
                documents
            );
            
            console.log("⏳ Transaction submitted, waiting for confirmation...");
            console.log(`🔗 Tx Hash: ${submitTx.hash}`);
            console.log(`🔍 HashScan: https://hashscan.io/testnet/transaction/${submitTx.hash}`);
            
            const submitReceipt = await submitTx.wait();
            console.log("✅ Invoice submitted successfully!");
            console.log(`⛽ Gas Used: ${submitReceipt.gasUsed.toString()}`);
            console.log(`📦 Block Number: ${submitReceipt.blockNumber}`);
            
            // Get the invoice ID from events
            let invoiceId = null;
            for (const log of submitReceipt.logs) {
                try {
                    const parsed = earnxProtocol.interface.parseLog(log);
                    if (parsed.name === "InvoiceSubmitted") {
                        invoiceId = parsed.args.invoiceId.toString();
                        console.log(`📋 Invoice ID: ${invoiceId}`);
                        break;
                    }
                } catch (e) {
                    // Skip unparseable logs
                }
            }
            
            // Test 4: Verify the invoice (write transaction)
            if (invoiceId) {
                console.log("\n🔍 Testing Invoice Verification (Write Transaction):");
                try {
                    const buyerAddress = "0x90F79bf6EB2c4f870365E785982E1f101E93b906";
                    
                    console.log(`📋 Verifying invoice ${invoiceId}...`);
                    console.log(`🏢 Buyer: ${buyerAddress}`);
                    
                    const verifyTx = await earnxProtocol.verifyInvoice(invoiceId, buyerAddress);
                    console.log("⏳ Verification transaction submitted...");
                    console.log(`🔗 Tx Hash: ${verifyTx.hash}`);
                    console.log(`🔍 HashScan: https://hashscan.io/testnet/transaction/${verifyTx.hash}`);
                    
                    const verifyReceipt = await verifyTx.wait();
                    console.log("✅ Invoice verified successfully!");
                    console.log(`⛽ Gas Used: ${verifyReceipt.gasUsed.toString()}`);
                    console.log(`📦 Block Number: ${verifyReceipt.blockNumber}`);
                    
                    // Test 5: Make an investment (write transaction)
                    console.log("\n💰 Testing Investment (Write Transaction):");
                    try {
                        const investmentAmount = ethers.parseUnits("7500", 6); // $7,500 USDC
                        
                        console.log(`💵 Investing $7,500 USDC in invoice ${invoiceId}...`);
                        
                        const investTx = await earnxProtocol.investInInvoice(invoiceId, investmentAmount);
                        console.log("⏳ Investment transaction submitted...");
                        console.log(`🔗 Tx Hash: ${investTx.hash}`);
                        console.log(`🔍 HashScan: https://hashscan.io/testnet/transaction/${investTx.hash}`);
                        
                        const investReceipt = await investTx.wait();
                        console.log("✅ Investment completed successfully!");
                        console.log(`⛽ Gas Used: ${investReceipt.gasUsed.toString()}`);
                        console.log(`📦 Block Number: ${investReceipt.blockNumber}`);
                        
                    } catch (error) {
                        console.log("❌ Investment failed:", error.message);
                    }
                    
                } catch (error) {
                    console.log("❌ Verification failed:", error.message);
                }
            }
            
        } catch (error) {
            console.log("❌ Invoice submission failed:", error.message);
        }
        
    } catch (error) {
        console.log("❌ Error connecting to protocol:", error.message);
    }
    
    // Final summary
    console.log("\n🎉 VERIFICATION COMPLETE!");
    console.log("=" .repeat(60));
    console.log("🌐 Network: Hedera Testnet (Chain ID: 296)");
    console.log("🔍 HashScan Explorer: https://hashscan.io/testnet");
    console.log("");
    console.log("📋 Contract Addresses:");
    contracts.forEach(contract => {
        console.log(`   ${contract.name}: ${contract.address}`);
    });
    console.log("");
    console.log("🔗 Verify all transactions on HashScan:");
    console.log("   Visit https://hashscan.io/testnet");
    console.log("   Search for contract addresses or transaction hashes");
    console.log("");
    console.log("🚀 Ready for frontend integration!");
    console.log("   Run: node scripts/generate-frontend-hooks.js");
}

main()
    .then(() => {
        console.log("\n✅ Verification complete!");
        process.exit(0);
    })
    .catch((error) => {
        console.error("❌ Verification failed:", error);
        process.exit(1);
    });
