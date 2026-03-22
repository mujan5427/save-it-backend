import {
  Injectable,
  BadRequestException,
  HttpException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import { R2UploadService } from '../internal/r2-upload.service';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const sharp = require('sharp') as typeof import('sharp');

const ALLOWED_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;
const JPEG_QUALITY = 70;
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

export interface UploadImageApiResponse {
  key: string;
}

export interface UploadedImageFile {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

@Injectable()
export class UploadsService {
  constructor(private readonly r2Upload: R2UploadService) {}

  async uploadImage(
    file: UploadedImageFile | undefined,
    requesterEmail: string,
  ): Promise<UploadImageApiResponse> {
    const email = requesterEmail?.trim();
    if (!email) {
      throw new BadRequestException('Authenticated user email is required');
    }
    if (!file?.buffer) {
      throw new BadRequestException('file is required');
    }
    if (file.size > MAX_FILE_SIZE) {
      throw new BadRequestException('File size must not exceed 10MB');
    }
    if (!ALLOWED_MIMES.includes(file.mimetype as (typeof ALLOWED_MIMES)[number])) {
      throw new BadRequestException(
        'Only image/jpeg, image/png, image/webp, image/gif are allowed',
      );
    }

    let jpegBuffer: Buffer;
    try {
      jpegBuffer = await sharp(file.buffer)
        .jpeg({ quality: JPEG_QUALITY })
        .toBuffer();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Image processing failed';
      throw new HttpException({ message }, 400);
    }

    const key =
      createHash('sha256')
        .update(email + Date.now() + randomUUID())
        .digest('hex')
        .slice(0, 16) + '.jpg';

    await this.r2Upload.uploadToR2(key, jpegBuffer, 'image/jpeg');
    return { key };
  }
}
