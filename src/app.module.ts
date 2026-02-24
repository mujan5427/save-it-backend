import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { BookmarksModule } from './bookmarks/bookmarks.module';
import { PlatformsModule } from './platforms/platforms.module';
import { EmailModule } from './email/email.module';
import { InternalModule } from './internal/internal.module';
import { CloudflareQueueModule } from './cloudflare-queue/cloudflare-queue.module';
import { UploadsModule } from './uploads/uploads.module';
import { ScreenshotsController } from './screenshots/screenshots.controller';
import { ImagesController } from './images/images.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    PrismaModule,
    BookmarksModule,
    PlatformsModule,
    EmailModule,
    InternalModule,
    CloudflareQueueModule,
    UploadsModule,
  ],
  controllers: [AppController, ScreenshotsController, ImagesController],
  providers: [AppService],
})
export class AppModule {}
