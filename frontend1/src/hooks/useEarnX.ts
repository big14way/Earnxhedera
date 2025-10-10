// hooks/useEarnXModern.ts - Modern EarnX Protocol Hook with Hedera Integration
import { useState, useEffect, useCallback } from 'react';
import { usePublicClient, useWalletClient } from 'wagmi';
import useWagmiHooks from './useWagmi';
import { parseUnits, formatUnits, Address, keccak256, toHex, decodeEventLog, encodeFunctionData } from 'viem';
import { ethers } from 'ethers';
import { TransactionResult, ProtocolStats } from '../types/index';
import { sendHederaTransaction, sendHederaTransactionRPC, getHederaTransactionStatus } from '../utils/hederaTransaction';
import { parseContractError, debugContractState } from '../utils/debugContract';
import { sendMetaMaskHederaTransaction, isMetaMaskWallet } from '../utils/metamaskHedera';

import { CONTRACT_ADDRESSES, PYTH_CONFIG, getTransactionUrl, HEDERA_TESTNET } from '../config/constants';
import { pythService, FormattedPrice } from '../services/pythService';

// Backend API configuration
const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'http://localhost:3002/api/v1';

// Import ABIs
import EarnXNativeSimpleArtifact from '../abis/EarnXNativeSimple.json';
import EarnXPythPriceManagerArtifact from '../abis/EarnXPythPriceManager.json';
import MockUSDCArtifact from '../abis/MockUSDC.json';
import { TransactionStorage } from '../utils/transactionStorage';

// ABI files are already arrays, not objects with .abi property
const EarnXNativeSimpleABI = (EarnXNativeSimpleArtifact as any).abi || (EarnXNativeSimpleArtifact as any);
const EarnXPythPriceManagerABI = (EarnXPythPriceManagerArtifact as any).abi || (EarnXPythPriceManagerArtifact as any);
const MockUSDCABI = (MockUSDCArtifact as any).abi || (MockUSDCArtifact as any);

const debugLog = (...args: unknown[]) => {
  if (process.env.REACT_APP_DEBUG === 'true') {
    console.debug(...args);
  }
};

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
  aprBasisPoints: number;
  verified: boolean;
  createdAt: Date;
}

interface AfricanCountry {
  code: string;
  riskScore: string;
  tradeVolume: string;
  supported: boolean;
}

export const useEarnX = () => {
  const { useAccount, useWriteContract, useReadContract, useWaitForTransactionReceipt } = useWagmiHooks();
  const { address, isConnected, chainId } = useAccount();
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  
  // Check if connected to Hedera Testnet
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastTxHash, setLastTxHash] = useState<string | null>(null);
  const [transactionHistory, setTransactionHistory] = useState<any[]>([]);

  // Write contract hooks with proper error handling
  const {
    writeContract: writeEarnX,
    data: earnxTxHash,
    isPending: earnxPending,
    error: earnxError,
    status: earnxStatus,
    isSuccess: earnxSuccess
  } = useWriteContract();
  const earnxTxHashHex = earnxTxHash as `0x${string}` | undefined;
  const earnxTxHashString = earnxTxHashHex ?? (earnxTxHash ? String(earnxTxHash) : undefined);

  // Transaction receipt hooks with proper confirmation
  const {
    isLoading: earnxTxLoading,
    isSuccess: earnxTxSuccess
  } = useWaitForTransactionReceipt({
    hash: earnxTxHashHex,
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
        console.warn('⚠️ Failed to fetch Pyth prices (non-critical):', error);
        // Set default fallback prices - don't let Pyth errors block the app
        const fallbackPrices: FormattedPrice[] = [
          { symbol: 'ETH/USD', price: 3000, confidence: 10, publishTime: Date.now() / 1000, isStale: true },
          { symbol: 'USDC/USD', price: 1, confidence: 0.001, publishTime: Date.now() / 1000, isStale: true },
          { symbol: 'BTC/USD', price: 60000, confidence: 100, publishTime: Date.now() / 1000, isStale: true },
          { symbol: 'LINK/USD', price: 15, confidence: 0.5, publishTime: Date.now() / 1000, isStale: true }
        ];
        setPythPrices(fallbackPrices);
        setPricesError('Using fallback prices - Pyth API unavailable');
        // Don't throw - this is not critical for core functionality
        debugLog('Using fallback prices due to Pyth API error');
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

  // Submit Invoice Function with Document Validation and Auto-Verification
  const submitInvoice = useCallback(async (invoiceData: InvoiceData & { documents?: File[], buyerAddress?: string }): Promise<TransactionResult> => {
    console.log('🚀 ========== SUBMIT INVOICE START ==========');
    console.log('📋 Invoice Data:', {
      amount: invoiceData.amount,
      commodity: invoiceData.commodity,
      supplierCountry: invoiceData.supplierCountry,
      buyerCountry: invoiceData.buyerCountry,
      dueDate: invoiceData.dueDate,
      documentsCount: invoiceData.documents?.length
    });
    console.log('🔌 Connection State:', {
      isConnected,
      address,
      chainId,
      publicClient: !!publicClient,
      walletClient: !!walletClient
    });

    if (!isConnected || !address) {
      console.error('❌ Wallet not connected');
      return { success: false, error: 'Wallet not connected', hash: '' };
    }

    setLoading(true);
    setError(null);

    try {
      console.log('✅ Step 1: Extracting invoice data...');
      const { amount, commodity, supplierCountry, buyerCountry, dueDate, documents } = invoiceData;

      console.log('✅ Step 2: Validating documents...');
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
      console.log('✅ Documents validated successfully');

      console.log('✅ Step 3: Hashing documents...');
      // Convert documents to bytes[] for on-chain submission
      // The contract expects bytes[] not bytes32[], so we convert hashes to bytes
      const documentHashes: `0x${string}`[] = [];
      for (const doc of documents) {
        const arrayBuffer = await doc.arrayBuffer();
        const uint8Array = new Uint8Array(arrayBuffer);
        // Create a hex representation and hash it
        const contentHex = toHex(uint8Array);
        const contentHash = keccak256(contentHex);
        // ABI expects bytes[], so we keep the hash as bytes (0x-prefixed string)
        documentHashes.push(contentHash as `0x${string}`);
      }
      console.log('✅ Document hashes generated:', documentHashes.length);

      console.log('✅ Step 4: Preparing transaction...');
      // Submit invoice (contract expects 6 parameters + payment)
      // The contract is payable, so we need to send some HBAR
      const submissionFee = parseUnits('0.1', 18); // 0.1 HBAR fee

      // Store the current earnxTxHash to detect changes
      const previousTxHash = earnxTxHashString;

      // Call the write function - this will trigger MetaMask/wallet
      let transactionHash: string | undefined;
      let finalTxHash: string | undefined; // Declare finalTxHash here
      let metaMaskError: Error | null = null;

      console.log('🔧 Transaction params:', {
        amount: parseUnits(amount.toString(), 6).toString(),
        commodity,
        supplierCountry,
        buyerCountry,
        dueDate: Math.floor(dueDate.getTime() / 1000),
        documentHashesCount: documentHashes.length,
        submissionFee: submissionFee.toString()
      });

      try {
        console.log('✅ Step 5: Sending transaction...');
        // Check if using MetaMask and use appropriate transaction handler
        if (isMetaMaskWallet()) {
          console.log('📱 Using MetaMask wallet...');
          try {
            // Use ethers Interface to encode function data
            const iface = new ethers.utils.Interface(EarnXNativeSimpleABI);
            const encodedData = iface.encodeFunctionData('submitInvoice', [
              parseUnits(amount.toString(), 6),
              commodity,
              supplierCountry,
              buyerCountry,
              Math.floor(dueDate.getTime() / 1000),
              documentHashes
            ]);
            
            const txResult = await sendMetaMaskHederaTransaction({
              to: CONTRACT_ADDRESSES.EARNX_PROTOCOL,
              data: encodedData,
              value: `0x${submissionFee.toString(16)}`,
              gas: '0x1E8480', // 2M gas in hex
              gasPrice: '0x9502F9000' // 40 Gwei in hex
            });
            
            if (txResult.success) {
              transactionHash = txResult.hash;
              finalTxHash = transactionHash;
            } else {
              console.error('❌ MetaMask transaction failed:', txResult.error);
              throw new Error(txResult.error || 'Transaction failed');
            }
          } catch (metaError: any) {
            console.warn('⚠️ MetaMask transaction path failed, attempting walletClient fallback if available...', metaMaskError);
          }
        }

        if (!finalTxHash && walletClient && publicClient) {
          const txResult = await sendHederaTransaction(
            publicClient,
            walletClient,
            {
              address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
              abi: EarnXNativeSimpleABI,
              functionName: 'submitInvoice',
              args: [
                parseUnits(amount.toString(), 6),
                commodity,
                supplierCountry,
                buyerCountry,
                Math.floor(dueDate.getTime() / 1000),
                documentHashes as readonly `0x${string}`[]
              ],
              value: submissionFee,
              account: address as Address,
              gas: BigInt(2000000)
            }
          );
          
          if (txResult.success) {
            transactionHash = txResult.hash;
            debugLog('✅ Hedera transaction successful:', transactionHash);
            // Skip the waiting loop if we already have a hash
            if (transactionHash) {
              finalTxHash = transactionHash;
            }
          } else {
            console.error('❌ Hedera transaction failed:', txResult.error);
            throw new Error(txResult.error || 'Transaction failed');
          }
        }

        if (!finalTxHash && !walletClient && metaMaskError) {
          throw metaMaskError;
        }

        if (!finalTxHash && !walletClient) {
          debugLog('🔧 Using writeEarnX hook...');
          
          // Debug contract state before transaction
          await debugContractState(
            publicClient,
            CONTRACT_ADDRESSES.EARNX_PROTOCOL,
            address
          );
          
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
              documentHashes as readonly `0x${string}`[] // Use processed document hashes
            ],
            value: submissionFee, // Add payment for the payable function
            gas: BigInt(2000000), // Set explicit gas limit for Hedera (increased due to calldata)
          });
        }
        
        debugLog('✅ Write function called successfully');
      } catch (writeError: any) {
        console.error('❌ Write function error:', writeError);
        if (writeError.message?.includes('user rejected') || writeError.message?.includes('User denied')) {
          throw new Error('Transaction was rejected by user');
        }
        throw writeError;
      }

      debugLog('📤 Write function called, waiting for transaction...');
      debugLog('🔍 Initial state:', { earnxTxHash: earnxTxHashString, previousTxHash, earnxPending, directHash: transactionHash });
      
      // If we got a hash from Hedera transaction handler, use it directly
      if (!finalTxHash) {
        finalTxHash = transactionHash;
      }
      
      // Only run the waiting loop if we don't have a hash yet
      if (!finalTxHash && !walletClient) {
        // For Hedera, the transaction might be processed differently
        // Let's use a more aggressive polling approach
        let waitAttempts = 0;
        const maxWaitAttempts = 120; // 60 seconds total
        let lastLoggedHash = previousTxHash;
        
        debugLog('⏳ Waiting for transaction hash from hook...');
        
        // First, let's wait a bit for the transaction to be initiated
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        while (waitAttempts < maxWaitAttempts) {
          // Log state changes
          if (earnxTxHashString !== lastLoggedHash) {
            debugLog(`📍 Hash changed: ${lastLoggedHash} → ${earnxTxHashString}`);
            lastLoggedHash = earnxTxHashString;
          }
          
          // Check if we have a new hash
          if (earnxTxHashString && earnxTxHashString !== previousTxHash) {
            finalTxHash = earnxTxHashString;
            debugLog('✅ Transaction hash received from hook:', finalTxHash);
            break;
          }
          
          // Log status periodically
          if (waitAttempts % 10 === 0) { // Log every 5 seconds
            debugLog(`⏳ Status check (${waitAttempts / 2}s):`, {
              pending: earnxPending,
              hash: earnxTxHashString,
              error: earnxError?.message,
              success: earnxSuccess,
              status: earnxStatus
            });
          }
          
          // Check if the user rejected the transaction
          if (earnxError) {
            console.error('❌ Transaction error detected:', earnxError);
            if (earnxError.message?.includes('rejected') || earnxError.message?.includes('denied')) {
              throw new Error('Transaction was rejected by user');
            }
          }
          
          await new Promise(resolve => setTimeout(resolve, 500));
          waitAttempts++;
        }
      }

      if (!finalTxHash) {
        // Check one more time after the loop
        if (earnxTxHashString && earnxTxHashString !== previousTxHash) {
          finalTxHash = earnxTxHashString;
        } else {
          console.error('❌ Transaction hash not received after 60 seconds');
          debugLog('📋 Final state:', { 
            earnxPending, 
            earnxTxHash: earnxTxHashString, 
            earnxError,
            earnxSuccess,
            earnxStatus 
          });
          
          // Check if the transaction was successful despite no hash
          if (earnxSuccess) {
            debugLog('⚠️ Transaction appears successful but no hash received');
            debugLog('📋 Please check your wallet or Hedera explorer for the transaction');
            throw new Error('Transaction submitted but hash not captured. Please check HashScan for your recent transactions.');
          } else if (earnxPending) {
            // For Hedera, provide a more specific message
            throw new Error('Transaction is pending. Please check your wallet (MetaMask/HashPack) and ensure you\'ve approved the transaction. Hedera transactions may take longer to confirm.');
          } else {
            // Try alternative RPC method for Hedera
            debugLog('⚠️ Attempting alternative transaction method...');
            if (walletClient) {
              // Encode the function call
              const encodedData = encodeFunctionData({
                abi: EarnXNativeSimpleABI,
                functionName: 'submitInvoice',
                args: [
                  parseUnits(amount.toString(), 6),
                  commodity,
                  supplierCountry,
                  buyerCountry,
                  Math.floor(dueDate.getTime() / 1000),
                  documentHashes as readonly `0x${string}`[]
                ]
              });
              
              const rpcResult = await sendHederaTransactionRPC(walletClient, {
                from: address as Address,
                to: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
                data: `0x${encodedData.slice(2)}`,
                value: submissionFee,
                gas: BigInt(2000000),
              });
              
              if (rpcResult.success && rpcResult.hash) {
                finalTxHash = rpcResult.hash;
                debugLog('✅ Alternative method successful:', finalTxHash);
              } else {
                throw new Error('Transaction submission failed. Please ensure your wallet is properly connected to Hedera Testnet.');
              }
            } else {
              throw new Error('Transaction submission timed out. Please ensure your wallet is unlocked and connected to Hedera Testnet.');
            }
          }
        }
      }

      debugLog('📤 Final transaction hash:', finalTxHash);

      // Try to get the transaction receipt to confirm success
      if (finalTxHash) {
        try {
          debugLog('⏳ Waiting for Hedera transaction confirmation...');
          
          // Use Hedera-specific status check
          const statusResult = await getHederaTransactionStatus(
            publicClient,
            finalTxHash,
            30000 // 30 seconds timeout
          );
          
          const receipt = statusResult.receipt;
          debugLog('📋 Transaction status:', statusResult);

          if (statusResult.confirmed) {
            debugLog('✅ Transaction confirmed successfully!');

            // Try to extract invoice ID from logs
            let invoiceId: string | 'pending' = 'pending';
            if (receipt && receipt.logs && receipt.logs.length > 0) {
              for (const log of receipt.logs) {
                if (!log.topics || log.topics.length === 0) continue;

                const rawTopics = log.topics as string[];
                if (!rawTopics || rawTopics.length === 0) {
                  continue;
                }

                const normalizedTopics = rawTopics.map(topic => topic as `0x${string}`) as [`0x${string}`, ...`0x${string}`[]];

                try {
                  const decoded = decodeEventLog({
                    abi: EarnXNativeSimpleABI,
                    data: log.data as `0x${string}`,
                    topics: normalizedTopics,
                  }) as { eventName: string; args?: Record<string, unknown> };

                  if (decoded.eventName === 'InvoiceCreated' && decoded.args) {
                    const decodedId = decoded.args.invoiceId ?? decoded.args.id;
                    if (decodedId !== undefined) {
                      let normalizedId: bigint;
                      if (typeof decodedId === 'bigint') {
                        normalizedId = decodedId;
                      } else if (typeof decodedId === 'number') {
                        normalizedId = BigInt(decodedId);
                      } else {
                        normalizedId = BigInt(decodedId as string);
                      }

                      invoiceId = normalizedId.toString();
                      debugLog('📄 Decoded InvoiceCreated event:', decoded.args, 'Resolved invoiceId:', invoiceId);
                      break;
                    }
                  }
                } catch (decodeError) {
                  // Not an EarnX event or failed to decode; skip
                }
              }
            }

            if (invoiceId === 'pending' && publicClient) {
              try {
                const latestCounter = await publicClient.readContract({
                  address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
                  abi: EarnXNativeSimpleABI,
                  functionName: 'invoiceCounter',
                  args: [],
                }) as unknown;
                const counterBigInt = typeof latestCounter === 'bigint'
                  ? latestCounter
                  : BigInt(latestCounter as string);
                invoiceId = counterBigInt.toString();
                debugLog('🔢 Fallback invoice counter used:', invoiceId);
              } catch (counterError) {
                console.warn('⚠️ Could not fetch invoice counter fallback:', counterError);
              }
            }

            // Save to localStorage for NFT Gallery
            if (address && finalTxHash && invoiceId && invoiceId !== 'pending') {
              try {
                const parsedInvoiceId = parseInt(invoiceId);
                if (!isNaN(parsedInvoiceId) && parsedInvoiceId > 0) {
                  TransactionStorage.saveTransaction(address, {
                    hash: finalTxHash,
                    invoiceId: parsedInvoiceId,
                    amount: amount.toString(),
                    expectedReturn: (amount * 1.125).toString(), // Estimated with 12.5% APR
                    timestamp: Date.now(),
                    type: 'invoice_submission',
                    status: 'confirmed'
                  });
                  console.log('💾 Invoice saved to localStorage for NFT Gallery:', {
                    invoiceId: parsedInvoiceId,
                    hash: finalTxHash,
                    address
                  });
                } else {
                  console.warn('⚠️ Invalid invoiceId, not saving to localStorage:', invoiceId);
                }
              } catch (storageErr) {
                console.warn('⚠️ Failed to save to localStorage:', storageErr);
              }
            } else {
              console.warn('⚠️ Missing required data for localStorage save:', {
                address: !!address,
                finalTxHash: !!finalTxHash,
                invoiceId,
                isPending: invoiceId === 'pending'
              });
            }

            return { success: true, hash: finalTxHash || '', invoiceId };
          } else {
            throw new Error('Transaction failed on blockchain');
          }
        } catch (receiptError) {
          console.warn('⚠️ Could not get transaction receipt:', receiptError);

          // Save to localStorage even if receipt fails
          if (address && finalTxHash) {
            try {
              TransactionStorage.saveTransaction(address, {
                hash: finalTxHash,
                invoiceId: 1, // Placeholder
                amount: amount.toString(),
                expectedReturn: (amount * 1.125).toString(),
                timestamp: Date.now(),
                type: 'invoice_submission',
                status: 'pending'
              });
            } catch (storageErr) {
              console.warn('⚠️ Failed to save to localStorage:', storageErr);
            }
          }

          // Still return success since the transaction was sent
          return { success: true, hash: finalTxHash || '', invoiceId: 'pending' };
        }
      } else {
        // No transaction hash but might be processing
        console.warn('⚠️ No transaction hash available');
        return { success: true, hash: '', invoiceId: 'pending', message: 'Transaction submitted, please check wallet' };
      }
    } catch (err: any) {
      console.error('💥 ========== SUBMIT INVOICE ERROR ==========');
      console.error('Error type:', err?.constructor?.name);
      console.error('Error message:', err?.message);
      console.error('Error stack:', err?.stack);
      console.error('Full error object:', err);

      // Safe error parsing with null checks
      let parsedError;
      try {
        console.log('Attempting to parse contract error...');
        parsedError = parseContractError(err);
        console.error('📊 Parsed error:', parsedError);
      } catch (parseErr: any) {
        console.error('❌ Error parsing failed:', parseErr?.message);
        // Fallback to basic error
        parsedError = {
          message: err?.message || 'Unknown error occurred',
          code: undefined,
          details: {},
          suggestions: []
        };
      }

      // Log suggestions
      if (parsedError.suggestions && parsedError.suggestions.length > 0) {
        console.log('💡 Suggestions:');
        parsedError.suggestions.forEach((s: string) => console.log('  - ' + s));
      }

      const errorMessage = parsedError.message || 'Transaction failed';
      setError(errorMessage);

      console.error('========== ERROR HANDLING COMPLETE ==========');

      return {
        success: false,
        error: errorMessage,
        hash: '',
        suggestions: parsedError.suggestions || []
      };
    } finally {
      setLoading(false);
      console.log('🏁 ========== SUBMIT INVOICE END ==========');
    }
  }, [
    isConnected,
    address,
    writeEarnX,
    earnxTxHash,
    earnxPending,
    earnxError,
    earnxSuccess,
    earnxStatus,
    publicClient,
    walletClient
  ]);

  // Verify Invoice Function (Admin only)
  const verifyInvoice = useCallback(async (invoiceId: number, buyerAddress: string): Promise<TransactionResult> => {
    if (!isConnected || !address) {
      return { success: false, error: 'Wallet not connected', hash: '' };
    }

    setLoading(true);
    setError(null);

    try {
      debugLog('🔗 Calling verifyInvoiceManual with:', { invoiceId, buyerAddress });
      
      // Store previous hash to detect changes
      const previousHash = earnxTxHashString;

      await writeEarnX({
        address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
        abi: EarnXNativeSimpleABI,
        functionName: 'verifyInvoiceManual',
        args: [invoiceId, buyerAddress as Address],
      });

      // Wait for transaction hash
      let verifyTxHash: string | undefined;
      let attempts = 0;
      
      while (attempts < 40) { // 20 seconds max
        if (earnxTxHashString && earnxTxHashString !== previousHash) {
          verifyTxHash = earnxTxHashString;
          break;
        }
      }
      
      if (!verifyTxHash) {
        console.warn('⚠️ Verification transaction sent but hash not captured');
        return { success: true, hash: 'pending', message: 'Verification initiated, check wallet' };
      }

      debugLog('✅ Invoice verification transaction sent:', verifyTxHash);
      return { success: true, hash: verifyTxHash };
    } catch (err: any) {
      console.error('❌ Invoice verification failed:', err);
      const errorMessage = err.message || 'Verification failed';
      setError(errorMessage);
      return { success: false, error: errorMessage, hash: '' };
    } finally {
      setLoading(false);
    }
  }, [isConnected, address, writeEarnX, earnxTxHash]);

  // Submit and Verify Invoice Function (combines submission and auto-verification)
  const submitAndVerifyInvoice = useCallback(async (invoiceData: InvoiceData & { documents?: File[], buyerAddress?: string }): Promise<TransactionResult> => {
    debugLog('🚀 Starting submit and verify process...');
    
    // First submit the invoice
    const submitResult = await submitInvoice(invoiceData);
    
    if (!submitResult.success) {
      return submitResult;
    }
    
    // If we don't have a proper hash, return with a message
    if (!submitResult.hash || submitResult.hash === 'pending-confirmation') {
      return {
        ...submitResult,
        message: 'Invoice submission initiated. Please confirm in your wallet and check the transaction status.'
      };
    }
    
    if (submitResult.invoiceId && submitResult.invoiceId !== 'pending' && publicClient) {
      try {
        const invoice = await publicClient.readContract({
          address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
          abi: EarnXNativeSimpleABI,
          functionName: 'getInvoice',
          args: [BigInt(submitResult.invoiceId)]
        }) as any;

        if (invoice && invoice.verified) {
          debugLog('✅ Invoice auto-verified by contract logic.');
          return {
            success: true,
            hash: submitResult.hash,
            invoiceId: submitResult.invoiceId,
            message: 'Invoice submitted and verified successfully! You can now invest in it.'
          };
        }
      } catch (invoiceCheckError) {
        console.warn('⚠️ Unable to confirm invoice verification status:', invoiceCheckError);
      }
    }

    // If still not verified, attempt manual verification as fallback
    if (submitResult.invoiceId && submitResult.invoiceId !== 'pending') {
      const buyerAddr = invoiceData.buyerAddress || address;
      if (buyerAddr) {
        debugLog('🔐 Attempting fallback verification...', { invoiceId: submitResult.invoiceId, buyerAddress: buyerAddr });
        try {
          await new Promise(resolve => setTimeout(resolve, 5000));
          const verifyResult = await verifyInvoice(parseInt(submitResult.invoiceId), buyerAddr);
          if (verifyResult.success) {
            debugLog('✅ Invoice verified via fallback path.');
            return {
              success: true,
              hash: submitResult.hash,
              invoiceId: submitResult.invoiceId,
              message: 'Invoice submitted and verified successfully! You can now invest in it.'
            };
          } else {
            console.warn('⚠️ Fallback verification failed:', verifyResult.error);
            return {
              success: true,
              hash: submitResult.hash,
              invoiceId: submitResult.invoiceId,
              message: 'Invoice submitted. Verification is pending - please verify manually before investing.'
            };
          }
        } catch (verifyError) {
          console.error('❌ Fallback verification error:', verifyError);
          return {
            success: true,
            hash: submitResult.hash,
            invoiceId: submitResult.invoiceId,
            message: 'Invoice submitted. Please verify manually to enable investments.'
          };
        }
      }
    }
    
    return submitResult;
  }, [submitInvoice, verifyInvoice, address, publicClient]);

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

      return { success: true, hash: earnxTxHashString || '' };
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
        aprBasisPoints: Number(invoice.aprBasisPoints),
        verified: invoice.verified,
        createdAt: new Date(Number(invoice.createdAt) * 1000),
        description: `${invoice.commodity} trade from ${invoice.supplierCountry} to ${invoice.buyerCountry}`
      };
    } catch (err: any) {
      setError(err.message);
      return null;
    }
  }, [publicClient]);

  // Get All Invoices Function (for NFT Gallery and Invest Page)
  const getAllInvoices = useCallback(async () => {
    if (!publicClient) return [];

    try {
      debugLog('📊 Fetching invoices from contract...');

      // Try to get invoiceCounter directly first (more reliable)
      let totalInvoices = 0;

      try {
        const counter = await publicClient.readContract({
          address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
          abi: EarnXNativeSimpleABI,
          functionName: 'invoiceCounter',
          args: [],
        }) as unknown;

        totalInvoices = Number(counter as bigint);
        debugLog(`📊 Invoice counter: ${totalInvoices}`);
      } catch (counterErr) {
        console.warn('⚠️ Failed to read invoiceCounter directly, trying getProtocolStats:', counterErr);

        // Fallback to getProtocolStats
        try {
          const stats = await publicClient.readContract({
            address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
            abi: EarnXNativeSimpleABI,
            functionName: 'getProtocolStats',
            args: [],
          }) as any;

          if (stats && Array.isArray(stats)) {
            totalInvoices = Number(stats[0] || 0);
          } else if (stats && typeof stats === 'object') {
            totalInvoices = Number(stats.totalInvoices || 0);
          }

          debugLog(`📊 Total invoices from stats: ${totalInvoices}`);
        } catch (statsErr) {
          console.error('❌ Failed to get protocol stats:', statsErr);
          return [];
        }
      }

      if (totalInvoices === 0) {
        debugLog('ℹ️ No invoices in contract yet');
        return [];
      }

      // Fetch all invoices
      const invoices = [];
      for (let i = 1; i <= totalInvoices; i++) {
        try {
          const invoice = await getInvoice(i);
          if (invoice) {
            invoices.push(invoice);
          }
        } catch (err) {
          console.warn(`⚠️ Failed to fetch invoice ${i}:`, err);
        }
      }

      debugLog(`✅ Fetched ${invoices.length} invoices from blockchain`);
      return invoices;
    } catch (err: any) {
      console.error('❌ Failed to fetch all invoices:', err);
      setError(err.message);
      return [];
    }
  }, [publicClient, getInvoice]);

  // Get Verified Invoices (for Investment Page)
  const getVerifiedInvoices = useCallback(async () => {
    try {
      debugLog('🔍 Getting verified invoices from blockchain...');

      // Fetch real investment opportunities from blockchain via backend API
      const response = await fetch(`${API_BASE_URL}/verification/investment-opportunities`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      if (
        data.success &&
        Array.isArray(data.opportunities) &&
        data.opportunities.length > 0
      ) {
        debugLog(`✅ Fetched ${data.opportunities.length} investment opportunities from backend API`);
        return data.opportunities;
      } else {
        console.warn('⚠️ No investment opportunities found, falling back to contract data');

        // Fallback to contract data
        const allInvoices = await getAllInvoices();
        debugLog('📊 All invoices from contract:', allInvoices);
        const verifiedInvoices = allInvoices.filter(
          invoice => invoice.verified && (invoice.status === 2 || invoice.status === 1)
        );
        debugLog('✅ Verified invoices from contract:', verifiedInvoices);
        return verifiedInvoices;
      }
    } catch (error) {
      console.error('❌ Error fetching investment opportunities:', error);

      // Fallback to contract data on error
      try {
        const allInvoices = await getAllInvoices();
        const verifiedInvoices = allInvoices.filter(
          invoice => invoice.verified && (invoice.status === 2 || invoice.status === 1)
        );
        debugLog('✅ Using contract fallback data:', verifiedInvoices);
        return verifiedInvoices;
      } catch (fallbackError) {
        console.error('❌ Fallback also failed:', fallbackError);
        return [];
      }
    }
  }, [getAllInvoices]);

  // Get NFT Gallery from blockchain
  const getNFTGallery = useCallback(async () => {
    try {
      debugLog('🎨 Getting NFT gallery from blockchain...');

      // Fetch real NFT data from blockchain via backend API
      const response = await fetch(`${API_BASE_URL}/verification/nft-gallery`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      if (data.success && data.nfts) {
        debugLog(`✅ Fetched ${data.count} NFTs from blockchain gallery`);
        return data.nfts;
      } else {
        console.warn('⚠️ No NFTs found in gallery');
        return [];
      }
    } catch (error) {
      console.error('❌ Error fetching NFT gallery:', error);
      return [];
    }
  }, []);

  // Get User's Invoices (for NFT Gallery)
  const getUserInvoices = useCallback(async (userAddress?: string) => {
    if (!publicClient || !userAddress) return [];

    try {
      const supplierInvoiceIds = await publicClient.readContract({
        address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
        abi: EarnXNativeSimpleABI,
        functionName: 'getSupplierInvoices',
        args: [userAddress as Address],
      }) as bigint[];

      const invoices = [];
      for (const invoiceId of supplierInvoiceIds) {
        const invoice = await getInvoice(Number(invoiceId));
        if (invoice) {
          invoices.push(invoice);
        }
      }

      return invoices;
    } catch (err: any) {
      console.error('❌ Failed to fetch user invoices:', err);
      setError(err.message);
      return [];
    }
  }, [publicClient, getInvoice]);

  // USDC Token Functions
  const mintTestUSDC = useCallback(async (amount: number = 10000): Promise<TransactionResult> => {
    if (!isConnected || !address) {
      return { success: false, error: 'Wallet not connected', hash: '' };
    }

    setLoading(true);

    try {
      debugLog(`💰 Minting ${amount} test USDC...`);

      // Call the real MockUSDC contract
      await writeEarnX({
        address: CONTRACT_ADDRESSES.MOCK_USDC as Address,
        abi: MockUSDCABI,
        functionName: 'mintToSelf',
        args: [parseUnits(amount.toString(), 6)], // USDC has 6 decimals
      });

      debugLog('✅ Test USDC minted successfully!');

      return {
        success: true,
        hash: earnxTxHashString || '',
        message: `Successfully minted ${amount} test USDC`
      };
    } catch (err: any) {
      const errorMessage = err.message || 'USDC minting failed';
      setError(errorMessage);
      return { success: false, error: errorMessage, hash: '' };
    } finally {
      setLoading(false);
    }
  }, [isConnected, address, writeEarnX, earnxTxHash]);

  // Get USDC Balance
  const getUSDCBalance = useCallback(async (): Promise<string> => {
    if (!publicClient || !address) return '0';

    try {
      const balanceRaw = await publicClient.readContract({
        address: CONTRACT_ADDRESSES.MOCK_USDC as Address,
        abi: MockUSDCABI,
        functionName: 'balanceOf',
        args: [address],
      }) as unknown;

      const balance = typeof balanceRaw === 'bigint'
        ? balanceRaw
        : BigInt(balanceRaw as string);

      return formatUnits(balance, 6); // USDC has 6 decimals
    } catch (err: any) {
      console.error('Failed to get USDC balance:', err);
      return '0';
    }
  }, [publicClient, address]);

  // Get Protocol Statistics with caching to prevent rate limiting
  const getProtocolStats = useCallback(async (): Promise<ProtocolStats | null> => {
    if (!publicClient) return null;

    // Check cache first
    const now = Date.now();
    if (protocolStatsCache && (now - protocolStatsCache.timestamp) < STATS_CACHE_DURATION) {
      debugLog('Using cached protocol stats');
      return protocolStatsCache.data;
    }

    try {
      debugLog('Fetching fresh protocol stats...');
      let stats;
      try {
        stats = await publicClient.readContract({
          address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
          abi: EarnXNativeSimpleABI,
          functionName: 'getProtocolStats',
          args: [],
        }) as any;
        debugLog('Raw protocol stats:', stats);
      } catch (statsError) {
        console.warn('⚠️ Failed to fetch protocol stats:', statsError);
        stats = null;
      }

      let totalInvoices = 0;
      let totalValueLocked = 0;
      let activeInvoices = 0;

      // Handle different return formats (tuple array vs object)
      if (stats) {
        if (Array.isArray(stats) && stats.length > 0) {
          totalInvoices = Number(stats[0] || 0);
          totalValueLocked = Number(formatUnits(stats[1] || 0n, 6));
          activeInvoices = Number(stats[3] || 0);
        } else if (typeof stats === 'object') {
          totalInvoices = Number(stats.totalInvoices || stats[0] || 0);
          totalValueLocked = Number(formatUnits(stats.totalValueLocked_ || stats[1] || 0n, 6));
          activeInvoices = Number(stats.activeInvoices || stats[3] || 0);
        }
      }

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

      debugLog('✅ Protocol stats:', result);
      return result;
    } catch (err: any) {
      console.error('❌ Error fetching protocol stats:', err);
      // Return default values instead of null to prevent crashes
      const defaultResult = {
        totalInvoices: 0,
        totalVolume: 0,
        averageAPR: 0,
        activeInvestors: 0
      };
      setProtocolStatsCache({ data: defaultResult, timestamp: now });
      return defaultResult;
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
      debugLog('Fetching live prices from Pyth Hermes API...');

      // Pyth price feed IDs for major cryptocurrencies
      const priceIds = [
        'ff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace', // ETH/USD
        'e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43', // BTC/USD
        'eaa020c61cc479712813461ce153894a96a6c00b21ed0cfc2798d1f9a9e9c94a'  // USDC/USD
      ];

      // Use the correct Pyth API endpoint format
      const url = `https://hermes.pyth.network/v2/updates/price/latest?ids[]=${priceIds.join('&ids[]=')}`;
      debugLog('Fetching from URL:', url);

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Hermes API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      debugLog('Pyth API response:', data);

      if (!data || !data.parsed) {
        throw new Error('Invalid response format from Pyth API');
      }

      // Process the price data from the new API format
      const prices: any = {};
      const symbols = ['ETH', 'BTC', 'USDC'];

      data.parsed.forEach((feed: any, index: number) => {
        if (feed && feed.price && symbols[index]) {
          const symbol = symbols[index];
          const price = parseFloat(feed.price.price) * Math.pow(10, feed.price.expo);
          prices[symbol] = price.toFixed(symbol === 'USDC' ? 6 : 2);
          debugLog(`${symbol}: $${prices[symbol]}`);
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
      throw error;
    }
  }, []);

  // Get Current Prices (using live Pyth Network data)
  const getPrices = useCallback(async () => {
    try {
      debugLog('Getting current prices...');

      // First try to get live prices from Pyth Hermes API
      try {
        const livePriceData = await fetchLivePricesFromPyth();
        setLivePrices(livePriceData);
        debugLog('Successfully fetched live prices:', livePriceData);
        return livePriceData;
      } catch (pythError) {
        console.warn('Live Pyth API failed, trying contract fallback:', pythError);
      }

      // Try to get prices from contract
      if (publicClient) {
        try {
          debugLog('Fetching prices from Pyth contract...');

          // Try with empty price update data first (use cached prices)
          // Use simulateContract for payable functions
          const { result: pricesDataRaw } = await publicClient.simulateContract({
            address: CONTRACT_ADDRESSES.PYTH_PRICE_MANAGER as Address,
            abi: EarnXPythPriceManagerABI,
            functionName: 'getLatestPrices',
            args: [[]] // Empty array for cached prices
          });

          const pricesData = (pricesDataRaw ?? {}) as unknown as Record<string, unknown> & { [index: number]: unknown };

          debugLog('Contract prices response:', pricesData);

          const normalizePrice = (value: unknown, decimals: number, precision: number) => {
            if (value === undefined || value === null) return precision === 6 ? '0.000000' : '0.00';
            let numeric: number;
            if (typeof value === 'bigint') {
              numeric = Number(value);
            } else if (typeof value === 'number') {
              numeric = value;
            } else if (typeof value === 'string') {
              numeric = Number(value);
            } else if (Array.isArray(value) && value.length > 0) {
              numeric = Number(value[0]);
            } else {
              return precision === 6 ? '0.000000' : '0.00';
            }

            if (!Number.isFinite(numeric)) {
              return precision === 6 ? '0.000000' : '0.00';
            }

            return (numeric / decimals).toFixed(precision);
          };

          const ethPrice = normalizePrice(pricesData.ethPrice ?? pricesData[0], 1e8, 2);
          const btcPrice = normalizePrice(pricesData.btcPrice ?? pricesData[1], 1e8, 2);
          const usdcPrice = normalizePrice(pricesData.usdcPrice ?? pricesData[2], 1e8, 6);
          const linkPrice = normalizePrice(pricesData.linkPrice ?? pricesData[3], 1e8, 2);

          debugLog('Processed prices:', { ethPrice, btcPrice, usdcPrice, linkPrice });

          const timestampValue = pricesData.timestamp ?? Date.now() / 1000;
          const timestampNumber = typeof timestampValue === 'bigint'
            ? Number(timestampValue)
            : typeof timestampValue === 'number'
              ? timestampValue
              : Number(timestampValue);

          return {
            ETH: ethPrice,
            BTC: btcPrice,
            USDC: usdcPrice,
            LINK: linkPrice,
            lastUpdated: new Date((Number.isFinite(timestampNumber) ? timestampNumber : Date.now() / 1000) * 1000).toISOString(),
            source: 'contract'
          };
        } catch (contractError) {
          console.warn('Contract price fetch failed:', contractError);
        }
      }

      // If everything fails, use fallback prices for development
      console.warn('All price sources failed, using fallback prices for development');

      return {
        ETH: '3200.00',
        BTC: '67000.00',
        USDC: '1.000000',
        LINK: '14.50',
        lastUpdated: new Date().toISOString(),
        source: 'fallback',
        note: 'Using fallback prices - external APIs unavailable'
      };

    } catch (err: any) {
      console.error('Failed to get prices:', err);

      // Don't set global error for price fetching issues
      console.warn('Price fetching failed, using fallback prices');

      // Return fallback prices instead of error state
      return {
        ETH: '3200.00',
        BTC: '67000.00',
        USDC: '1.000000',
        LINK: '14.50',
        lastUpdated: new Date().toISOString(),
        source: 'fallback',
        error: err.message
      };
    }
  }, [publicClient, fetchLivePricesFromPyth]);

  // Periodically fetch live prices (works without wallet connection)
  useEffect(() => {
    debugLog('Setting up live price fetching...');

    // Initial fetch
    getPrices().then(prices => {
      debugLog('Initial live prices fetched:', prices);
    }).catch(error => {
      console.error('Failed to fetch initial prices:', error);
    });

    // Set up interval to fetch prices every 30 seconds to avoid rate limiting
    const interval = setInterval(() => {
      getPrices().then(prices => {
        debugLog('Periodic live prices fetched:', prices);
      }).catch(error => {
        console.error('Failed to fetch periodic prices:', error);
      });
    }, 30000); // Increased to 30 seconds to reduce API calls

    return () => {
      debugLog('Cleaning up price fetching interval');
      clearInterval(interval);
    };
  }, [getPrices]);

  // Update last transaction hash when transactions complete
  useEffect(() => {
    if (earnxTxSuccess && earnxTxHashString) {
      setLastTxHash(earnxTxHashString);
    }
  }, [earnxTxSuccess, earnxTxHash]);

  // Update error state from contract errors
  useEffect(() => {
    if (earnxError) {
      setError(earnxError.message);
    }
  }, [earnxError]);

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
    loading: loading || earnxPending || earnxTxLoading,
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
    submitAndVerifyInvoice,
    verifyInvoice,
    investInInvoice,
    mintTestUSDC,

    // Queries
    getInvoice,
    getAllInvoices,
    getVerifiedInvoices,
    getNFTGallery,
    getUserInvoices,
    getProtocolStats,
    getAfricanCountries,
    getPrices,
    getUSDCBalance,
    getTransactionHistory,
    transactionHistory,
    
    // Utils
    isCorrectNetwork: chainId === HEDERA_TESTNET.chainId,
    networkInfo: {
      chainId: HEDERA_TESTNET.chainId,
      name: HEDERA_TESTNET.name,
      rpcUrl: HEDERA_TESTNET.rpcUrl,
      explorer: HEDERA_TESTNET.blockExplorer
    },
    
    // Transaction URLs
    getTransactionUrl: (hash: string) => getTransactionUrl(hash),
    lastTxUrl: lastTxHash ? getTransactionUrl(lastTxHash) : null
  };
};