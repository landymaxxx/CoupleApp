/**
 * Duyệt web realtime cho bot.
 *
 * Không cần API key: dùng DuckDuckGo Lite để tìm kiếm, sau đó fetch trực tiếp
 * nội dung trang (fallback r.jina.ai). Nếu người dùng dán key của Tavily /
 * Brave / Serper thì dùng nguồn tìm kiếm xịn hơn.
 */

export type SearchProvider = 'auto' | 'tavily' | 'brave' | 'serper';

export interface WebSource {
  title: string;
  url: string;
  snippet: string;
}

export interface WebResult {
  query: string;
  sources: WebSource[];
  /** Nội dung các trang đã đọc, dạng text gọn để nhét vào prompt. */
  content: string;
}

const UA =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36';

const DDG_LITE = 'https://lite.duckduckgo.com/lite/';
const JINA_READ = 'https://r.jina.ai/';

const READ_TIMEOUT_MS = 20000;
const SEARCH_TIMEOUT_MS = 20000;
const MAX_PAGE_CHARS = 2600;

function decodeEntities(input: string): string {
  return (input || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

export function stripHtml(input: string): string {
  return decodeEntities(
    (input || '')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

async function fetchText(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<{ ok: boolean; status: number; body: string }> {
  const hasAbort = typeof AbortController !== 'undefined';
  const controller = hasAbort ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, controller ? { ...init, signal: controller.signal } : init);
    const body = await res.text();
    return { ok: res.ok, status: res.status, body };
  } catch (error: any) {
    return { ok: false, status: 0, body: error?.message ?? 'network error' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Tìm kiếm qua DuckDuckGo Lite (không cần key). */
async function searchDuckDuckGoLite(query: string, max: number): Promise<WebSource[]> {
  const res = await fetchText(
    `${DDG_LITE}?q=${encodeURIComponent(query)}`,
    {
      method: 'GET',
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'vi,en;q=0.8',
      },
    },
    SEARCH_TIMEOUT_MS
  );

  if (!res.ok) return [];

  const html = res.body;

  // Các snippet nằm trong <td class='result-snippet'>...</td>
  const snippets: string[] = [];
  const snippetRe = /<td[^>]*class=['"]result-snippet['"][^>]*>([\s\S]*?)<\/td>/gi;
  let sm: RegExpExecArray | null;
  while ((sm = snippetRe.exec(html)) && snippets.length < max) {
    const text = stripHtml(sm[1]);
    if (text) snippets.push(text);
  }

  // Link kết quả: href="//duckduckgo.com/l/?uddg=<encoded>&..." class='result-link'
  const sources: WebSource[] = [];
  const seen = new Set<string>();
  const linkRe = /href="\/\/duckduckgo\.com\/l\/\?uddg=([^"&]+)[^"]*"\s+class=['"]result-link['"][^>]*>([\s\S]*?)<\/a>/gi;
  let lm: RegExpExecArray | null;
  while ((lm = linkRe.exec(html)) && sources.length < max) {
    const url = safeDecodeURIComponent(lm[1]);
    const title = stripHtml(lm[2]);
    if (!url || seen.has(url)) continue;
    if (/duckduckgo\.com|bing\.com\/aclick|googleadservices/i.test(url)) continue;
    seen.add(url);
    sources.push({ url, title, snippet: '' });
  }

  // Ghép snippet theo thứ tự (DDG Lite không gắn cặp rõ ràng)
  sources.forEach((src, i) => {
    if (snippets[i]) src.snippet = snippets[i];
  });

  return sources;
}

/** Fallback: Wikipedia (tiếng Việt) khi không tìm được gì. */
async function searchWikipedia(query: string, max: number): Promise<WebSource[]> {
  const res = await fetchText(
    `https://vi.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query
    )}&format=json&srlimit=${max}`,
    { method: 'GET', headers: { Accept: 'application/json' } },
    SEARCH_TIMEOUT_MS
  );
  if (!res.ok) return [];
  try {
    const json = JSON.parse(res.body);
    const list = json?.query?.search ?? [];
    return list.map((item: any) => ({
      title: String(item.title ?? ''),
      url: `https://vi.wikipedia.org/wiki/${encodeURIComponent(String(item.title ?? '').replace(/ /g, '_'))}`,
      snippet: stripHtml(String(item.snippet ?? '')),
    }));
  } catch {
    return [];
  }
}

async function searchTavily(query: string, max: number, key: string): Promise<WebSource[]> {
  const res = await fetchText(
    'https://api.tavily.com/search',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: key, query, max_results: max, search_depth: 'basic' }),
    },
    SEARCH_TIMEOUT_MS
  );
  if (!res.ok) throw new Error(`Tavily lỗi HTTP ${res.status}.`);
  const json = JSON.parse(res.body);
  return (json?.results ?? []).map((r: any) => ({
    title: String(r.title ?? ''),
    url: String(r.url ?? ''),
    snippet: String(r.content ?? ''),
  }));
}

async function searchBrave(query: string, max: number, key: string): Promise<WebSource[]> {
  const res = await fetchText(
    `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${max}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json', 'X-Subscription-Token': key },
    },
    SEARCH_TIMEOUT_MS
  );
  if (!res.ok) throw new Error(`Brave Search lỗi HTTP ${res.status}.`);
  const json = JSON.parse(res.body);
  return (json?.web?.results ?? []).map((r: any) => ({
    title: String(r.title ?? ''),
    url: String(r.url ?? ''),
    snippet: String(r.description ?? ''),
  }));
}

async function searchSerper(query: string, max: number, key: string): Promise<WebSource[]> {
  const res = await fetchText(
    'https://google.serper.dev/search',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-KEY': key },
      body: JSON.stringify({ q: query, num: max }),
    },
    SEARCH_TIMEOUT_MS
  );
  if (!res.ok) throw new Error(`Serper lỗi HTTP ${res.status}.`);
  const json = JSON.parse(res.body);
  return (json?.organic ?? []).map((r: any) => ({
    title: String(r.title ?? ''),
    url: String(r.link ?? ''),
    snippet: String(r.snippet ?? ''),
  }));
}

export interface WebSearchOptions {
  provider?: SearchProvider;
  apiKey?: string;
  maxResults?: number;
}

/**
 * Tìm kiếm web.
 *
 * - Có provider + key: dùng đúng provider đó (lỗi thì ném ra để người dùng biết).
 * - `auto` hoặc không có key: DuckDuckGo Lite -> Wikipedia -> rỗng.
 */
export async function searchWeb(query: string, opts: WebSearchOptions = {}): Promise<WebSource[]> {
  const max = Math.min(Math.max(opts.maxResults ?? 5, 1), 10);
  const provider: SearchProvider = opts.provider ?? 'auto';
  const key = (opts.apiKey ?? '').trim();

  if (key && provider === 'tavily') return searchTavily(query, max, key);
  if (key && provider === 'brave') return searchBrave(query, max, key);
  if (key && provider === 'serper') return searchSerper(query, max, key);

  const ddg = await searchDuckDuckGoLite(query, max);
  if (ddg.length > 0) return ddg;

  return searchWikipedia(query, Math.min(max, 3));
}

/**
 * Đọc một trang web thành text gọn.
 *
 * Ưu tiên fetch trực tiếp (nhanh, đúng nội dung). Nếu bị chặn/CORS thì thử
 * r.jina.ai (trả text sạch, có CORS) — dịch vụ này hay 403 khi hết quota free.
 */
export async function readPage(url: string): Promise<string> {
  const target = (url || '').trim();
  if (!target || !/^https?:\/\//i.test(target)) return '';

  const direct = await fetchText(
    target,
    {
      method: 'GET',
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'vi,en;q=0.8',
      },
    },
    READ_TIMEOUT_MS
  );
  if (direct.ok && direct.body) {
    const text = stripHtml(direct.body);
    if (text.length >= 200) return text.slice(0, MAX_PAGE_CHARS);
  }

  const viaJina = await fetchText(
    `${JINA_READ}${target}`,
    { method: 'GET', headers: { Accept: 'text/plain', 'User-Agent': UA } },
    READ_TIMEOUT_MS
  );
  if (viaJina.ok && viaJina.body.trim().length >= 200) {
    return viaJina.body.trim().slice(0, MAX_PAGE_CHARS);
  }

  return '';
}

/** Lấy URL đầu tiên trong tin nhắn (nếu người dùng dán link). */
export function extractFirstUrl(text: string): string | null {
  const match = (text || '').match(/https?:\/\/[^\s<>"')]+/i);
  return match ? match[0] : null;
}

export const WEB_CONTEXT_SYSTEM_HINT =
  'Bạn ĐANG có kết quả tra cứu web realtime ở phần NGỮ CẢNH WEB bên dưới. ' +
  'Hãy dùng thông tin đó để trả lời và luôn kèm link nguồn dạng markdown. ' +
  'Nếu dữ liệu không liên quan hoặc không đủ, hãy nói rõ là không tìm thấy rồi trả lời bằng kiến thức của bạn.';

/** Tìm kiếm + đọc vài trang để tạo ngữ cảnh cho model. */
export async function buildWebContext(
  query: string,
  opts: WebSearchOptions = {}
): Promise<WebResult> {
  const sources = await searchWeb(query, opts);
  const parts: string[] = [];

  parts.push(`THỜI ĐIỂM TRA CỨU: ${new Date().toLocaleString('vi-VN')}`);
  parts.push(`TRUY VẤN: ${query}`);

  if (sources.length === 0) {
    parts.push('(Không tìm được kết quả tìm kiếm nào.)');
    return { query, sources, content: parts.join('\n') };
  }

  parts.push('KẾT QUẢ TÌM KIẾM:');
  sources.forEach((s, i) => {
    parts.push(
      `${i + 1}. ${s.title || s.url}\n   ${s.url}${s.snippet ? `\n   ${s.snippet}` : ''}`
    );
  });

  // Đọc nội dung 2 trang đầu để có dữ liệu thật
  const toRead = sources.slice(0, 2).filter((s) => /^https?:\/\//i.test(s.url));
  const contents = await Promise.all(toRead.map((s) => readPage(s.url)));

  contents.forEach((text, i) => {
    if (text) parts.push(`\n--- NỘI DUNG: ${toRead[i].url} ---\n${text}`);
  });

  return { query, sources, content: parts.join('\n') };
}

