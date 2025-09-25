// components/pages/InvestPage.tsx - Simplified Investment Page for EarnX
import React, { useState, useEffect } from 'react';
import {
  DollarSign, TrendingUp, FileText, AlertCircle, CheckCircle,
  ExternalLink, Loader2, RefreshCw, Zap, Hash, Clock, Users, Info
} from 'lucide-react';
import { useEarnX } from '../../hooks/useEarnX';
import { apiService } from '../../services/api';
import { hederaBlockchainService } from '../../services/hederaBlockchain';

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
}

export default function InvestPage() {
  const {
    isConnected,
    address,
    loading,
    error,
    totalInvoices,
    ethPrice,
    usdcPrice,
    investInInvoice,
    getVerifiedInvoices,
    mintTestUSDC,
    getUSDCBalance,
    lastTxHash,
    lastTxUrl,
    isCorrectNetwork,
    networkInfo
  } = useEarnX();

  const [opportunities, setOpportunities] = useState<InvestmentOpportunity[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<number | null>(null);
  const [investmentAmount, setInvestmentAmount] = useState('');
  const [isInvesting, setIsInvesting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{type: 'success' | 'error' | 'info', message: string} | null>(null);
  const [usdcBalance, setUsdcBalance] = useState('0');
  const [isMintingUSDC, setIsMintingUSDC] = useState(false);

  // Load USDC balance
  const loadUSDCBalance = async () => {
    if (!isConnected) return;
    try {
      const balance = await getUSDCBalance();
      setUsdcBalance(balance);
    } catch (error) {
      console.error('Failed to load USDC balance:', error);
    }
  };

  // Handle USDC minting
  const handleMintUSDC = async (amount: number = 10000) => {
    setIsMintingUSDC(true);
    try {
      const result = await mintTestUSDC(amount);
      if (result.success) {
        setStatusMessage({
          type: 'success',
          message: `Successfully minted ${amount} test USDC!`
        });
        await loadUSDCBalance(); // Refresh balance
      } else {
        setStatusMessage({
          type: 'error',
          message: result.error || 'Failed to mint USDC'
        });
      }
    } catch (error: any) {
      setStatusMessage({
        type: 'error',
        message: error.message || 'Failed to mint USDC'
      });
    } finally {
      setIsMintingUSDC(false);
    }
  };

  // Load verified invoices available for investment from blockchain
  const loadInvestmentOpportunities = async () => {
    try {
      console.log('📊 Loading on-chain investment opportunities...');
      
      // Fetch real on-chain invoices from HCS
      const onChainInvoices = await apiService.getOnChainInvoices();
      console.log('🔗 On-chain invoices:', onChainInvoices);
      
      // If no on-chain invoices, try getting from regular API
      let invoicesToShow = onChainInvoices;
      if (onChainInvoices.length === 0) {
        console.log('📋 No on-chain invoices yet, loading from database...');
        const verifiedInvoices = await getVerifiedInvoices();
        invoicesToShow = verifiedInvoices;
      }

      // Convert blockchain invoices to investment opportunities
      const investmentOpportunities: InvestmentOpportunity[] = invoicesToShow.map((invoice: any) => ({
        id: parseInt(invoice.invoiceId || invoice.id) || Math.floor(Math.random() * 1000000),
        amount: invoice.amount,
        commodity: invoice.commodity,
        supplierCountry: invoice.supplierCountry,
        buyerCountry: invoice.buyerCountry,
        dueDate: invoice.dueDate ? (typeof invoice.dueDate === 'string' ? invoice.dueDate.split('T')[0] : new Date(invoice.dueDate).toISOString().split('T')[0]) : new Date().toISOString().split('T')[0],
        riskScore: invoice.aprBasisPoints ? invoice.aprBasisPoints / 100 : 12,
        expectedReturn: invoice.aprBasisPoints ? (invoice.aprBasisPoints / 100).toFixed(1) : invoice.expectedReturn || '12.0',
        status: invoice.verificationStatus === 'VERIFIED' ? 'active' as const : 'active' as const,
        nftTokenId: invoice.nftTokenId,
        nftSerialNumber: invoice.nftSerialNumber,
        hashScanUrl: invoice.hashScanUrl
      }));

      setOpportunities(investmentOpportunities);
      console.log(`✅ Loaded ${investmentOpportunities.length} investment opportunities from blockchain`);
    } catch (error) {
      console.error('❌ Failed to load on-chain opportunities:', error);
      setStatusMessage({
        type: 'error',
        message: 'Failed to load investment opportunities. Please try again.'
      });
    }
  };

  // Load data on mount and when connection changes
  useEffect(() => {
    loadInvestmentOpportunities();
    loadUSDCBalance();
  }, [isConnected]);

  // Calculate potential returns
  const calculateReturns = (amount: string, expectedReturn: string) => {
    const principal = parseFloat(amount) || 0;
    const apr = parseFloat(expectedReturn) / 100;
    const quarterlyReturn = (principal * apr) / 4; // Assuming 90-day terms
    return {
      principal,
      quarterlyReturn,
      totalReturn: principal + quarterlyReturn,
      aprPercentage: expectedReturn
    };
  };

  const handleInvest = async (invoiceId: number, amount: string) => {
    if (!isConnected || !isCorrectNetwork) {
      setStatusMessage({
        type: 'error',
        message: 'Please connect to Hedera Testnet'
      });
      return;
    }

    setIsInvesting(true);
    setStatusMessage(null);

    try {
      console.log(`💰 Processing on-chain investment of ${amount} USDC in Invoice #${invoiceId}`);
      
      // Calculate expected return and maturity date
      const opportunity = opportunities.find(o => o.id === invoiceId);
      const expectedReturn = opportunity ? 
        (parseFloat(amount) * (1 + parseFloat(opportunity.expectedReturn) / 100)).toFixed(2) : 
        (parseFloat(amount) * 1.12).toFixed(2);
      const maturityDate = opportunity?.dueDate || 
        new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();
      
      // Process investment on blockchain with token minting
      const blockchainResult = await apiService.processInvestment({
        invoiceId: invoiceId.toString(),
        investor: address || '',
        amount: amount,
        expectedReturn: expectedReturn,
        maturityDate: maturityDate
      });

      if (blockchainResult?.success) {
        setStatusMessage({
          type: 'success',
          message: `✅ Investment successful! ${amount} USDC invested in Invoice #${invoiceId}\n🔗 Transaction: ${blockchainResult.transactionId}\n📊 View on HashScan: ${blockchainResult.hashScanUrl}`
        });
        
        // Refresh opportunities and balance
        await loadInvestmentOpportunities();
        await loadUSDCBalance();
        
        setSelectedInvoice(null);
        setInvestmentAmount('');
        
        // Open HashScan in new tab if available
        if (blockchainResult.hashScanUrl) {
          window.open(blockchainResult.hashScanUrl, '_blank');
        }
      } else {
        setStatusMessage({
          type: 'error',
          message: blockchainResult?.error || 'Investment failed'
        });
      }
    } catch (error) {
      console.error('Investment error:', error);
      setStatusMessage({
        type: 'error',
        message: error instanceof Error ? error.message : 'Investment failed'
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
                <p>Required: Hedera Testnet (296)</p>
                <p>Current: {networkInfo.name}</p>
              </div>
            </div>
            
            <button
              onClick={() => {
                window.ethereum?.request({
                  method: 'wallet_switchEthereumChain',
                  params: [{ chainId: '0x128' }], // 296 in hex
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
                <span className="text-sm font-medium text-green-700">Hedera Testnet</span>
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
              : 'bg-blue-50 border-blue-200 text-blue-700'
          }`}>
            <div className="flex items-center space-x-2">
              {statusMessage.type === 'success' ? (
                <CheckCircle className="w-5 h-5" />
              ) : statusMessage.type === 'error' ? (
                <AlertCircle className="w-5 h-5" />
              ) : (
                <Clock className="w-5 h-5" />
              )}
              <span>{statusMessage.message}</span>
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
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                    opportunity.status === 'active' 
                      ? 'bg-green-100 text-green-800'
                      : 'bg-gray-100 text-gray-800'
                  }`}>
                    {opportunity.status}
                  </span>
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
                  <button
                    onClick={() => setSelectedInvoice(opportunity.id)}
                    className="w-full bg-gradient-to-r from-blue-600 to-green-600 text-white py-2 px-4 rounded-lg hover:from-blue-700 hover:to-green-700 transition-all flex items-center justify-center space-x-2"
                  >
                    <Users className="w-4 h-4" />
                    <span>Invest Now</span>
                  </button>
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
