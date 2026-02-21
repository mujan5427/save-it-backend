import { Module } from '@nestjs/common';
import { BookmarksModule } from '../bookmarks/bookmarks.module';
import { InternalBookmarksController } from './internal-bookmarks.controller';
import { InternalUrlsController } from './internal-urls.controller';

@Module({
  imports: [BookmarksModule],
  controllers: [InternalBookmarksController, InternalUrlsController],
})
export class InternalModule {}
