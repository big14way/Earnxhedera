// Deploy EarnX with REAL Hedera Native Services (HTS/HCS/HFS precompiles)
import pkg from 'hardhat';
const { ethers } = pkg;
import fs from 'fs';
import path from 'path';

const HEDERA_MIN_GAS_PRICE = 410000000000n;

// REAL Hedera Precompile Addresses (Testnet & Mainnet)
const HEDERA_PRECOMPILES = {
  HTS: '0x0000000000000000000000000000000000000167', // HederaTokenService
  HCS: '0x0000000000000000000000000000000000000169', // Consensus Service (placeholder)
  HFS: '0x000000000000000000000000000000000000016B', // File Service (placeholder)
};

async function main() {
  console.log('🚀 Deploying EarnX with REAL Hedera Native Services');
  console.log('=====================================================\n');

  const [deployer] = await ethers.getSigners();
  console.log('👤 Deploying with account:', deployer.address);

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log('💰 Account balance:', ethers.formatEther(balance), 'HBAR');

  if (balance < ethers.parseEther('100')) {
    console.error('❌ Insufficient balance! Need at least 100 HBAR for deployment + initialization');
    console.error('   Current balance:', ethers.formatEther(balance), 'HBAR');
    process.exit(1);
  }

  const deploymentPath = path.join(process.cwd(), 'deployments', 'latest-hedera-testnet.json');
  const deploymentData = fs.existsSync(deploymentPath)
    ? JSON.parse(fs.readFileSync(deploymentPath, 'utf8'))
    : { network: 'hedera-testnet', chainId: 296, contracts: {} };

  // We still need mock HCS and HFS since real ones don't exist yet
  let mockHCS = deploymentData.contracts?.MockHederaConsensusService;
  let mockHFS = deploymentData.contracts?.MockHederaFileService;
  const mockUSDC = deploymentData.contracts?.MockUSDC;
  const hcsVerification = deploymentData.contracts?.EarnXHCSVerification;

  if (!mockHCS || !mockHFS) {
    console.error('❌ Missing HCS/HFS mock contracts. Please run deployment first.');
    process.exit(1);
  }

  if (!mockUSDC || !hcsVerification) {
    console.error('❌ Missing MockUSDC or HCSVerification contracts.');
    process.exit(1);
  }

  console.log('\n📋 Using Services:');
  console.log('   HTS: 0x167 (REAL Hedera Token Service)');
  console.log('   HCS:', mockHCS, '(Mock - for HCS topics)');
  console.log('   HFS:', mockHFS, '(Mock)');
  console.log('   USDC:', mockUSDC);
  console.log('   HCS Verification:', hcsVerification);
  console.log('');

  try {
    // Deploy EarnXNativeSimple with REAL HTS
    console.log('📦 Deploying EarnXNativeSimple with REAL HTS...');
    const EarnXNativeSimple = await ethers.getContractFactory('EarnXNativeSimple');

    const earnxContract = await EarnXNativeSimple.deploy(
      HEDERA_PRECOMPILES.HTS,  // ✅ REAL HTS precompile
      mockHCS,
      mockHFS,
      mockUSDC,
      hcsVerification,
      {
        gasPrice: HEDERA_MIN_GAS_PRICE,
        gasLimit: 10000000,  // Increased gas limit
        value: 0  // No value needed for constructor
      }
    );

    console.log('⏳ Waiting for deployment...');
    await earnxContract.waitForDeployment();

    const contractAddress = await earnxContract.getAddress();
    console.log('✅ Contract deployed successfully!');
    console.log('📋 Contract address:', contractAddress);
    console.log('🔗 HashScan:', `https://hashscan.io/testnet/contract/${contractAddress}`);

    // Update deployment data
    deploymentData.contracts.EarnXNativeSimple = contractAddress;
    deploymentData.lastUpdated = new Date().toISOString();
    deploymentData.deployer = deployer.address;

    console.log('\n⚙️ Configuring contract settings...');
    const autoApproveTx = await earnxContract.setAutoApproveInvoices(true, {
      gasPrice: HEDERA_MIN_GAS_PRICE
    });
    console.log('📤 Auto-approve transaction:', autoApproveTx.hash);
    await autoApproveTx.wait();
    console.log('✅ Auto-approve invoices enabled');

    // Initialize HCS topics
    console.log('\n📝 Step 1: Initializing HCS Topics...');
    try {
      const hcsTx = await earnxContract.initializeHCSTopics({
        value: ethers.parseEther('5'),
        gasPrice: HEDERA_MIN_GAS_PRICE,
        gasLimit: 1000000
      });
      console.log('📤 HCS initialization transaction:', hcsTx.hash);
      const hcsReceipt = await hcsTx.wait();
      console.log('✅ HCS topics initialized! Gas used:', hcsReceipt.gasUsed.toString());
    } catch (hcsError) {
      console.error('❌ HCS initialization failed:', hcsError.message);
    }

    // Initialize native tokens with REAL HTS
    console.log('\n📝 Step 2: Initializing Native Tokens with REAL HTS...');
    console.log('⏳ This will create real HTS tokens on Hedera...');
    try {
      const tokenTx = await earnxContract.initializeNativeTokens({
        value: ethers.parseEther('20'),  // 20 HBAR for token creation
        gasPrice: HEDERA_MIN_GAS_PRICE,
        gasLimit: 3000000
      });
      console.log('📤 Token initialization transaction:', tokenTx.hash);
      console.log('🔗 HashScan:', `https://hashscan.io/testnet/transaction/${tokenTx.hash}`);

      const tokenReceipt = await tokenTx.wait();
      console.log('✅ Native tokens initialized! Gas used:', tokenReceipt.gasUsed.toString());

      // Get token addresses
      const invoiceToken = await earnxContract.invoiceToken();
      const earnxToken = await earnxContract.earnxToken();

      console.log('\n🎉 SUCCESS! Real HTS Tokens Created:');
      console.log('   Invoice NFT:', invoiceToken);
      console.log('   EarnX Token:', earnxToken);
      console.log('\n🔍 View on HashScan:');
      console.log(`   Invoice NFTs: https://hashscan.io/testnet/token/${invoiceToken}`);
      console.log(`   EarnX Token: https://hashscan.io/testnet/token/${earnxToken}`);

    } catch (tokenError) {
      console.error('❌ Token initialization failed:', tokenError.message);
      if (tokenError.error) {
        console.error('   Details:', tokenError.error.message || tokenError.error);
      }
    }

    // Save deployment data
    fs.writeFileSync(deploymentPath, JSON.stringify(deploymentData, null, 2));
    console.log('\n💾 Deployment data saved to:', deploymentPath);

    console.log('\n✅ Deployment Complete!');
    console.log('\n📋 Next Steps:');
    console.log('   1. Update frontend CONTRACT_ADDRESSES.EARNX_PROTOCOL to:', contractAddress);
    console.log('   2. Submit an invoice through the UI');
    console.log('   3. NFT will be minted on REAL Hedera Token Service!');
    console.log('   4. Check NFT gallery and HashScan\n');

  } catch (error) {
    console.error('\n❌ Deployment failed:', error);
    if (error.error) {
      console.error('   Error details:', error.error.message || error.error);
    }
    process.exit(1);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('\n💥 Fatal Error:', error);
    process.exit(1);
  });

export default main;
