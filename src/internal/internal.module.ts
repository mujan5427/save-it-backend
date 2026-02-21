import { Module } from '@nestjs/common';
import { BookmarksModule } from '../bookmarks/bookmarks.module';
import { InternalUrlsController } from './internal-urls.controller';

@Module({
  imports: [BookmarksModule],
  controllers: [InternalUrlsController],
})
export class InternalModule {}
