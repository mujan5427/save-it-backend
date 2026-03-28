import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { SupabaseAuthGuard } from './auth/guards/supabase-auth.guard';
import { PgDriverModule } from './pg-driver/pg-driver.module';
import { BookmarksModule } from './bookmarks/bookmarks.module';
import { EmailModule } from './email/email.module';
import { InternalModule } from './internal/internal.module';
import { CloudflareQueueModule } from './cloudflare-queue/cloudflare-queue.module';
import { UploadsModule } from './uploads/uploads.module';
import { NotesModule } from './notes/notes.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    PgDriverModule,
    BookmarksModule,
    EmailModule,
    InternalModule,
    CloudflareQueueModule,
    UploadsModule,
    NotesModule,
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: SupabaseAuthGuard }],
})
export class AppModule {}
