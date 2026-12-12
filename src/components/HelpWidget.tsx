import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ExternalLink,
  HelpCircle,
  Sparkles,
  X,
} from 'lucide-react';
import { useCall } from '../context/CallContext';
import { useLanguage, pickLang } from '../context/LanguageContext';

type AiTarget = 'chatgpt' | 'google';

interface CapturedRuntimeError {
  message: string;
  timestamp: string;
}

const MAX_RECENT_ERRORS = 4;
const recentRuntimeErrors: CapturedRuntimeError[] = [];
let globalErrorCaptureAttached = false;

function recordRuntimeError(rawMessage: string) {
  const cleaned = rawMessage.trim().slice(0, 320);
  if (!cleaned) return;
  const nowLabel = new Date().toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  if (recentRuntimeErrors[0]?.message === cleaned) {
    recentRuntimeErrors[0].timestamp = nowLabel;
    return;
  }
  recentRuntimeErrors.unshift({ message: cleaned, timestamp: nowLabel });
  if (recentRuntimeErrors.length > MAX_RECENT_ERRORS) {
    recentRuntimeErrors.length = MAX_RECENT_ERRORS;
  }
}

function attachGlobalErrorCapture() {
  if (typeof window === 'undefined' || globalErrorCaptureAttached) return;
  globalErrorCaptureAttached = true;

  window.addEventListener('error', (event) => {
    const msg = event?.message || event?.error?.message;
    if (typeof msg === 'string' && msg.trim()) {
      recordRuntimeError(msg);
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason;
    const msg =
      typeof reason === 'string'
        ? reason
        : reason instanceof Error
          ? reason.message
          : '';
    if (msg && msg.trim()) {
      recordRuntimeError(msg);
    }
  });
}

function copyTextToClipboardSync(text: string): boolean {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).catch(() => {});
  }
  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return true;
  }
}

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface HelpWidgetProps {
  activeTab?: 'send' | 'receive' | 'chat' | 'drive' | 'landing';
  isMobile?: boolean;
  latestAppError?: string | null;
}

export const HelpWidget: React.FC<HelpWidgetProps> = ({
  activeTab = 'send',
  isMobile = false,
  latestAppError = null,
}) => {
  const { callStatus } = useCall();
  const { currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);

  const [isRendered, setIsRendered] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [openFaqId, setOpenFaqId] = useState<string | null>('fast-send');
  const [aiTarget, setAiTarget] = useState<AiTarget>('chatgpt');
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMounted, setToastMounted] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const toastHideTimerRef = useRef<number | null>(null);
  const toastUnmountTimerRef = useRef<number | null>(null);

  useEffect(() => {
    attachGlobalErrorCapture();
  }, []);

  useEffect(() => {
    if (latestAppError && latestAppError.trim()) {
      recordRuntimeError(latestAppError);
    }
  }, [latestAppError]);

  const openPanel = useCallback(() => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setIsRendered(true);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setIsOpen(true);
      });
    });
  }, []);

  const closePanel = useCallback(() => {
    setIsOpen(false);
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setIsRendered(false);
      closeTimerRef.current = null;
    }, 200);
  }, []);

  const togglePanel = useCallback(() => {
    if (isOpen) closePanel();
    else openPanel();
  }, [isOpen, openPanel, closePanel]);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        closePanel();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closePanel();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, closePanel]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
      if (toastHideTimerRef.current) window.clearTimeout(toastHideTimerRef.current);
      if (toastUnmountTimerRef.current) window.clearTimeout(toastUnmountTimerRef.current);
    };
  }, []);

  const triggerCopiedToast = useCallback(() => {
    if (toastHideTimerRef.current) window.clearTimeout(toastHideTimerRef.current);
    if (toastUnmountTimerRef.current) window.clearTimeout(toastUnmountTimerRef.current);

    setToastMounted(true);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setToastVisible(true);
      });
    });

    toastHideTimerRef.current = window.setTimeout(() => {
      setToastVisible(false);
      toastUnmountTimerRef.current = window.setTimeout(() => {
        setToastMounted(false);
      }, 200);
    }, 3400);
  }, []);

  const buildPageContextPayload = useCallback(() => {
    const tabLabels: Record<string, string> = {
      send: 'Gửi tệp (Send)',
      receive: 'Nhận tệp (Receive)',
      chat: 'Phòng chat (Chat)',
      drive: 'Kho Cloud (Drive)',
      landing: 'Trang giới thiệu (Landing)',
    };
    const pageUrl = typeof window !== 'undefined' ? window.location.href : '';
    const runtimeType =
      typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
        ? 'Ứng dụng Desktop/Mobile Tauri'
        : typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches
          ? 'Ứng dụng PWA'
          : 'Trình duyệt Web';
    const viewport =
      typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'unknown';
    const onlineState =
      typeof navigator !== 'undefined' ? (navigator.onLine ? 'Trực tuyến' : 'Ngoại tuyến') : 'unknown';

    let visibleAlert = '';
    if (typeof document !== 'undefined') {
      const alertNode = document.querySelector('[role="alert"]');
      const alertText = alertNode?.textContent?.trim();
      if (alertText) visibleAlert = alertText.slice(0, 260);
    }

    const errorsList: string[] = [];
    if (latestAppError && latestAppError.trim()) {
      errorsList.push(`Lỗi hiển thị: ${latestAppError.trim()}`);
    }
    if (visibleAlert && visibleAlert !== latestAppError?.trim()) {
      errorsList.push(`Cảnh báo trên màn hình: ${visibleAlert}`);
    }
    recentRuntimeErrors.forEach((entry) => {
      errorsList.push(`[${entry.timestamp}] ${entry.message}`);
    });

    const errorSummary =
      errorsList.length > 0
        ? errorsList.slice(0, 3).join('\n- ')
        : 'Không ghi nhận lỗi hệ thống nào tại thời điểm hiện tại.';

    return [
      'Tôi đang sử dụng ứng dụng truyền tệp & nhắn tin ClSend và cần hỗ trợ:',
      `- Mục đang mở: ${tabLabels[activeTab] || activeTab}`,
      `- Đường dẫn: ${pageUrl}`,
      `- Môi trường: ${runtimeType} (${isMobile ? 'Giao diện điện thoại' : 'Giao diện máy tính'}, ${viewport})`,
      `- Kết nối mạng: ${onlineState}`,
      `- Ngữ cảnh / Thông báo lỗi gần đây:\n- ${errorSummary}`,
      '',
      'Hãy giải thích nguyên nhân (nếu có lỗi) và hướng dẫn từng bước ngắn gọn, dễ hiểu bằng tiếng Việt để tôi thao tác ngay.',
    ].join('\n');
  }, [activeTab, isMobile, latestAppError]);

  const handleAskAiClick = useCallback(() => {
    const contextText = buildPageContextPayload();
    copyTextToClipboardSync(contextText);
    triggerCopiedToast();
  }, [buildPageContextPayload, triggerCopiedToast]);

  // Hide while a full-screen voice/video call is active
  if (callStatus && callStatus !== 'idle') {
    return null;
  }

  const faqs: FaqItem[] = [
    {
      id: 'fast-send',
      question: pick('Cách gửi file nhanh', 'How to send files fast', '如何快速发送文件'),
      answer: pick(
        'Vào tab Gửi, chọn hoặc kéo thả tệp rồi bấm Gửi. Hệ thống tự động ưu tiên mạng LAN cùng Wi-Fi để đạt tốc độ cao và tự chuyển sang Cloud nếu gửi khác mạng.',
        'Open the Send tab, pick or drop your file, then tap Send. ClSend automatically chooses fast LAN transfer on the same Wi-Fi and falls back to Cloud across networks.',
        '进入“发送”页选择或拖放文件后点击发送。同 Wi-Fi 下会自动优先局域网高速传输，跨网络则自动切换云端。'
      ),
    },
    {
      id: 'install-app',
      question: pick('Cách cài đặt ứng dụng về máy', 'How to install the app', '如何安装应用到设备'),
      answer: pick(
        'Nhấn nút Cài đặt trên thanh công cụ để cài bản PWA chạy độc lập, hoặc chọn tải file cài đặt Windows (.exe) và Android (.apk). Trên iPhone, chọn Chia sẻ → Thêm vào MH chính.',
        'Click the Install icon in the header for standalone PWA, or download the Windows (.exe) / Android (.apk) installer. On iPhone, tap Share → Add to Home Screen.',
        '点击顶部安装图标即可安装独立 PWA，或下载 Windows (.exe) / Android (.apk) 安装包。iPhone 请点击分享 → 添加到主屏幕。'
      ),
    },
    {
      id: 'enable-notifications',
      question: pick('Cách bật thông báo', 'How to enable notifications', '如何开启通知'),
      answer: pick(
        'Mở Cài đặt → Thông báo và âm thanh để bật riêng thông báo truyền tệp, tin nhắn chat hoặc cảnh báo web, đồng thời chỉnh thanh trượt âm lượng theo từng nấc.',
        'Go to Settings → Notifications & Sound to toggle transfer, chat, and alert notifications individually and fine-tune stepped volume sliders.',
        '打开 设置 → 通知与声音，即可分别开关传输、聊天与网页警报通知，并调节分段音量滑块。'
      ),
    },
    {
      id: 'preview-files',
      question: pick('Cách xem video & tệp văn bản', 'How to preview videos & text files', '如何直接预览视频和文本'),
      answer: pick(
        'Nhấn trực tiếp vào tệp video hoặc văn bản (.txt, .md, .json, mã nguồn) trong Kho Cloud hoặc tab Nhận để phát và đọc ngay trên trang mà không cần tải về trước.',
        'Click any video or text file (.txt, .md, .json, code) inside Cloud Drive or the Receive tab to watch or read it inline without downloading first.',
        '在云盘或接收页直接点击视频或文本文件（.txt、.md、.json、代码等），即可在线直接播放和阅读。'
      ),
    },
  ];

  // Sit cleanly beside the bottom-right AI Chat button without overlapping it or mobile nav/FAB
  const positionClass = isMobile
    ? activeTab === 'drive' || activeTab === 'chat'
      ? 'right-[70px] bottom-[calc(138px+env(safe-area-inset-bottom,0px))]'
      : 'right-[70px] bottom-[calc(68px+env(safe-area-inset-bottom,0px))]'
    : 'right-[82px] bottom-5';

  const targetAiHref = aiTarget === 'google' ? 'https://google.com' : 'https://chatgpt.com';

  return (
    <div
      ref={containerRef}
      className={`fixed ${positionClass} z-[960] flex flex-col items-end pointer-events-none`}
    >
      {/* Animated Toast Notification */}
      {toastMounted && (
        <div
          role="status"
          aria-live="polite"
          className={`pointer-events-auto mb-2.5 flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900/95 border border-emerald-500/50 text-emerald-100 text-xs font-medium shadow-xl shadow-black/50 backdrop-blur-md transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            toastVisible
              ? 'opacity-100 translate-y-0 scale-100'
              : 'opacity-0 translate-y-2 scale-95'
          }`}
        >
          <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
          </span>
          <span className="whitespace-nowrap">
            {pick(
              'Đã sao chép ngữ cảnh, hãy dán vào AI!',
              'Context copied, paste it into AI!',
              '已复制上下文，请粘贴到 AI！'
            )}
          </span>
        </div>
      )}

      {/* Animated Popover Panel */}
      {isRendered && (
        <section
          aria-label={pick('Trung tâm trợ giúp nhanh', 'Quick Help Center', '快速帮助中心')}
          className={`pointer-events-auto mb-3 origin-bottom-right w-[calc(100vw-1.75rem)] max-w-[372px] rounded-2xl bg-slate-950/95 border border-slate-800/90 shadow-2xl shadow-black/70 backdrop-blur-xl overflow-hidden transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            isOpen
              ? 'opacity-100 translate-y-0 scale-100'
              : 'opacity-0 translate-y-3 scale-95 pointer-events-none'
          }`}
        >
          {/* Minimal Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800/80">
            <div className="flex items-center gap-2 min-w-0">
              <HelpCircle className="w-4 h-4 text-emerald-400 shrink-0" />
              <h2 className="text-sm font-semibold text-slate-100 truncate">
                {pick('Trợ giúp nhanh', 'Quick Help', '快速帮助')}
              </h2>
            </div>
            <button
              type="button"
              onClick={closePanel}
              aria-label={pick('Đóng trợ giúp', 'Close help', '关闭帮助')}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="max-h-[min(68dvh,460px)] overflow-y-auto px-4 py-3.5 space-y-4">
            {/* Section 1: 1-Tap Quick Guide (FAQ Accordion) */}
            <div>
              <p className="text-[11px] font-medium text-slate-400 mb-1.5">
                {pick('Hướng dẫn nhanh 1 chạm', '1-Tap Quick Guide', '一键快速指南')}
              </p>

              <div className="divide-y divide-slate-800/75 border-t border-b border-slate-800/75">
                {faqs.map((item) => {
                  const expanded = openFaqId === item.id;
                  return (
                    <div key={item.id}>
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() => setOpenFaqId(expanded ? null : item.id)}
                        className="w-full min-h-[44px] py-2.5 flex items-center justify-between gap-3 text-left text-[13px] font-medium text-slate-200 hover:text-emerald-300 transition-colors cursor-pointer"
                      >
                        <span className="leading-snug">{item.question}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                            expanded ? 'rotate-180 text-emerald-400' : ''
                          }`}
                        />
                      </button>
                      <div
                        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                          expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                        }`}
                      >
                        <div className="overflow-hidden">
                          <p className="pb-3 pr-4 text-xs leading-relaxed text-slate-400">
                            {item.answer}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Section 2: Free 1-Tap AI Support */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-medium text-slate-400">
                  {pick('Hỗ trợ qua AI miễn phí (1 chạm)', 'Free AI Support (1-Tap)', '免费 AI 支持（一键）')}
                </p>

                <div
                  role="group"
                  aria-label={pick('Chọn trang AI mở nhanh', 'Choose AI destination', '选择 AI 平台')}
                  className="inline-flex items-center rounded-lg bg-slate-900 border border-slate-800 p-0.5 text-[11px]"
                >
                  <button
                    type="button"
                    onClick={() => setAiTarget('chatgpt')}
                    className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      aiTarget === 'chatgpt'
                        ? 'bg-slate-800 text-emerald-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    ChatGPT
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiTarget('google')}
                    className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      aiTarget === 'google'
                        ? 'bg-slate-800 text-emerald-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Google
                  </button>
                </div>
              </div>

              <a
                href={targetAiHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleAskAiClick}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-semibold text-[13px] flex items-center justify-center gap-2 transition-all duration-150 shadow-lg shadow-emerald-950/30 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>{pick('Hỏi Gemini / ChatGPT', 'Hỏi Gemini / ChatGPT', '询问 Gemini / ChatGPT')}</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-75 shrink-0" />
              </a>

              <p className="text-[11px] leading-snug text-slate-500 text-center">
                {pick(
                  'Tự sao chép ngữ cảnh trang & lỗi gần nhất, chỉ cần dán (Ctrl+V).',
                  'Auto-copies current page context & recent error — just paste (Ctrl+V).',
                  '自动复制当前页面上下文与错误，直接粘贴 (Ctrl+V) 即可。'
                )}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Floating Help Trigger Button */}
      <button
        type="button"
        onClick={togglePanel}
        aria-expanded={isOpen}
        aria-label={pick('Trợ giúp', 'Help', '帮助')}
        className={`pointer-events-auto h-11 ${
          isMobile ? 'w-11 px-0 justify-center' : 'px-4 gap-2'
        } rounded-full bg-slate-900/95 hover:bg-slate-800 border transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] shadow-xl shadow-black/50 backdrop-blur-md flex items-center cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
          isOpen
            ? 'border-emerald-500/70 text-emerald-300'
            : 'border-slate-700/80 hover:border-emerald-500/50 text-slate-100'
        }`}
      >
        {isOpen ? (
          <X className="w-5 h-5 text-emerald-400 shrink-0" />
        ) : (
          <HelpCircle className="w-5 h-5 text-emerald-400 shrink-0" />
        )}
        {!isMobile && (
          <span className="text-xs font-semibold whitespace-nowrap shrink-0">
            {pick('Trợ giúp', 'Help', '帮助')}
          </span>
        )}
      </button>
    </div>
  );
};
