import React from 'react';
import {
  Check,
  CheckCheck,
  Copy,
  Download,
  MessageSquare,
  MessageSquareText,
  ShieldAlert,
  X,
} from 'lucide-react';
import { doc, updateDoc } from '../../supabase/firestoreCompat';
import { db } from '../../supabase/config';
import { formatFileSize } from '../../utils/device';
import { renderClickableText } from '../../utils/textFormat';
import { useAnimatedValue } from '../AnimatedPresence';

export interface IncomingTransferNotice {
  id: string;
  senderName: string;
  senderDevice: string;
  fileName?: string;
  fileSize?: number;
  textContent?: string;
}

export interface ChatNotificationBanner {
  id: string;
  senderName: string;
  text: string;
}

export interface AppToastState {
  id: string;
  text: string;
  type: 'success' | 'error' | 'info';
}

interface FloatingNotificationDockProps {
  compactMobile: boolean;
  activeTab: 'send' | 'receive' | 'chat' | 'drive';
  activeToast: AppToastState | null;
  chatNotification: ChatNotificationBanner | null;
  incomingTransferNotice: IncomingTransferNotice | null;
  copiedNoticeText: boolean;
  onCopyNoticeText: (text: string) => void;
  onDismissToast: () => void;
  onDismissChatNotification: () => void;
  onDismissTransferNotice: () => void;
  onNavigateToTab: (tab: 'send' | 'receive' | 'chat' | 'drive') => void;
  pick: (vi: string, en: string, zh?: string) => string;
}

export const FloatingNotificationDock: React.FC<FloatingNotificationDockProps> = ({
  compactMobile,
  activeTab,
  activeToast,
  chatNotification,
  incomingTransferNotice,
  copiedNoticeText,
  onCopyNoticeText,
  onDismissToast,
  onDismissChatNotification,
  onDismissTransferNotice,
  onNavigateToTab,
  pick,
}) => {
  const rawChat = chatNotification && activeTab !== 'chat' ? chatNotification : null;
  const rawTransfer = incomingTransferNotice && activeTab !== 'receive' ? incomingTransferNotice : null;

  const toastAnim = useAnimatedValue(activeToast, 175);
  const chatAnim = useAnimatedValue(rawChat, 175);
  const transferAnim = useAnimatedValue(rawTransfer, 175);

  const visibleToast = toastAnim.renderedValue;
  const visibleChat = chatAnim.renderedValue;
  const visibleTransfer = transferAnim.renderedValue;

  if (!visibleToast && !visibleChat && !visibleTransfer) return null;

  const enterToastCls = compactMobile ? 'clsend-toast-top-enter' : 'clsend-toast-enter';
  const exitToastCls = compactMobile ? 'clsend-toast-top-exit' : 'clsend-toast-exit';

  const toastNode = visibleToast && (
    <div
      className={
        compactMobile
          ? `pointer-events-auto flex items-center gap-3 px-3.5 py-2.5 rounded-2xl border backdrop-blur-xl shadow-2xl ${toastAnim.isClosing ? exitToastCls : enterToastCls} ${
              visibleToast.type === 'error'
                ? 'bg-rose-950/95 border-rose-500/50 text-rose-100'
                : visibleToast.type === 'info'
                ? 'bg-slate-900/95 border-sky-500/50 text-sky-100'
                : 'bg-slate-900/95 border-emerald-500/50 text-emerald-100'
            }`
          : `pointer-events-auto shadow-2xl rounded-2xl px-4 py-3 flex items-center gap-3 backdrop-blur-xl border ${toastAnim.isClosing ? exitToastCls : enterToastCls} ${
              visibleToast.type === 'error'
                ? 'bg-[#180a10]/95 border-rose-500/60 text-rose-100 shadow-rose-950/60'
                : visibleToast.type === 'info'
                ? 'bg-[#0a1424]/95 border-sky-500/60 text-sky-100 shadow-sky-950/60'
                : 'bg-[#08121a]/95 border-emerald-500/60 text-emerald-100 shadow-emerald-950/60'
            }`
      }
    >
      <div
        className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${
          visibleToast.type === 'error'
            ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
            : visibleToast.type === 'info'
            ? 'bg-sky-500/15 border-sky-500/30 text-sky-400'
            : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
        }`}
      >
        {visibleToast.type === 'error' ? (
          <ShieldAlert className="w-4 h-4" />
        ) : (
          <Check className="w-4 h-4 stroke-[2.5]" />
        )}
      </div>
      <p className={`${compactMobile ? 'text-xs' : 'text-xs sm:text-sm'} font-semibold truncate flex-1 leading-snug`}>
        {visibleToast.text}
      </p>
      <button
        type="button"
        onClick={onDismissToast}
        className="text-slate-400 hover:text-white transition-colors p-1 rounded-lg hover:bg-slate-800/60 cursor-pointer shrink-0"
        title={pick('Đóng thông báo', 'Close notification', '关闭通知')}
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );

  const chatCard = visibleChat && (
    <div
      className={`pointer-events-auto w-full bg-slate-900/95 border border-emerald-500/50 rounded-2xl shadow-2xl backdrop-blur-xl flex items-start gap-3 ${
        compactMobile ? 'p-3' : 'p-3.5'
      } ${chatAnim.isClosing ? exitToastCls : enterToastCls}`}
    >
      <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
        <MessageSquare className="w-4 h-4 sm:w-5 sm:h-5 animate-bounce" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-emerald-300 truncate">
            {pick('{name} vừa nhắn:', '{name} sent a message:', '{name} 发来消息：').replace('{name}', visibleChat.senderName)}
          </span>
          <button
            type="button"
            onClick={onDismissChatNotification}
            className="text-slate-400 hover:text-white p-0.5 rounded-lg cursor-pointer shrink-0"
            title={pick('Đóng thông báo', 'Close notification', '关闭通知')}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <p className="text-xs text-slate-200 truncate mt-0.5 font-medium">
          {visibleChat.text}
        </p>
        <button
          type="button"
          onClick={() => {
            onNavigateToTab('chat');
            onDismissChatNotification();
          }}
          className="mt-1.5 text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
        >
          <span>{pick('Mở phòng chat xem ngay →', 'Open chat room now →', '立即打开聊天室 →')}</span>
        </button>
      </div>
    </div>
  );

  const transferCard = visibleTransfer && (
    <div
      className={`pointer-events-auto w-full bg-slate-900/95 border-2 border-emerald-500/70 rounded-2xl shadow-2xl shadow-emerald-950/50 backdrop-blur-xl flex flex-col gap-2.5 ${
        compactMobile ? 'p-3' : 'p-4'
      } ${transferAnim.isClosing ? exitToastCls : enterToastCls}`}
    >
      <div className="flex items-start gap-2.5 sm:gap-3">
        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/40">
          {visibleTransfer.textContent ? (
            <MessageSquareText className="w-4 h-4 sm:w-5 sm:h-5 animate-pulse text-emerald-300" />
          ) : (
            <Download className="w-4 h-4 sm:w-5 sm:h-5 animate-bounce" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-xs font-bold text-white truncate">
                {visibleTransfer.senderName}
              </span>
              <span className="text-[10px] text-slate-400 truncate">
                ({visibleTransfer.senderDevice})
              </span>
            </div>
            <button
              type="button"
              onClick={onDismissTransferNotice}
              className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer shrink-0"
              title={pick('Đóng thông báo', 'Close notification', '关闭通知')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2 mt-0.5">
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              {visibleTransfer.textContent
                ? pick('Tin nhắn từ tab Gửi', 'Message from Send tab', '来自发送页的消息')
                : pick('Tệp tin từ tab Gửi', 'File from Send tab', '来自发送页的文件')}
            </span>
          </div>
        </div>
      </div>

      {visibleTransfer.textContent && (
        <div
          className={`p-2.5 sm:p-3 rounded-xl bg-slate-950/90 border border-slate-800 text-xs sm:text-sm text-slate-100 whitespace-pre-wrap break-words leading-relaxed overflow-y-auto scrollbar-thin select-text ${
            compactMobile ? 'max-h-20' : 'max-h-36'
          }`}
        >
          {renderClickableText(
            visibleTransfer.textContent,
            false,
            'text-emerald-400 underline font-semibold hover:text-emerald-300 inline-flex items-center gap-1'
          )}
        </div>
      )}

      {visibleTransfer.fileName && (
        <div className="p-2 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-200 truncate flex items-center justify-between gap-2">
          <span className="font-semibold text-white truncate">{visibleTransfer.fileName}</span>
          {visibleTransfer.fileSize && (
            <span className="text-[11px] text-slate-400 shrink-0 font-mono tabular-nums">
              {formatFileSize(visibleTransfer.fileSize)}
            </span>
          )}
        </div>
      )}

      <div className="flex items-center gap-1.5 sm:gap-2 pt-0.5">
        {visibleTransfer.textContent && (
          <button
            type="button"
            onClick={() => {
              if (visibleTransfer.textContent) {
                onCopyNoticeText(visibleTransfer.textContent);
              }
            }}
            className="py-1.5 sm:py-2 px-2.5 sm:px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-95 cursor-pointer"
            title={pick('Sao chép toàn bộ nội dung tin nhắn vào bộ nhớ tạm', 'Copy full message content to clipboard', '复制全部消息内容到剪贴板')}
          >
            {copiedNoticeText ? (
              <>
                <CheckCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-300">{pick('Đã chép!', 'Copied!', '已复制！')}</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-400" />
                <span>{pick('Sao chép', 'Copy', '复制')}</span>
              </>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={async () => {
            try {
              await updateDoc(doc(db, 'transfers', visibleTransfer.id), { status: 'completed' });
            } catch (e) {
              console.warn('Mark read error:', e);
            }
            onDismissTransferNotice();
          }}
          className="py-1.5 sm:py-2 px-2.5 sm:px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-95 cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
          <span>{visibleTransfer.textContent ? pick('Đã xem', 'Mark seen', '已查看') : pick('Nhận tệp', 'Receive file', '接收文件')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onNavigateToTab('receive');
            onDismissTransferNotice();
          }}
          className="flex-1 py-1.5 sm:py-2 px-2.5 sm:px-3 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white border border-slate-700 text-xs font-medium text-center transition-all cursor-pointer truncate"
        >
          {pick('Xem trong tab Nhận →', 'View in Receive tab →', '在接收页查看 →')}
        </button>
      </div>
    </div>
  );

  if (compactMobile) {
    return (
      <div
        className="fixed top-2 left-2.5 right-2.5 z-[999999] flex flex-col gap-2 pointer-events-none max-w-md mx-auto"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        {toastNode}
        {chatCard}
        {transferCard}
      </div>
    );
  }

  return (
    <div className="fixed bottom-20 md:bottom-5 left-4 sm:left-6 z-[999999] flex flex-col gap-3 w-[calc(100vw-2rem)] max-w-sm sm:max-w-md pointer-events-none">
      {chatCard}
      {transferCard}
      {toastNode}
    </div>
  );
};
