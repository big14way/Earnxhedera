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
import { FileId, TopicId } from '@hashgraph/sdk';
import * as crypto from 'crypto';

@ApiTags('hedera')
@Controller('hedera')
export class HederaController {
  private readonly logger = new Logger(HederaController.name);

  constructor(private readonly hederaService: HederaService) {}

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
  @ApiOperation({ summary: 'Submit document verification result to HCS' })
  @ApiResponse({ status: 201, description: 'Verification result submitted successfully' })
  async submitVerificationResult(
    @Param('invoiceId') invoiceId: string,
    @Body() verificationData: {
      verificationResult: any;
      verifiedBy: string;
    },
  ) {
    try {
      const transactionId = await this.hederaService.submitVerificationResult(
        invoiceId,
        verificationData.verificationResult,
        verificationData.verifiedBy,
      );
      
      return {
        success: true,
        transactionId,
        message: 'Verification result submitted to HCS',
        invoiceId,
      };
    } catch (error) {
      this.logger.error('Failed to submit verification result:', error);
      throw new BadRequestException(`Failed to submit verification: ${error.message}`);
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
}
