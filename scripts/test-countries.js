// Test different country codes to find supported ones
import pkg from 'hardhat';
const { ethers } = pkg;

async function main() {
  console.log('🌍 Testing Country Support');
  console.log('===========================\n');

  const [owner] = await ethers.getSigners();
  const contractAddress = '0x989a165519f1654490F089dB2d06D2921967c68a';
  const EarnXProtocol = await ethers.getContractAt('EarnXNativeSimple', contractAddress);

  // Test different country codes
  const testCountries = [
    'NG', 'KE', 'GH', 'ET', 'ZA', // African countries from frontend
    'US', 'DE', 'GB', 'FR', 'JP', // Major economies
    'NIGERIA', 'KENYA', 'GHANA', 'ETHIOPIA', // Full names
    'Nigeria', 'Kenya', 'Ghana', 'Ethiopia', // Capitalized
    'nigeria', 'kenya', 'ghana', 'ethiopia', // Lowercase
    '1', '2', '3', '4', '5', // Numbers
    '', 'TEST', 'UNKNOWN' // Edge cases
  ];

  console.log('🧪 Testing country codes with submitInvoice...\n');

  for (const country of testCountries) {
    try {
      console.log(`Testing supplier country: "${country}"`);
      
      // Try to call submitInvoice with this country
      const tx = await EarnXProtocol.submitInvoice(
        ethers.parseUnits('1000', 6), // 1000 USDC
        'COFFEE',
        country, // Test this country as supplier
        'DE', // Fixed buyer country
        Math.floor(Date.now() / 1000) + 86400, // 1 day from now
        ['0x1234'], // dummy document
        { value: ethers.parseEther('0.1') } // 0.1 HBAR fee
      );
      
      console.log(`✅ "${country}" - ACCEPTED! Transaction: ${tx.hash}`);
      await tx.wait();
      break; // If one works, we found a pattern
      
    } catch (error) {
      if (error.message.includes('Country not supported')) {
        console.log(`❌ "${country}" - Country not supported`);
      } else if (error.message.includes('circuit breaker')) {
        console.log(`⚠️  "${country}" - Circuit breaker (different issue)`);
      } else {
        console.log(`❓ "${country}" - Other error: ${error.message.split('\n')[0]}`);
      }
    }
  }

  // Test buyer countries too
  console.log('\n🧪 Testing buyer countries...\n');
  
  for (const country of ['US', 'DE', 'GB', 'FR', 'CN', 'JP']) {
    try {
      console.log(`Testing buyer country: "${country}"`);
      
      const tx = await EarnXProtocol.submitInvoice(
        ethers.parseUnits('1000', 6),
        'COFFEE',
        'NG', // Fixed supplier country
        country, // Test this country as buyer
        Math.floor(Date.now() / 1000) + 86400,
        ['0x1234'],
        { value: ethers.parseEther('0.1') }
      );
      
      console.log(`✅ "${country}" - ACCEPTED as buyer! Transaction: ${tx.hash}`);
      await tx.wait();
      break;
      
    } catch (error) {
      if (error.message.includes('Country not supported')) {
        console.log(`❌ "${country}" - Country not supported as buyer`);
      } else {
        console.log(`❓ "${country}" - Other error: ${error.message.split('\n')[0]}`);
      }
    }
  }

  console.log('\n💡 RECOMMENDATIONS:');
  console.log('===================');
  console.log('1. Check the contract source code for supported country list');
  console.log('2. The contract may use different country codes than ISO 2-letter codes');
  console.log('3. Consider updating the frontend country list to match contract requirements');
  console.log('4. The contract may need to be updated to support more countries');
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
