import React from 'react';
import {
  ChevronLeft,
  Lock,
  Globe,
  Trash2,
  Users,
  FileText,
  AlertTriangle,
  Image as ImageIcon,
  MessageSquare,
  Crown,
  Maximize2,
  Download,
  Paperclip,
  Camera,
  Send,
  ChevronRight,
  Search,
  X,
} from 'lucide-react';
import { ChatAttachment, ChatMessage } from '../types';
import { formatFileSize } from '../../utils/device';
import { isDevUser } from '../../utils/devModeration';
import { unwrapSecureBase64Message } from '../../utils/base64Security';
import {
  DEFAULT_GLOBAL_LOUNGE_AVATAR,
  RoomInspectorImage,
  RoomInspectorUser,
  formatMessageTime,
} from './types';

interface RoomInspectorPanelProps {
  selectedRoom: any;
  roomDetailsTab: 'chat' | 'users' | 'messages' | 'images';
  onSetRoomDetailsTab: (tab: 'chat' | 'users' | 'messages' | 'images') => void;
  auditFilter: 'all' | 'deleted' | 'warned';
  onSetAuditFilter: (filter: 'all' | 'deleted' | 'warned') => void;
  roomMsgSearchQuery: string;
  onSetRoomMsgSearchQuery: (q: string) => void;
  roomMessages: ChatMessage[];
  filteredRoomMessages: ChatMessage[];
  roomMessagesDeletedCount: number;
  roomMessagesWarnedCount: number;
  roomUsersList: RoomInspectorUser[];
  roomImagesList: RoomInspectorImage[];
  evaluatedUsers: any[];
  messagesScrollRef: React.RefObject<HTMLDivElement | null>;
  devFileInputRef: React.RefObject<HTMLInputElement | null>;
  devImageInputRef: React.RefObject<HTMLInputElement | null>;
  devAttachments: ChatAttachment[];
  onSetDevAttachments: (atts: ChatAttachment[]) => void;
  devInputText: string;
  onSetDevInputText: (val: string) => void;
  isSendingDevMessage: boolean;
  onBack: () => void;
  onDeleteRoom: (roomId: string) => void;
  onDeleteRoomMessage: (msgId: string) => void;
  onNavigateToUser: (targetUid: string, userData?: any) => void;
  onSetPreviewImage: (url: string) => void;
  onDevFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveDevAttachment: (index: number) => void;
  onSendDevMessage: (e?: React.FormEvent) => void;
}

export const RoomInspectorPanel: React.FC<RoomInspectorPanelProps> = ({
  selectedRoom,
  roomDetailsTab,
  onSetRoomDetailsTab,
  auditFilter,
  onSetAuditFilter,
  roomMsgSearchQuery,
  onSetRoomMsgSearchQuery,
  roomMessages,
  filteredRoomMessages,
  roomMessagesDeletedCount,
  roomMessagesWarnedCount,
  roomUsersList,
  roomImagesList,
  evaluatedUsers,
  messagesScrollRef,
  devFileInputRef,
  devImageInputRef,
  devAttachments,
  onSetDevAttachments,
  devInputText,
  onSetDevInputText,
  isSendingDevMessage,
  onBack,
  onDeleteRoom,
  onDeleteRoomMessage,
  onNavigateToUser,
  onSetPreviewImage,
  onDevFileSelect,
  onRemoveDevAttachment,
  onSendDevMessage,
}) => {
  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      {/* Header của phòng chat trong DataStore */}
      <div className="flex flex-col gap-2 pb-2.5 border-b border-slate-800/80 shrink-0 bg-slate-900/40 p-2.5 rounded-2xl mb-2">
        <div className="flex items-center justify-between gap-3 w-full min-w-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={onBack}
              className="p-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white transition-all active:scale-95 shrink-0 border border-slate-700/70 shadow-sm"
              title="Quay lại danh sách phòng"
            >
              <ChevronLeft className="w-4 h-4 text-emerald-400" />
            </button>

            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs text-white shrink-0 shadow-sm relative border border-white/10 overflow-hidden"
                style={{ backgroundColor: selectedRoom.avatarColor || '#10b981' }}
              >
                {selectedRoom.avatar ? (
                  <img src={selectedRoom.avatar} alt={selectedRoom.name} className="w-full h-full object-cover" />
                ) : selectedRoom.id === 'public-relay-lounge' ? (
                  <img src={DEFAULT_GLOBAL_LOUNGE_AVATAR} alt="ClSend Thông báo" className="w-full h-full object-cover" />
                ) : (
                  <span>{(selectedRoom.name || 'P').charAt(0).toUpperCase()}</span>
                )}
                <span
                  className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full flex items-center justify-center border border-slate-900 ${
                    selectedRoom.isPrivate ? 'bg-purple-600 text-white' : 'bg-emerald-600 text-white'
                  }`}
                >
                  {selectedRoom.isPrivate ? <Lock className="w-2 h-2" /> : <Globe className="w-2 h-2" />}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-sm text-slate-100 truncate">
                    {selectedRoom.name}
                  </span>
                  <span
                    className={`text-[10px] font-mono font-medium px-2 py-0.5 rounded-md border shrink-0 ${
                      selectedRoom.isPrivate
                        ? 'bg-purple-500/10 text-purple-300 border-purple-500/20'
                        : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20'
                    }`}
                  >
                    {selectedRoom.isPrivate ? 'Private' : 'Public'}
                  </span>
                  {selectedRoom.violationSeverity === 'light' && (
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                      🟢 Vi phạm: Nhẹ
                    </span>
                  )}
                  {selectedRoom.violationSeverity === 'medium' && (
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/20">
                      🟡 Vi phạm: Bình Thường
                    </span>
                  )}
                  {selectedRoom.violationSeverity === 'heavy' && (
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-300 border border-rose-500/20">
                      🟠 Vi phạm: Nặng
                    </span>
                  )}
                  {selectedRoom.violationSeverity === 'critical' && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-red-600/20 text-red-300 border border-red-500/40 animate-pulse">
                      🔴 Vi phạm: Hết Cứu
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-400 font-mono mt-0.5 truncate flex items-center gap-2">
                  <span>
                    Mã: <strong className="text-emerald-400">#{selectedRoom.code}</strong>
                  </span>
                  <span className="text-slate-600">•</span>
                  <span>Tạo bởi: {selectedRoom.createdByName || 'Hệ thống'}</span>
                  {selectedRoom.violationReason && (
                    <>
                      <span className="text-slate-600">•</span>
                      <span className="text-amber-400">{selectedRoom.violationReason}</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[11px] font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>Live Console</span>
            </div>

            {selectedRoom.id !== 'public-relay-lounge' && (
              <button
                type="button"
                onClick={() => onDeleteRoom(selectedRoom.id)}
                className="px-2.5 py-1.5 rounded-xl bg-rose-600/15 hover:bg-rose-600/25 text-rose-300 border border-rose-500/30 text-xs font-semibold transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
                title="Xóa vĩnh viễn phòng này"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                <span className="hidden sm:inline">Xóa Phòng</span>
              </button>
            )}
          </div>
        </div>

        {/* HÀNG 2: THANH SEGMENTED CONTROL */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-950/70 border border-slate-800/80 overflow-x-auto scrollbar-none">
          <button
            type="button"
            onClick={() => onSetRoomDetailsTab('chat')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 whitespace-nowrap ${
              roomDetailsTab === 'chat'
                ? 'bg-slate-800 text-emerald-400 border border-emerald-500/30 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>Live Chat</span>
          </button>

          <button
            type="button"
            onClick={() => onSetRoomDetailsTab('users')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 whitespace-nowrap ${
              roomDetailsTab === 'users'
                ? 'bg-slate-800 text-emerald-400 border border-emerald-500/30 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Thành Viên</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 border border-slate-700/60 font-mono text-slate-300">
              {roomUsersList.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSetRoomDetailsTab('messages');
              onSetAuditFilter('all');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 whitespace-nowrap ${
              roomDetailsTab === 'messages' && auditFilter === 'all'
                ? 'bg-slate-800 text-emerald-400 border border-emerald-500/30 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
            title="Xem toàn bộ tổng số tin nhắn lưu trữ kiểm toán"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Tin Nhắn</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 border border-slate-700/60 font-mono text-slate-300">
              {roomMessages.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSetRoomDetailsTab('messages');
              onSetAuditFilter('deleted');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 whitespace-nowrap ${
              roomDetailsTab === 'messages' && auditFilter === 'deleted'
                ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30 shadow-sm'
                : 'text-slate-400 hover:text-amber-300 hover:bg-slate-900'
            }`}
            title="Xem danh sách tin nhắn mà Client đã xóa"
          >
            <Trash2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Đã Xóa</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 border border-amber-500/30 font-mono text-amber-300">
              {roomMessagesDeletedCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSetRoomDetailsTab('messages');
              onSetAuditFilter('warned');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 whitespace-nowrap ${
              roomDetailsTab === 'messages' && auditFilter === 'warned'
                ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30 shadow-sm'
                : 'text-slate-400 hover:text-rose-300 hover:bg-slate-900'
            }`}
            title="Xem danh sách tin nhắn bị cảnh cáo vi phạm"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
            <span>Cảnh Báo</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-rose-500/20 border border-rose-500/30 font-mono text-rose-300">
              {roomMessagesWarnedCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSetRoomDetailsTab('images')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 whitespace-nowrap ${
              roomDetailsTab === 'images'
                ? 'bg-slate-800 text-emerald-400 border border-emerald-500/30 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Hình Ảnh</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 border border-slate-700/60 font-mono text-slate-300">
              {roomImagesList.length}
            </span>
          </button>
        </div>
      </div>

      {/* TAB 1: LIVE CHAT */}
      {roomDetailsTab === 'chat' && (
        <>
          <div
            ref={messagesScrollRef}
            className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3.5 scrollbar-thin scrollbar-thumb-slate-800"
          >
            {roomMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 border-2 border-dashed border-slate-800/80 rounded-2xl bg-slate-900/20 text-slate-400">
                <MessageSquare className="w-10 h-10 text-slate-600 mb-2" />
                <p className="text-xs sm:text-sm font-semibold text-slate-300">Chưa có tin nhắn nào trong phòng này.</p>
                <p className="text-[11px] text-slate-500 mt-1 max-w-sm">
                  Bạn có thể gửi tin nhắn đầu tiên bên dưới với tư cách DEV (Không cần nhập mã PIN để vào phòng).
                </p>
              </div>
            ) : (
              roomMessages.map((msg) => {
                const isDevMsg = msg.isDevMessage || isDevUser(msg.senderEmail) || (msg.senderName && msg.senderName.includes('DEV'));
                const isWarned = !!(msg.hasProfanity || msg.hasWarning || msg.isReported);
                const isDeleted = !!(msg.deletedBySender || msg.isDeletedBySender);

                return (
                  <div
                    key={msg.id}
                    className={`chat-bubble-item flex flex-col ${isDevMsg ? 'items-end' : 'items-start'} group w-full`}
                  >
                    {isDevMsg ? (
                      <div className="flex items-center gap-1.5 mb-1 px-1 text-[11px] text-slate-400 justify-end flex-wrap">
                        <div className="w-4 h-4 rounded-md bg-gradient-to-br from-amber-400 to-emerald-500 p-0.5 flex items-center justify-center shadow-sm">
                          <Crown className="w-2.5 h-2.5 text-slate-950 fill-slate-950" />
                        </div>
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            onNavigateToUser(msg.senderId, { displayName: msg.senderName, email: msg.senderEmail, deviceName: msg.senderDevice });
                          }}
                          className="font-extrabold text-xs bg-gradient-to-r from-amber-300 via-emerald-300 to-teal-300 bg-clip-text text-transparent truncate cursor-pointer hover:underline"
                        >
                          {msg.senderName}
                        </span>
                        <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm flex items-center gap-0.5">
                          👑 DEV CHÍNH CHỦ
                        </span>
                        {msg.senderDevice && (
                          <>
                            <span>•</span>
                            <span className="text-slate-500 font-mono truncate max-w-[140px]">{msg.senderDevice}</span>
                          </>
                        )}
                        <span>•</span>
                        <span className="text-slate-500 font-mono">
                          {formatMessageTime(msg.createdAt, msg.timestamp)}
                        </span>

                        {isWarned && (
                          <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 flex items-center gap-1 shrink-0 font-bold ml-1">
                            <AlertTriangle className="w-2.5 h-2.5 text-rose-400" />
                            <span>Cảnh cáo</span>
                          </span>
                        )}

                        {isDeleted && (
                          <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1 shrink-0 font-bold ml-1">
                            <Trash2 className="w-2.5 h-2.5 text-amber-400" />
                            <span>Client đã xóa</span>
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 mb-1 px-1 text-[11px] text-slate-400 flex-wrap">
                        {(() => {
                          const matchedSender = evaluatedUsers.find(
                            (eu) => eu.uid === msg.senderId || (msg.senderEmail && eu.email?.toLowerCase() === msg.senderEmail.toLowerCase())
                          );
                          const resolvedAvatar = msg.senderAvatar || matchedSender?.customAvatarUrl || matchedSender?.avatarUrl || matchedSender?.photoURL;
                          const resolvedColor = msg.senderAvatarColor || matchedSender?.avatarColor || '#334155';
                          return (
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                onNavigateToUser(msg.senderId, { displayName: msg.senderName, email: msg.senderEmail, deviceName: msg.senderDevice });
                              }}
                              className="w-5 h-5 rounded-full border border-slate-700 flex items-center justify-center text-[9px] text-white font-bold shrink-0 cursor-pointer hover:ring-2 hover:ring-emerald-400 overflow-hidden"
                              style={{ backgroundColor: resolvedColor }}
                              title="Nhấp để chuyển sang xem người dùng này"
                            >
                              {resolvedAvatar ? (
                                <img src={resolvedAvatar} alt={msg.senderName} className="w-full h-full object-cover" />
                              ) : (
                                msg.senderName?.charAt(0).toUpperCase() || 'U'
                              )}
                            </div>
                          );
                        })()}
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            onNavigateToUser(msg.senderId, { displayName: msg.senderName, email: msg.senderEmail, deviceName: msg.senderDevice });
                          }}
                          className="font-semibold text-slate-200 cursor-pointer hover:underline hover:text-emerald-400 transition-colors"
                        >
                          {msg.senderName}
                        </span>
                        {msg.senderDevice && (
                          <>
                            <span>•</span>
                            <span className="text-slate-500 font-mono truncate max-w-[140px]">{msg.senderDevice}</span>
                          </>
                        )}
                        <span>•</span>
                        <span className="text-slate-500 font-mono">
                          {formatMessageTime(msg.createdAt, msg.timestamp)}
                        </span>

                        {isWarned && (
                          <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 flex items-center gap-1 shrink-0 font-bold ml-1">
                            <AlertTriangle className="w-2.5 h-2.5 text-rose-400" />
                            <span>Cảnh cáo vi phạm</span>
                          </span>
                        )}

                        {isDeleted && (
                          <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1 shrink-0 font-bold ml-1">
                            <Trash2 className="w-2.5 h-2.5 text-amber-400" />
                            <span>Client đã xóa</span>
                          </span>
                        )}
                      </div>
                    )}

                    <div
                      className={`max-w-[85%] sm:max-w-md md:max-w-xl rounded-2xl px-4 py-2.5 space-y-1.5 shadow-sm text-xs sm:text-[13px] leading-relaxed break-words whitespace-pre-wrap ${
                        isDevMsg
                          ? 'rounded-tr-sm bg-gradient-to-r from-emerald-950/90 via-slate-900 to-amber-950/50 border-2 border-amber-400/70 shadow-lg shadow-amber-500/10 ring-1 ring-emerald-500/40 text-white'
                          : isWarned
                          ? 'rounded-tl-sm bg-rose-950/30 border-2 border-rose-500 shadow-md shadow-rose-950/40 ring-1 ring-rose-500/50 text-rose-100'
                          : isDeleted
                          ? 'rounded-tl-sm bg-slate-850 text-slate-200 border border-amber-500/40 shadow-sm'
                          : 'rounded-tl-sm bg-slate-800 text-slate-100 border border-slate-700/60 shadow-sm'
                      }`}
                    >
                      {isDevMsg && (
                        <div className="flex items-center gap-1.5 pb-1 border-b border-amber-500/20 text-[10px] text-amber-300 font-semibold">
                          <Crown className="w-3 h-3 text-amber-400 fill-amber-400" />
                          <span>Thông điệp từ Nhà Phát Triển (DEV)</span>
                        </div>
                      )}

                      <div className="select-text font-normal">
                        {unwrapSecureBase64Message(msg.rawText || msg.text || '')}
                      </div>

                      {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {msg.attachments.map((att, idx) => {
                            const imgSrc = att.data || att.url;
                            const isImg = att.type?.startsWith('image/') || (att.data && att.data.startsWith('data:image')) || (att.url && att.url.includes('/view/'));
                            return isImg && imgSrc ? (
                              <div
                                key={idx}
                                onClick={() => onSetPreviewImage(att.url || att.data)}
                                className="group relative rounded-xl overflow-hidden border border-slate-700/80 cursor-pointer hover:border-emerald-500/60 transition-all shadow-md bg-slate-950"
                              >
                                <img
                                  src={imgSrc}
                                  alt={att.name || 'Ảnh đính kèm'}
                                  className="w-24 h-24 sm:w-28 sm:h-28 object-cover group-hover:scale-105 transition-transform"
                                />
                                <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                  <Maximize2 className="w-3.5 h-3.5 text-white" />
                                </div>
                                <div className="absolute bottom-0 inset-x-0 bg-slate-950/85 px-1 py-0.5 text-[8px] text-slate-300 font-mono truncate">
                                  {att.name}
                                </div>
                              </div>
                            ) : (
                              <a
                                key={idx}
                                href={att.url || att.data}
                                download={att.name}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-700/80 text-xs text-slate-200 hover:border-emerald-500 transition-all group/file shadow-sm"
                              >
                                <FileText className="w-4 h-4 text-emerald-400 group-hover/file:scale-110 transition-transform" />
                                <span className="font-mono text-xs truncate max-w-[180px] font-semibold">{att.name}</span>
                                <Download className="w-3.5 h-3.5 text-slate-400 group-hover/file:text-emerald-400 ml-auto" />
                              </a>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* KHUNG NHẮN TIN TRỰC TIẾP DÀNH CHO DEV */}
          <div className="p-2.5 sm:p-3 bg-slate-900/95 border-t border-slate-800 shrink-0 flex flex-col gap-2 rounded-b-2xl">
            <input
              type="file"
              ref={devFileInputRef}
              onChange={onDevFileSelect}
              multiple
              className="hidden"
            />
            <input
              type="file"
              ref={devImageInputRef}
              onChange={onDevFileSelect}
              accept="image/*"
              multiple
              className="hidden"
            />

            {devAttachments.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1.5 pt-1 px-1">
                {devAttachments.map((att, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-800 border border-slate-700 text-xs text-slate-200 shrink-0 shadow-sm"
                  >
                    {att.type?.startsWith('image/') ? (
                      <div className="w-5 h-5 rounded overflow-hidden bg-slate-900 shrink-0">
                        <img src={att.data} alt="" className="w-full h-full object-cover" />
                      </div>
                    ) : (
                      <Paperclip className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    )}
                    <span className="font-mono text-[11px] truncate max-w-[120px]">{att.name}</span>
                    <span className="text-[10px] text-slate-500 font-mono">({formatFileSize(att.size)})</span>
                    <button
                      type="button"
                      onClick={() => onRemoveDevAttachment(idx)}
                      className="w-4 h-4 rounded-full hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-rose-400 transition-colors ml-1"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => onSetDevAttachments([])}
                  className="text-[10px] text-rose-400 hover:underline px-2 py-0.5 shrink-0"
                >
                  Xóa tất cả
                </button>
              </div>
            )}

            <form onSubmit={onSendDevMessage} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => devFileInputRef.current?.click()}
                className="p-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-slate-100 border border-slate-700/70 transition-all active:scale-95 shadow-sm shrink-0"
                title="Đính kèm tệp tài liệu"
              >
                <Paperclip className="w-4 h-4 text-slate-400 hover:text-emerald-400" />
              </button>

              <button
                type="button"
                onClick={() => devImageInputRef.current?.click()}
                className="p-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-slate-100 border border-slate-700/70 transition-all active:scale-95 shadow-sm shrink-0"
                title="Đính kèm hình ảnh"
              >
                <Camera className="w-4 h-4 text-slate-400 hover:text-emerald-400" />
              </button>

              <div className="flex-1 relative flex items-center">
                <div className="absolute left-2.5 flex items-center gap-1 pointer-events-none select-none z-10">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                    <Crown className="w-2.5 h-2.5 text-amber-400 fill-amber-400" /> DEV
                  </span>
                </div>
                <input
                  type="text"
                  placeholder="Nhắn tin với tư cách DEV (Miễn trừ PIN)..."
                  value={devInputText}
                  onChange={(e) => onSetDevInputText(e.target.value)}
                  className="w-full pl-20 pr-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none transition-colors shadow-inner"
                />
              </div>

              <button
                type="submit"
                disabled={(!devInputText.trim() && devAttachments.length === 0) || isSendingDevMessage}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-950/40 flex items-center gap-1.5 disabled:opacity-40 transition-all active:scale-95 shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Gửi</span>
              </button>
            </form>
          </div>
        </>
      )}

      {/* TAB 2: DANH SÁCH NGƯỜI DÙNG PHÒNG CHAT */}
      {roomDetailsTab === 'users' && (
        <div className="flex-1 overflow-y-auto space-y-2.5 p-3 min-h-0 scrollbar-thin scrollbar-thumb-slate-800">
          {roomUsersList.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs border border-dashed border-slate-800 rounded-2xl">
              Chưa ghi nhận người dùng nào tham gia phòng này.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {roomUsersList.map((user) => (
                <div
                  key={user.uid}
                  onClick={() => onNavigateToUser(user.uid, user)}
                  className="p-3 rounded-2xl bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-2.5 cursor-pointer hover:bg-slate-850 hover:border-emerald-500/50 transition-all group shadow-sm"
                  title="Nhấp để xem chi tiết người dùng này trong tab Những Người Dùng"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs text-white shrink-0 relative group-hover:scale-105 transition-transform overflow-hidden"
                      style={{ backgroundColor: user.avatarColor || '#10b981' }}
                    >
                      {user.customAvatarUrl || user.avatarUrl || user.photoURL ? (
                        <img
                          src={user.customAvatarUrl || user.avatarUrl || user.photoURL}
                          alt={user.displayName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        user.displayName?.charAt(0).toUpperCase() || 'U'
                      )}
                      {user.onlineStatus?.isOnline && (
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-900 absolute -bottom-0.5 -right-0.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-xs sm:text-sm text-slate-200 group-hover:text-emerald-400 transition-colors truncate">
                          {user.displayName}
                        </span>
                        {user.role === 'owner' && (
                          <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                            Chủ phòng
                          </span>
                        )}
                        {user.role === 'dev' && (
                          <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold">
                            👑 DEV
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono truncate mt-0.5">
                        {user.deviceName || 'Thiết bị'} • {user.messageCount} tin nhắn
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded border shrink-0 ${user.onlineStatus?.color}`}>
                      {user.onlineStatus?.badgeText}
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-emerald-400 transition-colors" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: KIỂM TOÁN TIN NHẮN */}
      {roomDetailsTab === 'messages' && (
        <div className="flex-1 flex flex-col min-h-0 space-y-2.5 p-3">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 shrink-0 bg-slate-900/60 p-2 rounded-2xl border border-slate-800/80">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
              <button
                type="button"
                onClick={() => onSetAuditFilter('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 border ${
                  auditFilter === 'all'
                    ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5 text-emerald-400" />
                <span>Tổng tin nhắn ({roomMessages.length})</span>
              </button>

              <button
                type="button"
                onClick={() => onSetAuditFilter('deleted')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 border ${
                  auditFilter === 'deleted'
                    ? 'bg-amber-600 text-white border-amber-500 shadow-sm'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:text-amber-300'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5 text-amber-400" />
                <span>Số tin nhắn đã xóa ({roomMessagesDeletedCount})</span>
              </button>

              <button
                type="button"
                onClick={() => onSetAuditFilter('warned')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 border ${
                  auditFilter === 'warned'
                    ? 'bg-rose-600 text-white border-rose-500 shadow-sm'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:text-rose-300'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                <span>Cảnh cáo ({roomMessagesWarnedCount})</span>
              </button>
            </div>

            <div className="relative flex-1 w-full max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Lọc nội dung kiểm toán..."
                value={roomMsgSearchQuery}
                onChange={(e) => onSetRoomMsgSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto space-y-3.5 p-2 sm:p-3 min-h-0 scrollbar-thin scrollbar-thumb-slate-800">
            {filteredRoomMessages.length === 0 ? (
              <div className="p-8 text-center text-slate-500 text-xs border border-dashed border-slate-800 rounded-2xl">
                Không tìm thấy tin nhắn nào phù hợp với bộ lọc kiểm toán.
              </div>
            ) : (
              filteredRoomMessages.map((msg) => {
                const isDevMsg = msg.isDevMessage || isDevUser(msg.senderEmail) || (msg.senderName && msg.senderName.includes('DEV'));
                const isMsgDeleted = !!(msg.deletedBySender || msg.isDeletedBySender);
                const isMsgWarned = !!(msg.hasProfanity || msg.hasWarning || msg.isReported);

                return (
                  <div
                    key={msg.id}
                    className={`chat-bubble-item flex flex-col ${isDevMsg ? 'items-end' : 'items-start'} group w-full`}
                  >
                    {isDevMsg ? (
                      <div className="flex items-center gap-1.5 mb-1 px-1 text-[11px] text-slate-400 justify-end flex-wrap">
                        <div className="w-4 h-4 rounded-md bg-gradient-to-br from-amber-400 to-emerald-500 p-0.5 flex items-center justify-center shadow-sm">
                          <Crown className="w-2.5 h-2.5 text-slate-950 fill-slate-950" />
                        </div>
                        <span
                          onClick={() => onNavigateToUser(msg.senderId, { displayName: msg.senderName, email: msg.senderEmail, deviceName: msg.senderDevice })}
                          className="font-extrabold text-xs bg-gradient-to-r from-amber-300 via-emerald-300 to-teal-300 bg-clip-text text-transparent truncate cursor-pointer hover:underline"
                        >
                          {msg.senderName}
                        </span>
                        <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm">
                          👑 DEV CHÍNH CHỦ
                        </span>
                        {msg.senderDevice && (
                          <>
                            <span>•</span>
                            <span className="text-slate-500 font-mono truncate max-w-[140px]">{msg.senderDevice}</span>
                          </>
                        )}
                        <span>•</span>
                        <span className="text-slate-500 font-mono">
                          {formatMessageTime(msg.createdAt, msg.timestamp)}
                        </span>

                        {isMsgWarned && (
                          <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 flex items-center gap-1 shrink-0 font-bold ml-1">
                            <AlertTriangle className="w-2.5 h-2.5 text-rose-400" />
                            <span>Cảnh cáo</span>
                          </span>
                        )}

                        {isMsgDeleted && (
                          <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1 shrink-0 font-bold ml-1">
                            <Trash2 className="w-2.5 h-2.5 text-amber-400" />
                            <span>Client đã xóa</span>
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => onDeleteRoomMessage(msg.id)}
                          className="p-1 rounded hover:bg-rose-500/20 text-slate-500 hover:text-rose-400 transition-colors ml-1"
                          title="Xóa tin nhắn này khỏi phòng hiển thị của Client"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 mb-1 px-1 text-[11px] text-slate-400 flex-wrap">
                        <div
                          onClick={() => onNavigateToUser(msg.senderId, { displayName: msg.senderName, email: msg.senderEmail, deviceName: msg.senderDevice })}
                          className="w-5 h-5 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-[9px] text-slate-300 font-bold shrink-0 cursor-pointer hover:ring-2 hover:ring-emerald-400"
                          title="Nhấp để chuyển sang xem người dùng này"
                        >
                          {msg.senderName?.charAt(0).toUpperCase() || 'U'}
                        </div>
                        <span
                          onClick={() => onNavigateToUser(msg.senderId, { displayName: msg.senderName, email: msg.senderEmail, deviceName: msg.senderDevice })}
                          className="font-semibold text-slate-200 cursor-pointer hover:underline hover:text-emerald-400 transition-colors"
                        >
                          {msg.senderName}
                        </span>
                        {msg.senderDevice && (
                          <>
                            <span>•</span>
                            <span className="text-slate-500 font-mono truncate max-w-[140px]">{msg.senderDevice}</span>
                          </>
                        )}
                        <span>•</span>
                        <span className="text-slate-500 font-mono">
                          {formatMessageTime(msg.createdAt, msg.timestamp)}
                        </span>

                        {isMsgWarned && (
                          <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 flex items-center gap-1 shrink-0 font-bold ml-1">
                            <AlertTriangle className="w-2.5 h-2.5 text-rose-400" />
                            <span>Cảnh cáo</span>
                          </span>
                        )}

                        {isMsgDeleted && (
                          <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1 shrink-0 font-bold ml-1">
                            <Trash2 className="w-2.5 h-2.5 text-amber-400" />
                            <span>Client đã xóa</span>
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => onDeleteRoomMessage(msg.id)}
                          className="p-1 rounded hover:bg-rose-500/20 text-slate-500 hover:text-rose-400 transition-colors ml-1"
                          title="Xóa tin nhắn này khỏi phòng hiển thị của Client"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    <div
                      className={`max-w-[85%] sm:max-w-md md:max-w-xl rounded-2xl px-4 py-2.5 space-y-1.5 shadow-sm text-xs sm:text-[13px] leading-relaxed break-words whitespace-pre-wrap ${
                        isDevMsg
                          ? 'rounded-tr-sm bg-gradient-to-r from-emerald-950/90 via-slate-900 to-amber-950/50 border-2 border-amber-400/70 shadow-lg shadow-amber-500/10 ring-1 ring-emerald-500/40 text-white'
                          : isMsgWarned
                          ? 'rounded-tl-sm bg-rose-950/30 border-2 border-rose-500 shadow-md shadow-rose-950/40 ring-1 ring-rose-500/50 text-rose-100'
                          : isMsgDeleted
                          ? 'rounded-tl-sm bg-slate-850 text-slate-200 border border-amber-500/40 shadow-sm'
                          : 'rounded-tl-sm bg-slate-800 text-slate-100 border border-slate-700/60 shadow-sm'
                      }`}
                    >
                      {isDevMsg && (
                        <div className="flex items-center gap-1.5 pb-1 border-b border-amber-500/20 text-[10px] text-amber-300 font-semibold">
                          <Crown className="w-3 h-3 text-amber-400 fill-amber-400" />
                          <span>Thông điệp từ Nhà Phát Triển (DEV)</span>
                        </div>
                      )}

                      <div className="select-text font-normal">
                        {unwrapSecureBase64Message(msg.rawText || msg.text || '')}
                      </div>

                      {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {msg.attachments.map((att, idx) => {
                            const imgSrc = att.data || att.url;
                            const isImg = att.type?.startsWith('image/') || (att.data && att.data.startsWith('data:image')) || (att.url && att.url.includes('/view/'));
                            return isImg && imgSrc ? (
                              <div
                                key={idx}
                                onClick={() => onSetPreviewImage(att.url || att.data)}
                                className="group relative rounded-xl overflow-hidden border border-slate-700/80 cursor-pointer hover:border-emerald-500/60 transition-all shadow-md bg-slate-950"
                              >
                                <img
                                  src={imgSrc}
                                  alt={att.name || 'Ảnh đính kèm'}
                                  className="w-24 h-24 sm:w-28 sm:h-28 object-cover group-hover:scale-105 transition-transform"
                                />
                                <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                  <Maximize2 className="w-3.5 h-3.5 text-white" />
                                </div>
                                <div className="absolute bottom-0 inset-x-0 bg-slate-950/85 px-1 py-0.5 text-[8px] text-slate-300 font-mono truncate">
                                  {att.name}
                                </div>
                              </div>
                            ) : (
                              <a
                                key={idx}
                                href={att.url || att.data}
                                download={att.name}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-700/80 text-xs text-slate-200 hover:border-emerald-500 transition-all group/file shadow-sm"
                              >
                                <FileText className="w-4 h-4 text-emerald-400 group-hover/file:scale-110 transition-transform" />
                                <span className="font-mono text-xs truncate max-w-[180px] font-semibold">{att.name}</span>
                                <Download className="w-3.5 h-3.5 text-slate-400 group-hover/file:text-emerald-400 ml-auto" />
                              </a>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 4: HÌNH ẢNH ĐÃ GỬI */}
      {roomDetailsTab === 'images' && (
        <div className="flex-1 overflow-y-auto p-3 min-h-0 scrollbar-thin scrollbar-thumb-slate-800">
          {roomImagesList.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center p-6 border-2 border-dashed border-slate-800 rounded-2xl text-slate-500 text-xs">
              <ImageIcon className="w-10 h-10 text-slate-600 mb-2" />
              <span>Chưa có hình ảnh nào được gửi trong phòng này.</span>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
              {roomImagesList.map((img) => (
                <div
                  key={img.id}
                  onClick={() => onSetPreviewImage(img.url)}
                  className={`group relative rounded-2xl overflow-hidden border bg-slate-950 cursor-pointer transition-all shadow-md aspect-square ${
                    img.isWarned ? 'border-rose-500/60 hover:border-rose-400 ring-1 ring-rose-500/40' : 'border-slate-800 hover:border-emerald-500'
                  }`}
                >
                  <img src={img.url} alt={img.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                  <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <Maximize2 className="w-5 h-5 text-white" />
                  </div>

                  <div className="absolute top-1.5 left-1.5 flex flex-col gap-1 z-10">
                    {img.isDeleted && (
                      <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-amber-500/90 text-slate-950 font-bold shadow">
                        Client đã xóa
                      </span>
                    )}
                    {img.isWarned && (
                      <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-rose-600/90 text-white font-bold shadow">
                        Cảnh cáo
                      </span>
                    )}
                  </div>

                  <div className="absolute bottom-0 inset-x-0 bg-slate-950/90 px-2 py-1 text-[10px] text-slate-300 font-mono flex items-center justify-between">
                    <span className="truncate max-w-[90px]">{img.senderName}</span>
                    <span className="text-slate-500">{formatMessageTime(img.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
