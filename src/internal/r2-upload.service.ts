import { Injectable, HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

/**
 * 共用 R2 上傳：給定 key、body、contentType 上傳至 Cloudflare R2。
 * 供 InternalDownloadImageService 與 client 上傳 API 共用。
 */
@Injectable()
export class R2UploadService {
  constructor(private readonly config: ConfigService) {}

  async uploadToR2(
    key: string,
    body: Buffer,
    contentType: string,
  ): Promise<void> {
    const endpoint =
      this.config.get<string>('CF_R2_ENDPOINT') ??
      (this.config.get<string>('CF_ACCOUNT_ID')
        ? `https://${this.config.get<string>('CF_ACCOUNT_ID')}.r2.cloudflarestorage.com`
        : '');
    const bucket = this.config.get<string>('CF_R2_BUCKET_NAME');
    const accessKeyId = this.config.get<string>('CF_R2_ACCESS_KEY_ID');
    const secretAccessKey = this.config.get<string>('CF_R2_SECRET_ACCESS_KEY');

    if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
      throw new HttpException(
        {
          message:
            'R2 設定不完整：需設定 CF_R2_ENDPOINT、CF_R2_BUCKET_NAME、CF_R2_ACCESS_KEY_ID、CF_R2_SECRET_ACCESS_KEY',
        },
        500,
      );
    }

    const s3 = new S3Client({
      region: 'auto',
      endpoint,
      credentials: { accessKeyId, secretAccessKey },
      forcePathStyle: true,
    });

    try {
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
        }),
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'R2 upload failed';
      throw new HttpException({ message }, 502);
    }
  }
}
