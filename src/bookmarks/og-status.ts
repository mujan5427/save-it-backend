/**
 * 對應 `prisma/schema.prisma` 的 `enum OgStatus` 與 Postgres `OgStatus`。
 * 若 schema 變更，請同步更新此檔。
 */
export const OgStatus = {
  pending: 'pending',
  processing: 'processing',
  done: 'done',
  error: 'error',
} as const;

export type OgStatus = (typeof OgStatus)[keyof typeof OgStatus];
