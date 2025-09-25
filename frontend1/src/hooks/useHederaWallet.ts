// useHederaWallet Hook - React integration for Hedera wallets
import { useState, useEffect, useCallback } from 'react';
import { hederaWallet, AccountBalance } from '../services/hederaWalletSimple';
// No direct Hedera SDK imports needed - handled by hederaWallet service

// Token configuration
const INVOICE_NFT_TOKEN_ID = '0.0.6903867';
const INVESTMENT_TOKEN_ID = '0.0.6903868';
const BACKEND_ACCOUNT_ID = '0.0.5785411';

export interface UseHederaWalletReturn {
  // Connection state
  isConnected: boolean;
  isConnecting: boolean;
  accountId: string | null;
  
  // Balance
  hbarBalance: string;
  tokenBalances: Map<string, number>;
  
  // Actions
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  
  // Token operations
  associateTokens: () => Promise<void>;
  checkTokenAssociation: () => Promise<{ nft: boolean; investment: boolean }>;
  
  // NFT operations
  getNFTs: () => Promise<any[]>;
  
  // Investment operations
  investInInvoice: (invoiceId: string, amount: number) => Promise<string>;
  
  // Refresh
  refreshBalance: () => Promise<void>;
  
  // Error state
  error: string | null;
}

export function useHederaWallet(): UseHederaWalletReturn {
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [hbarBalance, setHbarBalance] = useState('0');
  const [tokenBalances, setTokenBalances] = useState<Map<string, number>>(new Map());
  const [error, setError] = useState<string | null>(null);

  // Initialize wallet service
  useEffect(() => {
    const init = async () => {
      try {
        await hederaWallet.init();
        const connected = hederaWallet.isConnected();
        setIsConnected(connected);
        
        if (connected) {
          const id = hederaWallet.getAccountId();
          setAccountId(id);
          await refreshBalance();
        }
      } catch (err) {
        console.error('Failed to initialize wallet:', err);
        setError('Failed to initialize wallet');
      }
    };

    init();
  }, []);

  // Refresh balance
  const refreshBalance = useCallback(async () => {
    if (!isConnected) return;

    try {
      const balance = await hederaWallet.getBalance();
      setHbarBalance(balance.hbars);
      setTokenBalances(balance.tokens);
    } catch (err) {
      console.error('Failed to refresh balance:', err);
      setError('Failed to refresh balance');
    }
  }, [isConnected]);

  // Connect wallet
  const connect = useCallback(async () => {
    setIsConnecting(true);
    setError(null);

    try {
      const accountId = await hederaWallet.connectWallet();
      setAccountId(accountId);
      setIsConnected(true);
      await refreshBalance();
    } catch (err: any) {
      console.error('Failed to connect wallet:', err);
      setError(err.message || 'Failed to connect wallet');
    } finally {
      setIsConnecting(false);
    }
  }, [refreshBalance]);

  // Disconnect wallet
  const disconnect = useCallback(async () => {
    try {
      await hederaWallet.disconnect();
      setIsConnected(false);
      setAccountId(null);
      setHbarBalance('0');
      setTokenBalances(new Map());
    } catch (err) {
      console.error('Failed to disconnect wallet:', err);
      setError('Failed to disconnect wallet');
    }
  }, []);

  // Associate tokens with account
  const associateTokens = useCallback(async () => {
    if (!isConnected) throw new Error('Wallet not connected');

    try {
      const association = await hederaWallet.checkTokenAssociation();
      const tokensToAssociate = [];
      
      if (!association.nftAssociated) {
        tokensToAssociate.push(INVOICE_NFT_TOKEN_ID);
      }
      
      if (!association.investmentTokenAssociated) {
        tokensToAssociate.push(INVESTMENT_TOKEN_ID);
      }

      if (tokensToAssociate.length > 0) {
        await hederaWallet.associateTokens(tokensToAssociate);
        await refreshBalance();
      }
    } catch (err: any) {
      console.error('Failed to associate tokens:', err);
      setError(err.message || 'Failed to associate tokens');
      throw err;
    }
  }, [isConnected, refreshBalance]);

  // Check token association
  const checkTokenAssociation = useCallback(async () => {
    if (!isConnected) return { nft: false, investment: false };

    try {
      const result = await hederaWallet.checkTokenAssociation();
      return {
        nft: result.nftAssociated,
        investment: result.investmentTokenAssociated
      };
    } catch (err) {
      console.error('Failed to check token association:', err);
      return { nft: false, investment: false };
    }
  }, [isConnected]);

  // Get user's NFTs
  const getNFTs = useCallback(async () => {
    if (!accountId) return [];

    try {
      // Call backend API to get NFTs for account
      const response = await fetch(
        `${process.env.REACT_APP_API_URL}/hedera/nfts/${accountId}`
      );
      
      if (!response.ok) throw new Error('Failed to fetch NFTs');
      
      const data = await response.json();
      return data.nfts || [];
    } catch (err) {
      console.error('Failed to get NFTs:', err);
      setError('Failed to get NFTs');
      return [];
    }
  }, [accountId]);

  // Invest in invoice (mint investment tokens)
  const investInInvoice = useCallback(async (
    invoiceId: string, 
    amount: number
  ): Promise<string> => {
    if (!accountId) throw new Error('Wallet not connected');

    try {
      // First, ensure tokens are associated
      await associateTokens();

      // Transfer HBAR to backend for investment
      const txId = await hederaWallet.transferHbar(BACKEND_ACCOUNT_ID, amount);

      // Call backend to process the investment
      const response = await fetch(
        `${process.env.REACT_APP_API_URL}/hedera/investment/process`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            invoiceId,
            investor: accountId,
            amount: amount.toString(),
            transactionId: txId,
            expectedReturn: (amount * 1.12).toString(),
            maturityDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString()
          })
        }
      );

      if (!response.ok) throw new Error('Failed to process investment');

      const result = await response.json();
      
      // Refresh balance after investment
      await refreshBalance();

      return result.transactionId;
    } catch (err: any) {
      console.error('Failed to invest:', err);
      setError(err.message || 'Failed to invest');
      throw err;
    }
  }, [accountId, associateTokens, refreshBalance]);

  return {
    // Connection state
    isConnected,
    isConnecting,
    accountId,
    
    // Balance
    hbarBalance,
    tokenBalances,
    
    // Actions
    connect,
    disconnect,
    
    // Token operations
    associateTokens,
    checkTokenAssociation,
    
    // NFT operations
    getNFTs,
    
    // Investment operations
    investInInvoice,
    
    // Refresh
    refreshBalance,
    
    // Error state
    error
  };
}