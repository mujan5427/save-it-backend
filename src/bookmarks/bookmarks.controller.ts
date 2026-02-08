import { Controller, Get, Post, Delete, Body, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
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

  @ApiOperation({ summary: '創建新書籤（只需要 URL）' })
  @ApiResponse({
    status: 201,
    description: '書籤創建成功',
    schema: {
      example: {
        url: 'https://example.com',
      },
    },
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
