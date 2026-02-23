import { Injectable, HttpException } from '@nestjs/common';
import { launchPuppeteer } from 'crawlee';
import * as fs from 'fs';
import * as path from 'path';
import { createHash } from 'crypto';

export interface ScreenshotApiResponse {
  screenshotUrl: string;
  /** Final URL after redirects */
  loadedUrl: string;
}

const SCREENSHOTS_DIR = 'storage/screenshots';
const SCREENSHOTS_PATH_PREFIX = '/screenshots';

@Injectable()
export class InternalScreenshotService {
  /**
   * Open URL in headless browser, wait for page to display, take screenshot,
   * save to storage/screenshots and return the URL path to the image.
   */
  async capture(url: string): Promise<ScreenshotApiResponse> {
    const trimmed = url.trim();
    if (!trimmed) {
      throw new HttpException({ message: 'url is required' }, 400);
    }

    // Ensure storage directory exists
    const dir = path.resolve(process.cwd(), SCREENSHOTS_DIR);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const id =
      createHash('sha256').update(trimmed + Date.now()).digest('hex').slice(0, 16) +
      '.png';
    const filePath = path.join(dir, id);

    let browser;
    let loadedUrl = trimmed;
    try {
      browser = await launchPuppeteer({ launchOptions: { headless: true } });
      const page = await browser.newPage();

      await page.goto(trimmed, {
        waitUntil: 'networkidle2',
        timeout: 30000,
      });

      loadedUrl = page.url();

      const screenshot = await page.screenshot({
        type: 'png',
        fullPage: false,
      });

      await browser.close();
      browser = undefined;

      const buffer = Buffer.isBuffer(screenshot) ? screenshot : Buffer.from(screenshot as ArrayBuffer);
      fs.writeFileSync(filePath, buffer);
    } catch (err) {
      if (browser) {
        try {
          await browser.close();
        } catch {
          // ignore
        }
      }
      const message = err instanceof Error ? err.message : 'Screenshot failed';
      throw new HttpException({ message }, 502);
    }

    return {
      screenshotUrl: `${SCREENSHOTS_PATH_PREFIX}/${id}`,
      loadedUrl,
    };
  }
}
