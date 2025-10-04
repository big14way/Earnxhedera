import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HederaService } from './hedera.service';
import { HederaBlockchainService } from './hedera-blockchain.service';
import { NftMintingService } from './nft-minting.service';
import { HederaController } from './hedera.controller';

@Module({
  imports: [ConfigModule],
  controllers: [HederaController],
  providers: [HederaService, HederaBlockchainService, NftMintingService],
  exports: [HederaService, HederaBlockchainService, NftMintingService],
})
export class HederaModule {}
