// components/pages/InvestPage.tsx - Simplified Investment Page for EarnX
import React, { useState, useEffect } from 'react';
import { 
  DollarSign, TrendingUp, FileText, AlertCircle, CheckCircle, 
  ExternalLink, Loader2, RefreshCw, Zap, Hash, Clock, Users
} from 'lucide-react';
import { useEarnX } from '../../hooks/useEarnX';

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

  // Mock data for demonstration
  useEffect(() => {
    const mockOpportunities: InvestmentOpportunity[] = [
      {
        id: 1,
        amount: '15000',
        commodity: 'Cocoa',
        supplierCountry: 'NG',
        buyerCountry: 'DE',
        dueDate: '2024-12-31',
        riskScore: 300,
        expectedReturn: '12.5',
        status: 'active'
      },
      {
        id: 2,
        amount: '8500',
        commodity: 'Coffee',
        supplierCountry: 'KE',
        buyerCountry: 'US',
        dueDate: '2024-11-15',
        riskScore: 250,
        expectedReturn: '10.8',
        status: 'active'
      },
      {
        id: 3,
        amount: '22000',
        commodity: 'Gold',
        supplierCountry: 'ZA',
        buyerCountry: 'UK',
        dueDate: '2025-01-20',
        riskScore: 200,
        expectedReturn: '8.5',
        status: 'active'
      }
    ];
    setOpportunities(mockOpportunities);
  }, []);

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
      console.log(`💰 Investing ${amount} USDC in Invoice #${invoiceId}`);
      
      const result = await investInInvoice(invoiceId, parseFloat(amount));

      if (result?.success) {
        setStatusMessage({
          type: 'success',
          message: `Successfully invested ${amount} USDC in Invoice #${invoiceId}!`
        });
        setSelectedInvoice(null);
        setInvestmentAmount('');
      } else {
        setStatusMessage({
          type: 'error',
          message: result?.error || 'Investment failed'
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
