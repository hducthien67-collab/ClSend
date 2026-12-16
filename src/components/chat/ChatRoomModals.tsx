import React from 'react';
import { MessageCircle, Search, X } from 'lucide-react';
import { Firestore } from '../../supabase/firestoreCompat';
import { ChatRoom, ChatMessage, ChatAttachment, CloudDriveFile } from '../types';
import { useLanguage, pickLang } from '../../context/LanguageContext';
import { PUBLIC_ANNOUNCEMENT_ROOM_ID, getAnnouncementRoomTitle } from '../../utils/announcements';
import { DirectPeerInput } from '../../utils/chatPreferences';
import { isDevUser } from '../../utils/devModeration';
import { RoomDetailsModal } from '../RoomDetailsModal';
import { CreateRoomInviteModal } from '../CreateRoomInviteModal';
import { ViewportModalPortal } from '../ViewportModalPortal';
import { SelfDestructViewerModal } from '../SelfDestructViewerModal';
import { RulesModal } from '../RulesModal';
import { ReportMessageModal } from '../ReportMessageModal';
import { ReportIncidentModal } from '../ReportIncidentModal';
import { ZoomableImageViewerModal } from '../ZoomableImageViewerModal';
import { UserProfileModal } from '../UserProfileModal';
import { ResetServerModal } from '../ResetServerModal';
import { CloudDrivePickerModal } from '../CloudDrivePickerModal';
import { MemberMetaEntry } from './ChatMessageFeed';

interface ChatRoomModalsProps {
  db: Firestore;
  currentUser: any;
  userProfile: any;
  settings: any;
  showRoomDetails: boolean;
  onCloseRoomDetails: () => void;
  activeRoom: ChatRoom | undefined;
  rooms: ChatRoom[];
  visibleMessages: ChatMessage[];
  messagesCount: number;
  memberMetaMap: Record<string, MemberMetaEntry>;
  memberNamesMap: Record<string, string>;
  onSelectRoom: (roomId: string) => void;
  onStartDirectMessage: (peer: Omit<DirectPeerInput, 'uid' | 'displayName'> & { uid?: string; displayName?: string }) => Promise<void>;
  onOpenUserProfileStable: (anchor: any, profileUser: any) => void;
  onOpenRoomReportModal: () => void;
  onResetToPublicRoom: () => void;
  showCreateModal: boolean;
  onCloseCreateModal: () => void;
  knownUsersDirectory: Array<{
    uid: string;
    displayName: string;
    email?: string;
    avatarUrl?: string;
    avatarColor?: string;
    isDev?: boolean;
  }>;
  acceptedFriendUids: Set<string>;
  dmNicknames: Record<string, string>;
  onSetMobileTabChat: () => void;
  showNewDmModal: boolean;
  onCloseNewDmModal: () => void;
  dmDirectorySearch: string;
  onChangeDmDirectorySearch: (val: string) => void;
  activeDestructMessage: ChatMessage | null;
  onCloseActiveDestruct: () => void;
  onDeleteMessage: (messageId: string) => Promise<void>;
  showRules: boolean;
  onCloseRules: () => void;
  reportingMessage: ChatMessage | null;
  onCloseReportingMessage: () => void;
  showRoomReportModal: boolean;
  onCloseRoomReportModal: () => void;
  viewingZoomImage: { url: string; name?: string; size?: number } | null;
  onCloseViewingZoomImage: () => void;
  selectedProfileUser: any;
  profileAnchor: any;
  onCloseSelectedProfileUser: () => void;
  showResetServerModal: boolean;
  onCloseResetServerModal: () => void;
  isCloudPickerOpen: boolean;
  onCloseCloudPicker: () => void;
  onCloudFilesSelected: (files: CloudDriveFile[]) => void;
  attachments: ChatAttachment[];
}

export const ChatRoomModals: React.FC<ChatRoomModalsProps> = ({
  db,
  currentUser,
  userProfile,
  settings,
  showRoomDetails,
  onCloseRoomDetails,
  activeRoom,
  rooms,
  visibleMessages,
  messagesCount,
  memberMetaMap,
  memberNamesMap,
  onSelectRoom,
  onStartDirectMessage,
  onOpenUserProfileStable,
  onOpenRoomReportModal,
  onResetToPublicRoom,
  showCreateModal,
  onCloseCreateModal,
  knownUsersDirectory,
  acceptedFriendUids,
  dmNicknames,
  onSetMobileTabChat,
  showNewDmModal,
  onCloseNewDmModal,
  dmDirectorySearch,
  onChangeDmDirectorySearch,
  activeDestructMessage,
  onCloseActiveDestruct,
  onDeleteMessage,
  showRules,
  onCloseRules,
  reportingMessage,
  onCloseReportingMessage,
  showRoomReportModal,
  onCloseRoomReportModal,
  viewingZoomImage,
  onCloseViewingZoomImage,
  selectedProfileUser,
  profileAnchor,
  onCloseSelectedProfileUser,
  showResetServerModal,
  onCloseResetServerModal,
  isCloudPickerOpen,
  onCloseCloudPicker,
  onCloudFilesSelected,
  attachments,
}) => {
  const { currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);

  return (
    <>
      {/* Docked Right-Hand Conversation Details Sidebar ("i" button, Zalo-style) */}
      {showRoomDetails && activeRoom && (
        <RoomDetailsModal
          variant="docked"
          isOpen={showRoomDetails}
          onClose={onCloseRoomDetails}
          room={activeRoom}
          allRooms={rooms}
          currentUserUid={currentUser?.uid || ''}
          currentUserEmail={currentUser?.email || ''}
          currentUserName={userProfile?.displayName || currentUser?.displayName || pick('Người dùng', 'User', '用户')}
          currentDeviceName={settings.deviceName}
          messages={visibleMessages}
          memberMetaMap={memberMetaMap}
          memberNamesMap={memberNamesMap}
          knownUsersDirectory={knownUsersDirectory}
          acceptedFriendUids={acceptedFriendUids}
          dmNicknames={dmNicknames}
          onSelectRoom={onSelectRoom}
          onStartDirectMessage={onStartDirectMessage}
          onOpenUserProfile={(u) => onOpenUserProfileStable(null, u)}
          onOpenReportModal={onOpenRoomReportModal}
          onRoomDeleted={onResetToPublicRoom}
          onRoomLeft={onResetToPublicRoom}
        />
      )}

      {/* Create Room & Invite Friends/Users 2-Step Modal */}
      <CreateRoomInviteModal
        isOpen={showCreateModal}
        onClose={onCloseCreateModal}
        db={db}
        currentUser={currentUser}
        userProfile={userProfile}
        settings={settings}
        isCurrentUserDev={isDevUser(currentUser?.email)}
        knownUsersDirectory={knownUsersDirectory}
        acceptedFriendUids={acceptedFriendUids}
        dmNicknames={dmNicknames}
        memberMetaMap={memberMetaMap}
        onRoomReady={(roomId) => {
          onSelectRoom(roomId);
          onSetMobileTabChat();
        }}
      />

      {/* New Direct Message Directory Modal */}
      {showNewDmModal && (
        <ViewportModalPortal onClose={onCloseNewDmModal}>
          <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/75 overscroll-none">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden flex flex-col max-h-[82vh]">
              <div className="px-4 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-950/70">
                <div className="flex items-center gap-2 min-w-0">
                  <MessageCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                  <h3 className="text-sm font-bold text-white truncate">
                    {pick('Nhắn tin riêng với người dùng', 'New Direct Message', '发起私聊')}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={onCloseNewDmModal}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 border-b border-slate-800/80 bg-slate-950/35">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5 pointer-events-none" />
                  <input
                    type="text"
                    autoFocus
                    value={dmDirectorySearch}
                    onChange={(e) => onChangeDmDirectorySearch(e.target.value)}
                    placeholder={pick('Tìm theo tên hoặc email người dùng...', 'Search by name or email...', '按姓名或邮箱搜索...')}
                    className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2 space-y-1">
                {(() => {
                  const q = dmDirectorySearch.trim().toLowerCase();
                  const peers = knownUsersDirectory
                    .filter((u) => u.uid && u.uid !== currentUser?.uid)
                    .filter((u) => {
                      if (!q) return true;
                      return (
                        (u.displayName || '').toLowerCase().includes(q) ||
                        (u.email || '').toLowerCase().includes(q)
                      );
                    })
                    .sort((a, b) => {
                      const onlineA = memberMetaMap[a.uid]?.isOnline ? 1 : 0;
                      const onlineB = memberMetaMap[b.uid]?.isOnline ? 1 : 0;
                      if (onlineA !== onlineB) return onlineB - onlineA;
                      return (a.displayName || '').localeCompare(b.displayName || '');
                    });

                  if (peers.length === 0) {
                    return (
                      <p className="text-xs text-slate-500 text-center py-8">
                        {pick('Không tìm thấy người dùng phù hợp.', 'No matching users found.', '未找到匹配的用户。')}
                      </p>
                    );
                  }

                  return peers.map((peer) => {
                    const liveMeta = memberMetaMap[peer.uid];
                    const peerOnline = Boolean(liveMeta?.isOnline);
                    const peerAvatar = liveMeta?.avatarUrl || peer.avatarUrl;
                    const peerColor = liveMeta?.avatarColor || peer.avatarColor || '#10b981';
                    const peerName = liveMeta?.displayName || peer.displayName || pick('Người dùng', 'User', '用户');

                    return (
                      <button
                        key={peer.uid}
                        type="button"
                        onClick={() => onStartDirectMessage(peer)}
                        className="w-full px-3 py-2.5 rounded-xl hover:bg-slate-800/70 flex items-center gap-3 text-left transition-colors cursor-pointer"
                      >
                        <div className="relative shrink-0">
                          <div
                            className="w-9 h-9 rounded-full flex items-center justify-center text-white font-bold text-xs overflow-hidden border border-white/10"
                            style={{ backgroundColor: peerColor }}
                          >
                            {peerAvatar ? (
                              <img src={peerAvatar} alt={peerName} className="w-full h-full object-cover" />
                            ) : (
                              <span>{peerName.charAt(0).toUpperCase()}</span>
                            )}
                          </div>
                          {peerOnline && (
                            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-slate-900" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-white truncate">{peerName}</span>
                            {peer.isDev && (
                              <span className="text-[10px] font-mono text-amber-300 font-semibold">DEV</span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 truncate">
                            {peerOnline
                              ? pick('Đang hoạt động', 'Active now', '当前在线')
                              : peer.email || pick('Nhấn để nhắn tin riêng', 'Click to start chat', '点击开始私聊')}
                          </p>
                        </div>
                        <MessageCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                      </button>
                    );
                  });
                })()}
              </div>
            </div>
          </div>
        </ViewportModalPortal>
      )}

      {/* Safe Self-Destruct Image Viewer Modal */}
      {activeDestructMessage && (
        <SelfDestructViewerModal
          isOpen={!!activeDestructMessage}
          message={activeDestructMessage}
          onClose={onCloseActiveDestruct}
          onDestruct={onDeleteMessage}
        />
      )}

      {/* Community Rules & Conduct Modal */}
      {showRules && (
        <RulesModal
          isOpen={showRules}
          onClose={onCloseRules}
        />
      )}

      {/* Report Message to DEV Modal */}
      {reportingMessage && activeRoom && currentUser && (
        <ReportMessageModal
          isOpen={!!reportingMessage}
          onClose={onCloseReportingMessage}
          message={reportingMessage}
          roomId={activeRoom.id}
          roomName={activeRoom.name}
          currentUserId={currentUser.uid}
          currentUserName={userProfile?.displayName || settings?.deviceName || pick('Người dùng', 'User', '用户')}
        />
      )}

      {/* General Room Incident / Violation Report Modal */}
      {showRoomReportModal && activeRoom && currentUser && (
        <ReportIncidentModal
          isOpen={showRoomReportModal}
          onClose={onCloseRoomReportModal}
          roomId={activeRoom.id}
          roomName={activeRoom.name}
          currentUserId={currentUser.uid}
          currentUserName={userProfile?.displayName || settings?.deviceName || pick('Người dùng', 'User', '用户')}
        />
      )}

      {/* Zoomable Image Viewer Modal for full-screen photo viewing */}
      {viewingZoomImage && (
        <ZoomableImageViewerModal
          isOpen={Boolean(viewingZoomImage)}
          onClose={onCloseViewingZoomImage}
          imageUrl={viewingZoomImage.url}
          imageName={viewingZoomImage.name || pick('Hình ảnh', 'Image', '图片')}
          fileSize={viewingZoomImage.size}
        />
      )}

      {/* Discord-style User Profile Modal */}
      {selectedProfileUser && (
        <UserProfileModal
          user={selectedProfileUser}
          anchorPosition={profileAnchor}
          onStartDirectMessage={onStartDirectMessage}
          onClose={onCloseSelectedProfileUser}
        />
      )}

      {/* DEV Server Reset Modal */}
      {activeRoom && (
        <ResetServerModal
          isOpen={showResetServerModal}
          onClose={onCloseResetServerModal}
          roomId={activeRoom.id}
          roomName={activeRoom.id === PUBLIC_ANNOUNCEMENT_ROOM_ID ? getAnnouncementRoomTitle(currentLang) : activeRoom.name}
          totalMessagesCount={messagesCount}
          isAutoWeeklyEnabled={Boolean((activeRoom as any)?.autoWeeklyReset)}
        />
      )}

      {/* Cloud Drive Picker Modal */}
      <CloudDrivePickerModal
        isOpen={isCloudPickerOpen}
        onClose={onCloseCloudPicker}
        onSelectFiles={onCloudFilesSelected}
        alreadySelectedUrls={attachments.filter((a) => a.url).map((a) => a.url!)}
      />
    </>
  );
};
