/**
 * 網域黑名單：只要 URL 的 hostname 完全匹配其中一個值，就會被視為無效書籤。
 *
 * 範例（請依實際需求自行補上）：
 * - 'example-tracking.com'
 * - 'cdn.example.com'
 */
export const BLOCKED_URL_DOMAINS = new Set<string>(['t.co', 'pic.x.com']);
