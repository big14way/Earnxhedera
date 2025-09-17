import { useState, useEffect } from 'react';
import { ethers } from 'ethers';
import { EARNX_CONTRACTS, getTransactionUrl } from './contractAddresses';

// Import ABI (you'll need to copy this from frontend-abis/)
import EarnXNativeSimpleABI from '../abis/EarnXNativeSimple.json';

export const useEarnXProtocol = () => {
  const [contract, setContract] = useState(null);
  const [provider, setProvider] = useState(null);
  const [signer, setSigner] = useState(null);
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Initialize connection
  useEffect(() => {
    initializeConnection();
  }, []);

  const initializeConnection = async () => {
    try {
      if (typeof window.ethereum !== 'undefined') {
        const provider = new ethers.BrowserProvider(window.ethereum);
        const signer = await provider.getSigner();
        const account = await signer.getAddress();
        
        const contract = new ethers.Contract(
          EARNX_CONTRACTS.EARNX_PROTOCOL,
          EarnXNativeSimpleABI.abi,
          signer
        );
        
        setProvider(provider);
        setSigner(signer);
        setAccount(account);
        setContract(contract);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  // Submit Invoice
  const submitInvoice = async (invoiceData) => {
    if (!contract) throw new Error('Contract not initialized');
    
    setLoading(true);
    setError(null);
    
    try {
      const { amount, commodity, supplierCountry, buyerCountry, dueDate, description } = invoiceData;

      // Create mock documents array
      const documents = [
        ethers.toUtf8Bytes(`Invoice: ${description}`),
        ethers.toUtf8Bytes(`Export License: EXP-${supplierCountry}-${Date.now()}`),
        ethers.toUtf8Bytes(`Quality Certificate: QC-${commodity}-${Date.now()}`)
      ];

      const tx = await contract.submitInvoice(
        ethers.parseUnits(amount.toString(), 6), // USDC has 6 decimals
        commodity,
        supplierCountry,
        buyerCountry,
        Math.floor(new Date(dueDate).getTime() / 1000),
        documents
      );
      
      const receipt = await tx.wait();
      
      return {
        success: true,
        txHash: receipt.hash,
        txUrl: getTransactionUrl(receipt.hash),
        gasUsed: receipt.gasUsed.toString(),
        invoiceId: receipt.logs.length > 0 ? 1 : null // Simplified - parse events properly
      };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  // Verify Invoice
  const verifyInvoice = async (invoiceId, buyerAddress) => {
    if (!contract) throw new Error('Contract not initialized');
    
    setLoading(true);
    setError(null);
    
    try {
      const tx = await contract.verifyInvoice(invoiceId, buyerAddress);
      const receipt = await tx.wait();
      
      return {
        success: true,
        txHash: receipt.hash,
        txUrl: getTransactionUrl(receipt.hash),
        gasUsed: receipt.gasUsed.toString()
      };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  // Invest in Invoice
  const investInInvoice = async (invoiceId, amount) => {
    if (!contract) throw new Error('Contract not initialized');
    
    setLoading(true);
    setError(null);
    
    try {
      const tx = await contract.investInInvoice(
        invoiceId,
        ethers.parseUnits(amount.toString(), 6)
      );
      const receipt = await tx.wait();
      
      return {
        success: true,
        txHash: receipt.hash,
        txUrl: getTransactionUrl(receipt.hash),
        gasUsed: receipt.gasUsed.toString()
      };
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  };

  // Get Invoice Details
  const getInvoice = async (invoiceId) => {
    if (!contract) throw new Error('Contract not initialized');
    
    try {
      const invoice = await contract.getInvoice(invoiceId);
      return {
        id: invoice.id.toString(),
        tokenId: invoice.tokenId.toString(),
        supplier: invoice.supplier,
        buyer: invoice.buyer,
        amount: ethers.formatUnits(invoice.amount, 6),
        commodity: invoice.commodity,
        supplierCountry: invoice.supplierCountry,
        buyerCountry: invoice.buyerCountry,
        dueDate: new Date(Number(invoice.dueDate) * 1000),
        status: invoice.status,
        description: invoice.description
      };
    } catch (err) {
      setError(err.message);
      return null;
    }
  };

  // Get Protocol Stats
  const getProtocolStats = async () => {
    if (!contract) throw new Error('Contract not initialized');
    
    try {
      const stats = await contract.getProtocolStats();
      return {
        totalInvoices: stats.totalInvoices.toString(),
        totalVolume: stats.totalVolume ? ethers.formatUnits(stats.totalVolume, 6) : "0",
        totalInvestments: stats.totalInvestments ? ethers.formatUnits(stats.totalInvestments, 6) : "0",
        activeInvoices: stats.activeInvoices.toString()
      };
    } catch (err) {
      setError(err.message);
      return null;
    }
  };

  // Get African Countries
  const getAfricanCountries = async () => {
    if (!contract) throw new Error('Contract not initialized');
    
    try {
      const countries = ["NG", "KE", "GH", "ET", "ZA", "TZ"]; // Common African countries
      const countryData = [];
      
      for (const code of countries) {
        try {
          const country = await contract.africanCountries(code);
          if (country.supported) {
            countryData.push({
              code: country.countryCode,
              riskScore: country.riskScore.toString(),
              tradeVolume: ethers.formatUnits(country.tradeVolume, 6),
              supported: country.supported
            });
          }
        } catch (err) {
          // Country not found, skip
        }
      }
      
      return countryData;
    } catch (err) {
      setError(err.message);
      return [];
    }
  };

  return {
    // State
    contract,
    provider,
    signer,
    account,
    loading,
    error,
    
    // Actions
    initializeConnection,
    submitInvoice,
    verifyInvoice,
    investInInvoice,
    
    // Queries
    getInvoice,
    getProtocolStats,
    getAfricanCountries,
    
    // Utils
    isConnected: !!contract,
    networkInfo: {
      chainId: EARNX_CONTRACTS.CHAIN_ID,
      network: EARNX_CONTRACTS.NETWORK,
      rpcUrl: EARNX_CONTRACTS.RPC_URL
    }
  };
};
