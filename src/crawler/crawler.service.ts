import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { chromium, type Browser } from 'playwright';
import { BookmarksService } from '../bookmarks/bookmarks.service';

const mql = require('@microlink/mql');

/** Microlink API 回傳的結構化資料（含 OG 等），依 https://microlink.io/docs 定義 */
export type MicrolinkResponse = {
  status: 'success' | 'error';
  data?: Record<string, unknown>;
  message?: string;
};

export interface MetaItem {
  name?: string;
  property?: string;
  content?: string;
  httpEquiv?: string;
  charset?: string;
  [key: string]: string | undefined;
}

/** 快取有效時間（毫秒），預設 1 小時內同 URL 直接回傳快取，不重爬 */
const META_CACHE_TTL_MS = 60 * 60 * 1000;

interface CachedMetaResult {
  finalUrl: string;
  canonicalUrl: string | null;
  title: string | null;
  meta: MetaItem[];
  cachedAt: number;
}

interface CrawlMetaResult {
  finalUrlActual: string;
  canonicalUrl: string | null;
  title: string | null;
  meta: MetaItem[];
}

/** 不載入的資源類型，以加快頁面載入並節省頻寬／記憶體 */
const BLOCKED_RESOURCE_TYPES = ['image', 'stylesheet', 'font'] as const;

/** 模擬一般瀏覽器，避免 Google / goo.gl 等站點阻擋或回傳精簡版 */
const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

/** 是否為 Google 相關網址（goo.gl、maps 等）；此類網址不阻擋 stylesheet，否則頁面可能無法正常載入 OG。 */
function isGoogleOrMapsUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return (
      host.endsWith('goo.gl') ||
      host.includes('google.') ||
      host.includes('googleapis.com')
    );
  } catch {
    return false;
  }
}

@Injectable()
export class CrawlerService implements OnModuleDestroy {
  private readonly logger = new Logger(CrawlerService.name);
  /** 依請求 URL 快取成功抓取過的結果，命中則不重啟爬蟲以節省資源 */
  private readonly metaCache = new Map<string, CachedMetaResult>();
  /** 共用的 browser 實例（lazy init），避免每次請求都重新啟動瀏覽器 */
  private browserPromise: Promise<Browser> | null = null;

  constructor(
    private readonly bookmarksService: BookmarksService,
    private readonly configService: ConfigService,
  ) {}

  async onModuleDestroy() {
    if (this.browserPromise) {
      try {
        const browser = await this.browserPromise;
        await browser.close();
      } catch (e) {
        this.logger.warn(
          `Failed to close browser: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
      this.browserPromise = null;
    }
  }

  /** 取得共用的 browser；若尚未啟動則以輕量選項啟動一次並複用。 */
  private async getBrowser(): Promise<Browser> {
    if (!this.browserPromise) {
      this.browserPromise = chromium.launch({
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
          '--no-first-run',
          '--no-zygote',
          '--disable-extensions',
          '--disable-background-networking',
          '--disable-default-apps',
          '--disable-sync',
          '--disable-translate',
          '--metrics-recording-only',
          '--mute-audio',
          '--no-default-browser-check',
        ],
      });
    }
    return this.browserPromise;
  }

  /**
   * 僅爬取指定 URL 的最終頁面 HTML 中的 meta 與 title，不更新書籤。
   * 會跟隨導頁到最終 URL；若頁面有 canonical 且目前網址並非 canonical，會先前往 canonical URL 再擷取。
   * 回傳的 finalUrl 為 canonical URL（若存在），否則為實際最終目的地 URL。
   */
  async crawlMetaFromUrlOnly(url: string): Promise<{
    finalUrl: string;
    title: string | null;
    meta: MetaItem[];
  }> {
    const result = await this.runCrawlForMeta(url);
    const finalUrl =
      result.canonicalUrl != null ? result.canonicalUrl : result.finalUrlActual;
    return {
      finalUrl,
      title: result.title,
      meta: result.meta,
    };
  }

  /**
   * 透過 @microlink/mql 取得指定 URL 的結構化資料（含 OG、title、description、image 等）。
   * 見 https://microlink.io/docs/api/getting-started/overview
   */
  async fetchStructuredDataViaMicrolink(
    url: string,
  ): Promise<MicrolinkResponse> {
    const apiKey = this.configService.get<string>('MICROLINK_API_KEY');
    const options = {
      apiKey,
      meta: true,
      javascript: true,
    };
    try {
      const result = await mql(url, options);
      const body: MicrolinkResponse = {
        status: result.status === 'success' ? 'success' : 'error',
        data: result.data as Record<string, unknown> | undefined,
      };
      if (body.status !== 'success') {
        this.logger.warn(`Microlink API error: ${JSON.stringify(body)}`);
        throw new Error(body.message ?? 'Microlink API failed');
      }
      return body;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Microlink mql error: ${message}`);
      throw err;
    }
  }

  /**
   * 內部爬取流程：使用共用的 Playwright browser、單次 newPage()。
   * 跟隨導頁到最終 URL；若有 canonical 且目前網址不是 canonical 則前往 canonical 再擷取 meta/title。
   * 攔截 image / stylesheet / font 以加快載入並節省資源。
   */
  private async runCrawlForMeta(url: string): Promise<CrawlMetaResult> {
    let isFacebook = false;
    try {
      const host = new URL(url).hostname.toLowerCase();
      isFacebook = host.includes('facebook.com');
    } catch {
      // 若 URL 解析失敗，就當作一般網站處理
    }

    let metaList: MetaItem[] = [];
    let title: string | null = null;
    let finalUrlActual = url;
    let canonicalUrl: string | null = null;
    const logger = this.logger;

    const isGoogle = isGoogleOrMapsUrl(url);
    const stableMs = isGoogle ? 3000 : 1500;
    const timeoutMs = isGoogle ? 15000 : 8000;
    const navTimeoutMs = isGoogle ? 30000 : 15000;
    const pollMs = 200;
    /** Google / Maps 不阻擋 stylesheet，否則頁面可能無法完成載入、回傳無 OG 的精簡版 */
    const blockedTypes = isGoogle
      ? (['image', 'font'] as const)
      : BLOCKED_RESOURCE_TYPES;

    let browser: Browser;
    try {
      browser = await this.getBrowser();
    } catch (e) {
      this.browserPromise = null;
      throw e;
    }

    const context = await browser.newContext({
      userAgent: DEFAULT_USER_AGENT,
    });
    const page = await context.newPage();
    try {
      await page.setViewportSize({ width: 1280, height: 720 });

      if (!isGoogle) {
        const blockedSet = new Set<string>(BLOCKED_RESOURCE_TYPES);
        await page.route('**/*', (route) => {
          const type = route.request().resourceType();
          if (blockedSet.has(type)) {
            route.abort().catch(() => {});
          } else {
            route.continue().catch(() => {});
          }
        });
      }

      const waitUntil = isGoogle ? 'load' : 'domcontentloaded';
      await page
        .goto(url, { waitUntil, timeout: navTimeoutMs })
        .catch(() => {});

      // 等待可能的 client-side 導頁：URL 連續 1.5 秒不變才視為到達最終頁（最多等 8 秒）
      let lastUrl = '';
      let lastChange = Date.now();
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        const currentUrl = page.url();
        if (currentUrl === lastUrl) {
          if (Date.now() - lastChange >= stableMs) break;
        } else {
          lastUrl = currentUrl;
          lastChange = Date.now();
        }
        await new Promise((r) => setTimeout(r, pollMs));
      }
      finalUrlActual = page.url();

      // 判斷是否有 canonical；若有且目前網址不是 canonical，才前往 canonical 再擷取
      const canonicalHref = await page
        .$eval('link[rel="canonical"]', (el) => (el as HTMLLinkElement).href)
        .catch(() => null);

      if (canonicalHref) {
        canonicalUrl = canonicalHref;
        if (canonicalHref !== page.url()) {
          await page
            .goto(canonicalHref, {
              waitUntil: isGoogle ? 'load' : 'domcontentloaded',
              timeout: navTimeoutMs,
            })
            .catch(() => {});
          lastUrl = '';
          lastChange = Date.now();
          const deadlineCanonical = Date.now() + timeoutMs;
          while (Date.now() < deadlineCanonical) {
            const currentUrl = page.url();
            if (currentUrl === lastUrl) {
              if (Date.now() - lastChange >= stableMs) break;
            } else {
              lastUrl = currentUrl;
              lastChange = Date.now();
            }
            await new Promise((r) => setTimeout(r, pollMs));
          }
          finalUrlActual = page.url();
        }
      }

      const html = await page.content();
      logger.log(`HTML for ${finalUrlActual}:\n${html}`);

      title = await page.title().catch(() => null);
      metaList = await page.$$eval('meta', (elements) =>
        elements.map((el) => {
          const item: Record<string, string> = {};
          for (const attr of el.attributes) {
            const name = attr.name === 'http-equiv' ? 'httpEquiv' : attr.name;
            item[name] = attr.value;
          }
          return item as MetaItem;
        }),
      );

      if (isFacebook) {
        const ogTitle = metaList.find(
          (m) => m.property === 'og:title' && m.content,
        );
        if (ogTitle?.content) {
          title = ogTitle.content;
        }
      }
    } finally {
      await page.close().catch(() => {});
      await context.close().catch(() => {});
    }

    return {
      finalUrlActual,
      canonicalUrl,
      title,
      meta: metaList,
    };
  }

  /**
   * 爬取指定 URL 頁面上的所有 <meta> 元素並回傳。
   * 同 URL 在快取有效時間內會直接回傳快取，不啟動瀏覽器；逾時後才重新爬取。
   * urlId 為 urls 表 id，用於更新該筆 URL 的 OG 資料。
   */
  async crawlMetaFromUrl(
    url: string,
    urlId: string,
  ): Promise<{
    url: string;
    finalUrl: string;
    title: string | null;
    meta: MetaItem[];
  }> {
    const cached = this.metaCache.get(url);
    if (cached && Date.now() - cached.cachedAt < META_CACHE_TTL_MS) {
      this.logger.log(`Cache hit for ${url}`);
      return {
        url,
        finalUrl: cached.finalUrl,
        title: cached.title,
        meta: cached.meta,
      };
    }

    const result = await this.runCrawlForMeta(url);

    // 若本次未執行到 requestHandler（異常情況），回傳上次快取若有
    if (result.meta.length === 0) {
      const stale = this.metaCache.get(url);
      if (stale) {
        return {
          url,
          finalUrl: stale.finalUrl,
          title: stale.title,
          meta: stale.meta,
        };
      }
    }

    const { finalUrlActual, canonicalUrl, title, meta: metaList } = result;
    const finalUrl = finalUrlActual;
    this.metaCache.set(url, {
      finalUrl,
      canonicalUrl,
      title,
      meta: metaList,
      cachedAt: Date.now(),
    });

    // 根據擷取結果決定 og_status 與 cover_photo_url
    let coverPhotoUrl: string | undefined;
    // 優先 og:image，其次 twitter:image，其次任何有 image 關鍵字的 meta
    const findMeta = (predicate: (m: MetaItem) => boolean) =>
      metaList.find((m) => predicate(m));
    const ogImage = findMeta((m) => m.property === 'og:image' && !!m.content);
    const twitterImage = findMeta(
      (m) =>
        (m.name === 'twitter:image' || m.property === 'twitter:image') &&
        !!m.content,
    );
    const anyImageLike = findMeta((m) => {
      if (!m.content) return false;
      const prop = m.property?.toLowerCase() ?? '';
      const name = m.name?.toLowerCase() ?? '';
      return prop.includes('image') || name.includes('image');
    });
    if (ogImage?.content) coverPhotoUrl = ogImage.content;
    else if (twitterImage?.content) coverPhotoUrl = twitterImage.content;
    else if (anyImageLike?.content) coverPhotoUrl = anyImageLike.content;

    // 擷取 description：og:description 或 name="description"
    const ogDesc = findMeta((m) => m.property === 'og:description' && !!m.content);
    const metaDesc = findMeta((m) => m.name === 'description' && !!m.content);
    const description = ogDesc?.content ?? metaDesc?.content ?? undefined;

    const ogStatus: 'done' | 'error' =
      title || metaList.length > 0 ? 'done' : 'error';

    // 更新 urls 表的 OG 資訊
    try {
      await this.bookmarksService.updateUrlOg(urlId, {
        canonical_url: canonicalUrl ?? undefined,
        title: title ?? undefined,
        description,
        cover_photo_url: coverPhotoUrl,
        og_status: ogStatus,
      });
    } catch (err) {
      this.logger.error(
        `Failed to update url OG for id=${urlId}: ${err instanceof Error ? err.message : String(err)}`,
      );
      throw err;
    }

    return {
      url,
      finalUrl,
      title,
      meta: metaList,
    };
  }
}
