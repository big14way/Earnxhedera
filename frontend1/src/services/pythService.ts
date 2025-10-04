import { PYTH_CONFIG } from '../config/constants';

/**
 * @title Pyth Network Service
 * @dev Professional service for interacting with Pyth Network price feeds
 * @notice Handles price updates, caching, and error recovery
 */

export interface PythPriceData {
  id: string;
  price: {
    price: string;
    conf: string;
    expo: number;
    publish_time: number;
  };
  ema_price: {
    price: string;
    conf: string;
    expo: number;
    publish_time: number;
  };
}

export interface PythPriceUpdate {
  binary: {
    encoding: string;
    data: string[];
  };
  parsed?: PythPriceData[];
}

export interface FormattedPrice {
  symbol: string;
  price: number;
  confidence: number;
  publishTime: number;
  isStale: boolean;
}

class PythService {
  private cache: Map<string, { data: FormattedPrice; timestamp: number }> = new Map();
  private readonly CACHE_DURATION = 30000; // 30 seconds

  /**
   * Get latest price update data from Pyth Hermes API
   * @param priceIds Array of price feed IDs
   * @returns Price update data for smart contract
   */
  async getPriceUpdateData(priceIds: string[]): Promise<string[]> {
    try {
      // Use correct Pyth Hermes v2 API endpoint
      const idsParam = priceIds.map(id => `ids[]=${id}`).join('&');
      const response = await fetch(
        `${PYTH_CONFIG.HERMES_API_URL}/v2/updates/price/latest?${idsParam}`
      );

      if (!response.ok) {
        throw new Error(`Pyth API error: ${response.status} ${response.statusText}`);
      }

      const data: PythPriceUpdate = await response.json();

      if (!data.binary?.data || data.binary.data.length === 0) {
        console.warn('No price update data received from Pyth');
        return [];
      }

      return data.binary.data;
    } catch (error) {
      console.error('Failed to fetch Pyth price updates:', error);
      return [];
    }
  }

  /**
   * Get formatted price data for display
   * @param priceIds Array of price feed IDs
   * @returns Formatted price data
   */
  async getFormattedPrices(priceIds: string[]): Promise<FormattedPrice[]> {
    try {
      // Check cache first
      const cachedPrices = this.getCachedPrices(priceIds);
      if (cachedPrices.length === priceIds.length) {
        return cachedPrices;
      }

      // Use correct Pyth Hermes v2 API endpoint
      const idsParam = priceIds.map(id => `ids[]=${id}`).join('&');
      const response = await fetch(
        `${PYTH_CONFIG.HERMES_API_URL}/v2/updates/price/latest?${idsParam}`
      );

      if (!response.ok) {
        throw new Error(`Pyth API error: ${response.status} ${response.statusText}`);
      }

      const data: any = await response.json();
      const parsedData = data.parsed || [];
      const formattedPrices = parsedData.map((item: any) => this.formatPriceData(item));

      // Cache the results
      formattedPrices.forEach((price: FormattedPrice) => {
        this.cache.set(price.symbol, {
          data: price,
          timestamp: Date.now()
        });
      });

      return formattedPrices;
    } catch (error) {
      console.error('Failed to fetch formatted prices:', error);
      // Return cached data if available
      return this.getCachedPrices(priceIds);
    }
  }

  /**
   * Get all supported price data
   * @returns All supported price feeds
   */
  async getAllPrices(): Promise<FormattedPrice[]> {
    const priceIds = Object.values(PYTH_CONFIG.PRICE_IDS);
    return this.getFormattedPrices(priceIds);
  }

  /**
   * Get price update data for all supported feeds
   * @returns Price update data for smart contract
   */
  async getAllPriceUpdateData(): Promise<string[]> {
    const priceIds = Object.values(PYTH_CONFIG.PRICE_IDS);
    return this.getPriceUpdateData(priceIds);
  }

  /**
   * Get specific price by symbol
   * @param symbol Price symbol (ETH_USD, BTC_USD, etc.)
   * @returns Formatted price data
   */
  async getPriceBySymbol(symbol: keyof typeof PYTH_CONFIG.PRICE_IDS): Promise<FormattedPrice | null> {
    const priceId = PYTH_CONFIG.PRICE_IDS[symbol];
    if (!priceId) {
      console.error(`Unknown price symbol: ${symbol}`);
      return null;
    }

    const prices = await this.getFormattedPrices([priceId]);
    return prices[0] || null;
  }

  /**
   * Check if prices need updating
   * @param lastUpdateTime Last update timestamp
   * @returns True if update is needed
   */
  shouldUpdatePrices(lastUpdateTime: number): boolean {
    const now = Date.now();
    const timeSinceUpdate = now - lastUpdateTime;
    return timeSinceUpdate > PYTH_CONFIG.UPDATE_INTERVAL;
  }

  /**
   * Format raw Pyth price data
   * @param data Raw Pyth price data
   * @returns Formatted price data
   */
  private formatPriceData(data: PythPriceData): FormattedPrice {
    const price = parseFloat(data.price.price);
    const expo = data.price.expo;
    const confidence = parseFloat(data.price.conf);
    const publishTime = data.price.publish_time;

    // Convert price to human-readable format
    const formattedPrice = price * Math.pow(10, expo);
    const formattedConfidence = confidence * Math.pow(10, expo);

    // Determine symbol from price ID
    const symbol = this.getSymbolFromPriceId(data.id);

    // Check if price is stale (older than 5 minutes)
    const now = Math.floor(Date.now() / 1000);
    const isStale = (now - publishTime) > PYTH_CONFIG.MAX_PRICE_AGE;

    return {
      symbol,
      price: formattedPrice,
      confidence: formattedConfidence,
      publishTime,
      isStale
    };
  }

  /**
   * Get symbol from price ID
   * @param priceId Pyth price feed ID
   * @returns Symbol string
   */
  private getSymbolFromPriceId(priceId: string): string {
    const priceIdMap = Object.entries(PYTH_CONFIG.PRICE_IDS).find(
      ([, id]) => id === priceId
    );
    return priceIdMap ? priceIdMap[0] : 'UNKNOWN';
  }

  /**
   * Get cached prices if available and fresh
   * @param priceIds Array of price feed IDs
   * @returns Cached formatted prices
   */
  private getCachedPrices(priceIds: string[]): FormattedPrice[] {
    const now = Date.now();
    const cachedPrices: FormattedPrice[] = [];

    for (const priceId of priceIds) {
      const symbol = this.getSymbolFromPriceId(priceId);
      const cached = this.cache.get(symbol);
      
      if (cached && (now - cached.timestamp) < this.CACHE_DURATION) {
        cachedPrices.push(cached.data);
      }
    }

    return cachedPrices;
  }

  /**
   * Clear price cache
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Get cache statistics
   * @returns Cache statistics
   */
  getCacheStats(): { size: number; entries: string[] } {
    return {
      size: this.cache.size,
      entries: Array.from(this.cache.keys())
    };
  }

  /**
   * Calculate required fee for price update
   * @param updateDataLength Number of price updates
   * @returns Estimated fee in wei (usually very small on Hedera)
   */
  calculateUpdateFee(updateDataLength: number): bigint {
    // Pyth updates on Hedera are typically very cheap
    // This is a conservative estimate
    return BigInt(updateDataLength * 1000000000000000); // 0.001 HBAR per update
  }

  /**
   * Validate price data quality
   * @param price Formatted price data
   * @returns True if price data is reliable
   */
  validatePriceQuality(price: FormattedPrice): boolean {
    // Check if price is not stale
    if (price.isStale) {
      console.warn(`Price for ${price.symbol} is stale`);
      return false;
    }

    // Check confidence interval (should be small relative to price)
    const confidenceRatio = price.confidence / price.price;
    if (confidenceRatio > 0.05) { // 5% confidence threshold
      console.warn(`Price for ${price.symbol} has low confidence: ${confidenceRatio * 100}%`);
      return false;
    }

    // Check for reasonable price values
    if (price.price <= 0) {
      console.warn(`Invalid price for ${price.symbol}: ${price.price}`);
      return false;
    }

    return true;
  }
}

// Export singleton instance
export const pythService = new PythService();
export default pythService;
