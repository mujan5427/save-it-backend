import { Module } from '@nestjs/common';
import { BookmarksModule } from '../bookmarks/bookmarks.module';
import { InternalMicrolinkController } from './internal-microlink.controller';
import { InternalScrapeController } from './internal-scrape.controller';
import { InternalScrapeService } from './internal-scrape.service';
import { InternalScreenshotController } from './internal-screenshot.controller';
import { InternalScreenshotService } from './internal-screenshot.service';
import { InternalDownloadImageController } from './internal-download-image.controller';
import { InternalDownloadImageService } from './internal-download-image.service';
import { InternalUrlsController } from './internal-urls.controller';
import { R2UploadService } from './r2-upload.service';

@Module({
  imports: [BookmarksModule],
  controllers: [
    InternalUrlsController,
    InternalMicrolinkController,
    InternalScrapeController,
    InternalScreenshotController,
    InternalDownloadImageController,
  ],
  providers: [
    InternalScrapeService,
    InternalScreenshotService,
    R2UploadService,
    InternalDownloadImageService,
  ],
  exports: [R2UploadService],
})
export class InternalModule {}
