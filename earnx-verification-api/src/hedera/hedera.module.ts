import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HederaService } from './hedera.service';
import { HederaBlockchainService } from './hedera-blockchain.service';
import { HederaController } from './hedera.controller';

@Module({
  imports: [ConfigModule],
  controllers: [HederaController],
  providers: [HederaService, HederaBlockchainService],
  exports: [HederaService, HederaBlockchainService],
})
export class HederaModule {}
