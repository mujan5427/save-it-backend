import { Injectable } from '@nestjs/common';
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

  async createBookmark(
    createBookmarkDto: CreateBookmarkDto,
  ): Promise<{ success: true } | { success: false; message: string }> {
    if (!this.isValidUrl(createBookmarkDto.url)) {
      return { success: false, message: 'Invalid URL' };
    }

    try {
      await this.prisma.bookmark.create({
        data: {
          url: createBookmarkDto.url,
          creator_email: createBookmarkDto.creator_email,
          cover_photo_url:
            createBookmarkDto.cover_photo_url?.trim() || undefined,
          title: createBookmarkDto.title?.trim() || undefined,
        },
      });
      return { success: true };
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
}
