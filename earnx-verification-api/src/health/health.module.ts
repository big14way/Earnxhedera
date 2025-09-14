import { Module } from '@nestjs/common';
import { HealthService } from './health.service';
import { HealthController } from './health.controller';
import { PingController } from './ping.controller';
import { PingService } from './ping.service';
// Temporarily disabled PingCron to fix crypto module issue
// import { PingCron } from './ping.cron';

@Module({
  imports: [], // Removed ScheduleModule temporarily
  providers: [HealthService, PingService], // Removed PingCron temporarily
  controllers: [HealthController, PingController]
})
export class HealthModule {}