// Test invoice submission with supported countries
import pkg from 'hardhat';
const { ethers } = pkg;

async function main() {
  console.log('🧪 Testing Invoice Submission');
  console.log('==============================\n');

  const [owner] = await ethers.getSigners();
  console.log('👤 Using account:', owner.address);
  
  const balance = await ethers.provider.getBalance(owner.address);
  console.log('💰 Account balance:', ethers.formatEther(balance), 'HBAR\n');

  const contractAddress = '0x989a165519f1654490F089dB2d06D2921967c68a';
  const EarnXProtocol = await ethers.getContractAt('EarnXNativeSimple', contractAddress);

  // Test with supported countries: NG, KE, GH
  const testCases = [
    { supplier: 'NG', buyer: 'KE', description: 'Nigeria → Kenya' },
    { supplier: 'KE', buyer: 'GH', description: 'Kenya → Ghana' },
    { supplier: 'GH', buyer: 'NG', description: 'Ghana → Nigeria' }
  ];

  for (const testCase of testCases) {
    console.log(`🧪 Testing: ${testCase.description}`);
    
    try {
      // Create dummy documents
      const dummyDocs = [
        '0x' + Buffer.from('Invoice Document').toString('hex'),
        '0x' + Buffer.from('Export License').toString('hex'),
        '0x' + Buffer.from('Quality Certificate').toString('hex'),
        '0x' + Buffer.from('Insurance Certificate').toString('hex')
      ];

      console.log('📋 Submitting invoice...');
      const tx = await EarnXProtocol.submitInvoice(
        ethers.parseUnits('1000', 6), // 1000 USDC
        'COFFEE',
        testCase.supplier,
        testCase.buyer,
        Math.floor(Date.now() / 1000) + 86400, // 1 day from now
        dummyDocs,
        { value: ethers.parseEther('0.1') } // 0.1 HBAR fee
      );
      
      console.log('📤 Transaction sent:', tx.hash);
      console.log('⏳ Waiting for confirmation...');
      
      const receipt = await tx.wait();
      console.log('✅ Transaction confirmed!');
      console.log('📋 Gas used:', receipt.gasUsed.toString());
      console.log('📋 Status:', receipt.status === 1 ? 'SUCCESS' : 'FAILED');
      
      if (receipt.logs && receipt.logs.length > 0) {
        console.log('📄 Events emitted:', receipt.logs.length);
        receipt.logs.forEach((log, index) => {
          console.log(`   Event ${index + 1}:`, log.topics[0]);
        });
      }
      
      console.log('🔗 HashScan URL:', `https://hashscan.io/testnet/transaction/${tx.hash}`);
      console.log('✅ SUCCESS: Invoice submitted successfully!\n');
      
      // Only test one successful case to avoid spam
      break;
      
    } catch (error) {
      console.error('❌ FAILED:', error.message);
      
      if (error.message.includes('Country not supported')) {
        console.log('   → Country validation failed');
      } else if (error.message.includes('insufficient funds')) {
        console.log('   → Insufficient HBAR balance');
      } else if (error.message.includes('revert')) {
        console.log('   → Transaction reverted');
      }
      console.log('');
    }
  }

  // Test reading contract state
  console.log('📊 Reading contract state...');
  try {
    // Try to read total invoices or other state
    const totalInvoices = await EarnXProtocol.totalInvoices();
    console.log('📈 Total invoices:', totalInvoices.toString());
  } catch (error) {
    console.log('⚠️ Could not read total invoices:', error.message);
  }

  console.log('\n🎯 RECOMMENDATIONS:');
  console.log('===================');
  console.log('1. Use supported countries: NG (Nigeria), KE (Kenya), GH (Ghana)');
  console.log('2. Ensure wallet has sufficient HBAR balance (>0.1 HBAR)');
  console.log('3. Check HashScan URL for transaction details');
  console.log('4. Monitor contract events for invoice creation');
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
