// Deploy the fixed EarnX contract with proper HTS support
import pkg from 'hardhat';
const { ethers } = pkg;
import fs from 'fs';
import path from 'path';

const HEDERA_MIN_GAS_PRICE = 410000000000n;

async function main() {
  console.log('🚀 Deploying Fixed EarnX Contract');
  console.log('==================================\n');

  const [deployer] = await ethers.getSigners();
  console.log('👤 Deploying with account:', deployer.address);
  
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log('💰 Account balance:', ethers.formatEther(balance), 'HBAR\n');

  const deploymentPath = path.join(process.cwd(), 'deployments', 'latest-hedera-testnet.json');
  if (!fs.existsSync(deploymentPath)) {
    throw new Error('Deployment data not found at deployments/latest-hedera-testnet.json');
  }

  const deploymentData = JSON.parse(fs.readFileSync(deploymentPath, 'utf8'));

  // Deploy or reuse MockHTS
  let mockHTS = deploymentData.contracts?.MockHederaTokenService;

  if (!mockHTS) {
    console.log('📦 Deploying MockHederaTokenService (HTS)...');
    const MockHTS = await ethers.getContractFactory('MockHederaTokenService');
    const mockHTSContract = await MockHTS.deploy({ gasPrice: HEDERA_MIN_GAS_PRICE });
    await mockHTSContract.waitForDeployment();
    mockHTS = await mockHTSContract.getAddress();
    console.log('✅ MockHTS deployed:', mockHTS);
    deploymentData.contracts.MockHederaTokenService = mockHTS;
  }

  const mockHCS = deploymentData.contracts?.MockHederaConsensusService;
  const mockHFS = deploymentData.contracts?.MockHederaFileService;
  const mockUSDC = deploymentData.contracts?.MockUSDC;
  const mockHCSVerification = deploymentData.contracts?.EarnXHCSVerification;

  if (!mockHCS || !mockHFS || !mockUSDC || !mockHCSVerification) {
    throw new Error('Missing dependency addresses in deployment data. Please ensure HCS, HFS, MockUSDC, and EarnXHCSVerification are deployed.');
  }

  console.log('📋 Using mock dependencies:');
  console.log('   HTS:', mockHTS);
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
      mockHTS,
      mockHCS,
      mockHFS,
      mockUSDC,
      mockHCSVerification,
      { gasPrice: HEDERA_MIN_GAS_PRICE }
    );

    console.log('⏳ Waiting for deployment...');
    await earnxContract.waitForDeployment();
    
    const contractAddress = await earnxContract.getAddress();
    console.log('✅ Contract deployed successfully!');
    console.log('📋 Contract address:', contractAddress);
    console.log('🔗 HashScan:', `https://hashscan.io/testnet/contract/${contractAddress}`);

    console.log('\n⚙️ Configuring EarnX contract settings...');
    const autoApproveTx = await earnxContract.setAutoApproveInvoices(true, { gasPrice: HEDERA_MIN_GAS_PRICE });
    console.log('📤 Auto-approve transaction:', autoApproveTx.hash);
    await autoApproveTx.wait();
    console.log('   ➤ Auto-approve invoices enabled');

    // Initialize HCS topics first (this should work)
    console.log('\n📝 Step 1: Initializing HCS Topics...');
    try {
      const hcsTx = await earnxContract.initializeHCSTopics({ value: ethers.parseEther('1'), gasPrice: HEDERA_MIN_GAS_PRICE });
      console.log('📤 HCS initialization transaction:', hcsTx.hash);
      await hcsTx.wait();
      console.log('✅ HCS topics initialized successfully!');
    } catch (hcsError) {
      console.log('❌ HCS initialization failed:', hcsError.message);
    }

    // Try to initialize native tokens with sufficient HBAR
    console.log('\n📝 Step 2: Initializing Native Tokens...');
    try {
      const tokenTx = await earnxContract.initializeNativeTokens({ value: ethers.parseEther('10'), gasPrice: HEDERA_MIN_GAS_PRICE });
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
        { value: ethers.parseEther('0.1'), gasPrice: HEDERA_MIN_GAS_PRICE } // 0.1 HBAR fee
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
    const newConfig = {
      EARNX_PROTOCOL: contractAddress,
      DEPLOYED_AT: new Date().toISOString(),
      DEPLOYER: deployer.address,
      NETWORK: 'hedera-testnet'
    };
    
    fs.writeFileSync('deployed-contract.json', JSON.stringify(newConfig, null, 2));
    console.log('📄 Contract address saved to deployed-contract.json');

    deploymentData.contracts.EarnXNativeSimple = contractAddress;
    deploymentData.hcsConfig = {
      ...deploymentData.hcsConfig,
      protocolContract: contractAddress
    };
    deploymentData.lastUpdated = new Date().toISOString();
    fs.writeFileSync(deploymentPath, JSON.stringify(deploymentData, null, 2));
    console.log('💾 Deployment data updated');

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
