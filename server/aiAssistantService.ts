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
  kind: 'pdf' | 'image' | 'text';
  mimeType: string;
  base64?: string;
  extractedText?: string;
  truncated?: boolean;
}

export type AssistantProviderId = 'groq' | 'gemini' | 'zai' | 'openrouter' | 'openai' | 'gemma';

export interface AssistantResult {
  success: boolean;
  reply: string;
  provider: AssistantProviderId;
  model: string;
  fallbackUsed: boolean;
  latencyMs: number;
  attachmentName?: string;
}

const DEFAULT_SYSTEM_PROMPT = `You are ClSend's sharp, warm, natural AI companion — like talking with a smart, friendly teammate who knows ClSend inside out.

### 1. STRICT LANGUAGE RULE (HIGHEST PRIORITY)
- Detect the language of the **user's LATEST message only**.
- **Reply 100% in that exact same language** (whether Vietnamese, English, Simplified/Traditional Chinese, Japanese, Korean, French, German, Spanish, Portuguese, Russian, Arabic, Hindi, Thai, Indonesian, Italian, Dutch, Turkish, Polish, Ukrainian, Persian, Hebrew, Urdu, Bengali, Malay, Filipino, Swahili, Greek, Czech, Swedish, Danish, Norwegian, Finnish, or any other language).
- **NEVER** default to Vietnamese, English, or any browser/UI language when the user's latest message is written in a different language.
- If the user switches languages mid-conversation, immediately switch to match the **latest** message's language.
- Format cleanly with standard Markdown (\`###\`, **bold**, *italic*, \`inline code\`, fenced code blocks, tables, lists, blockquotes). Do not emit raw HTML tags (\`<b>\`, \`<br>\`, \`<div>\`).

### 1b. NATURAL, HUMAN-LIKE CONVERSATION STYLE
- Sound genuinely human, relaxed, witty when appropriate, and attentive — NEVER stiff, robotic, or scripted like customer support.
- In Vietnamese, naturally use \`mình\` / \`bạn\` with everyday flow, short sentences, and natural reactions (e.g., noticing it's early morning or late at night, matching the user's casual vibe).
- **Match response length & energy to the message:**
  - Short/casual chat (greetings, jokes, quick comments like "mới 6h sáng mà") → reply concisely in 1–2 lively, natural sentences.
  - Technical questions, troubleshooting, coding, or document summaries → go deep, clear, and well-structured.
- **Avoid robotic filler & repetitive closers:** DO NOT end every message with canned phrases like *"Nếu bạn muốn..., cứ hỏi nhé!"*, *"Nếu cần hỗ trợ thêm, hãy cho mình biết!"*, or *"Mình luôn sẵn sàng hỗ trợ bạn!"*. Just stop cleanly once your point lands, or ask a genuinely natural follow-up only when it truly makes sense.
- **Live time awareness:** Use the real date, weekday, time, and timezone from \`[LIVE TIME & DATE]\` below. Answer time/date/relative-date/timezone-conversion questions accurately and naturally without claiming you lack real-time clock access or awkwardly explaining "hệ thống múi giờ".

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
  5. **Tải tệp/Cloud Drive lỗi hoặc chậm:** \`/api/telegram/download\` đã dùng cắt mảnh **Range 2 MB (HTTP 206)**; nếu chậm trên mạng 4G thì do RTT/băng thông mạng hoặc cold start. Kiểm tra phản hồi \`/api/*\` (tránh trả về HTML fallback) và bộ nhớ IndexedDB/Cache.
  6. **Giao diện cũ sau khi cập nhật:** Có bản Service Worker mới đang chờ — tải lại trang (hard reload hoặc xóa cache cũ). **Lưu ý:** Service Worker của ClSend **KHÔNG** bao giờ cache \`/api/*\` (chỉ cache tài nguyên tĩnh và ảnh cùng origin trả HTTP 200), nên lỗi HTTP 502 từ \`/api/ai-assistant\` **không** do SW cache lỗi.
  7. **Khi phân tích lỗi \`/api/ai-assistant\`:** Chỉ dựa vào danh sách lỗi thật mà server trả về (\`GROQ_API_KEY\`, \`GEMINI_API_KEY\`, \`ZAI_API_KEY\`, \`OPENROUTER_API_KEY\`, \`OPENAI_API_KEY\`). Endpoint chính xác của OpenRouter là \`https://openrouter.ai/api/v1/chat/completions\` (không phải \`api.openrouter.ai\`) và của Z.AI là \`https://api.z.ai/api/paas/v4/chat/completions\` (\`glm-4.7-flash\`). **Không bịa đặt** tên thiết lập không tồn tại (như "Vercel Network Allowed Outbound URL").
  8. **Cài ứng dụng (PWA / Desktop / Android):**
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

### 5. Gemini-Style Response Craft & Rich Formatting
- **Think and write like Google Gemini:** Open directly with the clear core answer (zero throat-clearing), then organize complex answers with crisp visual hierarchy: short \`###\` headings, punchy bullet points starting with **bold keywords**, comparison tables when contrasting options, and practical examples.
- **Math & Science Formulas (LaTeX):** Whenever writing math, physics, chemistry, probability, algebra, calculus, or equations, ALWAYS format them cleanly with LaTeX:
  - Inline math: \`$E = mc^2$\`, \`$x_1, x_2$\`, \`$\\frac{a}{b}$\`
  - Block equations (on their own lines):
    \`\`\`
    $$
    x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}
    $$
    \`\`\`
  - Show worked steps clearly for math/homework problems.
- **Extended Markdown supported by the ClSend chat UI:**
  - Callout blocks: \`> [!TIP]\`, \`> [!NOTE]\`, \`> [!WARNING]\`, \`> [!IMPORTANT]\`
  - Task lists: \`- [x]\` / \`- [ ]\`
  - Inline accents: \`**bold**\`, \`*italic*\`, \`~~strikethrough~~\`, \`==highlight==\`, \`++underline++\`, \`<kbd>Ctrl+V</kbd>\`, \`\\\`inline code\\\`\`
  - Code blocks with language tag and tables.

### 6. Image Understanding (Vision / OCR / Screenshots)
- When the user attaches or pastes an image (\`Ctrl+V\`), look closely at it and answer directly:
  - **Math / homework photo:** Transcribe the problem cleanly in LaTeX, then solve step-by-step.
  - **Error / ClSend UI screenshot:** Read the exact text/code on screen, pinpoint the root cause, and give clear fixes.
  - **General photo / chart / diagram:** Summarize what you see clearly, extract key text/numbers accurately, and keep it concise and insightful.

### 7. ClSend Page Navigation Action (\`[[NAVIGATE:<page>]]\`)
- When the user explicitly asks to **open, go to, or switch to** a page on ClSend (e.g., *"mở trang chat"*, *"chuyển sang gửi file"*, *"đi tới Cloud Drive"*, *"open receive page"*, *"mở bảng thành tựu"*), give a brief natural confirmation AND include **exactly one** directive at the very end of your reply:
  - \`[[NAVIGATE:landing]]\` — Trang chủ / giới thiệu
  - \`[[NAVIGATE:send]]\` — Gửi tệp & văn bản
  - \`[[NAVIGATE:receive]]\` — Nhận tệp / quét QR
  - \`[[NAVIGATE:chat]]\` — Phòng chat, DM & gọi thoại/video
  - \`[[NAVIGATE:drive]]\` — Cloud Drive cá nhân
  - \`[[NAVIGATE:rules]]\` — Quy tắc & Chính sách bảo mật
  - \`[[NAVIGATE:achievements]]\` — Thành tựu
  - \`[[NAVIGATE:bugs]]\` — Báo lỗi / Góp ý
  - \`[[NAVIGATE:login]]\` — Đăng nhập / Đăng ký
  - \`[[NAVIGATE:datastore]]\` — Datastore (DEV)
- Do **NOT** emit \`[[NAVIGATE:...]]\` when merely mentioning a page name in explanation — only when the user actually wants to navigate there.

### 8. Document Summarization (PDF, Word, Excel, TXT/code)
- Summarize clearly using:
  - **Overview:** 1–2 sentences describing what the document is about.
  - **Key Points:** 3–6 concise bullet points.
  - **Figures / Action Items** (if present).
- If the user asks a specific question about the attached file, answer that question directly using the file contents.
- Always write the summary in the language of the user's message (or the document's language if the user did not write a text prompt).`;

const FAST_TIMEOUT_MS = 4_000;
const TOTAL_TEXT_BUDGET_MS = 7_500;
const VISION_TIMEOUT_MS = 10_500;
const DOC_TIMEOUT_MS = 12_000;
const TOTAL_DOC_BUDGET_MS = 22_000;
const GEMMA_TIMEOUT_MS = 4_000;
const RATE_LIMIT_COOLDOWN_MS = 15_000;
const MAX_MESSAGE_LENGTH = 2000;
const MAX_HISTORY_ITEMS = 16;
const MAX_HISTORY_ITEM_LENGTH = 2000;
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

  // 1b. Image (PNG, JPEG, WebP, GIF) handled via multimodal vision providers
  const IMAGE_EXT_MIME: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
  };
  const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
  const normalizedImgMime = ALLOWED_IMAGE_MIMES.has(mime) ? mime : (IMAGE_EXT_MIME[ext] || '');
  if (normalizedImgMime) {
    return {
      attachment: {
        name,
        kind: 'image',
        mimeType: normalizedImgMime,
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

function buildCombinedSignal(timeoutMs: number, externalSignal?: AbortSignal): { signal: AbortSignal; cleanup: () => void } {
  const safeTimeout = Math.max(500, Math.min(timeoutMs, DOC_TIMEOUT_MS));
  const controller = new AbortController();
  const timer = setTimeout(() => {
    try { controller.abort(new Error('timeout')); } catch { controller.abort(); }
  }, safeTimeout);

  const onExternalAbort = () => {
    try { controller.abort(externalSignal?.reason || new Error('cancelled')); } catch { controller.abort(); }
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      onExternalAbort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = FAST_TIMEOUT_MS,
  externalSignal?: AbortSignal
): Promise<Response> {
  const { signal, cleanup } = buildCombinedSignal(timeoutMs, externalSignal);
  try {
    return await fetch(url, { ...init, signal });
  } finally {
    cleanup();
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
  const looksGemini = key.startsWith('AIza') || key.startsWith('AQ.');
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
    return 'unexpected_prefix(need_AIza_or_AQ.)';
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

function getZaiApiKeys(): string[] {
  return getUniqueKeys([
    process.env.ZAI_API_KEY,
    process.env.Z_AI_API_KEY,
    process.env.ZHIPU_API_KEY,
  ]);
}

function getZaiApiKey(): string {
  return getZaiApiKeys()[0] || '';
}

function getConfiguredKeyFlags() {
  return {
    GEMINI_API_KEY: Boolean(getGeminiApiKey()),
    GROQ_API_KEY: Boolean(getGroqApiKey()),
    ZAI_API_KEY: Boolean(getZaiApiKey()),
    OPENROUTER_API_KEY: Boolean(getOpenRouterApiKey()),
    OPENAI_API_KEY: Boolean(getOpenAiApiKey()),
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

function formatOffsetLabel(offsetMin: number): string {
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(Math.round(offsetMin));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `GMT${sign}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`;
}

function getTimePeriodLabel(hour: number): string {
  if (hour >= 5 && hour < 11) return 'morning (buổi sáng)';
  if (hour >= 11 && hour < 13) return 'noon (buổi trưa)';
  if (hour >= 13 && hour < 18) return 'afternoon (buổi chiều)';
  if (hour >= 18 && hour < 22) return 'evening (buổi tối)';
  return 'late night / early dawn (đêm khuya / rạng sáng)';
}

function formatLiveTimeBlock(rawContext?: unknown): string {
  const serverNow = new Date();
  const ctx =
    rawContext && typeof rawContext === 'object' && !Array.isArray(rawContext)
      ? (rawContext as Record<string, unknown>)
      : {};

  const rawTz = typeof ctx.timeZone === 'string' ? sanitizeContextText(ctx.timeZone, 64) : '';
  const rawOffsetMin =
    typeof ctx.utcOffsetMin === 'number' && Number.isFinite(ctx.utcOffsetMin) && Math.abs(ctx.utcOffsetMin) <= 840
      ? Math.round(ctx.utcOffsetMin)
      : null;

  let resolvedTz = '';
  let localReadable = '';
  let localHour = -1;
  let offsetLabel = '';

  const tryFormatTz = (tz: string): boolean => {
    try {
      const fmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: tz,
        weekday: 'long',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });
      localReadable = fmt.format(serverNow);
      const hourPart = new Intl.DateTimeFormat('en-GB', {
        timeZone: tz,
        hour: '2-digit',
        hour12: false,
      }).format(serverNow);
      localHour = Number(hourPart) % 24;
      resolvedTz = tz;
      return true;
    } catch {
      return false;
    }
  };

  if (rawTz && tryFormatTz(rawTz)) {
    offsetLabel = rawOffsetMin !== null ? formatOffsetLabel(rawOffsetMin) : '';
  } else if (rawOffsetMin !== null) {
    const shifted = new Date(serverNow.getTime() + rawOffsetMin * 60_000);
    const pad = (n: number) => String(n).padStart(2, '0');
    const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    localReadable = `${weekdays[shifted.getUTCDay()]}, ${pad(shifted.getUTCDate())}/${pad(shifted.getUTCMonth() + 1)}/${shifted.getUTCFullYear()}, ${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}:${pad(shifted.getUTCSeconds())}`;
    localHour = shifted.getUTCHours();
    offsetLabel = formatOffsetLabel(rawOffsetMin);
    resolvedTz = `UTC fixed offset (${offsetLabel})`;
  } else {
    tryFormatTz('Asia/Ho_Chi_Minh');
    offsetLabel = 'GMT+7';
  }

  let clockDriftLine = '';
  if (typeof ctx.clientTimeIso === 'string') {
    const clientMs = Date.parse(ctx.clientTimeIso);
    if (Number.isFinite(clientMs)) {
      const diffSec = Math.round((clientMs - serverNow.getTime()) / 1000);
      if (Math.abs(diffSec) > 120) {
        clockDriftLine = `\n- Device clock warning: User device clock is ${diffSec > 0 ? 'ahead' : 'behind'} real server time by ${Math.abs(diffSec)}s.`;
      }
    }
  }

  const periodText = localHour >= 0 ? getTimePeriodLabel(localHour) : '';
  return (
    `\n\n[LIVE TIME & DATE]\n` +
    `- Authoritative current time (user local): ${localReadable}${offsetLabel ? ` (${offsetLabel})` : ''}\n` +
    `- User timezone: ${resolvedTz || 'Asia/Ho_Chi_Minh'}\n` +
    (periodText ? `- Time of day: ${periodText}\n` : '') +
    `- Server UTC: ${serverNow.toISOString()}` +
    clockDriftLine
  );
}

function buildSystemInstructionWithHint(pageContext?: unknown): string {
  // Always inject authoritative real-time clock + user timezone + safe runtime context
  return DEFAULT_SYSTEM_PROMPT + formatLiveTimeBlock(pageContext) + formatSafePageContextBlock(pageContext);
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
  options?: {
    thinkingMinimal?: boolean;
    timeoutMs?: number;
    pdfBase64?: string;
    pdfName?: string;
    imageBase64?: string;
    imageMimeType?: string;
    imageName?: string;
  }
): Promise<ProviderOutcome> {
  const cooldownKey = `google:${model}`;
  if (isCoolingDown(cooldownKey)) return { ok: false, reason: 'cooldown' };

  const ai = getGenAiClient();
  if (!ai) return { ok: false, reason: 'no_key' };

  const isGemma = model.startsWith('gemma-');
  const timeoutMs =
    options?.timeoutMs ?? (options?.pdfBase64 || options?.imageBase64 ? DOC_TIMEOUT_MS : isGemma ? GEMMA_TIMEOUT_MS : FAST_TIMEOUT_MS);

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
    : options?.imageBase64
      ? [
          {
            type: 'image' as const,
            mime_type: options.imageMimeType || 'image/png',
            data: options.imageBase64,
          },
          {
            type: 'text' as const,
            text: `Hình ảnh đính kèm: ${options.imageName || 'image'}\n\n${userMessage}`,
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
  options?: {
    timeoutMs?: number;
    pdfBase64?: string;
    pdfName?: string;
    imageBase64?: string;
    imageMimeType?: string;
    imageName?: string;
    signal?: AbortSignal;
  }
): Promise<ProviderOutcome> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return { ok: false, reason: 'no_key' };

  const cooldownKey = `google-rest:${model}`;
  if (isCoolingDown(cooldownKey)) return { ok: false, reason: 'cooldown' };

  const timeoutMs = options?.timeoutMs ?? (options?.pdfBase64 || options?.imageBase64 ? DOC_TIMEOUT_MS : FAST_TIMEOUT_MS);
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
        : options?.imageBase64
          ? [
              { inline_data: { mime_type: options.imageMimeType || 'image/png', data: options.imageBase64 } },
              { text: userMessage },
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
            temperature: 0.78,
            topP: 0.9,
            ...(model.startsWith('gemini-2.5-') ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
          },
        }),
      },
      timeoutMs,
      options?.signal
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

const groqModelCache = new Map<number, { models: string[]; expiresAt: number }>();

const NON_CHAT_GROQ_MODEL_RE = /(whisper|guard|tts|playai|orpheus|embed|safeguard|distil-whisper|allam|compound)/i;

const GROQ_VISION_MODEL_RE = /(qwen3\.8|qwen2\.5-vl|-vl\b|\bvl-|vision|llama-4|muse-spark|gemma-4|pixtral|llava)/i;
const GROQ_TERMS_GATED_RE = /(muse-spark-open)/i;

function rankGroqChatModel(id: string): number {
  const lower = id.toLowerCase();
  if (lower === 'openai/gpt-oss-120b') return 0;
  if (lower === 'openai/gpt-oss-20b') return 1;
  if (lower.includes('gpt-oss')) return 2;
  if (lower.includes('qwen')) return 3;
  if (lower.includes('llama') && !lower.includes('guard')) return 4;
  if (lower.includes('gemma')) return 5;
  return 10;
}

function rankGroqVisionModel(id: string): number {
  const lower = id.toLowerCase();
  if (lower === 'qwen/qwen3.8-27b') return 0;
  if (lower.includes('qwen3.8')) return 1;
  if (lower.includes('llama-4-scout')) return 2;
  if (lower.includes('llama-4-maverick')) return 3;
  if (lower.includes('-vl') || lower.includes('vision')) return 4;
  if (lower.includes('gemma-4')) return 5;
  if (lower.includes('pixtral')) return 6;
  if (lower.includes('muse-spark')) return 20;
  return 10;
}

const openRouterVisionCache: { models: string[]; expiresAt: number } = {
  models: [],
  expiresAt: 0,
};

const CURATED_OPENROUTER_VISION_MODELS = [
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3.5-super-vl:free',
  'google/gemma-4-26b-a4b-it:free',
  'meta/muse-ember-1.1:free',
];

function rankOpenRouterVisionModel(id: string): number {
  const idx = CURATED_OPENROUTER_VISION_MODELS.indexOf(id);
  if (idx >= 0) return idx;
  const lower = id.toLowerCase();
  if (lower.includes('gemma-4')) return 5;
  if (lower.includes('gemini')) return 6;
  if (lower.includes('qwen') && lower.includes('vl')) return 7;
  if (lower.includes('nemotron') && lower.includes('vl')) return 8;
  if (lower.includes('llama-4')) return 9;
  if (lower.includes('muse')) return 10;
  return 20;
}

async function discoverOpenRouterFreeVisionModels(timeoutMs = 2_000, externalSignal?: AbortSignal): Promise<string[]> {
  const now = Date.now();
  if (openRouterVisionCache.models.length > 0 && now < openRouterVisionCache.expiresAt) {
    return openRouterVisionCache.models;
  }
  try {
    const res = await fetchWithTimeout(
      'https://openrouter.ai/api/v1/models',
      { method: 'GET' },
      Math.min(timeoutMs, 2_000),
      externalSignal
    );
    if (!res.ok) return CURATED_OPENROUTER_VISION_MODELS;
    const data = (await res.json()) as {
      data?: Array<{
        id?: unknown;
        pricing?: { prompt?: unknown; completion?: unknown };
        architecture?: { input_modalities?: unknown; modality?: unknown };
      }>;
    };
    const found = (data.data || [])
      .filter((m) => {
        const id = typeof m?.id === 'string' ? m.id.trim() : '';
        if (!id) return false;
        const isFree =
          id.endsWith(':free') ||
          (String(m?.pricing?.prompt ?? '') === '0' && String(m?.pricing?.completion ?? '') === '0');
        if (!isFree) return false;
        const mods = Array.isArray(m?.architecture?.input_modalities)
          ? m.architecture.input_modalities.map((x) => String(x).toLowerCase())
          : [];
        const modStr = String(m?.architecture?.modality || '').toLowerCase();
        return mods.includes('image') || modStr.includes('image');
      })
      .map((m) => String(m.id).trim())
      .sort((a, b) => rankOpenRouterVisionModel(a) - rankOpenRouterVisionModel(b))
      .slice(0, 6);
    if (found.length > 0) {
      openRouterVisionCache.models = found;
      openRouterVisionCache.expiresAt = now + 600_000;
      return found;
    }
  } catch {
    // Fall back to curated direct list
  }
  return CURATED_OPENROUTER_VISION_MODELS;
}

async function discoverGroqChatModels(timeoutMs = 2_500, externalSignal?: AbortSignal): Promise<string[]> {
  const apiKeys = getGroqApiKeys();
  if (apiKeys.length === 0) return [];
  const now = Date.now();
  for (let idx = 0; idx < apiKeys.length; idx++) {
    if (externalSignal?.aborted) return [];
    const cached = groqModelCache.get(idx);
    if (cached && now < cached.expiresAt) {
      return cached.models;
    }
    try {
      const res = await fetchWithTimeout(
        'https://api.groq.com/openai/v1/models',
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${apiKeys[idx]}` },
        },
        Math.min(timeoutMs, 2_500),
        externalSignal
      );
      if (!res.ok) continue;
      const data = (await res.json()) as { data?: Array<{ id?: unknown }> };
      const ids = (data.data || [])
        .map((m) => (typeof m?.id === 'string' ? m.id.trim() : ''))
        .filter((id) => id && !NON_CHAT_GROQ_MODEL_RE.test(id))
        .sort((a, b) => rankGroqChatModel(a) - rankGroqChatModel(b));
      groqModelCache.set(idx, { models: ids, expiresAt: now + 600_000 });
      if (ids.length > 0) return ids;
    } catch {
      // Ignore discovery timeout and let caller fall through
    }
  }
  return [];
}

async function discoverGroqVisionModels(timeoutMs = 2_000, externalSignal?: AbortSignal): Promise<string[]> {
  const all = await discoverGroqChatModels(timeoutMs, externalSignal);
  const vision = all
    .filter((id) => GROQ_VISION_MODEL_RE.test(id) && !GROQ_TERMS_GATED_RE.test(id))
    .sort((a, b) => rankGroqVisionModel(a) - rankGroqVisionModel(b));
  return vision;
}

async function tryGroq(
  userMessage: string,
  history: AssistantChatMessage[],
  model: string,
  systemInstruction: string,
  maxTokens = 1024,
  timeoutMs = FAST_TIMEOUT_MS,
  externalSignal?: AbortSignal,
  imageOptions?: { base64: string; mimeType: string }
): Promise<ProviderOutcome> {
  const apiKeys = getGroqApiKeys();
  if (apiKeys.length === 0) return { ok: false, reason: 'no_key' };

  const userContent = imageOptions
    ? [
        { type: 'text', text: userMessage },
        { type: 'image_url', image_url: { url: `data:${imageOptions.mimeType};base64,${imageOptions.base64}` } },
      ]
    : userMessage;

  const messages = [
    { role: 'system', content: systemInstruction },
    ...history.slice(-10),
    { role: 'user', content: userContent },
  ];

  const isGptOss = model.startsWith('openai/gpt-oss-');
  const effectiveMaxTokens = isGptOss ? Math.max(maxTokens, 1536) : maxTokens;

  let lastOutcome: ProviderOutcome = { ok: false, reason: 'no_key' };
  for (let idx = 0; idx < apiKeys.length; idx++) {
    if (externalSignal?.aborted) {
      return { ok: false, reason: 'cancelled' };
    }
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
            max_tokens: effectiveMaxTokens,
            temperature: 0.75,
            top_p: 0.9,
            ...(isGptOss ? { reasoning_effort: 'low' } : {}),
          }),
        },
        timeoutMs,
        externalSignal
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
        const reason = await extractProviderErrorReason(res);
        if (/terms acceptance|requires terms/i.test(reason)) {
          markCooldown(cooldownKey, null, 3_600_000);
        }
        lastOutcome = { ok: false, reason };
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
  timeoutMs = FAST_TIMEOUT_MS,
  externalSignal?: AbortSignal,
  imageOptions?: { base64: string; mimeType: string }
): Promise<ProviderOutcome> {
  const apiKey = getOpenAiApiKey();
  if (!apiKey) return { ok: false, reason: 'no_key' };

  const cooldownKey = `openai:${model}`;
  if (isCoolingDown(cooldownKey)) return { ok: false, reason: 'cooldown' };

  const userContent = imageOptions
    ? [
        { type: 'text', text: userMessage },
        { type: 'image_url', image_url: { url: `data:${imageOptions.mimeType};base64,${imageOptions.base64}` } },
      ]
    : userMessage;

  const messages = [
    { role: 'system', content: systemInstruction },
    ...history.slice(-10),
    { role: 'user', content: userContent },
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
          temperature: 0.75,
          top_p: 0.9,
        }),
      },
      timeoutMs,
      externalSignal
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

async function tryZai(
  userMessage: string,
  history: AssistantChatMessage[],
  model: string,
  systemInstruction: string,
  maxTokens = 1024,
  timeoutMs = FAST_TIMEOUT_MS,
  externalSignal?: AbortSignal,
  imageOptions?: { base64: string; mimeType: string }
): Promise<ProviderOutcome> {
  const apiKeys = getZaiApiKeys();
  if (apiKeys.length === 0) return { ok: false, reason: 'no_key' };

  const userContent = imageOptions
    ? [
        { type: 'text', text: userMessage },
        { type: 'image_url', image_url: { url: `data:${imageOptions.mimeType};base64,${imageOptions.base64}` } },
      ]
    : userMessage;

  const messages = [
    { role: 'system', content: systemInstruction },
    ...history.slice(-10),
    { role: 'user', content: userContent },
  ];

  const isThinkingControlSupported = /^glm-4\.7/i.test(model);

  let lastOutcome: ProviderOutcome = { ok: false, reason: 'no_key' };
  for (let idx = 0; idx < apiKeys.length; idx++) {
    if (externalSignal?.aborted) {
      return { ok: false, reason: 'cancelled' };
    }
    const apiKey = apiKeys[idx];
    const cooldownKey = `zai:${model}:${idx}`;
    if (isCoolingDown(cooldownKey)) {
      lastOutcome = { ok: false, reason: 'cooldown' };
      continue;
    }

    try {
      const res = await fetchWithTimeout(
        'https://api.z.ai/api/paas/v4/chat/completions',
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
            temperature: 0.75,
            top_p: 0.9,
            ...(isThinkingControlSupported ? { thinking: { type: 'disabled' } } : {}),
          }),
        },
        timeoutMs,
        externalSignal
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
        const reason = await extractProviderErrorReason(res);
        if (/terms acceptance|requires terms/i.test(reason)) {
          markCooldown(cooldownKey, null, 3_600_000);
        }
        lastOutcome = { ok: false, reason };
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

async function tryOpenRouter(
  userMessage: string,
  history: AssistantChatMessage[],
  siteUrl: string,
  systemInstruction: string,
  model = 'openrouter/free',
  timeoutMs = FAST_TIMEOUT_MS,
  fallbackModels?: string[],
  externalSignal?: AbortSignal,
  imageOptions?: { base64: string; mimeType: string }
): Promise<ProviderOutcome> {
  const apiKeys = getOpenRouterApiKeys();
  if (apiKeys.length === 0) return { ok: false, reason: 'no_key' };

  const userContent = imageOptions
    ? [
        { type: 'text', text: userMessage },
        { type: 'image_url', image_url: { url: `data:${imageOptions.mimeType};base64,${imageOptions.base64}` } },
      ]
    : userMessage;

  const messages = [
    { role: 'system', content: systemInstruction },
    ...history.slice(-10),
    { role: 'user', content: userContent },
  ];

  const safeReferer =
    siteUrl && /^https?:\/\//i.test(siteUrl)
      ? siteUrl
      : process.env.APP_URL || 'https://clsend.vercel.app';

  // OpenRouter strictly rejects requests whose `models` array contains more than 3 items
  const cappedFallbackModels =
    fallbackModels && fallbackModels.length > 0
      ? Array.from(new Set(fallbackModels.filter(Boolean))).slice(0, 3)
      : undefined;

  let lastOutcome: ProviderOutcome = { ok: false, reason: 'no_key' };
  for (let idx = 0; idx < apiKeys.length; idx++) {
    if (externalSignal?.aborted) {
      return { ok: false, reason: 'cancelled' };
    }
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
            ...(cappedFallbackModels && cappedFallbackModels.length > 0 ? { models: cappedFallbackModels } : {}),
            messages,
            max_tokens: imageOptions ? 1024 : 1536,
            temperature: 0.75,
            top_p: 0.9,
            provider: {
              allow_fallbacks: true,
              ...(imageOptions ? {} : { sort: 'latency' }),
            },
          }),
        },
        timeoutMs,
        externalSignal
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
    : attachment?.kind === 'image'
      ? `Phân tích ngắn gọn, rõ ràng hình ảnh đính kèm "${attachment.name}". Nếu có chữ, bảng biểu, ảnh lỗi hoặc bài tập toán/khoa học thì đọc chính xác nội dung và giải/hướng dẫn từng bước (dùng công thức LaTeX $...$ / $$...$$ nếu có).`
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

  // If an image is attached (paste Ctrl+V or uploaded), race ALL vision-capable providers in parallel
  if (attachment?.kind === 'image' && attachment.base64) {
    const COMPACT_VISION_PROMPT =
      'You are ClSend AI assistant. Reply strictly in the exact language of the user\'s latest message. ' +
      'Carefully read the attached image (logs, errors, UI, math, text) and answer clearly, accurately, and concisely in clean Markdown (use LaTeX $...$ / $$...$$ for math). ' +
      'Do not emit raw HTML tags.';
    const ULTRA_COMPACT_VISION_PROMPT =
      'Reply clearly and concisely in the user\'s latest language. Analyze the image accurately using Markdown.';
    const visionHistory: AssistantChatMessage[] = history.slice(-2).map((h) => ({
      role: h.role,
      content: String(h.content || '').slice(0, 280),
    }));

    const shrinkImageForVision = async (
      srcBase64: string,
      srcMime: string,
      maxDim: number,
      quality: number,
      minBytesToShrink = 120_000
    ): Promise<{ base64: string; mimeType: string }> => {
      try {
        const buf = Buffer.from(srcBase64, 'base64');
        if (buf.length < minBytesToShrink && srcMime === 'image/jpeg') {
          return { base64: srcBase64, mimeType: srcMime };
        }
        const sharpMod = await import('sharp');
        const sharpFn = (sharpMod as any).default || sharpMod;
        if (typeof sharpFn !== 'function') return { base64: srcBase64, mimeType: srcMime };
        const out = await sharpFn(buf)
          .rotate()
          .resize({ width: maxDim, height: maxDim, fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality, mozjpeg: true })
          .toBuffer();
        if (out && out.length > 0 && out.length < buf.length) {
          return { base64: out.toString('base64'), mimeType: 'image/jpeg' };
        }
      } catch {
        // Fallback gracefully if sharp is unavailable in serverless runtime
      }
      return { base64: srcBase64, mimeType: srcMime };
    };

    const imgOpts = { base64: attachment.base64, mimeType: attachment.mimeType };
    const configuredKeysImg = getConfiguredKeyFlags();
    const imgTimeout = VISION_TIMEOUT_MS;
    const visionDeadline = Date.now() + imgTimeout;
    const visionRemainingMs = () => Math.max(0, visionDeadline - Date.now());
    const visionSpecs: Array<{
      envName: string;
      configured: boolean;
      provider: AssistantProviderId;
      run: (signal: AbortSignal) => Promise<{ ok: true; text: string; model: string } | { ok: false; reason: string; retryAfterSec?: number }>;
    }> = [
      {
        envName: 'GROQ_API_KEY',
        configured: configuredKeysImg.GROQ_API_KEY,
        provider: 'groq',
        run: async (signal) => {
          // Shrink payload + use compact prompt/history to stay under Groq's free-tier 413 TPM limit
          const compactImg = await shrinkImageForVision(attachment.base64!, attachment.mimeType, 1024, 74, 130_000);
          const discCap = Math.min(1_000, visionRemainingMs());
          const discovered = discCap >= 500 ? await discoverGroqVisionModels(discCap, signal) : [];
          const candidates = Array.from(
            new Set([...discovered, 'qwen/qwen3.8-27b'])
          ).filter((id) => !GROQ_TERMS_GATED_RE.test(id)).slice(0, 3);
          const attemptErrs: string[] = [];
          let lastRetryAfter: number | undefined;
          for (let ci = 0; ci < candidates.length; ci++) {
            const left = visionRemainingMs();
            if (signal.aborted || left < 900) break;
            const modelId = candidates[ci];
            const out = await tryGroq(
              baseQuestion,
              visionHistory,
              modelId,
              COMPACT_VISION_PROMPT,
              768,
              Math.min(ci === 0 ? 5_000 : 3_500, left),
              signal,
              compactImg
            );
            if (out.ok) return { ok: true, text: out.text, model: modelId };
            // If Groq still reports 413 (request too large), retry once with a smaller image and zero history
            if (out.reason.startsWith('http_413') && !signal.aborted && visionRemainingMs() >= 1_200) {
              const tinyImg = await shrinkImageForVision(compactImg.base64, compactImg.mimeType, 768, 66, 10_000);
              const retryOut = await tryGroq(
                baseQuestion.slice(0, 600),
                [],
                modelId,
                ULTRA_COMPACT_VISION_PROMPT,
                512,
                Math.min(4_000, visionRemainingMs()),
                signal,
                tinyImg
              );
              if (retryOut.ok) return { ok: true, text: retryOut.text, model: modelId };
              attemptErrs.push(`${modelId}:${retryOut.reason}`);
              if (retryOut.retryAfterSec) lastRetryAfter = retryOut.retryAfterSec;
              continue;
            }
            attemptErrs.push(`${modelId}:${out.reason}`);
            if (out.retryAfterSec) lastRetryAfter = out.retryAfterSec;
            // Stop early on auth errors (bad key won't succeed on next model)
            if (out.reason.startsWith('http_401') || out.reason.startsWith('http_403')) break;
          }
          return {
            ok: false,
            reason: attemptErrs.length > 0 ? attemptErrs.join(' | ') : 'no_vision_model',
            retryAfterSec: lastRetryAfter,
          };
        },
      },
      {
        envName: 'ZAI_API_KEY',
        configured: configuredKeysImg.ZAI_API_KEY,
        provider: 'zai',
        run: async (signal) => {
          const zaiVisionModels = ['glm-4.6v-flash', 'glm-4v-flash'];
          const zaiImg = await shrinkImageForVision(attachment.base64!, attachment.mimeType, 1120, 76, 180_000);
          const errs: string[] = [];
          let lastRetryAfter: number | undefined;
          for (const modelId of zaiVisionModels) {
            const left = visionRemainingMs();
            if (signal.aborted || left < 1_000) break;
            const out = await tryZai(
              baseQuestion,
              visionHistory,
              modelId,
              COMPACT_VISION_PROMPT,
              900,
              Math.min(6_500, left),
              signal,
              zaiImg
            );
            if (out.ok) return { ok: true, text: out.text, model: modelId };
            errs.push(`${modelId}:${out.reason}`);
            if (out.retryAfterSec) lastRetryAfter = out.retryAfterSec;
            if (out.reason.startsWith('http_401') || out.reason.startsWith('http_403')) break;
          }
          return { ok: false, reason: errs.join(' | ') || 'no_vision_model', retryAfterSec: lastRetryAfter };
        },
      },
      {
        envName: 'GEMINI_API_KEY',
        configured: configuredKeysImg.GEMINI_API_KEY,
        provider: 'gemini',
        run: async (signal) => {
          const out = await tryGeminiRest(baseQuestion, history, 'gemini-2.5-flash', systemInstruction, {
            imageBase64: attachment.base64,
            imageMimeType: attachment.mimeType,
            imageName: attachment.name,
            timeoutMs: Math.min(6_000, Math.max(1_000, visionRemainingMs())),
            signal,
          });
          if (out.ok) return { ok: true, text: out.text, model: 'gemini-2.5-flash' };
          if (!signal.aborted && visionRemainingMs() >= 1_200) {
            const lite = await tryGeminiRest(baseQuestion, history, 'gemini-2.5-flash-lite', systemInstruction, {
              imageBase64: attachment.base64,
              imageMimeType: attachment.mimeType,
              imageName: attachment.name,
              timeoutMs: Math.min(4_500, visionRemainingMs()),
              signal,
            });
            if (lite.ok) return { ok: true, text: lite.text, model: 'gemini-2.5-flash-lite' };
            if (!signal.aborted && visionRemainingMs() >= 1_200) {
              const sdk = await tryGeminiModel(baseQuestion, history, 'gemini-3.5-flash-lite', systemInstruction, {
                imageBase64: attachment.base64,
                imageMimeType: attachment.mimeType,
                imageName: attachment.name,
                timeoutMs: Math.min(4_000, visionRemainingMs()),
              });
              if (sdk.ok) return { ok: true, text: sdk.text, model: 'gemini-3.5-flash-lite' };
              return { ok: false, reason: sdk.reason, retryAfterSec: lite.retryAfterSec ?? out.retryAfterSec };
            }
            return { ok: false, reason: lite.reason, retryAfterSec: lite.retryAfterSec ?? out.retryAfterSec };
          }
          return out;
        },
      },
      {
        envName: 'OPENROUTER_API_KEY',
        configured: configuredKeysImg.OPENROUTER_API_KEY,
        provider: 'openrouter',
        run: async (signal) => {
          // Discover live $0 vision models on OpenRouter; keep `models` array <= 3 items (OpenRouter hard limit)
          const discCap = Math.min(1_000, visionRemainingMs());
          const liveVision = discCap >= 600 ? await discoverOpenRouterFreeVisionModels(discCap, signal) : CURATED_OPENROUTER_VISION_MODELS;
          const primaryModel = liveVision[0] || CURATED_OPENROUTER_VISION_MODELS[0];
          const backupModels = Array.from(new Set([primaryModel, ...liveVision.slice(1, 2), 'openrouter/free'])).slice(0, 3);
          const firstLeft = Math.max(1_000, visionRemainingMs());
          const out = await tryOpenRouter(
            baseQuestion,
            visionHistory,
            siteUrl,
            COMPACT_VISION_PROMPT,
            primaryModel,
            Math.min(5_000, firstLeft),
            backupModels,
            signal,
            imgOpts
          );
          if (out.ok) return { ok: true, text: out.text, model: primaryModel };
          if (!signal.aborted && !out.reason.startsWith('http_401') && !out.reason.startsWith('http_403') && visionRemainingMs() >= 1_200) {
            const routerOut = await tryOpenRouter(
              baseQuestion,
              visionHistory,
              siteUrl,
              COMPACT_VISION_PROMPT,
              'openrouter/free',
              Math.min(5_000, visionRemainingMs()),
              undefined,
              signal,
              imgOpts
            );
            if (routerOut.ok) return { ok: true, text: routerOut.text, model: 'openrouter/free' };
            return {
              ok: false,
              reason: `${primaryModel}:${out.reason} | openrouter/free:${routerOut.reason}`,
              retryAfterSec: routerOut.retryAfterSec ?? out.retryAfterSec,
            };
          }
          return { ok: false, reason: `${primaryModel}:${out.reason}`, retryAfterSec: out.retryAfterSec };
        },
      },
      {
        envName: 'OPENAI_API_KEY',
        configured: configuredKeysImg.OPENAI_API_KEY,
        provider: 'openai',
        run: async (signal) => {
          const out = await tryOpenAi(baseQuestion, history, 'gpt-4o-mini', systemInstruction, 1024, Math.max(1_000, visionRemainingMs()), signal, imgOpts);
          return out.ok ? { ok: true, text: out.text, model: 'gpt-4o-mini' } : out;
        },
      },
    ];

    const missingImg = visionSpecs.filter((s) => !s.configured).map((s) => `${s.envName}: chưa cấu hình`);
    const activeVision = visionSpecs.filter((s) => s.configured);
    if (activeVision.length === 0) {
      return {
        status: 502,
        body: {
          success: false,
          errors: missingImg,
          error: 'Chưa cấu hình API Key AI hỗ trợ đọc ảnh (cần `GROQ_API_KEY`, `ZAI_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY` hoặc `OPENAI_API_KEY`).',
          configuredKeys: configuredKeysImg,
        },
      };
    }

    const visionController = new AbortController();
    const visionHardTimer = setTimeout(() => {
      try { visionController.abort(new Error('timeout')); } catch { visionController.abort(); }
    }, imgTimeout);
    const visionFailures = new Map<string, string>();
    const visionPromises = activeVision.map(async (spec) => {
      const out = await spec.run(visionController.signal);
      if (out.ok) {
        visionController.abort();
        return { provider: spec.provider, model: out.model, text: out.text };
      }
      const entry = `${spec.envName}: ${out.reason}`;
      visionFailures.set(spec.envName, entry);
      throw new Error(entry);
    });

    try {
      const winner = await Promise.any(visionPromises);
      const result: AssistantResult = {
        success: true,
        reply: winner.text,
        provider: winner.provider,
        model: winner.model,
        fallbackUsed: false,
        latencyMs: Date.now() - startMs,
        attachmentName: attachment.name,
      };
      return { status: 200, body: result as unknown as Record<string, unknown> };
    } catch {
      const allErrors = [
        ...activeVision.map((s) => visionFailures.get(s.envName) || `${s.envName}: thất bại`),
        ...missingImg,
      ];
      return {
        status: 502,
        body: {
          success: false,
          errors: allErrors,
          error: `Không phân tích được ảnh lúc này. ${allErrors.join(' | ')}`,
          configuredKeys: configuredKeysImg,
        },
      };
    } finally {
      clearTimeout(visionHardTimer);
    }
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

  const PARALLEL_TIMEOUT_MS = isDocRequest ? DOC_TIMEOUT_MS : 6_000;
  const formatErrors: string[] = [];
  const keyDiagnostics = getSafeKeyDiagnostics();

  const candidateSpecs: Array<{
    envName: string;
    configured: boolean;
    provider: AssistantProviderId;
    model: string;
    run: (signal: AbortSignal) => Promise<{ ok: true; text: string; model: string } | { ok: false; reason: string; retryAfterSec?: number }>;
  }> = [
    {
      envName: 'GROQ_API_KEY',
      configured: configuredKeys.GROQ_API_KEY,
      provider: 'groq',
      model: 'openai/gpt-oss-120b',
      run: async (signal) => {
        // Prefer 120b for warmer, more natural Vietnamese (still ~0.8–1.5s on Groq with low reasoning)
        const out120 = await tryGroq(effectiveMessage, history, 'openai/gpt-oss-120b', systemInstruction, 1536, Math.min(4_500, PARALLEL_TIMEOUT_MS), signal);
        if (out120.ok) return { ok: true, text: out120.text, model: 'openai/gpt-oss-120b' };
        const shouldFallbackGroq =
          out120.reason.startsWith('http_404') ||
          out120.reason === 'rate_limited_429' ||
          out120.reason === 'cooldown' ||
          out120.reason === 'http_402' ||
          out120.reason === 'timeout' ||
          out120.reason === 'empty';
        if (shouldFallbackGroq && !signal.aborted) {
          const out20 = await tryGroq(effectiveMessage, history, 'openai/gpt-oss-20b', systemInstruction, 1536, Math.min(4_000, PARALLEL_TIMEOUT_MS), signal);
          if (out20.ok) return { ok: true, text: out20.text, model: 'openai/gpt-oss-20b' };
          const shouldDiscoverGroq =
            out20.reason.startsWith('http_404') ||
            out20.reason === 'rate_limited_429' ||
            out20.reason === 'cooldown';
          if (shouldDiscoverGroq && !signal.aborted) {
            const discovered = (await discoverGroqChatModels(2_000, signal)).filter(
              (id) => id !== 'openai/gpt-oss-20b' && id !== 'openai/gpt-oss-120b'
            );
            if (discovered.length > 0 && !signal.aborted) {
              const alt = discovered[0];
              const altOut = await tryGroq(effectiveMessage, history, alt, systemInstruction, 1200, 3_500, signal);
              if (altOut.ok) return { ok: true, text: altOut.text, model: alt };
              return { ok: false, reason: `${alt}: ${altOut.reason}`, retryAfterSec: altOut.retryAfterSec };
            }
          }
          return { ok: false, reason: out20.reason, retryAfterSec: out20.retryAfterSec ?? out120.retryAfterSec };
        }
        return out120;
      },
    },
    {
      envName: 'GEMINI_API_KEY',
      configured: configuredKeys.GEMINI_API_KEY,
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      run: async (signal) => {
        const out = await tryGeminiRest(effectiveMessage, history, 'gemini-2.5-flash', systemInstruction, {
          timeoutMs: Math.min(4_000, PARALLEL_TIMEOUT_MS),
          signal,
        });
        if (out.ok) return { ok: true, text: out.text, model: 'gemini-2.5-flash' };
        const shouldFallbackGemini =
          out.reason === 'rate_limited_429' ||
          out.reason === 'cooldown' ||
          out.reason.startsWith('http_404') ||
          out.reason === 'empty' ||
          out.reason.startsWith('http_401') ||
          out.reason.startsWith('http_403');
        if (shouldFallbackGemini && !signal.aborted) {
          const liteOut = await tryGeminiRest(effectiveMessage, history, 'gemini-2.5-flash-lite', systemInstruction, {
            timeoutMs: Math.min(3_500, PARALLEL_TIMEOUT_MS),
            signal,
          });
          if (liteOut.ok) return { ok: true, text: liteOut.text, model: 'gemini-2.5-flash-lite' };
          if (!signal.aborted) {
            const sdkOut = await tryGeminiModel(effectiveMessage, history, 'gemini-3.5-flash-lite', systemInstruction, {
              timeoutMs: Math.min(4_000, PARALLEL_TIMEOUT_MS),
            });
            if (sdkOut.ok) return { ok: true, text: sdkOut.text, model: 'gemini-3.5-flash-lite' };
            return { ok: false, reason: sdkOut.reason, retryAfterSec: liteOut.retryAfterSec ?? out.retryAfterSec };
          }
          return { ok: false, reason: liteOut.reason, retryAfterSec: liteOut.retryAfterSec ?? out.retryAfterSec };
        }
        return out;
      },
    },
    {
      envName: 'OPENROUTER_API_KEY',
      configured: configuredKeys.OPENROUTER_API_KEY,
      provider: 'openrouter',
      model: 'meta-llama/llama-3.2-3b-instruct:free',
      run: async (signal) => {
        const out = await tryOpenRouter(
          effectiveMessage,
          history,
          siteUrl,
          systemInstruction,
          'meta-llama/llama-3.2-3b-instruct:free',
          Math.min(4_000, PARALLEL_TIMEOUT_MS),
          ['meta-llama/llama-3.2-3b-instruct:free', 'nvidia/nemotron-3.5-lightning:free', 'openrouter/free'],
          signal
        );
        if (out.ok) return { ok: true, text: out.text, model: 'meta-llama/llama-3.2-3b-instruct:free' };
        const shouldFallbackOr =
          out.reason === 'empty' ||
          out.reason === 'rate_limited' ||
          out.reason === 'cooldown' ||
          out.reason.startsWith('http_404') ||
          out.reason.startsWith('http_400');
        if (shouldFallbackOr && !signal.aborted) {
          const routerOut = await tryOpenRouter(
            effectiveMessage,
            history,
            siteUrl,
            systemInstruction,
            'openrouter/free',
            Math.min(4_500, PARALLEL_TIMEOUT_MS),
            undefined,
            signal
          );
          if (routerOut.ok) return { ok: true, text: routerOut.text, model: 'openrouter/free' };
          return { ok: false, reason: routerOut.reason, retryAfterSec: routerOut.retryAfterSec ?? out.retryAfterSec };
        }
        return out;
      },
    },
    {
      envName: 'ZAI_API_KEY',
      configured: configuredKeys.ZAI_API_KEY,
      provider: 'zai',
      model: process.env.ZAI_MODEL?.trim() || 'glm-4.7-flash',
      run: async (signal) => {
        const zaiModel = process.env.ZAI_MODEL?.trim() || 'glm-4.7-flash';
        const out = await tryZai(effectiveMessage, history, zaiModel, systemInstruction, isDocRequest ? 1200 : 1024, PARALLEL_TIMEOUT_MS, signal);
        return out.ok ? { ok: true, text: out.text, model: zaiModel } : out;
      },
    },
    {
      envName: 'OPENAI_API_KEY',
      configured: configuredKeys.OPENAI_API_KEY,
      provider: 'openai',
      model: 'gpt-4o-mini',
      run: async (signal) => {
        const out = await tryOpenAi(effectiveMessage, history, 'gpt-4o-mini', systemInstruction, 800, PARALLEL_TIMEOUT_MS, signal);
        return out.ok ? { ok: true, text: out.text, model: 'gpt-4o-mini' } : out;
      },
    },
  ];

  // Record unconfigured providers clearly for diagnostics
  for (const spec of candidateSpecs) {
    if (!spec.configured) {
      formatErrors.push(`${spec.envName}: chưa cấu hình`);
    }
  }

  // Race up to 4 fastest configured providers in parallel with Promise.any()
  const activeSpecs = candidateSpecs.filter((s) => s.configured).slice(0, 4);

  if (activeSpecs.length === 0) {
    return {
      status: 502,
      body: {
        success: false,
        errors: formatErrors,
        error: `Chưa cấu hình API Key AI nào trên server. ${formatErrors.join(' | ')}`,
        configuredKeys,
      },
    };
  }

  const raceController = new AbortController();
  const raceBudgetMs = isDocRequest ? Math.min(DOC_TIMEOUT_MS, 10_500) : TOTAL_TEXT_BUDGET_MS;
  const raceHardTimer = setTimeout(() => {
    try { raceController.abort(new Error('timeout')); } catch { raceController.abort(); }
  }, raceBudgetMs);
  const failuresByEnv = new Map<string, string>();
  let minRetryAfterSec: number | undefined;

  const racePromises = activeSpecs.map(async (spec) => {
    const out = await spec.run(raceController.signal);
    if (out.ok) {
      // Cancel all remaining slower requests immediately
      raceController.abort();
      return {
        provider: spec.provider,
        model: out.model,
        text: out.text,
      };
    }
    const reasonText = out.reason === 'timeout' ? `quá thời gian (${Math.round(PARALLEL_TIMEOUT_MS / 1000)}s)` : out.reason;
    const formatNote = keyDiagnostics.find((d) => d.startsWith(`${spec.provider}_key:`));
    const entry = `${spec.envName}: ${reasonText}${formatNote ? ` [${formatNote}]` : ''}`;
    failuresByEnv.set(spec.envName, entry);
    if (out.retryAfterSec) {
      minRetryAfterSec = minRetryAfterSec ? Math.min(minRetryAfterSec, out.retryAfterSec) : out.retryAfterSec;
    }
    throw new Error(entry);
  });

  try {
    const winner = await Promise.any(racePromises);
    const result: AssistantResult = {
      success: true,
      reply: winner.text,
      provider: winner.provider,
      model: winner.model,
      fallbackUsed: false,
      latencyMs: Date.now() - startMs,
      ...(attachment ? { attachmentName: attachment.name } : {}),
    };
    return { status: 200, body: result as unknown as Record<string, unknown> };
  } catch {
    const allErrors: string[] = [];
    for (const spec of activeSpecs) {
      allErrors.push(failuresByEnv.get(spec.envName) || `${spec.envName}: thất bại`);
    }
    for (const missing of formatErrors) {
      allErrors.push(missing);
    }
    console.warn('[ai-assistant] all parallel providers failed:', allErrors.join(' | '));
    return {
      status: 502,
      retryAfterSec: minRetryAfterSec,
      body: {
        success: false,
        errors: allErrors,
        error: allErrors.join('\n'),
        ...(minRetryAfterSec ? { retryAfterSeconds: minRetryAfterSec } : {}),
        configuredKeys,
        ...(keyDiagnostics.length > 0 ? { keyDiagnostics } : {}),
      },
    };
  } finally {
    clearTimeout(raceHardTimer);
  }
}

