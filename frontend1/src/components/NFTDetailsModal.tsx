// NFTDetailsModal.tsx - Enhanced NFT Details with Full Metadata Display
import React, { useState, useEffect } from 'react';
import {
  X, ExternalLink, Download, Send, Shield, Clock,
  DollarSign, TrendingUp, MapPin, Package, Calendar, Hash,
  CheckCircle, AlertCircle, History, Copy, Check
} from 'lucide-react';
import { useNFTOperations } from '../hooks/useNFTOperations';
import { generateInvoiceNFTMetadata } from '../utils/nftMetadata';

interface NFTDetailsModalProps {
  nft: {
    id: string;
    tokenId: string;
    serialNumber: number;
    name: string;
    description: string;
    image: string;
    invoiceId: string;
    amount: number;
    commodity: string;
    supplierCountry: string;
    buyerCountry: string;
    supplier: string;
    aprBasisPoints: number;
    status: number;
    verified: boolean;
    availableForInvestment: boolean;
    createdAt: string;
    dueDate: Date;
    riskScore: string;
    transactionId: string;
    hashScanUrl: string;
    hashScanNftUrl: string;
  };
  isOpen: boolean;
  onClose: () => void;
  currentUserAddress?: string;
}

export function NFTDetailsModal({ nft, isOpen, onClose, currentUserAddress }: NFTDetailsModalProps) {
  const {
    isProcessing,
    transferNFT,
    canTransferNFT,
    getNFTHistory,
  } = useNFTOperations();

  const [showTransferModal, setShowTransferModal] = useState(false);
  const [recipientAddress, setRecipientAddress] = useState('');
  const [canTransfer, setCanTransfer] = useState(false);
  const [transferReason, setTransferReason] = useState('');
  const [nftHistory, setNftHistory] = useState<any[]>([]);
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'details' | 'metadata' | 'history'>('details');

  // Check if user can transfer this NFT
  useEffect(() => {
    async function checkTransferability() {
      if (currentUserAddress) {
        const result = await canTransferNFT(parseInt(nft.invoiceId), currentUserAddress);
        setCanTransfer(result.canTransfer);
        setTransferReason(result.reason || '');
      }
    }
    checkTransferability();
  }, [nft.invoiceId, currentUserAddress, canTransferNFT]);

  // Load NFT history
  useEffect(() => {
    async function loadHistory() {
      const history = await getNFTHistory(parseInt(nft.invoiceId));
      setNftHistory(history);
    }
    loadHistory();
  }, [nft.invoiceId, getNFTHistory]);

  if (!isOpen) return null;

  const handleTransfer = async () => {
    if (!recipientAddress) {
      alert('Please enter a recipient address');
      return;
    }

    const result = await transferNFT({
      tokenId: nft.invoiceId,
      serialNumber: nft.serialNumber,
      toAddress: recipientAddress,
      fromAddress: currentUserAddress,
    });

    if (result.success) {
      alert(`✅ ${result.message || 'NFT transfer initiated'}`);
      setShowTransferModal(false);
      setRecipientAddress('');
    } else {
      alert(`❌ Transfer failed: ${result.error}`);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadMetadata = () => {
    const metadata = generateInvoiceNFTMetadata({
      id: parseInt(nft.invoiceId),
      amount: nft.amount.toString(),
      commodity: nft.commodity,
      supplierCountry: nft.supplierCountry,
      buyerCountry: nft.buyerCountry,
      dueDate: Math.floor(new Date(nft.dueDate).getTime() / 1000),
      aprBasisPoints: nft.aprBasisPoints,
      verified: nft.verified,
      status: nft.status,
      tokenId: nft.tokenId,
      serialNumber: nft.serialNumber,
      createdAt: Math.floor(new Date(nft.createdAt).getTime() / 1000),
    });

    const blob = new Blob([JSON.stringify(metadata, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `earnx-nft-${nft.invoiceId}-metadata.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getStatusBadge = () => {
    const statusMap: Record<number, { label: string; color: string; icon: any }> = {
      0: { label: 'Pending', color: 'bg-yellow-100 text-yellow-800', icon: Clock },
      1: { label: 'HCS Verification', color: 'bg-blue-100 text-blue-800', icon: Shield },
      2: { label: 'Verified', color: 'bg-green-100 text-green-800', icon: CheckCircle },
      3: { label: 'Rejected', color: 'bg-red-100 text-red-800', icon: AlertCircle },
      4: { label: 'Funded', color: 'bg-purple-100 text-purple-800', icon: DollarSign },
      5: { label: 'Paid', color: 'bg-emerald-100 text-emerald-800', icon: CheckCircle },
    };

    const status = statusMap[nft.status] || statusMap[0];
    const Icon = status.icon;

    return (
      <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium ${status.color}`}>
        <Icon className="w-4 h-4" />
        {status.label}
      </span>
    );
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 z-50 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
        <div
          className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden pointer-events-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-blue-600 to-purple-600 text-white p-6">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <h2 className="text-2xl font-bold mb-2">{nft.name}</h2>
                <div className="flex items-center gap-3 text-sm">
                  <span className="flex items-center gap-1">
                    <Hash className="w-4 h-4" />
                    Token ID: {nft.tokenId}
                  </span>
                  <span className="flex items-center gap-1">
                    <Package className="w-4 h-4" />
                    Serial: {nft.serialNumber}
                  </span>
                </div>
              </div>
              <button
                onClick={onClose}
                className="text-white/80 hover:text-white transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Quick Actions */}
            <div className="mt-4 flex gap-2">
              {nft.hashScanNftUrl && (
                <a
                  href={nft.hashScanNftUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 bg-white/20 hover:bg-white/30 rounded-lg flex items-center gap-2 text-sm transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                  HashScan
                </a>
              )}
              <button
                onClick={() => copyToClipboard(nft.tokenId)}
                className="px-3 py-2 bg-white/20 hover:bg-white/30 rounded-lg flex items-center gap-2 text-sm transition-colors"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied!' : 'Copy ID'}
              </button>
              <button
                onClick={downloadMetadata}
                className="px-3 py-2 bg-white/20 hover:bg-white/30 rounded-lg flex items-center gap-2 text-sm transition-colors"
              >
                <Download className="w-4 h-4" />
                Metadata
              </button>
              {canTransfer && (
                <button
                  onClick={() => setShowTransferModal(true)}
                  className="px-3 py-2 bg-white/20 hover:bg-white/30 rounded-lg flex items-center gap-2 text-sm transition-colors"
                >
                  <Send className="w-4 h-4" />
                  Transfer
                </button>
              )}
            </div>
          </div>

          {/* Tabs */}
          <div className="border-b border-gray-200">
            <nav className="flex px-6">
              {[
                { id: 'details', label: 'Details' },
                { id: 'metadata', label: 'Metadata' },
                { id: 'history', label: 'History' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`py-4 px-4 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === tab.id
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          {/* Content */}
          <div className="p-6 overflow-y-auto max-h-[60vh]">
            {/* Details Tab */}
            {activeTab === 'details' && (
              <div className="space-y-6">
                {/* Status and Key Info */}
                <div className="flex items-center justify-between">
                  {getStatusBadge()}
                  {nft.verified && (
                    <span className="flex items-center gap-1 text-green-600">
                      <Shield className="w-5 h-5" />
                      <span className="font-medium">Verified</span>
                    </span>
                  )}
                </div>

                {/* Image */}
                {nft.image && (
                  <div className="rounded-xl overflow-hidden border border-gray-200">
                    <img
                      src={nft.image}
                      alt={nft.name}
                      className="w-full h-64 object-cover"
                    />
                  </div>
                )}

                {/* Description */}
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">Description</h3>
                  <p className="text-gray-600">{nft.description}</p>
                </div>

                {/* Invoice Details Grid */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-blue-50 rounded-lg p-4">
                    <div className="flex items-center gap-2 text-blue-600 mb-2">
                      <DollarSign className="w-5 h-5" />
                      <span className="font-medium">Invoice Amount</span>
                    </div>
                    <p className="text-2xl font-bold text-blue-900">
                      ${nft.amount.toLocaleString()} USDC
                    </p>
                  </div>

                  <div className="bg-green-50 rounded-lg p-4">
                    <div className="flex items-center gap-2 text-green-600 mb-2">
                      <TrendingUp className="w-5 h-5" />
                      <span className="font-medium">APR</span>
                    </div>
                    <p className="text-2xl font-bold text-green-900">
                      {(nft.aprBasisPoints / 100).toFixed(1)}%
                    </p>
                  </div>

                  <div className="bg-purple-50 rounded-lg p-4">
                    <div className="flex items-center gap-2 text-purple-600 mb-2">
                      <Package className="w-5 h-5" />
                      <span className="font-medium">Commodity</span>
                    </div>
                    <p className="text-lg font-semibold text-purple-900">
                      {nft.commodity}
                    </p>
                  </div>

                  <div className="bg-orange-50 rounded-lg p-4">
                    <div className="flex items-center gap-2 text-orange-600 mb-2">
                      <Calendar className="w-5 h-5" />
                      <span className="font-medium">Due Date</span>
                    </div>
                    <p className="text-lg font-semibold text-orange-900">
                      {new Date(nft.dueDate).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                {/* Trade Route */}
                <div className="bg-gradient-to-r from-blue-50 to-purple-50 rounded-lg p-4">
                  <div className="flex items-center gap-2 text-gray-700 mb-3">
                    <MapPin className="w-5 h-5" />
                    <span className="font-medium">Trade Route</span>
                  </div>
                  <div className="flex items-center justify-center gap-4">
                    <div className="text-center">
                      <p className="text-sm text-gray-600 mb-1">From</p>
                      <p className="text-lg font-bold text-gray-900">{nft.supplierCountry}</p>
                      <p className="text-sm text-gray-500">{nft.supplier}</p>
                    </div>
                    <div className="text-3xl text-gray-400">→</div>
                    <div className="text-center">
                      <p className="text-sm text-gray-600 mb-1">To</p>
                      <p className="text-lg font-bold text-gray-900">{nft.buyerCountry}</p>
                    </div>
                  </div>
                </div>

                {/* Additional Info */}
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-gray-600">Risk Score:</span>
                    <span className="ml-2 font-semibold">{nft.riskScore}</span>
                  </div>
                  <div>
                    <span className="text-gray-600">Created:</span>
                    <span className="ml-2 font-semibold">
                      {new Date(nft.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-600">Available for Investment:</span>
                    <span className="ml-2 font-semibold">
                      {nft.availableForInvestment ? 'Yes' : 'No'}
                    </span>
                  </div>
                  {nft.transactionId && (
                    <div>
                      <span className="text-gray-600">Transaction ID:</span>
                      <span className="ml-2 font-mono text-xs">
                        {nft.transactionId.substring(0, 10)}...
                      </span>
                    </div>
                  )}
                </div>

                {/* Transfer Warning */}
                {!canTransfer && transferReason && (
                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-medium text-yellow-900">Transfer Not Available</p>
                        <p className="text-sm text-yellow-700 mt-1">{transferReason}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Metadata Tab */}
            {activeTab === 'metadata' && (
              <div className="space-y-4">
                <h3 className="text-lg font-semibold text-gray-900">NFT Metadata</h3>
                <div className="bg-gray-50 rounded-lg p-4">
                  <pre className="text-sm text-gray-700 overflow-x-auto">
                    {JSON.stringify(
                      {
                        tokenId: nft.tokenId,
                        serialNumber: nft.serialNumber,
                        name: nft.name,
                        description: nft.description,
                        invoiceId: nft.invoiceId,
                        amount: nft.amount,
                        commodity: nft.commodity,
                        supplierCountry: nft.supplierCountry,
                        buyerCountry: nft.buyerCountry,
                        apr: (nft.aprBasisPoints / 100).toFixed(2) + '%',
                        status: nft.status,
                        verified: nft.verified,
                        createdAt: nft.createdAt,
                        dueDate: nft.dueDate,
                      },
                      null,
                      2
                    )}
                  </pre>
                </div>
              </div>
            )}

            {/* History Tab */}
            {activeTab === 'history' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2 mb-4">
                  <History className="w-5 h-5 text-gray-600" />
                  <h3 className="text-lg font-semibold text-gray-900">Transaction History</h3>
                </div>

                {nftHistory.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    <History className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                    <p>No transaction history available</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {nftHistory.map((tx, index) => (
                      <div key={index} className="bg-gray-50 rounded-lg p-4">
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-medium text-gray-900 capitalize">
                            {tx.type.replace('_', ' ')}
                          </span>
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                            tx.status === 'confirmed' ? 'bg-green-100 text-green-800' :
                            tx.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                            'bg-red-100 text-red-800'
                          }`}>
                            {tx.status}
                          </span>
                        </div>
                        <div className="text-sm text-gray-600 space-y-1">
                          <p>Hash: <span className="font-mono">{tx.hash.substring(0, 20)}...</span></p>
                          <p>Time: {new Date(tx.timestamp).toLocaleString()}</p>
                          {tx.amount !== '0' && (
                            <p>Amount: ${parseFloat(tx.amount).toLocaleString()} USDC</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Transfer Modal */}
      {showTransferModal && (
        <>
          <div className="fixed inset-0 bg-black/50 z-60" onClick={() => setShowTransferModal(false)} />
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 pointer-events-none">
            <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 pointer-events-auto">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold">Transfer NFT</h3>
                <button onClick={() => setShowTransferModal(false)}>
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Recipient Address
                  </label>
                  <input
                    type="text"
                    value={recipientAddress}
                    onChange={(e) => setRecipientAddress(e.target.value)}
                    placeholder="0x..."
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>

                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                  <p className="text-sm text-yellow-800">
                    <strong>Note:</strong> This will transfer the NFT ownership to the recipient address.
                    The transfer cannot be reversed.
                  </p>
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={() => setShowTransferModal(false)}
                    className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleTransfer}
                    disabled={isProcessing || !recipientAddress}
                    className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isProcessing ? 'Transferring...' : 'Transfer'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
