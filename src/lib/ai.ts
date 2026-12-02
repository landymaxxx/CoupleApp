import AsyncStorage from '@react-native-async-storage/async-storage';
import { get, onValue, ref, set } from 'firebase/database';

import { auth, db } from '../../firebase';
import {
  SearchProvider,
  WEB_CONTEXT_SYSTEM_HINT,
  WebSearchOptions,
  WebSource,
  buildWebContext,
  extractFirstUrl,
  readPage,
} from './web';

/**
 * Cấu hình AI dùng endpoint OpenAI-compatible.
 * Đổi provider chỉ cần đổi baseUrl + model + key, không cần build lại app.
 */
export interface AIConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  systemPrompt?: string;
  /** Tuỳ chọn: nếu điền, app gọi qua proxy và KHÔNG gửi apiKey. */
  proxyUrl?: string;
  /** Bật duyệt web realtime cho bot. */
  webEnabled?: boolean;
  /** Nguồn tìm kiếm: auto (DuckDuckGo, không cần key) hoặc provider có key. */
  searchProvider?: SearchProvider;
  /** API key cho provider tìm kiếm (không bắt buộc). */
  searchApiKey?: string;
  /** Số kết quả tìm kiếm tối đa. */
  webMaxResults?: number;
  /** uid của người tạo cấu hình dùng chung (chỉ người này được sửa). */
  ownerUid?: string;
  /** Thời điểm cập nhật gần nhất. */
  updatedAt?: number;
}

export interface ChatTurn {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export const MAX_HISTORY = 20;
export const REQUEST_TIMEOUT_MS = 30000;

export const DEFAULT_SYSTEM_PROMPT =
  'Bạn là trợ lý AI thân thiện trong ứng dụng CoupleApp. ' +
  'Luôn trả lời bằng tiếng Việt, ngắn gọn, tự nhiên và dễ thương.';

export const EMPTY_AI_CONFIG: AIConfig = {
  baseUrl: '',
  apiKey: '',
  model: '',
  systemPrompt: DEFAULT_SYSTEM_PROMPT,
  proxyUrl: '',
  webEnabled: false,
  searchProvider: 'auto',
  searchApiKey: '',
  webMaxResults: 5,
};

const CACHE_PREFIX = 'ai_config_';

/** Node dùng chung cho MỌI tài khoản. */
export const SHARED_CONFIG_PATH = 'aiConfig/shared';

function cacheKey(uid: string) {
  return `${CACHE_PREFIX}${uid}`;
}

/** Bỏ dấu "/" cuối và các hậu tố endpoint nếu người dùng dán cả URL đầy đủ. */
export function normalizeBaseUrl(input: string): string {
  let url = (input || '').trim();
  if (!url) return '';
  url = url.replace(/\/+$/, '');
  url = url.replace(/\/chat\/completions$/i, '');
  url = url.replace(/\/completions$/i, '');
  url = url.replace(/\/models$/i, '');
  url = url.replace(/\/+$/, '');
  // Nếu chưa có phần version (/v1, /v1beta, ...) thì mặc định thêm /v1
  if (!/\/v\d+[a-z]*$/i.test(url)) {
    url = `${url}/v1`;
  }
  return url;
}

export function maskApiKey(key: string): string {
  const k = (key || '').trim();
  if (!k) return '';
  if (k.length <= 8) return '*'.repeat(k.length);
  return `${k.slice(0, 4)}...${k.slice(-4)}`;
}

export function isConfigReady(cfg: AIConfig | null | undefined): boolean {
  if (!cfg) return false;
  const hasAuth = !!cfg.apiKey?.trim() || !!cfg.proxyUrl?.trim();
  return !!cfg.baseUrl?.trim() && !!cfg.model?.trim() && hasAuth;
}


/**
 * Chuyển cấu hình riêng cũ (aiConfig/{uid}) lên node dùng chung.
 *
 * Chỉ tài khoản Landy làm được, và chỉ khi node dùng chung chưa tồn tại.
 */
export async function migrateLegacyConfigToShared(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;

  try {
    const sharedSnap = await get(ref(db, SHARED_CONFIG_PATH));
    if (sharedSnap.exists()) return false;
    if (!(await isAIAdmin())) return false;

    const legacySnap = await get(ref(db, `aiConfig/${user.uid}`));
    if (!legacySnap.exists()) return false;

    const legacy = (legacySnap.val() || {}) as Record<string, unknown>;
    await set(ref(db, SHARED_CONFIG_PATH), {
      ...EMPTY_AI_CONFIG,
      ...legacy,
      ownerUid: user.uid,
      updatedAt: Date.now(),
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Đọc cấu hình AI.
 *
 * Thứ tự: node dùng chung (`aiConfig/shared`) -> tự chuyển từ cấu hình riêng cũ
 * -> cache trên máy (dùng được offline).
 */
export async function loadAIConfig(): Promise<AIConfig | null> {
  const user = auth.currentUser;
  if (!user) return null;

  let cached: AIConfig | null = null;
  try {
    const raw = await AsyncStorage.getItem(cacheKey(user.uid));
    if (raw) cached = { ...EMPTY_AI_CONFIG, ...JSON.parse(raw) } as AIConfig;
  } catch {
    // chưa có cache
  }

  try {
    let snap = await get(ref(db, SHARED_CONFIG_PATH));

    // Chưa có node dùng chung -> thử chuyển cấu hình riêng của Landy lên
    if (!snap.exists() && (await migrateLegacyConfigToShared())) {
      snap = await get(ref(db, SHARED_CONFIG_PATH));
    }

    if (snap.exists()) {
      const shared = { ...EMPTY_AI_CONFIG, ...snap.val() } as AIConfig;
      try {
        await AsyncStorage.setItem(cacheKey(user.uid), JSON.stringify(shared));
      } catch {
        // cache là tuỳ chọn
      }
      return shared;
    }
  } catch {
    // offline hoặc rules chặn -> thử tiếp
  }

  // Tương thích ngược: cấu hình riêng của chính tài khoản này
  try {
    const snap = await get(ref(db, `aiConfig/${user.uid}`));
    if (snap.exists()) {
      return { ...EMPTY_AI_CONFIG, ...snap.val() } as AIConfig;
    }
  } catch {
    // offline hoặc rules chặn -> dùng cache
  }

  return cached;
}

/** Tài khoản duy nhất được phép đổi cấu hình AI dùng chung. */
export const OWNER_USERNAME = 'Landy';

export function isOwnerUsername(username?: string | null): boolean {
  return (username || '').trim().toLowerCase() === OWNER_USERNAME.toLowerCase();
}

/** Tài khoản hiện tại có phải chủ cấu hình AI không (username === Landy). */
export async function isAIAdmin(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  try {
    const snap = await get(ref(db, `users/${user.uid}/username`));
    return isOwnerUsername(snap.exists() ? String(snap.val()) : '');
  } catch {
    return false;
  }
}

/**
 * Theo dõi cấu hình dùng chung realtime.
 *
 * Nhờ vậy khi chủ tài khoản đổi key/model, mọi máy khác nhận ngay.
 */
export function subscribeAIConfig(onConfig: (cfg: AIConfig | null) => void): () => void {
  const user = auth.currentUser;
  if (!user) {
    onConfig(null);
    return () => {};
  }

  return onValue(
    ref(db, SHARED_CONFIG_PATH),
    (snapshot) => {
      if (!snapshot.exists()) return;
      const cfg = { ...EMPTY_AI_CONFIG, ...snapshot.val() } as AIConfig;
      AsyncStorage.setItem(cacheKey(user.uid), JSON.stringify(cfg)).catch(() => {});
      onConfig(cfg);
    },
    () => {
      // rules chặn đọc -> giữ cấu hình hiện có
    }
  );
}

export async function saveAIConfig(cfg: AIConfig): Promise<AIConfig> {
  const user = auth.currentUser;
  if (!user) throw new Error('Bạn cần đăng nhập để lưu cấu hình.');

  // Chỉ tài khoản Landy được đổi cấu hình dùng chung; người khác chỉ chat.
  if (!(await isAIAdmin())) {
    throw new Error(
      `Chỉ tài khoản ${OWNER_USERNAME} được đổi cấu hình AI. Bạn vẫn chat được bằng cấu hình dùng chung.`
    );
  }

  const payload: AIConfig = {
    baseUrl: normalizeBaseUrl(cfg.baseUrl),
    apiKey: (cfg.apiKey || '').trim(),
    model: (cfg.model || '').trim(),
    systemPrompt: (cfg.systemPrompt || '').trim() || DEFAULT_SYSTEM_PROMPT,
    proxyUrl: (cfg.proxyUrl || '').trim().replace(/\/+$/, ''),
    webEnabled: !!cfg.webEnabled,
    searchProvider: cfg.searchProvider || 'auto',
    searchApiKey: (cfg.searchApiKey || '').trim(),
    webMaxResults: Math.min(Math.max(cfg.webMaxResults || 5, 1), 10),
    ownerUid: user.uid,
    updatedAt: Date.now(),
  };

  await set(ref(db, SHARED_CONFIG_PATH), payload);

  // Xác nhận đã ghi thật sự lên Firebase (phát hiện sớm nếu rules chặn)
  try {
    const check = await get(ref(db, SHARED_CONFIG_PATH));
    if (!check.exists()) {
      throw new Error(
        'Firebase không lưu được cấu hình dùng chung (aiConfig/shared). Kiểm tra Realtime Database rules.'
      );
    }
  } catch (error: any) {
    if (String(error?.message || '').includes('Firebase không lưu được')) throw error;
    // không đọc lại được -> vẫn coi như đã lưu
  }

  try {
    await AsyncStorage.setItem(cacheKey(user.uid), JSON.stringify(payload));
  } catch {
    // cache là tuỳ chọn
  }

  return payload;
}

function endpoint(cfg: AIConfig, path: string): string {
  const proxy = (cfg.proxyUrl || '').trim().replace(/\/+$/, '');
  if (proxy) return `${proxy}${path}`;
  return `${normalizeBaseUrl(cfg.baseUrl)}${path}`;
}

async function buildHeaders(cfg: AIConfig): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };

  if ((cfg.proxyUrl || '').trim()) {
    // Qua proxy: gửi Firebase ID token, proxy giữ API key.
    headers['X-AI-Model'] = cfg.model.trim();
    const user = auth.currentUser;
    if (user) {
      try {
        headers.Authorization = `Bearer ${await user.getIdToken()}`;
      } catch {
        // proxy sẽ báo lỗi nếu thiếu token
      }
    }
    return headers;
  }

  headers.Authorization = `Bearer ${cfg.apiKey.trim()}`;
  return headers;
}

function extractErrorDetail(body: string): string {
  if (!body) return '';
  try {
    const json = JSON.parse(body);
    const msg = json?.error?.message ?? json?.error ?? json?.message ?? json?.detail;
    if (typeof msg === 'string' && msg.trim()) return ` Chi tiết: ${msg.trim()}`;
  } catch {
    const trimmed = body.trim();
    if (trimmed && trimmed.length < 200) return ` Chi tiết: ${trimmed}`;
  }
  return '';
}

function describeHttpError(status: number, body: string): string {
  const detail = extractErrorDetail(body);
  if (status === 401 || status === 403) return `Sai API key hoặc không có quyền truy cập.${detail}`;
  if (status === 404) return `Không tìm thấy endpoint. Kiểm tra lại Base URL và Model ID.${detail}`;
  if (status === 429) return `Hết quota hoặc gọi quá nhanh (429).${detail}`;
  if (status === 400) return `Yêu cầu không hợp lệ (400). Kiểm tra lại Model ID.${detail}`;
  if (status >= 500) return `Máy chủ AI lỗi (${status}). Thử lại sau.${detail}`;
  return `Lỗi HTTP ${status}.${detail}`;
}

async function requestWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const hasAbort = typeof AbortController !== 'undefined';
  const controller = hasAbort ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : null;

  try {
    return await fetch(url, controller ? { ...init, signal: controller.signal } : init);
  } catch (error: any) {
    if (error?.name === 'AbortError') {
      throw new Error(
        `Hết thời gian chờ (${REQUEST_TIMEOUT_MS / 1000}s). Kiểm tra mạng hoặc Base URL.`
      );
    }
    throw new Error(
      `Không kết nối được endpoint. Kiểm tra mạng và Base URL. (${error?.message ?? 'lỗi mạng'})`
    );
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Gọi chat completion. Trả về nội dung trả lời dạng text.
 * `modelOverride` để test nhanh một model khác mà chưa cần lưu.
 */
export interface AskAIOptions {
  /** Ghi đè model cho lần gọi này (không cần lưu). */
  model?: string;
  /** Nội dung nhét thêm vào system prompt (vd ngữ cảnh web). */
  extraSystem?: string;
}

export async function askAI(
  history: ChatTurn[],
  cfg: AIConfig,
  opts?: AskAIOptions
): Promise<string> {
  if (!isConfigReady(cfg)) {
    throw new Error('Chưa cấu hình AI. Mở ⚙️ Cấu hình AI để nhập Base URL, API key và Model.');
  }

  const model = (opts?.model || cfg.model || '').trim();
  const basePrompt = cfg.systemPrompt?.trim() || DEFAULT_SYSTEM_PROMPT;
  const systemPrompt = opts?.extraSystem ? `${basePrompt}\n\n${opts.extraSystem}` : basePrompt;
  const messages: ChatTurn[] = [{ role: 'system', content: systemPrompt }, ...history];

  const res = await requestWithTimeout(endpoint(cfg, '/chat/completions'), {
    method: 'POST',
    headers: await buildHeaders(cfg),
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.7,
      max_tokens: 800,
      stream: false,
    }),
  });

  const text = await res.text();
  if (!res.ok) throw new Error(describeHttpError(res.status, text));

  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('Endpoint trả về dữ liệu không phải JSON. Kiểm tra lại Base URL.');
  }

  const content =
    json?.choices?.[0]?.message?.content ??
    json?.choices?.[0]?.text ??
    json?.message?.content ??
    (Array.isArray(json?.content) ? json.content.map((p: any) => p?.text ?? '').join('') : undefined);

  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('Endpoint không trả về nội dung trả lời. Kiểm tra lại Model ID.');
  }

  return content.trim();
}

function parseModelIds(json: any): string[] {
  const arr = Array.isArray(json?.data)
    ? json.data
    : Array.isArray(json?.models)
      ? json.models
      : Array.isArray(json)
        ? json
        : [];

  return arr
    .map((m: any) => (typeof m === 'string' ? m : (m?.id ?? m?.name ?? m?.model)))
    .filter((id: any): id is string => typeof id === 'string' && id.trim().length > 0)
    .sort((a: string, b: string) => a.localeCompare(b));
}

/** Lấy danh sách model từ endpoint /models (chuẩn OpenAI). */
export async function listModels(cfg: AIConfig): Promise<string[]> {
  const hasKey = !!cfg.apiKey?.trim() || !!cfg.proxyUrl?.trim();
  if (!cfg.baseUrl?.trim() || !hasKey) {
    throw new Error('Cần Base URL và API key trước khi lấy danh sách model.');
  }

  const res = await requestWithTimeout(endpoint(cfg, '/models'), {
    method: 'GET',
    headers: await buildHeaders(cfg),
  });

  const text = await res.text();
  if (!res.ok) throw new Error(describeHttpError(res.status, text));

  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('Endpoint /models trả về dữ liệu không phải JSON.');
  }

  const ids = parseModelIds(json);
  if (ids.length === 0) {
    throw new Error('Endpoint /models không trả về model nào. Bạn có thể nhập Model ID thủ công.');
  }
  return ids;
}

/** Chuyển tin nhắn trong phòng thành lịch sử hội thoại cho API. */
export function toChatTurns(
  items: { text?: string; isBot?: boolean }[],
  limit: number = MAX_HISTORY
): ChatTurn[] {
  return (items || [])
    .filter((m) => typeof m?.text === 'string' && m.text.trim().length > 0)
    .slice(-limit)
    .map((m) => ({ role: m.isBot ? 'assistant' : 'user', content: m.text as string }));
}

export interface WebAnswer {
  reply: string;
  sources: WebSource[];
}

/**
 * Trả lời có duyệt web realtime.
 *
 * - Tin nhắn có link -> đọc trực tiếp trang đó.
 * - Không có link -> tìm kiếm theo nội dung tin nhắn rồi đọc 2 trang đầu.
 */
export async function askAIWithWeb(
  history: ChatTurn[],
  cfg: AIConfig,
  query: string
): Promise<WebAnswer> {
  const opts: WebSearchOptions = {
    provider: cfg.searchProvider ?? 'auto',
    apiKey: cfg.searchApiKey ?? '',
    maxResults: cfg.webMaxResults ?? 5,
  };

  let webContext = '';
  let sources: WebSource[] = [];

  const directUrl = extractFirstUrl(query);
  if (directUrl) {
    const page = await readPage(directUrl);
    webContext = `NGUỒN: ${directUrl}\n${page || '(Không đọc được nội dung trang.)'}`;
    sources = [{ title: directUrl, url: directUrl, snippet: '' }];
  } else {
    const result = await buildWebContext(query, opts);
    webContext = result.content;
    sources = result.sources;
  }

  const reply = await askAI(history, cfg, {
    extraSystem: `${WEB_CONTEXT_SYSTEM_HINT}\n\n=== NGỮ CẢNH WEB ===\n${webContext}`,
  });

  return { reply, sources };
}


