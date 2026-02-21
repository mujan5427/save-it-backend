import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiHeader,
} from '@nestjs/swagger';
import { BookmarksService } from '../bookmarks/bookmarks.service';
import { UpdateUrlOgDto } from './dto/update-url-og.dto';
import { InternalSecretGuard } from './guards/internal-secret.guard';

@ApiTags('internal')
@Controller('internal/urls')
@UseGuards(InternalSecretGuard)
export class InternalUrlsController {
  constructor(private readonly bookmarksService: BookmarksService) {}

  @Post('og')
  @ApiOperation({
    summary: '更新 URL OG 資料',
    description:
      '依 urls 表 id 更新 canonical_url、title、description、cover_photo_url、og_status。需帶 x-internal-secret header。',
  })
  @ApiHeader({
    name: 'x-internal-secret',
    description: '內部 API 密鑰，與環境變數 INTERNAL_SECRET 一致',
    required: true,
  })
  @ApiBody({
    type: UpdateUrlOgDto,
  })
  @ApiResponse({
    status: 200,
    description: '更新成功',
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden - x-internal-secret 不存在或錯誤',
  })
  @ApiResponse({
    status: 404,
    description: 'Url 不存在',
  })
  async updateUrlOg(@Body() dto: UpdateUrlOgDto) {
    return this.bookmarksService.updateUrlOg(dto.id, {
      canonical_url: dto.canonical_url,
      title: dto.title,
      description: dto.description,
      cover_photo_url: dto.cover_photo_url,
      og_status: dto.og_status,
    });
  }
}
