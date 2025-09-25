// components/pages/ModernSubmitInvoice.tsx - Modern EarnX Submit Invoice with Hedera Integration
import React, { useState } from 'react';
import {
  FileText, Hash,
  AlertCircle, CheckCircle, ExternalLink, Loader2, Shield,
  CloudUpload, XCircle, Clock, TrendingUp,
  Star, Award, ArrowRight, Play
} from 'lucide-react';
import { useEarnX } from '../../hooks/useEarnX';
// Removed unused imports
import { COMMODITIES, COUNTRIES } from '../../config/constants';
import { apiService, type InvoiceSubmissionData, type VerificationResult } from '../../services/api';
import { walletService, type WalletConnection, type TransactionData } from '../../services/wallet';

interface SubmitInvoiceForm {
  commodity: string;
  amount: string;
  exporterName: string;
  buyerName: string;
  originCountry: string;
  description: string;
  dueDate: string;
  documents: File[];
}

interface DocumentRequirement {
  name: string;
  description: string;
  required: boolean;
  file?: File;
}

interface SubmissionResult {
  success: boolean;
  hash?: string;
  error?: string;
  invoiceId?: string;
}

export function SubmitInvoice() {
  const {
    isConnected,
    address,
    loading: isLoading,
    error,
    isCorrectNetwork,
    networkInfo,
    submitInvoice,
    verifyInvoice,
    lastTxHash,
    lastTxUrl,
    getTransactionUrl
  } = useEarnX();

  const [formData, setFormData] = useState<SubmitInvoiceForm>({
    commodity: '',
    amount: '',
    exporterName: '',
    buyerName: '',
    originCountry: '',
    description: '',
    dueDate: '',
    documents: []
  });

  // Document requirements
  const [documentRequirements] = useState<DocumentRequirement[]>([
    {
      name: 'Commercial Invoice',
      description: 'Original commercial invoice with itemized goods and pricing',
      required: true
    },
    {
      name: 'Export License',
      description: 'Valid export license from country of origin',
      required: true
    },
    {
      name: 'Quality Certificate',
      description: 'Quality assurance certificate for the commodity',
      required: true
    },
    {
      name: 'Insurance Certificate',
      description: 'Cargo insurance certificate covering the shipment',
      required: true
    }
  ]);

  const [documents, setDocuments] = useState<File[]>([]);
  const [submissionResult, setSubmissionResult] = useState<SubmissionResult | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadedDocuments, setUploadedDocuments] = useState<{ [key: string]: File }>({});
  const [documentErrors, setDocumentErrors] = useState<{ [key: string]: string }>({});

  // HCS Verification States
  const [verificationStatus, setVerificationStatus] = useState<'idle' | 'requesting' | 'pending' | 'verified' | 'rejected'>('idle');
  const [verificationProgress, setVerificationProgress] = useState(0);
  const [hcsTransactionHash, setHcsTransactionHash] = useState<string>('');
  const [submittedInvoiceId, setSubmittedInvoiceId] = useState<number | null>(null);

  // Hybrid Architecture States
  const [walletConnection, setWalletConnection] = useState<WalletConnection | null>(null);
  const [verificationResult, setVerificationResult] = useState<VerificationResult | null>(null);
  const [transactionStep, setTransactionStep] = useState<'idle' | 'verification' | 'signing' | 'submission' | 'complete'>('idle');
  const [realHashScanUrl, setRealHashScanUrl] = useState<string>('');
  const [realNftTokenId, setRealNftTokenId] = useState<string>('');

  const handleInputChange = (field: keyof SubmitInvoiceForm, value: string) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const removeDocument = (index: number) => {
    setDocuments(prev => prev.filter((_, i) => i !== index));
  };

  // Document upload handlers
  const handleDocumentUpload = (requirementName: string, file: File) => {
    // Validate file type
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    if (!allowedTypes.includes(file.type)) {
      setDocumentErrors(prev => ({
        ...prev,
        [requirementName]: 'Only PDF, JPG, PNG, DOC, and DOCX files are allowed'
      }));
      return;
    }

    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      setDocumentErrors(prev => ({
        ...prev,
        [requirementName]: 'File size must be less than 10MB'
      }));
      return;
    }

    // Clear any previous errors
    setDocumentErrors(prev => {
      const newErrors = { ...prev };
      delete newErrors[requirementName];
      return newErrors;
    });

    // Add document
    setUploadedDocuments(prev => ({
      ...prev,
      [requirementName]: file
    }));

    // Update form data
    const allDocuments = Object.values({ ...uploadedDocuments, [requirementName]: file });
    setFormData(prev => ({
      ...prev,
      documents: allDocuments
    }));
  };

  // General file upload handler for the main upload area
  const handleGeneralFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    files.forEach(file => {
      // For general upload, we'll add to documents array
      setDocuments(prev => [...prev, file]);
      setFormData(prev => ({
        ...prev,
        documents: [...prev.documents, file]
      }));
    });
  };

  const removeDocumentUpload = (requirementName: string) => {
    setUploadedDocuments(prev => {
      const newDocs = { ...prev };
      delete newDocs[requirementName];
      return newDocs;
    });

    // Clear errors
    setDocumentErrors(prev => {
      const newErrors = { ...prev };
      delete newErrors[requirementName];
      return newErrors;
    });

    // Update form data
    const allDocuments = Object.values(uploadedDocuments).filter(doc =>
      doc !== uploadedDocuments[requirementName]
    );
    setFormData(prev => ({
      ...prev,
      documents: allDocuments
    }));
  };

  // New Hybrid Architecture Submit Function
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    console.log('🚀 Starting hybrid invoice submission...');
    console.log('📊 Connection status:', { isConnected, isCorrectNetwork, address });

    if (!isConnected || !isCorrectNetwork) {
      alert('Please connect to Hedera Testnet');
      return;
    }

    setIsSubmitting(true);
    setSubmissionResult(null);
    setTransactionStep('verification');

    try {
      // Step 1: Connect Wallet
      console.log('🔗 Step 1: Connecting wallet...');
      const connection = await walletService.connect();
      setWalletConnection(connection);
      console.log('✅ Wallet connected:', connection);

      // Step 2: Prepare Invoice Data
      const documentFiles = Object.values(uploadedDocuments);
      let finalDocuments = documentFiles;

      // Create dummy documents if none uploaded (for testing)
      if (documentFiles.length === 0) {
        console.log('⚠️ Creating dummy documents for testing...');
        const dummyDocuments = [];
        for (let i = 0; i < 4; i++) {
          const dummyContent = `Dummy document ${i + 1} content for testing`;
          const blob = new Blob([dummyContent], { type: 'text/plain' });
          const file = new File([blob], `dummy-document-${i + 1}.txt`, { type: 'text/plain' });
          dummyDocuments.push(file);
        }
        finalDocuments = dummyDocuments;
      }

      const invoiceData: InvoiceSubmissionData = {
        supplier: formData.exporterName || 'Test Supplier',
        buyer: formData.buyerName || 'Test Buyer',
        amount: formData.amount || '10000',
        commodity: formData.commodity || 'Coffee',
        supplierCountry: formData.originCountry || 'NG',
        buyerCountry: 'KE', // Default to Kenya (supported)
        dueDate: formData.dueDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        aprBasisPoints: 1200, // 12% APR
        documentFile: finalDocuments[0] // Use first document
      };

      console.log('📋 Invoice data prepared:', invoiceData);

      // Step 3: Submit to Backend for Verification
      console.log('🔍 Step 3: Submitting for verification...');
      setVerificationStatus('requesting');
      setVerificationProgress(25);

      const verification = await apiService.submitInvoiceForVerification(invoiceData);
      setVerificationResult(verification);
      console.log('✅ Verification completed:', verification);

      setVerificationStatus('verified');
      setVerificationProgress(50);

      // Step 4: Prepare and Sign Transaction
      console.log('✍️ Step 4: Preparing transaction for signing...');
      setTransactionStep('signing');
      setVerificationProgress(75);

      const transactionData = walletService.prepareInvoiceTransaction(invoiceData);
      const signedTransactionBytes = await walletService.signTransaction(transactionData);
      console.log('✅ Transaction signed successfully');

      // Step 5: Submit to Blockchain with NFT Minting
      console.log('📤 Step 5: Minting NFT and submitting to blockchain...');
      setTransactionStep('submission');

      // Generate document hashes for on-chain storage
      const documentHashes = await Promise.all(
        finalDocuments.map(async (file) => {
          const buffer = await file.arrayBuffer();
          const hashArray = await crypto.subtle.digest('SHA-256', buffer);
          return Array.from(new Uint8Array(hashArray))
            .map(b => b.toString(16).padStart(2, '0'))
            .join('');
        })
      );

      // Submit invoice with NFT minting
      const blockchainResult = await apiService.submitInvoiceWithNFT({
        invoiceId: verification.invoiceId || `INV-${Date.now()}`,
        supplier: connection.accountId,
        buyer: invoiceData.buyer,
        amount: invoiceData.amount,
        commodity: invoiceData.commodity,
        supplierCountry: invoiceData.supplierCountry,
        buyerCountry: invoiceData.buyerCountry,
        dueDate: invoiceData.dueDate,
        aprBasisPoints: invoiceData.aprBasisPoints,
        documentHashes,
      });

      console.log('✅ NFT minted and transaction submitted:', blockchainResult);

      // Step 6: Complete and Show Results
      setTransactionStep('complete');
      setVerificationProgress(100);
      setRealHashScanUrl(blockchainResult.hashScanUrl || '');
      setRealNftTokenId(blockchainResult.nftTokenId || '');
      setHcsTransactionHash(blockchainResult.transactionId || '');

      setSubmissionResult({
        success: true,
        hash: blockchainResult.transactionId,
        invoiceId: blockchainResult.invoiceId || verification.invoiceId
      });

      console.log('🎉 Invoice submission completed successfully!');
      console.log('📋 Results:', {
        transactionId: blockchainResult.transactionId,
        hashScanUrl: blockchainResult.hashScanUrl,
        nftTokenId: blockchainResult.nftTokenId,
        invoiceId: blockchainResult.invoiceId
      });

    } catch (error) {
      console.error('❌ Hybrid submission failed:', error);

      setSubmissionResult({
        success: false,
        error: error instanceof Error ? error.message : 'Transaction failed'
      });

      setVerificationStatus('rejected');
      setTransactionStep('idle');
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    setFormData({
      commodity: '',
      amount: '',
      exporterName: '',
      buyerName: '',
      originCountry: '',
      description: '',
      dueDate: '',
      documents: []
    });
    setUploadedDocuments({});
    setDocumentErrors({});
    setSubmissionResult(null);
    setVerificationStatus('idle');
    setVerificationProgress(0);
    setHcsTransactionHash('');
    setSubmittedInvoiceId(null);
  };

  const fillTestData = () => {
    setFormData({
      commodity: 'Coffee',
      amount: '50000',
      exporterName: 'Nigerian Coffee Exporters Ltd',
      buyerName: 'Kenyan Coffee Importers Ltd',
      originCountry: 'NG', // Use Nigeria (supported)
      description: 'Premium Arabica coffee beans, Grade A quality',
      dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 30 days from now
      documents: []
    });
  };

  // If not connected, show connection prompt
  if (!isConnected) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-emerald-50 flex items-center justify-center">
        <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full border border-gray-100">
          <div className="text-center">
            <div className="w-16 h-16 bg-gradient-to-r from-blue-500 to-emerald-500 rounded-full flex items-center justify-center mx-auto mb-6">
              <FileText className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-3xl font-bold text-gray-800 mb-2">
              Submit Invoice
            </h1>
            <p className="text-gray-600 mb-6">
              Connect your wallet to submit trade invoices
            </p>
            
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

  // Debug logging
  console.log('🎯 Current state:', {
    submissionResult,
    verificationStatus,
    verificationProgress,
    isSubmitting,
    submittedInvoiceId
  });

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-emerald-50">
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        {/* Header */}
        <div className="bg-white rounded-2xl shadow-lg p-6 mb-8 border border-gray-100">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-800 mb-2">
                📄 Submit Trade Invoice
              </h1>
              <p className="text-gray-600">Create a new trade finance invoice on Hedera</p>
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

        {/* Error Display */}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl mb-6">
            <div className="flex items-center space-x-2">
              <AlertCircle className="w-5 h-5" />
              <span>{error}</span>
            </div>
          </div>
        )}

        {/* Success Display with HCS Verification Status */}
        {submissionResult?.success && (() => {
          console.log('🎨 Rendering success UI with submissionResult:', submissionResult);
          return (
            <div className="space-y-4 mb-6">
              {/* Initial Success */}
              <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-xl">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                  <CheckCircle className="w-5 h-5" />
                  <span>Invoice submitted successfully!</span>
                </div>
                {submissionResult.hash && (
                  <a
                    href={getTransactionUrl(submissionResult.hash)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center space-x-1 text-green-600 hover:text-green-800 underline"
                  >
                    <Hash className="w-4 h-4" />
                    <span>View on HashScan</span>
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
              </div>
            </div>

            {/* HCS Verification Status */}
            {verificationStatus !== 'idle' && (
              <div className="bg-white border border-gray-200 rounded-xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-gray-800 flex items-center gap-2">
                    <Shield className="w-5 h-5 text-blue-600" />
                    HCS Verification Status
                  </h3>
                  {submittedInvoiceId && (
                    <span className="text-sm text-gray-600">Invoice #{submittedInvoiceId}</span>
                  )}
                </div>

                {/* Progress Bar */}
                <div className="mb-4">
                  <div className="flex justify-between text-sm text-gray-600 mb-2">
                    <span>Verification Progress</span>
                    <span>{verificationProgress}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-gradient-to-r from-blue-500 to-green-500 h-2 rounded-full transition-all duration-500"
                      style={{ width: `${verificationProgress}%` }}
                    ></div>
                  </div>
                </div>

                {/* Status Steps */}
                <div className="space-y-3">
                  <div className={`flex items-center gap-3 ${verificationStatus === 'requesting' ? 'text-blue-600' : verificationProgress >= 25 ? 'text-green-600' : 'text-gray-400'}`}>
                    {verificationStatus === 'requesting' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : verificationProgress >= 25 ? (
                      <CheckCircle className="w-4 h-4" />
                    ) : (
                      <Clock className="w-4 h-4" />
                    )}
                    <span className="text-sm font-medium">HCS verification request submitted</span>
                  </div>

                  <div className={`flex items-center gap-3 ${verificationStatus === 'pending' ? 'text-blue-600' : verificationProgress >= 50 ? 'text-green-600' : 'text-gray-400'}`}>
                    {verificationStatus === 'pending' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : verificationProgress >= 50 ? (
                      <CheckCircle className="w-4 h-4" />
                    ) : (
                      <Clock className="w-4 h-4" />
                    )}
                    <span className="text-sm font-medium">Validators reviewing documents</span>
                  </div>

                  <div className={`flex items-center gap-3 ${verificationStatus === 'verified' ? 'text-green-600' : 'text-gray-400'}`}>
                    {verificationStatus === 'verified' ? (
                      <CheckCircle className="w-4 h-4" />
                    ) : (
                      <Clock className="w-4 h-4" />
                    )}
                    <span className="text-sm font-medium">Consensus reached - Invoice verified</span>
                  </div>
                </div>

                {/* Final Status */}
                {verificationStatus === 'verified' && (
                  <div className="mt-4 p-4 bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 rounded-xl">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Award className="w-5 h-5 text-green-600" />
                        <span className="text-green-800 font-medium">Invoice verified and available for investment!</span>
                      </div>
                      <ArrowRight className="w-4 h-4 text-green-600" />
                    </div>
                    <p className="text-sm text-green-700 mt-2">
                      Your invoice is now visible in the Investment Opportunities and NFT Gallery.
                    </p>

                    {/* Action Buttons */}
                    <div className="flex gap-3 mt-4">
                      <button
                        onClick={() => {
                          // Navigate to Investment tab
                          const investTab = document.querySelector('[data-tab="invest"]') as HTMLElement;
                          if (investTab) investTab.click();
                        }}
                        className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm font-medium flex items-center gap-2"
                      >
                        <TrendingUp className="w-4 h-4" />
                        View Investment Opportunities
                      </button>
                      <button
                        onClick={() => {
                          // Navigate to NFT Gallery tab
                          const nftTab = document.querySelector('[data-tab="nft-gallery"]') as HTMLElement;
                          if (nftTab) nftTab.click();
                        }}
                        className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium flex items-center gap-2"
                      >
                        <Star className="w-4 h-4" />
                        View NFT Gallery
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          );
        })()}

        {/* Error Display */}
        {submissionResult?.error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl mb-6">
            <div className="flex items-center space-x-2">
              <XCircle className="w-5 h-5" />
              <span>Error: {submissionResult.error}</span>
            </div>
          </div>
        )}

        {/* Form */}
        <div className="bg-white rounded-2xl shadow-lg p-8 border border-gray-100">
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Basic Information */}
            <div>
              <h2 className="text-xl font-semibold text-gray-800 mb-4">Basic Information</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Commodity *
                  </label>
                  <select
                    value={formData.commodity}
                    onChange={(e) => handleInputChange('commodity', e.target.value)}
                    className="modern-input"
                    required
                  >
                    {COMMODITIES.map(commodity => (
                      <option key={commodity.value} value={commodity.value}>
                        {commodity.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Amount (USD) *
                  </label>
                  <input
                    type="number"
                    value={formData.amount}
                    onChange={(e) => handleInputChange('amount', e.target.value)}
                    className="modern-input"
                    placeholder="10000"
                    min="1000"
                    max="1000000"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Supplier Country *
                  </label>
                  <select
                    value={formData.originCountry}
                    onChange={(e) => handleInputChange('originCountry', e.target.value)}
                    className="modern-input"
                    required
                  >
                    <option value="">Select country</option>
                    {COUNTRIES.filter(c => c.supported).map(country => (
                      <option key={country.value} value={country.value}>
                        {country.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Due Date *
                  </label>
                  <input
                    type="date"
                    value={formData.dueDate}
                    onChange={(e) => handleInputChange('dueDate', e.target.value)}
                    className="modern-input"
                    min={new Date().toISOString().split('T')[0]}
                    required
                  />
                </div>
              </div>
            </div>

            {/* Company Information */}
            <div>
              <h2 className="text-xl font-semibold text-gray-800 mb-4">Company Information</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Exporter Name *
                  </label>
                  <input
                    type="text"
                    value={formData.exporterName}
                    onChange={(e) => handleInputChange('exporterName', e.target.value)}
                    className="modern-input"
                    placeholder="ABC Trading Ltd"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Buyer Name *
                  </label>
                  <input
                    type="text"
                    value={formData.buyerName}
                    onChange={(e) => handleInputChange('buyerName', e.target.value)}
                    className="modern-input"
                    placeholder="XYZ Imports GmbH"
                    required
                  />
                </div>
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Description *
              </label>
              <textarea
                value={formData.description}
                onChange={(e) => handleInputChange('description', e.target.value)}
                className="modern-input"
                rows={4}
                placeholder="Premium quality cocoa beans, Grade A, FOB Lagos Port"
                required
              />
            </div>

            {/* Document Upload */}
            <div>
              <h2 className="text-xl font-semibold text-gray-800 mb-4">Supporting Documents</h2>
              <div className="space-y-4">
                <div className="border-2 border-dashed border-gray-300 rounded-xl p-6 text-center hover:border-blue-400 transition-colors">
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                    onChange={handleGeneralFileUpload}
                    className="hidden"
                    id="document-upload"
                  />
                  <label htmlFor="document-upload" className="cursor-pointer">
                    <CloudUpload className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                    <p className="text-lg font-medium text-gray-700 mb-2">Upload Documents</p>
                    <p className="text-sm text-gray-500">
                      Invoice, Export License, Quality Certificate, etc.
                    </p>
                    <p className="text-xs text-gray-400 mt-2">
                      PDF, JPG, PNG, DOC, DOCX (Max 10MB each)
                    </p>
                  </label>
                </div>

                {/* Uploaded Documents */}
                {documents.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-medium text-gray-700">Uploaded Documents:</h3>
                    {documents.map((file, index) => (
                      <div key={index} className="flex items-center justify-between bg-gray-50 p-3 rounded-lg">
                        <div className="flex items-center space-x-3">
                          <FileText className="w-5 h-5 text-blue-500" />
                          <span className="text-sm text-gray-700">{file.name}</span>
                          <span className="text-xs text-gray-500">
                            ({(file.size / 1024 / 1024).toFixed(2)} MB)
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeDocument(index)}
                          className="text-red-500 hover:text-red-700 transition-colors"
                        >
                          <XCircle className="w-5 h-5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Document Upload Section */}
            <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-2xl p-6 border border-blue-100">
              <div className="flex items-center gap-3 mb-6">
                <div className="p-2 bg-blue-100 rounded-lg">
                  <FileText className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">Supporting Documents</h3>
                  <p className="text-sm text-gray-600">Upload all 4 required documents (PDF, JPG, PNG, DOC, DOCX - Max 10MB each)</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {documentRequirements.map((requirement, index) => (
                  <div key={requirement.name} className="bg-white rounded-xl p-4 border border-gray-200">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <h4 className="font-medium text-gray-900 flex items-center gap-2">
                          {requirement.name}
                          {requirement.required && <span className="text-red-500">*</span>}
                        </h4>
                        <p className="text-xs text-gray-600 mt-1">{requirement.description}</p>
                      </div>
                      {uploadedDocuments[requirement.name] && (
                        <CheckCircle className="w-5 h-5 text-green-500 flex-shrink-0" />
                      )}
                    </div>

                    {!uploadedDocuments[requirement.name] ? (
                      <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center hover:border-blue-400 transition-colors">
                        <input
                          type="file"
                          id={`doc-${index}`}
                          accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              handleDocumentUpload(requirement.name, file);
                            }
                          }}
                          className="hidden"
                        />
                        <label
                          htmlFor={`doc-${index}`}
                          className="cursor-pointer flex flex-col items-center gap-2"
                        >
                          <CloudUpload className="w-8 h-8 text-gray-400" />
                          <span className="text-sm text-gray-600">Click to upload</span>
                          <span className="text-xs text-gray-500">PDF, JPG, PNG, DOC, DOCX</span>
                        </label>
                      </div>
                    ) : (
                      <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <FileText className="w-4 h-4 text-green-600" />
                            <span className="text-sm font-medium text-green-800">
                              {uploadedDocuments[requirement.name].name}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeDocumentUpload(requirement.name)}
                            className="text-red-500 hover:text-red-700 transition-colors"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="text-xs text-green-600 mt-1">
                          {(uploadedDocuments[requirement.name].size / 1024 / 1024).toFixed(2)} MB
                        </div>
                      </div>
                    )}

                    {documentErrors[requirement.name] && (
                      <div className="mt-2 text-xs text-red-600 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" />
                        {documentErrors[requirement.name]}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Document Upload Summary */}
              <div className="mt-4 p-3 bg-white rounded-lg border border-gray-200">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">
                    Documents uploaded: {Object.keys(uploadedDocuments).length} / 4
                  </span>
                  <div className="flex items-center gap-2">
                    {Object.keys(uploadedDocuments).length === 4 ? (
                      <>
                        <CheckCircle className="w-4 h-4 text-green-500" />
                        <span className="text-sm text-green-600 font-medium">All documents ready</span>
                      </>
                    ) : (
                      <>
                        <Clock className="w-4 h-4 text-orange-500" />
                        <span className="text-sm text-orange-600">
                          {4 - Object.keys(uploadedDocuments).length} more required
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Submit Button */}
            <div className="flex justify-end space-x-4">
              <button
                type="button"
                onClick={resetForm}
                className="px-6 py-3 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 transition-colors"
              >
                Reset
              </button>

              <button
                type="button"
                onClick={fillTestData}
                className="px-6 py-3 bg-yellow-500 text-white rounded-xl hover:bg-yellow-600 transition-colors flex items-center space-x-2"
              >
                <Play className="w-4 h-4" />
                <span>Fill Test Data</span>
              </button>

              <button
                type="submit"
                disabled={isSubmitting || isLoading}
                className="gradient-button disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <>
                    <FileText className="w-5 h-5" />
                    <span>Submit Invoice</span>
                  </>
                )}
              </button>
            </div>
          </form>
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
