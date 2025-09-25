// Initialize only HCS topics to get basic functionality working
import pkg from 'hardhat';
const { ethers } = pkg;

async function main() {
  console.log('🚀 HCS Topics Initialization');
  console.log('=============================\n');

  const [owner] = await ethers.getSigners();
  const contractAddress = '0x989a165519f1654490F089dB2d06D2921967c68a';
  const EarnXProtocol = await ethers.getContractAt('EarnXNativeSimple', contractAddress);

  console.log('👤 Owner address:', owner.address);
  console.log('💰 Owner balance:', ethers.formatEther(await ethers.provider.getBalance(owner.address)), 'HBAR');
  console.log('📋 Contract address:', contractAddress);

  try {
    console.log('\n📝 Initializing HCS Topics...');
    
    const tx = await EarnXProtocol.initializeHCSTopics();
    console.log('📤 Transaction sent:', tx.hash);
    console.log('⏳ Waiting for confirmation...');
    
    const receipt = await tx.wait();
    console.log('✅ HCS Topics initialized successfully!');
    console.log('📋 Gas used:', receipt.gasUsed.toString());
    console.log('🔗 HashScan:', `https://hashscan.io/testnet/transaction/${tx.hash}`);
    
    // Test if invoice submission works now
    console.log('\n🧪 Testing invoice submission after HCS initialization...');
    
    const dummyDocs = ['0x' + Buffer.from('Test Document').toString('hex')];
    
    try {
      const testTx = await EarnXProtocol.submitInvoice(
        ethers.parseUnits('1000', 6), // 1000 USDC
        'COFFEE',
        'NG', // Nigeria
        'KE', // Kenya
        Math.floor(Date.now() / 1000) + 86400, // 1 day from now
        dummyDocs,
        { value: ethers.parseEther('0.1') } // 0.1 HBAR fee
      );
      
      console.log('📤 Test invoice transaction:', testTx.hash);
      const testReceipt = await testTx.wait();
      console.log('✅ Invoice submission works!');
      console.log('🔗 Test transaction:', `https://hashscan.io/testnet/transaction/${testTx.hash}`);
      
    } catch (testError) {
      console.log('❌ Invoice submission still fails:', testError.message.split('\n')[0]);
    }
    
  } catch (error) {
    if (error.message.includes('already initialized')) {
      console.log('✅ HCS Topics already initialized');
      
      // Still test invoice submission
      console.log('\n🧪 Testing invoice submission...');
      const dummyDocs = ['0x' + Buffer.from('Test Document').toString('hex')];
      
      try {
        const testTx = await EarnXProtocol.submitInvoice(
          ethers.parseUnits('1000', 6),
          'COFFEE',
          'NG',
          'KE',
          Math.floor(Date.now() / 1000) + 86400,
          dummyDocs,
          { value: ethers.parseEther('0.1') }
        );
        
        console.log('📤 Test invoice transaction:', testTx.hash);
        const testReceipt = await testTx.wait();
        console.log('✅ Invoice submission works!');
        
      } catch (testError) {
        console.log('❌ Invoice submission fails:', testError.message.split('\n')[0]);
      }
      
    } else {
      console.error('❌ HCS initialization failed:', error.message);
    }
  }

  console.log('\n💡 NEXT STEPS:');
  console.log('==============');
  console.log('1. If HCS initialization succeeded, try submitting invoices from frontend');
  console.log('2. If invoice submission still fails, the contract may need redeployment');
  console.log('3. Check HashScan links above for transaction details');
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
