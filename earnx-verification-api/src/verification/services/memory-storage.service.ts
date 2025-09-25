import { Injectable, Logger } from '@nestjs/common';

export interface VerificationRecord {
  verificationId: string;
  invoiceId: string;
  documentHash: string;
  isValid: boolean;
  riskScore: number;
  creditRating: string;
  verificationChecks: any;
  details: string[];
  recommendations: string[];
  processingTimeMs: number;
  metadata: any;
  verifiedAt: Date;
  status?: string;
  verifiedBy?: string;
  hederaTransactionId?: string;
  verificationResult?: any;
}

export interface InvoiceData {
  invoiceId: string;
  documentHash: string;
  commodity: string;
  amount: string;
  supplierCountry: string;
  buyerCountry: string;
  exporterName: string;
  buyerName: string;
  metadata: any;
  createdAt: Date;
}

@Injectable()
export class MemoryStorageService {
  private readonly logger = new Logger(MemoryStorageService.name);
  
  // In-memory storage
  private verificationRecords: Map<string, VerificationRecord> = new Map();
  private invoiceData: Map<string, InvoiceData> = new Map();
  
  constructor() {
    this.logger.log('🗄️ Memory storage service initialized');
  }

  // Verification Records
  async saveVerificationRecord(record: Partial<VerificationRecord>): Promise<VerificationRecord> {
    const fullRecord: VerificationRecord = {
      verificationId: record.verificationId || `vrf_${Date.now()}`,
      invoiceId: record.invoiceId || 'unknown',
      documentHash: record.documentHash || '0x0000',
      isValid: record.isValid || false,
      riskScore: record.riskScore || 0,
      creditRating: record.creditRating || 'UNKNOWN',
      verificationChecks: record.verificationChecks || {},
      details: record.details || [],
      recommendations: record.recommendations || [],
      processingTimeMs: record.processingTimeMs || 0,
      metadata: record.metadata || {},
      verifiedAt: record.verifiedAt || new Date(),
      status: record.status,
      verifiedBy: record.verifiedBy,
      hederaTransactionId: record.hederaTransactionId,
      verificationResult: record.verificationResult,
    };

    this.verificationRecords.set(fullRecord.verificationId, fullRecord);
    this.logger.log(`📝 Saved verification record: ${fullRecord.verificationId}`);
    
    return fullRecord;
  }

  async findVerificationRecord(verificationId: string): Promise<VerificationRecord | null> {
    const record = this.verificationRecords.get(verificationId);
    return record || null;
  }

  /**
   * Get all verified records for investment opportunities
   */
  async getAllVerifiedRecords(): Promise<VerificationRecord[]> {
    const allRecords = Array.from(this.verificationRecords.values());
    return allRecords.filter(record => record.status === 'verified');
  }

  async findVerificationRecordsByInvoiceId(invoiceId: string): Promise<VerificationRecord[]> {
    const records = Array.from(this.verificationRecords.values())
      .filter(record => record.invoiceId === invoiceId)
      .sort((a, b) => b.verifiedAt.getTime() - a.verifiedAt.getTime());
    
    return records;
  }

  async countVerificationRecords(): Promise<number> {
    return this.verificationRecords.size;
  }

  async countValidVerificationRecords(): Promise<number> {
    return Array.from(this.verificationRecords.values())
      .filter(record => record.isValid).length;
  }

  async getAverageRiskScore(): Promise<number> {
    const records = Array.from(this.verificationRecords.values());
    if (records.length === 0) return 0;
    
    const totalRisk = records.reduce((sum, record) => sum + record.riskScore, 0);
    return totalRisk / records.length;
  }

  async getRatingDistribution(): Promise<Record<string, number>> {
    const distribution: Record<string, number> = {};
    
    Array.from(this.verificationRecords.values()).forEach(record => {
      const rating = record.creditRating;
      distribution[rating] = (distribution[rating] || 0) + 1;
    });
    
    return distribution;
  }

  async getRecentVerifications(limit: number = 10): Promise<VerificationRecord[]> {
    return Array.from(this.verificationRecords.values())
      .sort((a, b) => b.verifiedAt.getTime() - a.verifiedAt.getTime())
      .slice(0, limit);
  }

  // Invoice Data
  async saveInvoiceData(data: Partial<InvoiceData>): Promise<InvoiceData> {
    const fullData: InvoiceData = {
      invoiceId: data.invoiceId || `inv_${Date.now()}`,
      documentHash: data.documentHash || '0x0000',
      commodity: data.commodity || 'Unknown',
      amount: data.amount || '0',
      supplierCountry: data.supplierCountry || 'Unknown',
      buyerCountry: data.buyerCountry || 'Unknown',
      exporterName: data.exporterName || 'Unknown',
      buyerName: data.buyerName || 'Unknown',
      metadata: data.metadata || {},
      createdAt: data.createdAt || new Date(),
    };

    this.invoiceData.set(fullData.invoiceId, fullData);
    this.logger.log(`📄 Saved invoice data: ${fullData.invoiceId}`);
    
    return fullData;
  }

  async findInvoiceData(invoiceId: string): Promise<InvoiceData | null> {
    const data = this.invoiceData.get(invoiceId);
    return data || null;
  }

  // Utility methods
  async clearAllData(): Promise<void> {
    this.verificationRecords.clear();
    this.invoiceData.clear();
    this.logger.log('🗑️ Cleared all in-memory data');
  }

  async getStorageStats(): Promise<any> {
    return {
      verificationRecords: this.verificationRecords.size,
      invoiceData: this.invoiceData.size,
      memoryUsage: process.memoryUsage(),
      uptime: process.uptime(),
    };
  }

  // Get investment opportunities (verified invoices)
  async getInvestmentOpportunities(): Promise<any[]> {
    const records = Array.from(this.verificationRecords.values());
    const verifiedRecords = records.filter(record => record.isValid && record.status === 'verified');

    return verifiedRecords.map(record => ({
      invoiceId: record.invoiceId,
      nftTokenId: record.metadata?.nftTokenId || 'pending',
      amount: record.metadata?.amount || 10000,
      commodity: record.metadata?.commodity || 'Unknown',
      supplierCountry: record.metadata?.supplierCountry || 'NG',
      buyerCountry: record.metadata?.buyerCountry || 'KE',
      aprBasisPoints: record.metadata?.aprBasisPoints || 1200,
      dueDate: record.metadata?.dueDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      riskScore: record.riskScore,
      creditRating: record.creditRating,
      verified: true,
      hashScanUrl: record.metadata?.hashScanUrl || `https://hashscan.io/testnet/transaction/${record.hederaTransactionId}`
    }));
  }

  // Get protocol statistics
  async getProtocolStats(): Promise<{
    totalInvoices: number;
    totalValueLocked: number;
    totalInvestments: number;
    activeInvoices: number;
  }> {
    const records = Array.from(this.verificationRecords.values());
    const verifiedRecords = records.filter(record => record.isValid);

    const totalValueLocked = verifiedRecords.reduce((sum, record) => {
      return sum + (record.metadata?.amount || 10000);
    }, 0);

    return {
      totalInvoices: records.length,
      totalValueLocked: totalValueLocked / 1000000, // Convert to millions
      totalInvestments: verifiedRecords.length,
      activeInvoices: verifiedRecords.filter(record => record.status === 'verified').length
    };
  }
}
