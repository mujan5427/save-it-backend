import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { SupabaseAuthGuard } from './auth/guards/supabase-auth.guard';
import { PrismaModule } from './prisma/prisma.module';
import { BookmarksModule } from './bookmarks/bookmarks.module';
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
    EmailModule,
    InternalModule,
    CloudflareQueueModule,
    UploadsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: SupabaseAuthGuard },
  ],
})
export class AppModule {}
