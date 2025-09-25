// Hedera Wallet Service - HashPack/Blade Integration
import { HashConnect } from 'hashconnect';
// Use HashConnect's bundled SDK for compatibility
import type { 
  AccountId as HCAccountId,
  Transaction as HCTransaction
} from 'hashconnect/node_modules/@hashgraph/sdk';
// Use our SDK for everything else  
import { 
  AccountId, 
  TransactionId,
  Transaction,
  TokenAssociateTransaction,
  TransferTransaction,
  Hbar,
  HbarUnit,
  TokenId,
  AccountBalanceQuery,
  Client,
  PublicKey,
  LedgerId
} from '@hashgraph/sdk';
import { DappMetadata } from 'hashconnect/dist/types';

// Network configuration
const NETWORK = 'testnet';
const HEDERA_NETWORK_ID = 296; // Hedera Testnet chain ID

// Token IDs from backend configuration
const INVOICE_NFT_TOKEN_ID = '0.0.6903867';
const INVESTMENT_TOKEN_ID = '0.0.6903868';

export interface WalletData {
  topic: string;
  pairingString: string;
  privateKey?: string;
  pairedAccounts: string[];
  pairedWalletData?: any;
}

export interface AccountBalance {
  hbars: string;
  tokens: Map<string, number>;
}

class HederaWalletService {
  private hashconnect: HashConnect;
  private appMetadata: any;
  private walletData: WalletData | null = null;
  private accountId: string | null = null;
  private isInitialized = false;

  constructor() {
    // App metadata for wallet connection
    const metadata: DappMetadata = {
      name: "EarnX Protocol",
      description: "African Trade Finance on Hedera",
      icons: ["https://earnx.finance/logo.png"],
      url: window.location.origin
    };
    
    this.appMetadata = metadata;
    
    // Initialize HashConnect with correct parameters
    // LedgerId.TESTNET, projectId, metadata, debug
    this.hashconnect = new HashConnect(
      LedgerId.TESTNET,
      'earnx-protocol', // project ID
      metadata,
      true // debug mode
    );

    // Load saved data from localStorage
    const savedData = localStorage.getItem('earnxWalletData');
    if (savedData) {
      this.walletData = JSON.parse(savedData);
    }
  }

  // Initialize the HashConnect service
  async init(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Initialize HashConnect
      await this.hashconnect.init();
      
      // Check if we have saved data
      const savedData = localStorage.getItem('earnxWalletData');
      if (savedData) {
        const data = JSON.parse(savedData);
        if (data.accountIds && data.accountIds.length > 0) {
          this.accountId = data.accountIds[0];
          this.walletData = {
            topic: data.topic || '',
            pairingString: '',
            pairedAccounts: data.accountIds || [],
            pairedWalletData: data.metadata
          };
        }
      }

      // Set up event listeners
      this.setupEventListeners();
      
      this.isInitialized = true;
      this.saveWalletData();

    } catch (error) {
      console.error('Failed to initialize HashConnect:', error);
      throw error;
    }
  }

  // Set up HashConnect event listeners
  private setupEventListeners(): void {
    // Pairing event
    this.hashconnect.pairingEvent.on((data: any) => {
      console.log('Wallet paired:', data);
      if (!this.walletData) {
        this.walletData = {
          topic: '',
          pairingString: '',
          pairedAccounts: [],
          pairedWalletData: null
        };
      }
      this.walletData.pairedAccounts = data.accountIds || [];
      this.walletData.pairedWalletData = data.metadata;
      this.accountId = data.accountIds?.[0] || null;
      this.saveWalletData();
    });

    // Connection status change
    this.hashconnect.connectionStatusChangeEvent.on((status: any) => {
      console.log('Connection status:', status);
    });
  }

  // Connect to HashPack wallet
  async connectWallet(): Promise<string> {
    if (!this.isInitialized) await this.init();

    try {
      // If already connected, return account
      if (this.accountId && this.walletData?.pairedAccounts.length) {
        return this.accountId;
      }

      // Open pairing modal
      await this.hashconnect.openPairingModal();
      
      // Wait for pairing
      return new Promise((resolve, reject) => {
        const checkPairing = setInterval(() => {
          if (this.accountId) {
            clearInterval(checkPairing);
            resolve(this.accountId!);
          }
        }, 1000);

        // Timeout after 30 seconds
        setTimeout(() => {
          clearInterval(checkPairing);
          reject(new Error('Wallet connection timeout'));
        }, 30000);
      });

    } catch (error) {
      console.error('Failed to connect wallet:', error);
      throw error;
    }
  }

  // Disconnect wallet
  async disconnect(): Promise<void> {
    await this.hashconnect.disconnect();
    this.accountId = null;
    this.walletData = null;
    localStorage.removeItem('earnxWalletData');
  }

  // Get connected account
  getAccountId(): string | null {
    return this.accountId;
  }

  // Check if wallet is connected
  isConnected(): boolean {
    return !!this.accountId;
  }

  // Get account balance
  async getBalance(): Promise<AccountBalance> {
    if (!this.accountId) throw new Error('Wallet not connected');

    try {
      const client = Client.forTestnet();
      const balance = await new AccountBalanceQuery()
        .setAccountId(AccountId.fromString(this.accountId))
        .execute(client);

      const tokens = new Map<string, number>();
      
      // Convert token balances
      if (balance.tokens) {
        const tokenMap = balance.tokens as any;
        if (tokenMap._map) {
          tokenMap._map.forEach((amount: any, tokenId: any) => {
            tokens.set(tokenId.toString(), Number(amount.toString()));
          });
        }
      }

      return {
        hbars: balance.hbars.toString(),
        tokens
      };

    } catch (error) {
      console.error('Failed to get balance:', error);
      throw error;
    }
  }

  // Associate tokens with account (required before receiving tokens)
  async associateTokens(tokenIds: string[]): Promise<string> {
    if (!this.accountId || !this.walletData?.topic) {
      throw new Error('Wallet not connected');
    }

    try {
      const transaction = new TokenAssociateTransaction()
        .setAccountId(AccountId.fromString(this.accountId))
        .setTokenIds(tokenIds.map(id => TokenId.fromString(id)))
        .setMaxTransactionFee(new Hbar(2));

      // Freeze the transaction
      const frozenTx = await transaction.freezeWith(Client.forTestnet());

      // Send to wallet for signing
      const result = await this.sendTransaction(frozenTx);
      return result.receipt.transactionId!;

    } catch (error) {
      console.error('Failed to associate tokens:', error);
      throw error;
    }
  }

  // Send transaction to wallet for signing
  async sendTransaction(transaction: Transaction): Promise<any> {
    if (!this.accountId) {
      throw new Error('Wallet not connected');
    }

    try {
      // HashConnect expects transaction and accountId in a specific format
      // Cast to any to avoid type conflicts between SDK versions
      const accountId = AccountId.fromString(this.accountId) as any;
      const response = await this.hashconnect.sendTransaction(
        accountId,
        transaction as any
      );

      return {
        success: true,
        receipt: { transactionId: response.toString() }
      };
    } catch (error: any) {
      throw new Error(error.message || 'Transaction failed');
    }
  }

  // Sign and submit a transaction
  async signAndSubmitTransaction(transaction: Transaction): Promise<string> {
    const response = await this.sendTransaction(transaction);
    return response.receipt.transactionId!;
  }

  // Request signature for arbitrary data
  async signData(data: Uint8Array): Promise<Uint8Array> {
    if (!this.accountId) {
      throw new Error('Wallet not connected');
    }

    try {
      // Convert string accountId to AccountId object and use signMessages
      const accountId = AccountId.fromString(this.accountId) as any;
      const response = await this.hashconnect.signMessages(
        accountId,
        data.toString()
      );

      // Response is an array of signatures
      // Each signature has a 'signature' property that's a Uint8Array
      if (response && response.length > 0) {
        const signature = response[0].signature;
        return signature instanceof Uint8Array ? signature : new Uint8Array(signature);
      } else {
        throw new Error('No signature received');
      }
    } catch (error: any) {
      throw new Error(error.message || 'Signing failed');
    }
  }

  // Save wallet data to localStorage
  private saveWalletData(): void {
    if (this.walletData) {
      localStorage.setItem('earnxWalletData', JSON.stringify(this.walletData));
    }
  }

  // Get pairing string for QR code
  getPairingString(): string {
    return this.walletData?.pairingString || '';
  }

  // Get network
  getNetwork(): string {
    return NETWORK;
  }

  // Check if tokens are associated
  async checkTokenAssociation(): Promise<{
    nftAssociated: boolean;
    investmentTokenAssociated: boolean;
  }> {
    if (!this.accountId) throw new Error('Wallet not connected');

    try {
      const balance = await this.getBalance();
      
      return {
        nftAssociated: balance.tokens.has(INVOICE_NFT_TOKEN_ID),
        investmentTokenAssociated: balance.tokens.has(INVESTMENT_TOKEN_ID)
      };
    } catch (error) {
      console.error('Failed to check token association:', error);
      return {
        nftAssociated: false,
        investmentTokenAssociated: false
      };
    }
  }
}

// Export singleton instance
export const hederaWallet = new HederaWalletService();

// Export types
export type { HederaWalletService };