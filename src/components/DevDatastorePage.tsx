import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ArrowLeft,
  Database,
  Users,
  ShieldAlert,
  Megaphone,
  Flag,
} from 'lucide-react';
import { 
  collection, 
  collectionGroup,
  where,
  onSnapshot, 
  doc, 
  deleteDoc, 
  setDoc,
  updateDoc,
  addDoc,
  getDocs,
  query,
  orderBy,
  limit,
  serverTimestamp
} from '../supabase/firestoreCompat';
import { db } from '../supabase/config';
import { useAuth } from '../context/AuthContext';
import { ChatRoom, UserDevice, UserSanction, ChatMessage, ContentReport, ChatAttachment, DeviceType, LoginSession, CloudDriveFile } from './types';
import { formatFileSize } from '../utils/device';
import { 
  isDevUser, 
  DEV_EMAIL, 
  SANCTION_TIERS, 
  SanctionTierKey,
  applyTierSanction, 
  applyLinkedBanSanction,
  removeDevSanction,
  sendPrivateDevNotification, 
  callAiAuditUser, 
  evaluateUserWith12Rules,
  AiEvaluationResult 
} from '../utils/devModeration';
import { 
  uploadFileToServer, 
  generateImageThumbnail, 
  MAX_FILE_SIZE 
} from '../utils/fileUpload';
import { unwrapSecureBase64Message } from '../utils/base64Security';
import {
  ManagementTask,
  ViolatorRecord,
  BroadcastRecord,
  ViolationIncident,
  DEFAULT_GLOBAL_LOUNGE_AVATAR,
  formatMessageTime,
  checkSanctionActiveState,
  evaluateOnlineStatus,
  resolveUserLoginProvider,
  userMatchesProviderFilter,
} from './dev-datastore/types';
import { DatastoreFilterSidebar } from './dev-datastore/DatastoreFilterSidebar';
import { BroadcastComposerPanel } from './dev-datastore/BroadcastComposerPanel';
import { RoomInspectorPanel } from './dev-datastore/RoomInspectorPanel';
import { UserInspectorPanel } from './dev-datastore/UserInspectorPanel';
import { RecordListPanel } from './dev-datastore/RecordListPanel';
import { DatastoreModals } from './dev-datastore/DatastoreModals';

interface DevDatastorePageProps {
  onBackToApp?: () => void;
  backLabel?: string;
}

export const DevDatastorePage: React.FC<DevDatastorePageProps> = ({ onBackToApp, backLabel }) => {
  const { currentUser, settings } = useAuth();
  const isCurrentDev = isDevUser(currentUser?.email);
  
  // 1. Tác vụ được chọn trên Thanh Điều Khiển
  const [activeTask, setActiveTask] = useState<ManagementTask>('rooms_users');
  const [roomsUsersSubTab, setRoomsUsersSubTab] = useState<'rooms' | 'users'>('rooms');
  const [violatorsBannedSubTab, setViolatorsBannedSubTab] = useState<'violators' | 'banned'>('violators');

  // 2. Các bộ lọc tương ứng trong "Khung 2" (Bên Trái)
  const [roomFilter, setRoomFilter] = useState<'all' | 'public' | 'private' | 'violating'>('all');
  const [roomViolationSeverity, setRoomViolationSeverity] = useState<'all' | 'light' | 'medium' | 'heavy' | 'critical'>('all');
  const [userFilter, setUserFilter] = useState<'all' | 'online' | 'offline' | 'violating'>('all');
  const [userProviderFilter, setUserProviderFilter] = useState<
    'all' | 'google' | 'facebook' | 'github' | 'discord' | 'twitch' | 'gitlab' | 'figma' | 'bitbucket' | 'other'
  >('all');
  const [userViolationSeverity, setUserViolationSeverity] = useState<'all' | 'light' | 'medium' | 'heavy' | 'critical'>('all');
  const [violatorFilter, setViolatorFilter] = useState<'all' | 'light' | 'medium' | 'heavy' | 'critical'>('all');
  const [violatorTarget, setViolatorTarget] = useState<'users' | 'rooms'>('users');
  const [bannedFilter, setBannedFilter] = useState<'all' | 'perm' | 'temp' | 'muted'>('all');
  const [broadcastFilter, setBroadcastFilter] = useState<'all' | 'emergency' | 'maintenance' | 'news'>('all');
  const [reportFilter, setReportFilter] = useState<'all' | 'pending' | 'resolved' | 'dismissed'>('all');

  // 3. Tìm kiếm và mục đang chọn ở Khung 3 để xem ở Khung 4
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  // Form soạn thông báo toàn máy chủ (Tác vụ 5)
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMsg, setBroadcastMsg] = useState('');
  const [broadcastType, setBroadcastType] = useState<'emergency' | 'maintenance' | 'news'>('emergency');
  const [broadcastStatus, setBroadcastStatus] = useState<string | null>(null);

  // State dữ liệu thực tế từ Firestore
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [onlinePresence, setOnlinePresence] = useState<UserDevice[]>([]);
  const [sanctions, setSanctions] = useState<UserSanction[]>([]);
  const [broadcasts, setBroadcasts] = useState<BroadcastRecord[]>([]);
  const [reports, setReports] = useState<ContentReport[]>([]);

  // State chuyên biệt cho Tác vụ 1. Các Phòng Chat (Live Chat & Giám sát)
  const [roomMessages, setRoomMessages] = useState<ChatMessage[]>([]);
  const [devInputText, setDevInputText] = useState('');
  const [devAttachments, setDevAttachments] = useState<ChatAttachment[]>([]);
  const [isSendingDevMessage, setIsSendingDevMessage] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [roomDetailsTab, setRoomDetailsTab] = useState<'chat' | 'users' | 'messages' | 'images'>('chat');
  const [auditFilter, setAuditFilter] = useState<'all' | 'deleted' | 'warned'>('all');
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [roomMsgSearchQuery, setRoomMsgSearchQuery] = useState('');
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const devFileInputRef = useRef<HTMLInputElement>(null);
  const devImageInputRef = useRef<HTMLInputElement>(null);
  const [showScrollBottomBtn, setShowScrollBottomBtn] = useState(false);
  const [showStorageAvatarsModal, setShowStorageAvatarsModal] = useState(false);

  // State chuyên biệt cho Tác vụ 2. Những Người Dùng (Quản trị, Thiết bị, Thông báo riêng, Kỷ luật AI)
  const [firestoreUsers, setFirestoreUsers] = useState<any[]>([]);
  const [userDetailsTab, setUserDetailsTab] = useState<'info' | 'messages'>('info');
  const [privateMsgText, setPrivateMsgText] = useState('');
  const consecutiveEnterCountRef = useRef<number>(0);
  const [privateNotifStatus, setPrivateNotifStatus] = useState<string | null>(null);
  const [isSendingPrivateNotif, setIsSendingPrivateNotif] = useState(false);
  const [sentPrivateNotifs, setSentPrivateNotifs] = useState<any[]>([]);
  const [aiAuditResult, setAiAuditResult] = useState<AiEvaluationResult | null>(null);
  const [isAiAuditing, setIsAiAuditing] = useState(false);
  const [userMessages, setUserMessages] = useState<ChatMessage[]>([]);
  const [userSessions, setUserSessions] = useState<LoginSession[]>([]);
  const [userCloudFiles, setUserCloudFiles] = useState<CloudDriveFile[]>([]);
  const [userAccountMeta, setUserAccountMeta] = useState<{
    username?: string;
    dob?: string;
    gender?: string;
    linkedEmail?: string;
    phone?: string;
    linkedPhone?: string;
    linkedUids?: string[];
    isEmailVerified?: boolean;
    emailVerifiedAt?: string;
    createdAt?: string;
  } | null>(null);

  // State Kiểm Duyệt Hàng Loạt bằng OpenAI Moderation
  const [openAiAuditResults, setOpenAiAuditResults] = useState<Record<string, {
    severity: 'light' | 'medium' | 'heavy' | 'critical';
    reason: string;
    source: string;
    categories?: string[];
    auditedAt: string;
    evidenceMessages?: ViolationIncident[];
  }>>({});
  const [violationIncidentsMap, setViolationIncidentsMap] = useState<Record<string, ViolationIncident[]>>({});
  const [isLoadingViolationDetails, setIsLoadingViolationDetails] = useState(false);
  const [isBatchAuditing, setIsBatchAuditing] = useState(false);
  const [batchAuditSummary, setBatchAuditSummary] = useState<{
    totalScanned: number;
    flaggedCount: number;
    source: string;
    timestamp: string;
  } | null>(null);

  // Tùy chỉnh thông điệp nhắc nhở Roblox cho 5 cấp độ (DEV có thể tự chỉnh văn bản gửi đi bất kỳ lúc nào)
  const [sanctionCustomNotes, setSanctionCustomNotes] = useState<Record<string, string>>({
    level_1: SANCTION_TIERS.level_1.remind,
    level_2: SANCTION_TIERS.level_2.remind,
    level_3: SANCTION_TIERS.level_3.remind,
    level_4: SANCTION_TIERS.level_4.remind,
    level_perm: SANCTION_TIERS.level_perm.remind
  });
  const [sanctionCustomReason, setSanctionCustomReason] = useState<string>('');
  const [sanctionCustomRule, setSanctionCustomRule] = useState<string>('Tiêu Chuẩn & Nội Quy Cộng Đồng');
  const [sanctionCustomOffensiveItem, setSanctionCustomOffensiveItem] = useState<string>('');

  const [devToast, setDevToast] = useState<{ text: string; type: 'info' | 'success' | 'error' } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [isConfirmRunning, setIsConfirmRunning] = useState(false);

  // State Ban / Mở Khóa Thủ Công (DEV-only, không cần chờ AI kiểm duyệt)
  const [showManualBanModal, setShowManualBanModal] = useState(false);
  const [manualBanTargetUser, setManualBanTargetUser] = useState<any | null>(null);
  const [isApplyingManualBan, setIsApplyingManualBan] = useState(false);

  const showDevToast = (text: string, type: 'info' | 'success' | 'error' = 'info') => {
    setDevToast({ text, type });
    setTimeout(() => {
      setDevToast(prev => (prev?.text === text ? null : prev));
    }, 5000);
  };

  // Lắng nghe thông báo riêng và tin nhắn của người dùng đang được chọn thời gian thực
  useEffect(() => {
    if (activeTask !== 'rooms_users' || roomsUsersSubTab !== 'users' || !selectedItemId) {
      setUserMessages([]);
      setUserSessions([]);
      setUserCloudFiles([]);
      setUserAccountMeta(null);
      setSentPrivateNotifs([]);
      setAiAuditResult(null);
      setPrivateMsgText('');
      consecutiveEnterCountRef.current = 0;
      return;
    }

    // 1. Lắng nghe thông báo riêng đã gửi cho người này
    const qNotifs = query(
      collection(db, 'user_notifications'),
      where('targetUid', '==', selectedItemId),
      limit(50)
    );
    const unsubNotifs = onSnapshot(qNotifs, (snapshot) => {
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      list.sort((a: any, b: any) => (b.timestamp || 0) - (a.timestamp || 0));
      setSentPrivateNotifs(list);
    }, (err) => {
      console.warn('Lỗi đọc user_notifications:', err);
    });

    // 2. Lắng nghe/truy vấn tin nhắn của người dùng này
    // Lưu ý: Truy vấn trực tiếp các phòng đang có để tránh lỗi COLLECTION_GROUP_ASC index của Firestore
    const roomMsgUnsubs: (() => void)[] = [];
    const userMsgMap = new Map<string, ChatMessage>();

    const updateUserMsgList = () => {
      const list = Array.from(userMsgMap.values());
      list.sort((a, b) => {
        const tA = a.timestamp || (a.createdAt ? new Date(a.createdAt).getTime() : 0);
        const tB = b.timestamp || (b.createdAt ? new Date(b.createdAt).getTime() : 0);
        return tA - tB;
      });
      setUserMessages(list);
    };

    const targetRoomIds = Array.from(new Set(['public-relay-lounge', ...rooms.map(r => r.id)]));
    
    // Lắng nghe tin nhắn của người dùng qua các phòng đang hoạt động (không cần COLLECTION_GROUP index)
    targetRoomIds.forEach((rId) => {
      try {
        const qRoom = query(
          collection(db, 'rooms', rId, 'messages'),
          where('senderId', '==', selectedItemId),
          limit(50)
        );
        const unsub = onSnapshot(qRoom, (snap) => {
          snap.docs.forEach((d) => {
            userMsgMap.set(d.id, { id: d.id, ...d.data() } as ChatMessage);
          });
          updateUserMsgList();
        }, (err) => {
          // Bỏ qua lỗi phòng không tồn tại hoặc quyền truy cập
        });
        roomMsgUnsubs.push(unsub);
      } catch (err) {
        // Safe catch
      }
    });

    // 3. Lắng nghe các phiên đăng nhập (sessions) và kho tệp Cloud Drive (cloud_files) của người dùng này
    const unsubSessions = onSnapshot(
      query(collection(db, 'sessions'), where('uid', '==', selectedItemId), limit(25)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as LoginSession));
        list.sort((a, b) => new Date(b.lastActive || b.loginAt).getTime() - new Date(a.lastActive || a.loginAt).getTime());
        setUserSessions(list);
      },
      (err) => {
        console.warn('Lỗi đọc sessions người dùng:', err);
      }
    );

    const unsubCloudFiles = onSnapshot(
      query(collection(db, 'cloud_files'), where('userId', '==', selectedItemId), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as CloudDriveFile));
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setUserCloudFiles(list);
      },
      (err) => {
        console.warn('Lỗi đọc cloud_files người dùng:', err);
      }
    );

    // 4. Đọc bổ sung metadata không nhạy cảm từ accounts (không bao giờ lấy passwordHash / salt)
    getDocs(query(collection(db, 'accounts'), where('uid', '==', selectedItemId), limit(1)))
      .then((snap) => {
        if (!snap.empty) {
          const d = snap.docs[0].data();
          setUserAccountMeta({
            username: d.username,
            dob: d.dob,
            gender: d.gender,
            linkedEmail: d.linkedEmail,
            phone: d.phone,
            linkedPhone: d.linkedPhone,
            linkedUids: d.linkedUids,
            isEmailVerified: d.isEmailVerified,
            emailVerifiedAt: d.emailVerifiedAt,
            createdAt: d.createdAt,
          });
        } else {
          setUserAccountMeta(null);
        }
      })
      .catch(() => setUserAccountMeta(null));

    return () => {
      unsubNotifs();
      unsubSessions();
      unsubCloudFiles();
      roomMsgUnsubs.forEach(u => u());
    };
  }, [activeTask, roomsUsersSubTab, selectedItemId, rooms]);

  // Lắng nghe tin nhắn phòng chat đang được chọn thời gian thực (Bao gồm lưu trữ vĩnh viễn không bị mất khi Client xóa)
  useEffect(() => {
    if (activeTask !== 'rooms_users' || roomsUsersSubTab !== 'rooms' || !selectedItemId) {
      setRoomMessages([]);
      return;
    }

    const map = new Map<string, ChatMessage>();

    const updateCombined = () => {
      const list = Array.from(map.values());
      list.sort((a, b) => {
        const tA = a.timestamp || (a.createdAt ? new Date(a.createdAt).getTime() : 0);
        const tB = b.timestamp || (b.createdAt ? new Date(b.createdAt).getTime() : 0);
        return tA - tB;
      });
      setRoomMessages(list);
    };

    // 1. Lắng nghe subcollection 'messages' thông thường
    const messagesRef = collection(db, 'rooms', selectedItemId, 'messages');
    const qMsgs = query(messagesRef, orderBy('createdAt', 'asc'), limit(300));
    const unsubMsgs = onSnapshot(qMsgs, (snapshot) => {
      // Khi client xóa (change.type === 'removed') -> giữ lại trong DEV với cờ isDeletedBySender
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'removed') {
          const existing = map.get(change.doc.id);
          if (existing) {
            map.set(change.doc.id, {
              ...existing,
              deletedBySender: true,
              isDeletedBySender: true,
              deletedAt: new Date().toISOString()
            });
          }
        }
      });

      snapshot.forEach((docSnap) => {
        const d = docSnap.data() as ChatMessage;
        const existing = map.get(docSnap.id);
        map.set(docSnap.id, {
          ...existing,
          ...d,
          id: docSnap.id
        });
      });
      updateCombined();
    }, (err) => {
      console.warn('Lỗi đọc tin nhắn phòng trong DataStore:', err);
    });

    // 2. Lắng nghe subcollection 'audit_messages' (Kho lưu trữ kiểm toán vĩnh viễn không bao giờ xóa)
    const auditRef = collection(db, 'rooms', selectedItemId, 'audit_messages');
    const qAudit = query(auditRef, orderBy('createdAt', 'asc'), limit(300));
    const unsubAudit = onSnapshot(qAudit, (snapshot) => {
      snapshot.forEach((docSnap) => {
        const d = docSnap.data() as ChatMessage;
        const existing = map.get(docSnap.id);
        map.set(docSnap.id, {
          ...existing,
          ...d,
          id: docSnap.id
        });
      });
      updateCombined();
    }, () => {
      // Bỏ qua nếu audit collection chưa có tài liệu
    });

    return () => {
      unsubMsgs();
      unsubAudit();
    };
  }, [activeTask, selectedItemId]);

  // Tự động cuộn xuống cuối khi có tin nhắn mới trong phòng
  useEffect(() => {
    if (messagesScrollRef.current) {
      messagesScrollRef.current.scrollTop = messagesScrollRef.current.scrollHeight;
    }
  }, [roomMessages]);

  // Lắng nghe dữ liệu thời gian thực từ Firestore
  useEffect(() => {
    // 1. Phòng chat
    const unsubRooms = onSnapshot(collection(db, 'rooms'), (snap) => {
      const list: ChatRoom[] = snap.docs.map(d => ({ id: d.id, ...d.data() } as ChatRoom));
      setRooms(list);
    }, (err) => {
      console.warn('Lỗi đọc rooms Firestore:', err);
    });

    // 2. Presence thiết bị online
    const unsubPresence = onSnapshot(collection(db, 'presence'), (snap) => {
      const list: UserDevice[] = snap.docs.map(d => ({ ...d.data() } as UserDevice));
      setOnlinePresence(list);
    }, (err) => {
      console.warn('Lỗi đọc presence Firestore:', err);
    });

    // 3. Sanctions / Banned users
    const unsubSanctions = onSnapshot(collection(db, 'sanctions'), (snap) => {
      const rawList: UserSanction[] = snap.docs.map(d => ({ ...d.data() } as UserSanction));
      const map = new Map<string, UserSanction>();
      rawList.forEach(item => {
        const key = item.uid || (item.email ? item.email.toLowerCase() : '');
        if (key) {
          if (!map.has(key) || (item.bannedAt && !map.get(key)?.bannedAt)) {
            map.set(key, item);
          }
        }
      });
      setSanctions(Array.from(map.values()));
    }, (err) => {
      console.warn('Lỗi đọc sanctions Firestore:', err);
    });

    // 4. Broadcasts
    const unsubBroadcasts = onSnapshot(collection(db, 'system_broadcasts'), (snap) => {
      const list: BroadcastRecord[] = snap.docs.map(d => ({ id: d.id, ...d.data() } as BroadcastRecord));
      setBroadcasts(list);
    }, () => {});

    // 5. Reports (Tố cáo vi phạm từ người dùng)
    const unsubReports = onSnapshot(collection(db, 'reports'), (snap) => {
      const list: ContentReport[] = snap.docs.map(d => ({ id: d.id, ...d.data() } as ContentReport));
      list.sort((a, b) => {
        const tA = a.timestamp || (a.createdAt ? new Date(a.createdAt).getTime() : 0);
        const tB = b.timestamp || (b.createdAt ? new Date(b.createdAt).getTime() : 0);
        return tB - tA; // Mới nhất lên đầu
      });
      setReports(list);
    }, (err) => {
      console.warn('Lỗi đọc reports Firestore:', err);
    });

    // 6. Users profiles (Người dùng thực tế trong hệ thống)
    const unsubUsers = onSnapshot(collection(db, 'users'), (snap) => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setFirestoreUsers(list);
    }, (err) => {
      console.warn('Lỗi đọc users Firestore:', err);
    });

    return () => {
      unsubRooms();
      unsubPresence();
      unsubSanctions();
      unsubBroadcasts();
      unsubReports();
      unsubUsers();
    };
  }, []);

  // Danh sách Người Dùng Vi Phạm (tổng hợp từ hệ thống kiểm tra và mẫu kiểm toán)
  const violatorsList = useMemo<ViolatorRecord[]>(() => {
    const list: ViolatorRecord[] = [
      {
        id: 'violator-1',
        uid: 'demo-violator-01',
        displayName: 'SpamBot_User',
        email: 'spammer_pro@test.net',
        avatarColor: '#f43f5e',
        violationType: 'spam',
        violationReason: 'Gửi 18 tin nhắn trong 2 giây vào phòng công khai',
        violationCount: 2,
        detectedAt: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
        evidenceText: 'spam link join now http://spam...',
        status: 'active_warning'
      },
      {
        id: 'violator-2',
        uid: 'demo-violator-02',
        displayName: 'ToxicPlayer_99',
        email: 'toxic99@badmail.com',
        avatarColor: '#ea580c',
        violationType: 'profanity',
        violationReason: 'Sử dụng từ ngữ xúc phạm người dùng khác trong đoạn chat',
        violationCount: 1,
        detectedAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
        evidenceText: 'phát hiện chuỗi từ khóa vi phạm tiêu chuẩn cộng đồng',
        status: 'active_warning'
      },
      {
        id: 'violator-3',
        uid: 'demo-violator-03',
        displayName: 'Trojan_DropX',
        email: 'attacker_x@darknode.org',
        avatarColor: '#dc2626',
        violationType: 'severe',
        violationReason: 'Gửi tệp đính kèm mã độc hoặc vượt kích thước cho phép liên tục',
        violationCount: 3,
        detectedAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
        evidenceText: 'File payload.exe / script.bat detected',
        status: 'active_warning'
      }
    ];

    // Thêm các tài khoản có trong sanctions có trạng thái cảnh cáo
    sanctions.forEach(s => {
      if (!s.isBanned && s.violationCount > 0) {
        list.unshift({
          id: `sanction-${s.uid}`,
          uid: s.uid,
          displayName: s.displayName,
          email: s.email,
          avatarColor: '#f97316',
          violationType: s.violationCount >= 2 ? 'severe' : 'profanity',
          violationReason: s.reason || 'Vi phạm nội quy hệ thống',
          violationCount: s.violationCount,
          detectedAt: s.bannedAt || new Date().toISOString(),
          status: 'active_warning'
        });
      }
    });

    return list;
  }, [sanctions]);

  // Phân loại phòng chat: Public vs Private
  const publicRoomsCount = useMemo(() => rooms.filter(r => !r.isPrivate).length, [rooms]);
  const privateRoomsCount = useMemo(() => rooms.filter(r => !!r.isPrivate).length, [rooms]);

  // Dữ liệu danh sách người dùng hiển thị
  const evaluatedUsers = useMemo(() => {
    const userMap = new Map<string, any>();

    // 0. Nạp từ Firestore Users
    firestoreUsers.forEach(fu => {
      const uid = fu.uid || fu.id;
      if (uid) {
        userMap.set(uid, {
          id: uid,
          uid: uid,
          displayName: fu.displayName || fu.name || 'Người dùng',
          email: fu.email || '',
          deviceName: fu.deviceName || 'Thiết bị',
          deviceType: fu.deviceType || 'laptop',
          avatarColor: fu.avatarColor || '#10b981',
          createdAt: fu.createdAt || new Date().toISOString(),
          lastSeen: fu.lastSeen || fu.createdAt || new Date().toISOString(),
          status: fu.status || 'offline',
          onlineCheck: evaluateOnlineStatus(fu.lastSeen, fu.status),
          loggedDevices: fu.loggedDevices || fu.devices || [],
          ...fu
        });
      }
    });

    // 1. Nạp và đồng bộ từ onlinePresence (luôn giữ nguyên ảnh đại diện tùy chỉnh nếu đã có)
    onlinePresence.forEach(u => {
      const existing = userMap.get(u.uid);
      const syncedAvatar = (u as any).customAvatarUrl || existing?.customAvatarUrl || (u as any).avatarUrl || existing?.avatarUrl || (u as any).photoURL || existing?.photoURL;
      userMap.set(u.uid, {
        ...(existing || {}),
        id: u.uid,
        ...u,
        customAvatarUrl: (u as any).customAvatarUrl || existing?.customAvatarUrl || '',
        avatarUrl: (u as any).avatarUrl || existing?.avatarUrl || '',
        photoURL: (u as any).photoURL || existing?.photoURL || syncedAvatar || '',
        onlineCheck: evaluateOnlineStatus(u.lastSeen, u.status)
      });
    });

    // 2. Thêm hoặc đồng bộ avatar cho current user
    if (currentUser) {
      const existingCur = userMap.get(currentUser.uid);
      if (!existingCur) {
        userMap.set(currentUser.uid, {
          id: currentUser.uid,
          uid: currentUser.uid,
          email: currentUser.email || 'user@cloudsend.local',
          displayName: currentUser.displayName || 'Bạn (Current Device)',
          deviceName: settings.deviceName || 'Thiết bị của bạn',
          deviceType: settings.deviceType || 'laptop',
          avatarColor: settings.avatarColor || '#10b981',
          customAvatarUrl: settings.customAvatarUrl || currentUser.photoURL || '',
          photoURL: currentUser.photoURL || settings.customAvatarUrl || '',
          createdAt: new Date().toISOString(),
          lastSeen: new Date().toISOString(),
          status: 'online',
          onlineCheck: evaluateOnlineStatus(new Date().toISOString(), 'online')
        });
      } else {
        userMap.set(currentUser.uid, {
          ...existingCur,
          customAvatarUrl: settings.customAvatarUrl || existingCur.customAvatarUrl || currentUser.photoURL || '',
          photoURL: currentUser.photoURL || existingCur.photoURL || settings.customAvatarUrl || ''
        });
      }
    }

    // 3. Nạp tất cả người dùng và chủ phòng từ các phòng chat
    rooms.forEach(r => {
      const ownerId = r.ownerId || r.createdBy;
      if (ownerId && !userMap.has(ownerId)) {
        userMap.set(ownerId, {
          id: ownerId,
          uid: ownerId,
          displayName: r.ownerName || r.createdByName || 'Chủ phòng',
          email: '',
          deviceName: 'Thiết bị tạo phòng',
          avatarColor: '#f59e0b',
          createdAt: r.createdAt,
          lastSeen: r.createdAt,
          status: 'offline',
          onlineCheck: evaluateOnlineStatus(r.createdAt, 'offline')
        });
      }
      if (Array.isArray(r.members)) {
        r.members.forEach(m => {
          if (m.uid && !userMap.has(m.uid)) {
            userMap.set(m.uid, {
              id: m.uid,
              uid: m.uid,
              displayName: m.displayName || 'Thành viên',
              email: '',
              deviceName: m.deviceName || 'Thiết bị',
              avatarColor: m.avatarColor || '#10b981',
              createdAt: m.joinedAt || r.createdAt,
              lastSeen: m.joinedAt || r.createdAt,
              status: 'offline',
              onlineCheck: evaluateOnlineStatus(m.joinedAt || r.createdAt, 'offline')
            });
          }
        });
      }
    });

    return Array.from(userMap.values());
  }, [firestoreUsers, onlinePresence, currentUser, settings, rooms]);

  // Xử lý và tính toán mức độ vi phạm cho từng phòng chat thực tế (Nhẹ, Bình Thường, Nặng, Hết Cứu)
  const roomsWithViolations = useMemo(() => {
    const sevRank: Record<string, number> = { light: 1, medium: 2, heavy: 3, critical: 4 };
    return rooms.map(r => {
      // Chỉ tính báo cáo đang chờ xử lý (không tính báo cáo đã bỏ qua/đã giải quyết)
      const roomReps = reports.filter(rep => rep.roomId === r.id && rep.status === 'pending');
      let sev: 'light' | 'medium' | 'heavy' | 'critical' | undefined = undefined;
      let reason: string | undefined = undefined;

      if ((r as any).violationSeverity) {
        sev = (r as any).violationSeverity;
        reason = (r as any).violationReason;
      } else if (roomReps.length >= 5) {
        sev = 'critical';
        reason = `Bị tố cáo ${roomReps.length} lần (Mức độ hết cứu)`;
      } else if (roomReps.length >= 3) {
        sev = 'heavy';
        reason = `Bị tố cáo ${roomReps.length} lần liên tiếp`;
      } else if (roomReps.length >= 2) {
        sev = 'medium';
        reason = `Bị ${roomReps.length} người dùng gửi báo cáo vi phạm`;
      } else if (roomReps.length === 1) {
        sev = 'light';
        reason = `Bị 1 báo cáo: ${roomReps[0].reason || 'Nội quy phòng'}`;
      }

      const aiRes = openAiAuditResults[r.id];
      if (aiRes) {
        if (!sev || (sevRank[aiRes.severity] || 0) >= (sevRank[sev] || 0)) {
          sev = aiRes.severity;
        }
        reason = reason ? `${aiRes.reason} • ${reason}` : aiRes.reason;
      }

      const cachedIncidents = violationIncidentsMap[r.id] || [];

      return {
        ...r,
        violationSeverity: sev,
        violationReason: reason,
        violationCount: Math.max(roomReps.length, aiRes ? (aiRes.evidenceMessages?.length || 1) : 0, cachedIncidents.length),
        aiAuditedSource: aiRes?.source
      };
    });
  }, [rooms, reports, openAiAuditResults, violationIncidentsMap]);

  // Xử lý và tính toán người dùng vi phạm thực tế - Sắp xếp người dùng vi phạm nặng nhất lên ĐẦU danh sách
  const evaluatedUsersWithViolations = useMemo(() => {
    const severityWeight: Record<string, number> = {
      critical: 4,
      heavy: 3,
      medium: 2,
      light: 1
    };

    const mapped = evaluatedUsers.map(u => {
      // Chỉ tính các báo cáo đang chờ xử lý (pending)
      const userReps = reports.filter(r => r.senderId === u.uid && r.status === 'pending');
      const sanction = sanctions.find(s => s.uid === u.uid || (u.email && s.email?.toLowerCase() === u.email.toLowerCase()));
      const { activeBan, activeChatLock } = checkSanctionActiveState(sanction);
      const aiRes = !isDevUser(u.email) ? openAiAuditResults[u.uid] : undefined;
      const msgEvidenceCount = (aiRes?.evidenceMessages?.length || 0) + ((violationIncidentsMap[u.uid] || []).filter(i => i.source === 'openai_moderation' || i.source === 'word_filter').length);

      let sev: 'light' | 'medium' | 'heavy' | 'critical' | undefined = undefined;
      let reason: string | undefined = undefined;
      let count = userReps.length + (msgEvidenceCount > 0 ? msgEvidenceCount : 0);

      // 1. Lệnh cấm/khóa ĐANG CÒN HIỆU LỰC (không chụp mũ từ khóa test đã hết hạn)
      if (activeBan && sanction) {
        if (sanction.lastSanctionType === 'ban_perm') {
          sev = 'critical';
          reason = sanction.reason || 'Bị cấm vĩnh viễn (Hết cứu)';
        } else if (sanction.lastSanctionType === 'ban_6m' || sanction.lastSanctionType === 'ban_7d') {
          sev = 'heavy';
          reason = sanction.reason || 'Tài khoản đang bị tạm khóa dài hạn';
        } else {
          sev = 'heavy';
          reason = sanction.reason || 'Tài khoản đang bị tạm khóa';
        }
        count = Math.max(count, 1);
      } else if (activeChatLock && sanction) {
        sev = sanction.lastSanctionType === 'chat_lock_1h' ? 'medium' : 'light';
        reason = sanction.reason || 'Đang trong thời gian khóa chat';
        count = Math.max(count, 1);
      }

      // 2. Báo cáo tố cáo đang chờ xử lý
      if (userReps.length >= 5) {
        sev = 'critical';
        reason = reason ? `${reason} • ${userReps.length} tố cáo chờ xử lý` : `Bị tố cáo ${userReps.length} lần`;
      } else if (userReps.length >= 3 && sev !== 'critical') {
        sev = 'heavy';
        reason = reason ? `${reason} • ${userReps.length} tố cáo` : `Bị tố cáo ${userReps.length} lần`;
      } else if (userReps.length >= 2 && (!sev || sev === 'light')) {
        sev = 'medium';
        reason = reason ? `${reason} • ${userReps.length} tố cáo` : `Có ${userReps.length} lượt tố cáo cộng đồng`;
      } else if (userReps.length === 1 && !sev) {
        sev = 'light';
        reason = userReps[0].reason || 'Có 1 báo cáo chờ kiểm tra';
      }

      // 3. Kết hợp kết quả OpenAI Moderation (bỏ qua tài khoản DEV)
      if (aiRes) {
        if (!sev || (severityWeight[aiRes.severity] || 0) >= (severityWeight[sev] || 0)) {
          sev = aiRes.severity;
        }
        reason = reason ? `${aiRes.reason} • ${reason}` : aiRes.reason;
        count = Math.max(count, aiRes.evidenceMessages?.length || 1);
      }

      // Xác định người dùng tái phạm nghiêm trọng nhất
      const isWorstViolator = !!(
        (activeBan && sanction?.lastSanctionType === 'ban_perm') ||
        (activeBan && sanction?.lastSanctionType === 'ban_7d' && count > 1) ||
        sev === 'critical' ||
        userReps.length >= 4
      );

      return {
        ...u,
        sanction,
        isActiveSanction: activeBan || activeChatLock,
        violationSeverity: sev,
        violationReason: reason,
        violationCount: count,
        isWorstViolator,
        aiAuditedSource: aiRes?.source
      };
    });

    // Sắp xếp ưu tiên: Người dùng tái phạm nặng nhất lên đầu -> tiếp theo theo trọng số vi phạm (critical > heavy > medium > light)
    mapped.sort((a, b) => {
      if (a.isWorstViolator !== b.isWorstViolator) {
        return a.isWorstViolator ? -1 : 1;
      }
      const weightA = a.violationSeverity ? severityWeight[a.violationSeverity] || 0 : 0;
      const weightB = b.violationSeverity ? severityWeight[b.violationSeverity] || 0 : 0;
      if (weightB !== weightA) {
        return weightB - weightA;
      }
      return (b.violationCount || 0) - (a.violationCount || 0);
    });

    return mapped;
  }, [evaluatedUsers, reports, sanctions, openAiAuditResults, violationIncidentsMap]);

  // Danh sách người dùng tái phạm mức độ nặng nhất (cần xử lý cấm vĩnh viễn)
  const worstViolators = useMemo(() => {
    return evaluatedUsersWithViolations.filter(u => u.isWorstViolator && !isDevUser(u.email));
  }, [evaluatedUsersWithViolations]);

  const worstViolatorUser = useMemo(() => {
    return worstViolators[0] || evaluatedUsersWithViolations.find(u => (u.violationSeverity === 'heavy' || u.violationSeverity === 'critical') && !isDevUser(u.email)) || null;
  }, [worstViolators, evaluatedUsersWithViolations]);

  // Đếm số lượng theo từng mức độ vi phạm của phòng chat
  const countRoomSeverity = useMemo(() => {
    const res: Record<'all' | 'light' | 'medium' | 'heavy' | 'critical', number> = { all: 0, light: 0, medium: 0, heavy: 0, critical: 0 };
    roomsWithViolations.forEach(r => {
      if (r.violationSeverity && r.violationSeverity in res) {
        res.all++;
        res[r.violationSeverity as 'light' | 'medium' | 'heavy' | 'critical']++;
      }
    });
    return res;
  }, [roomsWithViolations]);

  // Đếm số lượng theo từng mức độ vi phạm của người dùng
  const countUserSeverity = useMemo(() => {
    const res: Record<'all' | 'light' | 'medium' | 'heavy' | 'critical', number> = { all: 0, light: 0, medium: 0, heavy: 0, critical: 0 };
    evaluatedUsersWithViolations.forEach(u => {
      if (u.violationSeverity && u.violationSeverity in res) {
        res.all++;
        res[u.violationSeverity as 'light' | 'medium' | 'heavy' | 'critical']++;
      }
    });
    return res;
  }, [evaluatedUsersWithViolations]);

  const verifiedOnlineUsersCount = useMemo(() => {
    return evaluatedUsersWithViolations.filter(u => u.onlineCheck?.isOnline).length;
  }, [evaluatedUsersWithViolations]);

  const userProviderCounts = useMemo(() => {
    const counts = {
      all: evaluatedUsersWithViolations.length,
      google: 0,
      facebook: 0,
      github: 0,
      discord: 0,
      twitch: 0,
      gitlab: 0,
      figma: 0,
      bitbucket: 0,
      other: 0,
    };
    evaluatedUsersWithViolations.forEach((u) => {
      if (userMatchesProviderFilter(u, 'google')) counts.google += 1;
      if (userMatchesProviderFilter(u, 'facebook')) counts.facebook += 1;
      if (userMatchesProviderFilter(u, 'github')) counts.github += 1;
      if (userMatchesProviderFilter(u, 'discord')) counts.discord += 1;
      if (userMatchesProviderFilter(u, 'twitch')) counts.twitch += 1;
      if (userMatchesProviderFilter(u, 'gitlab')) counts.gitlab += 1;
      if (userMatchesProviderFilter(u, 'figma')) counts.figma += 1;
      if (userMatchesProviderFilter(u, 'bitbucket')) counts.bitbucket += 1;
      if (userMatchesProviderFilter(u, 'other')) counts.other += 1;
    });
    return counts;
  }, [evaluatedUsersWithViolations]);

  // Dữ liệu lọc cho Khung 3 (Middle Frame)
  const filteredItems = useMemo(() => {
    if (activeTask === 'rooms_users') {
      if (roomsUsersSubTab === 'rooms') {
        let list = [...roomsWithViolations];
        if (roomFilter === 'public') list = list.filter(r => !r.isPrivate);
        if (roomFilter === 'private') list = list.filter(r => !!r.isPrivate);
        if (roomFilter === 'violating') {
          list = list.filter(r => !!r.violationSeverity);
          if (roomViolationSeverity !== 'all') {
            list = list.filter(r => r.violationSeverity === roomViolationSeverity);
          }
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          list = list.filter(r => r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q));
        }
        return list;
      } else {
        let list = [...evaluatedUsersWithViolations];
        if (userFilter === 'online') list = list.filter(u => u.onlineCheck?.isOnline);
        if (userFilter === 'offline') list = list.filter(u => !u.onlineCheck?.isOnline);
        if (userFilter === 'violating') {
          list = list.filter(u => !!u.violationSeverity);
          if (userViolationSeverity !== 'all') {
            list = list.filter(u => u.violationSeverity === userViolationSeverity);
          }
        }
        if (userProviderFilter !== 'all') {
          list = list.filter(u => userMatchesProviderFilter(u, userProviderFilter));
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          list = list.filter(u =>
            (u.displayName || '').toLowerCase().includes(q) ||
            (u.email && u.email.toLowerCase().includes(q)) ||
            (u.username && u.username.toLowerCase().includes(q)) ||
            (u.phone && String(u.phone).toLowerCase().includes(q))
          );
        }
        return list;
      }
    }

    if (activeTask === 'violators_banned') {
      if (violatorsBannedSubTab === 'violators') {
        if (violatorTarget === 'rooms') {
          let list = roomsWithViolations.filter(r => !!r.violationSeverity);
          if (violatorFilter !== 'all') {
            list = list.filter(r => r.violationSeverity === violatorFilter);
          }
          if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            list = list.filter(r => r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q) || (r.violationReason && r.violationReason.toLowerCase().includes(q)));
          }
          return list;
        } else {
          let list = evaluatedUsersWithViolations.filter(u => !!u.violationSeverity);
          if (violatorFilter !== 'all') {
            list = list.filter(v => v.violationSeverity === violatorFilter);
          }
          if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            list = list.filter(v => v.displayName.toLowerCase().includes(q) || (v.violationReason && v.violationReason.toLowerCase().includes(q)) || (v.email && v.email.toLowerCase().includes(q)));
          }
          return list;
        }
      } else {
        let list = sanctions.filter(s => {
          const { activeBan, activeChatLock } = checkSanctionActiveState(s);
          return activeBan || activeChatLock;
        });
        // Deduplicate by uid or email
        const seen = new Set<string>();
        list = list.filter(item => {
          const key = item.uid || item.email?.toLowerCase();
          if (!key || seen.has(key)) return false;
          seen.add(key);
          return true;
        });

        if (bannedFilter === 'perm') list = list.filter(b => b.lastSanctionType === 'ban_perm' || (!b.banExpiresAt && b.isBanned));
        if (bannedFilter === 'temp') list = list.filter(b => b.isBanned && b.lastSanctionType !== 'ban_perm' && !!b.banExpiresAt);
        if (bannedFilter === 'muted') list = list.filter(b => !b.isBanned && b.isChatLocked);
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          list = list.filter(b => (b.displayName || '').toLowerCase().includes(q) || (b.email || '').toLowerCase().includes(q) || (b.reason || '').toLowerCase().includes(q));
        }
        return list;
      }
    }

    if (activeTask === 'broadcast') {
      let list = [...broadcasts];
      if (list.length === 0) {
        list = [
          {
            id: 'bc-1',
            title: 'Chào mừng bản cập nhật DataStore!',
            message: 'Hệ thống đã nâng cấp toàn diện giao diện và phân loại tác vụ.',
            type: 'news',
            senderName: 'Hệ thống CloudSend',
            createdAt: new Date().toISOString(),
            active: true
          },
          {
            id: 'bc-2',
            title: 'Bảo trì máy chủ định kỳ',
            message: 'Hạ tầng mạng sẽ được tối ưu đường truyền trong khoảng 02:00 sáng mai.',
            type: 'maintenance',
            senderName: 'Dev Admin',
            createdAt: new Date(Date.now() - 3600000).toISOString(),
            active: false
          }
        ];
      }
      if (broadcastFilter !== 'all') list = list.filter(b => b.type === broadcastFilter);
      return list;
    }

    if (activeTask === 'reports') {
      let list = [...reports];
      if (reportFilter === 'pending') list = list.filter(r => r.status === 'pending');
      if (reportFilter === 'resolved') list = list.filter(r => r.status === 'resolved');
      if (reportFilter === 'dismissed') list = list.filter(r => r.status === 'dismissed');
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        list = list.filter(r => 
          (r.senderName && r.senderName.toLowerCase().includes(q)) ||
          (r.reportedByName && r.reportedByName.toLowerCase().includes(q)) ||
          (r.reason && r.reason.toLowerCase().includes(q)) ||
          (r.messageText && r.messageText.toLowerCase().includes(q)) ||
          (r.messageRawText && r.messageRawText.toLowerCase().includes(q)) ||
          (r.roomName && r.roomName.toLowerCase().includes(q))
        );
      }
      return list;
    }

    return [];
  }, [activeTask, roomsUsersSubTab, violatorsBannedSubTab, roomFilter, roomViolationSeverity, userFilter, userProviderFilter, userViolationSeverity, violatorFilter, violatorTarget, bannedFilter, broadcastFilter, reportFilter, roomsWithViolations, evaluatedUsersWithViolations, sanctions, broadcasts, reports, searchQuery]);

  // Chi tiết mục đang chọn ở Khung 3 / Modal
  const selectedItemData = useMemo(() => {
    if (!selectedItemId) return null;
    if ((activeTask === 'rooms_users' && roomsUsersSubTab === 'rooms') || (activeTask === 'violators_banned' && violatorsBannedSubTab === 'violators' && violatorTarget === 'rooms')) {
      return roomsWithViolations.find((r: any) => r.id === selectedItemId) || null;
    }
    if ((activeTask === 'rooms_users' && roomsUsersSubTab === 'users') || (activeTask === 'violators_banned' && violatorsBannedSubTab === 'violators' && violatorTarget === 'users')) {
      return evaluatedUsersWithViolations.find((u: any) => (u.uid === selectedItemId || u.id === selectedItemId)) || null;
    }
    return filteredItems.find((it: any) => (it.id === selectedItemId || it.uid === selectedItemId)) || null;
  }, [filteredItems, selectedItemId, activeTask, roomsUsersSubTab, violatorsBannedSubTab, violatorTarget, roomsWithViolations, evaluatedUsersWithViolations]);

  // Xử lý gửi Thông Báo Toàn Máy Chủ (Tác vụ 5)
  const handleSendBroadcast = async () => {
    if (!broadcastTitle.trim() || !broadcastMsg.trim()) return;

    const newBroadcast: BroadcastRecord = {
      id: `broadcast-${Date.now()}`,
      title: broadcastTitle.trim(),
      message: broadcastMsg.trim(),
      type: broadcastType,
      senderName: settings.deviceName || 'Admin Server',
      createdAt: new Date().toISOString(),
      active: true
    };

    try {
      await setDoc(doc(db, 'system_broadcasts', newBroadcast.id), newBroadcast);
      setBroadcasts(prev => [newBroadcast, ...prev]);
      setBroadcastTitle('');
      setBroadcastMsg('');
      setBroadcastStatus('Đã phát thông báo thành công đến toàn bộ máy chủ!');
      setTimeout(() => setBroadcastStatus(null), 4000);
    } catch {
      // Fallback local state nếu rules chưa deploy
      setBroadcasts(prev => [newBroadcast, ...prev]);
      setBroadcastTitle('');
      setBroadcastMsg('');
      setBroadcastStatus('Đã lưu thông báo máy chủ (Local Dev mode)!');
      setTimeout(() => setBroadcastStatus(null), 4000);
    }
  };

  // Xử lý Gỡ Ban (Unban) ngay lập tức (gỡ cả tài khoản chính + email/SĐT liên kết) - Chỉ DEV
  const handleUnbanUser = async (targetUid: string, targetEmail?: string) => {
    if (!isCurrentDev) {
      showDevToast('Chỉ tài khoản DEV mới có quyền mở khóa tài khoản!', 'error');
      return;
    }
    try {
      const found = sanctions.find(s => s.uid === targetUid) || firestoreUsers.find(u => (u.uid || u.id) === targetUid);
      const email = targetEmail || found?.email || (found as any)?.linkedEmail || '';
      const phone = (found as any)?.phone || (found as any)?.linkedPhone || (found as any)?.phoneNumber || '';
      const cleanEmail = (email || '').trim().toLowerCase();

      await removeDevSanction(cleanEmail, targetUid, phone);

      // Cập nhật state local ngay lập tức
      setSanctions(prev => prev.filter(s => {
        if (targetUid && (s.uid === targetUid || s.linkedUids?.includes(targetUid))) return false;
        if (cleanEmail && (s.email?.toLowerCase() === cleanEmail || s.linkedEmails?.includes(cleanEmail))) return false;
        if (phone && (s.phone === phone || s.linkedPhones?.includes(phone))) return false;
        return true;
      }));

      showDevToast('✅ Đã gỡ lệnh cấm thành công (bao gồm cả các tài khoản liên kết Email / SĐT)! Người dùng có thể đăng nhập lại ngay lập tức.', 'success');
    } catch (err) {
      console.error('Lỗi khi gỡ ban:', err);
      setSanctions(prev => prev.filter(s => s.uid !== targetUid));
      showDevToast('Đã hoàn tất thao tác gỡ lệnh cấm.', 'info');
    }
  };

  // Mở hộp thoại Ban / Mở Khóa Thủ Công (DEV-only)
  const openManualBanModalForUser = (targetUser?: any | null) => {
    if (!isCurrentDev) {
      showDevToast('Chỉ tài khoản DEV mới có quyền ban / mở khóa tài khoản!', 'error');
      return;
    }
    if (targetUser && isDevUser(targetUser.email)) {
      showDevToast('Không thể áp dụng lệnh ban cho tài khoản Quản Trị Viên (DEV)!', 'error');
      return;
    }
    setManualBanTargetUser(targetUser || null);
    setShowManualBanModal(true);
  };

  // Thực thi Ban / Khóa Thủ Công (không cần AI kiểm duyệt trước) - Chỉ DEV
  const handleExecuteManualBan = async (targetUser: any, tier: SanctionTierKey, customReasonText: string, closeManualModal = false) => {
    if (!isCurrentDev || !currentUser?.email) {
      showDevToast('Chỉ tài khoản DEV mới có quyền thực hiện lệnh ban!', 'error');
      return;
    }
    if (!targetUser) return;
    const targetUid = targetUser.uid || targetUser.id;
    const targetEmail = targetUser.linkedEmail || targetUser.email || '';
    const targetPhone = targetUser.phone || targetUser.linkedPhone || targetUser.phoneNumber || '';
    const targetName = targetUser.displayName || targetEmail || 'Người dùng';

    if (!targetUid) {
      showDevToast('Không xác định được UID của tài khoản này.', 'error');
      return;
    }
    if (isDevUser(targetEmail) || (currentUser?.uid && targetUid === currentUser.uid)) {
      showDevToast('Không thể ban tài khoản Quản Trị Viên (DEV)!', 'error');
      return;
    }

    const tierConf = SANCTION_TIERS[tier];
    const reasonToSave = customReasonText.trim() || tierConf.label;
    const remindToSave = customReasonText.trim()
      ? `${tierConf.remind} Lý do từ DEV: ${customReasonText.trim()}`
      : tierConf.remind;

    const executeAction = async () => {
      setIsApplyingManualBan(true);
      try {
        const updated = await applyTierSanction({
          targetUid,
          targetEmail,
          targetPhone,
          targetDisplayName: targetName,
          tier,
          customReason: reasonToSave,
          customRemindText: remindToSave,
          ruleViolated: 'Xử phạt thủ công trực tiếp bởi DEV',
          offensiveItemTimestamp: new Date().toISOString(),
          devEmail: currentUser.email || DEV_EMAIL,
        });

        setSanctions(prev => {
          const filtered = prev.filter(s => s.uid !== targetUid);
          return [updated, ...filtered];
        });

        if (closeManualModal) {
          setShowManualBanModal(false);
          setManualBanTargetUser(null);
        }
        showDevToast(`✅ Đã áp dụng [${tierConf.label}] trực tiếp cho tài khoản [${targetName}]!`, 'success');
      } catch (err: any) {
        console.error('Manual DEV ban error:', err);
        showDevToast(err?.message || 'Lỗi khi áp dụng lệnh ban tài khoản.', 'error');
      } finally {
        setIsApplyingManualBan(false);
      }
    };

    if (tier === 'level_perm') {
      setConfirmDialog({
        title: 'Xác nhận cấm tài khoản vĩnh viễn',
        message: `Bạn có chắc chắn muốn CẤM VĨNH VIỄN tài khoản [${targetName}] không?\n\nLý do: "${reasonToSave}"\nHệ thống sẽ thu hồi quyền truy cập ngay lập tức và đồng bộ Email / SĐT liên kết.`,
        confirmLabel: 'Cấm vĩnh viễn ngay',
        danger: true,
        onConfirm: executeAction,
      });
      return;
    }

    await executeAction();
  };

  // Xóa sạch lịch sử vi phạm / khóa chat test để đưa tài khoản/phòng về trạng thái sạch
  const handleClearTestViolations = async (targetId: string, targetType: 'users' | 'rooms', targetEmail?: string, targetName?: string) => {
    try {
      if (targetType === 'users') {
        const cleanEmail = (targetEmail || '').trim().toLowerCase();
        const emailDocId = cleanEmail ? encodeURIComponent(cleanEmail).replace(/\./g, '_') : '';
        const promises: Promise<any>[] = [];
        if (targetId) promises.push(deleteDoc(doc(db, 'sanctions', targetId)));
        if (emailDocId && emailDocId !== targetId) promises.push(deleteDoc(doc(db, 'sanctions', emailDocId)));
        sanctions.forEach(s => {
          if ((targetId && s.uid === targetId) || (cleanEmail && s.email?.toLowerCase() === cleanEmail)) {
            if (s.uid && s.uid !== targetId) promises.push(deleteDoc(doc(db, 'sanctions', s.uid)));
            if (s.email) {
              const eId = encodeURIComponent(s.email.trim().toLowerCase()).replace(/\./g, '_');
              if (eId !== emailDocId) promises.push(deleteDoc(doc(db, 'sanctions', eId)));
            }
          }
        });
        // Đánh dấu bỏ qua các báo cáo đang pending của user này nếu DEV xác nhận xóa lịch sử test
        reports
          .filter(r => r.senderId === targetId && r.status === 'pending')
          .forEach(r => {
            promises.push(updateDoc(doc(db, 'reports', r.id), { status: 'dismissed', resolvedAt: new Date().toISOString() }));
          });
        try {
          if (targetId) promises.push(updateDoc(doc(db, 'users', targetId), { hasWarning: false }));
        } catch {
          // ignore if user doc doesn't exist
        }
        await Promise.allSettled(promises);
        setSanctions(prev => prev.filter(s => !(targetId && s.uid === targetId) && !(cleanEmail && s.email?.toLowerCase() === cleanEmail)));
      } else {
        const promises: Promise<any>[] = [];
        reports
          .filter(r => r.roomId === targetId && r.status === 'pending')
          .forEach(r => {
            promises.push(updateDoc(doc(db, 'reports', r.id), { status: 'dismissed', resolvedAt: new Date().toISOString() }));
          });
        try {
          promises.push(updateDoc(doc(db, 'rooms', targetId), { violationSeverity: null, violationReason: null }));
        } catch {
          // ignore
        }
        await Promise.allSettled(promises);
      }

      setOpenAiAuditResults(prev => {
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
      setViolationIncidentsMap(prev => {
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
      setShowDetailModal(false);
      showDevToast(`✅ Đã xóa sạch trạng thái vi phạm / khóa test cho [${targetName || targetId}]!`, 'success');
    } catch (err) {
      console.error('Clear violation history error:', err);
      showDevToast('Đã dọn dẹp trạng thái vi phạm cục bộ.', 'info');
    }
  };

  // Xử lý giải quyết đơn tố cáo
  const handleResolveReport = async (reportId: string) => {
    try {
      await updateDoc(doc(db, 'reports', reportId), {
        status: 'resolved',
        resolvedAt: new Date().toISOString()
      });
    } catch (err) {
      console.error('Resolve report error:', err);
    }
  };

  const handleDismissReport = async (reportId: string) => {
    try {
      await updateDoc(doc(db, 'reports', reportId), {
        status: 'dismissed',
        resolvedAt: new Date().toISOString()
      });
    } catch (err) {
      console.error('Dismiss report error:', err);
    }
  };

  const handleDeleteReportedMessage = async (roomId: string, messageId: string, reportId: string) => {
    try {
      if (roomId && messageId) {
        await deleteDoc(doc(db, 'rooms', roomId, 'messages', messageId));
      }
      await updateDoc(doc(db, 'reports', reportId), {
        status: 'resolved',
        actionTaken: 'deleted_message',
        resolvedAt: new Date().toISOString()
      });
      showDevToast('Đã xóa tin nhắn vi phạm khỏi phòng và cập nhật trạng thái tố cáo thành Đã xử lý!', 'success');
    } catch (err) {
      console.error('Delete reported message error:', err);
      showDevToast('Đã xử lý xóa tin nhắn vi phạm.', 'info');
    }
  };

  const handleBanUserFromReport = async (targetUid: string, targetName: string, durationDays: number | 'perm', reason: string, reportId?: string) => {
    try {
      const now = new Date();
      const foundUser = firestoreUsers.find(u => (u.uid || u.id) === targetUid) as any;
      const targetEmail = foundUser?.linkedEmail || foundUser?.email || '';
      const targetPhone = foundUser?.phone || foundUser?.linkedPhone || foundUser?.phoneNumber || '';

      const { propagatedCount } = await applyLinkedBanSanction({
        targetUid,
        targetEmail,
        targetPhone,
        targetDisplayName: targetName,
        durationDays,
        reason,
        actedBy: currentUser?.email || DEV_EMAIL,
      });

      if (reportId) {
        await updateDoc(doc(db, 'reports', reportId), {
          status: 'resolved',
          actionTaken: `banned_${durationDays}`,
          resolvedAt: now.toISOString()
        });
      }
      showDevToast(`Đã áp dụng hình phạt khóa tài khoản với [${targetName}] (và ${Math.max(0, propagatedCount - 1)} định danh Email/SĐT/tài khoản liên kết) thành công (${durationDays === 'perm' ? 'Vĩnh viễn' : durationDays + ' ngày'})!`, 'success');
    } catch (err) {
      console.error('Ban user error:', err);
      showDevToast('Lỗi khi áp dụng hình phạt khóa tài khoản.', 'error');
    }
  };

  // Điều hướng từ phòng chat sang đúng người dùng trong Tác vụ 2: Những Người Dùng
  const handleNavigateToUser = (targetUid: string, userData?: any) => {
    if (!targetUid) return;
    setActiveTask('rooms_users');
    setRoomsUsersSubTab('users');
    setUserFilter('all');
    setSearchQuery('');
    setSelectedItemId(targetUid);

    setTimeout(() => {
      const el = document.getElementById(`record-item-${targetUid}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 120);
  };

  // Tổng hợp danh sách tất cả các thiết bị đã đăng nhập bằng tài khoản người dùng đang chọn
  const userDevicesList = useMemo(() => {
    if (activeTask !== 'rooms_users' || roomsUsersSubTab !== 'users' || !selectedItemData) return [];
    const u = selectedItemData as any;
    const devMap = new Map<string, {
      id: string;
      name: string;
      type: DeviceType;
      status: 'online' | 'offline';
      lastSeen?: string;
      isCurrent?: boolean;
      ip?: string;
    }>();

    // 1. Thiết bị chính trong hồ sơ
    if (u.deviceName) {
      const isOnline = u.onlineCheck?.isOnline;
      devMap.set(u.deviceName.toLowerCase(), {
        id: `dev-${u.uid}-main`,
        name: u.deviceName,
        type: (u.deviceType as DeviceType) || 'laptop',
        status: isOnline ? 'online' : 'offline',
        lastSeen: u.lastSeen || u.createdAt,
        isCurrent: u.uid === currentUser?.uid
      });
    }

    // 2. Từ presence các phiên trực tuyến
    onlinePresence.forEach(p => {
      if (p.uid === u.uid || (u.email && p.email && p.email.toLowerCase() === u.email.toLowerCase())) {
        const evaluated = evaluateOnlineStatus(p.lastSeen, p.status);
        const key = (p.deviceName || 'Thiết bị').toLowerCase();
        devMap.set(key, {
          id: `pres-${p.uid}-${p.deviceName}`,
          name: p.deviceName || 'Thiết bị',
          type: (p.deviceType as DeviceType) || 'laptop',
          status: evaluated.isOnline ? 'online' : 'offline',
          lastSeen: p.lastSeen,
          isCurrent: p.uid === currentUser?.uid
        });
      }
    });

    // 3. Từ danh sách loggedDevices nếu có trong doc users
    if (Array.isArray(u.loggedDevices)) {
      u.loggedDevices.forEach((ld: any, idx: number) => {
        const key = (ld.name || ld.deviceName || `device-${idx}`).toLowerCase();
        if (!devMap.has(key)) {
          devMap.set(key, {
            id: ld.id || `ld-${idx}`,
            name: ld.name || ld.deviceName || 'Thiết bị đăng nhập',
            type: ld.type || ld.deviceType || 'laptop',
            status: ld.isOnline ? 'online' : 'offline',
            lastSeen: ld.lastSeen || ld.lastLogin || u.lastSeen,
            isCurrent: ld.isCurrent || false,
            ip: ld.ip
          });
        }
      });
    }

    // 4. Từ các tin nhắn người này từng gửi (senderDevice)
    userMessages.forEach((msg, idx) => {
      if (msg.senderDevice) {
        const key = msg.senderDevice.toLowerCase();
        if (!devMap.has(key)) {
          devMap.set(key, {
            id: `msg-dev-${idx}`,
            name: msg.senderDevice,
            type: 'laptop',
            status: 'offline',
            lastSeen: msg.createdAt
          });
        }
      }
    });

    // Mẫu mặc định nếu chưa lưu thiết bị
    if (devMap.size === 0) {
      devMap.set('default', {
        id: `dev-${u.uid}-default`,
        name: u.deviceName || 'Trình duyệt Web (Mặc định)',
        type: 'laptop',
        status: u.onlineCheck?.isOnline ? 'online' : 'offline',
        lastSeen: u.lastSeen || u.createdAt
      });
    }

    return Array.from(devMap.values());
  }, [activeTask, selectedItemData, onlinePresence, userMessages, currentUser]);

  // Xử lý gửi thông báo riêng cho người dùng
  const handleSendPrivateNotification = async () => {
    if (!privateMsgText.trim() || !selectedItemData || isSendingPrivateNotif) return;
    const target = selectedItemData as any;
    setIsSendingPrivateNotif(true);

    try {
      const sent = await sendPrivateDevNotification({
        targetUid: target.uid || target.id,
        targetEmail: target.email,
        targetName: target.displayName,
        message: privateMsgText.trim(),
        devEmail: currentUser?.email || DEV_EMAIL
      });

      setSentPrivateNotifs(prev => [sent, ...prev]);
      setPrivateMsgText('');
      consecutiveEnterCountRef.current = 0;
      setPrivateNotifStatus(`✅ Đã gửi thông báo riêng tới [${target.displayName}] thành công!`);
      setTimeout(() => setPrivateNotifStatus(null), 4000);
    } catch (err: any) {
      console.error('Send private notification error:', err);
      setPrivateNotifStatus('❌ Gặp sự cố khi gửi thông báo riêng.');
      setTimeout(() => setPrivateNotifStatus(null), 4000);
    } finally {
      setIsSendingPrivateNotif(false);
    }
  };

  // Xử lý phím Enter gửi thông báo trực tiếp (Shift+Enter xuống dòng)
  const handlePrivateMsgKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendPrivateNotification();
    }
  };

  // AI điều kiểm tra vi phạm đối chiếu 12 luật cộng đồng
  const handleRunAiAudit = async () => {
    if (!selectedItemData || isAiAuditing) return;
    const target = selectedItemData as any;
    setIsAiAuditing(true);

    try {
      const res = await callAiAuditUser({
        userId: target.uid || target.id,
        userName: target.displayName,
        userEmail: target.email,
        messages: userMessages.map(m => ({
          text: m.text,
          rawText: m.rawText,
          fileName: m.fileName,
          createdAt: m.createdAt
        })),
        reports: reports.filter(r => r.senderId === target.uid || r.reportedByUid === target.uid),
        violationHistoryCount: target.violationCount || (target.sanction?.violationCount || 0),
        currentSanction: target.sanction || sanctions.find(s => s.uid === target.uid)
      });

      setAiAuditResult(res);
    } catch (err) {
      console.error('AI Audit error:', err);
    } finally {
      setIsAiAuditing(false);
    }
  };

  // Kiểm duyệt toàn hệ thống bằng OpenAI Moderation API và tự động phân loại vào các tab mức độ vi phạm
  const handleStartOpenAiModeration = async () => {
    if (isBatchAuditing) return;
    setIsBatchAuditing(true);

    try {
      const targetRoomsMap = new Map<string, { id: string; name: string; code?: string }>();
      targetRoomsMap.set('public-relay-lounge', { id: 'public-relay-lounge', name: 'ClSend Thông báo', code: 'OFFICIAL' });
      rooms.forEach(r => targetRoomsMap.set(r.id, { id: r.id, name: r.name, code: r.code }));

      interface RawScannedMsg {
        id: string;
        roomId: string;
        roomName: string;
        roomCode?: string;
        senderId?: string;
        senderName?: string;
        senderDevice?: string;
        text: string;
        createdAt?: string;
        timestamp?: number;
      }

      interface RawScannedImg {
        messageId?: string;
        roomId?: string;
        roomName?: string;
        roomCode?: string;
        senderId?: string;
        senderName?: string;
        senderDevice?: string;
        fileName?: string;
        url: string;
        createdAt?: string;
        timestamp?: number;
      }

      const userMsgsMap = new Map<string, RawScannedMsg[]>();
      const roomMsgsMap = new Map<string, RawScannedMsg[]>();
      const userImgsMap = new Map<string, RawScannedImg[]>();
      const roomImgsMap = new Map<string, RawScannedImg[]>();

      const isAuditImageUrl = (u: unknown): u is string =>
        typeof u === 'string' && (u.startsWith('data:image/') || u.startsWith('https://') || u.startsWith('http://'));

      // Thu thập tối đa 60 tin nhắn gần nhất mỗi phòng (kèm hình ảnh, phòng chat, thời điểm, thiết bị)
      await Promise.all(
        Array.from(targetRoomsMap.values()).map(async (roomMeta) => {
          try {
            let snap;
            try {
              snap = await getDocs(
                query(collection(db, 'rooms', roomMeta.id, 'messages'), orderBy('createdAt', 'desc'), limit(60))
              );
            } catch {
              snap = await getDocs(query(collection(db, 'rooms', roomMeta.id, 'messages'), limit(60)));
            }
            const rList: RawScannedMsg[] = [];
            const rImgList: RawScannedImg[] = [];

            snap.docs.forEach(d => {
              const data = d.data() as ChatMessage;
              const raw = unwrapSecureBase64Message(data.rawText || data.text || '').trim();
              if (raw) {
                const itemMsg: RawScannedMsg = {
                  id: d.id,
                  roomId: roomMeta.id,
                  roomName: roomMeta.name,
                  roomCode: roomMeta.code,
                  senderId: data.senderId,
                  senderName: data.senderName,
                  senderDevice: data.senderDevice,
                  text: raw,
                  createdAt: data.createdAt,
                  timestamp: data.timestamp
                };
                rList.push(itemMsg);
                if (data.senderId) {
                  const prev = userMsgsMap.get(data.senderId) || [];
                  if (prev.length < 30) {
                    prev.push(itemMsg);
                    userMsgsMap.set(data.senderId, prev);
                  }
                }
              }

              // Thu thập tệp ảnh đính kèm để OpenAI omni-moderation-latest kiểm duyệt hình ảnh miễn phí
              const candidateImages: Array<{ url: string; fileName?: string }> = [];
              if (Array.isArray(data.attachments)) {
                data.attachments.forEach((att: any) => {
                  const attUrl = att?.data || att?.url;
                  const looksImage = att?.type?.startsWith('image/') || (typeof attUrl === 'string' && attUrl.startsWith('data:image/'));
                  if (looksImage && isAuditImageUrl(attUrl)) {
                    candidateImages.push({ url: attUrl, fileName: att?.name });
                  }
                });
              }
              if (candidateImages.length === 0) {
                const singleUrl = data.fileData || data.fileUrl;
                const looksImage = data.fileType?.startsWith('image/') || (typeof singleUrl === 'string' && singleUrl.startsWith('data:image/'));
                if (looksImage && isAuditImageUrl(singleUrl)) {
                  candidateImages.push({ url: singleUrl, fileName: data.fileName });
                }
              }

              candidateImages.forEach((imgInfo) => {
                const itemImg: RawScannedImg = {
                  messageId: d.id,
                  roomId: roomMeta.id,
                  roomName: roomMeta.name,
                  roomCode: roomMeta.code,
                  senderId: data.senderId,
                  senderName: data.senderName,
                  senderDevice: data.senderDevice,
                  fileName: imgInfo.fileName,
                  url: imgInfo.url,
                  createdAt: data.createdAt,
                  timestamp: data.timestamp
                };
                if (rImgList.length < 6) {
                  rImgList.push(itemImg);
                }
                if (data.senderId) {
                  const prevImgs = userImgsMap.get(data.senderId) || [];
                  if (prevImgs.length < 6) {
                    prevImgs.push(itemImg);
                    userImgsMap.set(data.senderId, prevImgs);
                  }
                }
              });
            });

            if (rList.length > 0) {
              roomMsgsMap.set(roomMeta.id, rList);
            }
            if (rImgList.length > 0) {
              roomImgsMap.set(roomMeta.id, rImgList);
            }
          } catch {
            // Bỏ qua phòng không đọc được
          }
        })
      );

      const batchItems: Array<{
        id: string;
        type: 'user' | 'room';
        name: string;
        email?: string;
        messages: RawScannedMsg[];
        images: RawScannedImg[];
        reportReasons: string[];
      }> = [];

      // Chuẩn bị payload Người Dùng (không kiểm duyệt tài khoản DEV, chỉ tính báo cáo đang pending)
      evaluatedUsers.forEach(u => {
        if (isDevUser(u.email)) return;
        const uid = u.uid || u.id;
        const msgs = userMsgsMap.get(uid) || [];
        const imgs = userImgsMap.get(uid) || [];
        const userReps = reports.filter(r => r.senderId === uid && r.status === 'pending');
        if (msgs.length > 0 || imgs.length > 0 || userReps.length > 0) {
          batchItems.push({
            id: uid,
            type: 'user',
            name: u.displayName || 'Người dùng',
            email: u.email,
            messages: msgs,
            images: imgs,
            reportReasons: userReps.map(r => r.reason).filter(Boolean)
          });
        }
      });

      // Chuẩn bị payload Phòng Chat
      rooms.forEach(r => {
        const msgs = roomMsgsMap.get(r.id) || [];
        const imgs = roomImgsMap.get(r.id) || [];
        const roomReps = reports.filter(rep => rep.roomId === r.id && rep.status === 'pending');
        if (msgs.length > 0 || imgs.length > 0 || roomReps.length > 0) {
          batchItems.push({
            id: r.id,
            type: 'room',
            name: r.name,
            messages: msgs,
            images: imgs,
            reportReasons: roomReps.map(rep => rep.reason).filter(Boolean)
          });
        }
      });

      if (batchItems.length === 0) {
        setBatchAuditSummary({
          totalScanned: 0,
          flaggedCount: 0,
          source: 'OpenAI Moderation',
          timestamp: new Date().toLocaleTimeString('vi-VN')
        });
        setIsBatchAuditing(false);
        return;
      }

      const nextResults: Record<string, {
        severity: 'light' | 'medium' | 'heavy' | 'critical';
        reason: string;
        source: string;
        categories?: string[];
        auditedAt: string;
        evidenceMessages?: ViolationIncident[];
      }> = {};
      const nextIncidents: Record<string, ViolationIncident[]> = {};
      let usedSource = 'openai_moderation';
      const nowIso = new Date().toISOString();

      try {
        const resp = await fetch('/api/moderation/openai-batch-audit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: batchItems })
        });
        if (resp.ok) {
          const data = await resp.json();
          usedSource = data.source || 'openai_moderation';
          const list = Array.isArray(data.results) ? data.results : [];
          list.forEach((r: any) => {
            if (r && r.id && r.severity && r.severity !== 'clean') {
              const evMsgs: ViolationIncident[] = Array.isArray(r.evidenceMessages)
                ? r.evidenceMessages.map((em: any, i: number) => ({
                    id: em.messageId || `ev-${r.id}-${i}`,
                    roomId: em.roomId || '',
                    roomName: em.roomName || 'Phòng chat',
                    roomCode: em.roomCode,
                    senderId: em.senderId,
                    senderName: em.senderName,
                    senderDevice: em.senderDevice,
                    createdAt: em.createdAt,
                    timestamp: em.timestamp,
                    content: em.content || '',
                    reason: em.reason || r.reason,
                    source: em.source || 'openai_moderation',
                    severity: em.severity || r.severity
                  }))
                : [];
              nextResults[r.id] = {
                severity: r.severity,
                reason: r.reason || 'Phát hiện vi phạm bởi AI Kiểm Duyệt',
                source: usedSource,
                categories: Array.isArray(r.categories) ? r.categories : [],
                auditedAt: nowIso,
                evidenceMessages: evMsgs
              };
              if (evMsgs.length > 0) {
                nextIncidents[r.id] = evMsgs;
              }
            }
          });
        } else {
          throw new Error('Batch API failed');
        }
      } catch {
        // Fallback cục bộ bằng 12 điều luật chuẩn xác theo từng tin nhắn
        usedSource = 'local_12_rules';
        batchItems.forEach(item => {
          const evMsgs: ViolationIncident[] = [];
          item.messages.forEach((m) => {
            const singleEval = evaluateUserWith12Rules([{ text: m.text, rawText: m.text }], [], null);
            if (singleEval.hasViolation) {
              const sev: 'light' | 'medium' | 'heavy' | 'critical' =
                singleEval.recommendedTier === 'level_perm' ? 'critical' :
                singleEval.recommendedTier === 'level_4' || singleEval.recommendedTier === 'level_3' ? 'heavy' :
                singleEval.recommendedTier === 'level_2' ? 'medium' : 'light';
              evMsgs.push({
                id: m.id,
                roomId: m.roomId,
                roomName: m.roomName,
                roomCode: m.roomCode,
                senderId: m.senderId,
                senderName: m.senderName,
                senderDevice: m.senderDevice,
                createdAt: m.createdAt,
                timestamp: m.timestamp,
                content: m.text,
                reason: singleEval.findings.map(f => f.ruleTitle).join(' • '),
                source: 'word_filter',
                severity: sev
              });
            }
          });
          const pendingReps = item.type === 'user'
            ? reports.filter(r => r.senderId === item.id && r.status === 'pending')
            : reports.filter(r => r.roomId === item.id && r.status === 'pending');

          if (evMsgs.length > 0 || pendingReps.length > 0) {
            const evalRes = evaluateUserWith12Rules(
              item.messages.map(m => ({ text: m.text, rawText: m.text })),
              pendingReps.map(r => ({ reason: r.reason })),
              null
            );
            const mappedSev: 'light' | 'medium' | 'heavy' | 'critical' =
              evalRes.recommendedTier === 'level_perm' ? 'critical' :
              evalRes.recommendedTier === 'level_4' || evalRes.recommendedTier === 'level_3' ? 'heavy' :
              evalRes.recommendedTier === 'level_2' ? 'medium' : 'light';
            nextResults[item.id] = {
              severity: mappedSev,
              reason: evalRes.summary,
              source: usedSource,
              auditedAt: nowIso,
              evidenceMessages: evMsgs
            };
            if (evMsgs.length > 0) {
              nextIncidents[item.id] = evMsgs;
            }
          }
        });
      }

      setOpenAiAuditResults(nextResults);
      setViolationIncidentsMap(prev => ({ ...prev, ...nextIncidents }));
      setBatchAuditSummary({
        totalScanned: batchItems.length,
        flaggedCount: Object.keys(nextResults).length,
        source: usedSource === 'openai_moderation' ? 'OpenAI Moderation' : 'AI Rule Engine',
        timestamp: new Date().toLocaleTimeString('vi-VN')
      });
      setViolatorsBannedSubTab('violators');
      setViolatorFilter('all');
    } catch (err) {
      console.error('Batch OpenAI moderation error:', err);
    } finally {
      setIsBatchAuditing(false);
    }
  };

  // Lấy chi tiết vi phạm thực tế (ở phòng chat nào, thời điểm nào, trên thiết bị nào) khi nhấn vào 1 đối tượng trong tab Kiểm Duyệt & Vi Phạm
  const fetchViolationDetailsForTarget = async (targetId: string, targetType: 'users' | 'rooms') => {
    setIsLoadingViolationDetails(true);
    try {
      const incidents: ViolationIncident[] = [];
      const seenKeys = new Set<string>();

      const pushIncident = (inc: ViolationIncident) => {
        const dedupKey = `${inc.roomId}|${inc.id}|${inc.content.slice(0, 60)}`;
        if (!seenKeys.has(dedupKey)) {
          seenKeys.add(dedupKey);
          incidents.push(inc);
        }
      };

      // 1. Lấy từ kết quả kiểm duyệt OpenAI đã quét (nếu có)
      const aiEvidence = openAiAuditResults[targetId]?.evidenceMessages || [];
      aiEvidence.forEach(pushIncident);

      // 2. Lấy từ đơn tố cáo đang pending
      const matchedReports = reports.filter(r =>
        r.status === 'pending' && (targetType === 'users' ? r.senderId === targetId : r.roomId === targetId)
      );
      matchedReports.forEach(rep => {
        const roomMeta = rooms.find(rm => rm.id === rep.roomId);
        pushIncident({
          id: `rep-${rep.id}`,
          roomId: rep.roomId || '',
          roomName: rep.roomName || roomMeta?.name || 'Phòng chat',
          roomCode: roomMeta?.code,
          senderId: rep.senderId,
          senderName: rep.senderName,
          senderDevice: rep.senderDevice || 'Không rõ thiết bị',
          createdAt: rep.createdAt,
          timestamp: rep.timestamp,
          content: unwrapSecureBase64Message(rep.messageRawText || rep.messageText || '') || '(Nội dung đính kèm / báo cáo)',
          reason: `Tố cáo từ ${rep.reportedByName || 'thành viên'}: ${rep.reason}`,
          source: 'user_report',
          severity: 'medium'
        });
      });

      // 3. Quét trực tiếp các phòng chat để tìm chính xác tin nhắn vi phạm (Phòng nào, lúc nào, thiết bị nào)
      const roomListToScan = targetType === 'rooms'
        ? rooms.filter(r => r.id === targetId).map(r => ({ id: r.id, name: r.name, code: r.code }))
        : [
            { id: 'public-relay-lounge', name: 'ClSend Thông báo', code: 'OFFICIAL' },
            ...rooms.filter(r => r.id !== 'public-relay-lounge').map(r => ({ id: r.id, name: r.name, code: r.code }))
          ];

      await Promise.all(
        roomListToScan.map(async (rm) => {
          try {
            const qMsgs = targetType === 'users'
              ? query(collection(db, 'rooms', rm.id, 'messages'), where('senderId', '==', targetId), limit(40))
              : query(collection(db, 'rooms', rm.id, 'messages'), orderBy('createdAt', 'desc'), limit(60));
            const snap = await getDocs(qMsgs);
            snap.docs.forEach(d => {
              const data = d.data() as ChatMessage;
              const raw = unwrapSecureBase64Message(data.rawText || data.text || '').trim();
              if (!raw) return;
              const evalMsg = evaluateUserWith12Rules([{ text: raw, rawText: raw }], [], null);
              if (evalMsg.hasViolation || data.isReported) {
                const sev: 'light' | 'medium' | 'heavy' | 'critical' =
                  evalMsg.recommendedTier === 'level_perm' ? 'critical' :
                  evalMsg.recommendedTier === 'level_4' || evalMsg.recommendedTier === 'level_3' ? 'heavy' :
                  evalMsg.recommendedTier === 'level_2' ? 'medium' : 'light';
                pushIncident({
                  id: d.id,
                  roomId: rm.id,
                  roomName: rm.name,
                  roomCode: rm.code,
                  senderId: data.senderId,
                  senderName: data.senderName,
                  senderDevice: data.senderDevice || 'Không rõ thiết bị',
                  createdAt: data.createdAt,
                  timestamp: data.timestamp,
                  content: raw,
                  reason: evalMsg.hasViolation
                    ? evalMsg.findings.map(f => `${f.ruleNumber}: ${f.ruleTitle}`).join(' • ')
                    : 'Tin nhắn bị thành viên khác báo cáo',
                  source: evalMsg.hasViolation ? 'word_filter' : 'user_report',
                  severity: sev
                });
              }
            });
          } catch {
            // Bỏ qua nếu index hoặc quyền truy cập chưa sẵn sàng
          }
        })
      );

      // 4. Nếu có lệnh kỷ luật ĐANG CÒN HIỆU LỰC, đính kèm thông tin chi tiết
      if (targetType === 'users') {
        const sanc = sanctions.find(s => s.uid === targetId);
        const { activeBan, activeChatLock } = checkSanctionActiveState(sanc);
        if ((activeBan || activeChatLock) && sanc) {
          pushIncident({
            id: `sanction-${sanc.uid}`,
            roomId: 'system',
            roomName: 'Hệ Thống Kiểm Soát ClSend',
            senderId: sanc.uid,
            senderName: sanc.displayName,
            senderDevice: evaluatedUsers.find(u => u.uid === targetId)?.deviceName || 'Thiết bị tài khoản',
            createdAt: sanc.offensiveItemTimestamp || sanc.bannedAt,
            content: sanc.offensiveItem || sanc.reason || 'Lệnh khóa/cấm đang hiệu lực',
            reason: sanc.remindText || sanc.reason || 'Án phạt kỷ luật đang hiệu lực',
            source: 'sanction',
            severity: sanc.lastSanctionType === 'ban_perm' ? 'critical' : activeBan ? 'heavy' : 'light'
          });
        }
      }

      // Sắp xếp mới nhất lên đầu
      incidents.sort((a, b) => {
        const tA = a.timestamp || (a.createdAt ? new Date(a.createdAt).getTime() : 0);
        const tB = b.timestamp || (b.createdAt ? new Date(b.createdAt).getTime() : 0);
        return tB - tA;
      });

      setViolationIncidentsMap(prev => ({
        ...prev,
        [targetId]: incidents
      }));
    } catch (err) {
      console.warn('Fetch violation details notice:', err);
    } finally {
      setIsLoadingViolationDetails(false);
    }
  };

  // Áp dụng hình phạt theo 5 cấp độ chuẩn Roblox với văn bản tùy chỉnh
  const handleApplyTierSanction = async (
    tier: 'level_1' | 'level_2' | 'level_3' | 'level_4' | 'level_perm',
    customReason?: string,
    ruleViolated?: string
  ) => {
    if (!selectedItemData) return;
    const target = selectedItemData as any;
    const targetUid = target.uid || target.id;
    const targetEmail = target.linkedEmail || target.email || '';
    const targetPhone = target.phone || target.linkedPhone || target.phoneNumber || '';
    const targetName = target.displayName || 'Người dùng';

    if (isDevUser(targetEmail)) {
      showDevToast('Không thể áp dụng hình phạt kỷ luật cho Quản Trị Viên (DEV)!', 'error');
      return;
    }

    const tierConf = SANCTION_TIERS[tier];
    const customRemind = sanctionCustomNotes[tier]?.trim() || tierConf.remind;
    const customFinalReason = customReason || sanctionCustomReason.trim() || (aiAuditResult?.summary || tierConf.label);
    const finalRule = ruleViolated || sanctionCustomRule.trim() || (aiAuditResult?.findings?.[0]?.ruleNumber || 'Tiêu Chuẩn & Nội Quy Cộng Đồng');

    const confirmMsg = tier === 'level_perm'
      ? `⚠️ BẠN CÓ CHẮC CHẮN MUỐN CẤM TÀI KHOẢN [${targetName}] VĨNH VIỄN KHÔNG?\n\nHệ thống sẽ thu hồi quyền truy cập của tài khoản này và đồng bộ cấm tất cả tài khoản chung Email / SĐT liên kết (không cấm máy/tài khoản sạch mới).`
      : `Xác nhận áp dụng hình phạt kỷ luật:\n\n• ${tierConf.label}\n• Ghi chú Moderator gửi đi: "${customRemind}"\n• Lý do: "${customFinalReason}"\n\nBạn có muốn thực hiện không?`;

    setConfirmDialog({
      title: tier === 'level_perm' ? 'Xác nhận cấm tài khoản vĩnh viễn' : 'Xác nhận áp dụng kỷ luật',
      message: confirmMsg,
      confirmLabel: 'Xác nhận ban hành',
      danger: true,
      onConfirm: async () => {
        try {
          const updated = await applyTierSanction({
            targetUid,
            targetEmail,
            targetPhone,
            targetDisplayName: targetName,
            tier,
            customReason: customFinalReason,
            customRemindText: customRemind,
            ruleViolated: finalRule,
            offensiveItem: sanctionCustomOffensiveItem.trim() || undefined,
            offensiveItemTimestamp: new Date().toISOString(),
            devEmail: currentUser?.email || DEV_EMAIL
          });

          setSanctions(prev => {
            const filtered = prev.filter(s => s.uid !== targetUid);
            return [updated, ...filtered];
          });

          showDevToast(`✅ Đã ban hành bản án kỷ luật Roblox thành công [${tierConf.label}] cho [${targetName}]!`, 'success');
        } catch (err) {
          console.error('Apply tier sanction error:', err);
          showDevToast('Gặp lỗi khi lưu kỷ luật vào Supabase.', 'error');
        }
      }
    });
  };

  // Xóa một người dùng test / ảo khỏi Firestore
  const handleDeleteUser = (targetUid: string, targetName: string, targetEmail?: string) => {
    if (isDevUser(targetEmail)) {
      showDevToast('Không thể xóa tài khoản của Quản Trị Viên DEV chính thức!', 'error');
      return;
    }

    setConfirmDialog({
      title: 'Xóa vĩnh viễn tài khoản',
      message: `Bạn có chắc chắn muốn xóa vĩnh viễn tài khoản [${targetName}] khỏi Supabase không?\n\nThao tác này sẽ xóa hồ sơ người dùng, trạng thái presence và các bản ghi kỷ luật liên quan.`,
      confirmLabel: 'Xóa tài khoản',
      danger: true,
      onConfirm: async () => {
        try {
          const cleanEmail = (targetEmail || '').trim().toLowerCase();
          const emailDocId = cleanEmail ? encodeURIComponent(cleanEmail).replace(/\./g, '_') : '';

          await deleteDoc(doc(db, 'users', targetUid));
          await deleteDoc(doc(db, 'presence', targetUid));
          await deleteDoc(doc(db, 'sanctions', targetUid));
          if (emailDocId && emailDocId !== targetUid) {
            await deleteDoc(doc(db, 'sanctions', emailDocId));
          }

          setFirestoreUsers(prev => prev.filter(u => (u.uid || u.id) !== targetUid));
          setOnlinePresence(prev => prev.filter(p => p.uid !== targetUid));
          setSanctions(prev => prev.filter(s => s.uid !== targetUid && (!cleanEmail || s.email?.toLowerCase() !== cleanEmail)));

          if (selectedItemId === targetUid) {
            setSelectedItemId(null);
          }

          showDevToast(`✅ Đã xóa tài khoản [${targetName}] thành công khỏi hệ thống!`, 'success');
        } catch (err) {
          console.error('Delete user error:', err);
          showDevToast('Lỗi khi xóa người dùng khỏi Supabase.', 'error');
        }
      }
    });
  };

  // Dọn dẹp hàng loạt các tài khoản test / không thật
  const handlePurgeTestUsers = () => {
    const testUsers = evaluatedUsersWithViolations.filter(u => {
      if (isDevUser(u.email)) return false;
      if (currentUser && u.uid === currentUser.uid) return false;
      const name = (u.displayName || '').toLowerCase();
      const email = (u.email || '').toLowerCase();
      return (
        name.includes('test') ||
        name.includes('fake') ||
        name.includes('ảo') ||
        name.includes('bot') ||
        email.includes('test') ||
        email.includes('example.com') ||
        email.includes('fake') ||
        !email
      );
    });

    if (testUsers.length === 0) {
      showDevToast('Hiện tại không có tài khoản test hoặc tài khoản ảo nào cần dọn dẹp.', 'info');
      return;
    }

    setConfirmDialog({
      title: `Dọn dẹp ${testUsers.length} tài khoản thử nghiệm`,
      message: `Tìm thấy ${testUsers.length} tài khoản thử nghiệm / không thật:\n\n${testUsers.map(u => `• ${u.displayName} (${u.email || 'Khách'})`).slice(0, 8).join('\n')}${testUsers.length > 8 ? `\n... và ${testUsers.length - 8} tài khoản khác` : ''}\n\nBạn có muốn xóa toàn bộ các tài khoản này khỏi Supabase không? (Tài khoản DEV của bạn sẽ được bảo vệ tuyệt đối).`,
      confirmLabel: 'Xóa toàn bộ tài khoản test',
      danger: true,
      onConfirm: async () => {
        let deletedCount = 0;
        for (const u of testUsers) {
          try {
            const cleanEmail = (u.email || '').trim().toLowerCase();
            const emailDocId = cleanEmail ? encodeURIComponent(cleanEmail).replace(/\./g, '_') : '';
            await deleteDoc(doc(db, 'users', u.uid));
            await deleteDoc(doc(db, 'presence', u.uid));
            await deleteDoc(doc(db, 'sanctions', u.uid));
            if (emailDocId && emailDocId !== u.uid) {
              await deleteDoc(doc(db, 'sanctions', emailDocId));
            }
            deletedCount++;
          } catch (err) {
            console.warn('Purge test user error for:', u.uid, err);
          }
        }

        const testUids = new Set(testUsers.map(u => u.uid));
        setFirestoreUsers(prev => prev.filter(u => !testUids.has(u.uid || u.id)));
        setOnlinePresence(prev => prev.filter(p => !testUids.has(p.uid)));
        setSanctions(prev => prev.filter(s => !testUids.has(s.uid)));

        if (selectedItemId && testUids.has(selectedItemId)) {
          setSelectedItemId(null);
        }

        showDevToast(`✅ Đã dọn dẹp thành công ${deletedCount} tài khoản test khỏi Supabase!`, 'success');
      }
    });
  };

  // 1. Danh sách người dùng của phòng chat (Dành cho Tab 1 ở Khung 4)
  const roomUsersList = useMemo(() => {
    if (activeTask !== 'rooms_users' || roomsUsersSubTab !== 'rooms' || !selectedItemId) return [];
    const currentRoom = rooms.find(r => r.id === selectedItemId);
    const userMap = new Map<string, {
      uid: string;
      displayName: string;
      email: string;
      deviceName: string;
      avatarColor?: string;
      customAvatarUrl?: string;
      avatarUrl?: string;
      photoURL?: string;
      role: 'owner' | 'dev' | 'member';
      messageCount: number;
      lastActive?: string;
      onlineStatus?: { isOnline: boolean; badgeText: string; color: string };
    }>();

    // Thêm chủ phòng
    if (currentRoom) {
      const ownerId = currentRoom.ownerId || currentRoom.createdBy;
      const ownerName = currentRoom.ownerName || currentRoom.createdByName || 'Chủ phòng';
      if (ownerId) {
        userMap.set(ownerId, {
          uid: ownerId,
          displayName: ownerName,
          email: '',
          deviceName: 'Thiết bị tạo phòng',
          role: 'owner',
          messageCount: 0
        });
      }
      // Thêm các thành viên trong room.members
      if (Array.isArray(currentRoom.members)) {
        currentRoom.members.forEach(m => {
          if (!userMap.has(m.uid)) {
            userMap.set(m.uid, {
              uid: m.uid,
              displayName: m.displayName || 'Thành viên',
              email: '',
              deviceName: m.deviceName || '',
              avatarColor: m.avatarColor,
              role: m.role || 'member',
              messageCount: 0
            });
          }
        });
      }
    }

    // Tổng hợp những người đã nhắn tin trong phòng
    roomMessages.forEach(msg => {
      const uid = msg.senderId || 'unknown';
      const isMsgDev = msg.isDevMessage || isDevUser(msg.senderEmail) || (msg.senderName && msg.senderName.includes('DEV'));
      if (!userMap.has(uid)) {
        userMap.set(uid, {
          uid,
          displayName: msg.senderName || 'Người dùng',
          email: msg.senderEmail || '',
          deviceName: msg.senderDevice || '',
          customAvatarUrl: msg.senderAvatar,
          avatarColor: msg.senderAvatarColor,
          role: isMsgDev ? 'dev' : 'member',
          messageCount: 1,
          lastActive: msg.createdAt
        });
      } else {
        const u = userMap.get(uid)!;
        u.messageCount += 1;
        if (msg.senderEmail && !u.email) u.email = msg.senderEmail;
        if (msg.senderDevice && !u.deviceName) u.deviceName = msg.senderDevice;
        if (msg.senderAvatar && !u.customAvatarUrl) u.customAvatarUrl = msg.senderAvatar;
        if (msg.createdAt) u.lastActive = msg.createdAt;
      }
    });

    // Gắn trạng thái online và đồng bộ avatar từ evaluatedUsers / onlinePresence
    const list = Array.from(userMap.values());
    list.forEach(u => {
      const syncedUser = evaluatedUsers.find(eu => eu.uid === u.uid || (u.email && eu.email && eu.email.toLowerCase() === u.email.toLowerCase()));
      if (syncedUser) {
        u.customAvatarUrl = syncedUser.customAvatarUrl || u.customAvatarUrl;
        u.avatarUrl = syncedUser.avatarUrl || u.avatarUrl;
        u.photoURL = syncedUser.photoURL || u.photoURL;
        if (!u.avatarColor && syncedUser.avatarColor) u.avatarColor = syncedUser.avatarColor;
      }
      const device = onlinePresence.find(p => p.uid === u.uid || (u.email && p.email && p.email.toLowerCase() === u.email.toLowerCase()));
      if (device) {
        const evaluated = evaluateOnlineStatus(device.lastSeen, device.status);
        u.onlineStatus = {
          isOnline: evaluated.isOnline,
          badgeText: evaluated.badgeText,
          color: evaluated.color
        };
        if (!u.avatarColor && device.avatarColor) u.avatarColor = device.avatarColor;
      } else {
        u.onlineStatus = {
          isOnline: false,
          badgeText: '⚪ Ngoại tuyến',
          color: 'text-slate-400 bg-slate-800/80 border-slate-700'
        };
      }
    });

    return list;
  }, [activeTask, roomsUsersSubTab, selectedItemId, rooms, roomMessages, onlinePresence, evaluatedUsers]);

  // 2. Danh sách hình ảnh đã gửi trong phòng chat (Dành cho Tab 3 ở Khung 4 - Lưu giữ vĩnh viễn cả ảnh đã xóa và ảnh 18+)
  const roomImagesList = useMemo(() => {
    if (activeTask !== 'rooms_users' || roomsUsersSubTab !== 'rooms' || !selectedItemId) return [];
    const images: Array<{
      id: string;
      url: string;
      name: string;
      senderName: string;
      createdAt: string;
      size?: number;
      isDeleted?: boolean;
      isWarned?: boolean;
    }> = [];

    roomMessages.forEach(msg => {
      const isDel = !!(msg.deletedBySender || msg.isDeletedBySender);
      const isWarn = !!(msg.hasProfanity || msg.hasWarning || msg.isReported);

      if (Array.isArray(msg.attachments)) {
        msg.attachments.forEach((att, idx) => {
          if (att.type?.startsWith('image/') || (att.data && att.data.startsWith('data:image'))) {
            images.push({
              id: `${msg.id}_att_${idx}`,
              url: att.data,
              name: att.name || `Ảnh-${idx + 1}`,
              senderName: msg.senderName,
              createdAt: msg.createdAt,
              size: att.size,
              isDeleted: isDel,
              isWarned: isWarn
            });
          }
        });
      }
      if (msg.fileData && (msg.fileType?.startsWith('image/') || msg.fileData.startsWith('data:image'))) {
        images.push({
          id: `${msg.id}_file`,
          url: msg.fileData,
          name: msg.fileName || 'Ảnh đính kèm',
          senderName: msg.senderName,
          createdAt: msg.createdAt,
          size: msg.fileSize,
          isDeleted: isDel,
          isWarned: isWarn
        });
      }
    });

    return images.reverse();
  }, [activeTask, selectedItemId, roomMessages]);

  // Thống kê tin nhắn phục vụ 3 Tab Kiểm Toán
  const roomMessagesDeletedCount = useMemo(() => {
    return roomMessages.filter(m => m.deletedBySender || m.isDeletedBySender).length;
  }, [roomMessages]);

  const roomMessagesWarnedCount = useMemo(() => {
    return roomMessages.filter(m => m.hasProfanity || m.hasWarning || m.isReported).length;
  }, [roomMessages]);

  // Lọc tin nhắn cho Tab Kiểm toán ở Khung 4 theo 3 Tab (Tổng tin nhắn, Số tin nhắn đã xóa, Cảnh cáo)
  const filteredRoomMessages = useMemo(() => {
    let list = roomMessages;
    if (auditFilter === 'deleted') {
      list = list.filter(m => m.deletedBySender || m.isDeletedBySender);
    } else if (auditFilter === 'warned') {
      list = list.filter(m => m.hasProfanity || m.hasWarning || m.isReported);
    }

    if (!roomMsgSearchQuery.trim()) return list;
    const q = roomMsgSearchQuery.toLowerCase();
    return list.filter(m => 
      (m.senderName && m.senderName.toLowerCase().includes(q)) ||
      (m.text && m.text.toLowerCase().includes(q)) ||
      (m.rawText && m.rawText.toLowerCase().includes(q))
    );
  }, [roomMessages, roomMsgSearchQuery, auditFilter]);

  // Xử lý chọn tệp đính kèm khi nhắn tin trong phòng (hỗ trợ tệp nặng tới 250MB)
  const handleDevFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    for (const file of Array.from(files)) {
      if (file.size > MAX_FILE_SIZE) {
        showDevToast(`Tệp "${file.name}" vượt quá giới hạn tối đa 250MB.`, 'error');
        continue;
      }
      try {
        let thumb = '';
        if (file.type.startsWith('image/')) {
          thumb = await generateImageThumbnail(file, 480, 0.75);
        }
        let fileUrl = '';
        if (file.size > 200 * 1024) {
          const uploaded = await uploadFileToServer(file);
          fileUrl = uploaded.url;
        } else if (!thumb) {
          thumb = await new Promise<string>((res) => {
            const r = new FileReader();
            r.onload = () => res((r.result as string) || '');
            r.readAsDataURL(file);
          });
        }
        setDevAttachments(prev => [...prev, {
          name: file.name,
          size: file.size,
          type: file.type || 'application/octet-stream',
          data: thumb,
          url: fileUrl
        }].slice(0, 10));
      } catch (err) {
        console.error('Dev file attach error:', err);
      }
    }
    if (e.target) e.target.value = '';
  };

  const handleRemoveDevAttachment = (index: number) => {
    setDevAttachments(prev => prev.filter((_, i) => i !== index));
  };

  // DEV gửi tin nhắn trực tiếp vào phòng (Miễn trừ mã PIN, đính kèm ảnh/tệp, phong cách DEV chính chủ)
  const handleSendDevMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if ((!devInputText.trim() && devAttachments.length === 0) || !selectedItemId || !currentUser) return;

    setIsSendingDevMessage(true);
    try {
      const baseName = (currentUser.displayName || settings.deviceName || 'Admin').trim();
      const devSenderName = `${baseName} DEV`;
      const now = new Date();
      const messageText = devInputText.trim();

      const payload: any = {
        roomId: selectedItemId,
        senderId: currentUser.uid,
        senderName: devSenderName,
        senderEmail: currentUser.email || 'admin@clsend.app',
        senderDevice: settings.deviceName || 'DEV DataStore Console',
        text: messageText,
        rawText: messageText, // Giữ nguyên văn không che
        isDevMessage: true,
        createdAt: now.toISOString(),
        timestamp: now.getTime(),
        serverTimestamp: serverTimestamp()
      };

      if (devAttachments.length > 0) {
        payload.attachments = devAttachments;
        if (devAttachments.length === 1) {
          payload.fileName = devAttachments[0].name;
          payload.fileSize = devAttachments[0].size;
          payload.fileType = devAttachments[0].type;
          payload.fileData = devAttachments[0].data;
        }
      }

      await addDoc(collection(db, 'rooms', selectedItemId, 'messages'), payload);

      setDevInputText('');
      setDevAttachments([]);
    } catch (err) {
      console.error('Lỗi gửi tin nhắn DEV vào phòng:', err);
      showDevToast('Lỗi gửi tin nhắn: ' + (err instanceof Error ? err.message : String(err)), 'error');
    } finally {
      setIsSendingDevMessage(false);
    }
  };

  // DEV xóa tin nhắn cụ thể trong phòng (Vẫn giữ lại trong lưu trữ kiểm toán Khung 4)
  const handleDeleteRoomMessage = (msgId: string) => {
    if (!selectedItemId) return;
    setConfirmDialog({
      title: 'Xóa tin nhắn khỏi phòng hiển thị',
      message: 'Bạn có chắc chắn muốn xóa tin nhắn này khỏi phòng hiển thị của Client? (Tin nhắn vẫn được bảo lưu trong Khung 4 - Nội Dung để kiểm toán)',
      confirmLabel: 'Xóa tin nhắn',
      danger: true,
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'rooms', selectedItemId, 'messages', msgId));
          setRoomMessages(prev => prev.map(m => m.id === msgId ? { ...m, isDeletedBySender: true, deletedBySender: true, deletedAt: new Date().toISOString() } : m));
          showDevToast('Đã xóa tin nhắn khỏi phòng hiển thị.', 'success');
        } catch (err) {
          console.error('Lỗi xóa tin nhắn:', err);
          showDevToast('Lỗi khi xóa tin nhắn.', 'error');
        }
      }
    });
  };

  // DEV xóa vĩnh viễn phòng chat (bảo vệ ClSend Thông báo)
  const handleDeleteRoom = (roomId: string) => {
    if (roomId === 'public-relay-lounge') {
      showDevToast('Không thể xóa ClSend Thông báo! Đây là kênh thông báo chính thức của hệ thống.', 'error');
      return;
    }
    setConfirmDialog({
      title: 'Xóa vĩnh viễn phòng chat',
      message: 'CẢNH BÁO DEV: Bạn có chắc chắn muốn xóa vĩnh viễn phòng chat này khỏi hệ thống Supabase?',
      confirmLabel: 'Xóa phòng',
      danger: true,
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'rooms', roomId));
          if (selectedItemId === roomId) {
            setSelectedItemId(null);
          }
          showDevToast('Đã xóa phòng chat khỏi Supabase.', 'success');
        } catch (err) {
          console.error('Lỗi xóa phòng chat:', err);
          showDevToast('Lỗi khi xóa phòng chat.', 'error');
        }
      }
    });
  };

  // DEV dọn dẹp tất cả các phòng ảo / phòng thử nghiệm (Chỉ giữ lại ClSend Thông báo)
  const handlePurgeTestRooms = () => {
    const testRooms = rooms.filter(r => r.id !== 'public-relay-lounge');
    if (testRooms.length === 0) {
      showDevToast('Hệ thống hiện tại chỉ có duy nhất kênh ClSend Thông báo, không có phòng test nào khác!', 'info');
      return;
    }
    setConfirmDialog({
      title: `Xóa ${testRooms.length} phòng thử nghiệm`,
      message: `Bạn có chắc chắn muốn XÓA TẤT CẢ ${testRooms.length} phòng thử nghiệm / phòng không thật không? Chỉ duy nhất kênh ClSend Thông báo sẽ được giữ lại!`,
      confirmLabel: 'Xóa các phòng test',
      danger: true,
      onConfirm: async () => {
        try {
          await Promise.all(testRooms.map(r => deleteDoc(doc(db, 'rooms', r.id))));
          showDevToast(`Đã xóa thành công ${testRooms.length} phòng test. Hiện chỉ còn duy nhất kênh ClSend Thông báo!`, 'success');
          if (selectedItemId && selectedItemId !== 'public-relay-lounge') {
            setSelectedItemId(null);
          }
        } catch (err) {
          console.error('Lỗi khi xóa các phòng test:', err);
          showDevToast('Có lỗi xảy ra khi xóa phòng test.', 'error');
        }
      }
    });
  };

  const handleBack = () => {
    if (onBackToApp) {
      onBackToApp();
    } else {
      window.history.pushState(null, '', '/');
      window.location.href = '/';
    }
  };

  const isDev = isDevUser(currentUser?.email);

  if (!isDev) {
    return (
      <div className="h-screen w-full bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6 text-center selection:bg-rose-500 selection:text-white font-sans">
        <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 flex items-center justify-center mb-4 shadow-lg shadow-rose-500/10">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-white mb-2">403 - Quyền Truy Cập Bị Từ Chối</h2>
        <p className="text-sm text-slate-400 max-w-md mb-2">
          Chỉ Quản trị viên và Nhà phát triển hệ thống mới có quyền truy cập khu vực DataStore này.
        </p>
        <p className="text-xs text-rose-300 font-mono bg-rose-500/10 px-3 py-1.5 rounded-lg border border-rose-500/20 mb-6">
          Tài khoản hiện tại ({currentUser?.email || 'Chưa đăng nhập'}) không có quyền hạn.
        </p>
        <button
          type="button"
          onClick={handleBack}
          className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition-all shadow-md active:scale-95"
        >
          Quay lại ứng dụng CloudSend
        </button>
      </div>
    );
  }

  return (
    <div className="h-screen w-full bg-slate-950 text-slate-100 flex flex-col selection:bg-emerald-500 selection:text-slate-900 font-sans overflow-hidden">
      {/* Top Header Navigation */}
      <header className="h-14 border-b border-slate-800/80 bg-slate-900/80 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between shrink-0 z-40">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleBack}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-750 text-slate-300 hover:text-white border border-slate-700/80 text-xs font-semibold transition-all group shadow-sm active:scale-95"
            title={backLabel || 'Quay lại trang chính CloudSend'}
          >
            <ArrowLeft className="w-4 h-4 text-emerald-400 group-hover:-translate-x-0.5 transition-transform" />
            <span>{backLabel || 'Quay lại CloudSend'}</span>
          </button>

          <div className="h-4 w-px bg-slate-800 hidden sm:block" />

          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
              <Database className="w-4 h-4" />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-white tracking-tight">DataStore</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                Cloud Console
              </span>
            </div>


          </div>
        </div>

        {/* User / Device Info */}
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="hidden sm:inline-block">Thiết bị:</span>
          <span className="text-slate-200 font-medium">{settings?.deviceName || 'Cloud Device'}</span>
          {currentUser && (
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse ml-1" title="Online" />
          )}
        </div>
      </header>

      {/* Sleek Modern Task Navigation Bar */}
      <section 
        id="datastore-frame-top"
        className="w-full border-b border-slate-800/80 bg-slate-900/70 backdrop-blur-md px-4 sm:px-6 py-2.5 shrink-0 z-30"
      >
        <div className="flex items-center justify-between gap-4">
          {/* Main 4 Unified Tasks Tab Strip */}
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto py-0.5 scrollbar-none flex-1">
            {/* 1. Phòng Chat & Người Dùng */}
            <button
              id="task-btn-rooms-users"
              type="button"
              onClick={() => { setActiveTask('rooms_users'); setSelectedItemId(null); }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 active:scale-95 cursor-pointer ${
                activeTask === 'rooms_users'
                  ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/50 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <Users className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Phòng Chat & Người Dùng</span>
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                {rooms.length} · {verifiedOnlineUsersCount} online
              </span>
            </button>

            {/* 2. Kiểm Duyệt & Vi Phạm (Gộp Vi Phạm + Đã Khóa + OpenAI Kiểm Duyệt) */}
            <button
              id="task-btn-violators-banned"
              type="button"
              onClick={() => { setActiveTask('violators_banned'); setSelectedItemId(null); }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 active:scale-95 cursor-pointer ${
                activeTask === 'violators_banned'
                  ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/50 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Kiểm Duyệt & Vi Phạm</span>
              {(countUserSeverity.all + countRoomSeverity.all + sanctions.filter(s => s.isBanned).length) > 0 && (
                <span className="text-[11px] font-mono tabular-nums text-amber-300 font-bold">
                  ({countUserSeverity.all + countRoomSeverity.all + sanctions.filter(s => s.isBanned).length})
                </span>
              )}
            </button>

            {/* 3. Thông Báo Server */}
            <button
              id="task-btn-broadcast"
              type="button"
              onClick={() => { setActiveTask('broadcast'); setSelectedItemId(null); }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 active:scale-95 cursor-pointer ${
                activeTask === 'broadcast'
                  ? 'bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/50 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <Megaphone className="w-4 h-4 text-indigo-400 shrink-0" />
              <span>Thông Báo Server</span>
            </button>

            {/* 4. Báo Cáo Tố Cáo */}
            <button
              id="task-btn-reports"
              type="button"
              onClick={() => { setActiveTask('reports'); setSelectedItemId(null); }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 active:scale-95 cursor-pointer ${
                activeTask === 'reports'
                  ? 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/50 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <Flag className="w-4 h-4 text-rose-400 shrink-0" />
              <span>Báo Cáo Tố Cáo</span>
              {reports.filter(r => r.status === 'pending').length > 0 && (
                <span className="text-[11px] font-mono tabular-nums text-rose-400 font-bold">
                  ({reports.filter(r => r.status === 'pending').length})
                </span>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* KHU VỰC CẤU TRÚC 3 KHUNG CHUẨN DATASTORE (Bên Trái - Ở Giữa) */}
      <div className="flex-1 w-full flex flex-col md:flex-row overflow-hidden">
        <DatastoreFilterSidebar
          activeTask={activeTask}
          isCurrentDev={isCurrentDev}
          roomsUsersSubTab={roomsUsersSubTab}
          onSetRoomsUsersSubTab={setRoomsUsersSubTab}
          roomFilter={roomFilter}
          onSetRoomFilter={setRoomFilter}
          userFilter={userFilter}
          onSetUserFilter={setUserFilter}
          userProviderFilter={userProviderFilter}
          onSetUserProviderFilter={setUserProviderFilter}
          violatorsBannedSubTab={violatorsBannedSubTab}
          onSetViolatorsBannedSubTab={setViolatorsBannedSubTab}
          violatorTarget={violatorTarget}
          onSetViolatorTarget={setViolatorTarget}
          violatorFilter={violatorFilter}
          onSetViolatorFilter={setViolatorFilter}
          bannedFilter={bannedFilter}
          onSetBannedFilter={setBannedFilter}
          broadcastFilter={broadcastFilter}
          onSetBroadcastFilter={setBroadcastFilter}
          reportFilter={reportFilter}
          onSetReportFilter={setReportFilter}
          onClearSelectedItem={() => setSelectedItemId(null)}
          totalRoomsCount={roomsWithViolations.length}
          publicRoomsCount={publicRoomsCount}
          privateRoomsCount={privateRoomsCount}
          totalUsersCount={evaluatedUsersWithViolations.length}
          verifiedOnlineUsersCount={verifiedOnlineUsersCount}
          userProviderCounts={userProviderCounts}
          countUserSeverity={countUserSeverity}
          countRoomSeverity={countRoomSeverity}
          broadcasts={broadcasts}
          reports={reports}
          isBatchAuditing={isBatchAuditing}
          batchAuditSummary={batchAuditSummary}
          onStartOpenAiModeration={handleStartOpenAiModeration}
          onOpenManualBanModal={() => openManualBanModalForUser(null)}
        />

        <section
          id="datastore-frame-middle"
          className="flex-1 min-w-0 border-b md:border-b-0 border-slate-800 bg-slate-950/20 p-3 sm:p-4 flex flex-col overflow-hidden"
        >
          {activeTask === "broadcast" ? (
            <BroadcastComposerPanel
              broadcastType={broadcastType}
              onSetBroadcastType={setBroadcastType}
              broadcastTitle={broadcastTitle}
              onSetBroadcastTitle={setBroadcastTitle}
              broadcastMsg={broadcastMsg}
              onSetBroadcastMsg={setBroadcastMsg}
              broadcastStatus={broadcastStatus}
              onSendBroadcast={handleSendBroadcast}
            />
          ) : activeTask === "rooms_users" && roomsUsersSubTab === "rooms" && selectedItemId && selectedItemData ? (
            <RoomInspectorPanel
              selectedRoom={selectedItemData}
              roomDetailsTab={roomDetailsTab}
              onSetRoomDetailsTab={setRoomDetailsTab}
              auditFilter={auditFilter}
              onSetAuditFilter={setAuditFilter}
              roomMsgSearchQuery={roomMsgSearchQuery}
              onSetRoomMsgSearchQuery={setRoomMsgSearchQuery}
              roomMessages={roomMessages}
              filteredRoomMessages={filteredRoomMessages}
              roomMessagesDeletedCount={roomMessagesDeletedCount}
              roomMessagesWarnedCount={roomMessagesWarnedCount}
              roomUsersList={roomUsersList}
              roomImagesList={roomImagesList}
              evaluatedUsers={evaluatedUsers}
              messagesScrollRef={messagesScrollRef}
              devFileInputRef={devFileInputRef}
              devImageInputRef={devImageInputRef}
              devAttachments={devAttachments}
              onSetDevAttachments={setDevAttachments}
              devInputText={devInputText}
              onSetDevInputText={setDevInputText}
              isSendingDevMessage={isSendingDevMessage}
              onBack={() => setSelectedItemId(null)}
              onDeleteRoom={handleDeleteRoom}
              onDeleteRoomMessage={handleDeleteRoomMessage}
              onNavigateToUser={handleNavigateToUser}
              onSetPreviewImage={(url) => setPreviewImage(url)}
              onDevFileSelect={handleDevFileSelect}
              onRemoveDevAttachment={handleRemoveDevAttachment}
              onSendDevMessage={handleSendDevMessage}
            />
          ) : activeTask === "rooms_users" && roomsUsersSubTab === "users" && selectedItemId && selectedItemData ? (
            <UserInspectorPanel
              selectedUser={selectedItemData}
              userDetailsTab={userDetailsTab}
              onSetUserDetailsTab={setUserDetailsTab}
              userDevicesList={userDevicesList}
              userMessages={userMessages}
              userSessions={userSessions}
              userCloudFiles={userCloudFiles}
              userAccountMeta={userAccountMeta}
              rooms={rooms}
              sanctions={sanctions}
              isCurrentDev={isCurrentDev}
              onBack={() => setSelectedItemId(null)}
              onUnbanUser={handleUnbanUser}
              onOpenManualBanModal={(user) => openManualBanModalForUser(user)}
              onDeleteUser={handleDeleteUser}
            />
          ) : (
            <RecordListPanel
              activeTask={activeTask}
              roomsUsersSubTab={roomsUsersSubTab}
              onSetRoomsUsersSubTab={setRoomsUsersSubTab}
              violatorsBannedSubTab={violatorsBannedSubTab}
              onSetViolatorsBannedSubTab={setViolatorsBannedSubTab}
              violatorTarget={violatorTarget}
              onSetViolatorTarget={setViolatorTarget}
              violatorFilter={violatorFilter}
              onSetViolatorFilter={setViolatorFilter}
              userProviderFilter={userProviderFilter}
              onSetUserProviderFilter={setUserProviderFilter}
              searchQuery={searchQuery}
              onSetSearchQuery={setSearchQuery}
              filteredItems={filteredItems}
              selectedItemId={selectedItemId}
              onSelectItem={setSelectedItemId}
              isCurrentDev={isCurrentDev}
              isBatchAuditing={isBatchAuditing}
              batchAuditSummary={batchAuditSummary}
              rooms={rooms}
              roomsWithViolations={roomsWithViolations}
              evaluatedUsersWithViolations={evaluatedUsersWithViolations}
              userProviderCounts={userProviderCounts}
              countUserSeverity={countUserSeverity}
              countRoomSeverity={countRoomSeverity}
              sanctions={sanctions}
              worstViolatorUser={worstViolatorUser}
              onOpenManualBanModal={openManualBanModalForUser}
              onStartOpenAiModeration={handleStartOpenAiModeration}
              onPurgeTestRooms={handlePurgeTestRooms}
              onPurgeTestUsers={handlePurgeTestUsers}
              onDeleteRoom={handleDeleteRoom}
              onUnbanUser={handleUnbanUser}
              onFetchViolationDetails={fetchViolationDetailsForTarget}
              onOpenDetailModal={() => setShowDetailModal(true)}
            />
          )}
        </section>
      </div>

      <DatastoreModals
        activeTask={activeTask}
        violatorsBannedSubTab={violatorsBannedSubTab}
        violatorTarget={violatorTarget}
        showDetailModal={showDetailModal}
        onCloseDetailModal={() => setShowDetailModal(false)}
        selectedItemData={selectedItemData}
        violationIncidentsMap={violationIncidentsMap}
        isLoadingViolationDetails={isLoadingViolationDetails}
        isCurrentDev={isCurrentDev}
        currentUserUid={currentUser?.uid}
        isApplyingManualBan={isApplyingManualBan}
        onDeleteReportedMessage={handleDeleteReportedMessage}
        onBanUserFromReport={handleBanUserFromReport}
        onResolveReport={handleResolveReport}
        onDismissReport={handleDismissReport}
        onUnbanUser={handleUnbanUser}
        onExecuteManualBan={handleExecuteManualBan}
        onClearTestViolations={handleClearTestViolations}
        onShowDevToast={showDevToast}
        onNavigateToInspector={(isRoomTarget) => {
          setActiveTask("rooms_users");
          if (isRoomTarget) {
            setRoomsUsersSubTab("rooms");
            setRoomDetailsTab("chat");
          } else {
            setRoomsUsersSubTab("users");
            setUserDetailsTab("info");
          }
        }}
        previewImage={previewImage}
        onClosePreviewImage={() => setPreviewImage(null)}
        showStorageAvatarsModal={showStorageAvatarsModal}
        onCloseStorageAvatarsModal={() => setShowStorageAvatarsModal(false)}
        devToast={devToast}
        onCloseDevToast={() => setDevToast(null)}
        confirmDialog={confirmDialog}
        isConfirmRunning={isConfirmRunning}
        onCloseConfirmDialog={() => setConfirmDialog(null)}
        onRunConfirmDialog={async () => {
          if (!confirmDialog) return;
          setIsConfirmRunning(true);
          try {
            await confirmDialog.onConfirm();
          } finally {
            setIsConfirmRunning(false);
            setConfirmDialog(null);
          }
        }}
        showManualBanModal={showManualBanModal}
        onCloseManualBanModal={() => setShowManualBanModal(false)}
        manualBanTargetUser={manualBanTargetUser}
        onSetManualBanTargetUser={setManualBanTargetUser}
        evaluatedUsersWithViolations={evaluatedUsersWithViolations}
      />
    </div>
  );
};
