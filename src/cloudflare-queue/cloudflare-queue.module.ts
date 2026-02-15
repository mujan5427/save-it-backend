import { Module } from '@nestjs/common';
import { CloudflareQueueService } from './cloudflare-queue.service';

@Module({
  providers: [CloudflareQueueService],
  exports: [CloudflareQueueService],
})
export class CloudflareQueueModule {}
