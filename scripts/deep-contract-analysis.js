// Deep analysis of contract state and requirements
import pkg from 'hardhat';
const { ethers } = pkg;

async function main() {
  console.log('🔍 Deep Contract Analysis');
  console.log('==========================\n');

  const [owner] = await ethers.getSigners();
  const contractAddress = '0x989a165519f1654490F089dB2d06D2921967c68a';
  const EarnXProtocol = await ethers.getContractAt('EarnXNativeSimple', contractAddress);

  console.log('📋 Contract Address:', contractAddress);
  console.log('👤 Caller Address:', owner.address);
  console.log('💰 Caller Balance:', ethers.formatEther(await ethers.provider.getBalance(owner.address)), 'HBAR\n');

  // Test all contract view functions to understand state
  console.log('🔍 Testing Contract View Functions:');
  console.log('===================================\n');

  const viewFunctions = [
    'owner',
    'paused',
    'initialized',
    'totalInvoices',
    'invoiceCounter',
    'getInvoiceCount',
    'protocolFee',
    'minimumAmount',
    'maxDocuments',
    'supportedCountries',
    'isCountrySupported'
  ];

  for (const funcName of viewFunctions) {
    try {
      if (funcName === 'isCountrySupported') {
        // Test specific countries
        const countries = ['NG', 'KE', 'GH', 'ET', 'US'];
        for (const country of countries) {
          try {
            const result = await EarnXProtocol[funcName](country);
            console.log(`✅ ${funcName}("${country}"):`, result);
          } catch (error) {
            console.log(`❌ ${funcName}("${country}"): Function not found or error`);
          }
        }
      } else {
        const result = await EarnXProtocol[funcName]();
        console.log(`✅ ${funcName}():`, result.toString());
      }
    } catch (error) {
      console.log(`❌ ${funcName}(): Function not found or error`);
    }
  }

  console.log('\n🧪 Testing Contract Requirements:');
  console.log('=================================\n');

  // Test different parameter combinations to find what works
  const testParams = [
    {
      name: 'Minimum viable parameters',
      amount: ethers.parseUnits('1', 6), // 1 USDC
      commodity: 'TEST',
      supplier: 'NG',
      buyer: 'KE',
      dueDate: Math.floor(Date.now() / 1000) + 86400,
      docs: ['0x1234'],
      value: ethers.parseEther('0.01') // 0.01 HBAR
    },
    {
      name: 'Higher amount',
      amount: ethers.parseUnits('1000', 6), // 1000 USDC
      commodity: 'COFFEE',
      supplier: 'NG',
      buyer: 'KE',
      dueDate: Math.floor(Date.now() / 1000) + 86400,
      docs: ['0x1234'],
      value: ethers.parseEther('0.1') // 0.1 HBAR
    },
    {
      name: 'Multiple documents',
      amount: ethers.parseUnits('1000', 6),
      commodity: 'COFFEE',
      supplier: 'NG',
      buyer: 'KE',
      dueDate: Math.floor(Date.now() / 1000) + 86400,
      docs: ['0x1234', '0x5678', '0x9abc', '0xdef0'],
      value: ethers.parseEther('0.1')
    },
    {
      name: 'No payment',
      amount: ethers.parseUnits('1000', 6),
      commodity: 'COFFEE',
      supplier: 'NG',
      buyer: 'KE',
      dueDate: Math.floor(Date.now() / 1000) + 86400,
      docs: ['0x1234'],
      value: ethers.parseEther('0') // No payment
    }
  ];

  for (const params of testParams) {
    console.log(`🧪 Testing: ${params.name}`);
    try {
      // Try to estimate gas first
      const gasEstimate = await EarnXProtocol.submitInvoice.estimateGas(
        params.amount,
        params.commodity,
        params.supplier,
        params.buyer,
        params.dueDate,
        params.docs,
        { value: params.value }
      );
      console.log(`   ✅ Gas estimate: ${gasEstimate.toString()}`);
      
      // If gas estimation succeeds, the transaction should work
      console.log(`   ✅ Transaction should succeed with these parameters`);
      
    } catch (error) {
      console.log(`   ❌ Failed: ${error.message.split('\n')[0]}`);
      
      if (error.message.includes('Country not supported')) {
        console.log(`   → Country validation issue`);
      } else if (error.message.includes('insufficient funds')) {
        console.log(`   → Payment amount issue`);
      } else if (error.message.includes('paused')) {
        console.log(`   → Contract is paused`);
      } else if (error.message.includes('initialized')) {
        console.log(`   → Contract not initialized`);
      } else if (error.message.includes('amount')) {
        console.log(`   → Amount validation issue`);
      }
    }
    console.log('');
  }

  // Check if contract needs initialization
  console.log('🔧 Checking Initialization Status:');
  console.log('==================================\n');

  try {
    const initFunctions = [
      'initializeNativeTokens',
      'initializeHCSTopics',
      'initialize'
    ];

    for (const funcName of initFunctions) {
      try {
        console.log(`🧪 Testing ${funcName}...`);
        const gasEstimate = await EarnXProtocol[funcName].estimateGas();
        console.log(`   ✅ ${funcName} can be called (gas: ${gasEstimate.toString()})`);
      } catch (error) {
        if (error.message.includes('already initialized')) {
          console.log(`   ✅ ${funcName}: Already initialized`);
        } else if (error.message.includes('Ownable: caller is not the owner')) {
          console.log(`   ⚠️ ${funcName}: Only owner can call`);
        } else {
          console.log(`   ❌ ${funcName}: ${error.message.split('\n')[0]}`);
        }
      }
    }
  } catch (error) {
    console.log('❌ Error checking initialization:', error.message);
  }

  console.log('\n💡 ANALYSIS COMPLETE');
  console.log('====================');
  console.log('Check the results above to identify the specific issue preventing invoice submission.');
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
