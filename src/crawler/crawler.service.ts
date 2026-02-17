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
  title: string | null;
  meta: MetaItem[];
  cachedAt: number;
}

@Injectable()
export class CrawlerService {
  private readonly logger = new Logger(CrawlerService.name);
  /** 依請求 URL 快取成功抓取過的結果，命中則不重啟爬蟲以節省資源 */
  private readonly metaCache = new Map<string, CachedMetaResult>();

  constructor(private readonly bookmarksService: BookmarksService) {}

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
    // 依原始請求 URL 判斷特殊站點（Facebook / Google）
    let isFacebook = false;
    let isGoogle = false;
    try {
      const host = new URL(url).hostname.toLowerCase();
      isFacebook = host.includes('facebook.com');
      isGoogle = host.includes('google.') || host.endsWith('goo.gl');
    } catch {
      // 若 URL 解析失敗，就當作一般網站處理
    }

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

    let metaList: MetaItem[] = [];
    let title: string | null = null;
    let finalUrl = url;
    const logger = this.logger;
    const metaCache = this.metaCache;

    // 每次請求使用獨立的 RequestQueue，避免共用預設 queue 導致第二次以後 0 requests
    const queueId = `meta-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const requestQueue = await RequestQueue.open(queueId);
    try {
      await requestQueue.addRequest(new Request({ url }));
    } catch (e) {
      await requestQueue.drop().catch(() => {});
      throw e;
    }

    const crawler = new PlaywrightCrawler({
      requestQueue,
      maxRequestsPerCrawl: 1,
      minConcurrency: 1,
      maxConcurrency: 1,
      async requestHandler({ request, page }) {
        // 等待可能的 client-side 導頁：URL 連續 1.5 秒不變才視為到達最終頁（最多等 8 秒）
        const stableMs = 1500;
        const timeoutMs = 8000;
        const pollMs = 200;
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
        finalUrl = page.url();

        // 若有 <link rel="canonical" href="..."> 則前往該 URL 的最終目的地後再截取
        const canonicalHref = await page
          .$eval(
            'link[rel="canonical"]',
            (el) => (el as HTMLLinkElement).href,
          )
          .catch(() => null);
        if (canonicalHref && canonicalHref !== page.url()) {
          await page.goto(canonicalHref, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
          // 等待 canonical 頁面 URL 穩定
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
          finalUrl = page.url();
        }

        const html = await page.content();
        logger.log(`HTML for ${finalUrl}:\n${html}`);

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

        // 站點特例處理：
        // - Facebook：title 統一使用 og:title 的 content
        if (isFacebook) {
          const ogTitle = metaList.find(
            (m) => m.property === 'og:title' && m.content,
          );
          if (ogTitle?.content) {
            title = ogTitle.content;
          }
        }

        // 成功抓取後寫入快取，同 URL 在 TTL 內再次請求時直接回傳、不重爬
        metaCache.set(url, { finalUrl, title, meta: metaList, cachedAt: Date.now() });
      },
    });

    try {
      await crawler.run();
    } finally {
      // 釋放 queue 與 crawler 資源，避免影響後續請求
      await requestQueue.drop().catch(() => {});
    }

    // 若本次未執行到 requestHandler（異常情況），回傳上次快取若有
    if (metaList.length === 0) {
      const stale = this.metaCache.get(url);
      if (stale) {
        // 優先回傳快取，不更新 DB
        return {
          url,
          finalUrl: stale.finalUrl,
          title: stale.title,
          meta: stale.meta,
        };
      }
    }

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
