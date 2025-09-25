// Test Data Seeder for EarnX Protocol
// Creates sample verification records and investment opportunities

import { Injectable, Logger } from '@nestjs/common';
import { MemoryStorageService } from './services/memory-storage.service';

@Injectable()
export class TestDataSeeder {
  private readonly logger = new Logger(TestDataSeeder.name);

  constructor(private readonly memoryStorage: MemoryStorageService) {}

  async seedTestData(): Promise<void> {
    this.logger.log('🌱 Seeding test data...');

    // Sample verification records
    const testRecords = [
      {
        verificationId: 'test-001',
        invoiceId: 'INV-001',
        documentHash: '0x1234567890abcdef1234567890abcdef12345678',
        isValid: true,
        riskScore: 25,
        creditRating: 'A',
        status: 'verified',
        verificationChecks: {
          documentIntegrity: true,
          sanctionsCheck: true,
          fraudCheck: true,
          riskAssessment: true,
        },
        details: ['High-quality coffee export from Ethiopia to USA'],
        recommendations: ['Approved for investment', 'Low risk profile'],
        processingTimeMs: 2500,
        verifiedBy: 'system',
        verifiedAt: new Date(),
        hederaTransactionId: '0.0.123456@1640995200.123456789',
        metadata: {
          amount: 75000,
          commodity: 'Premium Coffee Beans',
          supplierCountry: 'ET',
          buyerCountry: 'US',
          aprBasisPoints: 1200,
          dueDate: new Date(Date.now() + 45 * 24 * 60 * 60 * 1000).toISOString(),
          nftTokenId: '0.0.789012-1640995200',
          hashScanUrl: 'https://hashscan.io/testnet/transaction/0.0.123456@1640995200.123456789'
        }
      },
      {
        verificationId: 'test-002',
        invoiceId: 'INV-002',
        documentHash: '0xabcdef1234567890abcdef1234567890abcdef12',
        isValid: true,
        riskScore: 35,
        creditRating: 'B+',
        status: 'verified',
        verificationChecks: {
          documentIntegrity: true,
          sanctionsCheck: true,
          fraudCheck: true,
          riskAssessment: true,
        },
        details: ['Cocoa export from Ghana to Germany'],
        recommendations: ['Approved for investment', 'Medium risk profile'],
        processingTimeMs: 3200,
        verifiedBy: 'system',
        verifiedAt: new Date(Date.now() - 24 * 60 * 60 * 1000), // 1 day ago
        hederaTransactionId: '0.0.123456@1640908800.987654321',
        metadata: {
          amount: 120000,
          commodity: 'Premium Cocoa',
          supplierCountry: 'GH',
          buyerCountry: 'DE',
          aprBasisPoints: 1400,
          dueDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString(),
          nftTokenId: '0.0.789012-1640908800',
          hashScanUrl: 'https://hashscan.io/testnet/transaction/0.0.123456@1640908800.987654321'
        }
      },
      {
        verificationId: 'test-003',
        invoiceId: 'INV-003',
        documentHash: '0x567890abcdef1234567890abcdef1234567890ab',
        isValid: true,
        riskScore: 20,
        creditRating: 'A+',
        status: 'verified',
        verificationChecks: {
          documentIntegrity: true,
          sanctionsCheck: true,
          fraudCheck: true,
          riskAssessment: true,
        },
        details: ['Palm oil export from Nigeria to Kenya'],
        recommendations: ['Highly recommended for investment', 'Very low risk profile'],
        processingTimeMs: 1800,
        verifiedBy: 'system',
        verifiedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), // 2 days ago
        hederaTransactionId: '0.0.123456@1640822400.456789123',
        metadata: {
          amount: 95000,
          commodity: 'Premium Palm Oil',
          supplierCountry: 'NG',
          buyerCountry: 'KE',
          aprBasisPoints: 1100,
          dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          nftTokenId: '0.0.789012-1640822400',
          hashScanUrl: 'https://hashscan.io/testnet/transaction/0.0.123456@1640822400.456789123'
        }
      }
    ];

    // Seed the test records
    for (const record of testRecords) {
      await this.memoryStorage.saveVerificationRecord(record);
      this.logger.log(`✅ Seeded verification record: ${record.verificationId}`);
    }

    // Log summary
    const stats = await this.memoryStorage.getProtocolStats();
    const opportunities = await this.memoryStorage.getInvestmentOpportunities();

    this.logger.log('🎯 Test data seeding completed!');
    this.logger.log(`📊 Protocol Stats: ${JSON.stringify(stats, null, 2)}`);
    this.logger.log(`💰 Investment Opportunities: ${opportunities.length} available`);
  }

  async clearTestData(): Promise<void> {
    this.logger.log('🗑️ Clearing test data...');
    await this.memoryStorage.clearAllData();
    this.logger.log('✅ Test data cleared');
  }
}
