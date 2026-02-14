import { Controller, Get, Post, Delete, Body, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiBody } from '@nestjs/swagger';
import { BookmarksService } from './bookmarks.service';
import { CreateBookmarkDto } from './dto/create-bookmark.dto';

@ApiTags('bookmarks')
@Controller('bookmarks')
export class BookmarksController {
  constructor(private readonly bookmarksService: BookmarksService) {}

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
    summary: '創建新書籤',
    description: '必填：url、creator_email；選填：cover_photo_url、title。回應僅包含是否成功。',
  })
  @ApiBody({
    type: CreateBookmarkDto,
    description: '書籤資料',
    examples: {
      minimal: {
        summary: '僅必填',
        value: {
          url: 'https://example.com',
          creator_email: 'user@example.com',
        },
      },
      full: {
        summary: '含選填',
        value: {
          url: 'https://example.com/article',
          creator_email: 'user@example.com',
          cover_photo_url: 'https://example.com/cover.jpg',
          title: 'My Bookmark',
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: '書籤創建成功',
    schema: { example: { success: true } },
  })
  @ApiResponse({
    status: 400,
    description: '請求參數錯誤或創建失敗',
    schema: { example: { success: false, message: 'Invalid URL' } },
  })
  @Post()
  createBookmark(@Body() createBookmarkDto: CreateBookmarkDto) {
    return this.bookmarksService.createBookmark(createBookmarkDto);
  }

  @ApiOperation({ summary: '刪除書籤' })
  @ApiParam({ name: 'id', description: '書籤 ID' })
  @ApiResponse({ status: 200, description: '書籤刪除成功' })
  @Delete(':id')
  removeBookmark(@Param('id') id: string) {
    return this.bookmarksService.removeBookmark(id);
  }
}
