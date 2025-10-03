// components/WalletBalance.tsx - Display wallet balance and provide faucet link
import React, { useEffect, useState } from 'react';
import { AlertCircle, Coins, ExternalLink, CheckCircle } from 'lucide-react';
// @ts-ignore
import { useAccount } from 'wagmi';
import { useEarnX } from '../hooks/useEarnX';

declare global {
  interface Window {
    ethereum?: any;
  }
}

export function WalletBalance() {
  const { address, isConnected } = useAccount();
  const [balance, setBalance] = useState<string>('0');
  const [loading, setLoading] = useState(true);
  const [isLowBalance, setIsLowBalance] = useState(false);

  useEffect(() => {
    const fetchBalance = async () => {
      if (!address || !isConnected || !window.ethereum) {
        setLoading(false);
        return;
      }

      try {
        // Use ethereum provider directly for balance
        const balanceHex = await window.ethereum.request({
          method: 'eth_getBalance',
          params: [address, 'latest'],
        });
        const bal = BigInt(balanceHex);
        const hbarBalance = (Number(bal) / 1e18).toFixed(4);
        setBalance(hbarBalance);
        setIsLowBalance(Number(hbarBalance) < 0.1);
      } catch (error) {
        console.error('Failed to fetch balance:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchBalance();
    // Refresh balance every 10 seconds
    const interval = setInterval(fetchBalance, 10000);
    return () => clearInterval(interval);
  }, [address, isConnected]);

  if (!isConnected || loading) return null;

  return (
    <div className={`rounded-xl p-4 mb-6 border ${isLowBalance ? 'bg-orange-50 border-orange-200' : 'bg-green-50 border-green-200'}`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className={`p-2 rounded-lg ${isLowBalance ? 'bg-orange-100' : 'bg-green-100'}`}>
            <Coins className={`w-5 h-5 ${isLowBalance ? 'text-orange-600' : 'text-green-600'}`} />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-700">HBAR Balance</p>
            <p className={`text-lg font-bold ${isLowBalance ? 'text-orange-700' : 'text-green-700'}`}>
              {balance} HBAR
            </p>
          </div>
        </div>

        <div className="text-right">
          {isLowBalance ? (
            <div className="space-y-2">
              <div className="flex items-center space-x-2 text-orange-700">
                <AlertCircle className="w-4 h-4" />
                <span className="text-sm font-medium">Low Balance</span>
              </div>
              <a
                href="https://portal.hedera.com/faucet"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center space-x-1 text-sm text-orange-600 hover:text-orange-800 underline"
              >
                <span>Get Test HBAR</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          ) : (
            <div className="flex items-center space-x-2 text-green-700">
              <CheckCircle className="w-4 h-4" />
              <span className="text-sm font-medium">Sufficient Balance</span>
            </div>
          )}
        </div>
      </div>

      {isLowBalance && (
        <div className="mt-3 p-3 bg-orange-100 rounded-lg">
          <p className="text-xs text-orange-700">
            You need at least 0.1 HBAR to submit an invoice. Visit the{' '}
            <a
              href="https://portal.hedera.com/faucet"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium underline"
            >
              Hedera Faucet
            </a>{' '}
            to get free test HBAR.
          </p>
        </div>
      )}
    </div>
  );
}