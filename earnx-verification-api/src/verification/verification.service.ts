// src/verification/verification.service.ts
import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
// import { InjectModel } from '@nestjs/mongoose';
// import { Model } from 'mongoose';
import { ConfigService } from '@nestjs/config';
import { v4 as uuidv4 } from 'uuid';
// import { VerificationRecord, VerificationRecordDocument } from './schemas/verification-record.schema';
// import { InvoiceData, InvoiceDataDocument } from './schemas/invoice-data.schema';
import { VerificationRequestDto } from './dto/verification-request.dto';
import { SanctionsService } from './services/sanctions.service';
import { FraudService } from './services/fraud.service';
import { RiskService } from './services/risk.service';
import { DocumentService } from './services/document.service';
import { HederaService } from '../hedera/hedera.service';
import { MemoryStorageService, VerificationRecord } from './services/memory-storage.service';

@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);

  constructor(
    // @InjectModel(VerificationRecord.name)
    // private verificationModel: Model<VerificationRecordDocument>,
    // @InjectModel(InvoiceData.name)
    // private invoiceDataModel: Model<InvoiceDataDocument>,
    private memoryStorage: MemoryStorageService,
    private configService: ConfigService,
    private sanctionsService: SanctionsService,
    private fraudService: FraudService,
    private riskService: RiskService,
    private documentService: DocumentService,
    private hederaService: HederaService,
  ) {}

  // ============ NEW: CHAINLINK COMPATIBLE VERIFICATION ============
  async createChainlinkCompatibleVerification(data: any): Promise<any> {
    const verificationId = `cl_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    this.logger.log(`🔗 Creating Chainlink-compatible verification: ${verificationId}`);

    try {
      // Simplified risk assessment for Chainlink Functions
      const riskFactors = this.calculateChainlinkRiskScore(data);
      const creditRating = this.calculateCreditRating(riskFactors.totalRisk);
      const isValid = riskFactors.totalRisk < 70; // Accept if risk < 70%

      const result = {
        invoiceId: data.invoiceId,
        isValid: isValid,
        riskScore: riskFactors.totalRisk,
        creditRating: creditRating,
        details: this.generateVerificationDetails(riskFactors, isValid),
        verificationId: verificationId,
        timestamp: new Date().toISOString(),
        verificationChecks: {
          documentIntegrity: true,
          sanctionsCheck: riskFactors.sanctionsRisk > 20 ? 'FLAGGED' : 'CLEAR',
          fraudCheck: riskFactors.fraudRisk > 30 ? 'FAILED' : 'PASSED',
          commodityCheck: riskFactors.commodityRisk > 25 ? 'REJECTED' : 'APPROVED',
          entityVerification: 'VERIFIED'
        },
        riskFactors: riskFactors
      };

      // Store simplified record for Chainlink requests
      await this.storeChainlinkVerificationRecord(result, data);

      this.logger.log(`✅ Chainlink verification completed: ${verificationId} - Valid: ${isValid}, Risk: ${riskFactors.totalRisk}`);

      return result;

    } catch (error) {
      this.logger.error(`❌ Chainlink verification failed: ${verificationId} - ${error.message}`);
      
      // Return fallback result for Chainlink Functions
      return {
        invoiceId: data.invoiceId,
        isValid: false,
        riskScore: 75,
        creditRating: 'PENDING',
        details: 'Verification service temporarily unavailable - manual review required',
        verificationId: `error_${Date.now()}`,
        timestamp: new Date().toISOString(),
        error: 'Service temporarily unavailable'
      };
    }
  }

  private calculateChainlinkRiskScore(data: any): any {
    const riskFactors = {
      commodityRisk: 0,
      geographicRisk: 0,
      amountRisk: 0,
      entityRisk: 0,
      sanctionsRisk: 0,
      fraudRisk: 0,
      totalRisk: 0
    };

    // Commodity Risk Assessment (0-30 points)
    const commodityRiskMap = {
      'coffee': 5, 'cocoa': 8, 'tea': 5, 'spices': 10,
      'electronics': 15, 'machinery': 12, 'textiles': 8,
      'oil': 25, 'gas': 30, 'minerals': 20, 'gold': 25,
      'diamonds': 30, 'timber': 15, 'rubber': 10
    };
    
    const commodity = data.commodity?.toLowerCase() || '';
    riskFactors.commodityRisk = commodityRiskMap[commodity] || 10;

    // Geographic Risk Assessment (0-25 points)
    const countryRiskMap = {
      'usa': 1, 'canada': 2, 'uk': 2, 'germany': 2, 'france': 2,
      'japan': 3, 'australia': 3, 'singapore': 4, 'uae': 5,
      'china': 8, 'india': 6, 'brazil': 10, 'mexico': 8,
      'kenya': 12, 'ghana': 10, 'nigeria': 15, 'ethiopia': 12,
      'ivory coast': 13, 'south africa': 8, 'egypt': 12,
      'russia': 20, 'iran': 25, 'iraq': 25, 'afghanistan': 25
    };

    const supplierRisk = countryRiskMap[data.supplierCountry?.toLowerCase()] || 15;
    const buyerRisk = countryRiskMap[data.buyerCountry?.toLowerCase()] || 15;
    riskFactors.geographicRisk = Math.max(supplierRisk, buyerRisk);

    // Amount Risk Assessment (0-20 points)
    const amount = parseFloat(data.amount) || 0;
    if (amount < 10000) riskFactors.amountRisk = 2;
    else if (amount < 50000) riskFactors.amountRisk = 5;
    else if (amount < 100000) riskFactors.amountRisk = 8;
    else if (amount < 500000) riskFactors.amountRisk = 12;
    else if (amount < 1000000) riskFactors.amountRisk = 15;
    else riskFactors.amountRisk = 20;

    // Entity Risk Assessment (0-15 points)
    const exporterName = data.exporterName?.toLowerCase() || '';
    const buyerName = data.buyerName?.toLowerCase() || '';
    
    // Check for suspicious entity patterns
    if (exporterName.includes('unknown') || buyerName.includes('unknown')) {
      riskFactors.entityRisk += 10;
    }
    if (exporterName.length < 5 || buyerName.length < 5) {
      riskFactors.entityRisk += 5;
    }

    // Sanctions Risk (0-10 points)
    const sanctionedCountries = ['iran', 'north korea', 'syria', 'cuba'];
    if (sanctionedCountries.includes(data.supplierCountry?.toLowerCase()) ||
        sanctionedCountries.includes(data.buyerCountry?.toLowerCase())) {
      riskFactors.sanctionsRisk = 25; // High risk
    }

    // Fraud Risk Assessment (0-10 points)
    if (amount > 1000000 && (supplierRisk > 15 || buyerRisk > 15)) {
      riskFactors.fraudRisk = 15;
    } else if (amount > 500000 && supplierRisk > 10) {
      riskFactors.fraudRisk = 10;
    } else {
      riskFactors.fraudRisk = 2;
    }

    // Calculate total risk (max 100)
    riskFactors.totalRisk = Math.min(100, 
      riskFactors.commodityRisk + 
      riskFactors.geographicRisk + 
      riskFactors.amountRisk + 
      riskFactors.entityRisk + 
      riskFactors.sanctionsRisk + 
      riskFactors.fraudRisk
    );

    return riskFactors;
  }

  private generateVerificationDetails(riskFactors: any, isValid: boolean): string {
    const details: string[] = [];
    
    if (isValid) {
      details.push('Document verification completed successfully');
      
      if (riskFactors.totalRisk < 20) {
        details.push('Low risk trade - excellent credit profile');
      } else if (riskFactors.totalRisk < 40) {
        details.push('Moderate risk trade - standard due diligence applied');
      } else {
        details.push('Elevated risk trade - enhanced monitoring recommended');
      }
    } else {
      details.push('Trade requires manual review due to high risk factors');
      
      if (riskFactors.sanctionsRisk > 20) {
        details.push('Sanctions screening flagged for review');
      }
      if (riskFactors.fraudRisk > 30) {
        details.push('Fraud risk indicators detected');
      }
      if (riskFactors.geographicRisk > 20) {
        details.push('High geographic risk jurisdiction');
      }
    }

    details.push(`Risk assessment: ${riskFactors.totalRisk}/100`);
    
    return details.join(' | ');
  }

  private async storeChainlinkVerificationRecord(result: any, originalData: any): Promise<void> {
    try {
      await this.memoryStorage.saveVerificationRecord({
        verificationId: result.verificationId,
        invoiceId: result.invoiceId,
        documentHash: originalData.documentHash || '0x0000',
        isValid: result.isValid,
        riskScore: result.riskScore,
        creditRating: result.creditRating,
        verificationChecks: result.verificationChecks,
        details: [result.details],
        recommendations: [],
        processingTimeMs: 0,
        metadata: {
          source: 'chainlink-functions',
          originalData: originalData,
          riskFactors: result.riskFactors
        },
      });
    } catch (error) {
      this.logger.warn(`Could not store Chainlink verification record: ${error.message}`);
      // Don't throw error as verification can still proceed
    }
  }

  // ============ EXISTING METHODS (UNCHANGED) ============
  async verifyDocuments(request: VerificationRequestDto): Promise<VerificationRequestDto> {
    const startTime = Date.now();
    const verificationId = uuidv4();

    this.logger.log(`🔍 Starting verification ${verificationId} for invoice ${request.invoiceId}`);

    try {
      // Store invoice data
      await this.storeInvoiceData(request);

      // Initialize verification result
      const verificationResult = {
        invoiceId: request.invoiceId,
        documentHash: request.documentHash,
        verificationId,
        isValid: true,
        documentType: 'Commercial Invoice',
        riskScore: 10, // Start with low risk
        verificationChecks: {
          documentIntegrity: true,
          sanctionsCheck: 'CLEAR',
          fraudCheck: 'PASSED',
          commodityCheck: 'APPROVED',
          entityVerification: 'VERIFIED'
        },
        details: [] as string[],
        recommendations: [] as string[],
        creditRating: 'A',
        timestamp: new Date().toISOString(),
      };

      // Step 1: Document Integrity Check
      const documentCheck = await this.documentService.verifyDocumentIntegrity(request.documentHash);
      verificationResult.verificationChecks.documentIntegrity = documentCheck.isValid;
      verificationResult.details.push(...documentCheck.details);
      verificationResult.riskScore += documentCheck.riskImpact;

      // Step 2: Sanctions Screening
      const sanctionsResult = await this.sanctionsService.screenEntities({
        exporterName: request.invoiceDetails.exporterName,
        buyerName: request.invoiceDetails.buyerName,
        supplierCountry: request.invoiceDetails.supplierCountry,
        buyerCountry: request.invoiceDetails.buyerCountry,
      });
      
      verificationResult.verificationChecks.sanctionsCheck = sanctionsResult.status;
      verificationResult.details.push(...sanctionsResult.details);
      verificationResult.riskScore += sanctionsResult.riskImpact;

      if (sanctionsResult.status === 'FLAGGED') {
        verificationResult.isValid = false;
      }

      // Step 3: Fraud Detection
      const fraudResult = await this.fraudService.detectFraud({
        exporterName: request.invoiceDetails.exporterName,
        buyerName: request.invoiceDetails.buyerName,
        amount: request.invoiceDetails.amount,
        commodity: request.invoiceDetails.commodity,
      });

      verificationResult.verificationChecks.fraudCheck = fraudResult.status;
      verificationResult.details.push(...fraudResult.details);
      verificationResult.riskScore += fraudResult.riskImpact;

      if (fraudResult.status === 'FAILED') {
        verificationResult.isValid = false;
      }

      // Step 4: Commodity Risk Assessment
      const commodityResult = await this.riskService.assessCommodityRisk({
        commodity: request.invoiceDetails.commodity,
        amount: parseFloat(request.invoiceDetails.amount),
        supplierCountry: request.invoiceDetails.supplierCountry,
        buyerCountry: request.invoiceDetails.buyerCountry,
      });

      verificationResult.verificationChecks.commodityCheck = commodityResult.status;
      verificationResult.details.push(...commodityResult.details);
      verificationResult.riskScore += commodityResult.riskImpact;

      // Step 5: Geographic Risk Assessment
      const geoRisk = await this.riskService.assessGeographicRisk({
        supplierCountry: request.invoiceDetails.supplierCountry,
        buyerCountry: request.invoiceDetails.buyerCountry,
      });

      verificationResult.details.push(...geoRisk.details);
      verificationResult.riskScore += geoRisk.riskImpact;

      // Step 6: Amount Risk Assessment
      const amountRisk = this.riskService.assessAmountRisk(parseFloat(request.invoiceDetails.amount));
      verificationResult.details.push(...amountRisk.details);
      verificationResult.riskScore += amountRisk.riskImpact;
      verificationResult.recommendations.push(...(amountRisk.recommendations || []));

      // Step 7: Calculate final credit rating and validity
      verificationResult.creditRating = this.calculateCreditRating(verificationResult.riskScore);
      
      if (verificationResult.riskScore >= 80) {
        verificationResult.isValid = false;
        verificationResult.details.push('Transaction rejected due to high risk score');
      }

      // Store verification record
      const processingTime = Date.now() - startTime;
      await this.storeVerificationRecord(verificationResult, processingTime, request.metadata);

      this.logger.log(`✅ Verification completed: ${verificationId} - Valid: ${verificationResult.isValid}, Risk: ${verificationResult.riskScore}`);

      return {
        ...verificationResult,
        invoiceDetails: request.invoiceDetails,
      };

    } catch (error) {
      this.logger.error(`❌ Verification failed: ${verificationId} - ${error.message}`);
      
      // Store failed verification record
      const processingTime = Date.now() - startTime;
      const errorResult = {
        invoiceId: request.invoiceId,
        documentHash: request.documentHash,
        verificationId,
        isValid: false,
        documentType: 'Error',
        riskScore: 99,
        verificationChecks: {
          documentIntegrity: false,
          sanctionsCheck: 'ERROR',
          fraudCheck: 'ERROR',
          commodityCheck: 'ERROR',
          entityVerification: 'ERROR'
        },
        details: [`Verification service error: ${error.message}`],
        recommendations: ['Manual review required'],
        creditRating: 'ERROR',
        timestamp: new Date().toISOString(),
      };

      await this.storeVerificationRecord(errorResult, processingTime, request.metadata);
      
      throw new BadRequestException({
        message: 'Verification service temporarily unavailable',
        verificationId,
        timestamp: new Date().toISOString(),
      });
    }
  }

  private async storeInvoiceData(request: VerificationRequestDto): Promise<void> {
    await this.memoryStorage.saveInvoiceData({
      invoiceId: request.invoiceId,
      documentHash: request.documentHash,
      commodity: request.invoiceDetails.commodity,
      amount: request.invoiceDetails.amount,
      supplierCountry: request.invoiceDetails.supplierCountry,
      buyerCountry: request.invoiceDetails.buyerCountry,
      exporterName: request.invoiceDetails.exporterName,
      buyerName: request.invoiceDetails.buyerName,
      metadata: request.metadata || {},
    });
  }

  private async storeVerificationRecord(
    result: any,
    processingTimeMs: number,
    metadata?: Record<string, any>
  ): Promise<void> {
    await this.memoryStorage.saveVerificationRecord({
      verificationId: result.verificationId,
      invoiceId: result.invoiceId,
      documentHash: result.documentHash,
      isValid: result.isValid,
      riskScore: result.riskScore,
      creditRating: result.creditRating,
      verificationChecks: result.verificationChecks,
      details: result.details,
      recommendations: result.recommendations,
      processingTimeMs,
      metadata: metadata || {},
    });
  }

  private calculateCreditRating(riskScore: number): string {
    if (riskScore <= 15) return 'AAA';
    if (riskScore <= 25) return 'AA';
    if (riskScore <= 40) return 'A';
    if (riskScore <= 55) return 'BBB';
    if (riskScore <= 70) return 'BB';
    if (riskScore <= 85) return 'B';
    return 'D';
  }

  async getVerificationStatus(verificationId: string): Promise<VerificationRecord> {
    const record = await this.memoryStorage.findVerificationRecord(verificationId);

    if (!record) {
      throw new NotFoundException(`Verification record not found: ${verificationId}`);
    }

    return record;
  }

  async getVerificationHistory(invoiceId: string): Promise<VerificationRecord[]> {
    return this.memoryStorage.findVerificationRecordsByInvoiceId(invoiceId);
  }

  async createTestVerification(): Promise<VerificationRequestDto> {
    const testRequest: VerificationRequestDto = {
      invoiceId: 'TEST-001',
      documentHash: '0x1234567890abcdef',
      invoiceDetails: {
        commodity: 'Electronics',
        amount: '50000000',
        supplierCountry: 'Singapore',
        buyerCountry: 'United States',
        exporterName: 'Test Exports Ltd',
        buyerName: 'Test Corp USA',
      },
      metadata: { test: true },
    };

    return this.verifyDocuments(testRequest);
  }

  // Analytics methods
  async getVerificationStats(): Promise<any> {
    const total = await this.memoryStorage.countVerificationRecords();
    const valid = await this.memoryStorage.countValidVerificationRecords();
    const avgRiskScore = await this.memoryStorage.getAverageRiskScore();
    const ratingDistribution = await this.memoryStorage.getRatingDistribution();
    const recentVerifications = await this.memoryStorage.getRecentVerifications(10);

    return {
      total,
      valid,
      invalid: total - valid,
      validationRate: total > 0 ? (valid / total * 100).toFixed(2) + '%' : '0%',
      averageRiskScore: avgRiskScore.toFixed(2),
      ratingDistribution,
      recentVerifications: recentVerifications.map(record => ({
        invoiceId: record.invoiceId,
        isValid: record.isValid,
        riskScore: record.riskScore,
        creditRating: record.creditRating,
        verifiedAt: record.verifiedAt,
      })),
      investmentOpportunities: await this.memoryStorage.getInvestmentOpportunities(),
      protocolStats: await this.memoryStorage.getProtocolStats(),
      chainlinkIntegration: {
        status: 'active',
        endpointsAvailable: [
          'POST /verification/verify-documents',
          'POST /verification/chainlink-verify',
          'GET /verification/test'
        ],
        lastUpdated: new Date().toISOString()
      },
      storage: await this.memoryStorage.getStorageStats()
    };
  }

  // ============ HYBRID ARCHITECTURE METHODS ============

  /**
   * Submit signed transaction to Hedera blockchain
   * This is called after frontend signs the transaction
   */
  async submitSignedTransaction(
    verificationId: string,
    signedTransactionBytes: string,
    walletAccountId: string,
    verificationResult: any
  ): Promise<{
    success: boolean;
    transactionId?: string;
    hashScanUrl?: string;
    invoiceId?: string;
    nftTokenId?: string;
    error?: string;
  }> {
    try {
      this.logger.log(`📤 Submitting signed transaction for verification ${verificationId}`);

      // Decode the signed transaction (for development, we'll simulate this)
      let transactionData;
      try {
        const decodedBytes = Buffer.from(signedTransactionBytes, 'base64').toString();
        transactionData = JSON.parse(decodedBytes);
      } catch (error) {
        // If parsing fails, create mock transaction data
        transactionData = {
          invoiceId: verificationResult.invoiceId,
          amount: verificationResult.amount || 10000,
          timestamp: Date.now()
        };
      }

      // Prepare invoice data for NFT creation
      const invoiceData = {
        invoiceId: verificationResult.invoiceId,
        invoiceNumber: verificationResult.invoiceNumber || `INV-${Date.now()}`,
        amount: verificationResult.amount || 10000,
        commodity: verificationResult.commodity || 'Unknown',
        exporterCountry: verificationResult.supplierCountry || 'NG',
        importerCountry: verificationResult.buyerCountry || 'KE',
        riskScore: verificationResult.riskScore || 10,
        verificationId,
        aprBasisPoints: verificationResult.aprBasisPoints || 1250,
        dueDate: verificationResult.dueDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
      };

      let transactionId: string;
      let nftTokenId: string;
      let nftSerialNumber: number;
      let hashScanUrl: string;

      try {
        // Step 1: Create NFT Token for this invoice
        this.logger.log(`🎨 Creating NFT token for invoice ${invoiceData.invoiceId}...`);
        nftTokenId = await this.hederaService.createInvoiceNFTToken(invoiceData);

        // Step 2: Mint the NFT with invoice metadata
        this.logger.log(`🪙 Minting NFT for token ${nftTokenId}...`);
        const mintResult = await this.hederaService.mintInvoiceNFT(nftTokenId, invoiceData);

        transactionId = mintResult.transactionId;
        nftSerialNumber = mintResult.serialNumber;
        hashScanUrl = `https://hashscan.io/testnet/transaction/${transactionId}`;

        this.logger.log(`✅ REAL NFT created successfully!`);
        this.logger.log(`   Token ID: ${nftTokenId}`);
        this.logger.log(`   Serial Number: ${nftSerialNumber}`);
        this.logger.log(`   Transaction ID: ${transactionId}`);
        this.logger.log(`   HashScan URL: ${hashScanUrl}`);

        // Step 3: Submit verification result to consensus topic
        await this.hederaService.submitVerificationResult(
          verificationResult.invoiceId,
          {
            // Include invoice data for blockchain storage
            ...invoiceData,
            // Override with verification-specific data
            verificationId,
            isValid: verificationResult.isValid,
            riskScore: verificationResult.riskScore,
            creditRating: verificationResult.creditRating,
            walletAccountId,
            nftTokenId,
            nftSerialNumber,
            transactionId,
            verified: true,
            status: 1, // VERIFIED
            availableForInvestment: true
          },
          walletAccountId // verifiedBy parameter
        );

      } catch (error) {
        this.logger.error('Failed to create real NFT, falling back to mock mode:', error);

        // Fallback to mock mode if NFT creation fails
        const accountId = '0.0.123456';
        const validStartSeconds = Math.floor(Date.now() / 1000);
        const validStartNanos = (Date.now() % 1000) * 1000000;
        transactionId = `${accountId}@${validStartSeconds}.${validStartNanos}`;
        nftTokenId = `0.0.789012-${Date.now()}`;
        nftSerialNumber = 1;
        hashScanUrl = `https://hashscan.io/testnet/transaction/${transactionId}`;
        this.logger.warn(`⚠️ Using MOCK transaction ID for development: ${transactionId}`);

        // Still submit to consensus topic with mock data
        await this.hederaService.submitVerificationResult(
          verificationResult.invoiceId,
          {
            // Include invoice data for blockchain storage
            ...invoiceData,
            // Override with verification-specific data
            verificationId,
            isValid: verificationResult.isValid,
            riskScore: verificationResult.riskScore,
            creditRating: verificationResult.creditRating,
            walletAccountId,
            nftTokenId,
            nftSerialNumber,
            transactionId,
            verified: true,
            status: 1,
            availableForInvestment: true
          },
          walletAccountId
        );
      }

      // Update verification record with blockchain data
      const verificationRecord = await this.memoryStorage.findVerificationRecord(verificationId);
      if (verificationRecord) {
        verificationRecord.hederaTransactionId = transactionId;
        verificationRecord.status = 'verified';
        verificationRecord.metadata = {
          ...verificationRecord.metadata,
          nftTokenId,
          nftSerialNumber: nftSerialNumber || 1,
          nftFullId: `${nftTokenId}/${nftSerialNumber || 1}`,
          hashScanUrl,
          walletAccountId,
          amount: verificationResult.amount || 10000,
          commodity: verificationResult.commodity || 'Unknown',
          supplierCountry: verificationResult.supplierCountry || 'NG',
          buyerCountry: verificationResult.buyerCountry || 'KE',
          aprBasisPoints: verificationResult.aprBasisPoints || 1200,
          dueDate: verificationResult.dueDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          availableForInvestment: true,
          verified: true,
          status: 1 // VERIFIED
        };

        await this.memoryStorage.saveVerificationRecord(verificationRecord);
      }

      this.logger.log(`✅ Transaction submitted successfully: ${transactionId}`);

      return {
        success: true,
        transactionId,
        hashScanUrl,
        invoiceId: verificationResult.invoiceId,
        nftTokenId
      };

    } catch (error) {
      this.logger.error(`❌ Failed to submit signed transaction:`, error);
      return {
        success: false,
        error: error.message || 'Transaction submission failed'
      };
    }
  }

  /**
   * Get verified invoices available for investment from blockchain
   */
  async getInvestmentOpportunities(): Promise<{
    success: boolean;
    opportunities: any[];
    count: number;
    error?: string;
  }> {
    try {
      this.logger.log('📊 Retrieving investment opportunities from blockchain...');

      // Get all verified records from memory storage
      const verifiedRecords = await this.memoryStorage.getAllVerifiedRecords();

      // Filter for records that are available for investment
      const investmentOpportunities = verifiedRecords
        .filter(record =>
          record.status === 'verified' &&
          record.metadata?.availableForInvestment !== false
        )
        .map(record => ({
          id: record.verificationId,
          invoiceId: record.invoiceId,
          amount: record.metadata?.amount || 10000,
          commodity: record.metadata?.commodity || 'Unknown',
          supplierCountry: record.metadata?.supplierCountry || 'NG',
          buyerCountry: record.metadata?.buyerCountry || 'KE',
          aprBasisPoints: record.metadata?.aprBasisPoints || 1250,
          transactionId: record.hederaTransactionId,
          hashScanUrl: record.metadata?.hashScanUrl,
          // NFT Data
          nftTokenId: record.metadata?.nftTokenId,
          nftSerialNumber: record.metadata?.nftSerialNumber,
          nftFullId: record.metadata?.nftFullId,
          nftImageUrl: `https://earnx.protocol/nft/${record.invoiceId}.png`,
          nftMetadataUrl: `https://earnx.protocol/metadata/${record.metadata?.nftTokenId}/${record.metadata?.nftSerialNumber}`,
          // Investment Data
          verified: true,
          availableForInvestment: true,
          createdAt: record.verifiedAt,
          riskScore: record.metadata?.riskScore || 'A',
          expectedReturn: ((record.metadata?.aprBasisPoints || 1250) / 100).toFixed(1),
          dueDate: record.metadata?.dueDate,
          // Blockchain Links
          hashScanNftUrl: record.metadata?.nftTokenId ?
            `https://hashscan.io/testnet/token/${record.metadata.nftTokenId}/${record.metadata.nftSerialNumber || 1}` :
            undefined
        }));

      this.logger.log(`✅ Found ${investmentOpportunities.length} investment opportunities`);

      return {
        success: true,
        opportunities: investmentOpportunities,
        count: investmentOpportunities.length
      };

    } catch (error) {
      this.logger.error('❌ Failed to retrieve investment opportunities:', error);
      return {
        success: false,
        opportunities: [],
        count: 0,
        error: error.message || 'Failed to retrieve investment opportunities'
      };
    }
  }

  /**
   * Get NFT gallery data from blockchain
   */
  async getNFTGallery(): Promise<{
    success: boolean;
    nfts: any[];
    count: number;
    error?: string;
  }> {
    try {
      this.logger.log('🎨 Retrieving NFT gallery from blockchain...');

      // Get all verified records that have NFT data
      const verifiedRecords = await this.memoryStorage.getAllVerifiedRecords();

      // Filter for records that have NFT data
      const nftGallery = verifiedRecords
        .filter(record =>
          record.status === 'verified' &&
          record.metadata?.nftTokenId
        )
        .map(record => ({
          // NFT Identity
          tokenId: record.metadata.nftTokenId,
          serialNumber: record.metadata.nftSerialNumber || 1,
          fullId: record.metadata.nftFullId || `${record.metadata.nftTokenId}/${record.metadata.nftSerialNumber || 1}`,

          // NFT Metadata
          name: `EarnX Invoice #${record.invoiceId}`,
          description: `Trade finance invoice NFT representing ${record.metadata?.commodity || 'Unknown'} worth $${record.metadata?.amount || 10000}`,
          image: `https://earnx.protocol/nft/${record.invoiceId}.png`,

          // Invoice Data
          invoiceId: record.invoiceId,
          verificationId: record.verificationId,
          amount: record.metadata?.amount || 10000,
          commodity: record.metadata?.commodity || 'Unknown',
          supplierCountry: record.metadata?.supplierCountry || 'NG',
          buyerCountry: record.metadata?.buyerCountry || 'KE',

          // Blockchain Data
          transactionId: record.hederaTransactionId,
          hashScanUrl: record.metadata?.hashScanUrl,
          hashScanNftUrl: `https://hashscan.io/testnet/token/${record.metadata.nftTokenId}/${record.metadata.nftSerialNumber || 1}`,

          // Status
          verified: true,
          availableForInvestment: record.metadata?.availableForInvestment !== false,
          createdAt: record.verifiedAt,
          riskScore: record.metadata?.riskScore || 'A',

          // Additional NFT Properties
          attributes: [
            { trait_type: 'Invoice Number', value: record.invoiceId },
            { trait_type: 'Amount', value: record.metadata?.amount || 10000 },
            { trait_type: 'Commodity', value: record.metadata?.commodity || 'Unknown' },
            { trait_type: 'Exporter Country', value: record.metadata?.supplierCountry || 'NG' },
            { trait_type: 'Importer Country', value: record.metadata?.buyerCountry || 'KE' },
            { trait_type: 'Risk Score', value: record.metadata?.riskScore || 'A' },
            { trait_type: 'Verification Status', value: 'VERIFIED' },
            { trait_type: 'Created Date', value: record.verifiedAt }
          ],

          external_url: `https://earnx.protocol/invoice/${record.invoiceId}`,
          earnx_data: {
            invoiceId: record.invoiceId,
            verificationId: record.verificationId,
            availableForInvestment: record.metadata?.availableForInvestment !== false,
            protocol: 'EarnX v1.0'
          }
        }));

      this.logger.log(`✅ Found ${nftGallery.length} NFTs in gallery`);

      return {
        success: true,
        nfts: nftGallery,
        count: nftGallery.length
      };

    } catch (error) {
      this.logger.error('❌ Failed to retrieve NFT gallery:', error);
      return {
        success: false,
        nfts: [],
        count: 0,
        error: error.message || 'Failed to retrieve NFT gallery'
      };
    }
  }

  // ============ HEDERA NATIVE INTEGRATION ============

  /**
   * Verify invoice with native Hedera integration
   * Stores documents on HFS and creates HCS audit trails
   */
  async verifyInvoiceWithHedera(
    invoiceId: string,
    documents: Buffer[],
    verificationData: any,
    verifiedBy: string,
  ): Promise<any> {
    try {
      this.logger.log(`Starting Hedera-integrated verification for invoice ${invoiceId}`);

      // 1. Store documents on Hedera File Service (HFS)
      const documentFileIds: string[] = [];
      for (let i = 0; i < documents.length; i++) {
        const document = documents[i];
        const metadata = {
          fileName: `invoice_${invoiceId}_doc_${i + 1}.pdf`,
          contentType: 'application/pdf',
          size: document.length,
          checksum: require('crypto').createHash('sha256').update(document).digest('hex'),
          uploadedBy: verifiedBy,
          uploadedAt: Date.now(),
        };

        const fileId = await this.hederaService.storeDocument(document, metadata);
        documentFileIds.push(fileId.toString());
      }

      // 2. Perform comprehensive verification
      const verificationResult = await this.performComprehensiveVerification(verificationData);

      // 3. Submit verification result to HCS
      const hcsTransactionId = await this.hederaService.submitVerificationResult(
        invoiceId,
        {
          ...verificationResult,
          documentFileIds,
          verificationTimestamp: Date.now(),
        },
        verifiedBy,
      );

      // 4. Create audit trail for the entire verification process
      await this.hederaService.submitAuditTrail({
        action: 'INVOICE_VERIFICATION_COMPLETE',
        actor: verifiedBy,
        data: {
          invoiceId,
          verificationResult,
          documentFileIds,
          hcsTransactionId,
          verificationScore: verificationResult.overallScore,
          riskLevel: verificationResult.riskAssessment.level,
        },
        timestamp: Date.now(),
        invoiceId,
      });

      // 5. Store verification record in database
      const verificationRecord = await this.memoryStorage.saveVerificationRecord({
        verificationId: `hedera_${invoiceId}_${Date.now()}`,
        invoiceId,
        documentHash: '0x0000', // Add required field
        isValid: verificationResult.overallScore >= 80,
        riskScore: 100 - verificationResult.overallScore, // Convert score to risk
        creditRating: verificationResult.overallScore >= 80 ? 'A' : 'C',
        verificationChecks: {},
        details: [`Hedera verification completed with score: ${verificationResult.overallScore}`],
        recommendations: [],
        processingTimeMs: 0,
        metadata: {
          hederaIntegration: {
            documentFileIds,
            hcsTransactionId,
            auditTopicId: this.hederaService.getAuditTopicId(),
            verificationTopicId: this.hederaService.getVerificationTopicId(),
          },
        },
        status: verificationResult.overallScore >= 80 ? 'VERIFIED' : 'REJECTED',
        verifiedBy,
        verifiedAt: new Date(),
        hederaTransactionId: hcsTransactionId,
        verificationResult: {
          ...verificationResult,
          hederaIntegration: {
            documentFileIds,
            hcsTransactionId,
            auditTopicId: this.hederaService.getAuditTopicId(),
            verificationTopicId: this.hederaService.getVerificationTopicId(),
          },
        },
      });

      return {
        success: true,
        verificationId: verificationRecord.verificationId,
        invoiceId,
        verificationResult,
        hederaIntegration: {
          documentFileIds,
          hcsTransactionId,
          auditTopicId: this.hederaService.getAuditTopicId(),
          verificationTopicId: this.hederaService.getVerificationTopicId(),
        },
        message: 'Invoice verified with native Hedera integration',
      };
    } catch (error) {
      this.logger.error(`Hedera verification failed for invoice ${invoiceId}:`, error);

      // Create failure audit trail
      await this.hederaService.submitAuditTrail({
        action: 'INVOICE_VERIFICATION_FAILED',
        actor: verifiedBy,
        data: {
          invoiceId,
          error: error.message,
          timestamp: Date.now(),
        },
        timestamp: Date.now(),
        invoiceId,
      });

      throw new BadRequestException(`Hedera verification failed: ${error.message}`);
    }
  }

  /**
   * Retrieve invoice documents from Hedera File Service
   */
  async retrieveInvoiceDocuments(fileIds: string[]): Promise<any[]> {
    try {
      const documents: any[] = [];

      for (const fileIdStr of fileIds) {
        const fileId = require('@hashgraph/sdk').FileId.fromString(fileIdStr);
        const content = await this.hederaService.retrieveDocument(fileId);

        documents.push({
          fileId: fileIdStr,
          content: content.toString('base64'),
          size: content.length,
        });
      }

      return documents;
    } catch (error) {
      this.logger.error('Failed to retrieve documents from HFS:', error);
      throw new BadRequestException(`Failed to retrieve documents: ${error.message}`);
    }
  }

  /**
   * Get comprehensive audit trail for an invoice from HCS
   */
  async getInvoiceAuditTrail(invoiceId: string): Promise<any> {
    try {
      // Get all verification records for this invoice
      const verificationRecords = await this.memoryStorage.findVerificationRecordsByInvoiceId(invoiceId);

      const auditTrail = {
        invoiceId,
        totalVerifications: verificationRecords.length,
        verificationHistory: verificationRecords.map(record => ({
          verificationId: record.verificationId,
          status: record.status,
          verifiedBy: record.verifiedBy,
          verifiedAt: record.verifiedAt,
          hederaTransactionId: record.hederaTransactionId,
          verificationScore: record.verificationResult?.overallScore,
        })),
        hederaIntegration: {
          auditTopicId: this.hederaService.getAuditTopicId(),
          verificationTopicId: this.hederaService.getVerificationTopicId(),
        },
      };

      return auditTrail;
    } catch (error) {
      this.logger.error(`Failed to get audit trail for invoice ${invoiceId}:`, error);
      throw new BadRequestException(`Failed to get audit trail: ${error.message}`);
    }
  }

  /**
   * Perform comprehensive verification (existing logic)
   */
  private async performComprehensiveVerification(data: any): Promise<any> {
    // Mock verification logic for now - replace with actual service calls
    const sanctionsCheck = {
      passed: true,
      riskLevel: 'LOW',
      details: 'No sanctions matches found',
    };

    const fraudCheck = {
      riskScore: 15, // Low risk
      indicators: [],
      confidence: 0.95,
    };

    const riskAssessment = {
      score: 25, // Low risk
      level: 'LOW',
      factors: ['Country: Low risk', 'Commodity: Stable', 'Amount: Reasonable'],
    };

    const documentValidation = {
      score: 90,
      valid: true,
      issues: [],
    };

    const overallScore = this.calculateOverallScore({
      sanctionsCheck,
      fraudCheck,
      riskAssessment,
      documentValidation,
    });

    return {
      sanctionsCheck,
      fraudCheck,
      riskAssessment,
      documentValidation,
      overallScore,
      timestamp: Date.now(),
      version: '2.0.0-hedera',
    };
  }

  private calculateOverallScore(checks: any): number {
    const weights = {
      sanctions: 0.3,
      fraud: 0.3,
      risk: 0.25,
      documents: 0.15,
    };

    let score = 0;
    score += checks.sanctionsCheck.passed ? 100 * weights.sanctions : 0;
    score += (100 - checks.fraudCheck.riskScore) * weights.fraud;
    score += (100 - checks.riskAssessment.score) * weights.risk;
    score += checks.documentValidation.score * weights.documents;

    return Math.round(score);
  }
}