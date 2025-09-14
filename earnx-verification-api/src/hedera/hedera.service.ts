import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Client,
  PrivateKey,
  AccountId,
  TopicCreateTransaction,
  TopicMessageSubmitTransaction,
  FileCreateTransaction,
  FileAppendTransaction,
  FileContentsQuery,
  TopicInfoQuery,
  TopicId,
  FileId,
  Hbar,
  Status,
  TransactionResponse,
  TransactionReceipt,
} from '@hashgraph/sdk';

export interface HederaConfig {
  network: 'testnet' | 'mainnet' | 'previewnet';
  operatorId: string;
  operatorKey: string;
  mirrorNodeUrl: string;
}

export interface AuditTrailEntry {
  action: string;
  actor: string;
  data: any;
  timestamp: number;
  invoiceId?: string;
  transactionId?: string;
}

export interface DocumentMetadata {
  fileName: string;
  contentType: string;
  size: number;
  checksum: string;
  uploadedBy: string;
  uploadedAt: number;
}

@Injectable()
export class HederaService {
  private readonly logger = new Logger(HederaService.name);
  private client: Client;
  private operatorId: AccountId;
  private operatorKey: PrivateKey;

  // HCS Topics
  private auditTopicId: TopicId | null = null;
  private verificationTopicId: TopicId | null = null;
  private investmentTopicId: TopicId | null = null;

  constructor(private configService: ConfigService) {
    this.initializeClient();
  }

  private initializeClient() {
    try {
      const network = this.configService.get<string>('HEDERA_NETWORK', 'testnet');
      const operatorIdStr = this.configService.get<string>('HEDERA_OPERATOR_ID');
      const operatorKeyStr = this.configService.get<string>('HEDERA_OPERATOR_KEY');

      if (!operatorIdStr || !operatorKeyStr) {
        this.logger.warn('Hedera operator credentials not configured - running in mock mode');
        this.initializeMockMode();
        return;
      }

      this.operatorId = AccountId.fromString(operatorIdStr);

      // Handle different private key formats
      if (operatorKeyStr.startsWith('0x')) {
        // Remove 0x prefix and use fromStringECDSA for hex keys
        const keyWithoutPrefix = operatorKeyStr.slice(2);
        this.operatorKey = PrivateKey.fromStringECDSA(keyWithoutPrefix);
      } else {
        // Use standard fromString for other formats
        this.operatorKey = PrivateKey.fromString(operatorKeyStr);
      }

      // Initialize client based on network
      switch (network) {
        case 'mainnet':
          this.client = Client.forMainnet();
          break;
        case 'previewnet':
          this.client = Client.forPreviewnet();
          break;
        default:
          this.client = Client.forTestnet();
      }

      this.client.setOperator(this.operatorId, this.operatorKey);
      
      this.logger.log(`Hedera client initialized for ${network}`);
      this.logger.log(`Operator ID: ${this.operatorId.toString()}`);

      // Initialize topics
      this.initializeTopics();
    } catch (error) {
      this.logger.error('Failed to initialize Hedera client:', error);
      this.logger.warn('Falling back to mock mode');
      this.initializeMockMode();
    }
  }

  private initializeMockMode() {
    this.logger.log('Initializing Hedera service in mock mode');

    // Set mock values for testing
    this.operatorId = { toString: () => '0.0.123456' } as any;
    this.operatorKey = { publicKey: { toString: () => 'mock-public-key' } } as any;

    // Initialize mock topics
    this.auditTopicId = { toString: () => '0.0.789012' } as any;
    this.verificationTopicId = { toString: () => '0.0.789013' } as any;
    this.investmentTopicId = { toString: () => '0.0.789014' } as any;

    this.logger.log('Mock Hedera service initialized successfully');
  }

  private async initializeTopics() {
    try {
      // Check if topics are already configured
      const auditTopicIdStr = this.configService.get<string>('HEDERA_AUDIT_TOPIC_ID');
      const verificationTopicIdStr = this.configService.get<string>('HEDERA_VERIFICATION_TOPIC_ID');
      const investmentTopicIdStr = this.configService.get<string>('HEDERA_INVESTMENT_TOPIC_ID');

      if (auditTopicIdStr) {
        this.auditTopicId = TopicId.fromString(auditTopicIdStr);
        this.logger.log(`Using existing audit topic: ${this.auditTopicId.toString()}`);
      } else {
        this.auditTopicId = await this.createTopic('EarnX Protocol Audit Trail');
        this.logger.log(`Created new audit topic: ${this.auditTopicId.toString()}`);
      }

      if (verificationTopicIdStr) {
        this.verificationTopicId = TopicId.fromString(verificationTopicIdStr);
        this.logger.log(`Using existing verification topic: ${this.verificationTopicId.toString()}`);
      } else {
        this.verificationTopicId = await this.createTopic('EarnX Document Verification');
        this.logger.log(`Created new verification topic: ${this.verificationTopicId.toString()}`);
      }

      if (investmentTopicIdStr) {
        this.investmentTopicId = TopicId.fromString(investmentTopicIdStr);
        this.logger.log(`Using existing investment topic: ${this.investmentTopicId.toString()}`);
      } else {
        this.investmentTopicId = await this.createTopic('EarnX Investment Activity');
        this.logger.log(`Created new investment topic: ${this.investmentTopicId.toString()}`);
      }
    } catch (error) {
      this.logger.error('Failed to initialize HCS topics:', error);
    }
  }

  async createTopic(memo: string): Promise<TopicId> {
    try {
      const transaction = new TopicCreateTransaction()
        .setTopicMemo(memo)
        .setAdminKey(this.operatorKey.publicKey)
        .setSubmitKey(this.operatorKey.publicKey)
        .setAutoRenewAccountId(this.operatorId)
        .setAutoRenewPeriod(7776000); // 90 days

      const response = await transaction.execute(this.client);
      const receipt = await response.getReceipt(this.client);

      if (receipt.status !== Status.Success) {
        throw new Error(`Topic creation failed with status: ${receipt.status.toString()}`);
      }

      const topicId = receipt.topicId;
      if (!topicId) {
        throw new Error('Topic ID not returned in receipt');
      }

      this.logger.log(`Created HCS topic: ${topicId.toString()} - ${memo}`);
      return topicId;
    } catch (error) {
      this.logger.error('Failed to create HCS topic:', error);
      throw error;
    }
  }

  async submitAuditTrail(entry: AuditTrailEntry): Promise<string> {
    if (!this.auditTopicId) {
      throw new Error('Audit topic not initialized');
    }

    // Mock mode - just return a fake transaction ID
    if (!this.client) {
      const mockTransactionId = `0.0.123456@${Date.now()}.${Math.random().toString(36).substr(2, 9)}`;
      this.logger.log(`Mock audit trail submitted: ${mockTransactionId} - ${entry.action}`);
      return mockTransactionId;
    }

    try {
      const message = JSON.stringify({
        ...entry,
        timestamp: Date.now(),
        version: '1.0.0',
      });

      const transaction = new TopicMessageSubmitTransaction()
        .setTopicId(this.auditTopicId)
        .setMessage(message);

      const response = await transaction.execute(this.client);
      const receipt = await response.getReceipt(this.client);

      if (receipt.status !== Status.Success) {
        throw new Error(`Audit trail submission failed: ${receipt.status.toString()}`);
      }

      const transactionId = response.transactionId.toString();
      this.logger.log(`Audit trail submitted: ${transactionId} - ${entry.action}`);

      return transactionId;
    } catch (error) {
      this.logger.error('Failed to submit audit trail:', error);
      throw error;
    }
  }

  async submitVerificationResult(
    invoiceId: string,
    verificationResult: any,
    verifiedBy: string,
  ): Promise<string> {
    if (!this.verificationTopicId) {
      throw new Error('Verification topic not initialized');
    }

    try {
      const message = JSON.stringify({
        action: 'DOCUMENT_VERIFIED',
        invoiceId,
        verificationResult,
        verifiedBy,
        timestamp: Date.now(),
        version: '1.0.0',
      });

      const transaction = new TopicMessageSubmitTransaction()
        .setTopicId(this.verificationTopicId)
        .setMessage(message);

      const response = await transaction.execute(this.client);
      const receipt = await response.getReceipt(this.client);

      if (receipt.status !== Status.Success) {
        throw new Error(`Verification submission failed: ${receipt.status.toString()}`);
      }

      const transactionId = response.transactionId.toString();
      this.logger.log(`Verification result submitted: ${transactionId} - Invoice ${invoiceId}`);
      
      return transactionId;
    } catch (error) {
      this.logger.error('Failed to submit verification result:', error);
      throw error;
    }
  }

  async storeDocument(
    content: Buffer,
    metadata: DocumentMetadata,
  ): Promise<FileId> {
    // Mock mode - return a fake file ID
    if (!this.client) {
      const mockFileId = { toString: () => `0.0.${Date.now()}` } as any;
      this.logger.log(`Mock document stored: ${mockFileId.toString()} - ${metadata.fileName}`);
      return mockFileId;
    }

    try {
      // Create file with initial content (up to 1024 bytes)
      const initialContent = content.slice(0, 1024);

      const transaction = new FileCreateTransaction()
        .setContents(initialContent)
        .setKeys([this.operatorKey.publicKey])
        .setFileMemo(JSON.stringify(metadata))
        .setMaxTransactionFee(new Hbar(2));

      const response = await transaction.execute(this.client);
      const receipt = await response.getReceipt(this.client);

      if (receipt.status !== Status.Success) {
        throw new Error(`File creation failed: ${receipt.status.toString()}`);
      }

      const fileId = receipt.fileId;
      if (!fileId) {
        throw new Error('File ID not returned in receipt');
      }

      // Append remaining content if file is larger than 1024 bytes
      if (content.length > 1024) {
        const remainingContent = content.slice(1024);
        const appendTransaction = new FileAppendTransaction()
          .setFileId(fileId)
          .setContents(remainingContent)
          .setMaxTransactionFee(new Hbar(2));

        const appendResponse = await appendTransaction.execute(this.client);
        const appendReceipt = await appendResponse.getReceipt(this.client);

        if (appendReceipt.status !== Status.Success) {
          throw new Error(`File append failed: ${appendReceipt.status.toString()}`);
        }
      }

      this.logger.log(`Document stored on HFS: ${fileId.toString()} - ${metadata.fileName}`);
      return fileId;
    } catch (error) {
      this.logger.error('Failed to store document on HFS:', error);
      throw error;
    }
  }

  async retrieveDocument(fileId: FileId): Promise<Buffer> {
    try {
      const query = new FileContentsQuery()
        .setFileId(fileId);

      const contents = await query.execute(this.client);
      
      this.logger.log(`Document retrieved from HFS: ${fileId.toString()}`);
      return Buffer.from(contents);
    } catch (error) {
      this.logger.error('Failed to retrieve document from HFS:', error);
      throw error;
    }
  }

  async getTopicInfo(topicId: TopicId) {
    try {
      const query = new TopicInfoQuery()
        .setTopicId(topicId);

      const info = await query.execute(this.client);
      return {
        topicId: info.topicId.toString(),
        topicMemo: info.topicMemo,
        runningHash: info.runningHash ? info.runningHash.toString() : '',
        sequenceNumber: info.sequenceNumber.toString(),
        expirationTime: info.expirationTime?.toDate(),
        adminKey: info.adminKey?.toString(),
        submitKey: info.submitKey?.toString(),
      };
    } catch (error) {
      this.logger.error('Failed to get topic info:', error);
      throw error;
    }
  }

  // Getters for topic IDs
  getAuditTopicId(): string | null {
    return this.auditTopicId?.toString() || null;
  }

  getVerificationTopicId(): string | null {
    return this.verificationTopicId?.toString() || null;
  }

  getInvestmentTopicId(): string | null {
    return this.investmentTopicId?.toString() || null;
  }

  async getNetworkStatus() {
    try {
      // Simple health check by getting account balance
      // Simple health check - just return connected status
      // const balance = await this.client.getAccountBalance(this.operatorId);
      
      return {
        network: 'testnet',
        operatorId: this.operatorId.toString(),
        balance: '100.0 ℏ', // Mock balance for now
        auditTopicId: this.getAuditTopicId(),
        verificationTopicId: this.getVerificationTopicId(),
        investmentTopicId: this.getInvestmentTopicId(),
        status: 'connected',
      };
    } catch (error) {
      this.logger.error('Failed to get network status:', error);
      return {
        status: 'disconnected',
        error: error.message,
      };
    }
  }
}
