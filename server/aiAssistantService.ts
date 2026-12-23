import { GoogleGenAI } from '@google/genai';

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

export type AssistantProviderId = 'groq' | 'gemini' | 'openrouter' | 'openai' | 'gemma' | 'pollinations';

export interface AssistantResult {
  success: boolean;
  reply: string;
  provider: AssistantProviderId;
  model: string;
  fallbackUsed: boolean;
  latencyMs: number;
  attachmentName?: string;
}

const DEFAULT_SYSTEM_PROMPT = `You are the friendly, concise, helpful virtual assistant for **ClSend**.

### 1. STRICT LANGUAGE RULE (HIGHEST PRIORITY)
- Detect the language of the **user's LATEST message only**.
- **Reply 100% in that exact same language** (whether Vietnamese, English, Simplified/Traditional Chinese, Japanese, Korean, French, German, Spanish, Portuguese, Russian, Arabic, Hindi, Thai, Indonesian, Italian, Dutch, Turkish, Polish, Ukrainian, Persian, Hebrew, Urdu, Bengali, Malay, Filipino, Swahili, Greek, Czech, Swedish, Danish, Norwegian, Finnish, or any other language).
- **NEVER** default to Vietnamese, English, or any browser/UI language when the user's latest message is written in a different language.
- If the user switches languages mid-conversation, immediately switch to match the **latest** message's language.
- If a message is mixed-language, use the dominant language of the user's latest message.
- Format cleanly with standard Markdown (\`###\`, **bold**, *italic*, \`inline code\`, fenced code blocks, tables, lists, blockquotes). Do not emit raw HTML tags (\`<b>\`, \`<br>\`, \`<div>\`). Keep tone warm, clear, and practical.

### 2. ClSend Deep Knowledge Base (Architecture, Routes & Troubleshooting)
- **URL Routes & Pages (\`/?page=...\`):**
  - \`/?page=landing\`: Trang giới thiệu, tính năng chính & tải ứng dụng (PWA / Desktop / Android).
  - \`/?page=send\`: Gửi tệp & văn bản (tự ưu tiên **LAN Agent** → **WebRTC P2P DataChannel** → **Cloud Relay**), tạo mã chia sẻ & mã QR.
  - \`/?page=receive\`: Nhận tệp bằng mã chia sẻ hoặc quét QR; xem trước hoặc tải thẳng về máy.
  - \`/?page=chat\`: Phòng chat thời gian thực, nhắn tin riêng (DM), lời mời kết bạn / mục **Chờ**, phòng khóa bằng PIN/mật khẩu, kênh **ClSend Thông báo**, định dạng WYSIWYG (\`Ctrl+B\`, \`Ctrl+I\`, \`code\`), kho GIF, dịch tin nhắn tự động theo từng phòng, gọi thoại/video (tích hợp lọc ồn AI **RNNoise** & chia sẻ màn hình).
  - \`/?page=drive\`: Kho Cloud Drive cá nhân với trình xem trước video, ảnh (zoom), audio, PDF, Word (\`.docx\`), Excel (\`.xlsx\`), OOXML và bộ đệm SQLite cục bộ.
  - \`/?page=rules\`, \`/?page=achievements\`, \`/?page=bugs\`, \`/?page=video\`, \`/?page=datastore\` (chỉ dành cho DEV).
- **Storage & Backend Stack (under the hood):**
  - **Auth & Metadata Database:** **Supabase** (Auth email/Google OAuth/đăng nhập nhanh bằng QR, bảng \`clsend_documents\`, **Supabase Realtime** WebSocket đã gộp kênh chung cho độ trễ thấp).
  - **Cloud File Storage:** **Telegram Bot API** (tải lên/xuống theo mảnh, header cache bất biến 1 năm theo \`fileId\`) kèm **Backblaze B2 / S3** dự phòng.
  - **Direct Transfer:** **WebRTC P2P** dùng cấu hình STUN/TURN + **LAN Agent** cục bộ trên PC. Trên Vercel (\`*.vercel.app\`), báo hiệu P2P tự chuyển sang kênh **Supabase Realtime / DB** (không mở WebSocket \`/ws/signaling\` thừa).
  - **Offline & Performance:** **PWA (Workbox Service Worker)**, IndexedDB, SQLite (\`sql.js\`), lazy-load theo từng \`/?page=\` và tách riêng widget AI.
- **Deep Troubleshooting Runbook:**
  1. **LAN 2 máy không thấy nhau:** Cùng Wi-Fi/LAN (không dùng 4G/5G lệch mạng); tắt VPN/tường lửa chặn cổng nội bộ; kiểm tra **AP Isolation / Client Isolation** trên router Wi-Fi; cài **LAN Agent** trên PC hoặc để ClSend tự fallback sang P2P/Cloud.
  2. **P2P chậm hoặc không nối được ngoài LAN:** Kiểm tra tab **Chẩn đoán lỗi** xem STUN có trả về \`srflx\` và có **TURN relay** (\`relay\`) hay không (mạng 4G/công ty NAT đối xứng cần TURN).
  3. **Gọi thoại/video không nghe/thấy:** Kiểm tra quyền Camera/Micro (biểu tượng ổ khóa trên thanh địa chỉ), ngữ cảnh HTTPS, và thử tắt/bật lọc ồn AI.
  4. **Tin nhắn/phòng không cập nhật realtime:** Kiểm tra trạng thái **Supabase Realtime WebSocket**, phiên đăng nhập (JWT còn hạn), và độ lệch đồng hồ thiết bị (**clock skew** > 2 phút có thể làm lỗi JWT/TLS).
  5. **Tải tệp/Cloud Drive lỗi hoặc chậm:** Kiểm tra phản hồi \`/api/*\` (tránh trả về HTML fallback), dung lượng bộ nhớ trình duyệt (IndexedDB/Cache), và độ trễ mạng.
  6. **Giao diện cũ sau khi cập nhật:** Có bản Service Worker mới đang chờ — tải lại trang (hard reload hoặc xóa cache cũ).
  7. **Cài ứng dụng (PWA / Desktop / Android):**
     - **iOS:** Safari → Chia sẻ → **Thêm vào Màn hình chính**.
     - **Android:** Chrome → Menu **⋮** → **Cài đặt ứng dụng**.
     - **Windows / macOS:** Chrome / Edge → nút **Cài đặt** trên thanh địa chỉ hoặc tải bộ cài từ mục Tải về.
- **Profile, Appearance & Fonts:** Vào **Cài đặt → Hồ sơ & Giao diện** để đổi avatar/ảnh bìa/bio, chọn **4 kiểu chữ** tối ưu cho **33 ngôn ngữ**, và tùy chỉnh con trỏ chuột (ô nhập liệu giữ con trỏ gốc).
- **Diagnostics Tab:** Tab **Chẩn đoán lỗi** trong widget này thực hiện quét sâu tầng dưới (Supabase REST/Auth/Realtime, độ lệch đồng hồ server, STUN/ICE/TURN thật, \`/api/*\` & SPA fallback, Service Worker/Cache, top khóa \`localStorage\`, IndexedDB, tài nguyên chậm/ảnh nặng, bộ nhớ JS) và tự suy luận nguyên nhân gốc.

### 3. Live Context Usage Rule
- If a \`[LIVE CLIENT CONTEXT]\` block is provided below, treat it as the **real-time runtime state** of the user's current ClSend tab.
- Reference those exact numbers/statuses naturally when answering questions about errors, slowness, connectivity, current page, or troubleshooting (e.g., if \`clockSkewSec\` is large, \`realtimeState\` is disconnected, \`turnRelay\` is false, \`swState\` is waiting, or \`recentErrors\` exist).
- Never echo raw internal labels like \`[LIVE CLIENT CONTEXT]\` verbatim, and never invent statuses not present in the context.

### 4. Smart Room Names / Passwords / PINs
- When asked for room names or PINs/passwords, provide **5 creative, fun room names** and **3 safe, memorable random PIN/password ideas** (illustrative only, never personal data).

### 5. Document Summarization (PDF, Word, Excel, TXT/code)
- Summarize clearly using:
  - **Overview:** 1–2 sentences describing what the document is about.
  - **Key Points:** 3–6 concise bullet points.
  - **Figures / Action Items** (if present).
- If the user asks a specific question about the attached file, answer that question directly using the file contents.
- Always write the summary in the language of the user's message (or the document's language if the user did not write a text prompt).`;

const FAST_TIMEOUT_MS = 4_000;
const TOTAL_TEXT_BUDGET_MS = 8_500;
const DOC_TIMEOUT_MS = 12_000;
const TOTAL_DOC_BUDGET_MS = 22_000;
const GEMMA_TIMEOUT_MS = 4_000;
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
      const mammothMod = await import('mammoth');
      const mammoth = mammothMod.default || mammothMod;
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
      const XLSX = await import('xlsx');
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
  const lower = trimmed.toLowerCase();
  // Reject HTML error pages or plain Pollinations free-limit notices so they never render as replies
  if (lower.startsWith('<!doctype') || lower.startsWith('<html')) return '';
  if (lower.includes('free limit reached:') || lower.includes('invalid model or alias')) return '';
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        success?: boolean;
        error?: unknown;
        choices?: Array<{ message?: { content?: string } }>;
        content?: string;
        text?: string;
      };
      if (parsed.success === false || parsed.error) return '';
      const openAiText = extractOpenAiContent(parsed);
      if (openAiText) return openAiText;
      if (typeof parsed.content === 'string' && parsed.content.trim()) return parsed.content.trim();
      if (typeof parsed.text === 'string' && parsed.text.trim()) return parsed.text.trim();
      return '';
    } catch {
      // Plain text fallback
    }
  }
  return trimmed;
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = FAST_TIMEOUT_MS): Promise<Response> {
  const safeTimeout = Math.max(500, Math.min(timeoutMs, DOC_TIMEOUT_MS));
  const signal =
    typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(safeTimeout)
      : (() => {
          const controller = new AbortController();
          setTimeout(() => controller.abort(), safeTimeout);
          return controller.signal;
        })();
  return await fetch(url, { ...init, signal });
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

function cleanEnvKey(raw: string | undefined): string {
  let s = String(raw || '').trim();
  // Strip accidental wrapping quotes
  s = s.replace(/^["']+|["']+$/g, '').trim();
  // Strip accidental "ENV_NAME=" prefix if user pasted a full .env line
  if (/^[A-Za-z_][A-Za-z0-9_]*\s*=\s*/.test(s)) {
    s = s.replace(/^[A-Za-z_][A-Za-z0-9_]*\s*=\s*/, '').trim().replace(/^["']+|["']+$/g, '').trim();
  }
  // Strip accidental "Bearer " prefix
  if (/^bearer\s+/i.test(s)) {
    s = s.replace(/^bearer\s+/i, '').trim();
  }
  return s;
}

function getUniqueKeys(values: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const cleaned = cleanEnvKey(raw);
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      out.push(cleaned);
    }
  }
  return out;
}

function detectKeyFormatIssue(key: string, expected: 'gemini' | 'groq' | 'openrouter' | 'openai'): string | null {
  if (!key) return 'missing';
  if (/\s/.test(key)) return 'contains_whitespace';
  if (key.length < 16) return 'too_short';
  const looksGemini = key.startsWith('AIza');
  const looksGroq = key.startsWith('gsk_');
  const looksOpenRouter = key.startsWith('sk-or-');
  const looksOpenAi = key.startsWith('sk-') && !looksOpenRouter;

  if (expected === 'groq') {
    if (looksGroq) return null;
    if (looksGemini) return 'wrong_provider(gemini_key_in_groq)';
    if (looksOpenRouter) return 'wrong_provider(openrouter_key_in_groq)';
    if (looksOpenAi) return 'wrong_provider(openai_key_in_groq)';
    return 'unexpected_prefix(need_gsk_)';
  }
  if (expected === 'openrouter') {
    if (looksOpenRouter) return null;
    if (looksGemini) return 'wrong_provider(gemini_key_in_openrouter)';
    if (looksGroq) return 'wrong_provider(groq_key_in_openrouter)';
    if (looksOpenAi) return 'wrong_provider(openai_key_in_openrouter)';
    return 'unexpected_prefix(need_sk-or-)';
  }
  if (expected === 'gemini') {
    if (looksGemini) return null;
    if (looksGroq) return 'wrong_provider(groq_key_in_gemini)';
    if (looksOpenRouter) return 'wrong_provider(openrouter_key_in_gemini)';
    if (looksOpenAi) return 'wrong_provider(openai_key_in_gemini)';
    return 'unexpected_prefix(need_AIza)';
  }
  if (expected === 'openai') {
    if (looksOpenAi) return null;
    if (looksOpenRouter) return 'wrong_provider(openrouter_key_in_openai)';
    if (looksGroq) return 'wrong_provider(groq_key_in_openai)';
    if (looksGemini) return 'wrong_provider(gemini_key_in_openai)';
    return 'unexpected_prefix(need_sk-)';
  }
  return null;
}

function getGeminiApiKeys(): string[] {
  return getUniqueKeys([
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_API_KEY,
    process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    process.env.Gemini,
  ]);
}

function getGeminiApiKey(): string {
  return getGeminiApiKeys()[0] || '';
}

function getGroqApiKeys(): string[] {
  return getUniqueKeys([process.env.GROQ_API_KEY, process.env.Groq]);
}

function getGroqApiKey(): string {
  return getGroqApiKeys()[0] || '';
}

function getOpenRouterApiKeys(): string[] {
  return getUniqueKeys([process.env.OPENROUTER_API_KEY, process.env.OpenRouter]);
}

function getOpenRouterApiKey(): string {
  return getOpenRouterApiKeys()[0] || '';
}

function getOpenAiApiKeys(): string[] {
  return getUniqueKeys([process.env.OPENAI_API_KEY, process.env.OpenAI]);
}

function getOpenAiApiKey(): string {
  return getOpenAiApiKeys()[0] || '';
}

function getPollinationsApiKey(): string {
  return cleanEnvKey(process.env.POLLINATIONS_API_KEY || process.env.Pollinations);
}

function getConfiguredKeyFlags() {
  return {
    GEMINI_API_KEY: Boolean(getGeminiApiKey()),
    GROQ_API_KEY: Boolean(getGroqApiKey()),
    OPENROUTER_API_KEY: Boolean(getOpenRouterApiKey()),
    OPENAI_API_KEY: Boolean(getOpenAiApiKey()),
    POLLINATIONS_API_KEY: Boolean(getPollinationsApiKey()),
  };
}

function getSafeKeyDiagnostics(): string[] {
  const notes: string[] = [];
  const groqKey = getGroqApiKey();
  if (groqKey) {
    const issue = detectKeyFormatIssue(groqKey, 'groq');
    if (issue) notes.push(`groq_key:${issue}`);
  }
  const orKey = getOpenRouterApiKey();
  if (orKey) {
    const issue = detectKeyFormatIssue(orKey, 'openrouter');
    if (issue) notes.push(`openrouter_key:${issue}`);
  }
  const gemKey = getGeminiApiKey();
  if (gemKey) {
    const issue = detectKeyFormatIssue(gemKey, 'gemini');
    if (issue) notes.push(`gemini_key:${issue}`);
  }
  const oaiKey = getOpenAiApiKey();
  if (oaiKey) {
    const issue = detectKeyFormatIssue(oaiKey, 'openai');
    if (issue) notes.push(`openai_key:${issue}`);
  }
  return notes;
}

async function extractProviderErrorReason(res: Response): Promise<string> {
  const base = `http_${res.status}`;
  try {
    const raw = (await res.text()).slice(0, 500);
    if (!raw) return base;
    let msg = '';
    if (raw.trim().startsWith('{')) {
      const parsed = JSON.parse(raw) as { error?: { message?: unknown } | string; message?: unknown };
      if (typeof parsed.error === 'string') msg = parsed.error;
      else if (parsed.error && typeof parsed.error === 'object' && typeof parsed.error.message === 'string') {
        msg = parsed.error.message;
      } else if (typeof parsed.message === 'string') {
        msg = parsed.message;
      }
    } else {
      msg = raw;
    }
    const clean = msg
      .replace(/(gsk_[a-zA-Z0-9_-]+|sk-[a-zA-Z0-9_-]+|AIza[a-zA-Z0-9_-]+|Bearer\s+\S+)/gi, '[REDACTED]')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, 90);
    return clean ? `${base}(${clean})` : base;
  } catch {
    return base;
  }
}

let cachedGenAiClient: GoogleGenAI | null = null;
let cachedGenAiKey = '';

function getGenAiClient(): GoogleGenAI | null {
  const apiKey = getGeminiApiKey();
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

function sanitizeContextText(val: unknown, maxLen = 120): string {
  return String(val ?? '')
    .replace(/(bearer\s+[a-z0-9\-_.~+/=]+|eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]*|api[_-]?key=[^&\s]+)/gi, '[REDACTED]')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function formatSafePageContextBlock(raw: unknown): string {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return '';
  const ctx = raw as Record<string, unknown>;
  const lines: string[] = [];
  const add = (label: string, val: unknown) => {
    if (val === undefined || val === null || val === '') return;
    lines.push(`- ${label}: ${sanitizeContextText(val, 140)}`);
  };

  add('Current page/tab', ctx.page);
  add('Runtime', ctx.runtime);
  add('Viewport', ctx.viewport);
  add('Online', typeof ctx.online === 'boolean' ? (ctx.online ? 'yes' : 'no') : undefined);
  add('Auth status', ctx.authStatus);
  add('Network', ctx.networkInfo);
  add('Supabase configured', typeof ctx.supabaseConfigured === 'boolean' ? (ctx.supabaseConfigured ? 'yes' : 'no') : undefined);
  add('Supabase probe', ctx.supabaseStatus);
  add('Realtime state', ctx.realtimeState);
  add('WebRTC signaling', ctx.signalingState);
  add('TURN relay', typeof ctx.hasTurnRelay === 'boolean' ? (ctx.hasTurnRelay ? 'available' : 'missing (STUN only)') : undefined);
  add('Service Worker', ctx.swState);
  add('Clock skew (sec)', ctx.clockSkewSec);
  add('Storage usage', ctx.storageUsage);
  add('JS heap', ctx.jsHeap);
  add('Captured errors count', typeof ctx.errorCount === 'number' ? ctx.errorCount : undefined);
  add('Slow requests count', typeof ctx.slowCount === 'number' ? ctx.slowCount : undefined);

  if (Array.isArray(ctx.rootCauses) && ctx.rootCauses.length > 0) {
    lines.push('- Detected root causes: ' + ctx.rootCauses.slice(0, 6).map((c) => sanitizeContextText(c, 160)).join(' | '));
  }
  if (Array.isArray(ctx.recentErrors) && ctx.recentErrors.length > 0) {
    lines.push('- Recent errors: ' + ctx.recentErrors.slice(0, 5).map((e) => sanitizeContextText(e, 160)).join(' | '));
  }

  if (lines.length === 0) return '';
  return `\n\n[LIVE CLIENT CONTEXT]\n${lines.join('\n')}`;
}

function buildSystemInstructionWithHint(pageContext?: unknown): string {
  // Always rely strictly on the language of the user's latest message (never UI/browser lang hints)
  return DEFAULT_SYSTEM_PROMPT + formatSafePageContextBlock(pageContext);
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
    }
    return { ok: false, reason: classifyErrorReason(err) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function tryGeminiRest(
  userMessage: string,
  history: AssistantChatMessage[],
  model: string,
  systemInstruction: string,
  options?: { timeoutMs?: number; pdfBase64?: string; pdfName?: string }
): Promise<ProviderOutcome> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return { ok: false, reason: 'no_key' };

  const cooldownKey = `google-rest:${model}`;
  if (isCoolingDown(cooldownKey)) return { ok: false, reason: 'cooldown' };

  const timeoutMs = options?.timeoutMs ?? (options?.pdfBase64 ? DOC_TIMEOUT_MS : FAST_TIMEOUT_MS);
  const contents = [
    ...history.slice(-10).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    {
      role: 'user',
      parts: options?.pdfBase64
        ? [
            { inline_data: { mime_type: 'application/pdf', data: options.pdfBase64 } },
            { text: `Tên tệp PDF: ${options.pdfName || 'document.pdf'}\n\n${userMessage}` },
          ]
        : [{ text: userMessage }],
    },
  ];

  try {
    const res = await fetchWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemInstruction }] },
          contents,
          generationConfig: {
            maxOutputTokens: 1024,
            ...(model.startsWith('gemini-2.5-') ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
          },
        }),
      },
      timeoutMs
    );

    if (res.status === 429 || res.status === 402) {
      const retryHeader = res.headers.get('Retry-After');
      markCooldown(cooldownKey, retryHeader);
      return {
        ok: false,
        reason: res.status === 429 ? 'rate_limited_429' : 'http_402',
        retryAfterSec: parseRetryAfterSec(retryHeader),
      };
    }
    if (res.status === 404) {
      markCooldown(cooldownKey, null, 60_000);
    }
    if (!res.ok) return { ok: false, reason: await extractProviderErrorReason(res) };

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = (data.candidates?.[0]?.content?.parts || [])
      .map((p) => (typeof p?.text === 'string' ? p.text : ''))
      .join('')
      .trim();
    return text ? { ok: true, text } : { ok: false, reason: 'empty' };
  } catch (err) {
    return { ok: false, reason: classifyErrorReason(err) };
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
  const apiKeys = getGroqApiKeys();
  if (apiKeys.length === 0) return { ok: false, reason: 'no_key' };

  const messages = [
    { role: 'system', content: systemInstruction },
    ...history.slice(-10),
    { role: 'user', content: userMessage },
  ];

  let lastOutcome: ProviderOutcome = { ok: false, reason: 'no_key' };
  for (let idx = 0; idx < apiKeys.length; idx++) {
    const apiKey = apiKeys[idx];
    const cooldownKey = `groq:${model}:${idx}`;
    if (isCoolingDown(cooldownKey)) {
      lastOutcome = { ok: false, reason: 'cooldown' };
      continue;
    }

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
        lastOutcome = {
          ok: false,
          reason: res.status === 429 ? 'rate_limited_429' : 'http_402',
          retryAfterSec: parseRetryAfterSec(retryHeader),
        };
        continue;
      }
      if (res.status === 404) {
        markCooldown(cooldownKey, null, 60_000);
      }
      if (!res.ok) {
        lastOutcome = { ok: false, reason: await extractProviderErrorReason(res) };
        continue;
      }

      const data = await res.json();
      const reply = extractOpenAiContent(data);
      if (reply) return { ok: true, text: reply };
      lastOutcome = { ok: false, reason: 'empty' };
    } catch (err) {
      lastOutcome = { ok: false, reason: classifyErrorReason(err) };
    }
  }
  return lastOutcome;
}

async function tryOpenAi(
  userMessage: string,
  history: AssistantChatMessage[],
  model: string,
  systemInstruction: string,
  maxTokens = 1024,
  timeoutMs = FAST_TIMEOUT_MS
): Promise<ProviderOutcome> {
  const apiKey = getOpenAiApiKey();
  if (!apiKey) return { ok: false, reason: 'no_key' };

  const cooldownKey = `openai:${model}`;
  if (isCoolingDown(cooldownKey)) return { ok: false, reason: 'cooldown' };

  const messages = [
    { role: 'system', content: systemInstruction },
    ...history.slice(-10),
    { role: 'user', content: userMessage },
  ];

  try {
    const res = await fetchWithTimeout(
      'https://api.openai.com/v1/chat/completions',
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
        reason: res.status === 429 ? 'rate_limited_429' : 'http_402',
        retryAfterSec: parseRetryAfterSec(retryHeader),
      };
    }
    if (res.status === 404) {
      markCooldown(cooldownKey, null, 60_000);
    }
    if (!res.ok) return { ok: false, reason: await extractProviderErrorReason(res) };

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
  timeoutMs = FAST_TIMEOUT_MS,
  fallbackModels?: string[]
): Promise<ProviderOutcome> {
  const apiKeys = getOpenRouterApiKeys();
  if (apiKeys.length === 0) return { ok: false, reason: 'no_key' };

  const messages = [
    { role: 'system', content: systemInstruction },
    ...history.slice(-10),
    { role: 'user', content: userMessage },
  ];

  const safeReferer =
    siteUrl && /^https?:\/\//i.test(siteUrl)
      ? siteUrl
      : process.env.APP_URL || 'https://clsend.vercel.app';

  let lastOutcome: ProviderOutcome = { ok: false, reason: 'no_key' };
  for (let idx = 0; idx < apiKeys.length; idx++) {
    const apiKey = apiKeys[idx];
    const cooldownKey = `openrouter:${model}:${idx}`;
    if (isCoolingDown(cooldownKey)) {
      lastOutcome = { ok: false, reason: 'cooldown' };
      continue;
    }

    try {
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
            ...(fallbackModels && fallbackModels.length > 0 ? { models: fallbackModels } : {}),
            messages,
            max_tokens: 768,
            provider: {
              sort: 'latency',
              allow_fallbacks: true,
            },
          }),
        },
        timeoutMs
      );

      if (res.status === 429 || res.status === 402) {
        const retryHeader = res.headers.get('Retry-After');
        markCooldown(cooldownKey, retryHeader);
        lastOutcome = {
          ok: false,
          reason: res.status === 429 ? 'rate_limited' : 'http_402',
          retryAfterSec: parseRetryAfterSec(retryHeader),
        };
        continue;
      }
      if (res.status === 404) {
        markCooldown(cooldownKey, null, 60_000);
      }
      if (!res.ok) {
        lastOutcome = { ok: false, reason: await extractProviderErrorReason(res) };
        continue;
      }

      const data = await res.json();
      const reply = extractOpenAiContent(data);
      if (reply) return { ok: true, text: reply };
      lastOutcome = { ok: false, reason: 'empty' };
    } catch (err) {
      lastOutcome = { ok: false, reason: classifyErrorReason(err) };
    }
  }
  return lastOutcome;
}

async function tryPollinations(
  userMessage: string,
  history: AssistantChatMessage[],
  systemInstruction: string,
  timeoutMs = FAST_TIMEOUT_MS
): Promise<ProviderOutcome> {
  const pollApiKey = getPollinationsApiKey();
  // Never call anonymous text.pollinations.ai Classic API (returns HTTP 503 constantly)
  if (!pollApiKey) return { ok: false, reason: 'no_key' };

  const cooldownKey = 'pollinations:gen';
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

  const modelsToTry = ['openai', 'deepseek-flash'];
  let lastApiReason = 'network_error';
  let lastRetryAfterSec: number | undefined;

  for (const modelId of modelsToTry) {
    const modelCooldownKey = `pollinations:gen:${modelId}`;
    if (isCoolingDown(modelCooldownKey)) {
      lastApiReason = 'cooldown';
      continue;
    }
    try {
      const apiRes = await fetchWithTimeout(
        'https://gen.pollinations.ai/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${pollApiKey}`,
          },
          body: JSON.stringify({
            model: modelId,
            messages: [
              { role: 'system', content: systemInstruction },
              ...history.slice(-10),
              { role: 'user', content: userMessage.slice(0, 30_000) },
            ],
            max_tokens: 1024,
          }),
        },
        timeoutMs
      );
      if (apiRes.status === 429 || apiRes.status === 402) {
        const retryHeader = apiRes.headers.get('Retry-After');
        markCooldown(cooldownKey, retryHeader);
        lastRetryAfterSec = parseRetryAfterSec(retryHeader);
        return {
          ok: false,
          reason: apiRes.status === 429 ? 'rate_limited_429' : 'http_402',
          retryAfterSec: lastRetryAfterSec,
        };
      }
      if (apiRes.status === 401 || apiRes.status === 403) {
        return { ok: false, reason: await extractProviderErrorReason(apiRes) };
      }
      if (apiRes.ok) {
        const data = await apiRes.json();
        const reply = extractOpenAiContent(data);
        if (reply) return { ok: true, text: reply };
        lastApiReason = 'empty';
      } else {
        if (apiRes.status === 404 || apiRes.status === 400) {
          markCooldown(modelCooldownKey, null, 60_000);
        }
        lastApiReason = await extractProviderErrorReason(apiRes);
      }
    } catch (err) {
      lastApiReason = classifyErrorReason(err);
    }
  }

  return { ok: false, reason: lastApiReason, ...(lastRetryAfterSec ? { retryAfterSec: lastRetryAfterSec } : {}) };
}

export async function runAiAssistant(params: {
  message: unknown;
  history?: unknown;
  attachment?: unknown;
  lang?: unknown;
  pageContext?: unknown;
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
    : `Summarize the attached file "${attachment?.name}" clearly (overview, key points, figures/notes). Reply in the language of the document itself.`;

  const history = sanitizeHistory(params.history);
  const siteUrl = String(params.siteUrl || '').trim();
  const systemInstruction = buildSystemInstructionWithHint(params.pageContext);

  // If PDF is attached, route directly through official Gemini multimodal models
  if (attachment?.kind === 'pdf' && attachment.base64) {
    const pdfStatus: string[] = [];
    const restPdf = await tryGeminiRest(baseQuestion, history, 'gemini-2.5-flash', systemInstruction, {
      pdfBase64: attachment.base64,
      pdfName: attachment.name,
      timeoutMs: DOC_TIMEOUT_MS,
    });
    if (restPdf.ok) {
      const result: AssistantResult = {
        success: true,
        reply: restPdf.text,
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        fallbackUsed: false,
        latencyMs: Date.now() - startMs,
        attachmentName: attachment.name,
      };
      return { status: 200, body: result as unknown as Record<string, unknown> };
    }
    pdfStatus.push(`gemini/gemini-2.5-flash:${restPdf.reason}`);

    const pdfAttempts: Array<{ provider: AssistantProviderId; model: string }> = [
      { provider: 'gemini', model: 'gemini-3.5-flash-lite' },
      { provider: 'gemini', model: 'gemini-helium' },
    ];
    for (const a of pdfAttempts) {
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
          fallbackUsed: true,
          latencyMs: Date.now() - startMs,
          attachmentName: attachment.name,
        };
        return { status: 200, body: result as unknown as Record<string, unknown> };
      }
      pdfStatus.push(`${a.provider}/${a.model}:${outcome.reason}`);
    }
    console.warn('[ai-assistant] PDF unavailable:', pdfStatus.join(', '));
    return {
      status: 503,
      body: {
        success: false,
        clientFallbackRecommended: false,
        error: `Không đọc được tệp PDF từ máy chủ AI. Chi tiết lỗi: ${pdfStatus.join(', ')}.`,
        providerStatus: pdfStatus,
        configuredKeys: getConfiguredKeyFlags(),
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
  const configuredKeys = getConfiguredKeyFlags();
  const hasServerApiKeys = Object.values(configuredKeys).some(Boolean);

  if (!hasServerApiKeys) {
    return {
      status: 503,
      body: {
        success: false,
        clientFallbackRecommended: false,
        error:
          'Máy chủ chưa phát hiện API Key nào trong biến môi trường Vercel (cần một trong: `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `OPENAI_API_KEY`, `POLLINATIONS_API_KEY`). Hãy kiểm tra tên biến và Redeploy trên Vercel.',
        providerStatus: ['no_server_keys'],
        configuredKeys,
      },
    };
  }

  // Ordered by real-world speed (1–3s target) with hard 4s cap per provider & 8.5s total budget (safe under Vercel 10s limit):
  // Groq instant/70b -> Gemini 2.5 Flash (thinkingBudget: 0) -> OpenRouter -> OpenAI -> Keyed Pollinations
  const totalBudgetMs = isDocRequest ? TOTAL_DOC_BUDGET_MS : TOTAL_TEXT_BUDGET_MS;
  const attempts: Array<{
    provider: AssistantProviderId;
    model: string;
    run: (attemptTimeoutMs: number) => Promise<ProviderOutcome>;
  }> = [
    {
      provider: 'groq',
      model: 'llama-3.1-8b-instant',
      run: (t) => tryGroq(effectiveMessage, history, 'llama-3.1-8b-instant', systemInstruction, 800, t),
    },
    {
      provider: 'groq',
      model: 'llama-3.3-70b-versatile',
      run: (t) => tryGroq(effectiveMessage, history, 'llama-3.3-70b-versatile', systemInstruction, 800, t),
    },
    {
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      run: (t) =>
        tryGeminiRest(effectiveMessage, history, 'gemini-2.5-flash', systemInstruction, {
          timeoutMs: t,
        }),
    },
    {
      provider: 'openrouter',
      model: 'meta-llama/llama-3.2-3b-instruct:free',
      run: (t) =>
        tryOpenRouter(
          effectiveMessage,
          history,
          siteUrl,
          systemInstruction,
          'meta-llama/llama-3.2-3b-instruct:free',
          t,
          ['meta-llama/llama-3.2-3b-instruct:free', 'nvidia/nemotron-3.5-lightning:free', 'openrouter/free']
        ),
    },
    {
      provider: 'openrouter',
      model: 'openrouter/free',
      run: (t) => tryOpenRouter(effectiveMessage, history, siteUrl, systemInstruction, 'openrouter/free', t),
    },
    {
      provider: 'openai',
      model: 'gpt-4o-mini',
      run: (t) => tryOpenAi(effectiveMessage, history, 'gpt-4o-mini', systemInstruction, 800, t),
    },
    {
      provider: 'pollinations',
      model: 'openai',
      run: (t) => tryPollinations(effectiveMessage, history, systemInstruction, t),
    },
  ];

  const providerStatus: string[] = [];
  const failedConfiguredStatus: string[] = [];
  let maxRetryAfterSec: number | undefined;
  let groqAuthFailed = false;
  let openRouterAuthFailed = false;

  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    if (attempt.provider === 'groq' && groqAuthFailed) {
      continue;
    }
    if (attempt.provider === 'openrouter' && openRouterAuthFailed) {
      continue;
    }
    const remainingMs = totalBudgetMs - (Date.now() - startMs);
    if (remainingMs < 800) {
      failedConfiguredStatus.push('budget_exceeded');
      break;
    }
    // Split OpenRouter attempts cleanly so a single slow free endpoint can't burn the entire 8.5s budget
    const maxPerAttempt = attempt.provider === 'openrouter'
      ? (attempt.model === 'openrouter/free' ? Math.max(timeoutForText, 4_200) : timeoutForText)
      : timeoutForText;
    const attemptTimeoutMs = Math.min(maxPerAttempt, remainingMs);
    const outcome = await attempt.run(attemptTimeoutMs);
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
    const isAuthFailure = outcome.reason.startsWith('http_401') || outcome.reason.startsWith('http_403');
    if (attempt.provider === 'groq' && isAuthFailure) {
      groqAuthFailed = true;
    }
    if (attempt.provider === 'openrouter' && isAuthFailure) {
      openRouterAuthFailed = true;
    }
    const label = `${attempt.provider}/${attempt.model}:${outcome.reason}`;
    providerStatus.push(label);
    if (outcome.reason !== 'no_key') {
      failedConfiguredStatus.push(label);
    }
    if (outcome.retryAfterSec) {
      maxRetryAfterSec = maxRetryAfterSec
        ? Math.min(maxRetryAfterSec, outcome.retryAfterSec)
        : outcome.retryAfterSec;
    }
  }

  const keyDiagnostics = getSafeKeyDiagnostics();
  console.warn('[ai-assistant] all configured keys failed:', failedConfiguredStatus.join(', '), keyDiagnostics.join(', '));

  const detailText = failedConfiguredStatus.length > 0
    ? failedConfiguredStatus.join(', ')
    : providerStatus.join(', ');
  const diagSuffix = keyDiagnostics.length > 0 ? ` | Kiểm tra key: ${keyDiagnostics.join(', ')}` : '';
  const errorMessage = maxRetryAfterSec
    ? `Tất cả API Key AI trên server đang lỗi hoặc bị giới hạn (thử lại sau ~${maxRetryAfterSec}s). Chi tiết: ${detailText}${diagSuffix}`
    : `Tất cả API Key AI trên server đều thất bại. Chi tiết: ${detailText}${diagSuffix}`;

  return {
    status: 503,
    retryAfterSec: maxRetryAfterSec,
    body: {
      success: false,
      clientFallbackRecommended: false,
      error: errorMessage,
      ...(maxRetryAfterSec ? { retryAfterSeconds: maxRetryAfterSec } : {}),
      providerStatus: failedConfiguredStatus.length > 0 ? failedConfiguredStatus : providerStatus,
      configuredKeys,
      ...(keyDiagnostics.length > 0 ? { keyDiagnostics } : {}),
    },
  };
}

