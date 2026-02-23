import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiHeader,
} from '@nestjs/swagger';
import { decodeHTML } from 'entities';
import { BookmarksService } from '../bookmarks/bookmarks.service';
import { ClaimUrlOgDto } from './dto/claim-url-og.dto';
import { UpdateUrlOgDto } from './dto/update-url-og.dto';
import { InternalSecretGuard } from './guards/internal-secret.guard';

@ApiTags('internal')
@Controller('internal/urls')
@UseGuards(InternalSecretGuard)
export class InternalUrlsController {
  constructor(private readonly bookmarksService: BookmarksService) {}

  @Post('og/claim')
  @ApiOperation({
    summary: '認領 URL OG 處理權',
    description:
      '僅當 og_status 為 pending 時將該列設為 processing，回傳 { claimed: true/false }。Worker 應先呼叫此 API，僅在 claimed 為 true 時才抓取並呼叫 POST /internal/urls/og。',
  })
  @ApiHeader({
    name: 'x-internal-secret',
    description: '內部 API 密鑰',
    required: true,
  })
  @ApiBody({ type: ClaimUrlOgDto })
  @ApiResponse({ status: 200, description: '認領結果 { claimed: boolean }' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async claimUrlOg(@Body() dto: ClaimUrlOgDto) {
    return this.bookmarksService.claimUrlForOg(dto.id);
  }

  @Post('og')
  @ApiOperation({
    summary: '更新 URL OG 資料',
    description:
      '依 urls 表 id 更新 canonical_url、title、description、cover_photo_url、thumbnail_url、publisher、og_status。需帶 x-internal-secret header。',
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
  @ApiResponse({
    status: 409,
    description: 'Url 已處理完成（og_status 為 done/error），不再接受更新',
  })
  async updateUrlOg(@Body() dto: UpdateUrlOgDto) {
    return this.bookmarksService.updateUrlOg(dto.id, {
      canonical_url:
        dto.canonical_url != null ? decodeHTML(dto.canonical_url) : undefined,
      title: dto.title != null ? decodeHTML(dto.title) : undefined,
      description:
        dto.description != null ? decodeHTML(dto.description) : undefined,
      cover_photo_url:
        dto.cover_photo_url != null
          ? decodeHTML(dto.cover_photo_url)
          : undefined,
      thumbnail_url:
        dto.thumbnail_url != null
          ? decodeHTML(dto.thumbnail_url)
          : undefined,
      publisher: dto.publisher,
      og_status: dto.og_status,
    });
  }
}
