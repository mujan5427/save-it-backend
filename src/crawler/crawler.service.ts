import { Injectable, Logger } from '@nestjs/common';
import { PlaywrightCrawler, Request, RequestQueue } from 'crawlee';
import { BookmarksService } from '../bookmarks/bookmarks.service';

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

@Injectable()
export class CrawlerService {
  private readonly logger = new Logger(CrawlerService.name);
  /** 依請求 URL 快取成功抓取過的結果，命中則不重啟爬蟲以節省資源 */
  private readonly metaCache = new Map<string, CachedMetaResult>();

  constructor(private readonly bookmarksService: BookmarksService) {}

  /**
   * 僅爬取指定 URL 的最終頁面 HTML 中的 meta 與 title，不更新書籤。
   * 會跟隨導頁到最終 URL；若頁面有 canonical 且目前網址並非 canonical，會先前往 canonical URL 再擷取。
   * 回傳的 finalUrl 為 canonical URL（若存在），否則為實際最終目的地 URL。
   */
  async crawlMetaFromUrlOnly(
    url: string,
  ): Promise<{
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
   * 內部爬取流程（Crawlee）：跟隨導頁到最終 URL；若有 canonical 且目前網址不是 canonical 則前往 canonical 再擷取 meta/title。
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

    const queueId = `meta-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const requestQueue = await RequestQueue.open(queueId);
    try {
      await requestQueue.addRequest(new Request({ url }));
    } catch (e) {
      await requestQueue.drop().catch(() => {});
      throw e;
    }

    const stableMs = 1500;
    const timeoutMs = 8000;
    const pollMs = 200;

    const crawler = new PlaywrightCrawler({
      requestQueue,
      maxRequestsPerCrawl: 1,
      minConcurrency: 1,
      maxConcurrency: 1,
      async requestHandler({ page }) {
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
          .$eval(
            'link[rel="canonical"]',
            (el) => (el as HTMLLinkElement).href,
          )
          .catch(() => null);

        if (canonicalHref) {
          canonicalUrl = canonicalHref;
          if (canonicalHref !== page.url()) {
            await page.goto(canonicalHref, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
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
      },
    });

    try {
      await crawler.run();
    } finally {
      await requestQueue.drop().catch(() => {});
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
   */
  async crawlMetaFromUrl(
    url: string,
    bookmarkId: string,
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
      (m) => (m.name === 'twitter:image' || m.property === 'twitter:image') && !!m.content,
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

    const ogStatus: 'done' | 'error' =
      title || metaList.length > 0 ? 'done' : 'error';

    // 更新書籤的 OG 資訊（僅 title、cover_photo_url、og_status）
    try {
      await this.bookmarksService.updateBookmarkOg(bookmarkId, {
        title: title ?? undefined,
        cover_photo_url: coverPhotoUrl,
        og_status: ogStatus,
      });
    } catch (err) {
      this.logger.error(
        `Failed to update bookmark OG for id=${bookmarkId}: ${err instanceof Error ? err.message : String(err)}`,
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
