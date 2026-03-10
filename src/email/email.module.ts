import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { BookmarksModule } from '../bookmarks/bookmarks.module';
import { CloudflareQueueModule } from '../cloudflare-queue/cloudflare-queue.module';
import { EmailController } from './email.controller';
import { EmailService } from './email.service';

@Module({
  imports: [ConfigModule, BookmarksModule, CloudflareQueueModule],
  controllers: [EmailController],
  providers: [EmailService],
  exports: [EmailService],
})
export class EmailModule {}
