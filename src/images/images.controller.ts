import {
  Controller,
  Get,
  Param,
  Res,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { Response } from 'express';
import * as path from 'path';
import * as fs from 'fs';

const IMAGES_DIR = path.resolve(process.cwd(), 'storage', 'images');

const EXT_TO_CONTENT_TYPE: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
};

/**
 * Serves downloaded image files at GET /images/:filename.
 */
@Controller('images')
export class ImagesController {
  @Get(':filename')
  serve(
    @Param('filename') filename: string,
    @Res({ passthrough: false }) res: Response,
  ): void {
    if (!filename || filename.includes('/') || filename.includes('..')) {
      throw new BadRequestException('Invalid filename');
    }
    const filePath = path.join(IMAGES_DIR, filename);
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      throw new NotFoundException();
    }
    const ext = path.extname(filename).toLowerCase();
    const contentType = EXT_TO_CONTENT_TYPE[ext] ?? 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.sendFile(filePath);
  }
}
