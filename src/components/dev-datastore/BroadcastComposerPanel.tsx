import React from 'react';
import { Megaphone, CheckCircle2, Send } from 'lucide-react';

interface BroadcastComposerPanelProps {
  broadcastType: 'emergency' | 'maintenance' | 'news';
  onSetBroadcastType: (type: 'emergency' | 'maintenance' | 'news') => void;
  broadcastTitle: string;
  onSetBroadcastTitle: (title: string) => void;
  broadcastMsg: string;
  onSetBroadcastMsg: (msg: string) => void;
  broadcastStatus: string | null;
  onSendBroadcast: () => void;
}

export const BroadcastComposerPanel: React.FC<BroadcastComposerPanelProps> = ({
  broadcastType,
  onSetBroadcastType,
  broadcastTitle,
  onSetBroadcastTitle,
  broadcastMsg,
  onSetBroadcastMsg,
  broadcastStatus,
  onSendBroadcast,
}) => {
  return (
    <div className="flex-1 flex flex-col p-4 sm:p-6 max-w-3xl mx-auto w-full space-y-4 overflow-y-auto">
      <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 text-xs text-indigo-300 flex items-center gap-3">
        <Megaphone className="w-6 h-6 text-indigo-400 shrink-0" />
        <div>
          <strong className="text-white text-sm block">📢 Soạn Tin Thông Báo Toàn Máy Chủ:</strong>
          <span>Đẩy tin nhắn thông báo tức thì lên màn hình của tất cả các máy khách đang kết nối đến hệ thống.</span>
        </div>
      </div>

      <div className="bg-slate-900/60 border border-slate-800 rounded-3xl p-5 space-y-4 shadow-xl">
        <div>
          <label className="text-xs font-semibold text-slate-300 block mb-1.5">Loại thông báo:</label>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onSetBroadcastType('emergency')}
              className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                broadcastType === 'emergency' ? 'bg-rose-500/20 text-rose-300 border-rose-500/50 shadow-sm' : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
            >
              🚨 Khẩn cấp
            </button>
            <button
              type="button"
              onClick={() => onSetBroadcastType('maintenance')}
              className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                broadcastType === 'maintenance' ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-sm' : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
            >
              ⚠️ Bảo trì
            </button>
            <button
              type="button"
              onClick={() => onSetBroadcastType('news')}
              className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                broadcastType === 'news' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-sm' : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
            >
              📢 Tin tức
            </button>
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-300 block mb-1.5">Tiêu đề thông báo:</label>
          <input
            type="text"
            placeholder="VD: Cập nhật hệ thống hoặc Cảnh báo bảo mật..."
            value={broadcastTitle}
            onChange={(e) => onSetBroadcastTitle(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs sm:text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-300 block mb-1.5">Nội dung chi tiết thông điệp:</label>
          <textarea
            rows={5}
            placeholder="Nhập nội dung cần thông báo đến toàn bộ người dùng và thiết bị..."
            value={broadcastMsg}
            onChange={(e) => onSetBroadcastMsg(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs sm:text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500 resize-none"
          />
        </div>

        {broadcastStatus && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{broadcastStatus}</span>
          </div>
        )}

        <button
          type="button"
          onClick={onSendBroadcast}
          disabled={!broadcastTitle.trim() || !broadcastMsg.trim()}
          className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-xs sm:text-sm transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-950/50 active:scale-95"
        >
          <Send className="w-4 h-4" />
          <span>Phát Thông Báo Toàn Máy Chủ Ngay</span>
        </button>
      </div>
    </div>
  );
};
