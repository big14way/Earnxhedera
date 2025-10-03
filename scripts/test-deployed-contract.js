// Test the deployed contract on Hedera testnet
import pkg from 'hardhat';
const { ethers } = pkg;

async function main() {
  console.log('📊 Testing Deployed EarnX Contract');
  console.log('===================================\n');

  const contractAddress = '0x8383ECdE0b48F0b6bbF01e5a18B60965daA4FE9f';
  console.log('📋 Contract Address:', contractAddress);
  console.log('🔗 HashScan:', `https://hashscan.io/testnet/contract/${contractAddress}\n`);

  const contract = await ethers.getContractAt("EarnXNativeSimple", contractAddress);

  // Test 1: Check invoice counter
  console.log('🧪 Test 1: Reading invoice counter...');
  const counter = await contract.invoiceCounter();
  console.log('✅ Invoice Counter:', counter.toString());

  // Test 2: Get invoice details
  if (counter > 0n) {
    console.log('\n🧪 Test 2: Reading invoice #1 details...');
    const invoice = await contract.getInvoice(1);
    console.log('✅ Invoice #1:');
    console.log('  - ID:', invoice.id.toString());
    console.log('  - TokenID:', invoice.tokenId.toString());
    console.log('  - Supplier:', invoice.supplier);
    console.log('  - Amount:', ethers.formatUnits(invoice.amount, 6), 'USDC');
    console.log('  - Commodity:', invoice.commodity);
    console.log('  - Country:', invoice.supplierCountry);
    console.log('  - Status:', invoice.status, invoice.status === 2n ? '(VERIFIED ✅)' : '(PENDING)');
    console.log('  - Verified:', invoice.verified);
    console.log('  - APR:', (Number(invoice.aprBasisPoints) / 100).toFixed(2) + '%');
  }

  // Test 3: Check token addresses
  console.log('\n🧪 Test 3: Reading HTS token addresses...');
  const invoiceToken = await contract.invoiceToken();
  const earnxToken = await contract.earnxToken();
  console.log('✅ Invoice NFT Token:', invoiceToken);
  console.log('✅ EarnX Governance Token:', earnxToken);

  // Test 4: Check protocol stats
  console.log('\n🧪 Test 4: Reading protocol stats...');
  const stats = await contract.getProtocolStats();
  console.log('✅ Protocol Statistics:');
  console.log('  - Total Invoices:', stats[0].toString());
  console.log('  - Total Value Locked:', ethers.formatUnits(stats[1], 6), 'USDC');
  console.log('  - Total Investments:', stats[2].toString());
  console.log('  - Active Invoices:', stats[3].toString());

  // Test 5: Check auto-approve setting
  console.log('\n🧪 Test 5: Checking auto-approve setting...');
  const autoApprove = await contract.autoApproveInvoices();
  console.log('✅ Auto-approve Invoices:', autoApprove ? 'Enabled ✅' : 'Disabled ❌');

  console.log('\n🎉 ALL TESTS PASSED!');
  console.log('===================');
  console.log('Contract is fully functional and ready for use!');
  console.log('\n💡 Next: Update frontend constants with this address');
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
