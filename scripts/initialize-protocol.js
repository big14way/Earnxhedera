// One-time protocol initialization script
// Run this once as the contract owner to enable invoice submissions

import pkg from 'hardhat';
const { ethers } = pkg;

async function main() {
  console.log('🚀 EarnX Protocol Initialization');
  console.log('=================================\n');

  // Get the contract owner (deployer)
  const [owner] = await ethers.getSigners();
  console.log('👤 Owner address:', owner.address);
  console.log('💰 Owner balance:', ethers.formatEther(await owner.provider.getBalance(owner.address)), 'HBAR\n');

  // Get the deployed contract
  const contractAddress = '0x989a165519f1654490F089dB2d06D2921967c68a';
  const EarnXProtocol = await ethers.getContractAt('EarnXNativeSimple', contractAddress);
  
  console.log('📋 Contract address:', contractAddress);
  console.log('🔗 HashScan:', `https://hashscan.io/testnet/contract/${contractAddress}\n`);

  try {
    // Check current owner
    const currentOwner = await EarnXProtocol.owner();
    console.log('🔍 Current contract owner:', currentOwner);
    
    if (currentOwner.toLowerCase() !== owner.address.toLowerCase()) {
      console.log('❌ ERROR: You are not the contract owner!');
      console.log('💡 Only the contract owner can initialize the protocol.');
      return;
    }

    console.log('✅ Owner verification passed\n');

    // Step 1: Initialize Native Tokens
    console.log('📝 Step 1: Initializing Native Tokens...');
    try {
      const tx1 = await EarnXProtocol.initializeNativeTokens();
      console.log('⏳ Transaction sent:', tx1.hash);
      await tx1.wait();
      console.log('✅ Native tokens initialized successfully\n');
    } catch (error) {
      if (error.message.includes('already initialized')) {
        console.log('ℹ️  Native tokens already initialized\n');
      } else {
        console.log('❌ Native tokens initialization failed:', error.message);
        throw error;
      }
    }

    // Step 2: Initialize HCS Topics
    console.log('📝 Step 2: Initializing HCS Topics...');
    try {
      const tx2 = await EarnXProtocol.initializeHCSTopics();
      console.log('⏳ Transaction sent:', tx2.hash);
      await tx2.wait();
      console.log('✅ HCS topics initialized successfully\n');
    } catch (error) {
      if (error.message.includes('already initialized')) {
        console.log('ℹ️  HCS topics already initialized\n');
      } else {
        console.log('❌ HCS topics initialization failed:', error.message);
        throw error;
      }
    }

    // Step 3: Verify Protocol Status
    console.log('📊 Step 3: Verifying Protocol Status...');
    const stats = await EarnXProtocol.getProtocolStats();
    console.log('✅ Protocol stats accessible:');
    console.log('   - Total Invoices:', stats[0].toString());
    console.log('   - Total Value Locked:', ethers.formatUnits(stats[1], 6), 'USDC');
    console.log('   - Total Investments:', ethers.formatUnits(stats[2], 6), 'USDC');
    console.log('   - Active Invoices:', stats[3].toString());

    console.log('\n🎉 INITIALIZATION COMPLETE!');
    console.log('============================');
    console.log('✅ The EarnX Protocol is now ready for use');
    console.log('✅ Invoice submissions should work without "circuit breaker" errors');
    console.log('✅ Users can now submit invoices through the frontend');
    console.log('\n🔗 Test the frontend at: http://localhost:3000');

  } catch (error) {
    console.error('\n❌ INITIALIZATION FAILED:', error.message);
    console.log('\n💡 Troubleshooting:');
    console.log('1. Ensure you have enough HBAR for gas fees');
    console.log('2. Verify you are the contract owner');
    console.log('3. Check network connection to Hedera Testnet');
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
