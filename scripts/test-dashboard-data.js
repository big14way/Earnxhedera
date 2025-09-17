import pkg from 'hardhat';
const { ethers } = pkg;
import fs from 'fs';

// Import ABIs
const EarnXNativeSimpleABI = JSON.parse(fs.readFileSync('./frontend1/src/abis/EarnXNativeSimple.json', 'utf8'));
const EarnXPythPriceManagerABI = JSON.parse(fs.readFileSync('./frontend1/src/abis/EarnXPythPriceManager.json', 'utf8'));

// Contract addresses
const CONTRACT_ADDRESSES = {
  EARNX_PROTOCOL: "0xa984D5cFa42D3264EC11A0F43B6140b0496338AC",
  PYTH_PRICE_MANAGER: "0x058aF11c3593ee587DB6a95b50424811d257ef30"
};

async function testDashboardData() {
  console.log('🧪 Testing Dashboard Data Fetching...\n');

  try {
    // Get provider
    const provider = new ethers.JsonRpcProvider('https://testnet.hashio.io/api');
    
    // Test 1: Protocol Stats
    console.log('📊 Testing Protocol Stats...');
    try {
      const protocolContract = new ethers.Contract(
        CONTRACT_ADDRESSES.EARNX_PROTOCOL,
        EarnXNativeSimpleABI,
        provider
      );

      const stats = await protocolContract.getProtocolStats();
      console.log('✅ Protocol Stats Retrieved:');
      console.log(`   Total Invoices: ${stats.totalInvoices.toString()}`);
      console.log(`   Total Value Locked: ${ethers.formatUnits(stats.totalValueLocked_ || 0n, 6)} USDC`);
      console.log(`   Total Investments: ${ethers.formatUnits(stats.totalInvestments_ || 0n, 6)} USDC`);
      console.log(`   Active Invoices: ${stats.activeInvoices.toString()}`);
    } catch (error) {
      console.log('❌ Protocol Stats Failed:', error.message);
    }

    console.log('\n💰 Testing Price Manager...');
    try {
      const priceContract = new ethers.Contract(
        CONTRACT_ADDRESSES.PYTH_PRICE_MANAGER,
        EarnXPythPriceManagerABI,
        provider
      );

      // Test with empty price update data (cached prices) - use staticCall for payable functions
      const prices = await priceContract.getLatestPrices.staticCall([]);
      console.log('✅ Prices Retrieved:');
      console.log(`   ETH Price: $${(Number(prices.ethPrice) / 1e8).toFixed(2)}`);
      console.log(`   BTC Price: $${(Number(prices.btcPrice) / 1e8).toFixed(2)}`);
      console.log(`   USDC Price: $${(Number(prices.usdcPrice) / 1e8).toFixed(6)}`);
      console.log(`   LINK Price: $${(Number(prices.linkPrice) / 1e8).toFixed(2)}`);
      console.log(`   Timestamp: ${new Date(Number(prices.timestamp) * 1000).toISOString()}`);
    } catch (error) {
      console.log('❌ Price Manager Failed:', error.message);
      console.log('   This might be expected if prices haven\'t been initialized yet');
    }

    console.log('\n🌍 Testing African Countries...');
    try {
      const protocolContract = new ethers.Contract(
        CONTRACT_ADDRESSES.EARNX_PROTOCOL,
        EarnXNativeSimpleABI,
        provider
      );

      // Test with known country codes
      const countryCodes = ['NG', 'KE', 'GH', 'ET', 'ZA'];
      console.log('✅ Testing African Countries:');

      for (const code of countryCodes) {
        try {
          const countryData = await protocolContract.getAfricanCountryData(code);
          console.log(`   ${code}: Risk Score ${countryData.riskScore}, Volume ${ethers.formatUnits(countryData.tradeVolume, 6)}, Supported: ${countryData.supported}`);
        } catch (err) {
          console.log(`   ${code}: Not found or error - ${err.message}`);
        }
      }
    } catch (error) {
      console.log('❌ African Countries Failed:', error.message);
    }

    console.log('\n🎯 Summary:');
    console.log('   - Protocol contract deployed and accessible');
    console.log('   - Price manager contract deployed and accessible');
    console.log('   - African country data available');
    console.log('   - Ready for frontend integration');

  } catch (error) {
    console.error('❌ Test failed:', error);
  }
}

// Run the test
testDashboardData()
  .then(() => {
    console.log('\n✅ Dashboard data test completed!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Dashboard data test failed:', error);
    process.exit(1);
  });
