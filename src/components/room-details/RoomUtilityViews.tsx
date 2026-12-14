import React, { useState } from 'react';
import { ChatRoom } from '../types';
import {
  Clock,
  Plus,
  CheckSquare,
  Square,
  Trash2,
  Languages,
  Check,
  Search,
  Camera,
  Eye,
} from 'lucide-react';
import { AVATAR_COLORS } from '../../utils/device';
import { useLanguage, pickLang, getLocaleTag } from '../../context/LanguageContext';
import { compressGroupAvatarImage } from './types';

interface RoomReminderItem {
  id: string;
  text: string;
  dueAt?: string;
  done?: boolean;
}

interface RoomRemindersViewProps {
  roomId: string;
  roomReminders: RoomReminderItem[];
  onAddReminder: (roomId: string, text: string, dueAt?: string) => void;
  onToggleReminder: (roomId: string, reminderId: string) => void;
  onDeleteReminder: (roomId: string, reminderId: string) => void;
}

export const RoomRemindersView: React.FC<RoomRemindersViewProps> = ({
  roomId,
  roomReminders,
  onAddReminder,
  onToggleReminder,
  onDeleteReminder,
}) => {
  const { currentLang } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh: T): T => pickLang(currentLang, vi, en, zh);
  const localeTag = getLocaleTag(currentLang);

  const [newReminderText, setNewReminderText] = useState('');
  const [newReminderDate, setNewReminderDate] = useState('');

  return (
    <div className="p-3.5 space-y-3">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!newReminderText.trim()) return;
          onAddReminder(roomId, newReminderText, newReminderDate || undefined);
          setNewReminderText('');
          setNewReminderDate('');
        }}
        className="space-y-2 pb-3 border-b border-slate-800/80"
      >
        <input
          type="text"
          value={newReminderText}
          onChange={(e) => setNewReminderText(e.target.value)}
          placeholder={pick(
            'Thêm nhắc hẹn mới...',
            'Add a new reminder...',
            '添加新提醒...'
          )}
          className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
        />
        <div className="flex items-center gap-2">
          <input
            type="datetime-local"
            value={newReminderDate}
            onChange={(e) => setNewReminderDate(e.target.value)}
            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-200 focus:outline-none focus:border-emerald-500"
          />
          <button
            type="submit"
            disabled={!newReminderText.trim()}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{pick('Tạo', 'Add', '添加')}</span>
          </button>
        </div>
      </form>

      {roomReminders.length === 0 ? (
        <div className="py-10 text-center text-slate-500 space-y-1.5">
          <Clock className="w-8 h-8 mx-auto text-slate-700" />
          <p className="text-xs font-medium text-slate-400">
            {pick('Chưa có nhắc hẹn nào.', 'No reminders yet.', '暂无提醒事项。')}
          </p>
        </div>
      ) : (
        <div className="space-y-1.5">
          {roomReminders.map((rem) => (
            <div
              key={rem.id}
              className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800/80 flex items-start justify-between gap-2"
            >
              <button
                type="button"
                onClick={() => onToggleReminder(roomId, rem.id)}
                className="flex items-start gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
              >
                {rem.done ? (
                  <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1">
                  <p
                    className={`text-xs font-medium break-words ${
                      rem.done ? 'line-through text-slate-500' : 'text-slate-100'
                    }`}
                  >
                    {rem.text}
                  </p>
                  {rem.dueAt && (
                    <p className="text-[10.5px] text-emerald-400/90 mt-0.5 tabular-nums">
                      {new Date(rem.dueAt).toLocaleString(localeTag)}
                    </p>
                  )}
                </div>
              </button>
              <button
                type="button"
                onClick={() => onDeleteReminder(roomId, rem.id)}
                className="p-1 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer shrink-0"
                title={pick('Xóa nhắc hẹn', 'Delete reminder', '删除提醒')}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface RoomTranslateViewProps {
  roomId: string;
  isRoomTranslationEnabled: boolean;
  effectiveRoomTranslationLang: string;
  activeRoomTranslationLangObj: { flag: string; name: string };
  defaultMessageLangObj: { flag: string; name: string };
  translateSearchQuery: string;
  onSetTranslateSearchQuery: (q: string) => void;
  onSetRoomTranslation: (roomId: string, config: { enabled: boolean; targetLang: any }) => void;
}

export const RoomTranslateView: React.FC<RoomTranslateViewProps> = ({
  roomId,
  isRoomTranslationEnabled,
  effectiveRoomTranslationLang,
  activeRoomTranslationLangObj,
  defaultMessageLangObj,
  translateSearchQuery,
  onSetTranslateSearchQuery,
  onSetRoomTranslation,
}) => {
  const { currentLang, messageLang, languages } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh: T): T => pickLang(currentLang, vi, en, zh);

  return (
    <div className="p-3.5 space-y-3">
      <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
              isRoomTranslationEnabled
                ? 'bg-sky-500/15 border-sky-500/35 text-sky-400'
                : 'bg-slate-800 border-slate-700 text-slate-400'
            }`}
          >
            <Languages className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-white truncate">
              {pick('Tự động dịch tin nhắn', 'Auto-translate messages', '自动翻译消息')}
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              {isRoomTranslationEnabled
                ? `${activeRoomTranslationLangObj.flag} ${activeRoomTranslationLangObj.name}`
                : pick('Đang tắt · Bật để dịch cuộc trò chuyện này', 'Off · Enable to translate this chat', '已关闭 · 开启以翻译此对话')}
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={isRoomTranslationEnabled}
          onClick={() =>
            onSetRoomTranslation(roomId, {
              enabled: !isRoomTranslationEnabled,
              targetLang: effectiveRoomTranslationLang,
            })
          }
          className={`w-10 h-5.5 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
            isRoomTranslationEnabled ? 'bg-emerald-500' : 'bg-slate-700'
          }`}
        >
          <div
            className={`w-4.5 h-4.5 rounded-full bg-white shadow transition-transform ${
              isRoomTranslationEnabled ? 'translate-x-4.5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      <p className="text-[11px] text-slate-400 leading-relaxed px-0.5">
        {isRoomTranslationEnabled
          ? pick(
              'Tin nhắn văn bản sẽ được dịch tự động sang ngôn ngữ bạn chọn (chỉ hiển thị trên thiết bị của bạn).',
              'Text messages will automatically translate into your chosen language (visible only to you).',
              '文本消息将自动翻译为您选择的语言（仅在您的设备上显示）。'
            )
          : pick(
              'Khi tắt, mọi tin nhắn giữ nguyên văn bản gốc. Bật công tắc phía trên để dịch sang ngôn ngữ bên dưới.',
              'When off, all messages stay in their original text. Turn on the switch above to translate.',
              '关闭时所有消息保持原文。开启上方开关即可翻译为下方所选语言。'
            )}
      </p>

      <button
        type="button"
        onClick={() =>
          onSetRoomTranslation(roomId, {
            enabled: isRoomTranslationEnabled,
            targetLang: messageLang,
          })
        }
        className="w-full px-3 py-2 rounded-xl bg-slate-900/70 hover:bg-slate-800/80 border border-slate-800 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
      >
        <div className="min-w-0">
          <div className="text-[11px] font-semibold text-slate-200 truncate">
            {pick('Dùng ngôn ngữ tin nhắn mặc định', 'Use default message language', '使用默认消息语言')}
          </div>
          <div className="text-[11px] text-emerald-400 truncate mt-0.5">
            {defaultMessageLangObj.flag} {defaultMessageLangObj.name}
          </div>
        </div>
        {effectiveRoomTranslationLang === messageLang && (
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
        )}
      </button>

      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={translateSearchQuery}
          onChange={(e) => onSetTranslateSearchQuery(e.target.value)}
          placeholder={pick('Tìm ngôn ngữ...', 'Search languages...', '搜索语言...')}
          className="w-full pl-8 pr-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
        />
      </div>

      <div translate="no" className="notranslate space-y-1">
        {languages
          .filter((lang) => {
            const q = translateSearchQuery.trim().toLowerCase();
            if (!q) return true;
            return (
              lang.name.toLowerCase().includes(q) ||
              lang.label.toLowerCase().includes(q) ||
              lang.code.toLowerCase().includes(q)
            );
          })
          .map((lang) => {
            const isSelected = effectiveRoomTranslationLang === lang.code;
            return (
              <button
                key={`room_tr_${lang.code}`}
                type="button"
                onClick={() =>
                  onSetRoomTranslation(roomId, {
                    enabled: isRoomTranslationEnabled,
                    targetLang: lang.code,
                  })
                }
                className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-sky-500/15 border border-sky-500/40 text-sky-200'
                    : 'bg-slate-900/40 hover:bg-slate-900 border border-transparent text-slate-300 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-base leading-none shrink-0">{lang.flag}</span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{lang.name}</div>
                    <div className="text-[10px] text-slate-400 truncate">{lang.label}</div>
                  </div>
                </div>
                {isSelected && <Check className="w-4 h-4 text-sky-400 shrink-0" />}
              </button>
            );
          })}
      </div>
    </div>
  );
};

interface RoomEditGroupViewProps {
  room: ChatRoom;
  roomName: string;
  onSetRoomName: (val: string) => void;
  roomDesc: string;
  onSetRoomDesc: (val: string) => void;
  selectedColor: string;
  onSetSelectedColor: (val: string) => void;
  customAvatar: string;
  onSetCustomAvatar: (val: string) => void;
  avatarSaveSuccess: boolean;
  onNotifyAvatarSelected: () => void;
  saveSuccess: boolean;
  hasUnsavedChanges: boolean;
  isSaving: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onOpenZoomImage: (img: { url: string; name?: string }) => void;
  onSaveInfo: (e: React.FormEvent) => void;
}

export const RoomEditGroupView: React.FC<RoomEditGroupViewProps> = ({
  room,
  roomName,
  onSetRoomName,
  roomDesc,
  onSetRoomDesc,
  selectedColor,
  onSetSelectedColor,
  customAvatar,
  onSetCustomAvatar,
  avatarSaveSuccess,
  onNotifyAvatarSelected,
  saveSuccess,
  hasUnsavedChanges,
  isSaving,
  fileInputRef,
  onOpenZoomImage,
  onSaveInfo,
}) => {
  const { currentLang } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh: T): T => pickLang(currentLang, vi, en, zh);
  const [isDraggingAvatar, setIsDraggingAvatar] = useState(false);

  return (
    <form onSubmit={onSaveInfo} className="p-3.5 space-y-3.5">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="text-[11px] font-semibold text-slate-300">
            {pick('Ảnh đại diện & Màu nhóm', 'Group Avatar & Color', '群头像与颜色')}
          </label>
          {avatarSaveSuccess && (
            <span className="text-[10px] text-emerald-400 font-semibold flex items-center gap-1">
              <Check className="w-3 h-3" /> {pick('Đã chọn', 'Selected', '已选择')}
            </span>
          )}
        </div>

        <div
          className={`flex items-center gap-3 p-2.5 rounded-xl bg-slate-900/70 border transition-all ${
            isDraggingAvatar
              ? 'border-emerald-500 ring-2 ring-emerald-500/30 bg-emerald-500/5'
              : 'border-slate-800'
          }`}
          onDragEnter={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDraggingAvatar(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = 'copy';
            if (!isDraggingAvatar) setIsDraggingAvatar(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setIsDraggingAvatar(false);
            }
          }}
          onDrop={async (e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDraggingAvatar(false);
            const files = e.dataTransfer.files;
            if (files && files.length > 0 && files[0].type.startsWith('image/')) {
              const compressed = await compressGroupAvatarImage(files[0]);
              onSetCustomAvatar(compressed);
              onNotifyAvatarSelected();
            }
          }}
        >
          <div
            className="w-12 h-12 rounded-xl flex items-center justify-center text-white font-bold text-base shrink-0 border border-white/10 overflow-hidden relative group cursor-pointer"
            style={{ backgroundColor: selectedColor }}
            onClick={() => {
              if (customAvatar) {
                onOpenZoomImage({ url: customAvatar, name: roomName });
              } else {
                fileInputRef.current?.click();
              }
            }}
          >
            {customAvatar ? (
              <img src={customAvatar} alt="Room" className="w-full h-full object-cover" />
            ) : (
              <span>{(roomName || room.name || 'R').charAt(0).toUpperCase()}</span>
            )}
            <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
              <Eye className="w-4 h-4 text-white" />
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-[11px] font-semibold text-emerald-300 border border-emerald-500/40 flex items-center gap-1 cursor-pointer"
              >
                <Camera className="w-3 h-3" />
                <span>{customAvatar ? pick('Đổi ảnh', 'Change', '更换') : pick('Tải ảnh', 'Upload', '上传')}</span>
              </button>
              {customAvatar && (
                <button
                  type="button"
                  onClick={() => onSetCustomAvatar('')}
                  className="px-2 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-[11px] cursor-pointer"
                >
                  {pick('Xóa', 'Remove', '删除')}
                </button>
              )}
            </div>
            <div className="flex items-center gap-1 flex-wrap">
              {AVATAR_COLORS.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => onSetSelectedColor(col)}
                  className={`w-4.5 h-4.5 rounded-full transition-transform cursor-pointer ${
                    selectedColor === col
                      ? 'scale-110 ring-2 ring-white'
                      : 'hover:scale-105 opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: col }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-1">
        <label className="block text-[11px] font-semibold text-slate-300">
          {pick('Tên nhóm', 'Group Name', '群聊名称')}
        </label>
        <input
          type="text"
          required
          value={roomName}
          onChange={(e) => onSetRoomName(e.target.value)}
          placeholder={pick('Nhập tên phòng...', 'Enter room name...', '输入房间名称...')}
          className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:border-emerald-500"
        />
      </div>

      <div className="space-y-1">
        <label className="block text-[11px] font-semibold text-slate-300">
          {pick('Mô tả nhóm', 'Group Description', '群简介')}
        </label>
        <input
          type="text"
          value={roomDesc}
          onChange={(e) => onSetRoomDesc(e.target.value)}
          placeholder={pick(
            'Mô tả mục đích nhóm chat...',
            'Describe the purpose of this chat group...',
            '描述此群聊的用途...'
          )}
          className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:border-emerald-500"
        />
      </div>

      <div className="flex items-center justify-between pt-1">
        {saveSuccess ? (
          <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
            <Check className="w-3.5 h-3.5" /> {pick('Đã lưu thay đổi', 'Saved', '已保存')}
          </span>
        ) : hasUnsavedChanges ? (
          <span className="text-[11px] text-amber-400">
            {pick('Chưa lưu', 'Unsaved', '未保存')}
          </span>
        ) : (
          <span />
        )}
        <button
          type="submit"
          disabled={isSaving}
          className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-xs cursor-pointer"
        >
          {isSaving ? pick('Đang lưu...', 'Saving...', '保存中...') : pick('Lưu thay đổi', 'Save Changes', '保存更改')}
        </button>
      </div>
    </form>
  );
};
