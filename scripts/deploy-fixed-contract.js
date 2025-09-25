// Deploy the fixed EarnX contract with proper HTS support
import pkg from 'hardhat';
const { ethers } = pkg;

async function main() {
  console.log('🚀 Deploying Fixed EarnX Contract');
  console.log('==================================\n');

  const [deployer] = await ethers.getSigners();
  console.log('👤 Deploying with account:', deployer.address);
  
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log('💰 Account balance:', ethers.formatEther(balance), 'HBAR\n');

  // Mock addresses for dependencies (using existing addresses from testnet)
  const mockHCS = '0xcc4Df62Be7675059997eAC6aA56900674708f9a5'; // Existing HCS verification
  const mockHFS = '0x81b5F85ea76c109243C110acF376670C5a408fF4'; // Existing Hedera verification
  const mockUSDC = '0x058aF11c3593ee587DB6a95b50424811d257ef30'; // Existing price manager
  const mockHCSVerification = '0xcc4Df62Be7675059997eAC6aA56900674708f9a5'; // Existing HCS verification

  console.log('📋 Using mock dependencies:');
  console.log('   HCS:', mockHCS);
  console.log('   HFS:', mockHFS);
  console.log('   USDC:', mockUSDC);
  console.log('   HCS Verification:', mockHCSVerification);
  console.log('');

  try {
    // Deploy the fixed contract
    console.log('📦 Deploying EarnXNativeSimple...');
    const EarnXNativeSimple = await ethers.getContractFactory('EarnXNativeSimple');
    
    const earnxContract = await EarnXNativeSimple.deploy(
      mockHCS,
      mockHFS,
      mockUSDC,
      mockHCSVerification
    );

    console.log('⏳ Waiting for deployment...');
    await earnxContract.waitForDeployment();
    
    const contractAddress = await earnxContract.getAddress();
    console.log('✅ Contract deployed successfully!');
    console.log('📋 Contract address:', contractAddress);
    console.log('🔗 HashScan:', `https://hashscan.io/testnet/contract/${contractAddress}`);

    // Initialize HCS topics first (this should work)
    console.log('\n📝 Step 1: Initializing HCS Topics...');
    try {
      const hcsTx = await earnxContract.initializeHCSTopics({ value: ethers.parseEther('1') });
      console.log('📤 HCS initialization transaction:', hcsTx.hash);
      await hcsTx.wait();
      console.log('✅ HCS topics initialized successfully!');
    } catch (hcsError) {
      console.log('❌ HCS initialization failed:', hcsError.message);
    }

    // Try to initialize native tokens with sufficient HBAR
    console.log('\n📝 Step 2: Initializing Native Tokens...');
    try {
      const tokenTx = await earnxContract.initializeNativeTokens({ value: ethers.parseEther('10') });
      console.log('📤 Token initialization transaction:', tokenTx.hash);
      await tokenTx.wait();
      console.log('✅ Native tokens initialized successfully!');
    } catch (tokenError) {
      console.log('❌ Token initialization failed:', tokenError.message);
      console.log('   This might be due to HTS requirements or insufficient HBAR');
    }

    // Test invoice submission
    console.log('\n🧪 Step 3: Testing Invoice Submission...');
    try {
      const dummyDocs = [
        '0x' + Buffer.from('Invoice Document').toString('hex'),
        '0x' + Buffer.from('Export License').toString('hex'),
        '0x' + Buffer.from('Quality Certificate').toString('hex'),
        '0x' + Buffer.from('Insurance Certificate').toString('hex')
      ];

      const invoiceTx = await earnxContract.submitInvoice(
        ethers.parseUnits('1000', 6), // 1000 USDC
        'COFFEE',
        'NG', // Nigeria
        'KE', // Kenya
        Math.floor(Date.now() / 1000) + 86400, // 1 day from now
        dummyDocs,
        { value: ethers.parseEther('0.1') } // 0.1 HBAR fee
      );

      console.log('📤 Invoice submission transaction:', invoiceTx.hash);
      const invoiceReceipt = await invoiceTx.wait();
      console.log('✅ Invoice submitted successfully!');
      console.log('📋 Gas used:', invoiceReceipt.gasUsed.toString());
      
      // Check invoice counter
      const invoiceCounter = await earnxContract.invoiceCounter();
      console.log('📊 Total invoices:', invoiceCounter.toString());

    } catch (invoiceError) {
      console.log('❌ Invoice submission failed:', invoiceError.message);
    }

    console.log('\n🎉 DEPLOYMENT COMPLETE');
    console.log('======================');
    console.log('📋 New Contract Address:', contractAddress);
    console.log('🔗 HashScan:', `https://hashscan.io/testnet/contract/${contractAddress}`);
    console.log('');
    console.log('💡 Next Steps:');
    console.log('1. Update frontend constants with new contract address');
    console.log('2. Test invoice submission from frontend');
    console.log('3. Verify all functionality works as expected');

    // Save the new address to a file for easy reference
    const fs = await import('fs');
    const newConfig = {
      EARNX_PROTOCOL: contractAddress,
      DEPLOYED_AT: new Date().toISOString(),
      DEPLOYER: deployer.address,
      NETWORK: 'hedera-testnet'
    };
    
    fs.writeFileSync('deployed-contract.json', JSON.stringify(newConfig, null, 2));
    console.log('📄 Contract address saved to deployed-contract.json');

  } catch (error) {
    console.error('💥 Deployment failed:', error);
    process.exit(1);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
