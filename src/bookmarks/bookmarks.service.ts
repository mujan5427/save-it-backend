import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { OgStatus } from '@prisma/client';
import { RawDbService } from '../pg-driver/raw-db.service';

/** 書籤列表項形狀（id 為 user_bookmark.id，url 相關欄位來自 urls 表，自訂欄位來自 user_bookmarks） */
export type BookmarkListItem = {
  id: string;
  creator_email: string;
  url: string;
  title: string | null;
  description: string | null;
  cover_photo_url: string | null;
  thumbnail_url: string | null;
  publisher: string | null;
  og_status: OgStatus;
  custom_title: string | null;
  custom_cover_photo_url: string | null;
  category_id: string | null;
  category_name: string | null;
  createdAt: Date;
};

export type CreateBookmarkResult =
  | { success: true; id: string; urlId?: string; shouldEnqueue?: boolean }
  | { success: false; message: string };

type CreateBookmarkInput = {
  url: string;
  creator_email: string;
};

type CategoryRow = {
  id: string;
  creator_email: string;
  name: string;
  createdAt: Date;
};

type UrlIdentityRow = {
  id: string;
};

type BookmarkIdentityRow = {
  id: string;
  deletedAt: Date | null;
};

type UrlRow = {
  id: string;
  original_url: string;
  canonical_url: string | null;
  title: string | null;
  description: string | null;
  cover_photo_url: string | null;
  thumbnail_url: string | null;
  publisher: string | null;
  og_status: OgStatus;
  createdAt: Date;
  updatedAt: Date;
};

type PgErrorDetails = {
  code?: string;
  constraint?: string;
};

const UUID_V4_AND_VARIANTS_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getPgErrorDetails(error: unknown): PgErrorDetails {
  if (typeof error !== 'object' || error == null) {
    return {};
  }
  const candidate = error as Record<string, unknown>;
  return {
    code: typeof candidate.code === 'string' ? candidate.code : undefined,
    constraint:
      typeof candidate.constraint === 'string'
        ? candidate.constraint
        : undefined,
  };
}

@Injectable()
export class BookmarksService {
  constructor(private readonly rawDb: RawDbService) {}

  private isValidUrl(url: string): boolean {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  }

  private ensureUuid(id: string, fieldName: string): void {
    if (!UUID_V4_AND_VARIANTS_REGEX.test(id)) {
      throw new BadRequestException(`${fieldName} must be a valid UUID`);
    }
  }

  private ensureUuidArray(ids: string[], fieldName: string): void {
    if (ids.length === 0) {
      throw new BadRequestException(`${fieldName} must not be empty`);
    }
    for (const id of ids) {
      this.ensureUuid(id, fieldName);
    }
  }

  async createCategory(creator_email: string, name: string) {
    const result = await this.rawDb.query<CategoryRow>(
      `
      INSERT INTO categories (creator_email, name)
      VALUES ($1, $2)
      RETURNING id, creator_email, name, "createdAt"
      `,
      [creator_email, name],
    );
    return result.rows[0];
  }

  async getCategories(creator_email: string) {
    const result = await this.rawDb.query<CategoryRow>(
      `
      SELECT id, creator_email, name, "createdAt"
      FROM categories
      WHERE creator_email = $1
      ORDER BY name ASC
      `,
      [creator_email],
    );
    return result.rows;
  }

  /** 更新分類名稱；分類不存在則 404。 */
  async updateCategory(creator_email: string, id: string, name: string) {
    this.ensureUuid(id, 'id');

    const result = await this.rawDb.query<CategoryRow>(
      `
      UPDATE categories
      SET name = $1
      WHERE id = $2
        AND creator_email = $3
      RETURNING id, creator_email, name, "createdAt"
      `,
      [name, id, creator_email],
    );
    if (result.rowCount === 0) {
      throw new NotFoundException('Category not found');
    }
    return result.rows[0];
  }

  /** 批次刪除分類；任一分類不存在則 404。刪除後該分類下書籤的 category_id 由 DB ON DELETE SET NULL 自動清空。 */
  async deleteCategories(
    creator_email: string,
    ids: string[],
  ): Promise<{ message: string; deletedCount: number }> {
    this.ensureUuidArray(ids, 'ids');

    const found = await this.rawDb.query<{ id: string }>(
      `
      SELECT id
      FROM categories
      WHERE id = ANY($1::uuid[])
        AND creator_email = $2
      `,
      [ids, creator_email],
    );
    if (found.rows.length !== ids.length) {
      throw new NotFoundException('Category not found');
    }
    const result = await this.rawDb.query(
      `
      DELETE FROM categories
      WHERE id = ANY($1::uuid[])
        AND creator_email = $2
      `,
      [ids, creator_email],
    );
    return {
      message: 'Categories deleted',
      deletedCount: result.rowCount ?? 0,
    };
  }

  /** 將書籤加入或移出分類；僅書籤擁有者可操作。一個書籤僅能屬於一個分類。category_id 為 null 或省略表示移出分類。 */
  async assignBookmarkToCategory(
    bookmarkId: string,
    creator_email: string,
    category_id: string | null | undefined,
  ): Promise<{ message: string; category_id: string | null }> {
    this.ensureUuid(bookmarkId, 'bookmarkId');

    const bookmark = await this.rawDb.query<{ id: string }>(
      `
      SELECT id
      FROM user_bookmarks
      WHERE id = $1
        AND creator_email = $2
        AND "deletedAt" IS NULL
      LIMIT 1
      `,
      [bookmarkId, creator_email],
    );
    if (bookmark.rowCount === 0) {
      throw new NotFoundException('Bookmark not found');
    }
    const categoryIdToSet =
      category_id == null || category_id === '' ? null : category_id;
    if (categoryIdToSet != null) {
      this.ensureUuid(categoryIdToSet, 'category_id');

      const category = await this.rawDb.query<{ id: string }>(
        `
        SELECT id
        FROM categories
        WHERE id = $1
          AND creator_email = $2
        LIMIT 1
        `,
        [categoryIdToSet, creator_email],
      );
      if (category.rowCount === 0) {
        throw new NotFoundException('Category not found');
      }
    }
    const updated = await this.rawDb.query<{ category_id: string | null }>(
      `
      UPDATE user_bookmarks
      SET category_id = $1
      WHERE id = $2
        AND creator_email = $3
        AND "deletedAt" IS NULL
      RETURNING category_id
      `,
      [categoryIdToSet, bookmarkId, creator_email],
    );
    if (updated.rowCount === 0) {
      throw new NotFoundException('Bookmark not found');
    }
    return {
      message: 'Bookmark category updated',
      category_id: updated.rows[0].category_id,
    };
  }

  /** 依 creator_email 查詢書籤，回傳陣列（依 createdAt 降序），含 url 的 original_url, canonical_url, title, description, cover_photo_url, thumbnail_url, publisher, og_status。排除已軟刪除的書籤。僅回傳 category_id 非 null 的項目。 */
  async findByCreatorEmail(creator_email: string): Promise<BookmarkListItem[]> {
    return this.findBookmarksWhere(creator_email, { category_id: null });
  }

  /** 依指定分類取得該使用者的書籤列表，回傳結構同 GET /bookmarks。分類不存在則 404。 */
  async findByCreatorEmailAndCategoryId(
    creator_email: string,
    category_id: string,
  ): Promise<BookmarkListItem[]> {
    this.ensureUuid(category_id, 'category_id');

    const category = await this.rawDb.query<{ id: string }>(
      `
      SELECT id
      FROM categories
      WHERE id = $1
        AND creator_email = $2
      LIMIT 1
      `,
      [category_id, creator_email],
    );
    if (category.rowCount === 0) {
      throw new NotFoundException('Category not found');
    }
    return this.findBookmarksWhere(creator_email, { category_id });
  }

  private async findBookmarksWhere(
    creator_email: string,
    categoryFilter: { category_id: string | null },
  ): Promise<BookmarkListItem[]> {
    const queryText =
      categoryFilter.category_id === null
        ? `
          SELECT
            ub.id,
            ub.creator_email,
            COALESCE(u.original_url, u.canonical_url) AS url,
            u.title,
            u.description,
            u.cover_photo_url,
            u.thumbnail_url,
            u.publisher,
            u.og_status,
            ub.custom_title,
            ub.custom_cover_photo_url,
            c.id AS category_id,
            c.name AS category_name,
            ub."createdAt" AS "createdAt"
          FROM user_bookmarks ub
          JOIN urls u
            ON u.id = ub.url_id
          LEFT JOIN categories c
            ON c.id = ub.category_id
           AND c.creator_email = ub.creator_email
          WHERE ub.creator_email = $1
            AND ub."deletedAt" IS NULL
            AND ub.category_id IS NULL
          ORDER BY ub."createdAt" DESC
        `
        : `
          SELECT
            ub.id,
            ub.creator_email,
            COALESCE(u.original_url, u.canonical_url) AS url,
            u.title,
            u.description,
            u.cover_photo_url,
            u.thumbnail_url,
            u.publisher,
            u.og_status,
            ub.custom_title,
            ub.custom_cover_photo_url,
            c.id AS category_id,
            c.name AS category_name,
            ub."createdAt" AS "createdAt"
          FROM user_bookmarks ub
          JOIN urls u
            ON u.id = ub.url_id
          LEFT JOIN categories c
            ON c.id = ub.category_id
           AND c.creator_email = ub.creator_email
          WHERE ub.creator_email = $1
            AND ub."deletedAt" IS NULL
            AND ub.category_id = $2
          ORDER BY ub."createdAt" DESC
        `;

    const params =
      categoryFilter.category_id === null
        ? [creator_email]
        : [creator_email, categoryFilter.category_id];

    const rows = await this.rawDb.query<BookmarkListItem>(queryText, params);
    return rows.rows;
  }

  async createBookmark(
    createBookmarkDto: CreateBookmarkInput,
  ): Promise<CreateBookmarkResult> {
    if (!this.isValidUrl(createBookmarkDto.url)) {
      return { success: false, message: 'Invalid URL' };
    }

    const input = createBookmarkDto.url.trim();

    return this.rawDb.tx(async (client) => {
      let url: UrlIdentityRow | undefined;
      let shouldEnqueue = false;

      try {
        const createdUrl = await client.query<UrlIdentityRow>(
          `
          INSERT INTO urls (original_url, og_status, "updatedAt")
          VALUES ($1, $2, NOW())
          RETURNING id
          `,
          [input, OgStatus.pending],
        );
        url = createdUrl.rows[0];
        shouldEnqueue = true;
      } catch (error: unknown) {
        const details = getPgErrorDetails(error);
        const isUniqueViolation =
          details.code === '23505' &&
          details.constraint === 'urls_original_url_key';
        if (!isUniqueViolation) {
          throw error;
        }

        const existingUrl = await client.query<UrlIdentityRow>(
          `
          SELECT id
          FROM urls
          WHERE original_url = $1 OR canonical_url = $1
          LIMIT 1
          `,
          [input],
        );
        url = existingUrl.rows[0];
        shouldEnqueue = false;
      }

      if (!url) {
        throw new NotFoundException('Url not found');
      }

      const existingBookmark = await client.query<BookmarkIdentityRow>(
        `
        SELECT id, "deletedAt"
        FROM user_bookmarks
        WHERE creator_email = $1
          AND url_id = $2
        LIMIT 1
        `,
        [createBookmarkDto.creator_email, url.id],
      );

      if (existingBookmark.rowCount && existingBookmark.rows[0]) {
        const existing = existingBookmark.rows[0];
        if (existing.deletedAt != null) {
          await client.query(
            `
            UPDATE user_bookmarks
            SET "deletedAt" = NULL
            WHERE id = $1
            `,
            [existing.id],
          );
          return {
            success: true as const,
            id: existing.id,
            urlId: url.id,
            shouldEnqueue: false,
          };
        }
        throw new ConflictException('Already saved');
      }

      try {
        const userBookmark = await client.query<{ id: string }>(
          `
          INSERT INTO user_bookmarks (creator_email, url_id)
          VALUES ($1, $2)
          RETURNING id
          `,
          [createBookmarkDto.creator_email, url.id],
        );
        return {
          success: true as const,
          id: userBookmark.rows[0].id,
          urlId: url.id,
          shouldEnqueue,
        };
      } catch (error: unknown) {
        const details = getPgErrorDetails(error);
        if (details.code === '23505') {
          throw new ConflictException('Already saved');
        }
        throw error;
      }
    });
  }

  /** 更新書籤自訂標題與圖片：僅允許更新屬於該 creator_email 且未軟刪除的書籤；空字串正規化為 null。 */
  async updateBookmarkCustom(
    id: string,
    creator_email: string,
    data: {
      custom_title?: string | null;
      custom_cover_photo_url?: string | null;
    },
  ): Promise<{
    message: string;
    custom_title: string | null;
    custom_cover_photo_url: string | null;
  }> {
    const row = await this.rawDb.query<{
      custom_title: string | null;
      custom_cover_photo_url: string | null;
    }>(
      `
      SELECT custom_title, custom_cover_photo_url
      FROM user_bookmarks
      WHERE id = $1
        AND creator_email = $2
        AND "deletedAt" IS NULL
      LIMIT 1
      `,
      [id, creator_email],
    );
    if (row.rowCount === 0) {
      throw new NotFoundException('Bookmark not found');
    }

    const updateData: {
      custom_title?: string | null;
      custom_cover_photo_url?: string | null;
    } = {};
    if (data.custom_title !== undefined) {
      updateData.custom_title =
        data.custom_title === '' ? null : data.custom_title;
    }
    if (data.custom_cover_photo_url !== undefined) {
      updateData.custom_cover_photo_url =
        data.custom_cover_photo_url === '' ? null : data.custom_cover_photo_url;
    }
    if (Object.keys(updateData).length === 0) {
      return {
        message: 'Bookmark custom data updated',
        custom_title: row.rows[0].custom_title,
        custom_cover_photo_url: row.rows[0].custom_cover_photo_url,
      };
    }

    const setClauses: string[] = [];
    const params: unknown[] = [];

    if (Object.prototype.hasOwnProperty.call(updateData, 'custom_title')) {
      params.push(updateData.custom_title ?? null);
      setClauses.push(`custom_title = $${params.length}`);
    }
    if (
      Object.prototype.hasOwnProperty.call(updateData, 'custom_cover_photo_url')
    ) {
      params.push(updateData.custom_cover_photo_url ?? null);
      setClauses.push(`custom_cover_photo_url = $${params.length}`);
    }

    params.push(id);
    const idParam = params.length;
    params.push(creator_email);
    const emailParam = params.length;

    const updated = await this.rawDb.query<{
      custom_title: string | null;
      custom_cover_photo_url: string | null;
    }>(
      `
      UPDATE user_bookmarks
      SET ${setClauses.join(', ')}
      WHERE id = $${idParam}
        AND creator_email = $${emailParam}
        AND "deletedAt" IS NULL
      RETURNING custom_title, custom_cover_photo_url
      `,
      params,
    );
    if (updated.rowCount === 0) {
      throw new NotFoundException('Bookmark not found');
    }

    return {
      message: 'Bookmark custom data updated',
      custom_title: updated.rows[0].custom_title,
      custom_cover_photo_url: updated.rows[0].custom_cover_photo_url,
    };
  }

  /** 批次軟刪除：僅更新屬於該 creator_email 且尚未軟刪除的書籤，設 deletedAt 並清空 category_id。不屬於的 id 略過。 */
  async removeBookmarks(
    creator_email: string,
    ids: string[],
  ): Promise<{ message: string; deletedCount: number }> {
    this.ensureUuidArray(ids, 'ids');

    const result = await this.rawDb.query(
      `
      UPDATE user_bookmarks
      SET "deletedAt" = NOW(),
          category_id = NULL
      WHERE creator_email = $1
        AND "deletedAt" IS NULL
        AND id = ANY($2::uuid[])
      `,
      [creator_email, ids],
    );
    return {
      message: 'Bookmarks removed successfully',
      deletedCount: result.rowCount ?? 0,
    };
  }

  /** 計算指定 email 在 user_bookmarks.creator_email 中的未軟刪除筆數（internal 使用）。 */
  async countByCreatorEmail(creator_email: string): Promise<number> {
    const result = await this.rawDb.query<{ count: string }>(
      `
      SELECT COUNT(*)::text AS count
      FROM user_bookmarks
      WHERE creator_email = $1
        AND "deletedAt" IS NULL
      `,
      [creator_email],
    );
    return Number(result.rows[0].count);
  }

  /**
   * 認領一筆 Url 的 OG 處理權（僅當 og_status 為 pending 時設為 processing）。
   * 用於 Worker 水平擴展時避免多個 worker 同時處理同一筆。
   * 若認領過程發生錯誤（如 DB 異常），會盡力將該筆設為 error，避免永久停留在 pending。
   */
  async claimUrlForOg(urlId: string): Promise<{ claimed: boolean }> {
    this.ensureUuid(urlId, 'urlId');

    try {
      const result = await this.rawDb.query(
        `
        UPDATE urls
        SET og_status = $1, "updatedAt" = NOW()
        WHERE id = $2
          AND og_status = $3
        `,
        [OgStatus.processing, urlId, OgStatus.pending],
      );
      return { claimed: (result.rowCount ?? 0) > 0 };
    } catch (err) {
      await this.rawDb
        .query(
          `
          UPDATE urls
          SET og_status = $1, "updatedAt" = NOW()
          WHERE id = $2
            AND og_status = ANY($3::"OgStatus"[])
          `,
          [OgStatus.error, urlId, [OgStatus.pending, OgStatus.processing]],
        )
        .catch(() => {
          /* 盡力設為 error，失敗則忽略，避免覆蓋原始錯誤 */
        });
      throw err;
    }
  }

  /**
   * 依 url_id 更新 urls 表的 OG 欄位（internal 使用）。
   * 僅允許在 og_status 為 pending 或 processing 時更新，避免已被其他 worker 完成的列被覆寫。
   */
  async updateUrlOg(
    urlId: string,
    data: {
      canonical_url?: string;
      title?: string;
      description?: string;
      cover_photo_url?: string;
      thumbnail_url?: string;
      publisher?: string;
      og_status: 'done' | 'error';
    },
  ) {
    this.ensureUuid(urlId, 'urlId');

    const setClauses: string[] = ['og_status = $1'];
    const params: unknown[] = [data.og_status];

    if (data.canonical_url !== undefined) {
      params.push(data.canonical_url);
      setClauses.push(`canonical_url = $${params.length}`);
    }
    if (data.title !== undefined) {
      params.push(data.title);
      setClauses.push(`title = $${params.length}`);
    }
    if (data.description !== undefined) {
      params.push(data.description);
      setClauses.push(`description = $${params.length}`);
    }
    if (data.cover_photo_url !== undefined) {
      params.push(data.cover_photo_url);
      setClauses.push(`cover_photo_url = $${params.length}`);
    }
    if (data.thumbnail_url !== undefined) {
      params.push(data.thumbnail_url);
      setClauses.push(`thumbnail_url = $${params.length}`);
    }
    if (data.publisher !== undefined) {
      params.push(data.publisher);
      setClauses.push(`publisher = $${params.length}`);
    }

    params.push(urlId);
    const urlIdParam = params.length;
    params.push([OgStatus.pending, OgStatus.processing]);
    const allowedStatusParam = params.length;

    const updated = await this.rawDb.query<UrlRow>(
      `
      UPDATE urls
      SET ${setClauses.join(', ')}, "updatedAt" = NOW()
      WHERE id = $${urlIdParam}
        AND og_status = ANY($${allowedStatusParam}::"OgStatus"[])
      RETURNING
        id,
        original_url,
        canonical_url,
        title,
        description,
        cover_photo_url,
        thumbnail_url,
        publisher,
        og_status,
        "createdAt",
        "updatedAt"
      `,
      params,
    );

    if (updated.rowCount === 0) {
      throw new ConflictException(
        'Url not found or already processed (done/error)',
      );
    }

    return updated.rows[0];
  }
}
