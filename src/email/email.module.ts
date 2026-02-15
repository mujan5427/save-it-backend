import { Module } from '@nestjs/common';
import { BookmarksModule } from '../bookmarks/bookmarks.module';
import { CloudflareQueueModule } from '../cloudflare-queue/cloudflare-queue.module';
import { EmailController } from './email.controller';
import { EmailService } from './email.service';

@Module({
  imports: [BookmarksModule, CloudflareQueueModule],
  controllers: [EmailController],
  providers: [EmailService],
})
export class EmailModule {}
