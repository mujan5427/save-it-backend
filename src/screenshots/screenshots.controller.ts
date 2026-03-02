import {
  Controller,
  Get,
  Param,
  Res,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiHeader } from '@nestjs/swagger';
import { Response } from 'express';
import * as path from 'path';
import * as fs from 'fs';

const SCREENSHOTS_DIR = path.resolve(process.cwd(), 'storage', 'screenshots');

/**
 * Serves screenshot files at GET /screenshots/:filename.
 * Filename must be a single path segment (e.g. abc123.png) to avoid path traversal.
 */
@ApiTags('screenshots')
@ApiBearerAuth('bearer')
@ApiHeader({
  name: 'Authorization',
  description: 'Bearer <access_token>，請填入 Supabase Auth 的 access token',
  required: true,
})
@Controller('screenshots')
export class ScreenshotsController {
  @Get(':filename')
  serve(
    @Param('filename') filename: string,
    @Res({ passthrough: false }) res: Response,
  ): void {
    if (!filename || filename.includes('/') || filename.includes('..')) {
      throw new BadRequestException('Invalid filename');
    }
    const filePath = path.join(SCREENSHOTS_DIR, filename);
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      throw new NotFoundException();
    }
    res.setHeader('Content-Type', 'image/png');
    res.sendFile(filePath);
  }
}
