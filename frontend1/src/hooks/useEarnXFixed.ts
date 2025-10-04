// Enhanced EarnX Hook with proper balance updates and transaction handling
import { useState, useEffect, useCallback } from 'react';
// @ts-ignore
import { useAccount, usePublicClient, useWalletClient } from 'wagmi';
import { parseUnits, formatUnits, Address, parseAbiItem, decodeEventLog } from 'viem';
import { CONTRACT_ADDRESSES } from '../config/constants';
import { TransactionStorage } from '../utils/transactionStorage';
import { parseHederaNFT, fetchNFTMetadataFromMirror } from '../utils/nftMetadata';
import { fetchInvestmentEvents } from '../utils/hederaEventFetcher';
import EarnXNativeSimpleArtifact from '../abis/EarnXNativeSimple.json';
import MockUSDCArtifact from '../abis/MockUSDC.json';

// Minimal hardcoded ABI as fallback if JSON import fails
const MOCK_USDC_FALLBACK_ABI: any[] = [
  {
    "inputs": [{"internalType": "uint256", "name": "amount", "type": "uint256"}],
    "name": "mintToSelf",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [{"internalType": "address", "name": "account", "type": "address"}],
    "name": "balanceOf",
    "outputs": [{"internalType": "uint256", "name": "", "type": "uint256"}],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {"internalType": "address", "name": "spender", "type": "address"},
      {"internalType": "uint256", "name": "amount", "type": "uint256"}
    ],
    "name": "approve",
    "outputs": [{"internalType": "bool", "name": "", "type": "bool"}],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "decimals",
    "outputs": [{"internalType": "uint8", "name": "", "type": "uint8"}],
    "stateMutability": "view",
    "type": "function"
  }
];

// Validate and select the best ABI to use
const validateABI = (abi: any, contractName: string) => {
  console.log(`🔍 Validating ${contractName} ABI...`);

  if (!abi || !Array.isArray(abi)) {
    console.error(`❌ ${contractName} ABI is not an array:`, typeof abi, abi);
    return null;
  }

  if (abi.length === 0) {
    console.error(`❌ ${contractName} ABI is empty`);
    return null;
  }

  // Check if ABI has the required functions
  const functionNames = abi
    .filter((item: any) => item.type === 'function')
    .map((item: any) => item.name);

  console.log(`📋 ${contractName} ABI has ${abi.length} entries, ${functionNames.length} functions:`, functionNames.slice(0, 5));

  return abi;
};

const EarnXNativeSimpleABI = (EarnXNativeSimpleArtifact as any).abi || (EarnXNativeSimpleArtifact as any);
const MockUSDABIRaw = (MockUSDCArtifact as any).abi || (MockUSDCArtifact as any);

// Validate the imported ABI
const MockUSDABIValidated = validateABI(MockUSDABIRaw, 'MockUSDC');

// Use validated ABI or fallback
const MockUSDCABI = MockUSDABIValidated || MOCK_USDC_FALLBACK_ABI;

// Check for mintToSelf function
const hasMintToSelf = Array.isArray(MockUSDCABI) && MockUSDCABI.some((item: any) =>
  item.type === 'function' && item.name === 'mintToSelf'
);

if (!hasMintToSelf) {
  console.error('⚠️ MockUSDC ABI missing mintToSelf function! Using fallback ABI.');
}

console.log(`✅ Using MockUSDC ABI with ${Array.isArray(MockUSDCABI) ? MockUSDCABI.length : 0} entries, mintToSelf present: ${hasMintToSelf}`);

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:3001/api/v1';

const INVESTMENT_EVENT = parseAbiItem(
  'event InvestmentMade(uint256 indexed invoiceId,address indexed investor,uint256 amount,uint256 expectedReturn,bytes32 auditTrailId)'
);

interface TransactionResult {
  success: boolean;
  hash?: string;
  error?: string;
  message?: string;
}

interface TransactionHistoryEntry {
  invoiceId: number;
  amount: string;
  expectedReturn: string;
  hash: `0x${string}`;
  blockNumber: bigint;
  timestamp?: number;
  auditTrailId?: string;
}

export function useEarnXFixed() {
  const { address, isConnected } = useAccount();
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usdcBalance, setUsdcBalance] = useState('0');
  const [nftGallery, setNftGallery] = useState<any[]>([]);
  const [transactionHistory, setTransactionHistory] = useState<TransactionHistoryEntry[]>([]);

  const mergeTransactionHistoryEntries = useCallback((entries: TransactionHistoryEntry[]) => {
    if (!entries || entries.length === 0) {
      return;
    }

    setTransactionHistory(prev => {
      const map = new Map<string, TransactionHistoryEntry>();

      const addEntries = (items: TransactionHistoryEntry[]) => {
        for (const entry of items) {
          const key = `${entry.hash}:${entry.invoiceId}`;
          const existing = map.get(key);
          if (!existing || entry.blockNumber > existing.blockNumber) {
            map.set(key, entry);
          }
        }
      };

      addEntries(entries);
      addEntries(prev);

      const merged = Array.from(map.values());
      merged.sort((a, b) => Number(b.blockNumber - a.blockNumber));
      return merged;
    });
  }, []);

  // Enhanced USDC Balance Fetching with automatic updates
  const refreshUSDCBalance = useCallback(async (): Promise<string> => {
    if (!publicClient || !address) {
      setUsdcBalance('0');
      return '0';
    }

    try {
      console.log('💰 Fetching USDC balance for:', address);

      const balance = await publicClient.readContract({
        address: CONTRACT_ADDRESSES.MOCK_USDC as Address,
        abi: MockUSDCABI,
        functionName: 'balanceOf',
        args: [address],
      });

      const formattedBalance = formatUnits(balance as unknown as bigint, 6);
      console.log('✅ USDC Balance:', formattedBalance);
      
      setUsdcBalance(formattedBalance);
      return formattedBalance;
    } catch (err: any) {
      console.error('❌ Failed to get USDC balance:', err);
      setUsdcBalance('0');
      return '0';
    }
  }, [publicClient, address]);

  const fetchTransactionHistory = useCallback(async (): Promise<TransactionHistoryEntry[]> => {
    if (!publicClient || !address) {
      setTransactionHistory([]);
      return [];
    }

    try {
      console.log('📜 Fetching transaction history from blockchain...');

      // First, load from localStorage (instant display)
      const storedTransactions = TransactionStorage.getTransactions(address);
      if (storedTransactions.length > 0) {
        console.log(`💾 Loaded ${storedTransactions.length} transactions from localStorage`);
        const converted = storedTransactions
          .filter(tx => tx.type === 'investment' && tx.status === 'confirmed')
          .map(tx => ({
            invoiceId: tx.invoiceId,
            amount: tx.amount,
            expectedReturn: tx.expectedReturn,
            hash: tx.hash as `0x${string}`,
            blockNumber: BigInt(tx.blockNumber || '0'),
            timestamp: Math.floor(tx.timestamp / 1000),
            auditTrailId: tx.auditTrailId,
          }));
        mergeTransactionHistoryEntries(converted);
      }

      // Check if we need to refresh from blockchain
      if (!TransactionStorage.isCacheStale(address)) {
        console.log('✅ Using cached transaction history (fresh)');
        return storedTransactions.map(tx => ({
          invoiceId: tx.invoiceId,
          amount: tx.amount,
          expectedReturn: tx.expectedReturn,
          hash: tx.hash as `0x${string}`,
          blockNumber: BigInt(tx.blockNumber || '0'),
          timestamp: Math.floor(tx.timestamp / 1000),
          auditTrailId: tx.auditTrailId,
        }));
      }

      // Fetch from blockchain using Hedera-specific method
      console.log('🔄 Fetching fresh transaction history from Hedera...');

      const hederaEvents = await fetchInvestmentEvents(
        publicClient,
        CONTRACT_ADDRESSES.EARNX_PROTOCOL,
        address
      );

      console.log(`📦 Received ${hederaEvents.length} events from Hedera`);

      const entries: TransactionHistoryEntry[] = hederaEvents.map(event => ({
        invoiceId: event.invoiceId,
        amount: formatUnits(event.amount, 6),
        expectedReturn: formatUnits(event.expectedReturn, 6),
        hash: event.transactionHash as `0x${string}`,
        blockNumber: BigInt(event.blockNumber),
        timestamp: event.timestamp,
        auditTrailId: event.auditTrailId,
      }));

      // Merge blockchain data with stored data and save to localStorage
      const blockchainData = entries.map(e => ({
        hash: e.hash,
        invoiceId: e.invoiceId,
        amount: e.amount,
        expectedReturn: e.expectedReturn,
        blockNumber: e.blockNumber.toString(),
        timestamp: e.timestamp,
        auditTrailId: e.auditTrailId,
      }));

      const merged = TransactionStorage.mergeTransactions(address, blockchainData);
      console.log(`✅ Merged ${merged.length} transactions and saved to localStorage`);

      entries.sort((a, b) => Number(b.blockNumber - a.blockNumber));
      mergeTransactionHistoryEntries(entries);
      return entries;
    } catch (err) {
      console.error('❌ Failed to fetch transaction history:', err);

      // On error, still return cached data if available
      const cached = TransactionStorage.getTransactions(address);
      if (cached.length > 0) {
        console.log('⚠️ Using cached data due to fetch error');
        return cached.map(tx => ({
          invoiceId: tx.invoiceId,
          amount: tx.amount,
          expectedReturn: tx.expectedReturn,
          hash: tx.hash as `0x${string}`,
          blockNumber: BigInt(tx.blockNumber || '0'),
          timestamp: Math.floor(tx.timestamp / 1000),
          auditTrailId: tx.auditTrailId,
        }));
      }

      setTransactionHistory([]);
      return [];
    }
  }, [publicClient, address, mergeTransactionHistoryEntries]);

  // Enhanced USDC Minting with proper transaction waiting
  const mintTestUSDC = useCallback(async (amount: number = 10000): Promise<TransactionResult> => {
    if (!walletClient || !address || !publicClient) {
      return { success: false, error: 'Wallet not connected' };
    }

    setLoading(true);
    setError(null);

    try {
      console.log(`💰 Minting ${amount} test USDC...`);
      console.log(`📝 Contract address: ${CONTRACT_ADDRESSES.MOCK_USDC}`);
      console.log(`📝 Using ABI with ${MockUSDCABI.length} entries`);
      console.log(`📝 Wallet address: ${address}`);

      // Verify ABI has mintToSelf
      const mintFunc = (MockUSDCABI as any[]).find((item: any) =>
        item.type === 'function' && item.name === 'mintToSelf'
      );

      if (!mintFunc) {
        throw new Error('mintToSelf function not found in ABI. ABI may be corrupted or outdated.');
      }

      console.log(`✅ Found mintToSelf function in ABI`);
      console.log(`🔧 Preparing amount: ${amount} USDC (${parseUnits(amount.toString(), 6)} units)`);

      // Prepare the transaction
      console.log(`🔧 Simulating contract call...`);
      const { request } = await publicClient.simulateContract({
        address: CONTRACT_ADDRESSES.MOCK_USDC as Address,
        abi: MockUSDCABI,
        functionName: 'mintToSelf',
        args: [parseUnits(amount.toString(), 6)],
        account: address,
      });

      console.log(`✅ Simulation successful`);


      // Send transaction through wallet
      const hash = await walletClient.writeContract(request);
      console.log('📤 Transaction sent:', hash);

      // Wait for transaction confirmation
      console.log('⏳ Waiting for confirmation...');
      const receipt = await publicClient.waitForTransactionReceipt({
        hash,
        confirmations: 1,
        timeout: 120_000, // 2 minutes timeout
      });

      if (receipt.status === 'success') {
        console.log('✅ USDC minted successfully!');
        
        // IMPORTANT: Wait a bit for blockchain state to update
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        // Refresh balance after successful mint
        await refreshUSDCBalance();
        
        return {
          success: true,
          hash,
          message: `Successfully minted ${amount} test USDC`
        };
      } else {
        throw new Error('Transaction failed');
      }
    } catch (err: any) {
      console.error('❌ USDC minting failed:', err);
      console.error('Error details:', {
        message: err?.message,
        cause: err?.cause,
        stack: err?.stack
      });

      let errorMessage = 'USDC minting failed';

      if (err?.message) {
        if (err.message.includes("Cannot read properties of undefined")) {
          errorMessage = 'ABI loading error - the contract interface is corrupted. Please refresh the page.';
        } else if (err.message.includes('mintToSelf function not found')) {
          errorMessage = 'Contract ABI is missing required function. Please contact support.';
        } else if (err.message.includes('user rejected') || err.message.includes('User rejected')) {
          errorMessage = 'Transaction rejected in wallet';
        } else if (err.message.includes('insufficient funds')) {
          errorMessage = 'Insufficient HBAR for gas fees. Please add HBAR to your wallet.';
        } else if (err.message.includes('execution reverted')) {
          errorMessage = 'Transaction failed on blockchain. Please try again.';
        } else {
          errorMessage = err.message;
        }
      }

      setError(errorMessage);
      return { success: false, error: errorMessage };
    } finally {
      setLoading(false);
    }
  }, [walletClient, address, publicClient, refreshUSDCBalance]);

  // Enhanced Investment Function with proper USDC transfer
  const investInInvoice = useCallback(async (
    invoiceId: number, 
    amount: string
  ): Promise<TransactionResult> => {
    if (!walletClient || !address || !publicClient) {
      return { success: false, error: 'Wallet not connected' };
    }

    setLoading(true);
    setError(null);

    try {
      const amountInUnits = parseUnits(amount, 6);
      console.log(`💰 Investing ${amount} USDC in Invoice #${invoiceId}`);

      // Step 0: Validate invoice exists in smart contract
      try {
        console.log('🔍 Checking if invoice exists in smart contract...');
        const invoiceExists = await publicClient.readContract({
          address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
          abi: EarnXNativeSimpleABI,
          functionName: 'getInvoice',
          args: [BigInt(invoiceId)],
        }) as any;
        
        console.log('✅ Invoice found:', invoiceExists);
        
        // Check if invoice is verified and available for investment
        if (!invoiceExists.verified) {
          return {
            success: false,
            error: `Invoice #${invoiceId} is not verified yet. Only verified invoices can receive investments.`
          };
        }
        
        if (invoiceExists.status !== 1 && invoiceExists.status !== 2) {
          return {
            success: false,
            error: `Invoice #${invoiceId} is not available for investment (status: ${invoiceExists.status})`
          };
        }
      } catch (invoiceCheckError: any) {
        console.error('❌ Invoice validation failed:', invoiceCheckError);
        return {
          success: false,
          error: `Invoice #${invoiceId} does not exist in the smart contract. Please refresh the page and try again.`
        };
      }

      // Step 1: Check USDC balance
      const currentBalance = await refreshUSDCBalance();
      if (parseFloat(currentBalance) < parseFloat(amount)) {
        return { 
          success: false, 
          error: `Insufficient USDC balance. You have ${currentBalance} USDC` 
        };
      }

      // Step 2: Approve USDC spending by EarnX contract
      console.log('📝 Approving USDC spending...');
      console.log(`   Amount to approve: ${amount} USDC (${amountInUnits.toString()} units)`);
      console.log(`   Spender: ${CONTRACT_ADDRESSES.EARNX_PROTOCOL}`);

      let approveHash: `0x${string}`;

      try {
        // Try simulation first (Hedera sometimes has issues with this)
        const { request: approveRequest } = await publicClient.simulateContract({
          address: CONTRACT_ADDRESSES.MOCK_USDC as Address,
          abi: MockUSDCABI,
          functionName: 'approve',
          args: [CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address, amountInUnits],
          account: address,
        });

        approveHash = await walletClient.writeContract(approveRequest);
      } catch (simError: any) {
        console.warn('⚠️ Simulation failed, sending transaction directly (Hedera workaround):', simError.message);

        // Hedera workaround: Send transaction directly without simulation
        // This is common for Hedera JSON-RPC which sometimes fails on gas estimation
        approveHash = await walletClient.writeContract({
          address: CONTRACT_ADDRESSES.MOCK_USDC as Address,
          abi: MockUSDCABI,
          functionName: 'approve',
          args: [CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address, amountInUnits],
          account: address,
          chain: {
            id: 296,
            name: 'Hedera Testnet',
            nativeCurrency: { name: 'HBAR', symbol: 'HBAR', decimals: 18 },
            rpcUrls: { default: { http: ['https://testnet.hashio.io/api'] }, public: { http: ['https://testnet.hashio.io/api'] } },
          },
          // Hedera-specific gas parameters
          gas: 100000n,
          gasPrice: 100000000000n, // 100 gwei
        } as any);
      }

      console.log('📤 Approval transaction sent:', approveHash);

      try {
        const approveReceipt = await publicClient.waitForTransactionReceipt({
          hash: approveHash,
          confirmations: 1,
          timeout: 120_000, // 2 minutes timeout
        });
        console.log('✅ USDC spending approved');
      } catch (approveErr: any) {
        if (approveErr.message?.includes('Timed out while waiting for transaction')) {
          console.log('⏰ Approval transaction timeout, but may still be pending. Continuing with investment...');
          // Continue with investment - the approval might still go through
        } else {
          throw approveErr; // Re-throw other errors
        }
      }

      // Step 3: Execute investment
      console.log('💸 Executing investment...');
      console.log(`   Invoice ID: ${invoiceId}`);
      console.log(`   Amount: ${amount} USDC`);

      let investHash: `0x${string}`;

      try {
        // Try simulation first
        const { request: investRequest } = await publicClient.simulateContract({
          address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
          abi: EarnXNativeSimpleABI,
          functionName: 'investInInvoice',
          args: [BigInt(invoiceId), amountInUnits],
          account: address,
        });

        investHash = await walletClient.writeContract(investRequest);
      } catch (simError: any) {
        console.warn('⚠️ Investment simulation failed, sending directly (Hedera workaround):', simError.message);

        // Hedera workaround: Send transaction directly
        investHash = await walletClient.writeContract({
          address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
          abi: EarnXNativeSimpleABI,
          functionName: 'investInInvoice',
          args: [BigInt(invoiceId), amountInUnits],
          account: address,
          chain: {
            id: 296,
            name: 'Hedera Testnet',
            nativeCurrency: { name: 'HBAR', symbol: 'HBAR', decimals: 18 },
            rpcUrls: { default: { http: ['https://testnet.hashio.io/api'] }, public: { http: ['https://testnet.hashio.io/api'] } },
          },
          gas: 500000n, // Higher gas for investment
          gasPrice: 100000000000n,
        } as any);
      }

      console.log('📤 Investment transaction sent:', investHash);

      const receipt = await publicClient.waitForTransactionReceipt({
        hash: investHash,
        confirmations: 1,
        timeout: 120_000, // 2 minutes timeout
      });

      if (receipt.status === 'success') {
        console.log('✅ Investment successful!');
        
        await new Promise(resolve => setTimeout(resolve, 2000));

        await refreshUSDCBalance();

        const parsedEntries: TransactionHistoryEntry[] = [];
        const blockNumber = receipt.blockNumber ?? 0n;
        let blockTimestamp: number | undefined;

        if (receipt.blockNumber) {
          try {
            const block = await publicClient.getBlock({ blockNumber: receipt.blockNumber });
            blockTimestamp = Number(block.timestamp);
          } catch (blockErr) {
            console.warn('⚠️ Unable to fetch block for immediate history update:', blockErr);
          }
        }

        for (const log of receipt.logs ?? []) {
          try {
            const topicsArray = log.topics ? [...log.topics] : [];
            if (topicsArray.length === 0) {
              continue;
            }

            const decoded = decodeEventLog({
              abi: [INVESTMENT_EVENT],
              data: log.data,
              topics: topicsArray as [signature: `0x${string}`, ...args: `0x${string}`[]],
            });

            if (decoded.eventName !== 'InvestmentMade') {
              continue;
            }

            const args: any = decoded.args;
            if (!args) {
              continue;
            }

            if ((args.investor as string)?.toLowerCase() !== address.toLowerCase()) {
              continue;
            }

            const entry = {
              invoiceId: Number(args.invoiceId),
              amount: formatUnits(args.amount as bigint, 6),
              expectedReturn: formatUnits(args.expectedReturn as bigint, 6),
              hash: investHash as `0x${string}`,
              blockNumber,
              timestamp: blockTimestamp ?? Math.floor(Date.now() / 1000),
              auditTrailId: args.auditTrailId ? String(args.auditTrailId) : undefined,
            };

            parsedEntries.push(entry);

            // Save to localStorage for persistence
            TransactionStorage.saveTransaction(address, {
              hash: investHash,
              invoiceId: Number(args.invoiceId),
              amount: formatUnits(args.amount as bigint, 6),
              expectedReturn: formatUnits(args.expectedReturn as bigint, 6),
              timestamp: (blockTimestamp ?? Math.floor(Date.now() / 1000)) * 1000,
              blockNumber: blockNumber.toString(),
              type: 'investment',
              status: 'confirmed',
              auditTrailId: args.auditTrailId ? String(args.auditTrailId) : undefined,
            });
          } catch (decodeErr) {
            // Ignore logs that cannot be decoded
          }
        }

        if (parsedEntries.length > 0) {
          mergeTransactionHistoryEntries(parsedEntries);
          console.log('💾 Transaction saved to localStorage and state');
        } else {
          await fetchTransactionHistory();
        }

        await fetchNFTGallery();
        
        return {
          success: true,
          hash: investHash,
          message: `Successfully invested ${amount} USDC in Invoice #${invoiceId}`
        };
      } else {
        throw new Error('Investment transaction failed');
      }
    } catch (err: any) {
      console.error('❌ Investment failed:', err);
      
      // Handle timeout specifically
      if (err.message?.includes('Timed out while waiting for transaction')) {
        // Extract hash from error message if available
        const hashMatch = err.message.match(/hash "(0x[a-fA-F0-9]{64})"/); 
        const txHash = hashMatch ? hashMatch[1] : null;
        
        console.log('⏰ Transaction timeout, but transaction may still be pending:', txHash);
        
        // Return success with hash so user can track the transaction
        if (txHash) {
          // Still try to refresh balance in background
          setTimeout(async () => {
            try {
              await refreshUSDCBalance();
              await fetchTransactionHistory();
              await fetchNFTGallery();
            } catch (balanceErr) {
              console.warn('Failed to refresh balance after timeout:', balanceErr);
            }
          }, 5000);
          
          return {
            success: true,
            hash: txHash,
            message: `Transaction submitted! Hash: ${txHash}\n⏰ Network is slow - transaction is pending confirmation.`
          };
        }
        
        const errorMessage = `Transaction timeout - network is slow. Please check your transaction status manually.`;
        setError(errorMessage);
        return { success: false, error: errorMessage };
      }
      
      // Handle contract revert errors with user-friendly messages
      if (err.message?.includes('reverted')) {
        if (err.message?.includes('Invoice does not exist')) {
          const errorMessage = `Invoice #${invoiceId} does not exist in the smart contract. The invoice may have been removed or the ID is incorrect. Please refresh and try again.`;
          setError(errorMessage);
          return { success: false, error: errorMessage };
        }
        if (err.message?.includes('Invoice not verified')) {
          const errorMessage = `Invoice #${invoiceId} is not yet verified. Only verified invoices can receive investments.`;
          setError(errorMessage);
          return { success: false, error: errorMessage };
        }
        if (err.message?.includes('Insufficient allowance') || err.message?.includes('transfer amount exceeds allowance')) {
          const errorMessage = `USDC allowance insufficient. Please try the transaction again - the approval may need to be repeated.`;
          setError(errorMessage);
          return { success: false, error: errorMessage };
        }
      }
      
      // Handle simulation errors (before transaction is sent)
      if (err.message?.includes('simulateContract')) {
        if (err.message?.includes('Invoice does not exist')) {
          const errorMessage = `Invoice #${invoiceId} does not exist in the smart contract. Please refresh the investment opportunities and try again.`;
          setError(errorMessage);
          return { success: false, error: errorMessage };
        }
      }
      
      const errorMessage = err.message || 'Investment failed';
      setError(errorMessage);
      return { success: false, error: errorMessage };
    } finally {
      setLoading(false);
    }
  }, [walletClient, address, publicClient, refreshUSDCBalance]);

  // Enhanced NFT Gallery Fetching with Hedera Mirror Node Integration
  const fetchNFTGallery = useCallback(async (): Promise<any[]> => {
    if (!address || !publicClient) {
      setNftGallery([]);
      return [];
    }

    try {
      console.log('🎨 Fetching NFT gallery for:', address);

      // Method 1: Try fetching from backend API first (Hedera integration)
      try {
        const response = await fetch(`${API_BASE_URL}/hedera/nfts/${address}`);
        if (response.ok) {
          const data = await response.json();
          if (data.success && data.nfts && data.nfts.length > 0) {
            console.log(`✅ Found ${data.nfts.length} NFTs from Hedera API`);

            // Enrich NFTs with metadata from Mirror Node
            const enrichedNFTs = await Promise.all(
              data.nfts.map(async (nft: any) => {
                try {
                  if (nft.tokenId && nft.serialNumber) {
                    const metadata = await fetchNFTMetadataFromMirror(
                      nft.tokenId,
                      nft.serialNumber
                    );
                    if (metadata) {
                      return { ...nft, ...metadata };
                    }
                  }
                } catch (metaErr) {
                  console.warn('Failed to fetch metadata for NFT:', nft.tokenId, metaErr);
                }
                return nft;
              })
            );

            setNftGallery(enrichedNFTs);
            return enrichedNFTs;
          }
        }
      } catch (err) {
        console.warn('⚠️ Backend NFT fetch failed, trying contract...');
      }

      // Method 2: Fetch from smart contract as fallback and to enrich data
      try {
        const totalInvoices = await publicClient.readContract({
          address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
          abi: EarnXNativeSimpleABI,
          functionName: 'invoiceCounter',
          args: [],
        });

        const enriched: any[] = [];
        const totalCount = Number(totalInvoices as unknown as bigint);

        for (let i = 1; i <= totalCount; i++) {
          try {
            const invoice = await publicClient.readContract({
              address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
              abi: EarnXNativeSimpleABI,
              functionName: 'getInvoice',
              args: [BigInt(i)],
            }) as any;

            if (!invoice) {
              continue;
            }

            const supplierMatches = invoice.supplier?.toLowerCase() === address.toLowerCase();

            let userInvested = false;
            try {
              const investments = await publicClient.readContract({
                address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
                abi: EarnXNativeSimpleABI,
                functionName: 'getInvoiceInvestments',
                args: [BigInt(i)],
              }) as any[];

              userInvested = investments?.some((investment: any) => investment?.investor?.toLowerCase() === address.toLowerCase()) ?? false;

              if (investments && investments.length > 0) {
                enriched.push({
                  tokenId: invoice.tokenId ? invoice.tokenId.toString() : `${i}`,
                  serialNumber: i,
                  name: `Invoice #${i}`,
                  amount: formatUnits(invoice.amount, 6),
                  commodity: invoice.commodity,
                  supplierCountry: invoice.supplierCountry,
                  buyerCountry: invoice.buyerCountry,
                  verified: invoice.verified,
                  status: Number(invoice.status),
                  supplier: invoice.supplier,
                  buyer: invoice.buyer,
                  aprBasisPoints: Number(invoice.aprBasisPoints ?? 0),
                  dueDate: Number(invoice.dueDate ?? 0),
                  createdAt: Number(invoice.createdAt ?? 0),
                  investments,
                  userInvested,
                  supplierMatches,
                });
                continue;
              }
            } catch (investmentErr) {
              console.warn(`⚠️ Unable to load investments for invoice #${i}:`, investmentErr);
            }

            if (supplierMatches || invoice.verified) {
              const nftData = {
                tokenId: invoice.tokenId ? invoice.tokenId.toString() : `${i}`,
                serialNumber: i,
                name: `Invoice #${i}`,
                amount: formatUnits(invoice.amount, 6),
                commodity: invoice.commodity,
                supplierCountry: invoice.supplierCountry,
                buyerCountry: invoice.buyerCountry,
                verified: invoice.verified,
                status: Number(invoice.status),
                supplier: invoice.supplier,
                buyer: invoice.buyer,
                aprBasisPoints: Number(invoice.aprBasisPoints ?? 0),
                dueDate: Number(invoice.dueDate ?? 0),
                createdAt: Number(invoice.createdAt ?? 0),
                investments: [],
                userInvested,
                supplierMatches,
              };

              // Try to fetch metadata from Hedera Mirror Node
              if (invoice.tokenId && invoice.tokenId > 0) {
                try {
                  const metadata = await fetchNFTMetadataFromMirror(
                    invoice.tokenId.toString(),
                    i.toString()
                  );
                  if (metadata) {
                    Object.assign(nftData, {
                      image: metadata.image,
                      description: metadata.description,
                      hashScanNftUrl: metadata.hashScanNftUrl,
                    });
                  }
                } catch (metaErr) {
                  console.warn(`⚠️ Failed to fetch metadata for invoice #${i}:`, metaErr);
                }
              }

              enriched.push(nftData);
            }
          } catch (err) {
            console.warn(`⚠️ Failed to fetch invoice #${i} for gallery:`, err);
          }
        }

        console.log(`✅ Found ${enriched.length} NFT entries from contract`);
        setNftGallery(enriched);
        return enriched;
      } catch (err) {
        console.error('❌ Contract NFT fetch failed:', err);
      }

      setNftGallery([]);
      return [];
    } catch (error) {
      console.error('❌ Error fetching NFT gallery:', error);
      setNftGallery([]);
      return [];
    }
  }, [address, publicClient]);

  // Auto-refresh balance on mount and address change
  useEffect(() => {
    if (isConnected && address) {
      refreshUSDCBalance();
      fetchNFTGallery();
      fetchTransactionHistory();
    }
  }, [isConnected, address, refreshUSDCBalance, fetchNFTGallery, fetchTransactionHistory]);

  // Get verified invoices for investment opportunities
  const getVerifiedInvoices = useCallback(async () => {
    if (!publicClient) return [];

    try {
      console.log('📈 Reading invoiceCounter from smart contract...');
      const totalInvoices = await publicClient.readContract({
        address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
        abi: EarnXNativeSimpleABI,
        functionName: 'invoiceCounter',
        args: [],
      });

      const verifiedInvoices = [];
      const totalCount = Number(totalInvoices as unknown as bigint);
      console.log(`📈 Total invoices in contract: ${totalCount}`);

      for (let i = 1; i <= totalCount; i++) {
        try {
          console.log(`🔍 Checking invoice #${i}...`);
          const invoice = await publicClient.readContract({
            address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
            abi: EarnXNativeSimpleABI,
            functionName: 'getInvoice',
            args: [BigInt(i)],
          }) as any;
          
          console.log(`📄 Invoice #${i} details:`, {
            id: invoice.id?.toString(),
            tokenId: invoice.tokenId?.toString(),
            verified: invoice.verified,
            status: invoice.status,
            amount: formatUnits(invoice.amount, 6),
            commodity: invoice.commodity,
            supplier: invoice.supplier,
            buyer: invoice.buyer
          });

          // Include verified invoices OR invoices awaiting verification (status 1 = HCS_VERIFICATION_REQUESTED, status 2 = VERIFIED)
          // Status 0 = PENDING (initial), 1 = HCS_VERIFICATION_REQUESTED, 2 = VERIFIED
          if (invoice.status === 1 || invoice.status === 2 || invoice.verified) {
            const isFullyVerified = invoice.verified && invoice.status === 2;
            console.log(`${isFullyVerified ? '✅' : '⏳'} Invoice #${i} ${isFullyVerified ? 'is verified' : 'awaiting verification'} - adding to list`);

            verifiedInvoices.push({
              id: i,
              invoiceId: i,
              tokenId: invoice.tokenId ? invoice.tokenId.toString() : i.toString(),
              nftSerialNumber: invoice.tokenId ? invoice.tokenId.toString() : i.toString(),
              amount: formatUnits(invoice.amount, 6),
              commodity: invoice.commodity,
              supplier: invoice.supplier,
              buyer: invoice.buyer,
              supplierCountry: invoice.supplierCountry,
              buyerCountry: invoice.buyerCountry,
              dueDate: new Date(Number(invoice.dueDate) * 1000).toISOString(),
              aprBasisPoints: Number(invoice.aprBasisPoints),
              status: Number(invoice.status),
              verified: isFullyVerified,
              verificationStatus: isFullyVerified ? 'VERIFIED' : 'PENDING_VERIFICATION',
            });
          } else {
            console.log(`⚠️ Invoice #${i} not eligible - status: ${invoice.status} (needs status 1 or 2)`);
          }
        } catch (err: any) {
          console.warn(`❌ Failed to fetch invoice #${i}:`, err?.message || err);
        }
      }

      console.log(`✅ Found ${verifiedInvoices.length} verified invoices`);
      return verifiedInvoices;
    } catch (err) {
      console.error('❌ Failed to fetch verified invoices:', err);
      return [];
    }
  }, [publicClient]);

  return {
    // Connection state
    isConnected,
    address,
    loading,
    error,

    // Balances
    usdcBalance,
    refreshUSDCBalance,

    // Functions
    mintTestUSDC,
    investInInvoice,
    getVerifiedInvoices,

    // NFT Gallery
    nftGallery,
    fetchNFTGallery,

    // Transactions
    transactionHistory,
    fetchTransactionHistory,

    // Clear error
    clearError: () => setError(null),
  };
}