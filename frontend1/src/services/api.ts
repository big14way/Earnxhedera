// API Service Layer for EarnX Protocol
// Handles communication between frontend and backend

export interface InvoiceSubmissionData {
  supplier: string;
  buyer: string;
  amount: string;
  commodity: string;
  supplierCountry: string;
  buyerCountry: string;
  dueDate: string;
  aprBasisPoints: number;
  documentHash?: string;
  documentFile?: File;
}

export interface VerificationResult {
  verificationId: string;
  invoiceId: string;
  isValid: boolean;
  riskScore: number;
  creditRating: string;
  hederaTransactionId?: string;
  hashScanUrl?: string;
  nftTokenId?: string;
  verificationChecks: {
    documentIntegrity: boolean;
    sanctionsCheck: boolean;
    fraudCheck: boolean;
    riskAssessment: boolean;
  };
  details: string;
  recommendations: string[];
}

export interface TransactionResult {
  success: boolean;
  transactionId?: string;
  hashScanUrl?: string;
  invoiceId?: string;
  nftTokenId?: string;
  error?: string;
}

export interface InvestmentOpportunity {
  invoiceId: string;
  nftTokenId: string;
  amount: number;
  commodity: string;
  supplierCountry: string;
  buyerCountry: string;
  aprBasisPoints: number;
  dueDate: string;
  riskScore: number;
  creditRating: string;
  verified: boolean;
  hashScanUrl: string;
}

class ApiService {
  private baseUrl: string;

  constructor() {
    this.baseUrl = process.env.REACT_APP_API_URL || 'http://localhost:3002/api/v1';
  }

  // Health check
  async healthCheck(): Promise<{ status: string; timestamp: string }> {
    const response = await fetch(`${this.baseUrl}/hedera/health`);
    if (!response.ok) {
      throw new Error(`Health check failed: ${response.statusText}`);
    }
    return response.json();
  }

  // Submit invoice for verification (Step 1 of transaction flow)
  async submitInvoiceForVerification(data: InvoiceSubmissionData): Promise<VerificationResult> {
    const formData = new FormData();
    
    // Add invoice data
    formData.append('supplier', data.supplier);
    formData.append('buyer', data.buyer);
    formData.append('amount', data.amount);
    formData.append('commodity', data.commodity);
    formData.append('supplierCountry', data.supplierCountry);
    formData.append('buyerCountry', data.buyerCountry);
    formData.append('dueDate', data.dueDate);
    formData.append('aprBasisPoints', data.aprBasisPoints.toString());
    
    if (data.documentHash) {
      formData.append('documentHash', data.documentHash);
    }
    
    if (data.documentFile) {
      formData.append('document', data.documentFile);
    }

    const response = await fetch(`${this.baseUrl}/verification/verify-documents`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || `Verification failed: ${response.statusText}`);
    }

    return response.json();
  }

  // Submit signed transaction to backend (Step 2 of transaction flow)
  async submitSignedTransaction(
    verificationResult: VerificationResult,
    signedTransactionBytes: string,
    walletAccountId: string
  ): Promise<TransactionResult> {
    const response = await fetch(`${this.baseUrl}/verification/submit-signed-transaction`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        verificationId: verificationResult.verificationId,
        signedTransactionBytes,
        walletAccountId,
        verificationResult,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || `Transaction submission failed: ${response.statusText}`);
    }

    return response.json();
  }

  // Get investment opportunities from blockchain
  async getInvestmentOpportunities(): Promise<InvestmentOpportunity[]> {
    const response = await fetch(`${this.baseUrl}/verification/stats`);
    if (!response.ok) {
      throw new Error(`Failed to fetch investment opportunities: ${response.statusText}`);
    }
    
    const data = await response.json();
    return data.investmentOpportunities || [];
  }

  // Get protocol statistics
  async getProtocolStats(): Promise<{
    totalInvoices: number;
    totalValueLocked: number;
    totalInvestments: number;
    activeInvoices: number;
  }> {
    const response = await fetch(`${this.baseUrl}/analytics/dashboard`);
    if (!response.ok) {
      throw new Error(`Failed to fetch protocol stats: ${response.statusText}`);
    }
    
    return response.json();
  }

  // Get invoice audit trail
  async getInvoiceAuditTrail(invoiceId: string): Promise<any> {
    const response = await fetch(`${this.baseUrl}/verification/history/${invoiceId}`);
    if (!response.ok) {
      throw new Error(`Failed to fetch audit trail: ${response.statusText}`);
    }
    
    return response.json();
  }

  // Get verification status
  async getVerificationStatus(verificationId: string): Promise<VerificationResult> {
    const response = await fetch(`${this.baseUrl}/verification/status/${verificationId}`);
    if (!response.ok) {
      throw new Error(`Failed to fetch verification status: ${response.statusText}`);
    }
    
    return response.json();
  }

  // Upload document to Hedera File Service
  async uploadDocument(file: File): Promise<{ fileId: string; hashScanUrl: string }> {
    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(`${this.baseUrl}/hedera/documents/upload`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || `Document upload failed: ${response.statusText}`);
    }

    return response.json();
  }

  // Submit invoice with NFT minting
  async submitInvoiceWithNFT(invoiceData: {
    invoiceId: string;
    supplier: string;
    buyer: string;
    amount: string;
    commodity: string;
    supplierCountry: string;
    buyerCountry: string;
    dueDate: string;
    aprBasisPoints: number;
    documentHashes: string[];
  }): Promise<TransactionResult> {
    const response = await fetch(`${this.baseUrl}/hedera/nft/mint-invoice`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ...invoiceData,
        verificationStatus: 'VERIFIED',
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || `NFT minting failed: ${response.statusText}`);
    }

    const result = await response.json();
    return {
      success: result.success,
      transactionId: result.transactionId,
      hashScanUrl: result.hashScanUrl,
      nftTokenId: result.tokenId,
      invoiceId: invoiceData.invoiceId,
    };
  }

  // Process investment on chain
  async processInvestment(investmentData: {
    invoiceId: string;
    investor: string;
    amount: string;
    expectedReturn: string;
    maturityDate: string;
  }): Promise<TransactionResult> {
    const response = await fetch(`${this.baseUrl}/hedera/investment/process`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(investmentData),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || `Investment processing failed: ${response.statusText}`);
    }

    const result = await response.json();
    return {
      success: result.success,
      transactionId: result.transactionId,
      hashScanUrl: result.hashScanUrl,
      invoiceId: investmentData.invoiceId,
    };
  }

  // Get on-chain NFTs for account
  async getAccountNFTs(accountId: string): Promise<any[]> {
    const response = await fetch(`${this.baseUrl}/hedera/nfts/${accountId}`);
    if (!response.ok) {
      throw new Error(`Failed to fetch NFTs: ${response.statusText}`);
    }
    const result = await response.json();
    return result.nfts || [];
  }

  // Get on-chain invoices
  async getOnChainInvoices(): Promise<any[]> {
    const response = await fetch(`${this.baseUrl}/hedera/invoices/on-chain`);
    if (!response.ok) {
      throw new Error(`Failed to fetch on-chain invoices: ${response.statusText}`);
    }
    const result = await response.json();
    return result.invoices || [];
  }

  // Get Hedera service status
  async getHederaStatus(): Promise<{
    connected: boolean;
    network: string;
    operatorId: string;
    balance: string;
    topics: {
      verification: string;
      audit: string;
    };
  }> {
    const response = await fetch(`${this.baseUrl}/hedera/status`);
    if (!response.ok) {
      throw new Error(`Failed to fetch Hedera status: ${response.statusText}`);
    }
    
    return response.json();
  }
}

export const apiService = new ApiService();
export default apiService;
