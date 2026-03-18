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
  /** 簡單的 N+1 偵測用計數器（依 model + action 聚合，儲存最近的查詢時間戳） */
  private readonly nPlusOneTracker = new Map<string, number[]>();

  constructor() {
    super({
      datasources: {
        db: { url: getDatasourceUrl() },
      },
      log: ['info', 'warn', 'error'],
    });

    const self: any = this;

    if (typeof self.$use !== 'function') {
      this.logger.warn(
        'Prisma middleware `$use` is not available in this Prisma version; query monitoring is disabled.',
      );
      return;
    }

    self.$use(async (params, next) => {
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

        // 簡單 N+1 偵測：短時間內對同一 model + action 重複大量查詢
        const model = params.model ?? 'unknown';
        const action = params.action ?? 'unknown';
        const key = `${model}:${action}`;
        const now = Date.now();
        const windowMs = 2000; // 2 秒時間窗
        const threshold = 20; // 超過 20 次視為可疑

        const arr = this.nPlusOneTracker.get(key) ?? [];
        const recent = arr.filter((ts) => now - ts <= windowMs);
        recent.push(now);
        this.nPlusOneTracker.set(key, recent);

        if (recent.length === threshold) {
          this.logger.warn(
            `Potential N+1 query pattern detected: model=${model} action=${action} count=${recent.length} window=${windowMs}ms`,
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
