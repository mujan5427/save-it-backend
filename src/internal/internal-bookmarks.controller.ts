import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiHeader,
} from '@nestjs/swagger';
import { BookmarksService } from '../bookmarks/bookmarks.service';
import { UpdateBookmarkOgDto } from './dto/update-bookmark-og.dto';
import { InternalSecretGuard } from './guards/internal-secret.guard';

@ApiTags('internal')
@Controller('internal/bookmarks')
@UseGuards(InternalSecretGuard)
export class InternalBookmarksController {
  constructor(private readonly bookmarksService: BookmarksService) {}

  @Post('og')
  @ApiOperation({
    summary: '更新書籤 OG 資料',
    description:
      '依書籤 id 更新 title、cover_photo_url、og_status。og_status 僅允許 done 或 error。需帶 x-internal-secret header。',
  })
  @ApiHeader({
    name: 'x-internal-secret',
    description: '內部 API 密鑰，與環境變數 INTERNAL_SECRET 一致',
    required: true,
  })
  @ApiBody({
    type: UpdateBookmarkOgDto,
    description: '書籤 ID 與要更新的 OG 欄位',
    examples: {
      success: {
        summary: '抓取成功',
        value: {
          id: '550e8400-e29b-41d4-a716-446655440000',
          title: 'Example Page Title',
          cover_photo_url: 'https://example.com/og-image.jpg',
          og_status: 'done',
        },
      },
      error: {
        summary: '抓取失敗',
        value: {
          id: '550e8400-e29b-41d4-a716-446655440000',
          og_status: 'error',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: '更新成功',
    schema: {
      example: {
        id: '550e8400-e29b-41d4-a716-446655440000',
        url: 'https://example.com',
        creator_email: 'user@example.com',
        title: 'Example Page Title',
        cover_photo_url: 'https://example.com/og-image.jpg',
        og_status: 'done',
        createdAt: '2025-02-15T00:00:00.000Z',
      },
    },
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden - x-internal-secret 不存在或錯誤',
  })
  @ApiResponse({
    status: 404,
    description: '書籤不存在',
  })
  async updateBookmarkOg(@Body() dto: UpdateBookmarkOgDto) {
    return this.bookmarksService.updateBookmarkOg(dto.id, {
      title: dto.title,
      cover_photo_url: dto.cover_photo_url,
      og_status: dto.og_status,
    });
  }
}
