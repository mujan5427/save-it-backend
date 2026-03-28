import { Module } from '@nestjs/common';
import { BookmarksModule } from '../bookmarks/bookmarks.module';
import { CloudflareQueueModule } from '../cloudflare-queue/cloudflare-queue.module';
import { EmailModule } from '../email/email.module';
import { InternalScrapeController } from './internal-scrape.controller';
import { InternalScrapeService } from './internal-scrape.service';
import { InternalScrapeBrowserController } from './internal-scrape-browser.controller';
import { InternalScreenshotService } from './internal-screenshot.service';
import { InternalDownloadImageController } from './internal-download-image.controller';
import { InternalDownloadImageService } from './internal-download-image.service';
import { InternalUrlsController } from './internal-urls.controller';
import { R2UploadService } from './r2-upload.service';
import { InternalEmailController } from './internal-email.controller';
import { InternalBookmarksController } from './internal-bookmarks.controller';
import { InternalNotesParticipantsController } from './internal-notes-participants.controller';
import { NotesModule } from '../notes/notes.module';

@Module({
  imports: [BookmarksModule, CloudflareQueueModule, EmailModule, NotesModule],
  controllers: [
    InternalNotesParticipantsController,
    InternalBookmarksController,
    InternalUrlsController,
    InternalScrapeController,
    InternalScrapeBrowserController,
    InternalDownloadImageController,
    InternalEmailController,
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
