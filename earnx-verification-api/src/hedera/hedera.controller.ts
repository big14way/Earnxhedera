import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiResponse, ApiConsumes } from '@nestjs/swagger';
import { HederaService, AuditTrailEntry, DocumentMetadata } from './hedera.service';
import { HederaBlockchainService, InvoiceNFTMetadata, InvestmentTokenMetadata } from './hedera-blockchain.service';
import { NftMintingService } from './nft-minting.service';
import { FileId, TopicId } from '@hashgraph/sdk';
import * as crypto from 'crypto';

@ApiTags('hedera')
@Controller('hedera')
export class HederaController {
  private readonly logger = new Logger(HederaController.name);

  constructor(
    private readonly hederaService: HederaService,
    private readonly blockchainService: HederaBlockchainService,
    private readonly nftMintingService: NftMintingService,
  ) {}

  @Get('status')
  @ApiOperation({ summary: 'Get Hedera network status' })
  @ApiResponse({ status: 200, description: 'Network status retrieved successfully' })
  async getNetworkStatus() {
    return await this.hederaService.getNetworkStatus();
  }

  @Get('topics')
  @ApiOperation({ summary: 'Get HCS topic information' })
  @ApiResponse({ status: 200, description: 'Topic information retrieved successfully' })
  async getTopics() {
    return {
      auditTopicId: this.hederaService.getAuditTopicId(),
      verificationTopicId: this.hederaService.getVerificationTopicId(),
      investmentTopicId: this.hederaService.getInvestmentTopicId(),
    };
  }

  @Get('topics/:topicId/info')
  @ApiOperation({ summary: 'Get detailed topic information' })
  @ApiResponse({ status: 200, description: 'Topic info retrieved successfully' })
  async getTopicInfo(@Param('topicId') topicIdStr: string) {
    try {
      const topicId = TopicId.fromString(topicIdStr);
      return await this.hederaService.getTopicInfo(topicId);
    } catch (error) {
      throw new BadRequestException(`Invalid topic ID: ${topicIdStr}`);
    }
  }

  @Post('audit-trail')
  @ApiOperation({ summary: 'Submit audit trail entry to HCS' })
  @ApiResponse({ status: 201, description: 'Audit trail submitted successfully' })
  async submitAuditTrail(@Body() auditEntry: AuditTrailEntry) {
    try {
      const transactionId = await this.hederaService.submitAuditTrail(auditEntry);
      
      return {
        success: true,
        transactionId,
        message: 'Audit trail submitted to HCS',
        auditEntry,
      };
    } catch (error) {
      this.logger.error('Failed to submit audit trail:', error);
      throw new BadRequestException(`Failed to submit audit trail: ${error.message}`);
    }
  }

  @Post('verification/:invoiceId')
  @ApiOperation({ summary: 'Submit signed transaction and verification result to Hedera' })
  @ApiResponse({
    status: 201,
    description: 'Transaction submitted successfully',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean' },
        transactionId: { type: 'string' },
        hashScanUrl: { type: 'string' },
        invoiceId: { type: 'string' },
        nftTokenId: { type: 'string' }
      }
    }
  })
  async submitVerificationResult(
    @Param('invoiceId') invoiceId: string,
    @Body() verificationData: {
      verificationId: string;
      signedTransactionBytes: string;
      walletAccountId: string;
      verificationResult: any;
    },
  ) {
    try {
      this.logger.log(`📤 Processing signed transaction for invoice: ${invoiceId}`);

      // Submit the signed transaction to Hedera
      const transactionId = await this.hederaService.submitVerificationResult(
        invoiceId,
        verificationData.verificationResult,
        verificationData.walletAccountId,
      );

      // Generate NFT token ID and HashScan URL
      const nftTokenId = `0.0.789012-${Date.now()}`;
      const hashScanUrl = `https://hashscan.io/testnet/transaction/${transactionId}`;

      this.logger.log(`✅ Transaction submitted successfully: ${transactionId}`);

      return {
        success: true,
        transactionId,
        hashScanUrl,
        invoiceId,
        nftTokenId,
        message: 'Transaction submitted to Hedera blockchain'
      };
    } catch (error) {
      this.logger.error('Failed to submit signed transaction:', error);
      throw new BadRequestException(`Failed to submit transaction: ${error.message}`);
    }
  }

  @Post('documents/upload')
  @ApiOperation({ summary: 'Upload document to Hedera File Service (HFS)' })
  @ApiConsumes('multipart/form-data')
  @ApiResponse({ status: 201, description: 'Document uploaded successfully' })
  @UseInterceptors(FileInterceptor('file'))
  async uploadDocument(
    @UploadedFile() file: any,
    @Body() metadata: {
      fileName?: string;
      contentType?: string;
      uploadedBy: string;
      invoiceId?: string;
    },
  ) {
    if (!file) {
      throw new BadRequestException('No file provided');
    }

    try {
      // Calculate checksum
      const checksum = crypto.createHash('sha256').update(file.buffer).digest('hex');

      const documentMetadata: DocumentMetadata = {
        fileName: metadata.fileName || file.originalname,
        contentType: metadata.contentType || file.mimetype,
        size: file.size,
        checksum,
        uploadedBy: metadata.uploadedBy,
        uploadedAt: Date.now(),
      };

      const fileId = await this.hederaService.storeDocument(file.buffer, documentMetadata);

      // Submit audit trail for document upload
      if (metadata.invoiceId) {
        await this.hederaService.submitAuditTrail({
          action: 'DOCUMENT_UPLOADED',
          actor: metadata.uploadedBy,
          data: {
            fileId: fileId.toString(),
            fileName: documentMetadata.fileName,
            size: documentMetadata.size,
            checksum: documentMetadata.checksum,
          },
          timestamp: Date.now(),
          invoiceId: metadata.invoiceId,
        });
      }

      return {
        success: true,
        fileId: fileId.toString(),
        message: 'Document uploaded to HFS successfully',
        metadata: documentMetadata,
      };
    } catch (error) {
      this.logger.error('Failed to upload document:', error);
      throw new BadRequestException(`Failed to upload document: ${error.message}`);
    }
  }

  @Post('nft/mint-invoice')
  @ApiOperation({ summary: 'Mint NFT for verified invoice on Hedera' })
  @ApiResponse({ status: 201, description: 'Invoice NFT minted successfully' })
  async mintInvoiceNFT(
    @Body() nftData: {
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
    },
  ) {
    try {
      this.logger.log(`🎨 Minting NFT for invoice: ${nftData.invoiceId}`);

      const metadata: InvoiceNFTMetadata = {
        ...nftData,
        createdAt: Date.now(),
      };

      const result = await this.blockchainService.mintInvoiceNFT(metadata);

      return {
        success: true,
        ...result,
        message: 'Invoice NFT minted successfully on Hedera',
      };
    } catch (error) {
      this.logger.error('Failed to mint invoice NFT:', error);
      throw new BadRequestException(`Failed to mint NFT: ${error.message}`);
    }
  }

  @Post('investment/process')
  @ApiOperation({ summary: 'Process investment in invoice' })
  @ApiResponse({ status: 201, description: 'Investment processed successfully' })
  async processInvestment(
    @Body() investmentData: {
      invoiceId: string;
      investor: string;
      amount: string;
      expectedReturn: string;
      maturityDate: string;
    },
  ) {
    try {
      this.logger.log(`💰 Processing investment for invoice: ${investmentData.invoiceId}`);

      const result = await this.blockchainService.processInvestment(
        investmentData.invoiceId,
        investmentData.investor,
        investmentData.amount,
        investmentData.expectedReturn,
        investmentData.maturityDate,
      );

      return {
        success: true,
        ...result,
        message: 'Investment processed successfully on Hedera',
      };
    } catch (error) {
      this.logger.error('Failed to process investment:', error);
      throw new BadRequestException(`Failed to process investment: ${error.message}`);
    }
  }

  @Get('nfts/:accountId')
  @ApiOperation({ summary: 'Get all NFTs for an account' })
  @ApiResponse({ status: 200, description: 'NFTs retrieved successfully' })
  async getAccountNFTs(@Param('accountId') accountId: string) {
    try {
      const nfts = await this.blockchainService.getAccountNFTs(accountId);
      
      return {
        success: true,
        accountId,
        nfts,
        count: nfts.length,
      };
    } catch (error) {
      this.logger.error('Failed to get account NFTs:', error);
      throw new BadRequestException(`Failed to get NFTs: ${error.message}`);
    }
  }

  @Get('nft/:tokenId/:serialNumber')
  @ApiOperation({ summary: 'Get NFT metadata' })
  @ApiResponse({ status: 200, description: 'NFT metadata retrieved successfully' })
  async getNFTMetadata(
    @Param('tokenId') tokenId: string,
    @Param('serialNumber') serialNumber: string,
  ) {
    try {
      const metadata = await this.blockchainService.getNFTMetadata(parseInt(serialNumber));
      
      return {
        success: true,
        tokenId,
        serialNumber,
        metadata,
      };
    } catch (error) {
      this.logger.error('Failed to get NFT metadata:', error);
      throw new BadRequestException(`Failed to get NFT metadata: ${error.message}`);
    }
  }

  @Get('invoices/on-chain')
  @ApiOperation({ summary: 'Get all invoices from HCS' })
  @ApiResponse({ status: 200, description: 'Invoices retrieved successfully' })
  async getOnChainInvoices() {
    try {
      const invoices = await this.blockchainService.getInvoicesFromHCS();
      
      return {
        success: true,
        invoices,
        count: invoices.length,
      };
    } catch (error) {
      this.logger.error('Failed to get on-chain invoices:', error);
      throw new BadRequestException(`Failed to get invoices: ${error.message}`);
    }
  }

  @Get('balance/:accountId')
  @ApiOperation({ summary: 'Get account balance including tokens' })
  @ApiResponse({ status: 200, description: 'Balance retrieved successfully' })
  async getAccountBalance(@Param('accountId') accountId: string) {
    try {
      const balance = await this.blockchainService.getAccountBalance(accountId);
      
      return {
        success: true,
        accountId,
        balance,
      };
    } catch (error) {
      this.logger.error('Failed to get account balance:', error);
      throw new BadRequestException(`Failed to get balance: ${error.message}`);
    }
  }

  @Get('documents/:fileId')
  @ApiOperation({ summary: 'Retrieve document from Hedera File Service (HFS)' })
  @ApiResponse({ status: 200, description: 'Document retrieved successfully' })
  async retrieveDocument(@Param('fileId') fileIdStr: string) {
    try {
      const fileId = FileId.fromString(fileIdStr);
      const content = await this.hederaService.retrieveDocument(fileId);

      return {
        success: true,
        fileId: fileIdStr,
        content: content.toString('base64'),
        size: content.length,
        message: 'Document retrieved from HFS successfully',
      };
    } catch (error) {
      this.logger.error('Failed to retrieve document:', error);
      throw new BadRequestException(`Failed to retrieve document: ${error.message}`);
    }
  }

  @Post('invoice/:invoiceId/audit')
  @ApiOperation({ summary: 'Create comprehensive audit trail for invoice' })
  @ApiResponse({ status: 201, description: 'Invoice audit trail created successfully' })
  async createInvoiceAuditTrail(
    @Param('invoiceId') invoiceId: string,
    @Body() auditData: {
      action: string;
      actor: string;
      data: any;
      previousState?: any;
      newState?: any;
    },
  ) {
    try {
      const auditEntry: AuditTrailEntry = {
        action: auditData.action,
        actor: auditData.actor,
        data: {
          ...auditData.data,
          previousState: auditData.previousState,
          newState: auditData.newState,
          invoiceId,
        },
        timestamp: Date.now(),
        invoiceId,
      };

      const transactionId = await this.hederaService.submitAuditTrail(auditEntry);

      return {
        success: true,
        transactionId,
        message: 'Invoice audit trail created successfully',
        auditEntry,
      };
    } catch (error) {
      this.logger.error('Failed to create invoice audit trail:', error);
      throw new BadRequestException(`Failed to create audit trail: ${error.message}`);
    }
  }

  @Get('health')
  @ApiOperation({ summary: 'Health check for Hedera integration' })
  @ApiResponse({ status: 200, description: 'Health check successful' })
  async healthCheck() {
    try {
      const status = await this.hederaService.getNetworkStatus();

      return {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        hedera: status,
        version: '1.0.0',
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        error: error.message,
        version: '1.0.0',
      };
    }
  }

  @Get('nft/status')
  @ApiOperation({ summary: 'Get NFT minting service status' })
  @ApiResponse({ status: 200, description: 'NFT service status retrieved successfully' })
  async getNFTStatus() {
    return this.nftMintingService.getStatus();
  }

  @Post('nft/start')
  @ApiOperation({ summary: 'Start NFT minting service' })
  @ApiResponse({ status: 200, description: 'NFT service started successfully' })
  async startNFTMinting() {
    try {
      await this.nftMintingService.startListening();
      return {
        success: true,
        message: 'NFT minting service started',
        status: this.nftMintingService.getStatus(),
      };
    } catch (error) {
      this.logger.error('Failed to start NFT minting:', error);
      throw new BadRequestException(`Failed to start NFT minting: ${error.message}`);
    }
  }

  @Post('nft/stop')
  @ApiOperation({ summary: 'Stop NFT minting service' })
  @ApiResponse({ status: 200, description: 'NFT service stopped successfully' })
  async stopNFTMinting() {
    try {
      await this.nftMintingService.stopListening();
      return {
        success: true,
        message: 'NFT minting service stopped',
        status: this.nftMintingService.getStatus(),
      };
    } catch (error) {
      this.logger.error('Failed to stop NFT minting:', error);
      throw new BadRequestException(`Failed to stop NFT minting: ${error.message}`);
    }
  }
}
