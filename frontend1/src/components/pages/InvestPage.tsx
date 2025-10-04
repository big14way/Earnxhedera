// components/pages/InvestPage.tsx - Simplified Investment Page for EarnX
import React, { useState, useEffect, useCallback } from 'react';
import {
  DollarSign, TrendingUp, FileText, AlertCircle, CheckCircle,
  ExternalLink, Loader2, RefreshCw, Zap, Hash, Clock, Users, Info
} from 'lucide-react';
import { useEarnX } from '../../hooks/useEarnX';
import { useEarnXFixed } from '../../hooks/useEarnXFixed';
import { apiService } from '../../services/api';
import { HEDERA_TESTNET, HEDERA_TESTNET_CONFIG } from '../../config/constants';

interface InvestmentOpportunity {
  id: number;
  amount: string;
  commodity: string;
  supplierCountry: string;
  buyerCountry: string;
  dueDate: string;
  riskScore: number;
  expectedReturn: string;
  status: 'active' | 'funded' | 'completed';
  verified?: boolean;
  verificationStatus?: string;
  nftTokenId?: string;
  nftSerialNumber?: string;
  hashScanUrl?: string;
  supplier?: string;
  buyer?: string;
}

type StatusMessage = {
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
  hash?: `0x${string}`;
  explorerUrl?: string;
};

export default function InvestPage() {
  const {
    totalInvoices,
    ethPrice,
    usdcPrice,
    lastTxHash,
    lastTxUrl,
    isCorrectNetwork,
    networkInfo,
    verifyInvoice: verifyInvoiceFromEarnX
  } = useEarnX();

  const {
    isConnected,
    address,
    error,
    usdcBalance,
    mintTestUSDC,
    investInInvoice,
    getVerifiedInvoices,
    refreshUSDCBalance,
    transactionHistory,
    fetchTransactionHistory
  } = useEarnXFixed();

  const [opportunities, setOpportunities] = useState<InvestmentOpportunity[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<number | null>(null);
  const [investmentAmount, setInvestmentAmount] = useState('');
  const [isInvesting, setIsInvesting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<StatusMessage | null>(null);
  const [isMintingUSDC, setIsMintingUSDC] = useState(false);
  const [isRefreshingHistory, setIsRefreshingHistory] = useState(false);

  // Handle USDC minting
  const handleMintUSDC = async (amount: number = 10000) => {
    console.log(`🎯 Mint USDC button clicked - Amount: ${amount}`);
    setIsMintingUSDC(true);
    setStatusMessage({ type: 'info', message: 'Preparing to mint USDC...' });

    try {
      console.log('💰 Calling mintTestUSDC...');
      const result = await mintTestUSDC(amount);
      console.log('📊 Result:', result);

      if (result.success) {
        setStatusMessage({
          type: 'success',
          message: `Successfully minted ${amount} test USDC!`,
          hash: result.hash as `0x${string}` | undefined,
          explorerUrl: result.hash ? `https://hashscan.io/testnet/transaction/${result.hash}` : undefined,
        });
        await refreshUSDCBalance();
      } else {
        console.error('❌ Mint failed:', result.error);
        setStatusMessage({
          type: 'error',
          message: result.error || 'Failed to mint USDC',
        });
      }
    } catch (error: any) {
      console.error('❌ Mint error:', error);
      let msg = 'Failed to mint USDC. ';
      if (error?.message?.includes('undefined')) msg += 'Page loading error - refresh and try again.';
      else if (error?.message?.includes('rejected')) msg += 'Transaction rejected.';
      else msg += (error?.message || 'Unknown error.');

      setStatusMessage({ type: 'error', message: msg });
    } finally {
      setIsMintingUSDC(false);
    }
  };

  // Load data on mount and when connection changes
  const loadInvestmentOpportunities = useCallback(async () => {
    try {
      console.log('📆 Loading investment opportunities...');

      const consolidated: InvestmentOpportunity[] = [];

      const isEligibleOpportunity = (invoiceData: any) => {
        if (!invoiceData) {
          return true;
        }

        // Accept invoices that are pending verification (status 1) OR verified (status 2)
        const rawStatus = invoiceData.status ?? invoiceData.verificationStatus ?? invoiceData.state;
        if (typeof rawStatus === 'number') {
          // Status 0 = PENDING, 1 = HCS_VERIFICATION_REQUESTED, 2 = VERIFIED
          return rawStatus === 1 || rawStatus === 2;
        }

        if (typeof rawStatus === 'string') {
          const normalizedStatus = rawStatus.toUpperCase();
          const inactiveStatuses = new Set(['REJECTED', 'PAID', 'COMPLETED', 'CLOSED', 'DEFAULTED']);
          if (inactiveStatuses.has(normalizedStatus)) {
            return false;
          }

          const activeStatuses = new Set(['PENDING_VERIFICATION', 'VERIFIED', 'ACTIVE', 'FUNDING', 'AVAILABLE', 'OPEN', 'HCS_VERIFICATION_REQUESTED']);
          if (activeStatuses.has(normalizedStatus)) {
            return true;
          }
        }

        // If verified flag exists, check it
        if ('verified' in invoiceData) {
          return invoiceData.verified === true || invoiceData.verificationStatus === 'PENDING_VERIFICATION';
        }

        return true;
      };

      try {
        const apiInvoices = await apiService.getOnChainInvoices();
        for (let i = 0; i < apiInvoices.length; i++) {
          const invoice = apiInvoices[i];
          const invoiceData = invoice as any;
          let id = parseInt(invoice.invoiceId || invoice.id);
          if (!id || isNaN(id)) {
            console.warn('⚠️ Invalid invoice ID from API, skipping', invoice);
            continue;
          }

          if (!isEligibleOpportunity(invoiceData)) {
            continue;
          }

          consolidated.push({
            id,
            amount: invoice.amount,
            commodity: invoice.commodity,
            supplierCountry: invoice.supplierCountry,
            buyerCountry: invoice.buyerCountry,
            dueDate: invoice.dueDate ? (typeof invoice.dueDate === 'string' ? invoice.dueDate.split('T')[0] : new Date(invoice.dueDate).toISOString().split('T')[0]) : new Date().toISOString().split('T')[0],
            riskScore: invoice.aprBasisPoints ? invoice.aprBasisPoints / 100 : 12,
            expectedReturn: invoice.aprBasisPoints ? (invoice.aprBasisPoints / 100).toFixed(1) : invoice.expectedReturn || '12.0',
            status: 'active',
            nftTokenId: invoiceData?.nftTokenId ? String(invoiceData.nftTokenId) : undefined,
            nftSerialNumber: invoiceData?.nftSerialNumber ? String(invoiceData.nftSerialNumber) : undefined,
            hashScanUrl: invoiceData?.hashScanUrl,
          });
        }
      } catch (apiError) {
        console.warn('⚠️ API invoice fetch failed; continuing with contract data', apiError);
      }

      try {
        console.log('🔗 Fetching invoices from contract...');
        const contractInvoices = await getVerifiedInvoices();
        console.log(`📄 Received ${contractInvoices?.length || 0} invoices from contract`);

        if (contractInvoices && Array.isArray(contractInvoices)) {
          for (const invoice of contractInvoices) {
            if (!invoice) continue;

            const invoiceData = invoice as any;
            const id = Number(invoice.invoiceId || invoice.id);
            if (!id || isNaN(id)) {
              continue;
            }

            if (!isEligibleOpportunity(invoiceData)) {
              continue;
            }

            consolidated.push({
              id,
              amount: invoice.amount,
              commodity: invoice.commodity,
              supplierCountry: invoice.supplierCountry,
              buyerCountry: invoice.buyerCountry,
              dueDate: invoice.dueDate ? (typeof invoice.dueDate === 'string' ? invoice.dueDate.split('T')[0] : new Date(invoice.dueDate).toISOString().split('T')[0]) : new Date().toISOString().split('T')[0],
              riskScore: invoice.aprBasisPoints ? invoice.aprBasisPoints / 100 : 12,
              expectedReturn: invoice.aprBasisPoints ? (invoice.aprBasisPoints / 100).toFixed(1) : '12.0',
              status: 'active',
              verified: invoiceData?.verified,
              verificationStatus: invoiceData?.verificationStatus,
              nftTokenId: invoiceData?.nftTokenId ? String(invoiceData.nftTokenId) : undefined,
              nftSerialNumber: invoiceData?.nftSerialNumber ? String(invoiceData.nftSerialNumber) : undefined,
              hashScanUrl: invoiceData?.hashScanUrl,
              supplier: invoiceData?.supplier,
              buyer: invoiceData?.buyer,
            });
          }
        }
        console.log(`✅ Added ${consolidated.length} total opportunities (API + Contract)`);
      } catch (contractError: any) {
        console.error('❌ Contract invoice fetch failed:', contractError);
        console.error('Error details:', contractError?.message || contractError);
        // Continue execution - don't let contract errors block the page
      }

      const unique = new Map<number, InvestmentOpportunity>();
      for (const opportunity of consolidated) {
        if (!opportunity || !opportunity.id || isNaN(opportunity.id)) {
          continue;
        }
        unique.set(opportunity.id, opportunity);
      }

      const finalList = Array.from(unique.values());
      setOpportunities(finalList);

      setStatusMessage(prev => {
        const preserveCurrent = prev && (prev.type === 'success' || prev.type === 'warning');

        if (finalList.length === 0) {
          if (preserveCurrent) {
            return prev;
          }

          return {
            type: 'info',
            message: 'No verified invoices available for investment yet. Please check back later or submit an invoice to get started.',
            hash: undefined,
            explorerUrl: undefined,
          };
        }

        if (preserveCurrent) {
          return prev;
        }

        return null;
      });
    } catch (err) {
      console.error('❌ Failed to load investment opportunities:', err);
      setStatusMessage({
        type: 'error',
        message: 'Failed to load investment opportunities. Please try again.',
        hash: undefined,
        explorerUrl: undefined,
      });
    }
  }, [getVerifiedInvoices]);

  useEffect(() => {
    if (!isConnected) {
      return;
    }

    console.log('🔄 InvestPage: Loading data...');
    loadInvestmentOpportunities();
    refreshUSDCBalance();

    // Fetch transaction history and log the result
    fetchTransactionHistory().then(history => {
      console.log('📜 Transaction history loaded:', history?.length || 0, 'transactions');
      if (history && history.length > 0) {
        console.log('First transaction:', history[0]);
      }
    });
  }, [isConnected, lastTxHash, loadInvestmentOpportunities, refreshUSDCBalance, fetchTransactionHistory]);

  const formatTimestamp = (timestamp?: number) => {
    if (!timestamp) {
      return 'Pending confirmation';
    }

    return new Date(timestamp * 1000).toLocaleString();
  };

  const handleRefreshHistory = async () => {
    setIsRefreshingHistory(true);
    try {
      await fetchTransactionHistory();
    } finally {
      setIsRefreshingHistory(false);
    }
  };

  // Calculate potential returns
  const handleInvest = async (invoiceId: number, amount: string) => {
    if (!isConnected || !isCorrectNetwork) {
      setStatusMessage({
        type: 'error',
        message: 'Please connect to Hedera Testnet',
        hash: undefined,
        explorerUrl: undefined,
      });
      return;
    }

    setIsInvesting(true);
    setStatusMessage(null);

    try {
      console.log(`💰 Processing wallet investment of ${amount} USDC in Invoice #${invoiceId}`);
      
      // Use the fixed investInInvoice function that handles wallet transactions
      const result = await investInInvoice(invoiceId, amount);

      if (result.success) {
        // Determine if this was a timeout success or normal success
        const isTimeoutSuccess = result.message?.includes('⏰ Network is slow');
        
        setStatusMessage({
          type: isTimeoutSuccess ? 'warning' : 'success',
          message: isTimeoutSuccess ? 
            `⏰ Transaction submitted but network is slow! The transaction is pending - your USDC balance will update when confirmed.` :
            `✅ Investment successful! ${amount} USDC invested in Invoice #${invoiceId}`,
          hash: result.hash as `0x${string}` | undefined,
          explorerUrl: result.hash ? `https://hashscan.io/testnet/transaction/${result.hash}` : undefined,
        });
        
        // Always refresh opportunities and close modal
        await loadInvestmentOpportunities();
        setSelectedInvoice(null);
        setInvestmentAmount('');
        await refreshUSDCBalance();
        
        // Open transaction on block explorer
        if (result.hash) {
          const explorerUrl = `https://hashscan.io/testnet/transaction/${result.hash}`;
          window.open(explorerUrl, '_blank');
        }
        
        // If timeout success, periodically check balance
        if (isTimeoutSuccess) {
          console.log('⏰ Setting up balance refresh check for timeout transaction');
          const checkBalance = async () => {
            try {
              await refreshUSDCBalance();
            } catch (err) {
              console.warn('Balance refresh check failed:', err);
            }
          };
          
          // Check balance every 15 seconds for up to 3 minutes
          let checks = 0;
          const maxChecks = 12;
          const checkInterval = setInterval(async () => {
            checks++;
            await checkBalance();
            
            if (checks >= maxChecks) {
              clearInterval(checkInterval);
              console.log('⏰ Stopped balance refresh checks');
            }
          }, 15000);
        }
      } else {
        setStatusMessage({
          type: 'error',
          message: result.error || 'Investment failed',
          hash: undefined,
          explorerUrl: undefined,
        });
      }
    } catch (error) {
      console.error('Investment error:', error);
      setStatusMessage({
        type: 'error',
        message: error instanceof Error ? error.message : 'Investment failed',
        hash: undefined,
        explorerUrl: undefined,
      });
    } finally {
      setIsInvesting(false);
    }
  };

  // If not connected, show connection prompt
  if (!isConnected) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-emerald-50 flex items-center justify-center">
        <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full border border-gray-100">
          <div className="text-center">
            <div className="w-16 h-16 bg-gradient-to-r from-green-500 to-blue-500 rounded-full flex items-center justify-center mx-auto mb-6">
              <DollarSign className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-3xl font-bold text-gray-800 mb-2">
              Investment Dashboard
            </h1>
            <p className="text-gray-600 mb-6">
              Connect your wallet to view investment opportunities
            </p>
            
            <button
              onClick={() => window.ethereum?.request({ method: 'eth_requestAccounts' })}
              className="w-full bg-gradient-to-r from-green-600 to-blue-600 text-white py-3 px-6 rounded-xl hover:from-green-700 hover:to-blue-700 transition-all duration-200 font-medium"
            >
              Connect Wallet
            </button>
          </div>
        </div>
      </div>
    );
  }

  // If wrong network, show network switch prompt
  if (!isCorrectNetwork) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-emerald-50 flex items-center justify-center">
        <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full border border-gray-100">
          <div className="text-center">
            <div className="w-16 h-16 bg-gradient-to-r from-red-500 to-orange-500 rounded-full flex items-center justify-center mx-auto mb-6">
              <AlertCircle className="w-8 h-8 text-white" />
            </div>
            <h2 className="text-2xl font-bold text-gray-800 mb-2">
              Wrong Network
            </h2>
            <p className="text-gray-600 mb-6">
              Please switch to Hedera Testnet to continue
            </p>
            
            <div className="bg-red-50 p-4 rounded-xl mb-6">
              <div className="text-sm text-red-700">
                <p>Required: {HEDERA_TESTNET.name} ({HEDERA_TESTNET.chainId})</p>
                <p>Current: {networkInfo.name}</p>
              </div>
            </div>
            
            <button
              onClick={() => {
                window.ethereum?.request({
                  method: 'wallet_switchEthereumChain',
                  params: [{ chainId: HEDERA_TESTNET_CONFIG.chainId }],
                });
              }}
              className="w-full bg-gradient-to-r from-red-600 to-orange-600 text-white py-3 px-6 rounded-xl hover:from-red-700 hover:to-orange-700 transition-all duration-200 font-medium"
            >
              Switch to Hedera Testnet
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-emerald-50">
      <div className="container mx-auto px-4 py-8 max-w-6xl">
        {/* Header */}
        <div className="bg-white rounded-2xl shadow-lg p-6 mb-8 border border-gray-100">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-800 mb-2">
                💰 Investment Dashboard
              </h1>
              <p className="text-gray-600">Invest in African trade finance opportunities</p>
            </div>
            <div className="text-right">
              <div className="flex items-center space-x-2 bg-green-50 px-3 py-2 rounded-lg mb-2">
                <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                <span className="text-sm font-medium text-green-700">{HEDERA_TESTNET.name}</span>
                
              </div>
              <p className="text-sm text-gray-500">Connected: {address?.slice(0, 6)}...{address?.slice(-4)}</p>
            </div>
          </div>
        </div>

        {/* Protocol Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <div className="bg-white p-6 rounded-xl shadow-lg border border-gray-100">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Invoices</p>
                <p className="text-2xl font-bold text-gray-900">{totalInvoices?.toString() || '0'}</p>
              </div>
              <FileText className="w-8 h-8 text-blue-500" />
            </div>
          </div>

          <div className="bg-white p-6 rounded-xl shadow-lg border border-gray-100">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">ETH Price</p>
                <p className="text-2xl font-bold text-gray-900">${parseFloat(ethPrice).toFixed(0)}</p>
              </div>
              <TrendingUp className="w-8 h-8 text-green-500" />
            </div>
          </div>

          <div className="bg-white p-6 rounded-xl shadow-lg border border-gray-100">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">USDC Price</p>
                <p className="text-2xl font-bold text-gray-900">${parseFloat(usdcPrice).toFixed(2)}</p>
              </div>
              <DollarSign className="w-8 h-8 text-blue-500" />
            </div>
          </div>

          <div className="bg-white p-6 rounded-xl shadow-lg border border-gray-100">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Active Opportunities</p>
                <p className="text-2xl font-bold text-gray-900">{opportunities.length}</p>
              </div>
              <Zap className="w-8 h-8 text-yellow-500" />
            </div>
          </div>
        </div>

        {/* Error Display */}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl mb-6">
            <div className="flex items-center space-x-2">
              <AlertCircle className="w-5 h-5" />
              <span>{error}</span>
            </div>
          </div>
        )}

        {/* Status Message */}
        {statusMessage && (
          <div className={`border px-4 py-3 rounded-xl mb-6 ${
            statusMessage.type === 'success'
              ? 'bg-green-50 border-green-200 text-green-700'
              : statusMessage.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-700'
              : statusMessage.type === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-700'
              : 'bg-blue-50 border-blue-200 text-blue-700'
          }`}>
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex items-start space-x-2">
                {statusMessage.type === 'success' ? (
                  <CheckCircle className="w-5 h-5 mt-0.5" />
                ) : statusMessage.type === 'error' ? (
                  <AlertCircle className="w-5 h-5 mt-0.5" />
                ) : statusMessage.type === 'warning' ? (
                  <Clock className="w-5 h-5 mt-0.5" />
                ) : (
                  <Info className="w-5 h-5 mt-0.5" />
                )}
                <div className="space-y-2">
                  <p className="whitespace-pre-line text-sm leading-relaxed">{statusMessage.message}</p>
                  {statusMessage.hash && (
                    <p className="text-xs text-gray-500">
                      Tx Hash: <span className="font-mono break-all">{statusMessage.hash}</span>
                    </p>
                  )}
                </div>
              </div>

              {statusMessage.explorerUrl && (
                <a
                  href={statusMessage.explorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center space-x-2 px-4 py-2 bg-white/70 hover:bg-white text-blue-700 rounded-lg transition-colors border border-blue-200"
                >
                  <Hash className="w-4 h-4" />
                  <span>View on HashScan</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>
        )}

        {/* USDC Management Section */}
        <div className="bg-white rounded-2xl shadow-lg p-6 mb-8 border border-gray-100">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold text-gray-800 mb-2">💰 USDC Balance</h2>
              <p className="text-gray-600">Manage your test USDC for investments</p>
            </div>
            <div className="text-right">
              <p className="text-sm text-gray-500 mb-1">Your Balance</p>
              <p className="text-2xl font-bold text-green-600">{parseFloat(usdcBalance).toLocaleString()} USDC</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              onClick={() => handleMintUSDC(1000)}
              disabled={isMintingUSDC}
              className="bg-blue-600 text-white px-4 py-3 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isMintingUSDC ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <DollarSign className="w-4 h-4" />
              )}
              Mint 1,000 USDC
            </button>

            <button
              onClick={() => handleMintUSDC(5000)}
              disabled={isMintingUSDC}
              className="bg-green-600 text-white px-4 py-3 rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isMintingUSDC ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <DollarSign className="w-4 h-4" />
              )}
              Mint 5,000 USDC
            </button>

            <button
              onClick={() => handleMintUSDC(10000)}
              disabled={isMintingUSDC}
              className="bg-purple-600 text-white px-4 py-3 rounded-lg hover:bg-purple-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isMintingUSDC ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <DollarSign className="w-4 h-4" />
              )}
              Mint 10,000 USDC
            </button>
          </div>

          <div className="mt-4 p-4 bg-blue-50 rounded-lg">
            <div className="flex items-start gap-3">
              <Info className="w-5 h-5 text-blue-600 mt-0.5" />
              <div className="text-sm text-blue-800">
                <p className="font-medium mb-1">Test USDC for Hedera Testnet</p>
                <p>This is test USDC for development purposes. Use it to invest in verified trade invoices and earn returns.</p>
              </div>
            </div>
          </div>
        </div>

        {/* Transaction History */}
        <div className="bg-white rounded-2xl shadow-lg p-6 mb-8 border border-gray-100">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-2xl font-bold text-gray-800">On-Chain Transaction History</h2>
              <p className="text-gray-600">Track your EarnX investments with direct HashScan links</p>
            </div>
            <button
              onClick={handleRefreshHistory}
              disabled={isRefreshingHistory}
              className="flex items-center space-x-2 px-4 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg transition-colors disabled:opacity-60"
            >
              {isRefreshingHistory ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>{isRefreshingHistory ? 'Refreshing...' : 'Refresh'}</span>
            </button>
          </div>

          {/* Debug info - remove in production */}
          {process.env.NODE_ENV === 'development' && (
            <div className="text-xs text-gray-500 mb-2">
              Debug: {transactionHistory.length} transactions found | Connected: {isConnected.toString()} | Address: {address?.slice(0, 10)}...
            </div>
          )}

          {transactionHistory.length === 0 ? (
            <div className="bg-gray-50 border border-dashed border-gray-200 rounded-xl p-6 text-center">
              <p className="text-gray-600">No on-chain investments recorded yet. Complete an investment to see it appear here.</p>
              <p className="text-sm text-gray-500 mt-2">Connected wallet: {address ? `${address.slice(0, 6)}...${address.slice(-4)}` : 'Not connected'}</p>
            </div>
          ) : (
            <div className="space-y-4">
              {transactionHistory.map((tx) => (
                <div key={`${tx.hash}-${tx.invoiceId}`} className="border border-gray-200 rounded-xl p-5 hover:border-emerald-300 transition-colors">
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-4">
                    <div>
                      <p className="text-sm text-gray-500">Invoice</p>
                      <p className="text-xl font-semibold text-gray-800">#{tx.invoiceId}</p>
                    </div>
                    {tx.hash && tx.hash !== '0x' ? (
                      <a
                        href={`https://hashscan.io/testnet/transaction/${tx.hash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center space-x-2 px-4 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg transition-colors"
                      >
                        <Hash className="w-4 h-4" />
                        <span>View on HashScan</span>
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    ) : (
                      <span className="text-sm text-gray-500">Awaiting transaction hash...</span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-sm">
                    <div>
                      <p className="text-gray-500">Invested Amount</p>
                      <p className="text-gray-900 font-medium">{tx.amount} USDC</p>
                    </div>
                    <div>
                      <p className="text-gray-500">Expected Return</p>
                      <p className="text-gray-900 font-medium">{tx.expectedReturn} USDC</p>
                    </div>
                    <div>
                      <p className="text-gray-500">Block</p>
                      <p className="text-gray-900 font-medium">{tx.blockNumber?.toString()}</p>
                    </div>
                    <div>
                      <p className="text-gray-500">Timestamp</p>
                      <p className="text-gray-900 font-medium">{formatTimestamp(tx.timestamp)}</p>
                    </div>
                  </div>

                  {tx.auditTrailId && (
                    <div className="mt-3 text-xs text-gray-500">
                      <span className="font-medium">Audit Trail:</span> {tx.auditTrailId}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Investment Opportunities */}
        <div className="bg-white rounded-2xl shadow-lg p-6 border border-gray-100">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-gray-800">Investment Opportunities</h2>
            <button
              onClick={() => window.location.reload()}
              className="flex items-center space-x-2 px-4 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Refresh</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {opportunities.map((opportunity) => (
              <div key={opportunity.id} className="border border-gray-200 rounded-xl p-6 hover:shadow-lg transition-shadow">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-gray-800">Invoice #{opportunity.id}</h3>
                  <div className="flex flex-col items-end gap-1">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                      opportunity.verified
                        ? 'bg-green-100 text-green-800'
                        : 'bg-yellow-100 text-yellow-800'
                    }`}>
                      {opportunity.verified ? '✓ Verified' : '⏳ Pending Verification'}
                    </span>
                    {opportunity.nftTokenId && (
                      <span className="text-xs text-gray-500">NFT #{opportunity.nftTokenId}</span>
                    )}
                  </div>
                </div>

                <div className="space-y-3 mb-4">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Amount:</span>
                    <span className="font-semibold">${opportunity.amount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Commodity:</span>
                    <span className="font-semibold">{opportunity.commodity}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Country:</span>
                    <span className="font-semibold">{opportunity.supplierCountry}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Expected Return:</span>
                    <span className="font-semibold text-green-600">{opportunity.expectedReturn}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Due Date:</span>
                    <span className="font-semibold">{new Date(opportunity.dueDate).toLocaleDateString()}</span>
                  </div>
                </div>

                {selectedInvoice === opportunity.id ? (
                  <div className="space-y-3">
                    <input
                      type="number"
                      value={investmentAmount}
                      onChange={(e) => setInvestmentAmount(e.target.value)}
                      placeholder="Investment amount (USDC)"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      min="100"
                      max={opportunity.amount}
                    />
                    <div className="flex space-x-2">
                      <button
                        onClick={() => handleInvest(opportunity.id, investmentAmount)}
                        disabled={isInvesting || !investmentAmount || parseFloat(investmentAmount) <= 0}
                        className="flex-1 bg-gradient-to-r from-green-600 to-blue-600 text-white py-2 px-4 rounded-lg hover:from-green-700 hover:to-blue-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
                      >
                        {isInvesting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Investing...</span>
                          </>
                        ) : (
                          <>
                            <DollarSign className="w-4 h-4" />
                            <span>Invest</span>
                          </>
                        )}
                      </button>
                      <button
                        onClick={() => {
                          setSelectedInvoice(null);
                          setInvestmentAmount('');
                        }}
                        className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {!opportunity.verified && (
                      <button
                        onClick={async () => {
                          try {
                            setStatusMessage({ type: 'info', message: 'Verifying invoice...' });
                            const buyerAddr = opportunity.buyer || address || '0x0000000000000000000000000000000000000000';
                            const result = await verifyInvoiceFromEarnX(opportunity.id, buyerAddr);
                            if (result.success) {
                              setStatusMessage({ type: 'success', message: `Invoice #${opportunity.id} verified successfully!` });
                              await loadInvestmentOpportunities();
                            } else {
                              setStatusMessage({ type: 'error', message: result.error || 'Verification failed' });
                            }
                          } catch (err: any) {
                            setStatusMessage({ type: 'error', message: err.message || 'Verification failed' });
                          }
                        }}
                        className="w-full bg-gradient-to-r from-orange-600 to-yellow-600 text-white py-2 px-4 rounded-lg hover:from-orange-700 hover:to-yellow-700 transition-all flex items-center justify-center space-x-2"
                      >
                        <CheckCircle className="w-4 h-4" />
                        <span>Verify Invoice (Admin)</span>
                      </button>
                    )}
                    {opportunity.verified && (
                      <button
                        onClick={() => setSelectedInvoice(opportunity.id)}
                        className="w-full bg-gradient-to-r from-blue-600 to-green-600 text-white py-2 px-4 rounded-lg hover:from-blue-700 hover:to-green-700 transition-all flex items-center justify-center space-x-2"
                      >
                        <Users className="w-4 h-4" />
                        <span>Invest Now</span>
                      </button>
                    )}
                    {!opportunity.verified && (
                      <p className="text-xs text-center text-gray-500">
                        📝 Invoice awaiting admin verification before investments can be made
                      </p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Last Transaction */}
        {lastTxHash && lastTxUrl && (
          <div className="mt-8 bg-blue-50 border border-blue-200 text-blue-700 px-4 py-3 rounded-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Hash className="w-5 h-5" />
                <span>Last transaction</span>
              </div>
              <a 
                href={lastTxUrl} 
                target="_blank" 
                rel="noopener noreferrer"
                className="flex items-center space-x-1 text-blue-600 hover:text-blue-800 underline"
              >
                <span>View on HashScan</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
