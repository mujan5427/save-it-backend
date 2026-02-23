import { Injectable, HttpException } from '@nestjs/common';
import { launchPuppeteer } from 'crawlee';
import * as fs from 'fs';
import * as path from 'path';
import { createHash } from 'crypto';

export interface DownloadImageApiResponse {
  /** Relative path to fetch the image (e.g. /images/xxx.png) */
  imagePath: string;
}

const IMAGES_DIR = 'storage/images';
const IMAGES_PATH_PREFIX = '/images';

const CONTENT_TYPE_TO_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/svg+xml': '.svg',
  'image/avif': '.avif',
};

function getExtension(contentType: string | undefined, url: string): string {
  if (contentType) {
    const ext = CONTENT_TYPE_TO_EXT[contentType.toLowerCase().split(';')[0].trim()];
    if (ext) return ext;
  }
  const match = url.match(/\.(png|jpe?g|gif|webp|svg|avif)(\?|$)/i);
  return match ? '.' + match[1].toLowerCase() : '.png';
}

@Injectable()
export class InternalDownloadImageService {
  /**
   * Use Puppeteer to request the image URL, download the response body,
   * save to storage/images and return the path.
   */
  async download(imageUrl: string): Promise<DownloadImageApiResponse> {
    const trimmed = imageUrl.trim();
    if (!trimmed) {
      throw new HttpException({ message: 'url is required' }, 400);
    }

    const dir = path.resolve(process.cwd(), IMAGES_DIR);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const launchOptions: { headless: true; args?: string[]; executablePath?: string } = {
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--no-zygote',
        '--disable-gpu',
        '--single-process',
      ],
    };
    if (process.env.PUPPETEER_EXECUTABLE_PATH) {
      launchOptions.executablePath = process.env.PUPPETEER_EXECUTABLE_PATH;
    }

    let browser;
    let loadedUrl = trimmed;
    let id: string;
    try {
      browser = await launchPuppeteer({ launchOptions });
      const page = await browser.newPage();

      const response = await page.goto(trimmed, {
        waitUntil: 'load',
        timeout: 20000,
      });

      if (!response || !response.ok()) {
        const status = response?.status() ?? 0;
        throw new Error(`Image request failed: HTTP ${status}`);
      }

      loadedUrl = page.url();
      const buffer = await response.buffer();
      const contentType = response.headers()['content-type'];
      const ext = getExtension(contentType, loadedUrl);
      id = createHash('sha256').update(trimmed + Date.now()).digest('hex').slice(0, 16) + ext;
      const filePath = path.join(dir, id);

      await browser.close();
      browser = undefined;

      fs.writeFileSync(filePath, Buffer.from(buffer));
    } catch (err) {
      if (browser) {
        try {
          await browser.close();
        } catch {
          // ignore
        }
      }
      const message = err instanceof Error ? err.message : 'Download image failed';
      throw new HttpException({ message }, 502);
    }

    return {
      imagePath: `${IMAGES_PATH_PREFIX}/${id}`,
    };
  }
}
