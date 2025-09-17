// hooks/useEarnXModern.ts - Modern EarnX Protocol Hook with Hedera Integration
import { useState, useEffect, useCallback } from 'react';
// @ts-ignore
import { useAccount, useWriteContract, useReadContract, useWaitForTransactionReceipt, usePublicClient, useWalletClient } from 'wagmi';
import { parseUnits, formatUnits, Address } from 'viem';
import { TransactionResult, SubmitInvoiceForm, ProtocolStats } from '../types/index';
import { CONTRACT_ADDRESSES, PYTH_CONFIG, getTransactionUrl } from '../config/constants';
import { pythService, FormattedPrice } from '../services/pythService';

// Import ABIs
import EarnXNativeSimple from '../abis/EarnXNativeSimple.json';
import EarnXPythPriceManager from '../abis/EarnXPythPriceManager.json';
import EarnXHederaVerification from '../abis/EarnXHederaVerification.json';
import EarnXChainlinkVerification from '../abis/EarnXChainlinkVerification.json';

const EarnXNativeSimpleABI = EarnXNativeSimple as any;
const EarnXPythPriceManagerABI = EarnXPythPriceManager as any;
const EarnXHederaVerificationABI = EarnXHederaVerification as any;
const EarnXChainlinkVerificationABI = EarnXChainlinkVerification as any;

interface InvoiceData {
  amount: number;
  commodity: string;
  supplierCountry: string;
  buyerCountry: string;
  dueDate: Date;
  description: string;
}

interface Invoice {
  id: string;
  tokenId: string;
  supplier: string;
  buyer: string;
  amount: string;
  commodity: string;
  supplierCountry: string;
  buyerCountry: string;
  dueDate: Date;
  status: number;
  description: string;
}

interface AfricanCountry {
  code: string;
  riskScore: string;
  tradeVolume: string;
  supported: boolean;
}

export const useEarnX = () => {
  const { address, isConnected, chainId } = useAccount();
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastTxHash, setLastTxHash] = useState<string | null>(null);
  const [transactionHistory, setTransactionHistory] = useState<any[]>([]);

  // Write contract hooks
  const { 
    writeContract: writeEarnX, 
    data: earnxTxHash, 
    isPending: earnxPending,
    error: earnxError 
  } = useWriteContract();

  const { 
    writeContract: writePriceManager, 
    data: priceTxHash, 
    isPending: pricePending,
    error: priceError 
  } = useWriteContract();

  // Transaction receipt hooks
  const { 
    isLoading: earnxTxLoading, 
    isSuccess: earnxTxSuccess 
  } = useWaitForTransactionReceipt({
    hash: earnxTxHash,
  });

  const { 
    isLoading: priceTxLoading, 
    isSuccess: priceTxSuccess 
  } = useWaitForTransactionReceipt({
    hash: priceTxHash,
  });

  // Read contract hooks for protocol stats
  const { data: totalInvoices } = useReadContract({
    address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
    abi: EarnXNativeSimpleABI,
    functionName: 'invoiceCounter',
  });

  // Remove automatic protocol stats fetching to avoid rate limiting
  // Protocol stats will be fetched manually when needed

  // Pyth price data state
  const [pythPrices, setPythPrices] = useState<FormattedPrice[]>([]);
  const [priceUpdateData, setPriceUpdateData] = useState<string[]>([]);
  const [lastPriceUpdate, setLastPriceUpdate] = useState<number>(0);
  const [pricesError, setPricesError] = useState<string | null>(null);

  // Live price state
  const [livePrices, setLivePrices] = useState<any>(null);
  const [livePriceError, setLivePriceError] = useState<string | null>(null);

  // Protocol stats caching to prevent rate limiting
  const [protocolStatsCache, setProtocolStatsCache] = useState<{data: any, timestamp: number} | null>(null);
  const STATS_CACHE_DURATION = 60000; // 1 minute cache

  // Pyth price fetching effect
  useEffect(() => {
    const fetchPythPrices = async () => {
      try {
        setPricesError(null);

        // Get formatted prices for display
        const prices = await pythService.getAllPrices();
        setPythPrices(prices);

        // Get price update data for smart contract calls
        const updateData = await pythService.getAllPriceUpdateData();
        setPriceUpdateData(updateData);

        setLastPriceUpdate(Date.now());
      } catch (error) {
        console.error('Failed to fetch Pyth prices:', error);
        setPricesError(error instanceof Error ? error.message : 'Failed to fetch prices');
      }
    };

    // Initial fetch
    fetchPythPrices();

    // Set up periodic updates
    const interval = setInterval(() => {
      if (pythService.shouldUpdatePrices(lastPriceUpdate)) {
        fetchPythPrices();
      }
    }, PYTH_CONFIG.UPDATE_INTERVAL);

    return () => clearInterval(interval);
  }, [lastPriceUpdate]);

  // Submit Invoice Function with Document Validation
  const submitInvoice = useCallback(async (invoiceData: InvoiceData & { documents?: File[] }): Promise<TransactionResult> => {
    if (!isConnected || !address) {
      return { success: false, error: 'Wallet not connected', hash: '' };
    }

    setLoading(true);
    setError(null);

    try {
      const { amount, commodity, supplierCountry, buyerCountry, dueDate, description, documents } = invoiceData;

      // Validate required documents (4 documents minimum)
      if (!documents || documents.length < 4) {
        throw new Error('4 supporting documents are required: Invoice, Export License, Quality Certificate, and Insurance Certificate');
      }

      // Validate document types
      const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
      const invalidDocs = documents.filter(doc => !allowedTypes.includes(doc.type));
      if (invalidDocs.length > 0) {
        throw new Error(`Invalid document types. Only PDF, JPG, PNG, DOC, and DOCX files are allowed.`);
      }

      // Validate document sizes (max 10MB each)
      const oversizedDocs = documents.filter(doc => doc.size > 10 * 1024 * 1024);
      if (oversizedDocs.length > 0) {
        throw new Error(`Document size too large. Maximum size is 10MB per document.`);
      }

      console.log('📄 Processing documents for blockchain submission...');

      // Convert documents to hex format for blockchain storage
      const documentHashes: string[] = [];
      for (const doc of documents) {
        const arrayBuffer = await doc.arrayBuffer();
        const uint8Array = new Uint8Array(arrayBuffer);
        const hexString = '0x' + Array.from(uint8Array)
          .map(b => b.toString(16).padStart(2, '0'))
          .join('');
        documentHashes.push(hexString);
        console.log(`✅ Processed ${doc.name}: ${hexString.substring(0, 20)}...`);
      }

      console.log('🔗 Submitting invoice to blockchain...');

      // Submit invoice (contract expects 6 parameters)
      await writeEarnX({
        address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
        abi: EarnXNativeSimpleABI,
        functionName: 'submitInvoice',
        args: [
          parseUnits(amount.toString(), 6), // USDC has 6 decimals
          commodity,
          supplierCountry,
          buyerCountry,
          Math.floor(dueDate.getTime() / 1000),
          documentHashes // Use processed document hashes
        ]
      });

      console.log('✅ Invoice submitted successfully!');

      return { success: true, hash: earnxTxHash || '', invoiceId: 'pending' };
    } catch (err: any) {
      const errorMessage = err.message || 'Transaction failed';
      setError(errorMessage);
      return { success: false, error: errorMessage, hash: '' };
    } finally {
      setLoading(false);
    }
  }, [isConnected, address, writeEarnX, earnxTxHash, setPriceUpdateData, setLastPriceUpdate]);

  // Verify Invoice Function (Admin only)
  const verifyInvoice = useCallback(async (invoiceId: number, buyerAddress: string): Promise<TransactionResult> => {
    if (!isConnected || !address) {
      return { success: false, error: 'Wallet not connected', hash: '' };
    }

    setLoading(true);
    setError(null);

    try {
      await writeEarnX({
        address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
        abi: EarnXNativeSimpleABI,
        functionName: 'verifyInvoice',
        args: [invoiceId, buyerAddress as Address],
      });

      return { success: true, hash: earnxTxHash || '' };
    } catch (err: any) {
      const errorMessage = err.message || 'Verification failed';
      setError(errorMessage);
      return { success: false, error: errorMessage, hash: '' };
    } finally {
      setLoading(false);
    }
  }, [isConnected, address, writeEarnX, earnxTxHash]);

  // Invest in Invoice Function
  const investInInvoice = useCallback(async (invoiceId: number, amount: number): Promise<TransactionResult> => {
    if (!isConnected || !address) {
      return { success: false, error: 'Wallet not connected', hash: '' };
    }

    setLoading(true);
    setError(null);

    try {
      await writeEarnX({
        address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
        abi: EarnXNativeSimpleABI,
        functionName: 'investInInvoice',
        args: [invoiceId, parseUnits(amount.toString(), 6)],
      });

      return { success: true, hash: earnxTxHash || '' };
    } catch (err: any) {
      const errorMessage = err.message || 'Investment failed';
      setError(errorMessage);
      return { success: false, error: errorMessage, hash: '' };
    } finally {
      setLoading(false);
    }
  }, [isConnected, address, writeEarnX, earnxTxHash]);

  // Get Invoice Details
  const getInvoice = useCallback(async (invoiceId: number): Promise<Invoice | null> => {
    if (!publicClient) return null;

    try {
      const invoice = await publicClient.readContract({
        address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
        abi: EarnXNativeSimpleABI,
        functionName: 'getInvoice',
        args: [invoiceId],
      }) as any;

      return {
        id: invoice.id.toString(),
        tokenId: invoice.tokenId.toString(),
        supplier: invoice.supplier,
        buyer: invoice.buyer,
        amount: formatUnits(invoice.amount, 6),
        commodity: invoice.commodity,
        supplierCountry: invoice.supplierCountry,
        buyerCountry: invoice.buyerCountry,
        dueDate: new Date(Number(invoice.dueDate) * 1000),
        status: Number(invoice.status),
        description: invoice.description
      };
    } catch (err: any) {
      setError(err.message);
      return null;
    }
  }, [publicClient]);

  // Get Protocol Statistics with caching to prevent rate limiting
  const getProtocolStats = useCallback(async (): Promise<ProtocolStats | null> => {
    if (!publicClient) return null;

    // Check cache first
    const now = Date.now();
    if (protocolStatsCache && (now - protocolStatsCache.timestamp) < STATS_CACHE_DURATION) {
      console.log('Using cached protocol stats');
      return protocolStatsCache.data;
    }

    try {
      console.log('Fetching fresh protocol stats...');
      const stats = await publicClient.readContract({
        address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
        abi: EarnXNativeSimpleABI,
        functionName: 'getProtocolStats',
      }) as any;

      console.log('Raw protocol stats:', stats);

      // Calculate average APR (mock calculation for now)
      const totalInvoices = Number(stats.totalInvoices || 0);
      const totalValueLocked = Number(formatUnits(stats.totalValueLocked_ || 0n, 6));
      const totalInvestments = Number(formatUnits(stats.totalInvestments_ || 0n, 6));
      const activeInvoices = Number(stats.activeInvoices || 0);

      // Mock APR calculation - in real implementation this would be based on historical returns
      const averageAPR = totalInvoices > 0 ? 12.5 : 0; // 12.5% average APR

      const result = {
        totalInvoices,
        totalVolume: totalValueLocked,
        averageAPR,
        activeInvestors: activeInvoices
      };

      // Cache the result
      setProtocolStatsCache({ data: result, timestamp: now });

      return result;
    } catch (err: any) {
      console.error('Error fetching protocol stats:', err);
      setError(err.message);
      return null;
    }
  }, [publicClient, protocolStatsCache]);

  // Get African Countries
  const getAfricanCountries = useCallback(async (): Promise<AfricanCountry[]> => {
    if (!publicClient) return [];

    try {
      const countries = ["NG", "KE", "GH", "ET", "ZA"];
      const countryData: AfricanCountry[] = [];

      for (const code of countries) {
        try {
          const country = await publicClient.readContract({
            address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
            abi: EarnXNativeSimpleABI,
            functionName: 'getAfricanCountryData',
            args: [code],
          }) as any;

          if (country.supported) {
            countryData.push({
              code: country.countryCode,
              riskScore: country.riskScore.toString(),
              tradeVolume: formatUnits(country.tradeVolume, 6),
              supported: country.supported
            });
          }
        } catch (err) {
          // Country not found, skip
        }
      }

      return countryData;
    } catch (err: any) {
      setError(err.message);
      return [];
    }
  }, [publicClient]);

  // Fetch live prices from Pyth Hermes API
  const fetchLivePricesFromPyth = useCallback(async () => {
    try {
      console.log('Fetching live prices from Pyth Hermes API...');

      // Pyth price feed IDs for major cryptocurrencies
      const priceIds = [
        '0xff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace', // ETH/USD
        '0xe62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43', // BTC/USD
        '0xeaa020c61cc479712813461ce153894a96a6c00b21ed0cfc2798d1f9a9e9c94a'  // USDC/USD
      ];

      const response = await fetch(`https://hermes.pyth.network/api/latest_price_feeds?ids[]=${priceIds.join('&ids[]=')}`);

      if (!response.ok) {
        throw new Error(`Hermes API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      console.log('Pyth API response:', data);

      if (!data || !Array.isArray(data)) {
        throw new Error('Invalid response format from Pyth API');
      }

      // Process the price data
      const prices: any = {};
      const symbols = ['ETH', 'BTC', 'USDC'];

      data.forEach((feed: any, index: number) => {
        if (feed && feed.price && symbols[index]) {
          const symbol = symbols[index];
          const price = parseFloat(feed.price.price) * Math.pow(10, feed.price.expo);
          prices[symbol] = price.toFixed(symbol === 'USDC' ? 6 : 2);
          console.log(`${symbol}: $${prices[symbol]}`);
        }
      });

      return {
        ETH: prices.ETH || '0',
        BTC: prices.BTC || '0',
        USDC: prices.USDC || '0',
        lastUpdated: new Date().toISOString(),
        source: 'pyth-live'
      };
    } catch (error) {
      console.error('Failed to fetch live prices from Pyth:', error);
      setLivePriceError(error instanceof Error ? error.message : 'Unknown error');
      throw error;
    }
  }, []);

  // Get Current Prices (using live Pyth Network data)
  const getPrices = useCallback(async () => {
    try {
      console.log('Getting current prices...');
      setLivePriceError(null);

      // First try to get live prices from Pyth Hermes API
      try {
        const livePriceData = await fetchLivePricesFromPyth();
        setLivePrices(livePriceData);
        console.log('Successfully fetched live prices:', livePriceData);
        return livePriceData;
      } catch (pythError) {
        console.warn('Live Pyth API failed, trying contract fallback:', pythError);
      }

      // Try to get prices from contract
      if (publicClient) {
        try {
          console.log('Fetching prices from Pyth contract...');

          // Try with empty price update data first (use cached prices)
          // Use simulateContract for payable functions
          const { result: pricesData } = await publicClient.simulateContract({
            address: CONTRACT_ADDRESSES.PYTH_PRICE_MANAGER as Address,
            abi: EarnXPythPriceManagerABI,
            functionName: 'getLatestPrices',
            args: [[]] // Empty array for cached prices
          });

          console.log('Contract prices response:', pricesData);

          // Handle the response structure based on ABI
          const ethPrice = pricesData.ethPrice ? (Number(pricesData.ethPrice) / 1e8).toFixed(2) : '0';
          const btcPrice = pricesData.btcPrice ? (Number(pricesData.btcPrice) / 1e8).toFixed(2) : '0';
          const usdcPrice = pricesData.usdcPrice ? (Number(pricesData.usdcPrice) / 1e8).toFixed(6) : '0';
          const linkPrice = pricesData.linkPrice ? (Number(pricesData.linkPrice) / 1e8).toFixed(2) : '0';

          console.log('Processed prices:', { ethPrice, btcPrice, usdcPrice, linkPrice });

          return {
            ETH: ethPrice,
            BTC: btcPrice,
            USDC: usdcPrice,
            LINK: linkPrice,
            lastUpdated: new Date(Number(pricesData.timestamp || Date.now() / 1000) * 1000).toISOString(),
            source: 'contract'
          };
        } catch (contractError) {
          console.warn('Contract price fetch failed:', contractError);
        }
      }

      // If everything fails, throw error instead of using fallback
      throw new Error('Unable to fetch live prices from Pyth Network or contract. Please check your internet connection and try again.');

    } catch (err: any) {
      console.error('Failed to get prices:', err);
      setLivePriceError(err.message);
      setError(err.message);

      // Return error state instead of fallback prices
      return {
        ETH: '0',
        USDC: '0',
        BTC: '0',
        LINK: '0',
        lastUpdated: new Date().toISOString(),
        source: 'error',
        error: err.message
      };
    }
  }, [publicClient, fetchLivePricesFromPyth]);

  // Periodically fetch live prices (works without wallet connection)
  useEffect(() => {
    console.log('Setting up live price fetching...');

    // Initial fetch
    getPrices().then(prices => {
      console.log('Initial live prices fetched:', prices);
    }).catch(error => {
      console.error('Failed to fetch initial prices:', error);
    });

    // Set up interval to fetch prices every 30 seconds to avoid rate limiting
    const interval = setInterval(() => {
      getPrices().then(prices => {
        console.log('Periodic live prices fetched:', prices);
      }).catch(error => {
        console.error('Failed to fetch periodic prices:', error);
      });
    }, 30000); // Increased to 30 seconds to reduce API calls

    return () => {
      console.log('Cleaning up price fetching interval');
      clearInterval(interval);
    };
  }, [getPrices]);

  // Update last transaction hash when transactions complete
  useEffect(() => {
    if (earnxTxSuccess && earnxTxHash) {
      setLastTxHash(earnxTxHash);
    }
    if (priceTxSuccess && priceTxHash) {
      setLastTxHash(priceTxHash);
    }
  }, [earnxTxSuccess, earnxTxHash, priceTxSuccess, priceTxHash]);

  // Update error state from contract errors
  useEffect(() => {
    if (earnxError) {
      setError(earnxError.message);
    }
    if (priceError) {
      setError(priceError.message);
    }
  }, [earnxError, priceError]);

  // Get Transaction History
  const getTransactionHistory = useCallback(async () => {
    if (!address) return [];

    try {
      // Mock transaction history - in production, query blockchain events
      const mockHistory = [
        {
          id: '1',
          type: 'Invoice Submitted',
          hash: '0xe4b7abec19baa177589d2dc29d208ac815c327f80d33dfff1f3fa849df01dcdc',
          amount: '15000',
          commodity: 'Cocoa',
          country: 'NG',
          timestamp: Date.now() - 3600000,
          status: 'Confirmed'
        },
        {
          id: '2',
          type: 'Investment',
          hash: '0x1234567890abcdef1234567890abcdef12345678',
          amount: '5000',
          invoiceId: '1',
          timestamp: Date.now() - 7200000,
          status: 'Confirmed'
        }
      ];

      setTransactionHistory(mockHistory);
      return mockHistory;
    } catch (err: any) {
      console.error('Failed to get transaction history:', err);
      return [];
    }
  }, [address]);

  // Load transaction history on mount
  useEffect(() => {
    if (address) {
      getTransactionHistory();
    }
  }, [address, getTransactionHistory]);

  return {
    // State
    isConnected,
    address,
    chainId,
    loading: loading || earnxPending || pricePending || earnxTxLoading || priceTxLoading,
    error,
    lastTxHash,
    
    // Contract Data
    totalInvoices: totalInvoices ? Number(totalInvoices) : 0,

    // Pyth Price Data
    pythPrices,
    priceUpdateData,
    lastPriceUpdate,
    pricesError,

    // Formatted Prices for Display (using live prices from getPrices function)
    ethPrice: livePrices?.ETH || '0',
    usdcPrice: livePrices?.USDC || '0',
    btcPrice: livePrices?.BTC || '0',
    linkPrice: livePrices?.LINK || '0',
    
    // Actions
    submitInvoice,
    verifyInvoice,
    investInInvoice,
    
    // Queries
    getInvoice,
    getProtocolStats,
    getAfricanCountries,
    getPrices,
    getTransactionHistory,
    transactionHistory,
    
    // Utils
    isCorrectNetwork: chainId === 296, // Hedera testnet
    networkInfo: {
      chainId: 296,
      name: "Hedera Testnet",
      rpcUrl: "https://testnet.hashio.io/api",
      explorer: "https://hashscan.io/testnet"
    },
    
    // Transaction URLs
    getTransactionUrl: (hash: string) => getTransactionUrl(hash),
    lastTxUrl: lastTxHash ? getTransactionUrl(lastTxHash) : null
  };
};
