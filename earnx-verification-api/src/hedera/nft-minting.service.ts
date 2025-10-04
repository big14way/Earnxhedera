import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HederaService } from './hedera.service';
import { HederaBlockchainService } from './hedera-blockchain.service';
import { ethers } from 'ethers';

/**
 * NFT Minting Service
 *
 * Listens to smart contract InvoiceSubmitted events and mints real Hedera NFTs
 * This bridges the gap between EVM smart contracts and Hedera native services
 */
@Injectable()
export class NftMintingService implements OnModuleInit {
  private readonly logger = new Logger(NftMintingService.name);
  private provider: ethers.JsonRpcProvider;
  private contract: ethers.Contract;
  private nftTokenId: string | null = null;
  private isListening = false;

  // EarnX contract configuration
  private readonly CONTRACT_ADDRESS = '0x8383ECdE0b48F0b6bbF01e5a18B60965daA4FE9f';

  // InvoiceSubmitted event signature
  private readonly EVENT_ABI = [
    'event InvoiceSubmitted(uint256 indexed invoiceId, address indexed supplier, uint256 amount, string commodity, string country, uint256 apr, uint256 expectedReturn, uint256 dueDate, int64 nftSerial)'
  ];

  // Full contract ABI (just the parts we need)
  private readonly CONTRACT_ABI = [
    ...this.EVENT_ABI,
    'function getInvoice(uint256 invoiceId) view returns (tuple(uint256 id, address supplier, uint256 amount, string commodity, string country, uint256 apr, uint256 expectedReturn, uint256 dueDate, uint8 status, uint256 amountInvested, uint256 createdAt, int64 tokenId))',
  ];

  constructor(
    private readonly hederaService: HederaService,
    private readonly blockchainService: HederaBlockchainService,
    private readonly configService: ConfigService,
  ) {}

  async onModuleInit() {
    this.logger.log('🚀 Initializing NFT Minting Service...');

    try {
      // Initialize provider
      const rpcUrl = this.configService.get<string>('HEDERA_RPC_URL', 'https://testnet.hashio.io/api');
      this.provider = new ethers.JsonRpcProvider(rpcUrl);

      // Initialize contract
      this.contract = new ethers.Contract(
        this.CONTRACT_ADDRESS,
        this.CONTRACT_ABI,
        this.provider
      );

      // Check if we should auto-start listening
      const autoStart = this.configService.get<boolean>('NFT_AUTO_MINT', true);

      if (autoStart) {
        // Initialize NFT token (or get existing one)
        await this.initializeNFTToken();

        // Start listening for events
        await this.startListening();
      } else {
        this.logger.warn('⏸️  Auto-minting disabled. Call startListening() manually.');
      }
    } catch (error) {
      this.logger.error('❌ Failed to initialize NFT Minting Service:', error);
      // Don't throw - allow the app to continue without NFT minting
    }
  }

  /**
   * Initialize or get existing NFT token ID
   */
  private async initializeNFTToken(): Promise<void> {
    try {
      // Check if token ID is stored in config/database
      const existingTokenId = this.configService.get<string>('HEDERA_NFT_TOKEN_ID');

      if (existingTokenId) {
        this.nftTokenId = existingTokenId;
        this.logger.log(`✅ Using existing NFT token: ${this.nftTokenId}`);
        this.logger.log(`🔍 View on HashScan: https://hashscan.io/testnet/token/${this.nftTokenId}`);
        return;
      }

      // Create new NFT token
      this.logger.log('📦 Creating new HTS NFT token for EarnX invoices...');

      const tokenId = await this.hederaService.createInvoiceNFTToken({
        invoiceNumber: 'EARNX-COLLECTION',
        invoiceId: 'collection',
        amount: 0,
        commodity: 'EarnX Invoice Collection',
        supplierCountry: 'Global',
        buyerCountry: 'Global',
      });

      this.nftTokenId = tokenId;
      this.logger.log(`✅ NFT Token created: ${this.nftTokenId}`);
      this.logger.log(`🔍 View on HashScan: https://hashscan.io/testnet/token/${this.nftTokenId}`);
      this.logger.log(`💡 Save this token ID in your .env: HEDERA_NFT_TOKEN_ID=${this.nftTokenId}`);

    } catch (error) {
      this.logger.error('❌ Failed to initialize NFT token:', error);
      throw error;
    }
  }

  /**
   * Start listening for InvoiceSubmitted events
   */
  async startListening(): Promise<void> {
    if (this.isListening) {
      this.logger.warn('⚠️  Already listening for events');
      return;
    }

    if (!this.nftTokenId) {
      this.logger.error('❌ Cannot start listening - no NFT token ID');
      return;
    }

    try {
      this.logger.log('👂 Starting to listen for InvoiceSubmitted events...');
      this.logger.log(`📋 Contract: ${this.CONTRACT_ADDRESS}`);
      this.logger.log(`🎨 NFT Token: ${this.nftTokenId}`);

      // Listen for new InvoiceSubmitted events
      this.contract.on('InvoiceSubmitted', async (
        invoiceId,
        supplier,
        amount,
        commodity,
        country,
        apr,
        expectedReturn,
        dueDate,
        nftSerial,
        event
      ) => {
        await this.handleInvoiceSubmitted({
          invoiceId: invoiceId.toString(),
          supplier,
          amount: amount.toString(),
          commodity,
          country,
          apr: apr.toString(),
          expectedReturn: expectedReturn.toString(),
          dueDate: dueDate.toString(),
          nftSerial: nftSerial.toString(),
          transactionHash: event.log.transactionHash,
          blockNumber: event.log.blockNumber,
        });
      });

      // Also fetch and process historical events (last 1000 blocks)
      await this.processHistoricalEvents();

      this.isListening = true;
      this.logger.log('✅ Now listening for invoice submissions!');

    } catch (error) {
      this.logger.error('❌ Failed to start listening:', error);
      throw error;
    }
  }

  /**
   * Process historical events (for invoices submitted before service started)
   */
  private async processHistoricalEvents(): Promise<void> {
    try {
      this.logger.log('📜 Fetching historical InvoiceSubmitted events...');

      const currentBlock = await this.provider.getBlockNumber();
      const fromBlock = Math.max(0, currentBlock - 1000); // Last ~1000 blocks (~50 minutes on Hedera)

      const filter = this.contract.filters.InvoiceSubmitted();
      const events = await this.contract.queryFilter(filter, fromBlock, currentBlock);

      this.logger.log(`📊 Found ${events.length} historical invoice(s)`);

      for (const event of events) {
        // Type guard to ensure we have an EventLog with args
        if (!('args' in event)) continue;

        const args: any = event.args;
        await this.handleInvoiceSubmitted({
          invoiceId: args.invoiceId.toString(),
          supplier: args.supplier,
          amount: args.amount.toString(),
          commodity: args.commodity,
          country: args.country,
          apr: args.apr.toString(),
          expectedReturn: args.expectedReturn.toString(),
          dueDate: args.dueDate.toString(),
          nftSerial: args.nftSerial.toString(),
          transactionHash: event.transactionHash,
          blockNumber: event.blockNumber,
        });
      }

    } catch (error) {
      this.logger.error('⚠️  Failed to process historical events:', error.message);
      // Don't throw - this is not critical
    }
  }

  /**
   * Handle InvoiceSubmitted event and mint NFT
   */
  private async handleInvoiceSubmitted(eventData: any): Promise<void> {
    try {
      this.logger.log(`\n${'='.repeat(60)}`);
      this.logger.log(`🎯 New Invoice Submitted - ID: ${eventData.invoiceId}`);
      this.logger.log(`${'='.repeat(60)}`);
      this.logger.log(`📋 Details:`);
      this.logger.log(`   Supplier: ${eventData.supplier}`);
      this.logger.log(`   Amount: ${ethers.formatUnits(eventData.amount, 6)} USDC`);
      this.logger.log(`   Commodity: ${eventData.commodity}`);
      this.logger.log(`   Country: ${eventData.country}`);
      this.logger.log(`   APR: ${Number(eventData.apr) / 100}%`);
      this.logger.log(`   Tx Hash: ${eventData.transactionHash}`);
      this.logger.log(`   Block: ${eventData.blockNumber}`);

      // Check if NFT was already minted by the contract (mock mode)
      if (eventData.nftSerial !== '0') {
        this.logger.log(`⚠️  Invoice already has NFT serial: ${eventData.nftSerial}`);
        this.logger.log(`   Skipping Hedera NFT minting (contract used mock HTS)`);
        return;
      }

      // Fetch full invoice data from contract
      this.logger.log(`🔍 Fetching full invoice data from contract...`);
      const invoice = await this.contract.getInvoice(eventData.invoiceId);

      // Mint NFT on Hedera
      this.logger.log(`🎨 Minting real Hedera NFT...`);
      const mintResult = await this.hederaService.mintInvoiceNFT(this.nftTokenId!, {
        invoiceId: eventData.invoiceId,
        invoiceNumber: `INV-${eventData.invoiceId}`,
        amount: ethers.formatUnits(eventData.amount, 6),
        commodity: eventData.commodity,
        supplierCountry: eventData.country,
        buyerCountry: eventData.country,
        riskScore: 'A',
        verificationId: `contract-${eventData.transactionHash.slice(0, 10)}`,
        exporterCountry: eventData.country,
        importerCountry: eventData.country,
      });

      this.logger.log(`✅ NFT Minted Successfully!`);
      this.logger.log(`   Token: ${this.nftTokenId}`);
      this.logger.log(`   Serial: ${mintResult.serialNumber}`);
      this.logger.log(`   Transaction: ${mintResult.transactionId}`);
      this.logger.log(`   🔍 View NFT: https://hashscan.io/testnet/token/${this.nftTokenId}/${mintResult.serialNumber}`);
      this.logger.log(`${'='.repeat(60)}\n`);

      // TODO: Store mapping in database
      // invoiceId -> { hederaNFTToken, hederaNFTSerial, hederaTxId }

    } catch (error) {
      this.logger.error(`❌ Failed to mint NFT for invoice ${eventData.invoiceId}:`, error);
      // Don't throw - we don't want to stop the listener
    }
  }

  /**
   * Stop listening for events
   */
  async stopListening(): Promise<void> {
    if (!this.isListening) {
      return;
    }

    try {
      this.contract.removeAllListeners('InvoiceSubmitted');
      this.isListening = false;
      this.logger.log('⏸️  Stopped listening for events');
    } catch (error) {
      this.logger.error('❌ Failed to stop listening:', error);
    }
  }

  /**
   * Get current NFT token ID
   */
  getNFTTokenId(): string | null {
    return this.nftTokenId;
  }

  /**
   * Get service status
   */
  getStatus() {
    return {
      isListening: this.isListening,
      nftTokenId: this.nftTokenId,
      contractAddress: this.CONTRACT_ADDRESS,
      nftTokenUrl: this.nftTokenId
        ? `https://hashscan.io/testnet/token/${this.nftTokenId}`
        : null,
    };
  }
}
