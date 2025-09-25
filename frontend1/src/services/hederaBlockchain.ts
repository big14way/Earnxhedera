// Hedera Blockchain Service for Frontend
import { 
  Client, 
  AccountId, 
  PrivateKey, 
  TransactionId,
  Transaction,
  TransferTransaction,
  TokenAssociateTransaction,
  ContractExecuteTransaction,
  ContractId,
  Hbar,
  HbarUnit,
  Status,
  AccountBalanceQuery,
} from '@hashgraph/sdk';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:3001/api/v1';

export interface InvoiceSubmissionResult {
  success: boolean;
  transactionId: string;
  hashScanUrl: string;
  nftTokenId?: string;
  serialNumber?: number;
  invoiceId: string;
  error?: string;
}

export interface InvestmentResult {
  success: boolean;
  transactionId: string;
  hashScanUrl: string;
  tokenAmount: string;
  investmentId: string;
  error?: string;
}

export interface NFTData {
  tokenId: string;
  serialNumber: number;
  metadata: any;
  owner: string;
  createdAt: number;
}

export interface OnChainInvoice {
  invoiceId: string;
  supplier: string;
  buyer: string;
  amount: string;
  commodity: string;
  supplierCountry: string;
  buyerCountry: string;
  dueDate: string;
  aprBasisPoints: number;
  verificationStatus: string;
  nftTokenId?: string;
  nftSerialNumber?: number;
  hashScanUrl?: string;
  createdAt: number;
}

class HederaBlockchainService {
  private client: Client | null = null;
  private accountId: AccountId | null = null;
  private privateKey: PrivateKey | null = null;
  private network: string = 'testnet';

  /**
   * Initialize Hedera client with wallet credentials
   */
  async initializeClient(accountId: string, privateKey?: string): Promise<boolean> {
    try {
      console.log('🔗 Initializing Hedera client...');
      
      // Parse account ID
      this.accountId = AccountId.fromString(accountId);
      
      // If private key provided, parse it
      if (privateKey) {
        if (privateKey.startsWith('0x')) {
          this.privateKey = PrivateKey.fromStringECDSA(privateKey.slice(2));
        } else {
          this.privateKey = PrivateKey.fromString(privateKey);
        }
      }
      
      // Initialize client for testnet
      this.client = Client.forTestnet();
      
      // Set operator if we have both account and key
      if (this.accountId && this.privateKey) {
        this.client.setOperator(this.accountId, this.privateKey);
        this.client.setDefaultMaxTransactionFee(new Hbar(10));
      }
      
      console.log('✅ Hedera client initialized');
      return true;
    } catch (error) {
      console.error('Failed to initialize Hedera client:', error);
      return false;
    }
  }

  /**
   * Submit invoice to blockchain with NFT minting
   */
  async submitInvoiceToBlockchain(invoiceData: {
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
  }): Promise<InvoiceSubmissionResult> {
    try {
      console.log('📤 Submitting invoice to blockchain...');
      
      // Call backend API to mint NFT
      const response = await fetch(`${API_BASE_URL}/hedera/nft/mint-invoice`, {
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
        throw new Error(`Failed to mint NFT: ${response.statusText}`);
      }

      const result = await response.json();
      
      console.log('✅ Invoice NFT minted:', result);
      
      return {
        success: true,
        transactionId: result.transactionId,
        hashScanUrl: result.hashScanUrl,
        nftTokenId: result.tokenId,
        serialNumber: result.serialNumber,
        invoiceId: invoiceData.invoiceId,
      };
    } catch (error) {
      console.error('Failed to submit invoice to blockchain:', error);
      return {
        success: false,
        transactionId: '',
        hashScanUrl: '',
        invoiceId: invoiceData.invoiceId,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Process investment on blockchain
   */
  async processInvestmentOnChain(investmentData: {
    invoiceId: string;
    investor: string;
    amount: string;
    expectedReturn: string;
    maturityDate: string;
  }): Promise<InvestmentResult> {
    try {
      console.log('💰 Processing investment on blockchain...');
      
      // Call backend API to process investment
      const response = await fetch(`${API_BASE_URL}/hedera/investment/process`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(investmentData),
      });

      if (!response.ok) {
        throw new Error(`Failed to process investment: ${response.statusText}`);
      }

      const result = await response.json();
      
      console.log('✅ Investment processed:', result);
      
      return {
        success: true,
        transactionId: result.transactionId,
        hashScanUrl: result.hashScanUrl,
        tokenAmount: result.amount,
        investmentId: `${investmentData.invoiceId}-${Date.now()}`,
      };
    } catch (error) {
      console.error('Failed to process investment:', error);
      return {
        success: false,
        transactionId: '',
        hashScanUrl: '',
        tokenAmount: '0',
        investmentId: '',
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Get all NFTs for an account
   */
  async getAccountNFTs(accountId: string): Promise<NFTData[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/hedera/nfts/${accountId}`);
      
      if (!response.ok) {
        throw new Error(`Failed to fetch NFTs: ${response.statusText}`);
      }

      const result = await response.json();
      return result.nfts || [];
    } catch (error) {
      console.error('Failed to get account NFTs:', error);
      return [];
    }
  }

  /**
   * Get on-chain invoices from HCS
   */
  async getOnChainInvoices(): Promise<OnChainInvoice[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/hedera/invoices/on-chain`);
      
      if (!response.ok) {
        throw new Error(`Failed to fetch invoices: ${response.statusText}`);
      }

      const result = await response.json();
      return result.invoices || [];
    } catch (error) {
      console.error('Failed to get on-chain invoices:', error);
      return [];
    }
  }

  /**
   * Get NFT metadata
   */
  async getNFTMetadata(tokenId: string, serialNumber: number): Promise<any> {
    try {
      const response = await fetch(`${API_BASE_URL}/hedera/nft/${tokenId}/${serialNumber}`);
      
      if (!response.ok) {
        throw new Error(`Failed to fetch NFT metadata: ${response.statusText}`);
      }

      const result = await response.json();
      return result.metadata;
    } catch (error) {
      console.error('Failed to get NFT metadata:', error);
      return null;
    }
  }

  /**
   * Get account balance including tokens
   */
  async getAccountBalance(accountId: string): Promise<any> {
    try {
      const response = await fetch(`${API_BASE_URL}/hedera/balance/${accountId}`);
      
      if (!response.ok) {
        throw new Error(`Failed to fetch balance: ${response.statusText}`);
      }

      const result = await response.json();
      return result.balance;
    } catch (error) {
      console.error('Failed to get account balance:', error);
      return null;
    }
  }

  /**
   * Associate tokens with account (needed before receiving NFTs/tokens)
   */
  async associateTokens(tokenIds: string[]): Promise<boolean> {
    try {
      if (!this.client || !this.accountId || !this.privateKey) {
        throw new Error('Client not initialized');
      }

      console.log('🔗 Associating tokens with account...');

      const transaction = new TokenAssociateTransaction()
        .setAccountId(this.accountId)
        .setTokenIds(tokenIds)
        .freezeWith(this.client);

      const signedTransaction = await transaction.sign(this.privateKey);
      const response = await signedTransaction.execute(this.client);
      const receipt = await response.getReceipt(this.client);

      console.log('✅ Tokens associated:', receipt.status === Status.Success);
      return receipt.status === Status.Success;
    } catch (error) {
      console.error('Failed to associate tokens:', error);
      return false;
    }
  }

  /**
   * Create a transaction for signing (for HashPack/Blade wallet)
   */
  async createTransactionForSigning(type: 'invoice' | 'investment', data: any): Promise<string> {
    try {
      if (!this.client || !this.accountId) {
        throw new Error('Client not initialized');
      }

      let transaction: Transaction;

      if (type === 'invoice') {
        // Create a simple transfer transaction as a placeholder
        // In production, this would be a contract call
        transaction = new TransferTransaction()
          .addHbarTransfer(this.accountId, new Hbar(-0.001))
          .addHbarTransfer(AccountId.fromString('0.0.98'), new Hbar(0.001))
          .setTransactionMemo(`Invoice submission: ${data.invoiceId}`)
          .freezeWith(this.client);
      } else {
        // Investment transaction
        transaction = new TransferTransaction()
          .addHbarTransfer(this.accountId, new Hbar(-parseFloat(data.amount)))
          .addHbarTransfer(AccountId.fromString('0.0.98'), new Hbar(parseFloat(data.amount)))
          .setTransactionMemo(`Investment in invoice: ${data.invoiceId}`)
          .freezeWith(this.client);
      }

      // Convert to bytes for signing
      const transactionBytes = transaction.toBytes();
      return Buffer.from(transactionBytes).toString('base64');
    } catch (error) {
      console.error('Failed to create transaction for signing:', error);
      throw error;
    }
  }

  /**
   * Submit signed transaction to network
   */
  async submitSignedTransaction(signedTransactionBytes: string): Promise<string> {
    try {
      if (!this.client) {
        throw new Error('Client not initialized');
      }

      console.log('📤 Submitting signed transaction...');

      const transaction = Transaction.fromBytes(
        Buffer.from(signedTransactionBytes, 'base64')
      );

      const response = await transaction.execute(this.client);
      const receipt = await response.getReceipt(this.client);

      if (receipt.status !== Status.Success) {
        throw new Error(`Transaction failed: ${receipt.status.toString()}`);
      }

      const transactionId = response.transactionId.toString();
      console.log('✅ Transaction submitted:', transactionId);

      return transactionId;
    } catch (error) {
      console.error('Failed to submit signed transaction:', error);
      throw error;
    }
  }

  /**
   * Get HashScan URL for a transaction
   */
  getHashScanUrl(transactionId: string): string {
    return `https://hashscan.io/${this.network}/transaction/${transactionId}`;
  }

  /**
   * Check if account is associated with required tokens
   */
  async checkTokenAssociation(accountId: string, tokenIds: string[]): Promise<boolean> {
    try {
      const balance = await this.getAccountBalance(accountId);
      if (!balance || !balance.tokens) return false;

      for (const tokenId of tokenIds) {
        if (!balance.tokens[tokenId]) {
          return false;
        }
      }
      return true;
    } catch (error) {
      console.error('Failed to check token association:', error);
      return false;
    }
  }
}

export const hederaBlockchainService = new HederaBlockchainService();
export default hederaBlockchainService;