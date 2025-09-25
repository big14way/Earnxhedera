import pkg from 'hardhat';
const { ethers } = pkg;
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {
  console.log("🚀 Deploying MockUSDC to Hedera Testnet...");

  // Get the deployer account
  const [deployer] = await ethers.getSigners();
  console.log("📝 Deploying with account:", deployer.address);

  // Check balance
  const balance = await deployer.provider.getBalance(deployer.address);
  console.log("💰 Account balance:", ethers.formatEther(balance), "HBAR");

  try {
    // Deploy MockUSDC
    console.log("\n📦 Deploying MockUSDC...");
    const MockUSDC = await ethers.getContractFactory("MockUSDC");
    const mockUSDC = await MockUSDC.deploy();
    await mockUSDC.waitForDeployment();
    
    const mockUSDCAddress = await mockUSDC.getAddress();
    console.log("✅ MockUSDC deployed to:", mockUSDCAddress);

    // Verify deployment
    const totalSupply = await mockUSDC.totalSupply();
    const deployerBalance = await mockUSDC.balanceOf(deployer.address);
    
    console.log("📊 MockUSDC Details:");
    console.log("   - Total Supply:", ethers.formatUnits(totalSupply, 6), "USDC");
    console.log("   - Deployer Balance:", ethers.formatUnits(deployerBalance, 6), "USDC");
    console.log("   - Symbol:", await mockUSDC.symbol());
    console.log("   - Decimals:", await mockUSDC.decimals());

    // Update deployment file
    const deploymentPath = path.join(__dirname, '../deployments/latest-hedera-testnet.json');
    let deployment = {};
    
    if (fs.existsSync(deploymentPath)) {
      deployment = JSON.parse(fs.readFileSync(deploymentPath, 'utf8'));
    }

    // Add MockUSDC to contracts
    if (!deployment.contracts) {
      deployment.contracts = {};
    }
    deployment.contracts.MockUSDC = mockUSDCAddress;
    deployment.lastUpdated = new Date().toISOString();

    // Write updated deployment file
    fs.writeFileSync(deploymentPath, JSON.stringify(deployment, null, 2));
    console.log("📝 Updated deployment file:", deploymentPath);

    // Create ABI file for frontend
    const abiPath = path.join(__dirname, '../frontend1/src/abis/MockUSDC.json');
    const artifact = await ethers.getContractFactory("MockUSDC");
    const abi = artifact.interface.formatJson();
    
    fs.writeFileSync(abiPath, abi);
    console.log("📝 Created ABI file:", abiPath);

    console.log("\n🎉 MockUSDC deployment complete!");
    console.log("🔗 HashScan URL:", `https://hashscan.io/testnet/contract/${mockUSDCAddress}`);
    
    // Test minting
    console.log("\n🧪 Testing mint functionality...");
    const testMintAmount = ethers.parseUnits("1000", 6); // 1000 USDC
    const mintTx = await mockUSDC.mintToSelf(testMintAmount);
    await mintTx.wait();
    
    const newBalance = await mockUSDC.balanceOf(deployer.address);
    console.log("✅ Mint test successful! New balance:", ethers.formatUnits(newBalance, 6), "USDC");

  } catch (error) {
    console.error("❌ Deployment failed:", error);
    process.exit(1);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
