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

function createExtendedPrismaClient(
  logger: Logger,
  nPlusOneTracker: Map<string, number[]>,
) {
  return new PrismaClient({
    datasources: {
      db: { url: getDatasourceUrl() },
    },
    log: ['info', 'warn', 'error'],
  }).$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const start = Date.now();

          try {
            const result = await query(args);
            const duration = Date.now() - start;

            // 慢查詢監控：超過 1 秒才記錄
            if (duration > 1000) {
              logger.warn(
                `[Prisma Client] Slow query detected: model=${model} action=${operation} duration=${duration}ms`,
              );
            }

            // 簡單 N+1 偵測：短時間內對同一 model + action 重複大量查詢
            const modelName = model ?? 'unknown';
            const actionName = operation ?? 'unknown';
            const key = `${modelName}:${actionName}`;
            const now = Date.now();
            const windowMs = 2000; // 2 秒時間窗
            const threshold = 20; // 超過 20 次視為可疑

            const arr = nPlusOneTracker.get(key) ?? [];
            const recent = arr.filter((ts) => now - ts <= windowMs);
            recent.push(now);
            nPlusOneTracker.set(key, recent);

            if (recent.length === threshold) {
              logger.warn(
                `[Prisma Client] Potential N+1 query pattern detected: model=${modelName} action=${actionName} count=${recent.length} window=${windowMs}ms`,
              );
            }

            return result;
          } catch (error: any) {
            const duration = Date.now() - start;
            const code = error?.code;

            logger.error(
              `Prisma error: model=${model} action=${operation} duration=${duration}ms code=${code} message=${error?.message}`,
              error?.stack,
            );

            throw error;
          }
        },
      },
    },
  });
}

type ExtendedPrismaClient = ReturnType<typeof createExtendedPrismaClient>;

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  /** 簡單的 N+1 偵測用計數器（依 model + action 聚合，儲存最近的查詢時間戳） */
  private readonly nPlusOneTracker = new Map<string, number[]>();
  private readonly client: ExtendedPrismaClient;

  constructor() {
    this.client = createExtendedPrismaClient(this.logger, this.nPlusOneTracker);

    return new Proxy(this, {
      get: (target, prop, receiver) => {
        if (prop in target) {
          return Reflect.get(target, prop, receiver);
        }
        return Reflect.get(target.client as object, prop, receiver);
      },
    });
  }

  async onModuleInit() {
    this.logger.log('[Prisma Client] Connecting to Prisma...');
    await this.client.$connect();
    this.logger.log('[Prisma Client] Prisma connected');
  }

  async onModuleDestroy() {
    this.logger.log('[Prisma Client] Disconnecting Prisma...');
    await this.client.$disconnect();
    this.logger.log('[Prisma Client] Prisma disconnected');
  }
}

export interface PrismaService extends ExtendedPrismaClient {}
