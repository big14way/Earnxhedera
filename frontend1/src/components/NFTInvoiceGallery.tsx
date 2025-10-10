// src/components/NFTInvoiceGallery.tsx - EarnX Invoice NFT Gallery
import React, { useState, useEffect } from 'react';
import {
  FileText, Shield, Clock, DollarSign,
  Award, Eye, ShoppingCart,
  CheckCircle, AlertCircle, Loader2,
  RefreshCw
} from 'lucide-react';
import { useEarnX } from '../hooks/useEarnX';
import { useEarnXFixed } from '../hooks/useEarnXFixed';
import { TransactionStorage } from '../utils/transactionStorage';
import { NFTDetailsModal } from './NFTDetailsModal';
import { generateInvoiceNFTMetadata } from '../utils/nftMetadata';

interface InvoiceNFT {
  // Legacy properties for compatibility
  id: string;
  status: number;
  aprBasisPoints: number;
  dueDate: Date;
  supplier: string;

  // NFT Identity
  tokenId: string;
  serialNumber: number;
  fullId: string;

  // NFT Metadata
  name: string;
  description: string;
  image: string;

  // Invoice Data
  invoiceId: string;
  verificationId: string;
  amount: number;
  commodity: string;
  supplierCountry: string;
  buyerCountry: string;

  // Blockchain Data
  transactionId: string;
  hashScanUrl: string;
  hashScanNftUrl: string;

  // Status
  verified: boolean;
  availableForInvestment: boolean;
  createdAt: string;
  riskScore: string;

  // Additional NFT Properties
  attributes: Array<{
    trait_type: string;
    value: string | number;
  }>;
  external_url: string;
  earnx_data: {
    invoiceId: string;
    verificationId: string;
    availableForInvestment: boolean;
    protocol: string;
  };
}

export function NFTInvoiceGallery() {
  console.log('📝 NFTInvoiceGallery component rendered');
  
  const {
    loading,
    getAllInvoices,
    getUserInvoices,
    verifyInvoice
  } = useEarnX();
  
  console.log('🔗 useEarnX hook data:', { loading, getAllInvoices: typeof getAllInvoices });
  
  const {
    isConnected,
    address,
    nftGallery: fixedNftGallery,
    fetchNFTGallery
  } = useEarnXFixed();
  
  console.log('🔗 useEarnXFixed hook data:', { 
    isConnected, 
    address, 
    fixedNftGallery: fixedNftGallery?.length || 0,
    fetchNFTGallery: typeof fetchNFTGallery 
  });

  const [userInvoices, setUserInvoices] = useState<InvoiceNFT[]>([]);
  const [nftGallery, setNftGallery] = useState<InvoiceNFT[]>([]);
  const [activeTab, setActiveTab] = useState<'all' | 'owned' | 'marketplace'>('all');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedNFT, setSelectedNFT] = useState<string | null>(null);
  const [detailsModalNFT, setDetailsModalNFT] = useState<InvoiceNFT | null>(null);

  // Use the fixed NFT gallery data as primary source, but maintain local state
  useEffect(() => {
    if (fixedNftGallery && fixedNftGallery.length > 0) {
      console.log('🔄 Updating nftGallery from fixedNftGallery:', fixedNftGallery.length);
      // Transform fixed gallery data to match our interface
      const transformedData = fixedNftGallery.map((nft: any) => ({
        id: nft.serialNumber?.toString() || nft.id?.toString() || '1',
        status: nft.status || 0,
        aprBasisPoints: 1250, // Default APR
        dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        supplier: nft.supplierCountry || 'Unknown Supplier',
        tokenId: nft.tokenId || nft.serialNumber?.toString() || '1',
        serialNumber: nft.serialNumber || 1,
        fullId: nft.tokenId || `0.0.${nft.serialNumber || 1}`,
        name: nft.name || `EarnX Invoice #${nft.serialNumber || 1}`,
        description: nft.description || 'Trade finance invoice NFT',
        image: `https://earnx.protocol/nft/${nft.serialNumber || 1}.png`,
        invoiceId: nft.serialNumber?.toString() || '1',
        verificationId: '',
        amount: parseFloat(nft.amount) || 10000,
        commodity: nft.commodity || 'Coffee',
        supplierCountry: nft.supplierCountry || 'NG',
        buyerCountry: nft.buyerCountry || 'KE',
        transactionId: '',
        hashScanUrl: '',
        hashScanNftUrl: '',
        verified: nft.verified || false,
        availableForInvestment: true,
        createdAt: new Date().toISOString(),
        riskScore: 'A',
        attributes: [],
        external_url: `https://earnx.protocol/invoice/${nft.serialNumber || 1}`,
        earnx_data: {
          invoiceId: nft.serialNumber?.toString() || '1',
          verificationId: '',
          availableForInvestment: true,
          protocol: 'EarnX v1.0'
        }
      }));
      setNftGallery(transformedData);
    }
  }, [fixedNftGallery]);

  // Load NFT gallery data
  const loadInvoiceData = async () => {
    console.log('🎨 Loading NFT gallery data from blockchain...');
    console.log('🔗 Connection status:', { isConnected, address });

    setIsLoading(true);
    let hasData = false;

    // PRIORITY: Check localStorage FIRST (fastest, most reliable)
    if (address) {
      try {
        console.log('🔁 Method 1: Loading from localStorage (highest priority)...');
        console.log('📍 Current address:', address);
        const storedTransactions = TransactionStorage.getTransactions(address);
        console.log('📦 All stored transactions:', storedTransactions);
        const invoiceSubmissions = storedTransactions.filter(tx => tx.type === 'invoice_submission');

        console.log(`📦 Found ${invoiceSubmissions.length} invoice submissions in localStorage`);
        if (invoiceSubmissions.length > 0) {
          console.log('📄 Invoice submissions details:', invoiceSubmissions);
        }

        if (invoiceSubmissions.length > 0) {
          const localInvoices = invoiceSubmissions.map((tx, index) => ({
            id: tx.invoiceId.toString(),
            status: tx.status === 'confirmed' ? 1 : 0,
            aprBasisPoints: 1250,
            dueDate: new Date(tx.timestamp + 90 * 24 * 60 * 60 * 1000),
            supplier: `Exporter #${tx.invoiceId}`,
            tokenId: tx.invoiceId.toString(),
            serialNumber: tx.invoiceId,
            fullId: `0.0.6903867/${tx.invoiceId}`,
            name: `EarnX Invoice #${tx.invoiceId}`,
            description: 'Trade finance invoice NFT',
            image: generateInvoiceNFTMetadata({
              id: tx.invoiceId,
              amount: tx.amount,
              commodity: 'Trade Goods',
              supplierCountry: 'NG',
              buyerCountry: 'KE',
              dueDate: Math.floor((tx.timestamp + 90 * 24 * 60 * 60 * 1000) / 1000),
              aprBasisPoints: 1250,
              verified: tx.status === 'confirmed',
              status: tx.status === 'confirmed' ? 1 : 0,
              tokenId: tx.invoiceId.toString(),
              serialNumber: tx.invoiceId,
              createdAt: Math.floor(tx.timestamp / 1000),
            }).image,
            invoiceId: tx.invoiceId.toString(),
            verificationId: tx.auditTrailId || '',
            amount: parseFloat(tx.amount) || 10000,
            commodity: 'Trade Goods',
            supplierCountry: 'NG',
            buyerCountry: 'KE',
            transactionId: tx.hash,
            hashScanUrl: `https://hashscan.io/testnet/transaction/${tx.hash}`,
            hashScanNftUrl: `https://hashscan.io/testnet/token/0.0.6903867/${tx.invoiceId}`,
            verified: tx.status === 'confirmed',
            availableForInvestment: tx.status === 'confirmed',
            createdAt: new Date(tx.timestamp).toISOString(),
            riskScore: 'A',
            attributes: [],
            external_url: `https://earnx.protocol/invoice/${tx.invoiceId}`,
            earnx_data: {
              invoiceId: tx.invoiceId.toString(),
              verificationId: tx.auditTrailId || '',
              availableForInvestment: tx.status === 'confirmed',
              protocol: 'EarnX v1.0'
            }
          }));

          console.log(`✅ Loaded ${localInvoices.length} invoices from localStorage`);
          console.log('📊 Setting nftGallery state with:', localInvoices);
          setNftGallery(localInvoices);
          setUserInvoices(localInvoices);
          hasData = true;
          console.log('✅ State updated - nftGallery should now contain', localInvoices.length, 'items');
        }
      } catch (storageError) {
        console.warn('⚠️ Failed to load from localStorage:', storageError);
      }
    }

    // If we have data from localStorage, we can stop here and show it immediately
    if (hasData) {
      console.log('✅ Data loaded from localStorage - displaying immediately');
      setIsLoading(false);
      // Continue loading from blockchain in background, but don't block UI
    }

    // Check if wallet is connected before trying blockchain
    if (!isConnected) {
      console.log('⚠️ Wallet not connected - showing localStorage data or empty state');
      setIsLoading(false);
      return;
    }

    try {
      console.log('🔁 Method 1: Loading from useEarnXFixed fetchNFTGallery...');
      if (fetchNFTGallery && typeof fetchNFTGallery === 'function') {
        await fetchNFTGallery();
      }

      console.log(`🔄 After fetchNFTGallery: fixedNftGallery.length = ${fixedNftGallery?.length || 0}`);
      console.log(`🔄 Current nftGallery.length = ${nftGallery.length}`);

      if (fixedNftGallery && fixedNftGallery.length > 0) {
        hasData = true;
        console.log('✅ Data loaded from useEarnXFixed');
      }

    } catch (error) {
      console.warn('⚠️ useEarnXFixed fetchNFTGallery failed:', error);
    }

    // Always try the direct contract approach as well
    try {
      console.log('🔁 Method 2: Loading directly from smart contract via getAllInvoices...');
      if (getAllInvoices && typeof getAllInvoices === 'function') {
        const allInvoicesData = await getAllInvoices();
        console.log(`📄 getAllInvoices returned ${allInvoicesData?.length || 0} invoices:`, allInvoicesData);

        if (allInvoicesData && allInvoicesData.length > 0) {
        // Transform contract data to match InvoiceNFT interface
        const transformedContractData = allInvoicesData.map((invoice: any, index: number) => {
          console.log(`🔄 Transforming invoice ${index + 1}:`, invoice);
          return {
            // Legacy properties for compatibility
            id: invoice.id?.toString() || (index + 1).toString(),
            status: parseInt(invoice.status) || 0,
            aprBasisPoints: parseInt(invoice.aprBasisPoints) || 1250,
            dueDate: invoice.dueDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
            supplier: invoice.supplier || `${invoice.supplierCountry || 'Unknown'} Exporter`,

            // NFT Identity
            tokenId: invoice.tokenId?.toString() || (index + 1).toString(),
            serialNumber: index + 1,
            fullId: `${invoice.tokenId || index + 1}`,

            // NFT Metadata
            name: `EarnX Invoice #${invoice.id || index + 1}`,
            description: `Trade finance invoice NFT representing ${invoice.commodity || 'Unknown'}`,
            image: `https://earnx.protocol/nft/${invoice.id || index + 1}.png`,

            // Invoice Data
            invoiceId: invoice.id?.toString() || (index + 1).toString(),
            verificationId: invoice.verificationId || '',
            amount: parseFloat(invoice.amount) || 10000,
            commodity: invoice.commodity || 'Unknown',
            supplierCountry: invoice.supplierCountry || 'NG',
            buyerCountry: invoice.buyerCountry || 'KE',

            // Blockchain Data
            transactionId: '',
            hashScanUrl: '',
            hashScanNftUrl: '',

            // Status
            verified: Boolean(invoice.verified),
            availableForInvestment: Boolean(invoice.verified),
            createdAt: invoice.createdAt || new Date().toISOString(),
            riskScore: 'A',

            // Additional NFT Properties
            attributes: [],
            external_url: `https://earnx.protocol/invoice/${invoice.id || index + 1}`,
            earnx_data: {
              invoiceId: invoice.id?.toString() || (index + 1).toString(),
              verificationId: invoice.verificationId || '',
              availableForInvestment: Boolean(invoice.verified),
              protocol: 'EarnX v1.0'
            }
          };
        });

          console.log(`✅ Transformed ${transformedContractData.length} invoices from contract data`);
          setNftGallery(transformedContractData);
          hasData = true;
        }
      }

    } catch (contractError) {
      console.error('❌ Failed to load from contract:', contractError);
    }

    // Load user's personal invoices from blockchain
    if (address) {
      try {
        console.log('🔁 Method 3: Loading user invoices...');
        const userInvoicesData = await getUserInvoices(address);
        console.log(`👤 User invoices:`, userInvoicesData);
        
        if (userInvoicesData && userInvoicesData.length > 0) {
          // Transform user invoices (similar logic as above)
          const transformedUserInvoices = userInvoicesData.map((invoice: any) => ({
            id: invoice.id?.toString() || invoice.invoiceId,
            status: invoice.status || 0,
            aprBasisPoints: invoice.aprBasisPoints || 1250,
            dueDate: invoice.dueDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
            supplier: invoice.supplier || `${invoice.supplierCountry || 'Unknown'} Exporter`,
            tokenId: invoice.tokenId || invoice.id?.toString() || '1',
            serialNumber: invoice.serialNumber || 1,
            fullId: invoice.fullId || `${invoice.tokenId || '0.0.123456'}/1`,
            name: invoice.name || `EarnX Invoice #${invoice.id || invoice.invoiceId}`,
            description: invoice.description || 'Trade finance invoice NFT',
            image: invoice.image || `https://earnx.protocol/nft/${invoice.id || invoice.invoiceId}.png`,
            invoiceId: invoice.id?.toString() || invoice.invoiceId,
            verificationId: invoice.verificationId || '',
            amount: invoice.amount || 10000,
            commodity: invoice.commodity || 'Unknown',
            supplierCountry: invoice.supplierCountry || 'NG',
            buyerCountry: invoice.buyerCountry || 'KE',
            transactionId: invoice.transactionId || '',
            hashScanUrl: invoice.hashScanUrl || '',
            hashScanNftUrl: invoice.hashScanNftUrl || '',
            verified: invoice.verified || false,
            availableForInvestment: invoice.availableForInvestment !== false,
            createdAt: invoice.createdAt || new Date().toISOString(),
            riskScore: invoice.riskScore || 'A',
            attributes: invoice.attributes || [],
            external_url: invoice.external_url || `https://earnx.protocol/invoice/${invoice.id || invoice.invoiceId}`,
            earnx_data: invoice.earnx_data || {
              invoiceId: invoice.id?.toString() || invoice.invoiceId,
              verificationId: invoice.verificationId || '',
              availableForInvestment: invoice.availableForInvestment !== false,
              protocol: 'EarnX v1.0'
            }
          }));
          setUserInvoices(transformedUserInvoices);
        }
      } catch (userError) {
        console.warn('⚠️ Could not load user invoices:', userError);
        setUserInvoices([]);
      }
    }

    console.log(`🎯 Final summary:`);
    console.log(`- nftGallery.length: ${nftGallery.length}`);
    console.log(`- userInvoices.length: ${userInvoices.length}`);
    console.log(`- hasData: ${hasData}`);

    if (!hasData) {
      console.log('ℹ️ No NFTs found yet. Invoices will appear here after submission.');
    }

    setIsLoading(false);
  };

  // Handle invoice verification (Admin function)
  const handleVerifyInvoice = async (invoiceId: number) => {
    if (!isConnected || !address) {
      alert('Please connect your wallet');
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to verify Invoice #${invoiceId}?\n\n` +
      `This will make it available for investment on the Invest page.`
    );

    if (!confirmed) return;

    try {
      console.log(`🔍 Verifying Invoice #${invoiceId}...`);

      // Use a dummy buyer address for testing - in production this would be the actual buyer
      const dummyBuyerAddress = "0x90F79bf6EB2c4f870365E785982E1f101E93b906";

      const result = await verifyInvoice(invoiceId, dummyBuyerAddress);

      if (result.success) {
        alert(`✅ Invoice #${invoiceId} verified successfully!\n\nIt will now appear on the Invest page.`);
        // Reload data to show updated status
        await loadInvoiceData();
      } else {
        alert(`❌ Verification failed: ${result.error}`);
      }
    } catch (error: any) {
      console.error('Verification error:', error);
      alert(`❌ Verification failed: ${error.message}`);
    }
  };

  // Load data on mount and when connection changes
  useEffect(() => {
    console.log('🔄 useEffect triggered - loadInvoiceData will be called');
    console.log('🔄 useEffect deps:', { isConnected, address });
    loadInvoiceData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConnected, address]);

  // Filter invoices based on active tab
  const getFilteredInvoices = () => {
    console.log('🔍 getFilteredInvoices called:', {
      activeTab,
      nftGalleryLength: nftGallery.length,
      userInvoicesLength: userInvoices.length
    });

    let filtered;
    switch (activeTab) {
      case 'owned':
        filtered = userInvoices;
        break;
      case 'marketplace':
        filtered = nftGallery.filter(nft => nft.verified && nft.availableForInvestment);
        break;
      default:
        filtered = nftGallery;
    }

    console.log('📊 Returning', filtered.length, 'filtered invoices for tab:', activeTab);
    return filtered;
  };

  // Get status display info
  const getStatusInfo = (status: number, verified: boolean) => {
    if (status === 0) return { label: 'Pending', color: 'bg-yellow-100 text-yellow-800', icon: Clock };
    if (status === 1 && verified) return { label: 'Verified', color: 'bg-green-100 text-green-800', icon: CheckCircle };
    if (status === 2) return { label: 'Funded', color: 'bg-blue-100 text-blue-800', icon: DollarSign };
    if (status === 3) return { label: 'Completed', color: 'bg-purple-100 text-purple-800', icon: Award };
    return { label: 'Unknown', color: 'bg-gray-100 text-gray-800', icon: AlertCircle };
  };

  // Calculate APR percentage
  const getAPRPercentage = (aprBasisPoints: number) => {
    return (aprBasisPoints / 100).toFixed(1); // Convert basis points to percentage
  };

  // Format date helper
  const formatDate = (date: Date | string) => {
    if (date instanceof Date) {
      return date.toLocaleDateString();
    }
    if (typeof date === 'string') {
      return new Date(date).toLocaleDateString();
    }
    return 'Unknown';
  };



//   // Investment Modal State
//   const [investmentModal, setInvestmentModal] = useState<{
//     isOpen: boolean;
//     nft: NFTInvoiceData | null;
//     amount: string;
//     calculatedYield: number;
//     calculatedReturn: number;
//   }>({
//     isOpen: false,
//     nft: null,
//     amount: '',
//     calculatedYield: 0,
//     calculatedReturn: 0
//   });

//   // Transfer Modal State
//   const [transferModal, setTransferModal] = useState<{
//     isOpen: boolean;
//     tokenId: number | null;
//     recipientAddress: string;
//   }>({
//     isOpen: false,
//     tokenId: null,
//     recipientAddress: ''
//   });

//   const [newInvoice, setNewInvoice] = useState({
//     commodity: '',
//     amount: '',
//     exporterName: '',
//     buyerName: '',
//     destination: '',
//     documentHash: ''
//   });

//   const stats = getNFTStats();

//   // Add default values for missing properties in NFTInvoiceData
//   const defaultNFT: NFTInvoiceData = {
//     tokenId: '',
//     owner: '',
//     amount: 0,
//     commodity: '',
//     exporterName: '',
//     status: 0,
//     fundingProgress: 0,
//     finalAPR: 0,
//     investorCount: 0,
//     chainlinkVerified: false,
//     buyerName: '',
//     destination: '',
//     documentHash: '',
//     committeeApproved: false,
//     totalYieldPaid: 0,
//     dueDate: 0,
//     createdAt: 0,
//     riskScore: 0,
//   };

//   const getStatusIcon = (status: NFTInvoiceStatus) => {
//     switch (status) {
//       case NFTInvoiceStatus.PENDING: return <Clock className="w-5 h-5 text-orange-500" />;
//       case NFTInvoiceStatus.VERIFIED: return <Shield className="w-5 h-5 text-blue-500" />;
//       case NFTInvoiceStatus.FUNDED: return <CheckCircle className="w-5 h-5 text-green-500" />;
//       case NFTInvoiceStatus.PAID: return <Award className="w-5 h-5 text-purple-500" />;
//       default: return <AlertCircle className="w-5 h-5 text-gray-500" />;
//     }
//   };

//   const getStatusText = (status: NFTInvoiceStatus) => {
//     switch (status) {
//       case NFTInvoiceStatus.PENDING: return 'Pending Verification';
//       case NFTInvoiceStatus.VERIFIED: return 'Verified & Open';
//       case NFTInvoiceStatus.FUNDED: return 'Fully Funded';
//       case NFTInvoiceStatus.PAID: return 'Completed';
//       default: return 'Unknown';
//     }
//   };

//   const getStatusColor = (status: NFTInvoiceStatus) => {
//     switch (status) {
//       case NFTInvoiceStatus.PENDING: return 'bg-orange-100 text-orange-800 border-orange-200';
//       case NFTInvoiceStatus.VERIFIED: return 'bg-blue-100 text-blue-800 border-blue-200';
//       case NFTInvoiceStatus.FUNDED: return 'bg-green-100 text-green-800 border-green-200';
//       case NFTInvoiceStatus.PAID: return 'bg-purple-100 text-purple-800 border-purple-200';
//       default: return 'bg-gray-100 text-gray-800 border-gray-200';
//     }
//   };

//   // Calculate investment yield and return
//   const calculateInvestmentReturns = (amount: string, apr: number) => {
//     const principal = parseFloat(amount) || 0;
//     const annualYield = (principal * apr) / 10000; // APR is in basis points
//     const quarterlyYield = annualYield / 4; // Assuming 90-day terms
//     const totalReturn = principal + quarterlyYield;
    
//     return {
//       yield: quarterlyYield,
//       totalReturn: totalReturn
//     };
//   };

//   // Open investment modal
//   const openInvestmentModal = (nft: NFTInvoiceData) => {
//     setInvestmentModal({
//       isOpen: true,
//       nft,
//       amount: '1000',
//       calculatedYield: 0,
//       calculatedReturn: 0
//     });
//   };

//   // Update investment calculations when amount changes
//   const updateInvestmentAmount = (amount: string) => {
//     if (!investmentModal.nft) return;
    
//     const calculations = calculateInvestmentReturns(amount, investmentModal.nft.finalAPR);
//     setInvestmentModal(prev => ({
//       ...prev,
//       amount,
//       calculatedYield: calculations.yield,
//       calculatedReturn: calculations.totalReturn
//     }));
//   };

//   // Open transfer modal
//   const openTransferModal = (tokenId: number) => {
//     setTransferModal({
//       isOpen: true,
//       tokenId,
//       recipientAddress: ''
//     });
//   };

//   // REAL BLOCKCHAIN INTERACTION: Mint NFT Invoice
//   const handleMintNFT = async () => {
//     if (!newInvoice.commodity || !newInvoice.amount || !newInvoice.exporterName) {
//       alert('Please fill in all required fields');
//       return;
//     }

//     setProcessingTx('minting');
//     console.log('🪙 Starting NFT mint transaction...', {
//       commodity: newInvoice.commodity,
//       amount: newInvoice.amount,
//       exporter: newInvoice.exporterName,
//       contracts: CONTRACTS
//     });

//     try {
//       const result = await submitInvoiceAndMintNFT(
//         newInvoice.commodity,
//         newInvoice.amount,
//         newInvoice.exporterName,
//         newInvoice.buyerName || 'International Buyer',
//         newInvoice.destination || 'Global Markets',
//         newInvoice.documentHash || `0x${Math.random().toString(16).substr(2, 40)}`
//       );

//       if ('tokenId' in result) {
//         console.log('✅ NFT minted successfully!', {
//           tokenId: result.tokenId,
//           txHash: result.hash
//         });

//         setNewInvoice({
//           commodity: '',
//           amount: '',
//           exporterName: '',
//           buyerName: '',
//           destination: '',
//           documentHash: ''
//         });
//         setShowMintForm(false);
        
//         alert(`🎉 NFT Invoice minted successfully!\n\nToken ID: ${result.tokenId}\nTX: ${result.hash}\n\nView on Etherscan: https://sepolia.etherscan.io/tx/${result.hash}`);
//       } else {
//         console.error('❌ Minting failed:', result.error);
//         alert(`❌ Minting failed: ${result.error}`);
//       }
//     } catch (error: any) {
//       console.error('❌ Mint transaction error:', error);
//       alert(`❌ Transaction failed: ${error.message}`);
//     } finally {
//       setProcessingTx(null);
//     }
//   };

//   // REAL BLOCKCHAIN INTERACTION: Verify NFT with Committee/Chainlink
//   const handleVerifyNFT = async (tokenId: number) => {
//     setProcessingTx('verifying');
//     console.log('🔗 Starting NFT verification...', { tokenId });

//     try {
//       const result = await verifyInvoiceNFT(tokenId, 25); // Risk score of 25
      
//       if ('tokenId' in result) {
//         console.log('✅ NFT verified successfully!', result.hash);
//         alert(`🔗 NFT verified with Chainlink!\n\nTX: ${result.hash}\n\nView on Etherscan: https://sepolia.etherscan.io/tx/${result.hash}`);
//       } else {
//         console.error('❌ Verification failed:', result.error);
//         alert(`❌ Verification failed: ${result.error}`);
//       }
//     } catch (error: any) {
//       console.error('❌ Verification error:', error);
//       alert(`❌ Verification failed: ${error.message}`);
//     } finally {
//       setProcessingTx(null);
//     }
//   };

//   // REAL BLOCKCHAIN INTERACTION: Seamless Investment
//   const handleInvestment = async () => {
//     if (!investmentModal.nft || !investmentModal.amount.trim()) {
//       return;
//     }

//     setProcessingTx('investing');
//     console.log('💰 Starting investment transaction...', {
//       tokenId: investmentModal.nft.tokenId,
//       amount: investmentModal.amount,
//       contracts: CONTRACTS
//     });

//     try {
//       const result = await investInNFTInvoice(investmentModal.nft.tokenId, investmentModal.amount);
      
//       if ('tokenId' in result) {
//         console.log('✅ Investment successful!', result.hash);
//         setInvestmentModal({ isOpen: false, nft: null, amount: '', calculatedYield: 0, calculatedReturn: 0 });
//         alert(`💰 Investment successful!\n\nAmount: ${investmentModal.amount} USDC\nTX: ${result.hash}\n\nView on Etherscan: https://sepolia.etherscan.io/tx/${result.hash}`);
//       } else {
//         console.error('❌ Investment failed:', result.error);
//         alert(`❌ Investment failed: ${result.error}`);
//       }
//     } catch (error: any) {
//       console.error('❌ Investment error:', error);
//       alert(`❌ Investment failed: ${error.message}`);
//     } finally {
//       setProcessingTx(null);
//     }
//   };

//   // REAL BLOCKCHAIN INTERACTION: Seamless Transfer
//   const handleTransfer = async () => {
//     if (!transferModal.tokenId || !transferModal.recipientAddress.trim()) {
//       return;
//     }

//     setProcessingTx('transferring');
//     console.log('🔄 Starting NFT transfer...', { 
//       tokenId: transferModal.tokenId, 
//       toAddress: transferModal.recipientAddress 
//     });

//     try {
//       const result = await transferNFTInvoice(transferModal.tokenId, transferModal.recipientAddress);
      
//       if ('tokenId' in result) {
//         console.log('✅ NFT transfer successful!');
//         setTransferModal({ isOpen: false, tokenId: null, recipientAddress: '' });
//         alert(`🔄 NFT transferred successfully!\n\nTo: ${transferModal.recipientAddress}\nToken ID: ${transferModal.tokenId}`);
//       } else {
//         console.error('❌ Transfer failed:', result.error);
//         alert(`❌ Transfer failed: ${result.error}`);
//       }
//     } catch (error: any) {
//       console.error('❌ Transfer error:', error);
//       alert(`❌ Transfer failed: ${error.message}`);
//     } finally {
//       setProcessingTx(null);
//     }
//   };

//   const filteredNFTs = () => {
//     switch (activeTab) {
//       case 'owned': return ownedNFTs;
//       case 'marketplace': return invoiceNFTs.filter((nft: NFTInvoiceData) => 
//         nft.status === NFTInvoiceStatus.VERIFIED && nft.fundingProgress < 100
//       );
//       default: return invoiceNFTs;
//     }
//   };

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-purple-700 text-white rounded-lg p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold mb-2">Invoice NFT Gallery</h1>
            <p className="text-blue-100">Tokenized African trade invoices on Hedera</p>
          </div>
          <button
            onClick={loadInvoiceData}
            disabled={isLoading}
            className="bg-white/20 hover:bg-white/30 px-4 py-2 rounded-lg flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Stats */}
        <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
          <div className="bg-white/20 rounded-lg p-3">
            <p className="text-blue-200">Total NFTs</p>
            <p className="text-xl font-bold">{nftGallery.length}</p>
          </div>
          <div className="bg-white/20 rounded-lg p-3">
            <p className="text-blue-200">Your NFTs</p>
            <p className="text-xl font-bold">{userInvoices.length}</p>
          </div>
          <div className="bg-white/20 rounded-lg p-3">
            <p className="text-blue-200">Verified</p>
            <p className="text-xl font-bold">{nftGallery.filter(nft => nft.verified).length}</p>
          </div>
          <div className="bg-white/20 rounded-lg p-3">
            <p className="text-blue-200">Available</p>
            <p className="text-xl font-bold">{nftGallery.filter(nft => nft.verified && nft.availableForInvestment).length}</p>
          </div>
        </div>
      </div>

      {/* Purpose Explanation */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-6">
        <h2 className="text-lg font-semibold text-blue-900 mb-3">🔄 How NFT Gallery Works in EarnX Protocol</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-sm text-blue-800 mb-4">
          <div className="text-center">
            <div className="bg-blue-100 rounded-full w-8 h-8 flex items-center justify-center mx-auto mb-2 font-bold">1</div>
            <p><strong>Submit Invoice</strong><br/>Supplier submits trade invoice with documents</p>
          </div>
          <div className="text-center">
            <div className="bg-blue-100 rounded-full w-8 h-8 flex items-center justify-center mx-auto mb-2 font-bold">2</div>
            <p><strong>NFT Minted</strong><br/>Invoice tokenized as NFT on Hedera</p>
          </div>
          <div className="text-center">
            <div className="bg-blue-100 rounded-full w-8 h-8 flex items-center justify-center mx-auto mb-2 font-bold">3</div>
            <p><strong>Admin Verifies</strong><br/>Trade documents verified by admin</p>
          </div>
          <div className="text-center">
            <div className="bg-blue-100 rounded-full w-8 h-8 flex items-center justify-center mx-auto mb-2 font-bold">4</div>
            <p><strong>Available to Invest</strong><br/>Verified invoices appear on Invest page</p>
          </div>
        </div>
        <p className="text-blue-700 text-center">
          <strong>Current Status:</strong> Browse all invoices here → Verified invoices become investment opportunities
        </p>
      </div>

      {/* Connection Check */}
      {!isConnected && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
          <div className="flex items-center gap-2 text-yellow-800">
            <AlertCircle className="w-5 h-5" />
            <p>Connect your wallet to view invoice NFTs</p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="bg-white rounded-lg shadow-sm border">
        <div className="border-b border-gray-200">
          <nav className="flex space-x-8 px-6">
            {[
              { id: 'all', label: 'All NFTs', count: nftGallery.length },
              { id: 'owned', label: 'My NFTs', count: userInvoices.length },
              { id: 'marketplace', label: 'Available', count: nftGallery.filter(nft => nft.verified && nft.availableForInvestment).length }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`py-4 px-1 border-b-2 font-medium text-sm ${
                  activeTab === tab.id
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </nav>
        </div>

        {/* Loading State */}
        {isLoading && (
          <div className="p-8 text-center">
            <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4 text-blue-600" />
            <p className="text-gray-600">Loading invoice NFTs...</p>
          </div>
        )}

        {/* Empty State */}
        {!isLoading && getFilteredInvoices().length === 0 && (
          <div className="p-8 text-center">
            <FileText className="w-12 h-12 mx-auto mb-4 text-gray-400" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No invoices found</h3>
            <p className="text-gray-600 mb-4">
              {activeTab === 'owned'
                ? 'You haven\'t submitted any invoices yet.'
                : activeTab === 'marketplace'
                ? 'No verified invoices available for investment.'
                : 'No invoices have been submitted to the protocol yet.'
              }
            </p>
            {activeTab === 'all' && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 max-w-md mx-auto">
                <p className="text-sm text-blue-800">
                  <strong>💡 How to add invoices:</strong><br/>
                  1. Go to the "Submit Invoice" tab<br/>
                  2. Fill in the invoice details and upload documents<br/>
                  3. Submit the invoice - an NFT will be automatically minted<br/>
                  4. Your invoice NFT will appear here
                </p>
              </div>
            )}
          </div>
        )}

        {/* Invoice Grid */}
        {!isLoading && getFilteredInvoices().length > 0 && (
          <div className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {getFilteredInvoices().map((invoice) => {
                const statusInfo = getStatusInfo(invoice.status, invoice.verified);
                const StatusIcon = statusInfo.icon;

                return (
                  <div key={invoice.id} className="bg-white border border-gray-200 rounded-lg shadow-sm hover:shadow-md transition-shadow">
                    {/* Header */}
                    <div className="bg-gradient-to-r from-blue-500 to-purple-600 text-white p-4 rounded-t-lg">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium opacity-90">NFT #{invoice.tokenId}</span>
                        <div className={`px-2 py-1 rounded-full text-xs font-medium bg-white/20`}>
                          <StatusIcon className="w-3 h-3 inline mr-1" />
                          {statusInfo.label}
                        </div>
                      </div>
                      <h3 className="text-lg font-bold">{invoice.commodity}</h3>
                      <p className="text-sm opacity-90">{invoice.supplierCountry} → {invoice.buyerCountry}</p>
                    </div>

                    {/* Content */}
                    <div className="p-4">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">Amount</span>
                          <span className="font-semibold">${invoice.amount.toLocaleString()} USDC</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">APR</span>
                          <span className="font-semibold text-green-600">{getAPRPercentage(invoice.aprBasisPoints)}%</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">Due Date</span>
                          <span className="text-sm">{formatDate(invoice.dueDate)}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">Created</span>
                          <span className="text-sm">{formatDate(invoice.createdAt)}</span>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="mt-4 flex gap-2">
                        <button
                          onClick={() => setDetailsModalNFT(invoice)}
                          className="flex-1 bg-blue-600 text-white px-3 py-2 rounded-lg hover:bg-blue-700 transition-colors text-sm flex items-center justify-center gap-2"
                        >
                          <Eye className="w-4 h-4" />
                          View Details
                        </button>
                        {!invoice.verified && invoice.status === 0 && (
                          <button
                            onClick={() => handleVerifyInvoice(parseInt(invoice.id))}
                            className="flex-1 bg-orange-600 text-white px-3 py-2 rounded-lg hover:bg-orange-700 transition-colors text-sm flex items-center justify-center gap-2"
                          >
                            <CheckCircle className="w-4 h-4" />
                            Verify (Admin)
                          </button>
                        )}
                        {invoice.verified && invoice.status === 1 && (
                          <button className="flex-1 bg-green-600 text-white px-3 py-2 rounded-lg hover:bg-green-700 transition-colors text-sm flex items-center justify-center gap-2">
                            <ShoppingCart className="w-4 h-4" />
                            Invest
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* NFT Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {getFilteredInvoices().map((nft: InvoiceNFT) => (
          <div key={nft.id} className="bg-white rounded-lg shadow-lg overflow-hidden border hover:shadow-xl transition-shadow">
            {/* NFT Header */}
            <div className="bg-gradient-to-r from-blue-500 to-purple-600 text-white p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium opacity-90">Invoice #{nft.id}</span>
                <span className={`px-2 py-1 rounded-full text-xs ${
                  nft.verified ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'
                }`}>
                  {nft.verified ? 'Verified' : 'Pending'}
                </span>
              </div>
              <h3 className="text-lg font-bold">{nft.commodity}</h3>
              <p className="text-blue-100 text-sm">{nft.supplier}</p>
            </div>

            {/* NFT Content */}
            <div className="p-4 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-gray-600 text-sm">Invoice Amount</p>
                  <p className="font-semibold text-lg">${nft.amount.toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-gray-600 text-sm">APR</p>
                  <p className="font-semibold text-lg text-green-600">{(nft.aprBasisPoints / 100).toFixed(1)}%</p>
                </div>
              </div>

              <div className="flex gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 px-2 py-1 bg-blue-100 text-blue-800 rounded-full text-xs">
                  <FileText className="w-3 h-3" />
                  On-Chain
                </span>
                {nft.verified && (
                  <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-800 rounded-full text-xs">
                    <Shield className="w-3 h-3" />
                    Verified
                  </span>
                )}
              </div>
            </div>

            {/* Actions */}
            <div className="px-4 pb-4">
              <div className="flex gap-2">
                <button
                  onClick={() => setSelectedNFT(selectedNFT === nft.id ? null : nft.id)}
                  className="flex-1 bg-gray-100 text-gray-700 px-3 py-2 rounded-lg hover:bg-gray-200 transition-colors flex items-center justify-center gap-2 text-sm"
                >
                  <Eye className="w-4 h-4" />
                  Details
                </button>
                {nft.verified && (
                  <button
                    className="flex-1 bg-green-600 text-white px-3 py-2 rounded-lg hover:bg-green-700 transition-colors flex items-center justify-center gap-2 text-sm"
                  >
                    <ShoppingCart className="w-4 h-4" />
                    Invest
                  </button>
                )}
              </div>
            </div>

            {/* Expanded Details */}
            {selectedNFT === nft.id && (
              <div className="border-t border-gray-200 p-4 bg-gray-50 space-y-4">
                <h4 className="font-semibold text-gray-900">Invoice Details</h4>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-gray-600">Supplier Country:</span>
                    <p className="font-medium">{nft.supplierCountry}</p>
                  </div>
                  <div>
                    <span className="text-gray-600">Buyer Country:</span>
                    <p className="font-medium">{nft.buyerCountry}</p>
                  </div>
                  <div>
                    <span className="text-gray-600">Due Date:</span>
                    <p className="font-medium">{formatDate(nft.dueDate)}</p>
                  </div>
                  <div>
                    <span className="text-gray-600">Status:</span>
                    <p className="font-medium">{nft.status === 0 ? 'Pending' : nft.status === 1 ? 'Verified' : 'Funded'}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Empty State */}
      {getFilteredInvoices().length === 0 && (
        <div className="text-center py-12">
          <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            {activeTab === 'owned' ? 'No NFTs Owned' :
             activeTab === 'marketplace' ? 'No Investments Available' :
             'No Invoice NFTs Found'}
          </h3>
          <p className="text-gray-500 mb-4">
            {isLoading ? 'Loading invoices from blockchain...' :
             activeTab === 'owned' ? 'You haven\'t created any invoice NFTs yet.' :
             activeTab === 'marketplace' ? 'No verified invoices are currently available for investment.' :
             'No invoice NFTs have been created yet.'}
          </p>
        </div>
      )}

      {/* NFT Details Modal */}
      {detailsModalNFT && (
        <NFTDetailsModal
          nft={detailsModalNFT}
          isOpen={!!detailsModalNFT}
          onClose={() => setDetailsModalNFT(null)}
          currentUserAddress={address}
        />
      )}
    </div>
  );
};