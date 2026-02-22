import { Module } from '@nestjs/common';
import { BookmarksModule } from '../bookmarks/bookmarks.module';
import { InternalMicrolinkController } from './internal-microlink.controller';
import { InternalUrlsController } from './internal-urls.controller';

@Module({
  imports: [BookmarksModule],
  controllers: [InternalUrlsController, InternalMicrolinkController],
})
export class InternalModule {}
