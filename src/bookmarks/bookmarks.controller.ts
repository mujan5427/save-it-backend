import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiBody, ApiQuery } from '@nestjs/swagger';
import { BookmarksService } from './bookmarks.service';
import { CreateBookmarkDto } from './dto/create-bookmark.dto';
import { CloudflareQueueService } from '../cloudflare-queue/cloudflare-queue.service';

@ApiTags('bookmarks')
@Controller('bookmarks')
export class BookmarksController {
  constructor(
    private readonly bookmarksService: BookmarksService,
    private readonly cloudflareQueueService: CloudflareQueueService,
  ) {}

  @ApiOperation({ summary: '創建新分類' })
  @ApiResponse({ status: 201, description: '分類創建成功' })
  @Post('categories')
  createCategory(@Body('name') name: string) {
    return this.bookmarksService.createCategory(name);
  }

  @ApiOperation({ summary: '獲取所有分類' })
  @ApiResponse({ status: 200, description: '成功獲取分類列表' })
  @Get('categories')
  getCategories() {
    return this.bookmarksService.getCategories();
  }

  @ApiOperation({
    summary: '依登入者 email 查詢書籤',
    description: '傳入 creator_email 查詢該使用者相關聯的書籤，回傳陣列（依建立時間降序）',
  })
  @ApiQuery({
    name: 'creator_email',
    description: '已登入使用者的 email（與 bookmarks 表 creator_email 對應）',
    example: 'user@example.com',
    required: true,
  })
  @ApiResponse({
    status: 200,
    description: '成功或失敗，data 為書籤陣列或 null',
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['success', 'fail'] },
        data: {
          oneOf: [
            {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  url: { type: 'string' },
                  creator_email: { type: 'string' },
                  cover_photo_url: { type: 'string', nullable: true },
                  title: { type: 'string', nullable: true },
                  description: { type: 'string', nullable: true },
                  og_status: { type: 'string', enum: ['pending', 'processing', 'done', 'error'] },
                  createdAt: { type: 'string', format: 'date-time' },
                },
              },
            },
            { type: 'null' },
          ],
        },
      },
    },
  })
  @Get()
  async getBookmarksByEmail(@Query('creator_email') creator_email: string) {
    const email = creator_email?.trim();
    if (!email) {
      return { status: 'fail' as const, data: null };
    }
    const bookmarks = await this.bookmarksService.findByCreatorEmail(email);
    return { status: 'success' as const, data: bookmarks };
  }

  @ApiOperation({
    summary: '創建新書籤',
    description: '必填：url、creator_email。回應僅包含是否成功。',
  })
  @ApiBody({
    type: CreateBookmarkDto,
    description: '書籤資料（url、creator_email 必填）',
    examples: {
      default: {
        summary: '請求範例',
        value: {
          url: 'https://example.com',
          creator_email: 'user@example.com',
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: '書籤創建成功',
    schema: { example: { success: true, id: '550e8400-e29b-41d4-a716-446655440000' } },
  })
  @ApiResponse({
    status: 400,
    description: '請求參數錯誤或創建失敗',
    schema: { example: { success: false, message: 'Invalid URL' } },
  })
  @ApiResponse({
    status: 409,
    description: '同一人已收藏過該網址',
    schema: { example: { statusCode: 409, message: 'Already saved' } },
  })
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createBookmark(@Body() createBookmarkDto: CreateBookmarkDto) {
    const result = await this.bookmarksService.createBookmark(createBookmarkDto);
    if (
      result.success &&
      result.shouldEnqueue &&
      result.urlId &&
      createBookmarkDto.url
    ) {
      this.cloudflareQueueService
        .sendBookmarkMessage({
          urlId: result.urlId,
          url: createBookmarkDto.url,
        })
        .catch((err) => console.error('[Queue] send failed', err));
    }
    return result;
  }

  @ApiOperation({ summary: '刪除書籤' })
  @ApiParam({ name: 'id', description: '書籤 ID' })
  @ApiResponse({ status: 200, description: '書籤刪除成功' })
  @Delete(':id')
  removeBookmark(@Param('id') id: string) {
    return this.bookmarksService.removeBookmark(id);
  }
}
