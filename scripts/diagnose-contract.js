// Diagnose contract issues and find workarounds
import pkg from 'hardhat';
const { ethers } = pkg;

async function main() {
  console.log('🔍 EarnX Protocol Diagnosis');
  console.log('============================\n');

  const [owner] = await ethers.getSigners();
  console.log('👤 Owner:', owner.address);

  const contractAddress = '0x989a165519f1654490F089dB2d06D2921967c68a';
  const EarnXProtocol = await ethers.getContractAt('EarnXNativeSimple', contractAddress);

  try {
    // Test 1: Check if we can bypass initialization by testing submitInvoice directly
    console.log('🧪 Test 1: Direct submitInvoice call (will fail but shows error)');
    try {
      // This will fail but give us the exact error
      const tx = await EarnXProtocol.submitInvoice(
        ethers.parseUnits('1000', 6), // 1000 USDC
        'TEST_COMMODITY',
        'TEST_SUPPLIER',
        'TEST_BUYER', 
        Math.floor(Date.now() / 1000) + 86400, // 1 day from now
        ['0x1234'], // dummy document
        { value: ethers.parseEther('0.1') } // 0.1 HBAR fee
      );
      console.log('❌ Unexpected: Transaction succeeded');
    } catch (error) {
      console.log('✅ Expected error:', error.message);
      
      if (error.message.includes('circuit breaker')) {
        console.log('💡 Confirmed: Circuit breaker is the issue');
      } else if (error.message.includes('not initialized')) {
        console.log('💡 Confirmed: Initialization required');
      } else {
        console.log('💡 Different error - may be solvable');
      }
    }

    // Test 2: Check what functions are available without initialization
    console.log('\n🧪 Test 2: Available functions without initialization');
    
    try {
      const owner = await EarnXProtocol.owner();
      console.log('✅ owner():', owner);
    } catch (e) {
      console.log('❌ owner() failed:', e.message);
    }

    try {
      const paused = await EarnXProtocol.paused();
      console.log('✅ paused():', paused);
    } catch (e) {
      console.log('❌ paused() failed:', e.message);
    }

    try {
      const stats = await EarnXProtocol.getProtocolStats();
      console.log('✅ getProtocolStats():', stats.map(s => s.toString()));
    } catch (e) {
      console.log('❌ getProtocolStats() failed:', e.message);
    }

    // Test 3: Try alternative initialization approach
    console.log('\n🧪 Test 3: Alternative approaches');
    
    // Check if there's a simpler initialization function
    try {
      // Some contracts have a simple initialize() function
      const tx = await EarnXProtocol.initialize();
      console.log('✅ Simple initialize() worked:', tx.hash);
      await tx.wait();
    } catch (e) {
      console.log('❌ Simple initialize() not available:', e.message);
    }

    // Test 4: Check if we can enable the protocol without full initialization
    console.log('\n🧪 Test 4: Emergency workarounds');
    
    try {
      // Try to unpause if paused
      const tx = await EarnXProtocol.unpause();
      console.log('✅ Unpause worked:', tx.hash);
      await tx.wait();
    } catch (e) {
      console.log('❌ Unpause failed:', e.message);
    }

    // Final recommendation
    console.log('\n💡 RECOMMENDATIONS:');
    console.log('===================');
    console.log('Based on the diagnosis above:');
    console.log('1. If "circuit breaker" error persists, the contract may need redeployment');
    console.log('2. If initialization fails due to HTS issues, we may need to modify the contract');
    console.log('3. Consider deploying a simpler version without HTS integration for testing');
    console.log('4. The contract may be designed for a different network configuration');

  } catch (error) {
    console.error('❌ Diagnosis failed:', error.message);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
