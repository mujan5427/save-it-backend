import { Module } from '@nestjs/common';
import { TelegramController } from './telegram.controller';
import { TelegramService } from './telegram.service';
import { BookmarksModule } from '../bookmarks/bookmarks.module';

@Module({
  imports: [BookmarksModule],
  controllers: [TelegramController],
  providers: [TelegramService],
})
export class TelegramModule {}
