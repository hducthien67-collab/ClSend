import React from 'react';
import { ViewportModalPortal } from '../ViewportModalPortal';
import { ResetServerModal } from '../ResetServerModal';
import { ZoomableImageViewerModal } from '../ZoomableImageViewerModal';
import { X, UserPlus, AlertTriangle, Send } from 'lucide-react';
import { useLanguage, pickLang } from '../../context/LanguageContext';
import { getAnnouncementRoomTitle } from '../../utils/announcements';

interface RoomDetailsPortalsProps {
  roomId: string;
  roomName: string;
  isOfficial: boolean;
  autoWeeklyReset: boolean;
  totalMessagesCount: number;
  dmPeerDisplayName?: string;
  showResetServerModal: boolean;
  onCloseResetServerModal: () => void;
  viewingZoomImage: { url: string; name?: string } | null;
  onCloseZoomImage: () => void;
  showCreateGroupModal: boolean;
  onCloseCreateGroupModal: () => void;
  groupWithPeerName: string;
  onSetGroupWithPeerName: (name: string) => void;
  isCreatingGroup: boolean;
  onCreateGroupWithPeer: (e: React.FormEvent) => void;
  showClearConfirm: boolean;
  onCloseClearConfirm: () => void;
  onConfirmClearHistory: () => void;
  showDissolveModal: boolean;
  onCloseDissolveModal: () => void;
  finalMessage: string;
  onSetFinalMessage: (msg: string) => void;
  isDeleting: boolean;
  onDissolveRoom: () => void;
  showLeaveConfirm: boolean;
  onCloseLeaveConfirm: () => void;
  onExecuteLeaveRoom: () => void;
}

export const RoomDetailsPortals: React.FC<RoomDetailsPortalsProps> = ({
  roomId,
  roomName,
  isOfficial,
  autoWeeklyReset,
  totalMessagesCount,
  dmPeerDisplayName,
  showResetServerModal,
  onCloseResetServerModal,
  viewingZoomImage,
  onCloseZoomImage,
  showCreateGroupModal,
  onCloseCreateGroupModal,
  groupWithPeerName,
  onSetGroupWithPeerName,
  isCreatingGroup,
  onCreateGroupWithPeer,
  showClearConfirm,
  onCloseClearConfirm,
  onConfirmClearHistory,
  showDissolveModal,
  onCloseDissolveModal,
  finalMessage,
  onSetFinalMessage,
  isDeleting,
  onDissolveRoom,
  showLeaveConfirm,
  onCloseLeaveConfirm,
  onExecuteLeaveRoom,
}) => {
  const { currentLang } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh: T): T => pickLang(currentLang, vi, en, zh);

  return (
    <>
      <ResetServerModal
        isOpen={showResetServerModal}
        onClose={onCloseResetServerModal}
        roomId={roomId}
        roomName={isOfficial ? getAnnouncementRoomTitle(currentLang) : roomName}
        totalMessagesCount={totalMessagesCount}
        isAutoWeeklyEnabled={autoWeeklyReset}
      />

      {viewingZoomImage && (
        <ZoomableImageViewerModal
          isOpen={Boolean(viewingZoomImage)}
          onClose={onCloseZoomImage}
          imageUrl={viewingZoomImage.url}
          imageName={viewingZoomImage.name || pick('Hình ảnh', 'Image', '图片')}
        />
      )}

      {showCreateGroupModal && (
        <ViewportModalPortal onClose={onCloseCreateGroupModal}>
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 bg-black/80 backdrop-blur-sm">
            <form
              onSubmit={onCreateGroupWithPeer}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-4 w-full max-w-sm shadow-2xl space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-emerald-400" />
                  <span>{pick('Tạo nhóm trò chuyện', 'Create Group Chat', '发起群聊')}</span>
                </h3>
                <button
                  type="button"
                  onClick={onCloseCreateGroupModal}
                  className="p-1 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-400">
                {pick(
                  'Tạo nhóm mới cùng với {name}.',
                  'Create a new group chat with {name}.',
                  '与 {name} 创建新群聊。'
                ).replace('{name}', dmPeerDisplayName || '')}
              </p>
              <input
                type="text"
                required
                autoFocus
                value={groupWithPeerName}
                onChange={(e) => onSetGroupWithPeerName(e.target.value)}
                placeholder={pick('Nhập tên nhóm...', 'Enter group name...', '输入群名称...')}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onCloseCreateGroupModal}
                  className="px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-800"
                >
                  {pick('Hủy', 'Cancel', '取消')}
                </button>
                <button
                  type="submit"
                  disabled={isCreatingGroup || !groupWithPeerName.trim()}
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {isCreatingGroup
                    ? pick('Đang tạo...', 'Creating...', '创建中...')
                    : pick('Tạo nhóm', 'Create Group', '创建群聊')}
                </button>
              </div>
            </form>
          </div>
        </ViewportModalPortal>
      )}

      {showClearConfirm && (
        <ViewportModalPortal onClose={onCloseClearConfirm}>
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 bg-black/80 backdrop-blur-sm">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 w-full max-w-sm shadow-2xl space-y-3">
              <h3 className="text-sm font-bold text-white">
                {pick('Xóa lịch sử trò chuyện', 'Clear chat history', '清空聊天记录')}
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                {pick(
                  'Toàn bộ tin nhắn trước thời điểm hiện tại trong cuộc trò chuyện này sẽ được ẩn khỏi thiết bị của bạn. Các thành viên khác vẫn giữ nguyên lịch sử của họ.',
                  'All messages prior to now in this conversation will be cleared from your view. Other participants keep their copy.',
                  '此会话中当前时间之前的消息将从您的视图中清除，其他成员的聊天记录不受影响。'
                )}
              </p>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onCloseClearConfirm}
                  className="px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-slate-800"
                >
                  {pick('Hủy', 'Cancel', '取消')}
                </button>
                <button
                  type="button"
                  onClick={onConfirmClearHistory}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                >
                  {pick('Xóa lịch sử', 'Clear History', '确认清空')}
                </button>
              </div>
            </div>
          </div>
        </ViewportModalPortal>
      )}

      {showDissolveModal && (
        <ViewportModalPortal onClose={onCloseDissolveModal}>
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 bg-black/90 backdrop-blur-md">
            <div className="bg-slate-900 border border-rose-500/40 rounded-2xl p-4 w-full max-w-sm shadow-2xl space-y-3">
              <div className="flex items-center gap-2.5 text-rose-400">
                <div className="w-8 h-8 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4 text-rose-400" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-bold text-white">
                    {pick('Giải tán nhóm', 'Dissolve Group', '解散群组')}
                  </h3>
                  <p className="text-[10px] text-rose-300">
                    {pick(
                      'Lời nhắn sẽ được gửi tới tất cả thành viên trong phòng!',
                      'A notification message will be sent to all members in the room!',
                      '解散通知将发送给房间内所有成员！'
                    )}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-slate-300">
                  {pick('Nội dung lời nhắn thông báo:', 'Farewell notice content:', '告别通知内容：')}
                </label>
                <textarea
                  rows={3}
                  value={finalMessage}
                  onChange={(e) => onSetFinalMessage(e.target.value)}
                  className="w-full p-2.5 bg-slate-950/80 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={onCloseDissolveModal}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  {pick('Hủy bỏ', 'Cancel', '取消')}
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={onDissolveRoom}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  {isDeleting
                    ? pick('Đang xóa...', 'Deleting...', '删除中...')
                    : pick('Giải tán nhóm', 'Dissolve Group', '解散群组')}
                  <Send className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </ViewportModalPortal>
      )}

      {showLeaveConfirm && (
        <ViewportModalPortal onClose={onCloseLeaveConfirm}>
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 bg-black/85 backdrop-blur-md">
            <div className="bg-slate-900 border border-slate-700 rounded-2xl p-4 w-full max-w-sm shadow-2xl space-y-3">
              <h3 className="text-sm font-bold text-white">
                {pick('Rời khỏi phòng', 'Leave Room', '退出房间')}
              </h3>
              <p className="text-xs text-slate-300">
                {pick(
                  'Bạn có chắc chắn muốn rời khỏi phòng "{name}"?',
                  'Are you sure you want to leave room "{name}"?',
                  '您确定要退出房间“{name}”吗？'
                ).replace('{name}', roomName)}
              </p>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onCloseLeaveConfirm}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  {pick('Hủy bỏ', 'Cancel', '取消')}
                </button>
                <button
                  type="button"
                  onClick={onExecuteLeaveRoom}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer"
                >
                  {pick('Rời phòng', 'Leave', '退出')}
                </button>
              </div>
            </div>
          </div>
        </ViewportModalPortal>
      )}
    </>
  );
};
