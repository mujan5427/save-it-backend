import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '.prisma/client';

/**
 * 使用 Supabase pooler (PgBouncer) 時限制 Prisma 連線數。
 * 若 DATABASE_URL 未含 connection_limit，自動加上 connection_limit=3，
 * 避免 connection_limit=1 時單一連線被佔用導致其他請求 P2024 timeout。
 */
function getDatasourceUrl(): string {
  const url = process.env.DATABASE_URL ?? '';
  if (!url) return url;
  if (/[?&]connection_limit=/.test(url)) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}connection_limit=3`;
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({
      datasources: {
        db: { url: getDatasourceUrl() },
      },
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
