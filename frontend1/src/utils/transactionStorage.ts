// Transaction Storage Utility for Persistent Transaction History
// Stores transaction history in localStorage and syncs with blockchain

interface StoredTransaction {
  hash: string;
  invoiceId: number;
  amount: string;
  expectedReturn: string;
  timestamp: number;
  blockNumber?: string;
  type: 'investment' | 'invoice_submission' | 'verification';
  status: 'pending' | 'confirmed' | 'failed';
  auditTrailId?: string;
}

interface TransactionCache {
  transactions: StoredTransaction[];
  lastSync: number;
  address: string;
}

const STORAGE_KEY = 'earnx_transaction_history';
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

export class TransactionStorage {
  /**
   * Save transaction to localStorage
   */
  static saveTransaction(address: string, transaction: StoredTransaction): void {
    try {
      const cache = this.getCache(address);

      // Check if transaction already exists
      const existingIndex = cache.transactions.findIndex(
        tx => tx.hash === transaction.hash && tx.invoiceId === transaction.invoiceId
      );

      if (existingIndex >= 0) {
        // Update existing transaction
        cache.transactions[existingIndex] = {
          ...cache.transactions[existingIndex],
          ...transaction,
        };
      } else {
        // Add new transaction
        cache.transactions.unshift(transaction);
      }

      // Keep only last 100 transactions
      if (cache.transactions.length > 100) {
        cache.transactions = cache.transactions.slice(0, 100);
      }

      cache.lastSync = Date.now();
      cache.address = address;

      localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
      console.log('💾 Transaction saved to localStorage:', transaction.hash);
    } catch (error) {
      console.error('Failed to save transaction to localStorage:', error);
    }
  }

  /**
   * Get all transactions for an address
   */
  static getTransactions(address: string): StoredTransaction[] {
    try {
      const cache = this.getCache(address);
      return cache.transactions;
    } catch (error) {
      console.error('Failed to get transactions from localStorage:', error);
      return [];
    }
  }

  /**
   * Update transaction status
   */
  static updateTransactionStatus(
    address: string,
    hash: string,
    status: 'pending' | 'confirmed' | 'failed',
    blockNumber?: string
  ): void {
    try {
      const cache = this.getCache(address);
      const transaction = cache.transactions.find(tx => tx.hash === hash);

      if (transaction) {
        transaction.status = status;
        if (blockNumber) {
          transaction.blockNumber = blockNumber;
        }

        cache.lastSync = Date.now();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
        console.log('✅ Transaction status updated:', hash, status);
      }
    } catch (error) {
      console.error('Failed to update transaction status:', error);
    }
  }

  /**
   * Merge blockchain transactions with stored transactions
   */
  static mergeTransactions(
    address: string,
    blockchainTransactions: Array<{
      hash: string;
      invoiceId: number;
      amount: string;
      expectedReturn: string;
      blockNumber?: string;
      timestamp?: number;
      auditTrailId?: string;
    }>
  ): StoredTransaction[] {
    try {
      const stored = this.getTransactions(address);
      const merged = new Map<string, StoredTransaction>();

      // Add stored transactions first
      stored.forEach(tx => {
        const key = `${tx.hash}:${tx.invoiceId}`;
        merged.set(key, tx);
      });

      // Merge with blockchain transactions (these are authoritative)
      blockchainTransactions.forEach(tx => {
        const key = `${tx.hash}:${tx.invoiceId}`;
        const existing = merged.get(key);

        const mergedTx: StoredTransaction = {
          hash: tx.hash,
          invoiceId: tx.invoiceId,
          amount: tx.amount,
          expectedReturn: tx.expectedReturn,
          timestamp: tx.timestamp || existing?.timestamp || Date.now(),
          blockNumber: tx.blockNumber || existing?.blockNumber,
          type: existing?.type || 'investment',
          status: 'confirmed', // Blockchain transactions are confirmed
          auditTrailId: tx.auditTrailId || existing?.auditTrailId,
        };

        merged.set(key, mergedTx);
      });

      // Convert to array and sort by timestamp (newest first)
      const result = Array.from(merged.values()).sort(
        (a, b) => b.timestamp - a.timestamp
      );

      // Update cache with merged data
      const cache = this.getCache(address);
      cache.transactions = result;
      cache.lastSync = Date.now();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));

      return result;
    } catch (error) {
      console.error('Failed to merge transactions:', error);
      return blockchainTransactions.map(tx => ({
        ...tx,
        timestamp: tx.timestamp || Date.now(),
        type: 'investment' as const,
        status: 'confirmed' as const,
      }));
    }
  }

  /**
   * Clear transaction history for an address
   */
  static clearTransactions(address: string): void {
    try {
      const cache: TransactionCache = {
        transactions: [],
        lastSync: Date.now(),
        address,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
      console.log('🗑️ Transaction history cleared for:', address);
    } catch (error) {
      console.error('Failed to clear transactions:', error);
    }
  }

  /**
   * Check if cache is stale
   */
  static isCacheStale(address: string): boolean {
    try {
      const cache = this.getCache(address);
      if (cache.address !== address) return true;
      return Date.now() - cache.lastSync > CACHE_DURATION;
    } catch (error) {
      return true;
    }
  }

  /**
   * Get cache from localStorage
   */
  private static getCache(address: string): TransactionCache {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const cache = JSON.parse(stored) as TransactionCache;
        if (cache.address === address) {
          return cache;
        }
      }
    } catch (error) {
      console.error('Failed to parse transaction cache:', error);
    }

    // Return empty cache
    return {
      transactions: [],
      lastSync: 0,
      address,
    };
  }

  /**
   * Export transactions as JSON (for debugging/backup)
   */
  static exportTransactions(address: string): string {
    const cache = this.getCache(address);
    return JSON.stringify(cache, null, 2);
  }

  /**
   * Import transactions from JSON (for restore)
   */
  static importTransactions(jsonData: string): void {
    try {
      const cache = JSON.parse(jsonData) as TransactionCache;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
      console.log('✅ Transactions imported successfully');
    } catch (error) {
      console.error('Failed to import transactions:', error);
      throw new Error('Invalid transaction data format');
    }
  }
}
