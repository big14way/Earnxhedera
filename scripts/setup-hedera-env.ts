import { Client, AccountId, PrivateKey, AccountCreateTransaction, Hbar, TransferTransaction } from "@hashgraph/sdk";
import * as dotenv from "dotenv";

dotenv.config();

// Hedera Configuration
const HEDERA_NETWORK = process.env.HEDERA_NETWORK || "testnet";

async function main() {
  console.log("🚀 Setting up EarnX Hedera Environment...");
  
  try {
    // Initialize client for testnet
    const client = Client.forTestnet();
    
    console.log("📡 Connected to Hedera testnet");
    
    // Check if we already have account credentials
    const existingAccountId = process.env.HEDERA_ACCOUNT_ID;
    const existingPrivateKey = process.env.HEDERA_PRIVATE_KEY;
    
    if (existingAccountId && existingPrivateKey) {
      console.log("✅ Found existing Hedera account credentials");
      console.log(`👤 Account ID: ${existingAccountId}`);
      
      // Set operator
      client.setOperator(
        AccountId.fromString(existingAccountId),
        PrivateKey.fromString(existingPrivateKey)
      );
      
      // Check balance
      const balance = await client.getAccountBalance(AccountId.fromString(existingAccountId));
      console.log(`💰 Account Balance: ${balance.hbars.toString()}`);
      
      if (balance.hbars.toTinybars().toNumber() < 100000000) { // Less than 1 HBAR
        console.log("⚠️  Low balance detected. Please fund your account at:");
        console.log("🔗 https://portal.hedera.com/");
      }
      
    } else {
      console.log("❌ No Hedera account credentials found in .env file");
      console.log("\n📋 To set up your Hedera account:");
      console.log("1. Go to https://portal.hedera.com/");
      console.log("2. Create a testnet account");
      console.log("3. Copy your Account ID and Private Key");
      console.log("4. Add them to your .env file:");
      console.log("   HEDERA_ACCOUNT_ID=0.0.xxxxx");
      console.log("   HEDERA_PRIVATE_KEY=302e020100300506032b657004220420...");
      console.log("   HEDERA_NETWORK=testnet");
      console.log("   HEDERA_CHAINLINK_SUBSCRIPTION_ID=1");
    }
    
    // Test network connectivity
    console.log("\n🔍 Testing network connectivity...");
    const networkVersionInfo = await client.getLedgerId();
    console.log(`✅ Connected to network: ${networkVersionInfo.toString()}`);
    
    // Display Hedera network information
    console.log("\n📊 Hedera Network Information:");
    console.log("Network: Testnet");
    console.log("Chain ID: 296");
    console.log("RPC URL: https://testnet.hashio.io/api");
    console.log("Explorer: https://hashscan.io/testnet");
    
    // Display Chainlink information
    console.log("\n🔗 Chainlink on Hedera:");
    console.log("Router: 0xb83E47C2bC239B3bf370bc41e1459A34b41238D0");
    console.log("Documentation: https://docs.chain.link/");
    
    // Display next steps
    console.log("\n🚀 Next Steps:");
    console.log("1. Ensure your .env file has all required variables");
    console.log("2. Fund your account with testnet HBAR");
    console.log("3. Get Chainlink subscription ID");
    console.log("4. Run: npm run compile");
    console.log("5. Run: npm run deploy:hedera");
    
    client.close();
    
  } catch (error) {
    console.error("❌ Setup failed:", error);
    
    if (error.message.includes("INVALID_ACCOUNT_ID")) {
      console.log("\n💡 Tip: Check your HEDERA_ACCOUNT_ID format (should be 0.0.xxxxx)");
    }
    
    if (error.message.includes("INVALID_SIGNATURE")) {
      console.log("\n💡 Tip: Check your HEDERA_PRIVATE_KEY format");
    }
    
    process.exit(1);
  }
}

// Helper function to create sample .env content
function generateEnvTemplate() {
  return `
# Hedera Configuration
HEDERA_ACCOUNT_ID=0.0.xxxxx
HEDERA_PRIVATE_KEY=302e020100300506032b657004220420...
HEDERA_NETWORK=testnet

# Chainlink Configuration
HEDERA_CHAINLINK_SUBSCRIPTION_ID=1

# Optional: Existing Ethereum/Polygon keys for migration
PRIVATE_KEY=your_ethereum_private_key_here
SEPOLIA_RPC_URL=https://sepolia.infura.io/v3/your_key
POLYGONSCAN_API_KEY=your_polygonscan_key
ETHERSCAN_API_KEY=your_etherscan_key
`;
}

// Function to validate environment
function validateEnvironment() {
  const required = [
    'HEDERA_ACCOUNT_ID',
    'HEDERA_PRIVATE_KEY',
    'HEDERA_NETWORK'
  ];
  
  const missing = required.filter(key => !process.env[key]);
  
  if (missing.length > 0) {
    console.log("❌ Missing required environment variables:");
    missing.forEach(key => console.log(`   - ${key}`));
    console.log("\n📝 Create a .env file with:");
    console.log(generateEnvTemplate());
    return false;
  }
  
  return true;
}

// Run setup if called directly
if (require.main === module) {
  if (!validateEnvironment()) {
    process.exit(1);
  }
  
  main()
    .then(() => {
      console.log("\n✅ Hedera environment setup complete!");
      process.exit(0);
    })
    .catch((error) => {
      console.error("❌ Setup failed:", error);
      process.exit(1);
    });
}

export { validateEnvironment, generateEnvTemplate };
