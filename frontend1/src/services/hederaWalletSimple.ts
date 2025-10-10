// Simplified Hedera Wallet Service - HashPack Integration
import { HashConnect, HashConnectConnectionState } from 'hashconnect';
import { 
  AccountId, 
  Client,
  AccountBalanceQuery,
  TransferTransaction,
  Hbar,
  TokenAssociateTransaction,
  TokenId,
  LedgerId
} from '@hashgraph/sdk';

// Network configuration
const NETWORK = 'testnet';

// Token IDs from backend configuration
const INVOICE_NFT_TOKEN_ID = '0.0.6903867';
const INVESTMENT_TOKEN_ID = '0.0.6903868';
const BACKEND_ACCOUNT_ID = '0.0.5785411';

export interface AccountBalance {
  hbars: string;
  tokens: Map<string, number>;
}

class HederaWalletService {
  private hashconnect: HashConnect;
  private state: HashConnectConnectionState = HashConnectConnectionState.Disconnected;
  private accountId: string | null = null;
  private topic: string = '';
  private isInitialized = false;

  constructor() {
    // Initialize HashConnect with proper parameters
    this.hashconnect = new HashConnect(
      LedgerId.TESTNET,
      process.env.REACT_APP_WALLETCONNECT_PROJECT_ID || '1eebe528ca0ce94a99ceaa2e915058d7', // projectId
      {
        name: "EarnX Protocol",
        description: "African Trade Finance on Hedera",
        icons: ["https://earnx.finance/logo.png"],
        url: "https://earnx.finance"
      },
      true // debug mode
    );
  }

  // Initialize the service
  async init(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Set up event listeners first
      this.setupEventListeners();
      
      // Initialize connection
      await this.hashconnect.init();
      
      this.isInitialized = true;
      console.log('HashConnect initialized');

    } catch (error) {
      console.error('Failed to initialize HashConnect:', error);
      throw error;
    }
  }

  // Set up event listeners
  private setupEventListeners(): void {
    // Connection state changes
    this.hashconnect.connectionStatusChangeEvent.on((state: HashConnectConnectionState) => {
      this.state = state;
      console.log('Connection state changed:', state);
    });

    // Pairing updates
    this.hashconnect.pairingEvent.on((pairingData: any) => {
      console.log('Pairing update:', pairingData);
      if (pairingData.accountIds && pairingData.accountIds.length > 0) {
        this.accountId = pairingData.accountIds[0];
        this.topic = pairingData.topic || '';
      }
    });
  }

  // Connect to wallet
  async connectWallet(): Promise<string> {
    if (!this.isInitialized) await this.init();

    try {
      // Check if already paired
      const savedData = localStorage.getItem('hashconnectData');
      if (savedData) {
        const data = JSON.parse(savedData);
        if (data.accountIds && data.accountIds.length > 0) {
          this.accountId = data.accountIds[0];
          this.topic = data.topic || '';
          return this.accountId as string;
        }
      }

      // Create new pairing
      await this.hashconnect.openPairingModal();
      
      // Wait for pairing to complete
      return new Promise((resolve, reject) => {
        let attempts = 0;
        const checkInterval = setInterval(() => {
          if (this.accountId) {
            clearInterval(checkInterval);
            resolve(this.accountId!);
          }
          attempts++;
          if (attempts > 60) { // 30 seconds timeout
            clearInterval(checkInterval);
            reject(new Error('Connection timeout'));
          }
        }, 500);
      });

    } catch (error) {
      console.error('Failed to connect wallet:', error);
      throw error;
    }
  }

  // Disconnect wallet
  async disconnect(): Promise<void> {
    try {
      await this.hashconnect.disconnect();
    } catch (error) {
      console.error('Error disconnecting:', error);
    }
    this.accountId = null;
    this.topic = '';
    localStorage.removeItem('hashconnectData');
  }

  // Get account ID
  getAccountId(): string | null {
    return this.accountId;
  }

  // Check if connected
  isConnected(): boolean {
    return !!this.accountId && this.state === HashConnectConnectionState.Paired;
  }

  // Get account balance
  async getBalance(): Promise<AccountBalance> {
    if (!this.accountId) throw new Error('Wallet not connected');

    try {
      const client = Client.forTestnet();
      const accountId = AccountId.fromString(this.accountId);
      
      const balance = await new AccountBalanceQuery()
        .setAccountId(accountId)
        .execute(client);

      const tokens = new Map<string, number>();
      
      // Process token balances
      if (balance.tokens) {
        const tokenMap = balance.tokens as any;
        if (tokenMap._map) {
          tokenMap._map.forEach((value: any, key: any) => {
            tokens.set(key.toString(), Number(value.toString()));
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

  // Associate tokens with account
  async associateTokens(tokenIds: string[]): Promise<string> {
    if (!this.accountId) throw new Error('Wallet not connected');

    try {
      const accountId = AccountId.fromString(this.accountId);
      const client = Client.forTestnet();

      const transaction = new TokenAssociateTransaction()
        .setAccountId(accountId)
        .setTokenIds(tokenIds.map(id => TokenId.fromString(id)))
        .freezeWith(client);

      // HashConnect expects AccountId object, cast to any to avoid SDK version conflicts
      const signedTx = await this.hashconnect.sendTransaction(
        accountId as any,
        transaction as any
      );
      
      return signedTx.toString();

    } catch (error) {
      console.error('Failed to associate tokens:', error);
      throw error;
    }
  }

  // Send HBAR transfer
  async transferHbar(toAccountId: string, amount: number): Promise<string> {
    if (!this.accountId) throw new Error('Wallet not connected');

    try {
      const fromAccount = AccountId.fromString(this.accountId);
      const toAccount = AccountId.fromString(toAccountId);
      const client = Client.forTestnet();

      const transaction = new TransferTransaction()
        .addHbarTransfer(fromAccount, new Hbar(-amount))
        .addHbarTransfer(toAccount, new Hbar(amount))
        .freezeWith(client);

      // HashConnect expects AccountId object, cast to any to avoid SDK version conflicts
      const response = await this.hashconnect.sendTransaction(
        fromAccount as any,
        transaction as any
      );

      return response.toString();

    } catch (error) {
      console.error('Failed to transfer HBAR:', error);
      throw error;
    }
  }

  // Check token association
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