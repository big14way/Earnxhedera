import React from 'react';
// @ts-ignore
import { useAccount, useNetwork, useWalletClient } from 'wagmi';
import { AlertCircle, CheckCircle, XCircle } from 'lucide-react';
import { HEDERA_TESTNET } from '../config/constants';

export function WalletDiagnostics() {
  const { address, isConnected } = useAccount();
  const { chain } = useNetwork();
  const { data: walletClient } = useWalletClient();
  const chainId = chain?.id;
  
  // Define chain information based on chainId
  const chainInfo = chainId === HEDERA_TESTNET.chainId ? HEDERA_TESTNET : null;

  const diagnostics = [
    {
      label: 'Wallet Connected',
      status: isConnected,
      value: isConnected ? `${address?.slice(0, 6)}...${address?.slice(-4)}` : 'Not connected',
    },
    {
      label: 'Chain ID',
      status: chainId === HEDERA_TESTNET.chainId,
      value: chainId ? `${chainId} (${chainId === HEDERA_TESTNET.chainId ? 'Hedera Testnet' : 'Wrong Network'})` : 'Unknown',
    },
    {
      label: 'Chain Name',
      status: chainInfo?.name === HEDERA_TESTNET.name,
      value: chainInfo?.name || 'Unknown',
    },
    {
      label: 'Wallet Client',
      status: !!walletClient,
      value: walletClient ? 'Ready' : 'Not ready',
    },
    {
      label: 'RPC URL',
      status: true,
      value: chainInfo ? chainInfo.rpcUrls.join(', ') : 'Not configured',
    },
  ];

  return (
    <div className="bg-white rounded-lg shadow p-6 mb-4">
      <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
        <AlertCircle className="w-5 h-5 text-blue-500" />
        Wallet Diagnostics
      </h3>
      <div className="space-y-2">
        {diagnostics.map((item, index) => (
          <div key={index} className="flex items-center justify-between p-2 border rounded">
            <span className="font-medium">{item.label}:</span>
            <div className="flex items-center gap-2">
              <span className="text-sm">{item.value}</span>
              {item.status ? (
                <CheckCircle className="w-4 h-4 text-green-500" />
              ) : (
                <XCircle className="w-4 h-4 text-red-500" />
              )}
            </div>
          </div>
        ))}
      </div>
      {chainId !== HEDERA_TESTNET.chainId && (
        <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded">
          <p className="text-sm text-yellow-800 mb-2">
            Please switch to Hedera Testnet (Chain ID: {HEDERA_TESTNET.chainId}) in your wallet.
          </p>
          <button
            onClick={async () => {
              const { switchToHederaTestnet } = await import('../utils/addHederaNetwork');
              const switched = await switchToHederaTestnet();
              if (switched) {
                window.location.reload();
              }
            }}
            className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 text-sm"
          >
            Switch to Hedera Testnet
          </button>
        </div>
      )}
      
      {/* Hedera Transaction Tips */}
      <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded">
        <h4 className="text-sm font-semibold text-blue-900 mb-2">Hedera Transaction Tips:</h4>
        <ul className="text-xs text-blue-800 space-y-1">
          <li>• Hedera transactions may take 3-5 seconds to confirm</li>
          <li>• Ensure you have at least 0.5 HBAR for gas fees</li>
          <li>• If using MetaMask, approve the transaction promptly when it appears</li>
          <li>• Transaction hashes may not appear immediately - this is normal for Hedera</li>
          <li>• Check <a href="https://hashscan.io/testnet/" target="_blank" rel="noopener noreferrer" className="underline">HashScan</a> if a transaction appears stuck</li>
        </ul>
      </div>
    </div>
  );
}
