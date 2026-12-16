import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ArrowLeft,
  Bug,
  ChevronUp,
  Code2,
  ExternalLink,
  History,
  Layers,
  Loader2,
  MessageSquare,
  Pin,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  deleteDoc,
} from '../supabase/firestoreCompat';
import { db } from '../supabase/config';
import { useAuth, getClientDeviceId } from '../context/AuthContext';
import { useLanguage, pickLang, getLocaleTag } from '../context/LanguageContext';
import {
  BugReport,
  BugReportCategory,
  BugReportComment,
  BugReportSeverity,
  BugReportStatus,
} from '../types';
import { isDevUser } from '../utils/devModeration';
import { openSafeExternalTab } from '../utils/fileDownload';
import { showGlobalToast } from '../utils/toast';
import { CloudSendLogo } from './CloudSendLogo';
import { SilkFabricBackground } from './SilkFabricBackground';
import { getPageSegments, pushPageRoute } from '../utils/urlRoute';
import {
  APP_VERSION_TAG,
  CATEGORY_META,
  SEVERITY_META,
  STATUS_META,
  compressBugScreenshot,
  detectClientEnvironment,
  getShortReporterName,
} from './bugs/bugFeedbackUtils';
import { ReporterAvatar } from './bugs/BugAvatar';
import { BugChangelogView } from './bugs/BugChangelogView';
import { BugDetailModal } from './bugs/BugDetailModal';
import { BugCreateModal } from './bugs/BugCreateModal';
import { getDemoBugReports } from './bugs/demoBugSamples';
import { playDeleteSound } from '../utils/sound';

interface BugFeedbackPageProps {
  onBack: () => void;
  backLabel?: string;
  backLabelShort?: string;
  onOpenRules?: () => void;
  initialBugId?: string;
  forceDemoMode?: boolean;
}

export const BugFeedbackPage: React.FC<BugFeedbackPageProps> = ({
  onBack,
  backLabel,
  backLabelShort,
  onOpenRules,
  initialBugId,
  forceDemoMode = false,
}) => {
  const { currentUser, userProfile, settings } = useAuth();
  const { currentLang } = useLanguage();
  const pick = <T,>(vi: T, en: T, zh?: T): T => pickLang(currentLang, vi, en, zh);

  const realIsDev = isDevUser(currentUser?.email);
  const [isDemoSampleMode, setIsDemoSampleMode] = useState<boolean>(forceDemoMode);
  const [demoDevPreview, setDemoDevPreview] = useState<boolean>(false);
  const effectiveDevMode = realIsDev || demoDevPreview || isDemoSampleMode;

  const actorUid = currentUser?.uid || `visitor_${getClientDeviceId()}`;
  const actorName =
    userProfile?.displayName ||
    currentUser?.displayName ||
    (realIsDev ? 'Hoàng Đức Thiện' : pick('Khách dùng thử', 'Guest Tester', '访客体验'));
  const actorAvatarUrl =
    settings?.customAvatarUrl || userProfile?.customAvatarUrl || currentUser?.photoURL || '';
  const actorAvatarColor = settings?.avatarColor || userProfile?.avatarColor || '#10b981';
  const actorDevice = settings?.deviceName || detectClientEnvironment();

  const [firestoreBugs, setFirestoreBugs] = useState<BugReport[]>([]);
  const [hasLoadedCloud, setHasLoadedCloud] = useState<boolean>(false);
  const [demoAddedBugs, setDemoAddedBugs] = useState<BugReport[]>([]);
  const [demoOverrides, setDemoOverrides] = useState<Record<string, Partial<BugReport>>>({});
  const [demoDeletedIds, setDemoDeletedIds] = useState<Record<string, boolean>>({});

  const [activeView, setActiveView] = useState<'tracker' | 'changelog'>('tracker');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | BugReportStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | BugReportCategory>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | BugReportSeverity>('all');
  const [sortBy, setSortBy] = useState<'votes' | 'newest' | 'updated'>('newest');
  const [showMobileFilters, setShowMobileFilters] = useState<boolean>(false);

  const [selectedBugId, setSelectedBugId] = useState<string | null>(() => {
    if (initialBugId) return initialBugId;
    const segs = getPageSegments();
    if ((segs[0] === 'bugs' || segs[0] === 'feedback') && segs[1]) {
      return segs[1];
    }
    return null;
  });

  const [isCreateOpen, setIsCreateOpen] = useState<boolean>(false);
  const [newTitle, setNewTitle] = useState<string>('');
  const [newCategory, setNewCategory] = useState<BugReportCategory>('transfer');
  const [newSeverity, setNewSeverity] = useState<BugReportSeverity>('medium');
  const [newDescription, setNewDescription] = useState<string>('');
  const [newSteps, setNewSteps] = useState<string>('');
  const [newErrorLog, setNewErrorLog] = useState<string>('');
  const [newEnv, setNewEnv] = useState<string>(() => detectClientEnvironment());
  const [newScreenshot, setNewScreenshot] = useState<string>('');
  const [isSubmittingBug, setIsSubmittingBug] = useState<boolean>(false);
  const [createError, setCreateError] = useState<string>('');
  const screenshotInputRef = useRef<HTMLInputElement | null>(null);

  const [commentText, setCommentText] = useState<string>('');
  const [isPostingComment, setIsPostingComment] = useState<boolean>(false);

  const [devDraftStatus, setDevDraftStatus] = useState<BugReportStatus>('open');
  const [devDraftFixedVersion, setDevDraftFixedVersion] = useState<string>('');
  const [devDraftReply, setDevDraftReply] = useState<string>('');
  const [isSavingDevPanel, setIsSavingDevPanel] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  useEffect(() => {
    const q = query(collection(db, 'bug_reports'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: BugReport[] = snapshot.docs
          .map((d) => {
            const data = d.data() as Partial<BugReport>;
            return {
              id: d.id,
              code: data.code || `BUG-${d.id.slice(-3).toUpperCase()}`,
              title: data.title || '',
              description: data.description || '',
              stepsToReproduce: data.stepsToReproduce || '',
              category: (data.category as BugReportCategory) || 'other',
              severity: (data.severity as BugReportSeverity) || 'medium',
              status: (data.status as BugReportStatus) || 'open',
              reporterUid: data.reporterUid || '',
              reporterName: data.reporterName || 'User',
              reporterAvatarUrl: data.reporterAvatarUrl || '',
              reporterAvatarColor: data.reporterAvatarColor || '',
              reporterDevice: data.reporterDevice || '',
              environment: data.environment || '',
              appVersion: data.appVersion || APP_VERSION_TAG,
              errorLog: data.errorLog || '',
              screenshotUrl: data.screenshotUrl || '',
              upvoterIds: Array.isArray(data.upvoterIds) ? data.upvoterIds : [],
              isPinned: Boolean(data.isPinned),
              fixedVersion: data.fixedVersion || '',
              devResponse: data.devResponse || null,
              comments: Array.isArray(data.comments) ? data.comments : [],
              createdAt: data.createdAt || new Date().toISOString(),
              updatedAt: data.updatedAt || data.createdAt || new Date().toISOString(),
              isDemoSeed: Boolean(data.isDemoSeed),
            };
          })
          .filter((item) => !item.isDemoSeed);
        setFirestoreBugs(list);
        setHasLoadedCloud(true);
      },
      (err) => {
        console.warn('[BugFeedbackPage] Firestore bug_reports listener notice:', err);
        setHasLoadedCloud(true);
      }
    );

    return () => unsubscribe();
  }, []);

  const demoSampleList = useMemo(
    () => (isDemoSampleMode ? [...demoAddedBugs, ...getDemoBugReports(currentLang)] : []),
    [isDemoSampleMode, demoAddedBugs, currentLang]
  );

  const activeBugs = useMemo(() => {
    const source = isDemoSampleMode ? demoSampleList : firestoreBugs;
    return source
      .filter((b) => !demoDeletedIds[b.id])
      .map((b) => (demoOverrides[b.id] ? { ...b, ...demoOverrides[b.id] } : b));
  }, [isDemoSampleMode, demoSampleList, firestoreBugs, demoOverrides, demoDeletedIds]);

  const activeExtraFilterCount =
    (categoryFilter !== 'all' ? 1 : 0) +
    (severityFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'newest' ? 1 : 0);

  const filteredBugs = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase();
    const list = activeBugs.filter((bug) => {
      if (statusFilter !== 'all' && bug.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && bug.category !== categoryFilter) return false;
      if (severityFilter !== 'all' && bug.severity !== severityFilter) return false;
      if (qLower) {
        const hay = `${bug.code} ${bug.title} ${bug.description} ${bug.reporterName} ${bug.devResponse?.text || ''}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (Boolean(a.isPinned) !== Boolean(b.isPinned)) {
        return a.isPinned ? -1 : 1;
      }
      if (sortBy === 'votes') {
        const diff = (b.upvoterIds?.length || 0) - (a.upvoterIds?.length || 0);
        if (diff !== 0) return diff;
      }
      if (sortBy === 'updated') {
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [activeBugs, statusFilter, categoryFilter, severityFilter, searchQuery, sortBy]);

  const selectedBug = useMemo(() => {
    if (!selectedBugId) return null;
    return activeBugs.find((b) => b.id === selectedBugId) || null;
  }, [activeBugs, selectedBugId]);

  useEffect(() => {
    if (!selectedBug) return;
    setDevDraftStatus(selectedBug.status);
    setDevDraftFixedVersion(selectedBug.fixedVersion || '');
    setDevDraftReply(selectedBug.devResponse?.text || '');
    setConfirmDeleteId(null);
  }, [selectedBug?.id, selectedBug?.status, selectedBug?.fixedVersion, selectedBug?.devResponse?.text]);

  const similarExistingBugs = useMemo(() => {
    const words = newTitle
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 3);
    if (words.length < 2) return [];
    return activeBugs
      .map((bug) => {
        const hay = `${bug.title} ${bug.description}`.toLowerCase();
        const matches = words.filter((w) => hay.includes(w)).length;
        return { bug, matches };
      })
      .filter((x) => x.matches >= 2)
      .sort((a, b) => b.matches - a.matches)
      .slice(0, 3)
      .map((x) => x.bug);
  }, [newTitle, activeBugs]);

  const stats = useMemo(() => {
    const total = activeBugs.length;
    const openCount = activeBugs.filter((b) => b.status === 'open').length;
    const workingCount = activeBugs.filter(
      (b) => b.status === 'investigating' || b.status === 'in_progress'
    ).length;
    const resolvedCount = activeBugs.filter((b) => b.status === 'resolved').length;
    const totalVotes = activeBugs.reduce((acc, b) => acc + (b.upvoterIds?.length || 0), 0);
    return { total, openCount, workingCount, resolvedCount, totalVotes };
  }, [activeBugs]);

  const changelogGroups = useMemo(() => {
    const resolved = activeBugs
      .filter((b) => b.status === 'resolved')
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    const map = new Map<string, BugReport[]>();
    for (const item of resolved) {
      const ver = item.fixedVersion?.trim() || APP_VERSION_TAG;
      if (!map.has(ver)) map.set(ver, []);
      map.get(ver)!.push(item);
    }
    return Array.from(map.entries());
  }, [activeBugs]);

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString(getLocaleTag(currentLang), {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    } catch {
      return iso;
    }
  };

  const formatDateTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleString(getLocaleTag(currentLang), {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  const openBugDetail = (bug: BugReport) => {
    setSelectedBugId(bug.id);
    pushPageRoute(['bugs', bug.id]);
  };

  const closeBugDetail = () => {
    setSelectedBugId(null);
    setConfirmDeleteId(null);
    pushPageRoute(['bugs']);
  };

  const handleToggleUpvote = async (bug: BugReport, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const alreadyVoted = bug.upvoterIds.includes(actorUid);
    const nextVotes = alreadyVoted
      ? bug.upvoterIds.filter((id) => id !== actorUid)
      : [...bug.upvoterIds, actorUid];

    if (isDemoSampleMode || bug.isDemoSeed) {
      setDemoOverrides((prev) => ({
        ...prev,
        [bug.id]: {
          ...(prev[bug.id] || {}),
          upvoterIds: nextVotes,
        },
      }));
      return;
    }

    try {
      await updateDoc(doc(db, 'bug_reports', bug.id), {
        upvoterIds: nextVotes,
      });
    } catch (err) {
      console.warn('[BugFeedbackPage] Upvote failed:', err);
    }
  };

  const handleSubmitNewBug = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    if (newTitle.trim().length < 4) {
      setCreateError(
        pick(
          'Vui lòng nhập tiêu đề hoặc tóm tắt lỗi (tối thiểu 4 ký tự).',
          'Please enter a short bug title (at least 4 characters).',
          '请输入简短的标题（至少 4 个字符）。'
        )
      );
      return;
    }
    if (newDescription.trim().length < 6) {
      setCreateError(
        pick(
          'Vui lòng nhập nội dung tin nhắn báo lỗi chi tiết hơn.',
          'Please describe the issue in a bit more detail.',
          '请补充更详细的问题描述。'
        )
      );
      return;
    }

    setIsSubmittingBug(true);
    try {
      const nowIso = new Date().toISOString();
      const nextNum = 101 + activeBugs.length;
      const newId = `bug_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const newBug: BugReport = {
        id: newId,
        code: `BUG-${nextNum}`,
        title: newTitle.trim(),
        description: newDescription.trim(),
        stepsToReproduce: newSteps.trim(),
        category: newCategory,
        severity: newSeverity,
        status: 'open',
        reporterUid: actorUid,
        reporterName: actorName,
        reporterAvatarUrl: actorAvatarUrl,
        reporterAvatarColor: actorAvatarColor,
        reporterDevice: actorDevice,
        environment: newEnv.trim() || detectClientEnvironment(),
        appVersion: APP_VERSION_TAG,
        errorLog: newErrorLog.trim(),
        screenshotUrl: newScreenshot,
        upvoterIds: [actorUid],
        isPinned: false,
        fixedVersion: '',
        devResponse: null,
        comments: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      if (isDemoSampleMode) {
        setDemoAddedBugs((prev) => [{ ...newBug, isDemoSeed: true }, ...prev]);
        setIsCreateOpen(false);
        setNewTitle('');
        setNewDescription('');
        setNewSteps('');
        setNewErrorLog('');
        setNewScreenshot('');
        setActiveView('tracker');
        showGlobalToast(
          pick('Đã thêm báo lỗi mẫu trong chế độ Demo!', 'Added bug report in Demo mode!', '已在演示模式中添加示例报告！'),
          'success'
        );
        return;
      }

      await setDoc(doc(db, 'bug_reports', newId), newBug);

      setIsCreateOpen(false);
      setNewTitle('');
      setNewDescription('');
      setNewSteps('');
      setNewErrorLog('');
      setNewScreenshot('');
      setActiveView('tracker');
      showGlobalToast(
        pick('Đã gửi báo lỗi tới đội ngũ DEV!', 'Bug report submitted to DEV team!', '缺陷报告已提交至开发团队！'),
        'success'
      );
    } catch (err) {
      console.error('[BugFeedbackPage] Submit failed:', err);
      setCreateError(
        pick(
          'Không thể gửi báo lỗi lên máy chủ. Vui lòng thử lại.',
          'Failed to submit bug report. Please try again.',
          '提交失败，请重试。'
        )
      );
    } finally {
      setIsSubmittingBug(false);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBug || !commentText.trim() || isPostingComment) return;
    setIsPostingComment(true);

    const newComment: BugReportComment = {
      id: `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      authorId: actorUid,
      authorName:
        effectiveDevMode && !realIsDev
          ? `${getShortReporterName(actorName)} (Demo DEV)`
          : actorName,
      authorRole: effectiveDevMode ? 'dev' : 'user',
      text: commentText.trim(),
      createdAt: new Date().toISOString(),
    };

    const nextComments = [...(selectedBug.comments || []), newComment];
    const nowIso = new Date().toISOString();

    try {
      if (isDemoSampleMode || (!realIsDev && demoDevPreview) || selectedBug.isDemoSeed) {
        setDemoOverrides((prev) => ({
          ...prev,
          [selectedBug.id]: {
            ...(prev[selectedBug.id] || {}),
            comments: nextComments,
            updatedAt: nowIso,
          },
        }));
      } else {
        await updateDoc(doc(db, 'bug_reports', selectedBug.id), {
          comments: nextComments,
          updatedAt: nowIso,
        });
      }
      setCommentText('');
    } catch (err) {
      console.warn('[BugFeedbackPage] Comment error:', err);
      showGlobalToast(pick('Không gửi được bình luận.', 'Could not post comment.', '无法发送评论。'), 'error');
    } finally {
      setIsPostingComment(false);
    }
  };

  const handleSaveDevUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBug || !effectiveDevMode) return;
    setIsSavingDevPanel(true);

    const nowIso = new Date().toISOString();
    const trimmedReply = devDraftReply.trim();
    const nextDevResponse = trimmedReply
      ? {
          text: trimmedReply,
          responderName: realIsDev
            ? `${userProfile?.displayName || 'Hoàng Đức Thiện'} (DEV)`
            : `${getShortReporterName(actorName)} (Demo DEV)`,
          updatedAt: nowIso,
        }
      : null;

    const patch = {
      status: devDraftStatus,
      fixedVersion: devDraftFixedVersion.trim() || '',
      devResponse: nextDevResponse,
      updatedAt: nowIso,
    };

    try {
      if (isDemoSampleMode || (!realIsDev && demoDevPreview) || selectedBug.isDemoSeed) {
        setDemoOverrides((prev) => ({
          ...prev,
          [selectedBug.id]: {
            ...(prev[selectedBug.id] || {}),
            ...patch,
          },
        }));
        showGlobalToast(
          pick('Đã áp dụng trên bản Demo cục bộ!', 'Applied in local Demo!', '已在本地演示模式生效！'),
          'success'
        );
      } else {
        await updateDoc(doc(db, 'bug_reports', selectedBug.id), patch);
        showGlobalToast(
          pick('Đã lưu trạng thái & phản hồi DEV lên Cloud!', 'Saved DEV update to Cloud!', '已将开发者更新保存至云端！'),
          'success'
        );
      }
    } catch (err) {
      console.warn('[BugFeedbackPage] Dev save failed:', err);
      showGlobalToast(pick('Lỗi lưu cập nhật DEV.', 'Error saving DEV update.', '保存失败。'), 'error');
    } finally {
      setIsSavingDevPanel(false);
    }
  };

  const handleTogglePin = async (bug: BugReport) => {
    if (!effectiveDevMode) return;
    const nextPinned = !bug.isPinned;
    if (isDemoSampleMode || (!realIsDev && demoDevPreview) || bug.isDemoSeed) {
      setDemoOverrides((prev) => ({
        ...prev,
        [bug.id]: {
          ...(prev[bug.id] || {}),
          isPinned: nextPinned,
        },
      }));
      return;
    }
    try {
      await updateDoc(doc(db, 'bug_reports', bug.id), { isPinned: nextPinned });
    } catch (err) {
      console.warn('[BugFeedbackPage] Pin toggle failed:', err);
    }
  };

  const handleDeleteBug = async (bug: BugReport) => {
    const canOwnerDelete = bug.reporterUid === actorUid;
    if (!effectiveDevMode && !canOwnerDelete) return;
    playDeleteSound();

    if (isDemoSampleMode || bug.isDemoSeed || (!realIsDev && demoDevPreview && !canOwnerDelete)) {
      setDemoDeletedIds((prev) => ({ ...prev, [bug.id]: true }));
      closeBugDetail();
      return;
    }
    try {
      await deleteDoc(doc(db, 'bug_reports', bug.id));
      closeBugDetail();
      showGlobalToast(pick('Đã xóa báo lỗi.', 'Bug report deleted.', '已删除缺陷报告。'), 'info');
    } catch (err) {
      console.warn('[BugFeedbackPage] Delete failed:', err);
    }
  };

  const handleCopyLink = (bug: BugReport) => {
    const url = `${window.location.origin}/?page=bugs/${encodeURIComponent(bug.id)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedId(bug.id);
    setTimeout(() => setCopiedId(null), 1800);
    showGlobalToast(pick('Đã sao chép liên kết báo lỗi!', 'Copied issue link!', '已复制链接！'), 'success');
  };

  const processScreenshotFile = async (file: File) => {
    if (!file || !file.type.startsWith('image/')) {
      setCreateError(pick('Vui lòng chọn tệp hình ảnh hợp lệ.', 'Please choose a valid image file.', '请选择有效的图片文件。'));
      return;
    }
    try {
      const compressed = await compressBugScreenshot(file);
      setNewScreenshot(compressed);
      setCreateError('');
    } catch {
      setCreateError(pick('Không đọc được ảnh chụp màn hình.', 'Could not process screenshot.', '无法读取截图。'));
    }
  };

  const handleScreenshotSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processScreenshotFile(file);
  };

  return (
    <div className="fixed inset-0 sm:static h-[100dvh] w-full flex flex-col bg-[#070b13] text-slate-100 overflow-hidden relative selection:bg-emerald-500 selection:text-slate-950 font-sans">
      <SilkFabricBackground
        className="fixed inset-0 pointer-events-none -z-10"
        intensity="subtle"
        showParticles={false}
        showGrid={true}
      />

      {/* Top Bar Contract — Mobile never crushes title */}
      <header className="shrink-0 z-30 bg-[#0b101b]/98 md:bg-[#0b101b]/95 md:backdrop-blur-md border-b border-slate-800/80 px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-6">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            aria-label={backLabel || pick('Quay lại', 'Back', '返回')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-800 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-emerald-400" />
            <span className="hidden sm:inline">{backLabel || pick('Quay lại ClSend', 'Back to ClSend', '返回 ClSend')}</span>
            <span className="sm:hidden">{backLabelShort || pick('Quay lại', 'Back', '返回')}</span>
          </button>

          <div className="h-4 w-px bg-slate-800 shrink-0 hidden sm:block" aria-hidden="true" />

          <div className="flex items-center gap-2 min-w-0">
            <CloudSendLogo className="w-7 h-7 rounded-xl shrink-0 hidden sm:block" size={28} />
            <h1 className="font-bold text-sm sm:text-base text-white truncate tracking-tight">
              <span className="sm:hidden">{pick('Báo lỗi & DEV', 'Bugs & DEV', '缺陷反馈')}</span>
              <span className="hidden sm:inline">{pick('Báo lỗi & Phản hồi DEV', 'Bug Tracker & DEV Feedback', '缺陷反馈与开发者回应')}</span>
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              const next = !isDemoSampleMode;
              setIsDemoSampleMode(next);
              if (!realIsDev) setDemoDevPreview(next);
            }}
            className={`hidden sm:inline-flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              isDemoSampleMode
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/45'
                : 'bg-slate-900 text-slate-300 hover:text-white border-slate-800'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>
              {isDemoSampleMode
                ? pick('Dữ liệu mẫu: BẬT', 'Sample Data: ON', '示例数据：开')
                : pick('Xem mẫu', 'Samples', '查看示例')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => openSafeExternalTab('/?page=bugs')}
            title={pick('Mở trang Báo lỗi ở tab mới', 'Open in new tab', '在新标签页打开')}
            className="hidden lg:inline-flex items-center justify-center min-w-[38px] min-h-[38px] rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 transition-colors cursor-pointer"
          >
            <ExternalLink className="w-4 h-4" />
          </button>

          <button
            id="open-new-bug-modal-btn"
            type="button"
            onClick={() => {
              setNewEnv(detectClientEnvironment());
              setCreateError('');
              setIsCreateOpen(true);
            }}
            className="min-h-[38px] inline-flex items-center gap-1 px-3 sm:px-4 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span className="sm:hidden">{pick('Báo lỗi', 'Report', '提交')}</span>
            <span className="hidden sm:inline">{pick('Báo lỗi mới', 'Report Bug', '提交缺陷')}</span>
          </button>
        </div>
      </header>

      {/* ACTIVE SAMPLE DATA BAR */}
      {isDemoSampleMode && (
        <div className="shrink-0 w-full bg-emerald-500/10 border-b border-emerald-500/25 px-3 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-emerald-200 min-w-0">
            <Code2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate font-medium">
              {pick(
                'Đang xem dữ liệu mẫu cục bộ (5 báo lỗi minh họa)',
                'Viewing local sample data (5 illustrative issues)',
                '正在查看本地示例数据（5 条演示问题）'
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsDemoSampleMode(false);
              if (!realIsDev) setDemoDevPreview(false);
            }}
            className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:text-white text-[11px] font-semibold cursor-pointer shrink-0"
          >
            {pick('Quay về dữ liệu thật', 'Back to Live Data', '返回真实数据')}
          </button>
        </div>
      )}

      {/* UNIFIED COMPACT FILTER TOOLBAR */}
      <div className="shrink-0 w-full bg-[#0d121d] border-b border-slate-800/80 px-3 sm:px-6 py-2.5 space-y-2">
        {/* Row 1: Search + Mobile Filter/Demo actions + View Switcher */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={pick(
                'Tìm lỗi, mã BUG, phản hồi...',
                'Search bugs, code, reply...',
                '搜索标题、编号或回复...'
              )}
              className="w-full min-h-[38px] bg-slate-950 border border-slate-800 focus:border-emerald-500/60 rounded-xl pl-9 pr-8 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Mobile: Filter drawer toggle */}
          <button
            type="button"
            onClick={() => setShowMobileFilters((v) => !v)}
            className={`md:hidden min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
              showMobileFilters || activeExtraFilterCount > 0
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/45'
                : 'bg-slate-950 text-slate-300 border-slate-800'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{pick('Lọc', 'Filter', '筛选')}</span>
            {activeExtraFilterCount > 0 && (
              <span className="font-mono text-[11px] tabular-nums">({activeExtraFilterCount})</span>
            )}
          </button>

          {/* Desktop View Switcher */}
          <div className="hidden md:inline-flex items-center p-0.5 rounded-xl bg-slate-950 border border-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => setActiveView('tracker')}
              className={`clsend-nav-item min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeView === 'tracker'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{pick('Danh sách Lỗi', 'Issue List', '缺陷列表')}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('changelog')}
              className={`clsend-nav-item min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeView === 'changelog'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>{pick('Nhật ký Bản vá', 'Changelog', '修复日志')}</span>
            </button>
          </div>
        </div>

        {/* Row 2: Compact View Switch (mobile) + Clean Horizontal Status Tabs */}
        <div className="flex items-center gap-2">
          <div className="md:hidden inline-flex items-center p-0.5 rounded-xl bg-slate-950 border border-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => setActiveView('tracker')}
              className={`clsend-nav-item min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeView === 'tracker'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400'
              }`}
            >
              {pick('Lỗi', 'Issues', '列表')}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('changelog')}
              className={`clsend-nav-item min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeView === 'changelog'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400'
              }`}
            >
              {pick('Bản vá', 'Fixes', '日志')}
            </button>
          </div>

          <div className="flex-1 flex items-center gap-1 overflow-x-auto no-scrollbar">
            {(
              [
                { key: 'all', vi: 'Tất cả', en: 'All', zh: '全部' },
                { key: 'open', vi: 'Chờ', en: 'Open', zh: '待处理' },
                { key: 'investigating', vi: 'Kiểm tra', en: 'Checking', zh: '排查' },
                { key: 'in_progress', vi: 'Đang sửa', en: 'Fixing', zh: '修复中' },
                { key: 'resolved', vi: 'Đã sửa', en: 'Fixed', zh: '已修复' },
              ] as const
            ).map((st) => (
              <button
                key={st.key}
                type="button"
                onClick={() => {
                  setActiveView('tracker');
                  setStatusFilter(st.key);
                }}
                className={`clsend-nav-item min-h-[32px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeView === 'tracker' && statusFilter === st.key
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/45 font-semibold'
                    : 'bg-slate-950/70 text-slate-400 hover:text-slate-200 border-slate-800'
                }`}
              >
                {pick(st.vi, st.en, st.zh)}
              </button>
            ))}
          </div>

          {/* Desktop Inline Dropdowns */}
          <div className="hidden md:flex items-center gap-1.5 shrink-0">
            <select
              value={categoryFilter}
              onChange={(e) => {
                setActiveView('tracker');
                setCategoryFilter(e.target.value as 'all' | BugReportCategory);
              }}
              aria-label={pick('Lọc danh mục', 'Filter category', '筛选分类')}
              className="min-h-[34px] bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1 text-xs text-slate-300 focus:outline-none focus:border-emerald-500/50 cursor-pointer"
            >
              <option value="all">{pick('Mọi danh mục', 'All categories', '所有分类')}</option>
              {(Object.keys(CATEGORY_META) as BugReportCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {pick(CATEGORY_META[cat].vi, CATEGORY_META[cat].en, CATEGORY_META[cat].zh)}
                </option>
              ))}
            </select>

            <select
              value={severityFilter}
              onChange={(e) => {
                setActiveView('tracker');
                setSeverityFilter(e.target.value as 'all' | BugReportSeverity);
              }}
              aria-label={pick('Lọc mức độ', 'Filter severity', '筛选严重度')}
              className="min-h-[34px] bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1 text-xs text-slate-300 focus:outline-none focus:border-emerald-500/50 cursor-pointer"
            >
              <option value="all">{pick('Mọi mức độ', 'All severities', '所有严重度')}</option>
              {(Object.keys(SEVERITY_META) as BugReportSeverity[]).map((sev) => (
                <option key={sev} value={sev}>
                  {pick(SEVERITY_META[sev].vi, SEVERITY_META[sev].en, SEVERITY_META[sev].zh)}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'votes' | 'newest' | 'updated')}
              aria-label={pick('Sắp xếp', 'Sort', '排序')}
              className="min-h-[34px] bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1 text-xs text-slate-300 focus:outline-none focus:border-emerald-500/50 cursor-pointer"
            >
              <option value="newest">{pick('Mới gửi nhất', 'Newest', '最新提交')}</option>
              <option value="votes">{pick('Nhiều +1 nhất', 'Most Upvoted', '最多投票')}</option>
              <option value="updated">{pick('Mới phản hồi', 'Recently Updated', '最近更新')}</option>
            </select>
          </div>
        </div>

        {/* Mobile Collapsible Extra Filters Drawer */}
        {showMobileFilters && (
          <div className="md:hidden pt-1 grid grid-cols-2 gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => {
                setActiveView('tracker');
                setCategoryFilter(e.target.value as 'all' | BugReportCategory);
              }}
              className="min-h-[38px] bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none"
            >
              <option value="all">{pick('Mọi danh mục', 'All categories', '所有分类')}</option>
              {(Object.keys(CATEGORY_META) as BugReportCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {pick(CATEGORY_META[cat].vi, CATEGORY_META[cat].en, CATEGORY_META[cat].zh)}
                </option>
              ))}
            </select>

            <select
              value={severityFilter}
              onChange={(e) => {
                setActiveView('tracker');
                setSeverityFilter(e.target.value as 'all' | BugReportSeverity);
              }}
              className="min-h-[38px] bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none"
            >
              <option value="all">{pick('Mọi mức độ', 'All severities', '所有严重度')}</option>
              {(Object.keys(SEVERITY_META) as BugReportSeverity[]).map((sev) => (
                <option key={sev} value={sev}>
                  {pick(SEVERITY_META[sev].vi, SEVERITY_META[sev].en, SEVERITY_META[sev].zh)}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'votes' | 'newest' | 'updated')}
              className="col-span-2 min-h-[38px] bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none"
            >
              <option value="newest">{pick('Sắp xếp: Mới gửi nhất', 'Sort: Newest', '排序：最新')}</option>
              <option value="votes">{pick('Sắp xếp: Nhiều +1 nhất', 'Sort: Most Upvoted', '排序：最多投票')}</option>
              <option value="updated">{pick('Sắp xếp: Mới phản hồi', 'Sort: Recently Updated', '排序：最近更新')}</option>
            </select>
          </div>
        )}
      </div>

      {/* CLEAN SINGLE-LINE MOBILE + FULL DESKTOP SUMMARY STRIP */}
      <div className="shrink-0 w-full bg-[#090d16] border-b border-slate-800/80 px-3 sm:px-6 py-2 flex items-center justify-between gap-2 text-[11px] sm:text-xs">
        <div className="flex items-center gap-2 sm:gap-5 min-w-0 truncate tabular-nums">
          <span className="text-slate-300 font-medium sm:hidden truncate">
            {stats.total} {pick('lỗi', 'issues', '条')} ·{' '}
            <span className="text-amber-300">{stats.openCount} {pick('chờ', 'open', '待')}</span> ·{' '}
            <span className="text-emerald-400">{stats.resolvedCount} {pick('xong', 'fixed', '修')}</span>
          </span>

          <div className="hidden sm:flex flex-wrap items-center gap-x-5 gap-y-1">
            <div className="flex items-baseline gap-1.5">
              <span className="text-slate-400">{pick('Tổng báo lỗi:', 'Total:', '总计：')}</span>
              <span className="font-mono font-bold text-white">{stats.total}</span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-amber-300/90">{pick('Chờ xử lý:', 'Open:', '待处理：')}</span>
              <span className="font-mono font-bold text-amber-300">{stats.openCount}</span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-sky-300/90">{pick('Đang xử lý:', 'Active:', '处理中：')}</span>
              <span className="font-mono font-bold text-sky-300">{stats.workingCount}</span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-emerald-300/90">{pick('Đã sửa:', 'Fixed:', '已修复：')}</span>
              <span className="font-mono font-bold text-emerald-400">{stats.resolvedCount}</span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-slate-400">{pick('Lượt đồng tình:', 'Upvotes:', '投票：')}</span>
              <span className="font-mono font-bold text-slate-200">{stats.totalVotes}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {onOpenRules && (
            <button
              type="button"
              onClick={onOpenRules}
              className="text-[11px] sm:text-xs text-emerald-400 sm:text-slate-400 hover:text-emerald-300 transition-colors cursor-pointer whitespace-nowrap font-medium"
            >
              <span className="sm:hidden">{pick('Xem Nội quy →', 'Rules →', '条款 →')}</span>
              <span className="hidden sm:inline">{pick('Xem Nội Quy & Hỗ trợ', 'Rules & Support', '社区规范与支持')}</span>
            </button>
          )}
        </div>
      </div>

      {/* MAIN ISSUE TRACKER GRID */}
      <main className="flex-1 min-h-0 w-full overflow-y-auto px-3 sm:px-6 py-3.5 sm:py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div key={`${activeView}-${statusFilter}`} className="clsend-enter h-full">
        {activeView === 'tracker' ? (
          !isDemoSampleMode && !hasLoadedCloud ? (
            <div className="h-full min-h-[240px] flex flex-col items-center justify-center gap-2 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
              <span className="text-xs font-mono">
                {pick('Đang tải danh sách báo lỗi...', 'Loading bug reports...', '正在加载缺陷列表...')}
              </span>
            </div>
          ) : filteredBugs.length === 0 ? (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center gap-3 px-4">
              <div className="w-12 h-12 rounded-2xl bg-[#101624] border border-slate-800 flex items-center justify-center text-emerald-400">
                <Bug className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-md">
                <h2 className="text-base font-bold text-white">
                  {activeBugs.length === 0
                    ? pick('Chưa có báo lỗi nào được gửi', 'No bug reports submitted yet', '暂无缺陷报告')
                    : pick('Không tìm thấy báo lỗi phù hợp bộ lọc', 'No matching bug reports found', '未找到符合筛选条件的报告')}
                </h2>
                <p className="text-xs sm:text-sm text-slate-400">
                  {activeBugs.length === 0
                    ? pick(
                        'Khi người dùng gửi báo cáo, mỗi lỗi sẽ hiển thị thành thẻ rõ ràng kèm ảnh chụp màn hình và phản hồi từ DEV.',
                        'Submitted issues appear clearly with environment details, screenshots, and official DEV replies.',
                        '用户提交反馈后，每条记录将清晰展示环境信息、截图及开发者官方回复。'
                      )
                    : pick(
                        'Thử thay đổi từ khóa tìm kiếm hoặc đặt lại bộ lọc hiện tại.',
                        'Try adjusting your search query or resetting active filters.',
                        '请尝试更改搜索词或重置筛选条件。'
                      )}
                </p>
              </div>
              {activeBugs.length === 0 ? (
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setNewEnv(detectClientEnvironment());
                      setCreateError('');
                      setIsCreateOpen(true);
                    }}
                    className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span>{pick('Gửi báo lỗi đầu tiên', 'Submit First Bug Report', '提交第一条缺陷')}</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('all');
                    setCategoryFilter('all');
                    setSeverityFilter('all');
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-semibold border border-slate-700 cursor-pointer"
                >
                  {pick('Xóa bộ lọc hiện tại', 'Reset Filters', '重置筛选')}
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3.5">
              {filteredBugs.map((bug) => {
                const hasVoted = bug.upvoterIds.includes(actorUid);
                const statusInfo = STATUS_META[bug.status];
                const catInfo = CATEGORY_META[bug.category];
                const sevInfo = SEVERITY_META[bug.severity];
                const shortName = getShortReporterName(bug.reporterName);

                return (
                  <article
                    key={bug.id}
                    onClick={() => openBugDetail(bug)}
                    className="clsend-card-interactive group bg-[#0e1422] sm:bg-[#101624] hover:bg-[#131b2c] border border-slate-800/90 hover:border-emerald-500/45 rounded-xl sm:rounded-2xl p-3 sm:p-4 cursor-pointer transition-colors"
                  >
                    {/* OFFICIAL COMPACT MOBILE CARD (< sm) */}
                    <div className="flex sm:hidden items-start gap-2.5">
                      <button
                        type="button"
                        onClick={(e) => handleToggleUpvote(bug, e)}
                        title={pick('Đồng tình (+1)', 'Upvote', '投票')}
                        className={`w-10 py-1.5 rounded-lg border flex flex-col items-center justify-center shrink-0 cursor-pointer transition-colors ${
                          hasVoted
                            ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                            : 'bg-[#080c14] border-slate-800 text-slate-400'
                        }`}
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                        <span className="text-[11px] font-bold tabular-nums leading-none">
                          {bug.upvoterIds.length}
                        </span>
                      </button>

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-1.5 text-[10px]">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {bug.isPinned && <Pin className="w-3 h-3 text-emerald-400 shrink-0" />}
                            <span className="font-mono font-semibold text-slate-400">{bug.code}</span>
                            <span className="text-slate-700" aria-hidden="true">·</span>
                            <span className={`font-semibold truncate ${statusInfo.textClass}`}>
                              {pick(statusInfo.vi, statusInfo.en, statusInfo.zh)}
                            </span>
                          </div>
                          <span className="text-slate-500 tabular-nums shrink-0">
                            {formatDate(bug.createdAt)}
                          </span>
                        </div>

                        <h3 className="text-[13px] font-bold text-white leading-snug line-clamp-2">
                          {bug.title}
                        </h3>

                        <p className="text-[11px] text-slate-400 leading-relaxed line-clamp-2 whitespace-pre-line">
                          {bug.description}
                        </p>

                        {bug.screenshotUrl && (
                          <div className="w-full h-28 rounded-lg overflow-hidden border border-slate-800 bg-slate-950 mt-1">
                            <img
                              src={bug.screenshotUrl}
                              alt={bug.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )}

                        <div className="pt-1 flex items-center justify-between gap-2 text-[10px] text-slate-500">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <ReporterAvatar
                              name={bug.reporterName}
                              avatarUrl={bug.reporterAvatarUrl}
                              avatarColor={bug.reporterAvatarColor}
                              sizeClass="w-4 h-4"
                              textClass="text-[8px]"
                            />
                            <span className="text-slate-300 font-medium truncate">
                              {shortName}
                            </span>
                            <span className="text-slate-700" aria-hidden="true">·</span>
                            <span className="truncate">{pick(catInfo.vi, catInfo.en, catInfo.zh)}</span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className={`font-semibold ${sevInfo.textClass}`}>
                              {pick(sevInfo.vi, sevInfo.en, sevInfo.zh)}
                            </span>
                            <span className="inline-flex items-center gap-0.5 text-slate-400 tabular-nums">
                              <MessageSquare className="w-3 h-3" />
                              {(bug.comments?.length || 0) + (bug.devResponse?.text ? 1 : 0)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* DESKTOP GRID CARD (sm+) */}
                    <div className="hidden sm:flex flex-col justify-between gap-3 h-full">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <ReporterAvatar
                              name={bug.reporterName}
                              avatarUrl={bug.reporterAvatarUrl}
                              avatarColor={bug.reporterAvatarColor}
                              sizeClass="w-9 h-9"
                              textClass="text-xs"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm font-bold text-white truncate">
                                  {shortName}
                                </span>
                                {bug.isPinned && (
                                  <Pin className="w-3 h-3 text-amber-400 shrink-0" />
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400 font-mono tabular-nums truncate">
                                {bug.code} · {formatDateTime(bug.createdAt)}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => handleToggleUpvote(bug, e)}
                            title={pick('Đồng tình (+1 cùng gặp lỗi)', 'Upvote (+1 Me too)', '我也遇到')}
                            className={`shrink-0 min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-xs font-mono font-bold tabular-nums transition-colors cursor-pointer ${
                              hasVoted
                                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                                : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                            }`}
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                            <span>{bug.upvoterIds.length}</span>
                          </button>
                        </div>

                        <div className="space-y-1">
                          <h3 className="text-sm font-semibold text-slate-100 group-hover:text-white leading-snug line-clamp-2">
                            {bug.title}
                          </h3>
                          <p className="text-xs text-slate-400 leading-relaxed line-clamp-2 whitespace-pre-line">
                            {bug.description}
                          </p>
                        </div>

                        {bug.screenshotUrl && (
                          <div className="w-full h-36 rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
                            <img
                              src={bug.screenshotUrl}
                              alt={bug.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                            />
                          </div>
                        )}
                      </div>

                      <div className="pt-2.5 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-1.5 min-w-0 truncate">
                          <span className={`font-semibold shrink-0 ${statusInfo.textClass}`}>
                            {pick(statusInfo.vi, statusInfo.en, statusInfo.zh)}
                          </span>
                          <span className="text-slate-600" aria-hidden="true">·</span>
                          <span className={`shrink-0 ${sevInfo.textClass}`}>
                            {pick(sevInfo.vi, sevInfo.en, sevInfo.zh)}
                          </span>
                          <span className="text-slate-600" aria-hidden="true">·</span>
                          <span className="text-slate-400 truncate">
                            {pick(catInfo.vi, catInfo.en, catInfo.zh)}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 text-slate-400">
                          {bug.devResponse?.text && (
                            <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                              <ShieldCheck className="w-3 h-3" />
                              DEV
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <MessageSquare className="w-3 h-3" />
                            {bug.comments?.length || 0}
                          </span>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : (
          <BugChangelogView
            changelogGroups={changelogGroups}
            onOpenBugDetail={openBugDetail}
            formatDate={formatDate}
            pick={pick}
          />
        )}
        </div>
      </main>

      {selectedBug && (
        <BugDetailModal
          selectedBug={selectedBug}
          actorUid={actorUid}
          effectiveDevMode={effectiveDevMode}
          realIsDev={realIsDev}
          copiedId={copiedId}
          confirmDeleteId={confirmDeleteId}
          setConfirmDeleteId={setConfirmDeleteId}
          devDraftStatus={devDraftStatus}
          setDevDraftStatus={setDevDraftStatus}
          devDraftFixedVersion={devDraftFixedVersion}
          setDevDraftFixedVersion={setDevDraftFixedVersion}
          devDraftReply={devDraftReply}
          setDevDraftReply={setDevDraftReply}
          isSavingDevPanel={isSavingDevPanel}
          commentText={commentText}
          setCommentText={setCommentText}
          isPostingComment={isPostingComment}
          onClose={closeBugDetail}
          onCopyLink={handleCopyLink}
          onToggleUpvote={handleToggleUpvote}
          onTogglePin={handleTogglePin}
          onDeleteBug={handleDeleteBug}
          onSaveDevUpdate={handleSaveDevUpdate}
          onPostComment={handlePostComment}
          onOpenLightbox={setLightboxImage}
          formatDateTime={formatDateTime}
          pick={pick}
        />
      )}

      {isCreateOpen && (
        <BugCreateModal
          actorName={actorName}
          actorAvatarUrl={actorAvatarUrl}
          actorAvatarColor={actorAvatarColor}
          createError={createError}
          newTitle={newTitle}
          setNewTitle={setNewTitle}
          newCategory={newCategory}
          setNewCategory={setNewCategory}
          newSeverity={newSeverity}
          setNewSeverity={setNewSeverity}
          newDescription={newDescription}
          setNewDescription={setNewDescription}
          newSteps={newSteps}
          setNewSteps={setNewSteps}
          newEnv={newEnv}
          setNewEnv={setNewEnv}
          newScreenshot={newScreenshot}
          setNewScreenshot={setNewScreenshot}
          newErrorLog={newErrorLog}
          setNewErrorLog={setNewErrorLog}
          isSubmittingBug={isSubmittingBug}
          similarExistingBugs={similarExistingBugs}
          screenshotInputRef={screenshotInputRef}
          onScreenshotSelect={handleScreenshotSelect}
          onScreenshotFile={processScreenshotFile}
          onSubmit={handleSubmitNewBug}
          onClose={() => setIsCreateOpen(false)}
          onSelectSimilarBug={(sim) => {
            setIsCreateOpen(false);
            openBugDetail(sim);
          }}
          pick={pick}
        />
      )}

      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-[60] bg-black/92 md:backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer animate-in fade-in duration-150"
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            className="absolute top-4 right-4 p-2 rounded-xl bg-slate-900 text-white border border-slate-700 hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxImage}
            alt="Bug screenshot preview"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88dvh] rounded-xl border border-slate-700 shadow-2xl cursor-default"
          />
        </div>
      )}
    </div>
  );
};
