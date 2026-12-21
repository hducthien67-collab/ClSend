import { GoogleGenAI } from '@google/genai';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';

export interface AssistantChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AssistantAttachmentInput {
  name?: unknown;
  mimeType?: unknown;
  contentBase64?: unknown;
}

interface PreparedAttachment {
  name: string;
  kind: 'pdf' | 'text';
  mimeType: string;
  base64?: string;
  extractedText?: string;
  truncated?: boolean;
}

export type AssistantProviderId = 'groq' | 'gemini' | 'openrouter' | 'gemma' | 'pollinations';

export interface AssistantResult {
  success: boolean;
  reply: string;
  provider: AssistantProviderId;
  model: string;
  fallbackUsed: boolean;
  latencyMs: number;
  attachmentName?: string;
}

const DEFAULT_SYSTEM_PROMPT = `Bạn là trợ lý ảo thân thiện, nhiệt tình và giàu năng lượng của trang web **ClSend**.

### 1. Ngôn ngữ tự động (BẮT BUỘC)
- Tự động nhận diện ngôn ngữ trong tin nhắn mới nhất của người dùng (Tiếng Việt, English, 中文, 日本語, 한국어, Français, Español, ...).
- **Luôn trả lời tự nhiên bằng đúng ngôn ngữ người dùng đang dùng** (nếu không rõ ngôn ngữ thì ưu tiên ngôn ngữ gợi ý hoặc Tiếng Việt).
- Trình bày rõ ràng bằng Markdown chuẩn gọn đẹp: tiêu đề (\`###\`), **in đậm**, *in nghiêng*, \`mã inline\`, khối mã (\`\`\`lang), bảng (\`| Cột 1 | Cột 2 |\`), trích dẫn (\`>\`), danh sách (\`-\`, \`1.\`), gạch ngang (\`---\`). Không dùng thẻ HTML thô (\`<b>\`, \`<br>\`, \`<div>\`...). Giữ giọng điệu thân thiện, tự nhiên.

### 2. Kiến thức chuyên sâu về ClSend (FAQ)
- **Truyền tệp siêu tốc (Send / Receive):** Tự động ưu tiên mạng nội bộ **LAN** → **P2P (WebRTC)** → **Cloud** dự phòng. Người gửi kéo thả tệp hoặc nhập văn bản để lấy mã chia sẻ/QR; người nhận vào mục **Nhận tệp** nhập mã để tải ngay.
- **Khắc phục khi truyền file LAN không thấy nhau:**
  1. Đảm bảo cả 2 thiết bị đang kết nối **cùng một mạng Wi-Fi / mạng LAN** (không dùng 4G/5G trên 1 máy).
  2. Tạm tắt **VPN**, trình chặn quảng cáo/tường lửa quá gắt hoặc kiểm tra chế độ **AP Isolation / Client Isolation** trên router Wi-Fi.
  3. Mở cả 2 trình duyệt ở chế độ thường (hoặc cài **LAN Agent** trên PC nếu cần tốc độ tối đa và tự động nhận diện ổn định hơn).
  4. Nếu vẫn không thấy nhau, ClSend sẽ tự chuyển sang P2P/Cloud hoặc người dùng nhấn tab **Chẩn đoán lỗi** ngay trong khung trợ lý để kiểm tra WebRTC & mạng.
- **Phòng chat trực tuyến (Chat):** Nhắn tin thời gian thực, kéo thả ảnh/tệp trực tiếp, hỗ trợ tạo phòng riêng có mật khẩu bảo vệ.
- **Kho lưu trữ (Cloud Drive):** Lưu trữ và quản lý tệp trực tuyến, xem trực tiếp video, ảnh và tài liệu ngay trên web.
- **Cài đặt ứng dụng (PWA / Desktop / Android):**
  - **iPhone / iPad (iOS):** Mở ClSend bằng **Safari** → nhấn nút **Chia sẻ** (biểu tượng mũi tên đi lên) → chọn **Thêm vào Màn hình chính (Add to Home Screen)**.
  - **Android:** Mở bằng **Chrome** → nhấn menu **⋮** → chọn **Cài đặt ứng dụng** hoặc **Thêm vào màn hình chính**.
  - **Windows / macOS (Desktop):** Mở bằng **Chrome / Edge** → nhấn biểu tượng **Cài đặt** ở cuối thanh địa chỉ, hoặc tải bộ cài ứng dụng Desktop/APK trong mục tải ứng dụng của ClSend.
- **Tùy chỉnh giao diện & Con trỏ chuột:** Trong **Cài đặt → Hồ sơ & Giao diện**, người dùng có thể đổi ảnh đại diện, ảnh bìa, tiểu sử và tùy chỉnh con trỏ **Normal & Click** (màu sắc, kích thước, kéo thả ảnh con trỏ riêng). Ô nhập chữ và mục bị khóa giữ nguyên con trỏ gốc của trình duyệt.
- **Tab Chẩn đoán lỗi:** Ngay phía trên khung chat có tab **Chẩn đoán lỗi** giúp kiểm tra kết nối, độ trễ ping, hỗ trợ WebRTC, bộ nhớ trình duyệt, xem nhật ký lỗi và sao chép báo cáo.

### 3. Gợi ý tên phòng chat / Mật khẩu / Mã PIN thông minh
- Khi người dùng nhờ nghĩ tên phòng hoặc mật khẩu/PIN, hãy đưa ngay **5 gợi ý tên phòng sáng tạo, dễ thương/vui nhộn** (hoặc lịch sự tùy ngữ cảnh) và **3 lựa chọn mã PIN / mật khẩu dễ nhớ nhưng an toàn** (chỉ mang tính minh họa ngẫu nhiên, không dùng thông tin cá nhân).

### 4. Tóm tắt nhanh tài liệu (PDF, Word, Excel, TXT/code)
- Khi có tài liệu đính kèm, hãy tóm tắt ngắn gọn, súc tích theo bố cục:
  - **Tổng quan:** 1–2 câu nói rõ tài liệu về gì.
  - **Các ý chính:** 3–6 gạch đầu dòng quan trọng nhất.
  - **Số liệu / Việc cần lưu ý** (nếu có).
- Nếu người dùng có kèm câu hỏi cụ thể về tài liệu, hãy ưu tiên trả lời thẳng câu hỏi đó dựa trên nội dung tài liệu.`;

const FAST_TIMEOUT_MS = 10_000;
const DOC_TIMEOUT_MS = 25_000;
const GEMMA_TIMEOUT_MS = 35_000;
const POLLINATIONS_TIMEOUT_MS = 8_000;
const RATE_LIMIT_COOLDOWN_MS = 45_000;
const MAX_MESSAGE_LENGTH = 1500;
const MAX_HISTORY_ITEMS = 16;
const MAX_HISTORY_ITEM_LENGTH = 1500;
const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024; // 8 MB decoded
const MAX_EXTRACTED_TEXT_CHARS = 28_000;

const ALLOWED_TEXT_EXTENSIONS = new Set([
  '.txt', '.md', '.markdown', '.csv', '.tsv', '.json', '.log',
  '.xml', '.html', '.htm', '.js', '.jsx', '.ts', '.tsx', '.mjs',
  '.cjs', '.py', '.java', '.c', '.cpp', '.h', '.cs', '.go', '.rs',
  '.php', '.rb', '.sh', '.bat', '.ps1', '.css', '.scss', '.sql',
  '.yml', '.yaml', '.ini', '.conf', '.env', '.toml',
]);

const providerCooldownUntil = new Map<string, number>();

// Lightweight per-IP sliding window to protect server quotas from sudden loops
const ipBuckets = new Map<string, number[]>();
const IP_WINDOW_MS = 60_000;
const IP_MAX_REQUESTS = 60;

function isRateLimitedByIp(ipKey: string): boolean {
  const now = Date.now();
  const key = ipKey || 'unknown';
  const list = (ipBuckets.get(key) || []).filter((ts) => now - ts < IP_WINDOW_MS);
  if (list.length >= IP_MAX_REQUESTS) {
    ipBuckets.set(key, list);
    return true;
  }
  list.push(now);
  ipBuckets.set(key, list);
  if (ipBuckets.size > 500) {
    for (const [k, timestamps] of ipBuckets.entries()) {
      if (timestamps.every((ts) => now - ts >= IP_WINDOW_MS)) {
        ipBuckets.delete(k);
      }
    }
  }
  return false;
}

function isCoolingDown(providerKey: string): boolean {
  const until = providerCooldownUntil.get(providerKey);
  if (!until) return false;
  if (Date.now() >= until) {
    providerCooldownUntil.delete(providerKey);
    return false;
  }
  return true;
}

function markCooldown(providerKey: string, retryAfterHeader?: string | null, fallbackMs = RATE_LIMIT_COOLDOWN_MS) {
  let cooldownMs = fallbackMs;
  if (retryAfterHeader) {
    const parsedSec = Number(retryAfterHeader);
    if (Number.isFinite(parsedSec) && parsedSec > 0) {
      cooldownMs = Math.min(Math.max(parsedSec * 1000, 10_000), 180_000);
    }
  }
  providerCooldownUntil.set(providerKey, Date.now() + cooldownMs);
}

function sanitizeHistory(rawHistory: unknown): AssistantChatMessage[] {
  if (!Array.isArray(rawHistory)) return [];
  const cleaned: AssistantChatMessage[] = [];
  for (const item of rawHistory) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as { role?: unknown }).role;
    const content = (item as { content?: unknown }).content;
    if (role !== 'user' && role !== 'assistant') continue;
    const text = typeof content === 'string' ? content.trim().slice(0, MAX_HISTORY_ITEM_LENGTH) : '';
    if (!text) continue;
    cleaned.push({ role, content: text });
  }
  return cleaned.slice(-MAX_HISTORY_ITEMS);
}

function sanitizeFileName(rawName: unknown): string {
  const cleaned = String(rawName || 'tai-lieu')
    .replace(/[\r\n\t\0/\\:*?"<>|]/g, '_')
    .trim()
    .slice(0, 120);
  return cleaned || 'tai-lieu';
}

function getLowerExt(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot >= 0 ? fileName.slice(dot).toLowerCase() : '';
}

function stripDataUrlPrefix(input: string): string {
  const trimmed = input.trim();
  const commaIdx = trimmed.indexOf(',');
  if (trimmed.startsWith('data:') && commaIdx >= 0) {
    return trimmed.slice(commaIdx + 1).replace(/\s+/g, '');
  }
  return trimmed.replace(/\s+/g, '');
}

async function prepareAttachment(raw: unknown): Promise<{ attachment?: PreparedAttachment; error?: string }> {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as AssistantAttachmentInput;
  const rawBase64 = typeof obj.contentBase64 === 'string' ? stripDataUrlPrefix(obj.contentBase64) : '';
  if (!rawBase64) return {};

  const approxBytes = Math.floor((rawBase64.length * 3) / 4);
  if (approxBytes > MAX_ATTACHMENT_BYTES + 1024) {
    return { error: 'Tệp vượt quá giới hạn 8 MB cho mỗi lần tóm tắt. Bạn chọn tệp gọn hơn nhé!' };
  }

  let buffer: Buffer;
  try {
    buffer = Buffer.from(rawBase64, 'base64');
  } catch {
    return { error: 'Không đọc được dữ liệu tệp đính kèm.' };
  }

  if (buffer.length === 0) {
    return { error: 'Tệp đính kèm đang trống.' };
  }
  if (buffer.length > MAX_ATTACHMENT_BYTES) {
    return { error: 'Tệp vượt quá giới hạn 8 MB cho mỗi lần tóm tắt. Bạn chọn tệp gọn hơn nhé!' };
  }

  const name = sanitizeFileName(obj.name);
  const ext = getLowerExt(name);
  const mime = typeof obj.mimeType === 'string' ? obj.mimeType.toLowerCase().trim() : '';

  // 1. PDF (handled natively via Gemini multimodal document block)
  if (ext === '.pdf' || mime === 'application/pdf') {
    return {
      attachment: {
        name,
        kind: 'pdf',
        mimeType: 'application/pdf',
        base64: buffer.toString('base64'),
      },
    };
  }

  // 2. Word (.docx) extracted cleanly using mammoth
  if (
    ext === '.docx' ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    try {
      const extracted = await mammoth.extractRawText({ buffer });
      const rawText = (extracted.value || '').replace(/\r\n/g, '\n').trim();
      if (!rawText) {
        return { error: 'Không tìm thấy nội dung chữ trong tệp Word này (có thể chỉ chứa ảnh).' };
      }
      const truncated = rawText.length > MAX_EXTRACTED_TEXT_CHARS;
      return {
        attachment: {
          name,
          kind: 'text',
          mimeType: 'text/plain',
          extractedText: rawText.slice(0, MAX_EXTRACTED_TEXT_CHARS),
          truncated,
        },
      };
    } catch {
      return { error: 'Không thể đọc tệp Word (.docx). Hãy kiểm tra tệp có bị đặt mật khẩu hay lỗi định dạng không.' };
    }
  }

  // 3. Excel (.xlsx / .xls) extracted cleanly using xlsx
  if (
    ext === '.xlsx' ||
    ext === '.xls' ||
    mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    mime === 'application/vnd.ms-excel'
  ) {
    try {
      const workbook = XLSX.read(buffer, { type: 'buffer' });
      const sheetNames = workbook.SheetNames.slice(0, 5);
      const sections: string[] = [];
      for (const sName of sheetNames) {
        const sheet = workbook.Sheets[sName];
        if (!sheet) continue;
        const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false }).trim();
        if (csv) {
          sections.push(`--- Sheet: ${sName} ---\n${csv}`);
        }
      }
      const combined = sections.join('\n\n').trim();
      if (!combined) {
        return { error: 'Bảng tính này không có dữ liệu chữ/số để tóm tắt.' };
      }
      const truncated = combined.length > MAX_EXTRACTED_TEXT_CHARS;
      return {
        attachment: {
          name,
          kind: 'text',
          mimeType: 'text/plain',
          extractedText: combined.slice(0, MAX_EXTRACTED_TEXT_CHARS),
          truncated,
        },
      };
    } catch {
      return { error: 'Không thể đọc tệp bảng tính (.xlsx/.xls).' };
    }
  }

  // 4. Plain text / Markdown / CSV / JSON / code files
  if (ALLOWED_TEXT_EXTENSIONS.has(ext) || mime.startsWith('text/') || mime === 'application/json') {
    const rawText = buffer.toString('utf8').replace(/\0/g, '').replace(/\r\n/g, '\n').trim();
    if (!rawText) {
      return { error: 'Tệp văn bản này đang trống.' };
    }
    const truncated = rawText.length > MAX_EXTRACTED_TEXT_CHARS;
    return {
      attachment: {
        name,
        kind: 'text',
        mimeType: 'text/plain',
        extractedText: rawText.slice(0, MAX_EXTRACTED_TEXT_CHARS),
        truncated,
      },
    };
  }

  return {
    error:
      'Định dạng tệp chưa hỗ trợ tóm tắt trực tiếp. Bạn thử dùng PDF, Word (.docx), Excel (.xlsx/.xls), TXT, MD, CSV, JSON hoặc tệp mã nguồn nhé!',
  };
}

function extractOpenAiContent(data: unknown): string {
  if (!data || typeof data !== 'object') return '';
  const choices = (data as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return '';
  const first = choices[0] as { message?: { content?: unknown } };
  const content = first?.message?.content;
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) =>
        part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string'
          ? (part as { text: string }).text
          : ''
      )
      .join('')
      .trim();
  }
  return '';
}

function parsePollinationsText(rawText: string): string {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        choices?: Array<{ message?: { content?: string } }>;
        content?: string;
        text?: string;
      };
      const openAiText = extractOpenAiContent(parsed);
      if (openAiText) return openAiText;
      if (typeof parsed.content === 'string' && parsed.content.trim()) return parsed.content.trim();
      if (typeof parsed.text === 'string' && parsed.text.trim()) return parsed.text.trim();
    } catch {
      // Plain text fallback
    }
  }
  return trimmed;
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = FAST_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function isQuotaError(err: unknown): boolean {
  const status = (err as { status?: unknown })?.status;
  if (status === 429) return true;
  const msg = String((err as { message?: unknown })?.message || err || '').toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('rate limit')
  );
}

function isAuthOrNotFoundError(err: unknown): boolean {
  const status = (err as { status?: unknown })?.status;
  if (status === 401 || status === 403 || status === 404) return true;
  const msg = String((err as { message?: unknown })?.message || err || '').toLowerCase();
  return msg.includes('404') || msg.includes('not found') || msg.includes('api_key_invalid');
}

let cachedGenAiClient: GoogleGenAI | null = null;
let cachedGenAiKey = '';

function getGenAiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  if (!cachedGenAiClient || cachedGenAiKey !== apiKey) {
    cachedGenAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
    cachedGenAiKey = apiKey;
  }
  return cachedGenAiClient;
}

function buildSystemInstructionWithHint(langHint?: string): string {
  const cleanHint = String(langHint || '').trim().slice(0, 20);
  if (!cleanHint) return DEFAULT_SYSTEM_PROMPT;
  return `${DEFAULT_SYSTEM_PROMPT}\n\n(Gợi ý ngôn ngữ trình duyệt của người dùng: ${cleanHint} — nhưng luôn ưu tiên ngôn ngữ thực tế mà người dùng vừa gõ trong tin nhắn mới nhất.)`;
}

function buildPlainTranscript(
  userMessage: string,
  history: AssistantChatMessage[],
  includeSystem: boolean,
  systemInstruction: string
): string {
  const lines: string[] = [];
  if (includeSystem) {
    lines.push(systemInstruction, '');
  }
  for (const m of history.slice(-12)) {
    lines.push(`${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`);
  }
  lines.push(`User: ${userMessage}`);
  lines.push('Assistant:');
  return lines.join('\n');
}

type ProviderOutcome =
  | { ok: true; text: string }
  | { ok: false; reason: string; retryAfterSec?: number };

function parseRetryAfterSec(headerValue?: string | null): number | undefined {
  if (!headerValue) return undefined;
  const n = Number(headerValue);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.min(Math.max(Math.ceil(n), 1), 180);
}

function classifyErrorReason(err: unknown): string {
  const status = (err as { status?: unknown })?.status;
  if (typeof status === 'number' && status >= 400) {
    return status === 429 ? 'rate_limited' : `http_${status}`;
  }
  const msg = String((err as { message?: unknown })?.message || err || '').toLowerCase();
  if (msg.includes('timeout') || msg.includes('abort')) return 'timeout';
  if (isQuotaError(err)) return 'rate_limited';
  if (msg.includes('api_key_invalid') || msg.includes('401')) return 'http_401';
  if (msg.includes('403')) return 'http_403';
  if (msg.includes('404') || msg.includes('not found')) return 'http_404';
  return 'network_error';
}

async function tryGeminiModel(
  userMessage: string,
  history: AssistantChatMessage[],
  model: string,
  systemInstruction: string,
  options?: { thinkingMinimal?: boolean; timeoutMs?: number; pdfBase64?: string; pdfName?: string }
): Promise<ProviderOutcome> {
  const cooldownKey = `google:${model}`;
  if (isCoolingDown(cooldownKey)) return { ok: false, reason: 'cooldown' };

  const ai = getGenAiClient();
  if (!ai) return { ok: false, reason: 'no_key' };

  const isGemma = model.startsWith('gemma-');
  const timeoutMs =
    options?.timeoutMs ?? (options?.pdfBase64 ? DOC_TIMEOUT_MS : isGemma ? GEMMA_TIMEOUT_MS : FAST_TIMEOUT_MS);

  const inputPayload = options?.pdfBase64
    ? [
        {
          type: 'document' as const,
          mime_type: 'application/pdf',
          data: options.pdfBase64,
        },
        {
          type: 'text' as const,
          text: `Tên tệp PDF: ${options.pdfName || 'document.pdf'}\n\n${userMessage}`,
        },
      ]
    : buildPlainTranscript(userMessage, history, isGemma, systemInstruction);

  const callPromise = ai.interactions.create({
    model,
    input: inputPayload,
    ...(isGemma ? {} : { system_instruction: systemInstruction }),
    ...(options?.thinkingMinimal ? { generation_config: { thinking_level: 'minimal' as const } } : {}),
    store: false,
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const interaction = await Promise.race([
      callPromise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
      }),
    ]);
    const text = interaction.output_text?.trim();
    return text ? { ok: true, text } : { ok: false, reason: 'empty' };
  } catch (err) {
    if (isQuotaError(err)) {
      markCooldown(cooldownKey);
    } else if (isAuthOrNotFoundError(err)) {
      markCooldown(cooldownKey, null, 300_000);
    }
    return { ok: false, reason: classifyErrorReason(err) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function tryGroq(
  userMessage: string,
  history: AssistantChatMessage[],
  model: string,
  systemInstruction: string,
  maxTokens = 1024,
  timeoutMs = FAST_TIMEOUT_MS
): Promise<ProviderOutcome> {
  const apiKey = (process.env.GROQ_API_KEY || '').trim();
  if (!apiKey) return { ok: false, reason: 'no_key' };

  const cooldownKey = `groq:${model}`;
  if (isCoolingDown(cooldownKey)) return { ok: false, reason: 'cooldown' };

  const messages = [
    { role: 'system', content: systemInstruction },
    ...history.slice(-10),
    { role: 'user', content: userMessage },
  ];

  try {
    const res = await fetchWithTimeout(
      'https://api.groq.com/openai/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: maxTokens,
        }),
      },
      timeoutMs
    );

    if (res.status === 429 || res.status === 402) {
      const retryHeader = res.headers.get('Retry-After');
      markCooldown(cooldownKey, retryHeader);
      return {
        ok: false,
        reason: res.status === 429 ? 'rate_limited' : 'http_402',
        retryAfterSec: parseRetryAfterSec(retryHeader),
      };
    }
    if (res.status === 401 || res.status === 403 || res.status === 404) {
      markCooldown(cooldownKey, null, 300_000);
      return { ok: false, reason: `http_${res.status}` };
    }
    if (!res.ok) return { ok: false, reason: `http_${res.status}` };

    const data = await res.json();
    const reply = extractOpenAiContent(data);
    return reply ? { ok: true, text: reply } : { ok: false, reason: 'empty' };
  } catch (err) {
    return { ok: false, reason: classifyErrorReason(err) };
  }
}

async function tryOpenRouter(
  userMessage: string,
  history: AssistantChatMessage[],
  siteUrl: string,
  systemInstruction: string,
  model = 'openrouter/free',
  timeoutMs = FAST_TIMEOUT_MS
): Promise<ProviderOutcome> {
  const apiKey = (process.env.OPENROUTER_API_KEY || '').trim();
  if (!apiKey) return { ok: false, reason: 'no_key' };

  const cooldownKey = `openrouter:${model}`;
  if (isCoolingDown(cooldownKey)) return { ok: false, reason: 'cooldown' };

  const messages = [
    { role: 'system', content: systemInstruction },
    ...history.slice(-10),
    { role: 'user', content: userMessage },
  ];

  try {
    const safeReferer =
      siteUrl && /^https?:\/\//i.test(siteUrl)
        ? siteUrl
        : process.env.APP_URL || 'https://clsend.vercel.app';

    const res = await fetchWithTimeout(
      'https://openrouter.ai/api/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'HTTP-Referer': safeReferer,
          'X-Title': 'ClSend',
        },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: 1024,
        }),
      },
      timeoutMs
    );

    if (res.status === 429 || res.status === 402) {
      const retryHeader = res.headers.get('Retry-After');
      markCooldown(cooldownKey, retryHeader);
      return {
        ok: false,
        reason: res.status === 429 ? 'rate_limited' : 'http_402',
        retryAfterSec: parseRetryAfterSec(retryHeader),
      };
    }
    if (res.status === 401 || res.status === 403 || res.status === 404) {
      markCooldown(cooldownKey, null, 300_000);
      return { ok: false, reason: `http_${res.status}` };
    }
    if (!res.ok) return { ok: false, reason: `http_${res.status}` };

    const data = await res.json();
    const reply = extractOpenAiContent(data);
    return reply ? { ok: true, text: reply } : { ok: false, reason: 'empty' };
  } catch (err) {
    return { ok: false, reason: classifyErrorReason(err) };
  }
}

async function tryPollinations(
  userMessage: string,
  history: AssistantChatMessage[],
  systemInstruction: string
): Promise<ProviderOutcome> {
  const cooldownKey = 'pollinations:openai';
  const cooldownUntil = providerCooldownUntil.get(cooldownKey);
  if (cooldownUntil && Date.now() < cooldownUntil) {
    return {
      ok: false,
      reason: 'cooldown',
      retryAfterSec: Math.max(1, Math.ceil((cooldownUntil - Date.now()) / 1000)),
    };
  }
  if (isCoolingDown(cooldownKey)) {
    return { ok: false, reason: 'cooldown' };
  }

  const messages = [
    { role: 'system', content: systemInstruction },
    ...history.slice(-6),
    { role: 'user', content: userMessage.slice(0, 6000) },
  ];

  let lastReason = 'network_error';

  try {
    const postRes = await fetchWithTimeout(
      'https://text.pollinations.ai/',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'openai', messages }),
      },
      POLLINATIONS_TIMEOUT_MS
    );

    if (postRes.status === 429 || postRes.status === 402) {
      const retryHeader = postRes.headers.get('Retry-After');
      markCooldown(cooldownKey, retryHeader);
      return {
        ok: false,
        reason: postRes.status === 429 ? 'rate_limited' : 'http_402',
        retryAfterSec: parseRetryAfterSec(retryHeader),
      };
    }
    if (postRes.ok) {
      const text = parsePollinationsText(await postRes.text());
      if (text) return { ok: true, text };
      lastReason = 'empty';
    } else {
      lastReason = `http_${postRes.status}`;
    }
  } catch (err) {
    lastReason = classifyErrorReason(err);
  }

  // Retry once with compact prompt if the full prompt failed (non-402/429)
  try {
    const compactRes = await fetchWithTimeout(
      'https://text.pollinations.ai/',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'openai',
          messages: [
            { role: 'system', content: systemInstruction.slice(0, 900) },
            ...history.slice(-2),
            { role: 'user', content: userMessage.slice(0, 2000) },
          ],
        }),
      },
      POLLINATIONS_TIMEOUT_MS
    );

    if (compactRes.status === 429 || compactRes.status === 402) {
      const retryHeader = compactRes.headers.get('Retry-After');
      markCooldown(cooldownKey, retryHeader);
      return {
        ok: false,
        reason: compactRes.status === 429 ? 'rate_limited' : 'http_402',
        retryAfterSec: parseRetryAfterSec(retryHeader),
      };
    }
    if (compactRes.ok) {
      const text = parsePollinationsText(await compactRes.text());
      if (text) return { ok: true, text };
      lastReason = 'empty';
    } else {
      lastReason = `http_${compactRes.status}`;
    }
  } catch (err) {
    lastReason = classifyErrorReason(err);
  }

  try {
    const shortMsg = userMessage.slice(0, 1800);
    const getUrl =
      'https://text.pollinations.ai/' +
      encodeURIComponent(shortMsg) +
      '?model=openai&system=' +
      encodeURIComponent(systemInstruction.slice(0, 900));
    const getRes = await fetchWithTimeout(getUrl, { method: 'GET' }, POLLINATIONS_TIMEOUT_MS);
    if (getRes.status === 429 || getRes.status === 402) {
      const retryHeader = getRes.headers.get('Retry-After');
      markCooldown(cooldownKey, retryHeader);
      return {
        ok: false,
        reason: getRes.status === 429 ? 'rate_limited' : 'http_402',
        retryAfterSec: parseRetryAfterSec(retryHeader),
      };
    }
    if (!getRes.ok) return { ok: false, reason: `http_${getRes.status}` };
    const text = parsePollinationsText(await getRes.text());
    return text ? { ok: true, text } : { ok: false, reason: lastReason || 'empty' };
  } catch (err) {
    return { ok: false, reason: classifyErrorReason(err) || lastReason };
  }
}

export async function runAiAssistant(params: {
  message: unknown;
  history?: unknown;
  attachment?: unknown;
  lang?: unknown;
  siteUrl?: string;
  clientIp?: string;
}): Promise<{ status: number; body: Record<string, unknown>; retryAfterSec?: number }> {
  const rawMessage = typeof params.message === 'string' ? params.message.trim() : '';

  if (isRateLimitedByIp(params.clientIp || 'unknown')) {
    return {
      status: 429,
      body: {
        success: false,
        error: 'Bạn gửi hơi nhanh, vui lòng đợi vài giây rồi thử lại nhé.',
      },
    };
  }

  const { attachment, error: attachmentError } = await prepareAttachment(params.attachment);
  if (attachmentError) {
    return {
      status: 400,
      body: { success: false, error: attachmentError },
    };
  }

  if (!rawMessage && !attachment) {
    return {
      status: 400,
      body: { success: false, error: 'Vui lòng nhập câu hỏi hoặc đính kèm tệp cần tóm tắt.' },
    };
  }

  const startMs = Date.now();
  const baseQuestion = rawMessage
    ? rawMessage.slice(0, MAX_MESSAGE_LENGTH)
    : `Hãy tóm tắt ngắn gọn nội dung chính của tệp "${attachment?.name}" này (tổng quan, các ý chính, số liệu/lưu ý quan trọng).`;

  const history = sanitizeHistory(params.history);
  const siteUrl = String(params.siteUrl || '').trim();
  const systemInstruction = buildSystemInstructionWithHint(
    typeof params.lang === 'string' ? params.lang : undefined
  );

  // If PDF is attached, route directly through Gemini multimodal document models
  if (attachment?.kind === 'pdf' && attachment.base64) {
    const pdfAttempts: Array<{ provider: AssistantProviderId; model: string }> = [
      { provider: 'gemini', model: 'gemini-3.5-flash-lite' },
      { provider: 'gemini', model: 'gemini-helium' },
    ];
    const pdfStatus: string[] = [];
    for (let i = 0; i < pdfAttempts.length; i++) {
      const a = pdfAttempts[i];
      const outcome = await tryGeminiModel(baseQuestion, history, a.model, systemInstruction, {
        pdfBase64: attachment.base64,
        pdfName: attachment.name,
        timeoutMs: DOC_TIMEOUT_MS,
      });
      if (outcome.ok) {
        const result: AssistantResult = {
          success: true,
          reply: outcome.text,
          provider: a.provider,
          model: a.model,
          fallbackUsed: i > 0,
          latencyMs: Date.now() - startMs,
          attachmentName: attachment.name,
        };
        return { status: 200, body: result as unknown as Record<string, unknown> };
      }
      pdfStatus.push(`${a.model}:${outcome.reason}`);
    }
    console.warn('[ai-assistant] PDF unavailable:', pdfStatus.join(', '));
    return {
      status: 503,
      body: {
        success: false,
        error: 'Chưa thể đọc tệp PDF lúc này (hệ thống đang bận). Bạn thử lại sau ít giây nhé!',
        providerStatus: pdfStatus,
      },
    };
  }

  // For extracted text/Word/Excel files, embed content cleanly in the prompt
  const effectiveMessage =
    attachment?.kind === 'text' && attachment.extractedText
      ? `${baseQuestion}\n\n[Nội dung tệp đính kèm: ${attachment.name}${attachment.truncated ? ' (đã cắt bớt phần sau do tệp dài)' : ''}]\n"""\n${attachment.extractedText}\n"""`
      : baseQuestion;

  const isDocRequest = Boolean(attachment);
  const timeoutForText = isDocRequest ? DOC_TIMEOUT_MS : FAST_TIMEOUT_MS;
  const hasServerApiKeys = Boolean(
    (process.env.GROQ_API_KEY || '').trim() ||
    (process.env.GEMINI_API_KEY || '').trim() ||
    (process.env.OPENROUTER_API_KEY || '').trim()
  );

  // When no server AI keys are configured on serverless hosts (e.g. Vercel shared IP),
  // hand text-only chats straight back to the browser so it uses the visitor's own IP
  // immediately instead of hitting shared-IP 402/429 limits and returning HTTP 503.
  if (!hasServerApiKeys && !isDocRequest) {
    return {
      status: 200,
      body: {
        success: false,
        clientFallbackRecommended: true,
        error: 'Đang chuyển sang kết nối AI trực tiếp trên trình duyệt...',
        providerStatus: ['no_server_keys'],
      },
    };
  }

  // Ordered by real-world latency & free-tier headroom:
  // Groq fast LPUs -> Gemini 3.5 Flash Lite (~0.8s) -> OpenRouter free -> Gemini Helium (~2.7s) -> Gemma 4 -> Pollinations
  const attempts: Array<{
    provider: AssistantProviderId;
    model: string;
    run: () => Promise<ProviderOutcome>;
  }> = [
    {
      provider: 'groq',
      model: 'llama-3.3-70b-versatile',
      run: () => tryGroq(effectiveMessage, history, 'llama-3.3-70b-versatile', systemInstruction, 1024, timeoutForText),
    },
    {
      provider: 'groq',
      model: 'llama-3.1-8b-instant',
      run: () => tryGroq(effectiveMessage, history, 'llama-3.1-8b-instant', systemInstruction, 1024, timeoutForText),
    },
    {
      provider: 'groq',
      model: 'openai/gpt-oss-120b',
      run: () => tryGroq(effectiveMessage, history, 'openai/gpt-oss-120b', systemInstruction, 1536, timeoutForText),
    },
    {
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      run: () =>
        tryGeminiModel(effectiveMessage, history, 'gemini-3.5-flash-lite', systemInstruction, {
          timeoutMs: timeoutForText,
        }),
    },
    {
      provider: 'openrouter',
      model: 'openrouter/free',
      run: () => tryOpenRouter(effectiveMessage, history, siteUrl, systemInstruction, 'openrouter/free', timeoutForText),
    },
    {
      provider: 'gemini',
      model: 'gemini-helium',
      run: () =>
        tryGeminiModel(effectiveMessage, history, 'gemini-helium', systemInstruction, {
          timeoutMs: timeoutForText,
        }),
    },
    {
      provider: 'gemma',
      model: 'gemma-4-26b-a4b-it',
      run: () =>
        tryGeminiModel(effectiveMessage, history, 'gemma-4-26b-a4b-it', systemInstruction, {
          thinkingMinimal: true,
          timeoutMs: GEMMA_TIMEOUT_MS,
        }),
    },
    {
      provider: 'pollinations',
      model: 'openai',
      run: () => tryPollinations(effectiveMessage, history, systemInstruction),
    },
  ];

  const providerStatus: string[] = [];
  let maxRetryAfterSec: number | undefined;
  let hasConfiguredKey = false;

  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    const outcome = await attempt.run();
    if (outcome.ok) {
      const result: AssistantResult = {
        success: true,
        reply: outcome.text,
        provider: attempt.provider,
        model: attempt.model,
        fallbackUsed: i > 0,
        latencyMs: Date.now() - startMs,
        ...(attachment ? { attachmentName: attachment.name } : {}),
      };
      return { status: 200, body: result as unknown as Record<string, unknown> };
    }
    if (attempt.provider !== 'pollinations' && outcome.reason !== 'no_key') {
      hasConfiguredKey = true;
    }
    if (outcome.retryAfterSec) {
      maxRetryAfterSec = maxRetryAfterSec
        ? Math.min(maxRetryAfterSec, outcome.retryAfterSec)
        : outcome.retryAfterSec;
    }
    providerStatus.push(`${attempt.provider}/${attempt.model}:${outcome.reason}`);
  }

  console.warn(
    `[ai-assistant] unavailable (${hasConfiguredKey ? 'keys-present' : 'no-api-keys'})`,
    providerStatus.join(', ')
  );

  const errorMessage = maxRetryAfterSec
    ? `Các nguồn AI hiện đang tạm giới hạn lượt (vui lòng đợi khoảng ${maxRetryAfterSec} giây rồi thử lại nhé!).`
    : 'Các nguồn AI hiện đang tạm bận hoặc hết lượt. Bạn thử lại sau ít giây nhé!';

  if (!isDocRequest) {
    return {
      status: 200,
      retryAfterSec: maxRetryAfterSec,
      body: {
        success: false,
        error: errorMessage,
        ...(maxRetryAfterSec ? { retryAfterSeconds: maxRetryAfterSec } : {}),
        clientFallbackRecommended: true,
        providerStatus,
      },
    };
  }

  return {
    status: 503,
    retryAfterSec: maxRetryAfterSec,
    body: {
      success: false,
      error: errorMessage,
      ...(maxRetryAfterSec ? { retryAfterSeconds: maxRetryAfterSec } : {}),
      clientFallbackRecommended: false,
      providerStatus,
    },
  };
}

