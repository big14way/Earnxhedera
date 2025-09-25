// HederaWalletConnect Component - Connect HashPack/Blade Wallet
import React, { useState } from 'react';
import { useHederaWallet } from '../hooks/useHederaWallet';
import { Wallet, ExternalLink, AlertCircle, CheckCircle, Loader2 } from 'lucide-react';

export function HederaWalletConnect() {
  const {
    isConnected,
    isConnecting,
    accountId,
    hbarBalance,
    tokenBalances,
    connect,
    disconnect,
    associateTokens,
    checkTokenAssociation,
    error
  } = useHederaWallet();

  const [showQR, setShowQR] = useState(false);
  const [isAssociating, setIsAssociating] = useState(false);

  // Handle token association
  const handleAssociateTokens = async () => {
    setIsAssociating(true);
    try {
      await associateTokens();
      alert('Tokens associated successfully!');
    } catch (err) {
      console.error('Failed to associate tokens:', err);
    } finally {
      setIsAssociating(false);
    }
  };

  // Format HBAR balance
  const formatHbar = (hbars: string) => {
    const num = parseFloat(hbars);
    return num.toFixed(2);
  };

  // Check if has tokens
  const hasNFT = tokenBalances.has('0.0.6903867');
  const hasInvestmentToken = tokenBalances.has('0.0.6903868');

  if (!isConnected) {
    return (
      <div className="bg-white rounded-xl shadow-lg p-6 border border-gray-200">
        <div className="text-center">
          <div className="w-16 h-16 bg-gradient-to-r from-purple-500 to-blue-500 rounded-full flex items-center justify-center mx-auto mb-4">
            <Wallet className="w-8 h-8 text-white" />
          </div>
          
          <h3 className="text-xl font-bold text-gray-800 mb-2">
            Connect Hedera Wallet
          </h3>
          
          <p className="text-gray-600 mb-6">
            Connect HashPack or Blade wallet to interact with Hedera blockchain
          </p>

          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-sm text-red-600">{error}</p>
            </div>
          )}

          <button
            onClick={connect}
            disabled={isConnecting}
            className="w-full bg-gradient-to-r from-purple-600 to-blue-600 text-white py-3 px-6 rounded-xl hover:from-purple-700 hover:to-blue-700 transition-all duration-200 font-medium flex items-center justify-center gap-2"
          >
            {isConnecting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Connecting...
              </>
            ) : (
              <>
                <Wallet className="w-5 h-5" />
                Connect HashPack
              </>
            )}
          </button>

          <div className="mt-4 space-y-2">
            <a
              href="https://www.hashpack.app/download"
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-blue-600 hover:underline flex items-center justify-center gap-1"
            >
              Get HashPack Wallet
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow-lg p-6 border border-gray-200">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-r from-purple-500 to-blue-500 rounded-full flex items-center justify-center">
            <Wallet className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="text-sm text-gray-500">Connected to Hedera</p>
            <p className="font-mono text-sm font-semibold text-gray-800">
              {accountId?.substring(0, 8)}...{accountId?.substring(accountId.length - 6)}
            </p>
          </div>
        </div>
        
        <button
          onClick={disconnect}
          className="text-sm text-red-600 hover:text-red-700 font-medium"
        >
          Disconnect
        </button>
      </div>

      <div className="space-y-3">
        {/* HBAR Balance */}
        <div className="flex justify-between items-center py-2 border-b border-gray-100">
          <span className="text-gray-600">HBAR Balance</span>
          <span className="font-semibold text-gray-800">
            {formatHbar(hbarBalance)} ℏ
          </span>
        </div>

        {/* Token Status */}
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-gray-600">Invoice NFT Token</span>
            {hasNFT ? (
              <span className="flex items-center gap-1 text-green-600">
                <CheckCircle className="w-4 h-4" />
                Associated
              </span>
            ) : (
              <span className="flex items-center gap-1 text-yellow-600">
                <AlertCircle className="w-4 h-4" />
                Not Associated
              </span>
            )}
          </div>

          <div className="flex justify-between items-center">
            <span className="text-gray-600">Investment Token</span>
            {hasInvestmentToken ? (
              <span className="flex items-center gap-1 text-green-600">
                <CheckCircle className="w-4 h-4" />
                Associated
              </span>
            ) : (
              <span className="flex items-center gap-1 text-yellow-600">
                <AlertCircle className="w-4 h-4" />
                Not Associated
              </span>
            )}
          </div>
        </div>

        {/* Associate Tokens Button */}
        {(!hasNFT || !hasInvestmentToken) && (
          <button
            onClick={handleAssociateTokens}
            disabled={isAssociating}
            className="w-full bg-gradient-to-r from-yellow-500 to-orange-500 text-white py-2 px-4 rounded-lg hover:from-yellow-600 hover:to-orange-600 transition-all duration-200 font-medium flex items-center justify-center gap-2 mt-4"
          >
            {isAssociating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Associating Tokens...
              </>
            ) : (
              <>
                <CheckCircle className="w-4 h-4" />
                Associate Tokens
              </>
            )}
          </button>
        )}
      </div>

      {/* View on HashScan */}
      <div className="mt-4 pt-4 border-t border-gray-100">
        <a
          href={`https://hashscan.io/testnet/account/${accountId}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm text-blue-600 hover:underline flex items-center gap-1"
        >
          View on HashScan
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </div>
  );
}