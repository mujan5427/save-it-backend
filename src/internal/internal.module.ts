import { Module } from '@nestjs/common';
import { BookmarksModule } from '../bookmarks/bookmarks.module';
import { InternalBookmarksController } from './internal-bookmarks.controller';

@Module({
  imports: [BookmarksModule],
  controllers: [InternalBookmarksController],
})
export class InternalModule {}
