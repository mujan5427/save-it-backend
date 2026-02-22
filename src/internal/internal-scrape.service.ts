import { Injectable, HttpException } from '@nestjs/common';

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
    const finalUrl = this.decodeUrl(res.url);
    const canonical = this.decodeUrlOrNull(this.extractCanonical(html));
    const meta = this.extractMeta(html);
    const metaMap = this.metaToMap(meta);

    const data: ScrapeResultData = {
      lang:
        metaMap.get('og:locale') ??
        metaMap.get('og:locale:alternate') ??
        this.extractHtmlLang(html) ??
        null,
      title: this.extractTitle(html),
      description:
        metaMap.get('og:description') ?? metaMap.get('description') ?? null,
      url: canonical ?? finalUrl ?? null,
      publisher: metaMap.get('og:site_name') ?? null,
      image: this.getImageFromMeta(metaMap),
    };

    return {
      status: res.ok ? 'success' : 'error',
      statusCode: res.status,
      data,
    };
  }

  private decodeUrl(url: string): string {
    try {
      return decodeURI(url);
    } catch {
      return url;
    }
  }

  private decodeUrlOrNull(url: string | null): string | null {
    if (url == null) return null;
    return this.decodeUrl(url);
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
    return { url: this.decodeUrl(url.trim()) };
  }

  private extractTitle(html: string): string | null {
    const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    return m ? this.decodeHtml(m[1].trim()) : null;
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

  private decodeHtml(s: string): string {
    return s
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&apos;/g, "'");
  }
}
