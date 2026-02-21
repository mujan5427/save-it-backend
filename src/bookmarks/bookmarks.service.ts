import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { OgStatus } from '@prisma/client';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBookmarkDto } from './dto/create-bookmark.dto';

/** 書籤列表項形狀（與原 Bookmark 相容，id 為 user_bookmark.id） */
export type BookmarkListItem = {
  id: string;
  url: string;
  creator_email: string;
  cover_photo_url: string | null;
  title: string | null;
  description: string | null;
  og_status: OgStatus;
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

  /** 依 creator_email 查詢書籤，回傳陣列（依 createdAt 降序），形狀與原 Bookmark 相容 */
  async findByCreatorEmail(creator_email: string): Promise<BookmarkListItem[]> {
    const rows = await this.prisma.userBookmark.findMany({
      where: { creator_email },
      include: { url: true },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((ub) => ({
      id: ub.id,
      url: ub.url.canonical_url ?? ub.url.original_url,
      creator_email: ub.creator_email,
      cover_photo_url: ub.url.cover_photo_url,
      title: ub.url.title,
      description: ub.url.description,
      og_status: ub.url.og_status,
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

    // 查 urls：original_url 或 canonical_url 任一方符合即視為已存在
    let url = await this.prisma.url.findFirst({
      where: {
        OR: [{ original_url: input }, { canonical_url: input }],
      },
    });

    let shouldEnqueue = false;
    if (!url) {
      url = await this.prisma.url.create({
        data: {
          original_url: input,
          og_status: OgStatus.pending,
        },
      });
      shouldEnqueue = true;
    }

    try {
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
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException('Already saved');
      }
      const message = err instanceof Error ? err.message : 'Unknown error';
      return { success: false, message };
    }
  }

  async removeBookmark(id: string) {
    await this.prisma.userBookmark.delete({
      where: { id },
    });
    return { message: 'Bookmark removed successfully' };
  }

  /** 依 url_id 更新 urls 表的 OG 欄位（internal / crawler 使用） */
  async updateUrlOg(
    urlId: string,
    data: {
      canonical_url?: string;
      title?: string;
      description?: string;
      cover_photo_url?: string;
      og_status: 'done' | 'error';
    },
  ) {
    const updateData: Prisma.UrlUpdateInput = {
      og_status: data.og_status as OgStatus,
    };
    if (data.canonical_url !== undefined) updateData.canonical_url = data.canonical_url;
    if (data.title !== undefined) updateData.title = data.title;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.cover_photo_url !== undefined)
      updateData.cover_photo_url = data.cover_photo_url;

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

  /** @deprecated 僅保留供舊 internal/bookmarks/og 或過渡期使用，請改用 updateUrlOg */
  async updateBookmarkOg(
    id: string,
    data: { title?: string; cover_photo_url?: string; og_status: 'done' | 'error' },
  ) {
    const updateData: { title?: string; cover_photo_url?: string; og_status: OgStatus } = {
      og_status: data.og_status as OgStatus,
    };
    if (data.title !== undefined) updateData.title = data.title;
    if (data.cover_photo_url !== undefined) updateData.cover_photo_url = data.cover_photo_url;

    try {
      return await this.prisma.bookmark.update({
        where: { id },
        data: updateData,
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2025'
      ) {
        throw new NotFoundException('Bookmark not found');
      }
      throw err;
    }
  }
}
