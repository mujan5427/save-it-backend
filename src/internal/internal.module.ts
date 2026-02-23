import { Module } from '@nestjs/common';
import { BookmarksModule } from '../bookmarks/bookmarks.module';
import { InternalMicrolinkController } from './internal-microlink.controller';
import { InternalScrapeController } from './internal-scrape.controller';
import { InternalScrapeService } from './internal-scrape.service';
import { InternalScreenshotController } from './internal-screenshot.controller';
import { InternalScreenshotService } from './internal-screenshot.service';
import { InternalUrlsController } from './internal-urls.controller';

@Module({
  imports: [BookmarksModule],
  controllers: [
    InternalUrlsController,
    InternalMicrolinkController,
    InternalScrapeController,
    InternalScreenshotController,
  ],
  providers: [InternalScrapeService, InternalScreenshotService],
})
export class InternalModule {}
