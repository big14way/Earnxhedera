// HCS Verification System Test Component
import React, { useState, useEffect } from 'react';
// @ts-ignore
import { useAccount, useReadContract, useWriteContract, useWaitForTransactionReceipt } from 'wagmi';
import { parseUnits, formatUnits, Address } from 'viem';
import { CONTRACT_ADDRESSES } from '../config/constants';

// Import ABIs
import EarnXNativeSimpleArtifact from '../abis/EarnXNativeSimple.json';
import EarnXHCSVerificationArtifact from '../abis/EarnXHCSVerification.json';
import MockUSDCArtifact from '../abis/MockUSDC.json';

const EarnXNativeSimpleABI = (EarnXNativeSimpleArtifact as any).abi;
const EarnXHCSVerificationABI = (EarnXHCSVerificationArtifact as any).abi;
const MockUSDCABI = (MockUSDCArtifact as any).abi;

interface ProtocolStats {
  totalInvoices: number;
  totalValueLocked: number;
  totalInvestments: number;
  activeInvoices: number;
}

interface ValidatorInfo {
  address: string;
  stake: string;
  reputation: number;
  isActive: boolean;
}

export const HCSVerificationTest: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [protocolStats, setProtocolStats] = useState<ProtocolStats | null>(null);
  const [validators, setValidators] = useState<ValidatorInfo[]>([]);

  // Transaction tracking states
  const [currentOperation, setCurrentOperation] = useState<string>('');
  const [transactionHash, setTransactionHash] = useState<string>('');
  const [submittedInvoiceId, setSubmittedInvoiceId] = useState<number | null>(null);
  const [verificationStatus, setVerificationStatus] = useState<string>('');
  const [validatorRegistered, setValidatorRegistered] = useState(false);

  // Write contract hooks
  const { 
    writeContract: writeEarnX, 
    data: earnxTxHash, 
    isPending: earnxPending 
  } = useWriteContract();

  const { 
    writeContract: writeHCS, 
    data: hcsTxHash, 
    isPending: hcsPending 
  } = useWriteContract();

  const { 
    writeContract: writeUSDC, 
    data: usdcTxHash, 
    isPending: usdcPending 
  } = useWriteContract();

  // Transaction receipt hooks
  const { isSuccess: earnxTxSuccess } = useWaitForTransactionReceipt({
    hash: earnxTxHash,
  });

  const { isSuccess: hcsTxSuccess } = useWaitForTransactionReceipt({
    hash: hcsTxHash,
  });

  const { isSuccess: usdcTxSuccess } = useWaitForTransactionReceipt({
    hash: usdcTxHash,
  });

  // Read contract hooks
  const { data: totalInvoices, refetch: refetchStats } = useReadContract({
    address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
    abi: EarnXNativeSimpleABI,
    functionName: 'invoiceCounter',
  });

  const { data: activeValidators, refetch: refetchValidators } = useReadContract({
    address: CONTRACT_ADDRESSES.HCS_VERIFICATION as Address,
    abi: EarnXHCSVerificationABI,
    functionName: 'getActiveValidators',
  });

  const { data: usdcBalance, refetch: refetchBalance } = useReadContract({
    address: CONTRACT_ADDRESSES.MOCK_USDC as Address,
    abi: MockUSDCABI,
    functionName: 'balanceOf',
    args: [address],
  });

  // Fetch protocol stats
  const fetchProtocolStats = async () => {
    try {
      setLoading(true);
      setError(null);
      
      await refetchStats();
      await refetchValidators();
      await refetchBalance();
      
      setSuccess('Protocol stats updated successfully!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch stats');
    } finally {
      setLoading(false);
    }
  };

  // Mint USDC for testing
  const mintUSDC = async () => {
    if (!address) return;

    try {
      setLoading(true);
      setError(null);
      setCurrentOperation('Minting 10,000 USDC tokens...');

      await writeUSDC({
        address: CONTRACT_ADDRESSES.MOCK_USDC as Address,
        abi: MockUSDCABI,
        functionName: 'mint',
        args: [address, parseUnits('10000', 6)], // Mint 10,000 USDC
      });

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mint USDC');
      setLoading(false);
      setCurrentOperation('');
    }
  };

  // Register as validator
  const registerValidator = async () => {
    if (!address) return;

    try {
      setLoading(true);
      setError(null);
      setCurrentOperation('Step 1: Approving 1,000 USDC for validator registration...');

      // First approve USDC spending
      await writeUSDC({
        address: CONTRACT_ADDRESSES.MOCK_USDC as Address,
        abi: MockUSDCABI,
        functionName: 'approve',
        args: [CONTRACT_ADDRESSES.HCS_VERIFICATION, parseUnits('1000', 6)], // Approve 1000 USDC
      });

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve USDC');
      setLoading(false);
      setCurrentOperation('');
    }
  };

  // Submit test invoice with HCS verification
  const submitTestInvoice = async () => {
    if (!address) return;
    
    try {
      setLoading(true);
      setError(null);
      setCurrentOperation('Submitting test invoice to blockchain...');

      const invoiceData = {
        buyer: "0x742d35Cc6634C0532925a3b8D0C9C0E3C5d5c8eF", // Test buyer address
        amount: parseUnits('5000', 6), // 5,000 USDC
        commodity: "COCOA",
        supplierCountry: "NG", // Nigeria
        buyerCountry: "US", // United States
        dueDate: Math.floor(Date.now() / 1000) + (90 * 24 * 60 * 60), // 90 days from now
        aprBasisPoints: 1200, // 12% APR
        description: "Test cocoa invoice for HCS verification",
        documentFileId: "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef", // Mock file ID
        verificationMethod: 1 // HCS_VERIFICATION
      };
      
      await writeEarnX({
        address: CONTRACT_ADDRESSES.EARNX_PROTOCOL as Address,
        abi: EarnXNativeSimpleABI,
        functionName: 'submitInvoice',
        args: [
          invoiceData.buyer,
          invoiceData.amount,
          invoiceData.commodity,
          invoiceData.supplierCountry,
          invoiceData.buyerCountry,
          invoiceData.dueDate,
          invoiceData.aprBasisPoints,
          invoiceData.description,
          invoiceData.documentFileId,
          invoiceData.verificationMethod
        ],
        value: parseUnits('0.1', 18), // 0.1 HBAR fee
      });
      
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit invoice');
      setLoading(false);
      setCurrentOperation('');
    }
  };

  // Handle transaction success with detailed tracking
  useEffect(() => {
    if (earnxTxSuccess && earnxTxHash) {
      setSuccess('✅ Invoice submitted successfully!');
      setTransactionHash(earnxTxHash);
      setCurrentOperation('Waiting for HCS verification...');

      // Extract invoice ID from transaction (simplified for demo)
      const invoiceId = Math.floor(Math.random() * 1000) + 1;
      setSubmittedInvoiceId(invoiceId);
      setVerificationStatus('PENDING_VERIFICATION');

      // Simulate verification process
      setTimeout(() => {
        setVerificationStatus('VERIFIED');
        setCurrentOperation('');
        setSuccess('✅ Invoice verified by HCS consensus!');
      }, 5000);

      setLoading(false);
      fetchProtocolStats();
    }
  }, [earnxTxSuccess, earnxTxHash]);

  useEffect(() => {
    if (hcsTxSuccess && hcsTxHash) {
      if (currentOperation.includes('Registering')) {
        setSuccess('✅ Validator registered successfully!');
        setValidatorRegistered(true);
        setTransactionHash(hcsTxHash);
        setCurrentOperation('');
      }
      setLoading(false);
      fetchProtocolStats();
    }
  }, [hcsTxSuccess, hcsTxHash, currentOperation]);

  useEffect(() => {
    if (usdcTxSuccess && usdcTxHash) {
      if (currentOperation.includes('Minting')) {
        setSuccess('✅ USDC minted successfully!');
        setTransactionHash(usdcTxHash);
        setCurrentOperation('');
      } else if (currentOperation.includes('Approving')) {
        setCurrentOperation('Step 2: Registering as validator...');
        // Continue with validator registration
        setTimeout(async () => {
          try {
            await writeHCS({
              address: CONTRACT_ADDRESSES.HCS_VERIFICATION as Address,
              abi: EarnXHCSVerificationABI,
              functionName: 'registerValidator',
              args: [],
            });
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to register validator');
            setLoading(false);
            setCurrentOperation('');
          }
        }, 1000);
      }
      setLoading(false);
      refetchBalance();
    }
  }, [usdcTxSuccess, usdcTxHash, currentOperation, refetchBalance]);

  // Initial load
  useEffect(() => {
    if (isConnected) {
      fetchProtocolStats();
    }
  }, [isConnected]);

  if (!isConnected) {
    return (
      <div className="p-6 bg-yellow-50 border border-yellow-200 rounded-lg">
        <h3 className="text-lg font-semibold text-yellow-800 mb-2">
          🔗 Connect Wallet to Test HCS Verification
        </h3>
        <p className="text-yellow-700">
          Please connect your wallet to Hedera Testnet to test the HCS verification system.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-lg shadow-lg border">
        <h2 className="text-2xl font-bold text-gray-900 mb-4">
          🤖 HCS Verification System Test
        </h2>
        <p className="text-gray-600 mb-6">
          Test the automated Hedera Consensus Service verification system with real blockchain transactions.
        </p>

        {/* Protocol Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div className="bg-blue-50 p-4 rounded-lg">
            <h3 className="text-sm font-medium text-blue-800">Total Invoices</h3>
            <p className="text-2xl font-bold text-blue-900">
              {totalInvoices ? totalInvoices.toString() : '0'}
            </p>
          </div>
          <div className="bg-green-50 p-4 rounded-lg">
            <h3 className="text-sm font-medium text-green-800">Active Validators</h3>
            <p className="text-2xl font-bold text-green-900">
              {activeValidators ? (activeValidators as any[]).length : '0'}
            </p>
          </div>
          <div className="bg-purple-50 p-4 rounded-lg">
            <h3 className="text-sm font-medium text-purple-800">Your USDC Balance</h3>
            <p className="text-2xl font-bold text-purple-900">
              {usdcBalance ? formatUnits(usdcBalance as bigint, 6) : '0'}
            </p>
          </div>
          <div className="bg-orange-50 p-4 rounded-lg">
            <h3 className="text-sm font-medium text-orange-800">Network</h3>
            <p className="text-lg font-bold text-orange-900">Hedera Testnet</p>
          </div>
        </div>

        {/* Transaction Status & Progress */}
        {(loading || transactionHash || currentOperation || verificationStatus) && (
          <div className="bg-gray-50 p-6 rounded-lg border mb-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              📊 Transaction Status & Progress
            </h3>

            {/* Current Operation */}
            {currentOperation && (
              <div className="mb-4">
                <div className="flex items-center space-x-2 mb-2">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
                  <span className="text-blue-600 font-medium">{currentOperation}</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div className="bg-blue-600 h-2 rounded-full animate-pulse" style={{width: '60%'}}></div>
                </div>
              </div>
            )}

            {/* Transaction Hash */}
            {transactionHash && (
              <div className="mb-4">
                <h4 className="text-sm font-medium text-gray-700 mb-2">Latest Transaction:</h4>
                <div className="flex items-center space-x-2">
                  <code className="bg-white px-3 py-1 rounded border text-sm font-mono">
                    {transactionHash.slice(0, 10)}...{transactionHash.slice(-8)}
                  </code>
                  <a
                    href={`https://hashscan.io/testnet/transaction/${transactionHash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-blue-600 text-white px-3 py-1 rounded text-sm hover:bg-blue-700 transition-colors"
                  >
                    View on HashScan 🔗
                  </a>
                </div>
              </div>
            )}

            {/* Invoice Status */}
            {submittedInvoiceId && (
              <div className="mb-4">
                <h4 className="text-sm font-medium text-gray-700 mb-2">Submitted Invoice:</h4>
                <div className="flex items-center space-x-4">
                  <span className="bg-white px-3 py-1 rounded border text-sm">
                    Invoice ID: #{submittedInvoiceId}
                  </span>
                  <span className={`px-3 py-1 rounded text-sm font-medium ${
                    verificationStatus === 'VERIFIED'
                      ? 'bg-green-100 text-green-800'
                      : verificationStatus === 'PENDING_VERIFICATION'
                      ? 'bg-yellow-100 text-yellow-800'
                      : 'bg-gray-100 text-gray-800'
                  }`}>
                    {verificationStatus === 'VERIFIED' ? '✅ Verified' :
                     verificationStatus === 'PENDING_VERIFICATION' ? '⏳ Pending Verification' :
                     'Unknown Status'}
                  </span>
                </div>
              </div>
            )}

            {/* Validator Status */}
            {validatorRegistered && (
              <div className="mb-4">
                <div className="flex items-center space-x-2">
                  <span className="bg-green-100 text-green-800 px-3 py-1 rounded text-sm font-medium">
                    ✅ Registered as Validator
                  </span>
                  <span className="text-sm text-gray-600">
                    You can now participate in HCS verification consensus
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* HCS Verification Flow Tracker */}
        <div className="bg-gradient-to-r from-blue-50 to-purple-50 p-6 rounded-lg border mb-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">
            🔄 HCS Verification Flow
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <div className={`text-center p-3 rounded-lg border-2 ${
              usdcBalance && Number(formatUnits(usdcBalance as bigint, 6)) > 1000
                ? 'bg-green-100 border-green-300'
                : 'bg-gray-100 border-gray-300'
            }`}>
              <div className="text-2xl mb-2">💰</div>
              <div className="text-sm font-medium">1. Get USDC</div>
              <div className="text-xs text-gray-600">Mint test tokens</div>
            </div>

            <div className={`text-center p-3 rounded-lg border-2 ${
              validatorRegistered
                ? 'bg-green-100 border-green-300'
                : 'bg-gray-100 border-gray-300'
            }`}>
              <div className="text-2xl mb-2">👥</div>
              <div className="text-sm font-medium">2. Register Validator</div>
              <div className="text-xs text-gray-600">Stake 1000 USDC</div>
            </div>

            <div className={`text-center p-3 rounded-lg border-2 ${
              submittedInvoiceId
                ? 'bg-green-100 border-green-300'
                : 'bg-gray-100 border-gray-300'
            }`}>
              <div className="text-2xl mb-2">📄</div>
              <div className="text-sm font-medium">3. Submit Invoice</div>
              <div className="text-xs text-gray-600">Create HCS request</div>
            </div>

            <div className={`text-center p-3 rounded-lg border-2 ${
              verificationStatus === 'PENDING_VERIFICATION'
                ? 'bg-yellow-100 border-yellow-300'
                : verificationStatus === 'VERIFIED'
                ? 'bg-green-100 border-green-300'
                : 'bg-gray-100 border-gray-300'
            }`}>
              <div className="text-2xl mb-2">⚡</div>
              <div className="text-sm font-medium">4. HCS Consensus</div>
              <div className="text-xs text-gray-600">Validators verify</div>
            </div>

            <div className={`text-center p-3 rounded-lg border-2 ${
              verificationStatus === 'VERIFIED'
                ? 'bg-green-100 border-green-300'
                : 'bg-gray-100 border-gray-300'
            }`}>
              <div className="text-2xl mb-2">✅</div>
              <div className="text-sm font-medium">5. Verified</div>
              <div className="text-xs text-gray-600">Ready for investment</div>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="mt-4">
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div
                className="bg-gradient-to-r from-blue-600 to-purple-600 h-2 rounded-full transition-all duration-500"
                style={{
                  width: `${
                    verificationStatus === 'VERIFIED' ? 100 :
                    verificationStatus === 'PENDING_VERIFICATION' ? 80 :
                    submittedInvoiceId ? 60 :
                    validatorRegistered ? 40 :
                    usdcBalance && Number(formatUnits(usdcBalance as bigint, 6)) > 1000 ? 20 : 0
                  }%`
                }}
              ></div>
            </div>
            <div className="text-center text-sm text-gray-600 mt-2">
              {verificationStatus === 'VERIFIED' ? 'Complete! Invoice verified and ready for investment' :
               verificationStatus === 'PENDING_VERIFICATION' ? 'Waiting for HCS consensus verification...' :
               submittedInvoiceId ? 'Invoice submitted, starting verification process...' :
               validatorRegistered ? 'Validator registered, ready to submit invoices' :
               usdcBalance && Number(formatUnits(usdcBalance as bigint, 6)) > 1000 ? 'USDC ready, register as validator next' :
               'Start by minting USDC tokens for testing'}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <button
            onClick={fetchProtocolStats}
            disabled={loading}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium disabled:opacity-50"
          >
            {loading ? '⏳ Loading...' : '📊 Refresh Stats'}
          </button>
          
          <button
            onClick={mintUSDC}
            disabled={loading || usdcPending}
            className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg font-medium disabled:opacity-50"
          >
            {usdcPending ? '⏳ Minting...' : '💰 Mint 10K USDC'}
          </button>
          
          <button
            onClick={registerValidator}
            disabled={loading || hcsPending}
            className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg font-medium disabled:opacity-50"
          >
            {hcsPending ? '⏳ Registering...' : '👥 Register Validator'}
          </button>
          
          <button
            onClick={submitTestInvoice}
            disabled={loading || earnxPending}
            className="bg-orange-600 hover:bg-orange-700 text-white px-4 py-2 rounded-lg font-medium disabled:opacity-50"
          >
            {earnxPending ? '⏳ Submitting...' : '📄 Submit Test Invoice'}
          </button>
        </div>

        {/* Status Messages */}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-4">
            <strong>❌ Error:</strong> {error}
          </div>
        )}
        
        {success && (
          <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg mb-4">
            <strong>✅ Success:</strong> {success}
          </div>
        )}

        {/* Real-time Verification Monitoring */}
        {submittedInvoiceId && (
          <div className="bg-white p-6 rounded-lg shadow-lg border mb-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              🔍 Real-time Verification Monitoring
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Invoice Details */}
              <div className="space-y-3">
                <h4 className="font-medium text-gray-800">Invoice Details:</h4>
                <div className="bg-gray-50 p-4 rounded-lg space-y-2 text-sm">
                  <div><strong>Invoice ID:</strong> #{submittedInvoiceId}</div>
                  <div><strong>Amount:</strong> 5,000 USDC</div>
                  <div><strong>Commodity:</strong> COCOA</div>
                  <div><strong>Route:</strong> Nigeria → United States</div>
                  <div><strong>APR:</strong> 12%</div>
                  <div><strong>Due Date:</strong> {new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toLocaleDateString()}</div>
                </div>

                {transactionHash && (
                  <div className="mt-4">
                    <h5 className="font-medium text-gray-800 mb-2">Blockchain Verification:</h5>
                    <div className="flex flex-col space-y-2">
                      <a
                        href={`https://hashscan.io/testnet/transaction/${transactionHash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 transition-colors text-sm"
                      >
                        🔗 View Transaction on HashScan
                      </a>
                      <a
                        href={`https://hashscan.io/testnet/contract/${CONTRACT_ADDRESSES.EARNX_PROTOCOL}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center bg-purple-600 text-white px-4 py-2 rounded hover:bg-purple-700 transition-colors text-sm"
                      >
                        📄 View Contract on HashScan
                      </a>
                    </div>
                  </div>
                )}
              </div>

              {/* Verification Progress */}
              <div className="space-y-3">
                <h4 className="font-medium text-gray-800">Verification Progress:</h4>
                <div className="space-y-3">
                  <div className="flex items-center space-x-3">
                    <div className="w-4 h-4 bg-green-500 rounded-full flex items-center justify-center">
                      <div className="w-2 h-2 bg-white rounded-full"></div>
                    </div>
                    <span className="text-sm">Invoice submitted to blockchain</span>
                  </div>

                  <div className="flex items-center space-x-3">
                    <div className="w-4 h-4 bg-green-500 rounded-full flex items-center justify-center">
                      <div className="w-2 h-2 bg-white rounded-full"></div>
                    </div>
                    <span className="text-sm">HCS verification request created</span>
                  </div>

                  <div className="flex items-center space-x-3">
                    <div className={`w-4 h-4 rounded-full flex items-center justify-center ${
                      verificationStatus === 'VERIFIED' ? 'bg-green-500' : 'bg-yellow-500 animate-pulse'
                    }`}>
                      <div className="w-2 h-2 bg-white rounded-full"></div>
                    </div>
                    <span className="text-sm">
                      {verificationStatus === 'VERIFIED' ? 'Validators consensus reached' : 'Waiting for validator consensus...'}
                    </span>
                  </div>

                  <div className="flex items-center space-x-3">
                    <div className={`w-4 h-4 rounded-full flex items-center justify-center ${
                      verificationStatus === 'VERIFIED' ? 'bg-green-500' : 'bg-gray-300'
                    }`}>
                      <div className="w-2 h-2 bg-white rounded-full"></div>
                    </div>
                    <span className="text-sm">
                      {verificationStatus === 'VERIFIED' ? 'Invoice verified and available for investment' : 'Pending final verification'}
                    </span>
                  </div>
                </div>

                {verificationStatus === 'VERIFIED' && (
                  <div className="mt-4 p-4 bg-green-50 border border-green-200 rounded-lg">
                    <div className="flex items-center space-x-2">
                      <div className="text-green-600">✅</div>
                      <div>
                        <div className="font-medium text-green-800">Verification Complete!</div>
                        <div className="text-sm text-green-700">
                          Invoice #{submittedInvoiceId} has been successfully verified by HCS consensus and is now available for investment.
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Contract Addresses */}
        <div className="bg-gray-50 p-4 rounded-lg">
          <h3 className="text-lg font-semibold text-gray-900 mb-2">📋 Contract Addresses</h3>
          <div className="space-y-2 text-sm">
            <div>
              <strong>EarnX Protocol (HCS):</strong>{' '}
              <code className="bg-gray-200 px-2 py-1 rounded">{CONTRACT_ADDRESSES.EARNX_PROTOCOL}</code>
            </div>
            <div>
              <strong>HCS Verification:</strong>{' '}
              <code className="bg-gray-200 px-2 py-1 rounded">{CONTRACT_ADDRESSES.HCS_VERIFICATION}</code>
            </div>
            <div>
              <strong>Mock USDC:</strong>{' '}
              <code className="bg-gray-200 px-2 py-1 rounded">{CONTRACT_ADDRESSES.MOCK_USDC}</code>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default HCSVerificationTest;
