import { Injectable, NotFoundException } from '@nestjs/common';
import { OgStatus } from '@prisma/client';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBookmarkDto } from './dto/create-bookmark.dto';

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

  /** 依 creator_email 查詢書籤，回傳陣列（依 createdAt 降序） */
  async findByCreatorEmail(creator_email: string) {
    return this.prisma.bookmark.findMany({
      where: { creator_email },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createBookmark(
    createBookmarkDto: CreateBookmarkDto,
  ): Promise<{ success: true; id: string } | { success: false; message: string }> {
    if (!this.isValidUrl(createBookmarkDto.url)) {
      return { success: false, message: 'Invalid URL' };
    }

    try {
      const bookmark = await this.prisma.bookmark.create({
        data: {
          url: createBookmarkDto.url,
          creator_email: createBookmarkDto.creator_email,
        },
      });
      console.log('[BookmarksService] created bookmark id:', bookmark.id);
      return { success: true, id: bookmark.id };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      return { success: false, message };
    }
  }

  async removeBookmark(id: string) {
    await this.prisma.bookmark.delete({
      where: { id },
    });
    return { message: 'Bookmark removed successfully' };
  }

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
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        throw new NotFoundException('Bookmark not found');
      }
      throw err;
    }
  }
}
