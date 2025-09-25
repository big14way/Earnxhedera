import { Module, OnModuleInit } from '@nestjs/common';
// import { MongooseModule } from '@nestjs/mongoose';
import { HttpModule } from '@nestjs/axios';
import { VerificationController } from './verification.controller';
import { VerificationService } from './verification.service';
import { SanctionsService } from './services/sanctions.service';
import { FraudService } from './services/fraud.service';
import { RiskService } from './services/risk.service';
import { DocumentService } from './services/document.service';
import { MemoryStorageService } from './services/memory-storage.service';
import { TestDataSeeder } from './test-data-seeder';
// import { VerificationRecord, VerificationRecordSchema } from './schemas/verification-record.schema';
// import { InvoiceData, InvoiceDataSchema } from './schemas/invoice-data.schema';
import { HederaModule } from '../hedera/hedera.module';

@Module({
  imports: [
    // MongooseModule.forFeature([
    //   { name: VerificationRecord.name, schema: VerificationRecordSchema },
    //   { name: InvoiceData.name, schema: InvoiceDataSchema },
    // ]),
    HttpModule.register({
      timeout: 30000,
      maxRedirects: 5,
    }),
    HederaModule,
  ],
  controllers: [VerificationController],
  providers: [
    VerificationService,
    SanctionsService,
    FraudService,
    RiskService,
    DocumentService,
    MemoryStorageService,
    TestDataSeeder,
  ],
  exports: [VerificationService, MemoryStorageService],
})
export class VerificationModule implements OnModuleInit {
  constructor(private readonly testDataSeeder: TestDataSeeder) {}

  async onModuleInit() {
    // Seed test data on startup for development
    if (process.env.NODE_ENV !== 'production') {
      await this.testDataSeeder.seedTestData();
    }
  }
}
