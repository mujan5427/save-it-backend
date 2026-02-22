import { Injectable, HttpException } from '@nestjs/common';

export interface MetaItem {
  name?: string;
  property?: string;
  httpEquiv?: string;
  content?: string;
  charset?: string;
}

export interface ScrapeResult {
  finalUrl: string;
  title: string | null;
  meta: MetaItem[];
  canonical: string | null;
}

@Injectable()
export class InternalScrapeService {
  /**
   * Fetch URL with redirect following, then parse HTML for meta, title, and canonical link.
   */
  async scrape(url: string): Promise<ScrapeResult> {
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

    if (!res.ok) {
      throw new HttpException(
        { message: `Target returned ${res.status}` },
        res.status >= 500 ? 502 : res.status,
      );
    }

    const html = await res.text();
    const finalUrl = res.url;

    return {
      finalUrl,
      title: this.extractTitle(html),
      meta: this.extractMeta(html),
      canonical: this.extractCanonical(html),
    };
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
