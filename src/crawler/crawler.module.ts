import { Module } from '@nestjs/common';
import { CrawlerController } from './crawler.controller';
import { CrawlerService } from './crawler.service';
import { BookmarksModule } from '../bookmarks/bookmarks.module';
import { InternalSecretGuard } from '../internal/guards/internal-secret.guard';

@Module({
  imports: [BookmarksModule],
  controllers: [CrawlerController],
  providers: [CrawlerService, InternalSecretGuard],
  exports: [CrawlerService],
})
export class CrawlerModule {}
