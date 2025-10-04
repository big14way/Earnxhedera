// src/components/pages/ModernDashboard.tsx - Modern EarnX Dashboard with Hedera Integration
import React, { useState, useEffect, useCallback } from 'react';
import { 
  TrendingUp, Globe, RefreshCw, ExternalLink,
  DollarSign, FileText, AlertCircle, CheckCircle,
  Copy, Eye, EyeOff, ArrowUpRight,
  Users, Activity, Wallet, Network, Hash
} from 'lucide-react';
import { useEarnX } from '../../hooks/useEarnX';
import { useEarnXFixed } from '../../hooks/useEarnXFixed';
import { HEDERA_TESTNET, HEDERA_TESTNET_CONFIG } from '../../config/constants';
import { TabId } from '../../types/index';

interface DashboardProps {
  setActiveTab: (tab: TabId) => void;
}

interface StatCard {
  title: string;
  value: string;
  change?: string;
  changeType?: 'positive' | 'negative' | 'neutral';
  icon: React.ReactNode;
  color: string;
}

interface AfricanCountry {
  code: string;
  name: string;
  riskScore: string;
  tradeVolume: string;
  supported: boolean;
}

const COUNTRY_NAMES: Record<string, string> = {
  'NG': 'Nigeria',
  'KE': 'Kenya', 
  'GH': 'Ghana',
  'ET': 'Ethiopia',
  'ZA': 'South Africa'
};

export function Dashboard({ setActiveTab }: DashboardProps) {
  const {
    isConnected,
    address,
    chainId,
    error,
    lastTxHash,
    lastTxUrl,
    isCorrectNetwork,
    getAfricanCountries,
    getPrices,
    transactionHistory: earnXHistory,
    getTransactionUrl
  } = useEarnX();

  // Use the enhanced transaction history from useEarnXFixed
  const {
    transactionHistory: fixedTransactionHistory,
    fetchTransactionHistory
  } = useEarnXFixed();

  const [stats, setStats] = useState<any>(null);
  const [countries, setCountries] = useState<AfricanCountry[]>([]);
  const [prices, setPrices] = useState<any>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showFullAddress, setShowFullAddress] = useState(false);
  const [copied, setCopied] = useState(false);

  // Load data when connected
  const loadDashboardData = useCallback(async () => {
    setIsRefreshing(true);
    try {
      // Only load data that doesn't cause rate limiting
      const [africanCountries, currentPrices] = await Promise.all([
        getAfricanCountries(),
        getPrices()
      ]);

      // Use mock stats to avoid rate limiting
      setStats({
        totalInvoices: 0,
        totalVolume: 0,
        averageAPR: 12.5,
        activeInvestors: 0
      });

      setCountries(africanCountries.map(country => ({
        ...country,
        name: COUNTRY_NAMES[country.code] || country.code
      })));
      setPrices(currentPrices);
    } catch (error) {
      console.error('Error loading dashboard data:', error);
    } finally {
      setIsRefreshing(false);
    }
  }, [getAfricanCountries, getPrices]);

  useEffect(() => {
    if (isConnected && isCorrectNetwork) {
      loadDashboardData();
    }
  }, [isConnected, isCorrectNetwork, loadDashboardData]);

  const copyAddress = async () => {
    if (address) {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const formatAddress = (addr: string) => {
    if (!addr) return '';
    return showFullAddress ? addr : `${addr.slice(0, 6)}...${addr.slice(-4)}`;
  };

  // Create stat cards
  const statCards: StatCard[] = [
    {
      title: 'Total Invoices',
      value: stats?.totalInvoices?.toString() || '0',
      icon: <FileText className="w-6 h-6" />,
      color: 'bg-blue-500'
    },
    {
      title: 'Total Volume',
      value: `$${stats?.totalVolume || '0'}`,
      icon: <DollarSign className="w-6 h-6" />,
      color: 'bg-green-500'
    },
    {
      title: 'Active Investors',
      value: stats?.activeInvestors?.toString() || '0',
      icon: <Users className="w-6 h-6" />,
      color: 'bg-purple-500'
    },
    {
      title: 'Average APR',
      value: `${stats?.averageAPR || 0}%`,
      icon: <TrendingUp className="w-6 h-6" />,
      color: 'bg-orange-500'
    }
  ];

  // If not connected, show connection prompt
  if (!isConnected) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-emerald-50 flex items-center justify-center">
        <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full border border-gray-100">
          <div className="text-center">
            <div className="w-16 h-16 bg-gradient-to-r from-blue-500 to-emerald-500 rounded-full flex items-center justify-center mx-auto mb-6">
              <Wallet className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-3xl font-bold text-gray-800 mb-2">
              🌍 EarnX Protocol
            </h1>
            <p className="text-gray-600 mb-6">
              Bridging Africa's $81B Trade Finance Gap Through DeFi Innovation
            </p>
            
            <div className="bg-gradient-to-r from-blue-50 to-emerald-50 p-4 rounded-xl mb-6">
              <div className="flex items-center justify-center space-x-2 text-sm text-gray-700">
                <Network className="w-4 h-4" />
                <span>Hedera Testnet (Chain ID: 296)</span>
              </div>
            </div>
            
            <button
              onClick={() => window.ethereum?.request({ method: 'eth_requestAccounts' })}
              className="w-full bg-gradient-to-r from-blue-600 to-emerald-600 text-white py-3 px-6 rounded-xl hover:from-blue-700 hover:to-emerald-700 transition-all duration-200 font-medium"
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
                <p>Current: Chain ID {chainId}</p>
                <p>Required: {HEDERA_TESTNET.name} ({HEDERA_TESTNET.chainId})</p>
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
      <div className="container mx-auto px-4 py-8 max-w-7xl">
        {/* Header */}
        <div className="bg-white rounded-2xl shadow-lg p-6 mb-8 border border-gray-100">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between">
            <div className="mb-4 lg:mb-0">
              <h1 className="text-3xl font-bold text-gray-800 mb-2">
                🌍 EarnX Protocol Dashboard
              </h1>
              <p className="text-gray-600">Democratizing African Trade Finance Through Blockchain</p>
            </div>
            
            <div className="flex flex-col lg:flex-row lg:items-center space-y-4 lg:space-y-0 lg:space-x-6">
              {/* Network Status */}
              <div className="flex items-center space-x-2 bg-green-50 px-3 py-2 rounded-lg">
                <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                <span className="text-sm font-medium text-green-700">{HEDERA_TESTNET.name}</span>
              </div>
              
              {/* Address Display */}
              <div className="flex items-center space-x-2 bg-gray-50 px-3 py-2 rounded-lg">
                <Wallet className="w-4 h-4 text-gray-500" />
                <span className="text-sm font-mono text-gray-700">
                  {formatAddress(address || '')}
                </span>
                <button
                  onClick={() => setShowFullAddress(!showFullAddress)}
                  className="text-gray-500 hover:text-gray-700"
                >
                  {showFullAddress ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
                <button
                  onClick={copyAddress}
                  className="text-gray-500 hover:text-gray-700"
                >
                  {copied ? <CheckCircle className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
              
              {/* Refresh Button */}
              <button
                onClick={loadDashboardData}
                disabled={isRefreshing}
                className="flex items-center space-x-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span className="text-sm font-medium">Refresh</span>
              </button>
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

        {/* Last Transaction */}
        {lastTxHash && lastTxUrl && (
          <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-xl mb-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <CheckCircle className="w-5 h-5" />
                <span>Last transaction successful</span>
              </div>
              <a 
                href={lastTxUrl} 
                target="_blank" 
                rel="noopener noreferrer"
                className="flex items-center space-x-1 text-green-600 hover:text-green-800 underline"
              >
                <Hash className="w-4 h-4" />
                <span>View on HashScan</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </div>
        )}

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {statCards.map((card, index) => (
            <div key={index} className="bg-white rounded-2xl shadow-lg p-6 border border-gray-100 hover:shadow-xl transition-shadow">
              <div className="flex items-center justify-between mb-4">
                <div className={`w-12 h-12 ${card.color} rounded-xl flex items-center justify-center text-white`}>
                  {card.icon}
                </div>
                {card.change && (
                  <div className={`flex items-center space-x-1 text-sm ${
                    card.changeType === 'positive' ? 'text-green-600' : 
                    card.changeType === 'negative' ? 'text-red-600' : 'text-gray-600'
                  }`}>
                    <ArrowUpRight className="w-4 h-4" />
                    <span>{card.change}</span>
                  </div>
                )}
              </div>
              <h3 className="text-gray-600 text-sm font-medium mb-1">{card.title}</h3>
              <p className="text-2xl font-bold text-gray-800">{card.value}</p>
            </div>
          ))}
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* African Countries */}
          <div className="bg-white rounded-2xl shadow-lg p-6 border border-gray-100">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-gray-800">Supported Countries</h2>
              <Globe className="w-6 h-6 text-blue-500" />
            </div>
            
            {countries.length > 0 ? (
              <div className="space-y-4">
                {countries.map((country) => (
                  <div key={country.code} className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                    <div className="flex items-center space-x-3">
                      <div className="w-8 h-8 bg-gradient-to-r from-green-500 to-emerald-500 rounded-full flex items-center justify-center text-white text-sm font-bold">
                        {country.code}
                      </div>
                      <div>
                        <h3 className="font-medium text-gray-800">{country.name}</h3>
                        <p className="text-sm text-gray-600">Risk: {country.riskScore}%</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium text-gray-800">${country.tradeVolume}</p>
                      <p className="text-xs text-gray-500">Trade Volume</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <Globe className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-500">Loading countries...</p>
              </div>
            )}
          </div>

          {/* Live Prices */}
          <div className="bg-white rounded-2xl shadow-lg p-6 border border-gray-100">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-xl font-bold text-gray-800">Live Prices</h2>
                {prices && prices.source && (
                  <p className="text-sm text-gray-500 mt-1">
                    Source: {prices.source === 'pyth-live' ? '🟢 Pyth Network (Live)' :
                             prices.source === 'contract-cached' ? '🟡 Contract (Cached)' :
                             prices.source === 'error' ? '🔴 Error' : prices.source}
                    {prices.lastUpdated && (
                      <span className="ml-2">
                        • Updated: {new Date(prices.lastUpdated).toLocaleTimeString()}
                      </span>
                    )}
                  </p>
                )}
              </div>
              <Activity className={`w-6 h-6 ${prices?.source === 'pyth-live' ? 'text-green-500' :
                                                prices?.source === 'error' ? 'text-red-500' : 'text-yellow-500'}`} />
            </div>

            {prices && prices.source !== 'error' ? (
              <div className="grid grid-cols-3 gap-4">
                {[
                  { symbol: 'ETH', price: prices.ETH, color: 'from-blue-500 to-purple-500' },
                  { symbol: 'BTC', price: prices.BTC, color: 'from-orange-500 to-red-500' },
                  { symbol: 'USDC', price: prices.USDC, color: 'from-green-500 to-emerald-500' }
                ].map((asset) => (
                  <div key={asset.symbol} className="p-4 bg-gray-50 rounded-xl">
                    <div className={`w-8 h-8 bg-gradient-to-r ${asset.color} rounded-lg flex items-center justify-center text-white text-sm font-bold mb-2`}>
                      {asset.symbol.slice(0, 2)}
                    </div>
                    <h3 className="font-medium text-gray-800">{asset.symbol}/USD</h3>
                    <p className="text-lg font-bold text-gray-900">
                      ${asset.price === '0' ? 'N/A' : parseFloat(asset.price).toLocaleString(undefined, {
                        minimumFractionDigits: asset.symbol === 'USDC' ? 4 : 2,
                        maximumFractionDigits: asset.symbol === 'USDC' ? 6 : 2
                      })}
                    </p>
                  </div>
                ))}
              </div>
            ) : prices?.source === 'error' ? (
              <div className="text-center py-8">
                <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Activity className="w-6 h-6 text-red-500" />
                </div>
                <p className="text-red-600 font-medium">Failed to fetch live prices</p>
                <p className="text-gray-500 text-sm mt-1">{prices.error}</p>
                <button
                  onClick={loadDashboardData}
                  className="mt-4 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
                >
                  Retry
                </button>
              </div>
            ) : (
              <div className="text-center py-8">
                <Activity className="w-12 h-12 text-gray-300 mx-auto mb-4 animate-spin" />
                <p className="text-gray-500">Fetching live prices from Pyth Network...</p>
              </div>
            )}
          </div>

          {/* Pyth Network Attribution */}
          <div className="mt-4 text-center">
            <p className="text-xs text-gray-500">
              Powered by <span className="font-medium text-purple-600">Pyth Network</span> • Real-time price feeds
            </p>
          </div>
        </div>

        {/* Transaction History */}
        <div className="mt-8 bg-white rounded-2xl shadow-lg p-6 border border-gray-100">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold text-gray-800">Recent Investments</h2>
            <button
              onClick={() => fetchTransactionHistory()}
              className="text-sm text-blue-600 hover:text-blue-800 flex items-center space-x-1"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Refresh</span>
            </button>
          </div>
          <div className="space-y-4">
            {fixedTransactionHistory && fixedTransactionHistory.length > 0 ? (
              fixedTransactionHistory.slice(0, 5).map((tx) => (
                <div key={`${tx.hash}-${tx.invoiceId}`} className="flex items-center justify-between p-4 bg-gradient-to-r from-emerald-50 to-blue-50 rounded-xl border border-emerald-100 hover:border-emerald-300 transition-all">
                  <div className="flex items-center space-x-4">
                    <div className="w-12 h-12 rounded-full bg-gradient-to-r from-emerald-500 to-blue-500 flex items-center justify-center">
                      <TrendingUp className="w-6 h-6 text-white" />
                    </div>
                    <div>
                      <p className="font-semibold text-gray-800">Invoice #{tx.invoiceId}</p>
                      <p className="text-sm text-gray-600">
                        Invested: <span className="font-medium text-emerald-700">{tx.amount} USDC</span>
                      </p>
                      <p className="text-sm text-gray-600">
                        Expected Return: <span className="font-medium text-blue-700">{tx.expectedReturn} USDC</span>
                      </p>
                      <p className="text-xs text-gray-500 mt-1">
                        {tx.timestamp ? new Date(tx.timestamp * 1000).toLocaleString() : 'Pending...'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end space-y-2">
                    <span className="px-3 py-1 text-xs rounded-full bg-green-100 text-green-800 font-medium">
                      Confirmed
                    </span>
                    {tx.hash && tx.hash !== '0x' && (
                      <a
                        href={`https://hashscan.io/testnet/transaction/${tx.hash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center space-x-1 text-xs text-blue-600 hover:text-blue-800 transition-colors"
                      >
                        <Hash className="w-3 h-3" />
                        <span>View on HashScan</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-12">
                <Activity className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-500 font-medium">No investments yet</p>
                <p className="text-sm text-gray-400 mt-2">Start investing in verified invoices to see your history here</p>
                <button
                  onClick={() => setActiveTab('invest')}
                  className="mt-4 px-6 py-2 bg-gradient-to-r from-blue-600 to-emerald-600 text-white rounded-lg hover:from-blue-700 hover:to-emerald-700 transition-all"
                >
                  Browse Opportunities
                </button>
              </div>
            )}
          </div>

          {fixedTransactionHistory && fixedTransactionHistory.length > 5 && (
            <div className="mt-4 text-center">
              <button
                onClick={() => setActiveTab('invest')}
                className="text-sm text-blue-600 hover:text-blue-800 font-medium"
              >
                View all {fixedTransactionHistory.length} transactions →
              </button>
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div className="mt-8 bg-white rounded-2xl shadow-lg p-6 border border-gray-100">
          <h2 className="text-xl font-bold text-gray-800 mb-6">Quick Actions</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              onClick={() => setActiveTab('submit')}
              className="flex items-center space-x-3 p-4 bg-gradient-to-r from-blue-50 to-blue-100 rounded-xl hover:from-blue-100 hover:to-blue-200 transition-colors"
            >
              <FileText className="w-6 h-6 text-blue-600" />
              <div className="text-left">
                <h3 className="font-medium text-blue-800">Submit Invoice</h3>
                <p className="text-sm text-blue-600">Create new trade invoice</p>
              </div>
            </button>
            
            <button
              onClick={() => setActiveTab('invest')}
              className="flex items-center space-x-3 p-4 bg-gradient-to-r from-green-50 to-green-100 rounded-xl hover:from-green-100 hover:to-green-200 transition-colors"
            >
              <TrendingUp className="w-6 h-6 text-green-600" />
              <div className="text-left">
                <h3 className="font-medium text-green-800">Invest</h3>
                <p className="text-sm text-green-600">Browse opportunities</p>
              </div>
            </button>
            
            <a
              href="https://hashscan.io/testnet"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center space-x-3 p-4 bg-gradient-to-r from-purple-50 to-purple-100 rounded-xl hover:from-purple-100 hover:to-purple-200 transition-colors"
            >
              <ExternalLink className="w-6 h-6 text-purple-600" />
              <div className="text-left">
                <h3 className="font-medium text-purple-800">HashScan</h3>
                <p className="text-sm text-purple-600">View on explorer</p>
              </div>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
