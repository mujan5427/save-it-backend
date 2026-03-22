import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBody,
  ApiHeader,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { BookmarksService } from '../bookmarks/bookmarks.service';
import { CloudflareQueueService } from '../cloudflare-queue/cloudflare-queue.service';
import { InternalCreateBookmarkDto } from './dto/internal-create-bookmark.dto';
import { InternalSecretGuard } from './guards/internal-secret.guard';

@ApiTags('internal')
@Controller('internal/bookmarks')
@UseGuards(InternalSecretGuard)
export class InternalBookmarksController {
  constructor(
    private readonly bookmarksService: BookmarksService,
    private readonly cloudflareQueueService: CloudflareQueueService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: '內部建立書籤（Worker）',
    description:
      '等同 POST /bookmarks 的 createBookmark 行為，但以 body 提供 original_url、creator_email；驗證使用 x-internal-secret（INTERNAL_SECRET），不需 JWT。',
  })
  @ApiHeader({
    name: 'x-internal-secret',
    description: '內部 API 密鑰，與環境變數 INTERNAL_SECRET 一致',
    required: true,
  })
  @ApiBody({
    type: InternalCreateBookmarkDto,
    description: '書籤資料',
    examples: {
      default: {
        summary: '請求範例',
        value: {
          original_url: 'https://example.com',
          creator_email: 'user@example.com',
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: '書籤創建成功',
    schema: {
      example: { success: true, id: '550e8400-e29b-41d4-a716-446655440000' },
    },
  })
  @ApiResponse({
    status: 400,
    description: '請求參數錯誤或創建失敗',
    schema: { example: { success: false, message: 'Invalid URL' } },
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden - x-internal-secret 不存在或錯誤',
  })
  @ApiResponse({
    status: 409,
    description: '同一人已收藏過該網址',
    schema: { example: { statusCode: 409, message: 'Already saved' } },
  })
  async createBookmark(@Body() dto: InternalCreateBookmarkDto) {
    const originalUrl = dto.original_url.trim();
    const creatorEmail = dto.creator_email.trim();
    const result = await this.bookmarksService.createBookmark({
      url: originalUrl,
      creator_email: creatorEmail,
    });
    if (result.success && result.shouldEnqueue && result.urlId && originalUrl) {
      this.cloudflareQueueService
        .sendBookmarkMessage({
          urlId: result.urlId,
          url: originalUrl,
        })
        .catch((err) => console.error('[Queue] send failed', err));
    }
    return result;
  }
}
