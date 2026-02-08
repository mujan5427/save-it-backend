import { Module } from '@nestjs/common';
import { BookmarksService } from './bookmarks.service';
import { BookmarksController } from './bookmarks.controller';
import { SupabaseService } from '../supabase/supabase.service';

@Module({
  controllers: [BookmarksController],
  providers: [BookmarksService, SupabaseService],
  exports: [BookmarksService],
})
export class BookmarksModule {}
