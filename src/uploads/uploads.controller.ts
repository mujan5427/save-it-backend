import {
  Controller,
  Post,
  Body,
  UseInterceptors,
  UploadedFile,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiConsumes,
  ApiBody,
  ApiBearerAuth,
  ApiHeader,
} from '@nestjs/swagger';
import {
  UploadsService,
  UploadImageApiResponse,
  UploadedImageFile,
} from './uploads.service';

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

@ApiTags('uploads')
@ApiBearerAuth('bearer')
@ApiHeader({
  name: 'Authorization',
  description: 'Bearer <access_token>，請填入 Supabase Auth 的 access token',
  required: true,
})
@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  @Post('image')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_FILE_SIZE },
    }),
  )
  @ApiOperation({
    summary: '上傳圖片至 R2',
    description:
      '上傳單一圖片檔，後端統一轉成 JPEG 品質 70 後存入 Cloudflare R2，回傳 R2 object key。需帶 file 與 creator_email。',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'creator_email'],
      properties: {
        file: { type: 'string', format: 'binary', description: '圖片檔' },
        creator_email: {
          type: 'string',
          example: 'user@example.com',
          description: '上傳者 email',
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: '上傳成功，回傳 R2 object key',
    schema: { example: { key: 'a1b2c3d4e5f67890.jpg' } },
  })
  @ApiResponse({ status: 400, description: '缺少欄位、非圖片類型或過大' })
  @ApiResponse({ status: 500, description: 'R2 設定不完整' })
  @ApiResponse({ status: 502, description: 'R2 上傳失敗' })
  async uploadImage(
    @UploadedFile() file: UploadedImageFile | undefined,
    @Body('creator_email') creator_email: string | undefined,
  ): Promise<UploadImageApiResponse> {
    return this.uploadsService.uploadImage(file, creator_email ?? '');
  }
}
