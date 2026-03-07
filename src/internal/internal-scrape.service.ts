import { Injectable, HttpException } from '@nestjs/common';
import { createHash } from 'crypto';
import { launchPuppeteer } from 'crawlee';
import * as fs from 'fs';
import * as path from 'path';
import { decodeHTML } from 'entities';

const SCREENSHOTS_DIR = 'storage/screenshots';
const SCREENSHOTS_PATH_PREFIX = '/screenshots';

/** Delay after networkidle to allow SPA to inject meta (e.g. react-helmet, next/head) */
const SCRAPE_BROWSER_WAIT_MS = 2000;

/** Result of reading meta/title/canonical from the live DOM in the browser */
interface DomMetaResult {
  title: string | null;
  description: string | null;
  url: string | null;
  publisher: string | null;
  image: string | null;
  lang: string | null;
}

/** Script run in page.evaluate() to read meta from the live DOM (handles JS-injected meta) */
function getDomMetaScript(): () => DomMetaResult {
  return function () {
    const getMeta = (selector: string, attr = 'content'): string | null => {
      const el = document.querySelector(selector);
      return el ? (el.getAttribute(attr) || '').trim() || null : null;
    };
    const ogTitle = getMeta('meta[property="og:title"]');
    const ogDesc = getMeta('meta[property="og:description"]');
    const metaDesc = getMeta('meta[name="description"]');
    const ogImage = getMeta('meta[property="og:image"]');
    const ogSite = getMeta('meta[property="og:site_name"]');
    const canonical =
      document
        .querySelector('link[rel="canonical"]')
        ?.getAttribute('href')
        ?.trim() || null;
    const titleEl = document.querySelector('title');
    const title = titleEl ? (titleEl.textContent || '').trim() || null : null;
    const ogLocale = getMeta('meta[property="og:locale"]');
    const ogLocaleAlt = getMeta('meta[property="og:locale:alternate"]');
    const htmlLang =
      document.documentElement.getAttribute('lang')?.trim() || null;
    const lang = ogLocale || ogLocaleAlt || htmlLang || null;
    return {
      title: ogTitle || title,
      description: ogDesc || metaDesc,
      url: canonical,
      publisher: ogSite,
      image: ogImage,
      lang,
    };
  };
}

export interface MetaItem {
  name?: string;
  property?: string;
  httpEquiv?: string;
  content?: string;
  charset?: string;
}

/** Response data shape for GET /internal/scrape */
export interface ScrapeResultData {
  lang: string | null;
  title: string | null;
  description: string | null;
  url: string | null;
  publisher: string | null;
  image: { url: string } | null;
}

export interface ScrapeApiResponse {
  status: 'success' | 'error';
  statusCode: number;
  data: ScrapeResultData;
}

/** Response for GET /internal/scrape-browser: same as ScrapeApiResponse plus optional screenshot URL */
export interface ScrapeBrowserApiResponse extends ScrapeApiResponse {
  /** URL path to the saved screenshot (e.g. /screenshots/abc123.png), or null if screenshot failed */
  screenshotUrl: string | null;
}

@Injectable()
export class InternalScrapeService {
  /**
   * Fetch URL with redirect following, then parse HTML and return normalized data (url = canonical of final destination).
   */
  async scrape(url: string): Promise<ScrapeApiResponse> {
    const trimmed = url.trim();
    if (!trimmed) {
      throw new HttpException({ message: 'url is required' }, 400);
    }

    let res: Response;
    try {
      res = await fetch(trimmed, {
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; SaveItScraper/1.0)',
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Fetch failed';
      throw new HttpException({ message }, 502);
    }

    const html = await res.text();
    const finalUrl = res.url;
    const data = this.buildScrapeDataFromHtml(html, finalUrl);

    return {
      status: res.ok ? 'success' : 'error',
      statusCode: res.status,
      data,
    };
  }

  /**
   * Open URL in headless browser via Puppeteer (Crawlee), wait for network to be idle,
   * then parse rendered HTML, take a screenshot, and return normalized data + screenshotUrl.
   */
  async scrapeWithBrowser(url: string): Promise<ScrapeBrowserApiResponse> {
    const trimmed = url.trim();
    if (!trimmed) {
      throw new HttpException({ message: 'url is required' }, 400);
    }

    const launchOptions: {
      headless: true;
      args?: string[];
      executablePath?: string;
    } = {
      headless: true,
      // Required in Docker / cloud: no sandbox, avoid shared memory issues.
      // Avoid --single-process: it can cause "Target closed" / instability.
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--no-zygote',
        '--disable-gpu',
      ],
    };
    if (process.env.PUPPETEER_EXECUTABLE_PATH) {
      launchOptions.executablePath = process.env.PUPPETEER_EXECUTABLE_PATH;
    }

    const dir = path.resolve(process.cwd(), SCREENSHOTS_DIR);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const screenshotId =
      createHash('sha256')
        .update(trimmed + Date.now())
        .digest('hex')
        .slice(0, 16) + '.png';
    const screenshotPath = path.join(dir, screenshotId);

    let browser;
    let finalUrl = trimmed;
    try {
      browser = await launchPuppeteer({ launchOptions });
      const page = await browser.newPage();

      await page.goto(trimmed, {
        waitUntil: 'networkidle2',
        timeout: 30000,
      });

      await new Promise((r) => setTimeout(r, SCRAPE_BROWSER_WAIT_MS));

      finalUrl = page.url();

      let domMeta: DomMetaResult | null = null;
      try {
        domMeta = await page.evaluate(getDomMetaScript());
      } catch {
        // DOM read failed (e.g. target closed); fall back to HTML parsing
      }

      const html = await page.content();
      const dataFromHtml = this.buildScrapeDataFromHtml(html, finalUrl);
      const data = this.mergeScrapeData(domMeta, dataFromHtml, finalUrl);

      let screenshotUrl: string | null = null;
      try {
        const screenshot = await page.screenshot({
          type: 'png',
          fullPage: false,
        });
        const buffer = Buffer.isBuffer(screenshot)
          ? screenshot
          : Buffer.from(screenshot as ArrayBuffer);
        fs.writeFileSync(screenshotPath, buffer);
        screenshotUrl = `${SCREENSHOTS_PATH_PREFIX}/${screenshotId}`;
      } catch {
        // Screenshot failed (e.g. Target closed); still return scrape data
      }

      return {
        status: 'success',
        statusCode: 200,
        data,
        screenshotUrl,
      };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Scrape with browser failed';
      throw new HttpException({ message }, 502);
    } finally {
      if (browser) {
        try {
          await browser.close();
        } catch {
          // ignore
        }
      }
    }
  }

  /** Prefer DOM values (from page.evaluate) when present; fall back to HTML-parsed values. */
  private mergeScrapeData(
    domMeta: DomMetaResult | null,
    fromHtml: ScrapeResultData,
    finalUrl: string | null,
  ): ScrapeResultData {
    if (!domMeta) return fromHtml;
    const str = (s: string | null | undefined) => (s && s.trim()) || null;
    return {
      lang: str(domMeta.lang) ?? fromHtml.lang,
      title: str(domMeta.title) ?? fromHtml.title,
      description: str(domMeta.description) ?? fromHtml.description,
      url: str(domMeta.url) ?? fromHtml.url ?? finalUrl,
      publisher: str(domMeta.publisher) ?? fromHtml.publisher,
      image: domMeta.image?.trim()
        ? { url: domMeta.image.trim() }
        : fromHtml.image,
    };
  }

  private buildScrapeDataFromHtml(
    html: string,
    finalUrl: string | null,
  ): ScrapeResultData {
    const canonical = this.extractCanonical(html);
    const meta = this.extractMeta(html);
    const metaMap = this.metaToMap(meta);

    return {
      lang:
        metaMap.get('og:locale') ??
        metaMap.get('og:locale:alternate') ??
        this.extractHtmlLang(html) ??
        null,
      title: metaMap.get('og:title') ?? this.extractTitle(html) ?? null,
      description:
        metaMap.get('og:description') ?? metaMap.get('description') ?? null,
      url: canonical ?? finalUrl ?? null,
      publisher:
        metaMap.get('og:site_name') ?? metaMap.get('application-title') ?? null,
      image: this.getImageFromMeta(metaMap),
    };
  }

  private metaToMap(meta: MetaItem[]): Map<string, string> {
    const map = new Map<string, string>();
    for (const m of meta) {
      const key = m.property ?? m.name;
      const value = m.content ?? m.charset;
      if (key && value) map.set(key, value);
    }
    return map;
  }

  private extractHtmlLang(html: string): string | null {
    const m = html.match(/<html[^>]*\blang\s*=\s*["']([^"']*)["']/i);
    return m ? m[1].trim() : null;
  }

  private getImageFromMeta(
    metaMap: Map<string, string>,
  ): { url: string } | null {
    const url = metaMap.get('og:image');
    if (!url?.trim()) return null;
    return { url: url.trim() };
  }

  private extractTitle(html: string): string | null {
    const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    return m ? decodeHTML(m[1].trim()) : null;
  }

  private extractMeta(html: string): MetaItem[] {
    const metaList: MetaItem[] = [];
    const metaRegex = /<meta\s+([^>]+)>/gi;
    let match: RegExpExecArray | null;
    while ((match = metaRegex.exec(html)) !== null) {
      const attrs = this.parseTagAttributes(match[1]);
      const content = attrs.content ?? attrs.charset ?? null;
      metaList.push({
        name: attrs.name,
        property: attrs.property,
        httpEquiv: attrs['http-equiv'],
        content: content != null ? String(content) : undefined,
        charset: attrs.charset,
      });
    }
    return metaList;
  }

  private parseTagAttributes(attrString: string): Record<string, string> {
    const result: Record<string, string> = {};
    const attrRegex = /(\w+(?:-\w+)*)\s*=\s*["']([^"']*)["']/g;
    let m: RegExpExecArray | null;
    while ((m = attrRegex.exec(attrString)) !== null) {
      result[m[1].toLowerCase()] = m[2];
    }
    return result;
  }

  private extractCanonical(html: string): string | null {
    const linkRegex = /<link\s+([^>]+)>/gi;
    let match: RegExpExecArray | null;
    while ((match = linkRegex.exec(html)) !== null) {
      const attrs = this.parseTagAttributes(match[1]);
      const rel = (attrs.rel ?? '').toLowerCase().split(/\s+/);
      if (rel.includes('canonical') && attrs.href) {
        return attrs.href.trim();
      }
    }
    return null;
  }
}
