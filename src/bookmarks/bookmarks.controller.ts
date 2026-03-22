import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Req,
  HttpCode,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBody, ApiParam, ApiBearerAuth, ApiHeader } from '@nestjs/swagger';
import { Request } from 'express';
import { BookmarksService } from './bookmarks.service';
import { CreateBookmarkDto } from './dto/create-bookmark.dto';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { AssignBookmarkCategoryDto } from './dto/assign-bookmark-category.dto';
import { DeleteBookmarksDto } from './dto/delete-bookmarks.dto';
import { DeleteCategoriesDto } from './dto/delete-categories.dto';
import { UpdateBookmarkCustomDto } from './dto/update-bookmark-custom.dto';
import { CloudflareQueueService } from '../cloudflare-queue/cloudflare-queue.service';
import { SupabaseJwtPayload } from '../auth/guards/supabase-auth.guard';

@ApiTags('bookmarks')
@ApiBearerAuth('bearer')
@ApiHeader({
  name: 'Authorization',
  description: 'Bearer <access_token>，請填入 Supabase Auth 的 access token',
  required: true,
})
@Controller('bookmarks')
export class BookmarksController {
  constructor(
    private readonly bookmarksService: BookmarksService,
    private readonly cloudflareQueueService: CloudflareQueueService,
  ) {}

  private getRequesterEmail(request: Request): string {
    const user = (request as Request & { user?: SupabaseJwtPayload }).user;
    const email = user?.email?.trim();
    if (!email) {
      throw new UnauthorizedException('Authenticated user email is required');
    }
    return email;
  }

  @ApiOperation({ summary: '創建新分類' })
  @ApiBody({
    type: CreateCategoryDto,
    description: '分類名稱',
    examples: { default: { summary: '請求範例', value: { name: '工作' } } },
  })
  @ApiResponse({ status: 201, description: '分類創建成功' })
  @Post('categories')
  createCategory(@Req() request: Request, @Body() dto: CreateCategoryDto) {
    return this.bookmarksService.createCategory(
      this.getRequesterEmail(request),
      dto.name,
    );
  }

  @ApiOperation({ summary: '獲取所有分類' })
  @ApiResponse({ status: 200, description: '成功獲取分類列表' })
  @Get('categories')
  getCategories(@Req() request: Request) {
    return this.bookmarksService.getCategories(this.getRequesterEmail(request));
  }

  @ApiOperation({ summary: '更新分類名稱' })
  @ApiParam({ name: 'id', description: '分類 ID' })
  @ApiBody({ type: UpdateCategoryDto })
  @ApiResponse({ status: 200, description: '更新成功' })
  @ApiResponse({ status: 404, description: '分類不存在' })
  @Patch('categories/:id')
  updateCategory(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.bookmarksService.updateCategory(
      this.getRequesterEmail(request),
      id,
      dto.name,
    );
  }

  @ApiOperation({
    summary: '批次刪除分類',
    description: '依 ids 陣列刪除多個分類（可只傳一個 id，原功能不變）。刪除後該分類下書籤的 category_id 會由 DB 自動清空（移出分類）。任一 id 對應分類不存在則 404。',
  })
  @ApiBody({
    type: DeleteCategoriesDto,
    description: 'ids：要刪除的分類 ID 陣列',
  })
  @ApiResponse({
    status: 200,
    description: '刪除成功',
    schema: { example: { message: 'Categories deleted', deletedCount: 2 } },
  })
  @ApiResponse({ status: 404, description: '任一分類不存在' })
  @Delete('categories')
  deleteCategories(@Req() request: Request, @Body() dto: DeleteCategoriesDto) {
    return this.bookmarksService.deleteCategories(
      this.getRequesterEmail(request),
      dto.ids,
    );
  }

  @ApiOperation({
    summary: '依登入者 email 查詢書籤',
    description: '以 JWT 使用者 email 查詢該使用者相關聯的書籤，回傳陣列（依建立時間降序）',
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
                  custom_title: { type: 'string', nullable: true, description: '使用者自訂標題，有值時前端可優先顯示' },
                  custom_cover_photo_url: { type: 'string', nullable: true, description: '使用者自訂圖片 URL，有值時前端可優先顯示' },
                  category_id: { type: 'string', nullable: true, description: '所屬分類 ID' },
                  category_name: { type: 'string', nullable: true, description: '所屬分類名稱' },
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
  async getBookmarksByEmail(@Req() request: Request) {
    const email = this.getRequesterEmail(request);
    const bookmarks = await this.bookmarksService.findByCreatorEmail(email);
    return { status: 'success' as const, data: bookmarks };
  }

  @ApiOperation({
    summary: '取得指定分類中的書籤列表',
    description: '回傳資料結構同 GET /bookmarks。分類不存在則 404。',
  })
  @ApiParam({ name: 'categoryId', description: '分類 ID' })
  @ApiResponse({
    status: 200,
    description: '成功，data 為該分類內書籤陣列（依建立時間降序）',
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['success'] },
        data: {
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
              custom_title: { type: 'string', nullable: true },
              custom_cover_photo_url: { type: 'string', nullable: true },
              category_id: { type: 'string', nullable: true },
              category_name: { type: 'string', nullable: true },
              og_status: { type: 'string', enum: ['pending', 'processing', 'done', 'error'] },
              createdAt: { type: 'string', format: 'date-time' },
            },
          },
        },
      },
    },
  })
  @ApiResponse({ status: 404, description: '分類不存在' })
  @Get('categories/:categoryId/bookmarks')
  async getBookmarksByCategory(
    @Req() request: Request,
    @Param('categoryId') categoryId: string,
  ) {
    const email = this.getRequesterEmail(request);
    const bookmarks =
      await this.bookmarksService.findByCreatorEmailAndCategoryId(
        email,
        categoryId,
      );
    return { status: 'success' as const, data: bookmarks };
  }

  @ApiOperation({
    summary: '創建新書籤',
    description:
      '必填：url。建立者 email 僅由 Authorization Bearer JWT 解析，請求 body 不得帶入 email 欄位。',
  })
  @ApiBody({
    type: CreateBookmarkDto,
    description: '書籤資料（url 必填）',
    examples: {
      default: {
        summary: '請求範例',
        value: {
          url: 'https://example.com',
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
  async createBookmark(
    @Req() request: Request,
    @Body() createBookmarkDto: CreateBookmarkDto,
  ) {
    const creatorEmail = this.getRequesterEmail(request);
    const result = await this.bookmarksService.createBookmark({
      url: createBookmarkDto.url,
      creator_email: creatorEmail,
    });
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

  @ApiOperation({
    summary: '批次軟刪除書籤',
    description:
      '依 id 陣列軟刪除書籤，僅會刪除屬於 JWT 使用者的紀錄；同時將 category_id 清空。同一 URL 被不同使用者儲存時，刪除互不影響。',
  })
  @ApiBody({
    type: DeleteBookmarksDto,
    description: 'ids：書籤 ID 陣列',
  })
  @ApiResponse({
    status: 200,
    description: '軟刪除成功',
    schema: { example: { message: 'Bookmarks removed successfully', deletedCount: 2 } },
  })
  @Delete()
  removeBookmarks(@Req() request: Request, @Body() dto: DeleteBookmarksDto) {
    return this.bookmarksService.removeBookmarks(
      this.getRequesterEmail(request),
      dto.ids,
    );
  }

  @ApiOperation({
    summary: '更新書籤自訂標題與圖片',
    description: '僅允許更新屬於 JWT 使用者且未軟刪除的書籤。傳 null 或空字串可清除自訂欄位。',
  })
  @ApiParam({ name: 'id', description: '書籤 ID（user_bookmark.id）' })
  @ApiBody({ type: UpdateBookmarkCustomDto })
  @ApiResponse({
    status: 200,
    description: '更新成功',
    schema: { example: { message: 'Bookmark custom data updated', custom_title: null, custom_cover_photo_url: null } },
  })
  @ApiResponse({ status: 404, description: '書籤不存在或無權限' })
  @Patch(':id')
  updateBookmarkCustom(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() dto: UpdateBookmarkCustomDto,
  ) {
    return this.bookmarksService.updateBookmarkCustom(
      id,
      this.getRequesterEmail(request),
      {
      custom_title: dto.custom_title,
      custom_cover_photo_url: dto.custom_cover_photo_url,
      },
    );
  }

  @ApiOperation({
    summary: '將書籤加入或移出分類',
    description: '僅書籤擁有者（JWT 使用者）可操作。一個書籤僅能屬於一個分類。傳 category_id 為 null 或省略表示移出分類。',
  })
  @ApiParam({ name: 'id', description: '書籤 ID（user_bookmark.id）' })
  @ApiBody({ type: AssignBookmarkCategoryDto })
  @ApiResponse({
    status: 200,
    description: '更新成功',
    schema: { example: { message: 'Bookmark category updated', category_id: null } },
  })
  @ApiResponse({ status: 404, description: '書籤或分類不存在或無權限' })
  @Patch(':id/category')
  assignBookmarkToCategory(
    @Req() request: Request,
    @Param('id') id: string,
    @Body() dto: AssignBookmarkCategoryDto,
  ) {
    return this.bookmarksService.assignBookmarkToCategory(
      id,
      this.getRequesterEmail(request),
      dto.category_id,
    );
  }
}
