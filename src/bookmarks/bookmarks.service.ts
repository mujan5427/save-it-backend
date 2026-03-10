import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { OgStatus } from '@prisma/client';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBookmarkDto } from './dto/create-bookmark.dto';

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

@Injectable()
export class BookmarksService {
  constructor(private readonly prisma: PrismaService) {}

  private isValidUrl(url: string): boolean {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  }

  async createCategory(name: string) {
    return this.prisma.category.create({
      data: { name },
    });
  }

  async getCategories() {
    return this.prisma.category.findMany({
      orderBy: { name: 'asc' },
    });
  }

  /** 更新分類名稱；分類不存在則 404。 */
  async updateCategory(id: string, name: string) {
    const category = await this.prisma.category.findUnique({
      where: { id },
    });
    if (!category) {
      throw new NotFoundException('Category not found');
    }
    return this.prisma.category.update({
      where: { id },
      data: { name },
    });
  }

  /** 批次刪除分類；任一分類不存在則 404。刪除後該分類下書籤的 category_id 由 DB ON DELETE SET NULL 自動清空。 */
  async deleteCategories(
    ids: string[],
  ): Promise<{ message: string; deletedCount: number }> {
    const found = await this.prisma.category.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    });
    if (found.length !== ids.length) {
      throw new NotFoundException('Category not found');
    }
    const result = await this.prisma.category.deleteMany({
      where: { id: { in: ids } },
    });
    return {
      message: 'Categories deleted',
      deletedCount: result.count,
    };
  }

  /** 將書籤加入或移出分類；僅書籤擁有者可操作。一個書籤僅能屬於一個分類。category_id 為 null 或省略表示移出分類。 */
  async assignBookmarkToCategory(
    bookmarkId: string,
    creator_email: string,
    category_id: string | null | undefined,
  ): Promise<{ message: string; category_id: string | null }> {
    const bookmark = await this.prisma.userBookmark.findFirst({
      where: { id: bookmarkId, creator_email, deletedAt: null },
    });
    if (!bookmark) {
      throw new NotFoundException('Bookmark not found');
    }
    const categoryIdToSet =
      category_id == null || category_id === '' ? null : category_id;
    if (categoryIdToSet != null) {
      const category = await this.prisma.category.findUnique({
        where: { id: categoryIdToSet },
      });
      if (!category) {
        throw new NotFoundException('Category not found');
      }
    }
    const updated = await this.prisma.userBookmark.update({
      where: { id: bookmarkId },
      data: { category_id: categoryIdToSet },
    });
    return {
      message: 'Bookmark category updated',
      category_id: updated.category_id,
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
    const category = await this.prisma.category.findUnique({
      where: { id: category_id },
    });
    if (!category) {
      throw new NotFoundException('Category not found');
    }
    return this.findBookmarksWhere(creator_email, { category_id });
  }

  private async findBookmarksWhere(
    creator_email: string,
    categoryFilter: { category_id: string | null },
  ): Promise<BookmarkListItem[]> {
    const rows = await this.prisma.userBookmark.findMany({
      where: { creator_email, deletedAt: null, ...categoryFilter },
      include: { url: true, category: true },
      orderBy: { createdAt: 'desc' },
    });
    return rows
      .filter(
        (ub): ub is typeof ub & { url: NonNullable<typeof ub.url> } =>
          ub.url != null,
      )
      .map((ub) => ({
        id: ub.id,
        creator_email: ub.creator_email,
        url: ub.url.original_url ?? ub.url.canonical_url,
        title: ub.url.title,
        description: ub.url.description,
        cover_photo_url: ub.url.cover_photo_url,
        thumbnail_url: ub.url.thumbnail_url,
        publisher: ub.url.publisher,
        og_status: ub.url.og_status,
        custom_title: ub.custom_title,
        custom_cover_photo_url: ub.custom_cover_photo_url,
        category_id: ub.category?.id ?? null,
        category_name: ub.category?.name ?? null,
        createdAt: ub.createdAt,
      }));
  }

  async createBookmark(
    createBookmarkDto: CreateBookmarkDto,
  ): Promise<CreateBookmarkResult> {
    if (!this.isValidUrl(createBookmarkDto.url)) {
      return { success: false, message: 'Invalid URL' };
    }

    const input = createBookmarkDto.url.trim();

    // Insert-or-get Url（unique on original_url）：先 create，若已存在則取得既有列，避免並發時重複建立 + 重複 enqueue
    let url: { id: string };
    let shouldEnqueue = false;
    try {
      url = await this.prisma.url.create({
        data: {
          original_url: input,
          og_status: OgStatus.pending,
        },
      });
      shouldEnqueue = true;
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        const target = (err.meta as { target?: string[] })?.target;
        if (target?.includes('original_url')) {
          url = await this.prisma.url.findFirstOrThrow({
            where: {
              OR: [{ original_url: input }, { canonical_url: input }],
            },
          });
          shouldEnqueue = false;
        } else {
          throw err;
        }
      } else {
        throw err;
      }
    }

    // 若同一使用者曾儲存過此 URL 且已軟刪除，則還原該列；否則建立新列
    const existing = await this.prisma.userBookmark.findFirst({
      where: {
        creator_email: createBookmarkDto.creator_email,
        url_id: url.id,
      },
    });
    if (existing) {
      if (existing.deletedAt != null) {
        await this.prisma.userBookmark.update({
          where: { id: existing.id },
          data: { deletedAt: null },
        });
        return {
          success: true,
          id: existing.id,
          urlId: url.id,
          shouldEnqueue: false,
        };
      }
      throw new ConflictException('Already saved');
    }

    const userBookmark = await this.prisma.userBookmark.create({
      data: {
        creator_email: createBookmarkDto.creator_email,
        url_id: url.id,
      },
    });
    console.log(
      '[BookmarksService] created user_bookmark id:',
      userBookmark.id,
      'url_id:',
      url.id,
    );
    return {
      success: true,
      id: userBookmark.id,
      urlId: url.id,
      shouldEnqueue,
    };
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
    const row = await this.prisma.userBookmark.findFirst({
      where: { id, creator_email, deletedAt: null },
    });
    if (!row) {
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
        custom_title: row.custom_title,
        custom_cover_photo_url: row.custom_cover_photo_url,
      };
    }
    const updated = await this.prisma.userBookmark.update({
      where: { id },
      data: updateData,
    });
    return {
      message: 'Bookmark custom data updated',
      custom_title: updated.custom_title,
      custom_cover_photo_url: updated.custom_cover_photo_url,
    };
  }

  /** 批次軟刪除：僅更新屬於該 creator_email 且尚未軟刪除的書籤，設 deletedAt。不屬於的 id 略過。 */
  async removeBookmarks(
    creator_email: string,
    ids: string[],
  ): Promise<{ message: string; deletedCount: number }> {
    const result = await this.prisma.userBookmark.updateMany({
      where: {
        id: { in: ids },
        creator_email,
        deletedAt: null,
      },
      data: { deletedAt: new Date() },
    });
    return {
      message: 'Bookmarks removed successfully',
      deletedCount: result.count,
    };
  }

  /** 計算指定 email 在 user_bookmarks.creator_email 中的未軟刪除筆數（internal 使用）。 */
  async countByCreatorEmail(creator_email: string): Promise<number> {
    const count = await this.prisma.userBookmark.count({
      where: {
        creator_email,
        deletedAt: null,
      },
    });
    return count;
  }

  /**
   * 認領一筆 Url 的 OG 處理權（僅當 og_status 為 pending 時設為 processing）。
   * 用於 Worker 水平擴展時避免多個 worker 同時處理同一筆。
   * 若認領過程發生錯誤（如 DB 異常），會盡力將該筆設為 error，避免永久停留在 pending。
   */
  async claimUrlForOg(urlId: string): Promise<{ claimed: boolean }> {
    try {
      const result = await this.prisma.url.updateMany({
        where: {
          id: urlId,
          og_status: OgStatus.pending,
        },
        data: { og_status: OgStatus.processing },
      });
      return { claimed: result.count > 0 };
    } catch (err) {
      await this.prisma.url
        .updateMany({
          where: {
            id: urlId,
            og_status: { in: [OgStatus.pending, OgStatus.processing] },
          },
          data: { og_status: OgStatus.error },
        })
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
    const existing = await this.prisma.url.findFirst({
      where: {
        id: urlId,
        og_status: { in: [OgStatus.pending, OgStatus.processing] },
      },
    });
    if (!existing) {
      throw new ConflictException(
        'Url not found or already processed (done/error)',
      );
    }

    const updateData: Prisma.UrlUpdateInput = {
      og_status: data.og_status as OgStatus,
    };
    if (data.canonical_url !== undefined)
      updateData.canonical_url = data.canonical_url;
    if (data.title !== undefined) updateData.title = data.title;
    if (data.description !== undefined)
      updateData.description = data.description;
    if (data.cover_photo_url !== undefined)
      updateData.cover_photo_url = data.cover_photo_url;
    if (data.thumbnail_url !== undefined)
      updateData.thumbnail_url = data.thumbnail_url;
    if (data.publisher !== undefined) updateData.publisher = data.publisher;

    try {
      return await this.prisma.url.update({
        where: { id: urlId },
        data: updateData,
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2025'
      ) {
        throw new NotFoundException('Url not found');
      }
      throw err;
    }
  }
}
