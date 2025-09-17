import fetch from 'node-fetch';

async function testPythLivePrices() {
  console.log('🔍 Testing Pyth Network Live Prices...\n');

  try {
    // Pyth price feed IDs for major cryptocurrencies
    const priceIds = [
      '0xff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace', // ETH/USD
      '0xe62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43', // BTC/USD
      '0xeaa020c61cc479712813461ce153894a96a6c00b21ed0cfc2798d1f9a9e9c94a', // USDC/USD
      '0x8ac0c70fff57e9aefdf5edf44b51d62c2d433653cbb2cf5cc06bb115af04d221'  // LINK/USD
    ];

    const url = `https://hermes.pyth.network/api/latest_price_feeds?ids[]=${priceIds.join('&ids[]=')}`;
    console.log('📡 Fetching from:', url.substring(0, 100) + '...\n');

    const response = await fetch(url);
    
    if (!response.ok) {
      throw new Error(`Hermes API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    console.log('✅ API Response received, processing prices...\n');

    if (!data || !Array.isArray(data)) {
      throw new Error('Invalid response format from Pyth API');
    }

    // Process the price data
    const prices = {};
    const symbols = ['ETH', 'BTC', 'USDC', 'LINK'];
    
    console.log('📊 Live Prices from Pyth Network:');
    console.log('=' .repeat(50));

    data.forEach((feed, index) => {
      if (feed && feed.price && symbols[index]) {
        const symbol = symbols[index];
        const rawPrice = parseFloat(feed.price.price);
        const expo = feed.price.expo;
        const price = rawPrice * Math.pow(10, expo);
        
        prices[symbol] = price.toFixed(symbol === 'USDC' ? 6 : 2);
        
        console.log(`${symbol}/USD: $${prices[symbol]}`);
        console.log(`  Raw: ${rawPrice}, Expo: ${expo}`);
        console.log(`  Confidence: ${feed.price.conf ? (parseFloat(feed.price.conf) * Math.pow(10, expo)).toFixed(4) : 'N/A'}`);
        console.log(`  Publish Time: ${new Date(feed.price.publish_time * 1000).toISOString()}`);
        console.log('');
      }
    });

    console.log('🎯 Final Price Object:');
    console.log(JSON.stringify({
      ETH: prices.ETH || '0',
      BTC: prices.BTC || '0', 
      USDC: prices.USDC || '0',
      LINK: prices.LINK || '0',
      lastUpdated: new Date().toISOString(),
      source: 'pyth-live'
    }, null, 2));

    console.log('\n✅ Live price fetching test completed successfully!');
    
  } catch (error) {
    console.error('❌ Failed to fetch live prices from Pyth:', error.message);
    console.error('Full error:', error);
  }
}

// Run the test
testPythLivePrices();
