import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Client,
  PrivateKey,
  AccountId,
  TokenCreateTransaction,
  TokenMintTransaction,
  TokenAssociateTransaction,
  TokenType,
  TokenSupplyType,
  TopicCreateTransaction,
  TopicMessageSubmitTransaction,
  FileCreateTransaction,
  FileAppendTransaction,
  TransferTransaction,
  TokenId,
  TopicId,
  FileId,
  Hbar,
  HbarUnit,
  Status,
  TransactionReceipt,
  NftId,
  TokenNftInfoQuery,
  AccountBalanceQuery,
  TokenInfoQuery,
  CustomRoyaltyFee,
  CustomFixedFee,
} from '@hashgraph/sdk';

export interface InvoiceNFTMetadata {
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
  verificationStatus: string;
  createdAt: number;
}

export interface InvestmentTokenMetadata {
  invoiceId: string;
  investor: string;
  amount: string;
  expectedReturn: string;
  investedAt: number;
  maturityDate: string;
}

export interface BlockchainTransaction {
  transactionId: string;
  status: string;
  consensusTimestamp?: string;
  hashScanUrl: string;
  receipt?: any;
}

export interface NFTMintResult {
  tokenId: string;
  serialNumber: number;
  transactionId: string;
  hashScanUrl: string;
  metadata: InvoiceNFTMetadata;
}

export interface InvestmentResult {
  tokenId: string;
  amount: string;
  transactionId: string;
  hashScanUrl: string;
  metadata: InvestmentTokenMetadata;
}

@Injectable()
export class HederaBlockchainService {
  private readonly logger = new Logger(HederaBlockchainService.name);
  private client: Client;
  private operatorId: AccountId;
  private operatorKey: PrivateKey;
  
  // Token IDs
  private invoiceNFTTokenId: TokenId | null = null;
  private investmentTokenId: TokenId | null = null;
  private earnxTokenId: TokenId | null = null;
  
  // Topic IDs
  private auditTopicId: TopicId | null = null;
  private verificationTopicId: TopicId | null = null;
  private investmentTopicId: TopicId | null = null;
  
  // Network info
  private network: string;
  private mirrorNodeUrl: string;

  constructor(private configService: ConfigService) {
    this.initializeClient().catch(error => {
      this.logger.warn('Failed to initialize Hedera client, running in mock mode:', error.message);
    });
  }

  private isInMockMode(): boolean {
    const operatorKeyStr = this.configService.get<string>('HEDERA_OPERATOR_KEY');
    // No longer checking for mock mode - we're using real credentials
    return false;
  }

  private async initializeClient() {
    try {
      this.network = this.configService.get<string>('HEDERA_NETWORK', 'testnet');
      const operatorIdStr = this.configService.get<string>('HEDERA_OPERATOR_ID');
      const operatorKeyStr = this.configService.get<string>('HEDERA_OPERATOR_KEY');

      if (!operatorIdStr || !operatorKeyStr) {
        throw new Error('Hedera credentials not configured');
      }

      this.logger.log(`🔗 Initializing REAL Hedera blockchain service for ${this.network}...`);

      // Parse operator ID
      this.operatorId = AccountId.fromString(operatorIdStr);

      // Parse private key (handle different formats)
      if (operatorKeyStr.startsWith('0x')) {
        // Remove 0x prefix and parse as ECDSA key
        const keyHex = operatorKeyStr.slice(2);
        this.logger.log('🔑 Parsing ECDSA private key...');
        this.operatorKey = PrivateKey.fromStringECDSA(keyHex);
      } else if (operatorKeyStr.startsWith('302')) {
        // DER encoded key
        this.logger.log('🔑 Parsing DER encoded private key...');
        this.operatorKey = PrivateKey.fromStringDer(operatorKeyStr);
      } else {
        // Try generic parsing
        this.logger.log('🔑 Parsing private key...');
        this.operatorKey = PrivateKey.fromString(operatorKeyStr);
      }

      // Initialize client
      switch (this.network.toLowerCase()) {
        case 'mainnet':
          this.client = Client.forMainnet();
          this.mirrorNodeUrl = 'https://mainnet.mirrornode.hedera.com';
          break;
        case 'previewnet':
          this.client = Client.forPreviewnet();
          this.mirrorNodeUrl = 'https://previewnet.mirrornode.hedera.com';
          break;
        default:
          this.client = Client.forTestnet();
          this.mirrorNodeUrl = 'https://testnet.mirrornode.hedera.com';
      }

      this.client.setOperator(this.operatorId, this.operatorKey);
      
      // Set default max transaction fee to 10 HBAR
      this.client.setDefaultMaxTransactionFee(new Hbar(10));
      
      // Test connection
      const balance = await new AccountBalanceQuery()
        .setAccountId(this.operatorId)
        .execute(this.client);

      this.logger.log(`✅ Hedera blockchain service initialized`);
      this.logger.log(`   Network: ${this.network}`);
      this.logger.log(`   Operator: ${this.operatorId.toString()}`);
      this.logger.log(`   Balance: ${balance.hbars.toString()}`);

      // Initialize or load existing tokens and topics
      await this.initializeTokensAndTopics();

    } catch (error) {
      this.logger.error('Failed to initialize Hedera blockchain service:', error);
      throw error;
    }
  }

  private async initializeTokensAndTopics() {
    try {
      // Skip in mock mode
      if (this.isInMockMode()) {
        this.logger.log('🎭 [MOCK] Skipping token and topic initialization');
        return;
      }

      // Check for existing token IDs in config
      const invoiceNFTTokenIdStr = this.configService.get<string>('EARNX_INVOICE_NFT_TOKEN_ID');
      const investmentTokenIdStr = this.configService.get<string>('EARNX_INVESTMENT_TOKEN_ID');
      const earnxTokenIdStr = this.configService.get<string>('EARNX_GOVERNANCE_TOKEN_ID');

      // Initialize or create Invoice NFT Collection
      if (invoiceNFTTokenIdStr) {
        this.invoiceNFTTokenId = TokenId.fromString(invoiceNFTTokenIdStr);
        this.logger.log(`Using existing Invoice NFT token: ${this.invoiceNFTTokenId.toString()}`);
      } else {
        this.invoiceNFTTokenId = await this.createInvoiceNFTCollection();
        this.logger.log(`Created new Invoice NFT token: ${this.invoiceNFTTokenId.toString()}`);
        this.logger.log(`⚠️ Add to .env: EARNX_INVOICE_NFT_TOKEN_ID=${this.invoiceNFTTokenId.toString()}`);
      }

      // Initialize or create Investment Token
      if (investmentTokenIdStr) {
        this.investmentTokenId = TokenId.fromString(investmentTokenIdStr);
        this.logger.log(`Using existing Investment token: ${this.investmentTokenId.toString()}`);
      } else {
        this.investmentTokenId = await this.createInvestmentToken();
        this.logger.log(`Created new Investment token: ${this.investmentTokenId.toString()}`);
        this.logger.log(`⚠️ Add to .env: EARNX_INVESTMENT_TOKEN_ID=${this.investmentTokenId.toString()}`);
      }

      // Initialize HCS topics
      await this.initializeHCSTopics();

    } catch (error) {
      this.logger.error('Failed to initialize tokens and topics:', error);
    }
  }

  private async createInvoiceNFTCollection(): Promise<TokenId> {
    try {
      const transaction = new TokenCreateTransaction()
        .setTokenName('EarnX Invoice NFT')
        .setTokenSymbol('EXINV')
        .setTokenType(TokenType.NonFungibleUnique)
        .setDecimals(0)
        .setInitialSupply(0)
        .setMaxSupply(1000000)
        .setSupplyType(TokenSupplyType.Finite)
        .setTreasuryAccountId(this.operatorId)
        .setAdminKey(this.operatorKey.publicKey)
        .setSupplyKey(this.operatorKey.publicKey)
        .setFreezeDefault(false)
        .setTokenMemo('African Trade Finance Invoice NFTs')
        // Add royalty fee for secondary sales (5% to protocol)
        .setCustomFees([
          new CustomRoyaltyFee({
            numerator: 5,
            denominator: 100,
            fallbackFee: new CustomFixedFee().setHbarAmount(new Hbar(1)),
            feeCollectorAccountId: this.operatorId,
          }),
        ]);

      const response = await transaction.execute(this.client);
      const receipt = await response.getReceipt(this.client);

      if (receipt.status !== Status.Success) {
        throw new Error(`NFT collection creation failed: ${receipt.status.toString()}`);
      }

      return receipt.tokenId!;
    } catch (error) {
      this.logger.error('Failed to create NFT collection:', error);
      throw error;
    }
  }

  private async createInvestmentToken(): Promise<TokenId> {
    try {
      const transaction = new TokenCreateTransaction()
        .setTokenName('EarnX Investment Token')
        .setTokenSymbol('EXINVEST')
        .setTokenType(TokenType.FungibleCommon)
        .setDecimals(6) // USDC-like decimals
        .setInitialSupply(0)
        .setMaxSupply(1000000000000) // 1 million with 6 decimals
        .setSupplyType(TokenSupplyType.Finite)
        .setTreasuryAccountId(this.operatorId)
        .setAdminKey(this.operatorKey.publicKey)
        .setSupplyKey(this.operatorKey.publicKey)
        .setFreezeDefault(false)
        .setTokenMemo('EarnX Protocol Investment Positions');

      const response = await transaction.execute(this.client);
      const receipt = await response.getReceipt(this.client);

      if (receipt.status !== Status.Success) {
        throw new Error(`Investment token creation failed: ${receipt.status.toString()}`);
      }

      return receipt.tokenId!;
    } catch (error) {
      this.logger.error('Failed to create investment token:', error);
      throw error;
    }
  }

  private async initializeHCSTopics() {
    try {
      const auditTopicIdStr = this.configService.get<string>('HEDERA_AUDIT_TOPIC_ID');
      const verificationTopicIdStr = this.configService.get<string>('HEDERA_VERIFICATION_TOPIC_ID');
      const investmentTopicIdStr = this.configService.get<string>('HEDERA_INVESTMENT_TOPIC_ID');

      if (auditTopicIdStr) {
        this.auditTopicId = TopicId.fromString(auditTopicIdStr);
      } else {
        this.auditTopicId = await this.createTopic('EarnX Audit Trail');
        this.logger.log(`⚠️ Add to .env: HEDERA_AUDIT_TOPIC_ID=${this.auditTopicId.toString()}`);
      }

      if (verificationTopicIdStr) {
        this.verificationTopicId = TopicId.fromString(verificationTopicIdStr);
      } else {
        this.verificationTopicId = await this.createTopic('EarnX Verification');
        this.logger.log(`⚠️ Add to .env: HEDERA_VERIFICATION_TOPIC_ID=${this.verificationTopicId.toString()}`);
      }

      if (investmentTopicIdStr) {
        this.investmentTopicId = TopicId.fromString(investmentTopicIdStr);
      } else {
        this.investmentTopicId = await this.createTopic('EarnX Investments');
        this.logger.log(`⚠️ Add to .env: HEDERA_INVESTMENT_TOPIC_ID=${this.investmentTopicId.toString()}`);
      }
    } catch (error) {
      this.logger.error('Failed to initialize HCS topics:', error);
    }
  }

  private async createTopic(memo: string): Promise<TopicId> {
    const transaction = new TopicCreateTransaction()
      .setTopicMemo(memo)
      .setAdminKey(this.operatorKey.publicKey)
      .setSubmitKey(this.operatorKey.publicKey);

    const response = await transaction.execute(this.client);
    const receipt = await response.getReceipt(this.client);

    if (receipt.status !== Status.Success) {
      throw new Error(`Topic creation failed: ${receipt.status.toString()}`);
    }

    return receipt.topicId!;
  }

  /**
   * Mint an NFT for a verified invoice
   */
  async mintInvoiceNFT(metadata: InvoiceNFTMetadata): Promise<NFTMintResult> {
    try {
      if (!this.invoiceNFTTokenId) {
        throw new Error('Invoice NFT token not initialized');
      }

      this.logger.log(`🎨 Minting Invoice NFT for invoice ${metadata.invoiceId}...`);

      // First, store full metadata in HCS for complete record
      const hcsMessageId = await this.submitVerificationResult(metadata.invoiceId, metadata);
      this.logger.log(`📦 Full metadata stored in HCS: ${hcsMessageId}`);

      // Create minimal metadata to avoid METADATA_TOO_LONG error
      // Hedera NFT metadata is limited to 100 bytes
      // Include HCS reference for retrieving full data
      const minimalMetadata = {
        id: metadata.invoiceId.substring(0, 15),
        hcs: hcsMessageId.substring(0, 20),
      };
      
      // Prepare metadata for on-chain storage
      let nftMetadata = Buffer.from(JSON.stringify(minimalMetadata));
      
      this.logger.log(`📏 NFT metadata size: ${nftMetadata.length} bytes`);
      if (nftMetadata.length > 100) {
        // Further reduce if still too large
        const tinyMetadata = {
          i: metadata.invoiceId.substring(0, 10),
          a: parseInt(metadata.amount) || 0,
        };
        nftMetadata = Buffer.from(JSON.stringify(tinyMetadata));
        this.logger.log(`📏 Using tiny metadata: ${nftMetadata.length} bytes`);
      }

      // Mint the NFT
      const transaction = new TokenMintTransaction()
        .setTokenId(this.invoiceNFTTokenId)
        .addMetadata(nftMetadata)
        .setMaxTransactionFee(new Hbar(5));

      const response = await transaction.execute(this.client);
      const receipt = await response.getReceipt(this.client);

      if (receipt.status !== Status.Success) {
        throw new Error(`NFT minting failed: ${receipt.status.toString()}`);
      }

      const serialNumber = receipt.serials[0].toNumber();
      const transactionId = response.transactionId.toString();
      const hashScanUrl = this.getHashScanUrl(transactionId);

      // Submit audit trail
      await this.submitAuditTrail({
        action: 'INVOICE_NFT_MINTED',
        actor: metadata.supplier,
        invoiceId: metadata.invoiceId,
        data: {
          tokenId: this.invoiceNFTTokenId.toString(),
          serialNumber,
          transactionId,
        },
        timestamp: Date.now(),
      });

      this.logger.log(`✅ Invoice NFT minted successfully`);
      this.logger.log(`   Token ID: ${this.invoiceNFTTokenId.toString()}`);
      this.logger.log(`   Serial #: ${serialNumber}`);
      this.logger.log(`   Transaction: ${transactionId}`);
      this.logger.log(`   HashScan: ${hashScanUrl}`);

      return {
        tokenId: this.invoiceNFTTokenId.toString(),
        serialNumber,
        transactionId,
        hashScanUrl,
        metadata,
      };
    } catch (error) {
      this.logger.error('Failed to mint Invoice NFT:', error);
      throw error;
    }
  }

  /**
   * Process an investment in an invoice
   */
  async processInvestment(
    invoiceId: string,
    investor: string,
    amount: string,
    expectedReturn: string,
    maturityDate: string,
  ): Promise<InvestmentResult> {
    try {
      if (!this.investmentTokenId) {
        throw new Error('Investment token not initialized');
      }

      this.logger.log(`💰 Processing investment in invoice ${invoiceId}...`);

      // Convert amount to token units (6 decimals)
      const tokenAmount = BigInt(parseFloat(amount) * 1000000);

      // Mint investment tokens to investor
      const transaction = new TokenMintTransaction()
        .setTokenId(this.investmentTokenId)
        .setAmount(Number(tokenAmount))
        .setMaxTransactionFee(new Hbar(5));

      const response = await transaction.execute(this.client);
      const receipt = await response.getReceipt(this.client);

      if (receipt.status !== Status.Success) {
        throw new Error(`Investment token minting failed: ${receipt.status.toString()}`);
      }

      const transactionId = response.transactionId.toString();
      const hashScanUrl = this.getHashScanUrl(transactionId);

      // Transfer tokens to investor (would need investor to be associated first)
      // In production, this would require the investor to associate with the token first

      // Create investment metadata
      const metadata: InvestmentTokenMetadata = {
        invoiceId,
        investor,
        amount,
        expectedReturn,
        investedAt: Date.now(),
        maturityDate,
      };

      // Submit to HCS for audit trail
      await this.submitInvestmentRecord(metadata);

      this.logger.log(`✅ Investment processed successfully`);
      this.logger.log(`   Amount: ${amount} (${tokenAmount} units)`);
      this.logger.log(`   Transaction: ${transactionId}`);
      this.logger.log(`   HashScan: ${hashScanUrl}`);

      return {
        tokenId: this.investmentTokenId.toString(),
        amount,
        transactionId,
        hashScanUrl,
        metadata,
      };
    } catch (error) {
      this.logger.error('Failed to process investment:', error);
      throw error;
    }
  }

  /**
   * Submit audit trail to HCS
   */
  async submitAuditTrail(entry: any): Promise<string> {
    try {
      if (!this.auditTopicId) {
        throw new Error('Audit topic not initialized');
      }

      const message = JSON.stringify({
        ...entry,
        timestamp: Date.now(),
        version: '1.0.0',
      });

      const transaction = new TopicMessageSubmitTransaction()
        .setTopicId(this.auditTopicId)
        .setMessage(message)
        .setMaxTransactionFee(new Hbar(2));

      const response = await transaction.execute(this.client);
      const receipt = await response.getReceipt(this.client);

      if (receipt.status !== Status.Success) {
        throw new Error(`Audit trail submission failed: ${receipt.status.toString()}`);
      }

      return response.transactionId.toString();
    } catch (error) {
      this.logger.error('Failed to submit audit trail:', error);
      throw error;
    }
  }

  /**
   * Submit investment record to HCS
   */
  async submitInvestmentRecord(investment: InvestmentTokenMetadata): Promise<string> {
    try {
      if (!this.investmentTopicId) {
        throw new Error('Investment topic not initialized');
      }

      const message = JSON.stringify({
        type: 'INVESTMENT',
        ...investment,
        timestamp: Date.now(),
      });

      const transaction = new TopicMessageSubmitTransaction()
        .setTopicId(this.investmentTopicId)
        .setMessage(message)
        .setMaxTransactionFee(new Hbar(2));

      const response = await transaction.execute(this.client);
      const receipt = await response.getReceipt(this.client);

      if (receipt.status !== Status.Success) {
        throw new Error(`Investment record submission failed: ${receipt.status.toString()}`);
      }

      return response.transactionId.toString();
    } catch (error) {
      this.logger.error('Failed to submit investment record:', error);
      throw error;
    }
  }

  /**
   * Submit verification result to HCS
   */
  async submitVerificationResult(
    invoiceId: string,
    verificationData: any,
  ): Promise<string> {
    try {
      if (!this.verificationTopicId) {
        throw new Error('Verification topic not initialized');
      }

      const message = JSON.stringify({
        type: 'VERIFICATION_RESULT',
        invoiceId,
        ...verificationData,
        timestamp: Date.now(),
      });

      const transaction = new TopicMessageSubmitTransaction()
        .setTopicId(this.verificationTopicId)
        .setMessage(message)
        .setMaxTransactionFee(new Hbar(2));

      const response = await transaction.execute(this.client);
      const receipt = await response.getReceipt(this.client);

      if (receipt.status !== Status.Success) {
        throw new Error(`Verification submission failed: ${receipt.status.toString()}`);
      }

      const transactionId = response.transactionId.toString();
      this.logger.log(`✅ Verification submitted to HCS: ${transactionId}`);

      return transactionId;
    } catch (error) {
      this.logger.error('Failed to submit verification:', error);
      throw error;
    }
  }

  /**
   * Get all NFTs for a specific account
   */
  async getAccountNFTs(accountId: string): Promise<any[]> {
    try {
      const response = await fetch(
        `${this.mirrorNodeUrl}/api/v1/accounts/${accountId}/nfts?token.id=${this.invoiceNFTTokenId?.toString()}`,
      );
      
      if (!response.ok) {
        throw new Error(`Failed to fetch NFTs: ${response.statusText}`);
      }

      const data = await response.json();
      return data.nfts || [];
    } catch (error) {
      this.logger.error('Failed to get account NFTs:', error);
      return [];
    }
  }

  /**
   * Get NFT metadata
   */
  async getNFTMetadata(serialNumber: number): Promise<InvoiceNFTMetadata | null> {
    try {
      if (!this.invoiceNFTTokenId) {
        throw new Error('Invoice NFT token not initialized');
      }

      const nftId = new NftId(this.invoiceNFTTokenId, serialNumber);
      const query = new TokenNftInfoQuery().setNftId(nftId);
      
      const info = await query.execute(this.client);
      
      // TokenNftInfo array returned, get first element
      if (Array.isArray(info)) {
        const nftInfo = info[0];
        if (nftInfo && nftInfo.metadata) {
          const metadata = Buffer.from(nftInfo.metadata).toString();
          return JSON.parse(metadata);
        }
      } else if (info && (info as any).metadata) {
        const metadata = Buffer.from((info as any).metadata).toString();
        return JSON.parse(metadata);
      }
      
      return null;
    } catch (error) {
      this.logger.error('Failed to get NFT metadata:', error);
      return null;
    }
  }

  /**
   * Get all invoices from HCS topic
   */
  async getInvoicesFromHCS(): Promise<any[]> {
    try {
      const response = await fetch(
        `${this.mirrorNodeUrl}/api/v1/topics/${this.verificationTopicId?.toString()}/messages`,
      );
      
      if (!response.ok) {
        throw new Error(`Failed to fetch HCS messages: ${response.statusText}`);
      }

      const data = await response.json();
      const messages = data.messages || [];
      
      return messages.map((msg: any) => {
        try {
          const content = Buffer.from(msg.message, 'base64').toString();
          return JSON.parse(content);
        } catch {
          return null;
        }
      }).filter(Boolean);
    } catch (error) {
      this.logger.error('Failed to get invoices from HCS:', error);
      return [];
    }
  }

  /**
   * Associate account with tokens (needed before receiving tokens)
   */
  async associateTokens(accountId: string, privateKey: string): Promise<boolean> {
    try {
      const accountPrivateKey = PrivateKey.fromString(privateKey);
      
      const transaction = new TokenAssociateTransaction()
        .setAccountId(AccountId.fromString(accountId))
        .setTokenIds([this.invoiceNFTTokenId!, this.investmentTokenId!])
        .freezeWith(this.client);

      const signedTransaction = await transaction.sign(accountPrivateKey);
      const response = await signedTransaction.execute(this.client);
      const receipt = await response.getReceipt(this.client);

      return receipt.status === Status.Success;
    } catch (error) {
      this.logger.error('Failed to associate tokens:', error);
      return false;
    }
  }

  /**
   * Get HashScan URL for a transaction
   */
  getHashScanUrl(transactionId: string): string {
    const baseUrl = this.network === 'mainnet' 
      ? 'https://hashscan.io/mainnet'
      : `https://hashscan.io/${this.network}`;
    
    return `${baseUrl}/transaction/${transactionId}`;
  }

  /**
   * Get account balance including tokens
   */
  async getAccountBalance(accountId: string): Promise<any> {
    try {
      const balance = await new AccountBalanceQuery()
        .setAccountId(AccountId.fromString(accountId))
        .execute(this.client);

      return {
        hbars: balance.hbars.toString(),
        tokens: balance.tokens ? Object.fromEntries(balance.tokens) : {},
      };
    } catch (error) {
      this.logger.error('Failed to get account balance:', error);
      return null;
    }
  }
}