import { Module } from '@nestjs/common';
import { BookmarksService } from './bookmarks.service';
import { BookmarksController } from './bookmarks.controller';
import { CloudflareQueueModule } from '../cloudflare-queue/cloudflare-queue.module';

@Module({
  imports: [CloudflareQueueModule],
  controllers: [BookmarksController],
  providers: [BookmarksService],
  exports: [BookmarksService],
})
export class BookmarksModule {}
