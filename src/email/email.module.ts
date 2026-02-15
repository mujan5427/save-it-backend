import { Module } from '@nestjs/common';
import { BookmarksModule } from '../bookmarks/bookmarks.module';
import { EmailController } from './email.controller';
import { EmailService } from './email.service';

@Module({
  imports: [BookmarksModule],
  controllers: [EmailController],
  providers: [EmailService],
})
export class EmailModule {}
