import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import {
  Pool,
  type PoolClient,
  type QueryResult,
  type QueryResultRow,
} from 'pg';

const DEFAULT_POOL_MAX = 20;
const DEFAULT_IDLE_TIMEOUT_MS = 30_000;
const DEFAULT_CONNECTION_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_USES = 7_500;
const SLOW_QUERY_MS = 1_000;

type ErrorDetails = {
  code?: string;
  message?: string;
  stack?: string;
};

function getEnvNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return parsed;
}

function getDatabaseUrl(): string {
  return process.env.DATABASE_URL ?? '';
}

function getErrorDetails(error: unknown): ErrorDetails {
  if (typeof error !== 'object' || error == null) {
    return {};
  }
  const candidate = error as Record<string, unknown>;
  return {
    code: typeof candidate.code === 'string' ? candidate.code : undefined,
    message:
      typeof candidate.message === 'string' ? candidate.message : undefined,
    stack: typeof candidate.stack === 'string' ? candidate.stack : undefined,
  };
}

@Injectable()
export class RawDbService implements OnModuleDestroy {
  private readonly logger = new Logger(RawDbService.name);
  private readonly pool: Pool;

  constructor() {
    this.pool = new Pool({
      connectionString: getDatabaseUrl(),
      max: getEnvNumber('DB_POOL_MAX', DEFAULT_POOL_MAX),
      idleTimeoutMillis: getEnvNumber(
        'DB_POOL_IDLE_TIMEOUT_MS',
        DEFAULT_IDLE_TIMEOUT_MS,
      ),
      connectionTimeoutMillis: getEnvNumber(
        'DB_POOL_CONNECTION_TIMEOUT_MS',
        DEFAULT_CONNECTION_TIMEOUT_MS,
      ),
      maxUses: getEnvNumber('DB_POOL_MAX_USES', DEFAULT_MAX_USES),
    });

    this.pool.on('error', (error) => {
      this.logger.error(
        `[RawDb] Unexpected idle client error: ${error.message}`,
        error.stack,
      );
    });
  }

  async query<Row extends QueryResultRow = QueryResultRow>(
    text: string,
    params: readonly unknown[] = [],
  ): Promise<QueryResult<Row>> {
    const startedAt = Date.now();
    try {
      const result = await this.pool.query<Row>(text, [...params]);
      const duration = Date.now() - startedAt;
      if (duration > SLOW_QUERY_MS) {
        this.logger.warn(`[RawDb] Slow query detected: duration=${duration}ms`);
      }
      this.logPoolStats('query');
      return result;
    } catch (error: unknown) {
      const duration = Date.now() - startedAt;
      const details = getErrorDetails(error);
      this.logger.error(
        `[RawDb] Query failed: duration=${duration}ms code=${details.code} message=${details.message}`,
        details.stack,
      );
      this.logPoolStats('query_error');
      throw error;
    }
  }

  async tx<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    const startedAt = Date.now();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError: unknown) {
        const details = getErrorDetails(rollbackError);
        this.logger.error(
          `[RawDb] Transaction rollback failed: code=${details.code} message=${details.message}`,
          details.stack,
        );
      }
      throw error;
    } finally {
      client.release();
      const duration = Date.now() - startedAt;
      this.logPoolStats(`tx_done(${duration}ms)`);
    }
  }

  async onModuleDestroy() {
    this.logger.log('[RawDb] Closing postgres connection pool...');
    await this.pool.end();
    this.logger.log('[RawDb] Postgres connection pool closed');
  }

  private logPoolStats(event: string) {
    this.logger.debug(
      `[RawDb] ${event} poolStats total=${this.pool.totalCount} idle=${this.pool.idleCount} waiting=${this.pool.waitingCount}`,
    );
  }
}
