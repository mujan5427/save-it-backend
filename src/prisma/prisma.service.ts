import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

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
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({
      datasources: {
        db: { url: getDatasourceUrl() },
      },
      log: ['info', 'warn', 'error'],
    });

    (this as any).$use(async (params, next) => {
      const start = Date.now();

      try {
        const result = await next(params);
        const duration = Date.now() - start;

        // 慢查詢監控：超過 1 秒才記錄
        if (duration > 1000) {
          this.logger.warn(
            `Slow query detected: model=${params.model} action=${params.action} duration=${duration}ms`,
          );
        }

        return result;
      } catch (error: any) {
        const duration = Date.now() - start;
        const code = error?.code;

        this.logger.error(
          `Prisma error: model=${params.model} action=${params.action} duration=${duration}ms code=${code} message=${error?.message}`,
          error?.stack,
        );

        throw error;
      }
    });
  }

  async onModuleInit() {
    this.logger.log('Connecting to Prisma...');
    await this.$connect();
    this.logger.log('Prisma connected');
  }

  async onModuleDestroy() {
    this.logger.log('Disconnecting Prisma...');
    await this.$disconnect();
    this.logger.log('Prisma disconnected');
  }
}
