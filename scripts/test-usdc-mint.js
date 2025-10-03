import hre from "hardhat";

async function main() {
  console.log("\n🔍 Testing MockUSDC Contract on Hedera Testnet...\n");

  const [signer] = await hre.ethers.getSigners();
  const signerAddress = await signer.getAddress();
  console.log("📝 Using account:", signerAddress);

  const usdcAddress = "0xb3Dd2e6E5DcBFF6F2dAa568375b8467cAD363f01";
  console.log("💰 MockUSDC address:", usdcAddress);

  // Get the contract
  const MockUSDC = await hre.ethers.getContractAt("MockUSDC", usdcAddress);

  try {
    // 1. Check basic contract info
    console.log("\n1️⃣ Checking contract info...");
    const name = await MockUSDC.name();
    const symbol = await MockUSDC.symbol();
    const decimals = await MockUSDC.decimals();
    console.log(`   Name: ${name}`);
    console.log(`   Symbol: ${symbol}`);
    console.log(`   Decimals: ${decimals}`);

    // 2. Check balance before
    console.log("\n2️⃣ Checking current balance...");
    const balanceBefore = await MockUSDC.balanceOf(signerAddress);
    console.log(`   Balance before: ${hre.ethers.formatUnits(balanceBefore, 6)} USDC`);

    // 3. Try to mint
    console.log("\n3️⃣ Attempting to mint 1000 USDC...");
    const mintAmount = hre.ethers.parseUnits("1000", 6);
    const tx = await MockUSDC.mintToSelf(mintAmount);
    console.log(`   Transaction sent: ${tx.hash}`);

    // Wait for confirmation
    console.log("   ⏳ Waiting for confirmation...");
    const receipt = await tx.wait();
    console.log(`   ✅ Transaction confirmed! Block: ${receipt.blockNumber}`);
    console.log(`   Gas used: ${receipt.gasUsed.toString()}`);

    // 4. Check balance after
    console.log("\n4️⃣ Checking new balance...");
    const balanceAfter = await MockUSDC.balanceOf(signerAddress);
    console.log(`   Balance after: ${hre.ethers.formatUnits(balanceAfter, 6)} USDC`);
    console.log(`   Amount minted: ${hre.ethers.formatUnits(balanceAfter - balanceBefore, 6)} USDC`);

    console.log("\n✅ SUCCESS! MockUSDC minting works perfectly!\n");

  } catch (error) {
    console.error("\n❌ ERROR:", error.message);
    console.error("\nFull error:", error);

    if (error.message.includes("reverted")) {
      console.log("\n💡 The contract reverted. This could mean:");
      console.log("   - Contract is not deployed at this address");
      console.log("   - Contract bytecode doesn't match");
      console.log("   - Function signature mismatch");
    } else if (error.message.includes("nonce")) {
      console.log("\n💡 Nonce issue - try again");
    } else if (error.message.includes("gas")) {
      console.log("\n💡 Gas issue - insufficient funds or gas limit");
    }

    process.exit(1);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
