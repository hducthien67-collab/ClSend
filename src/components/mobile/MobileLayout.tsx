import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { MobileHeader } from './MobileHeader';
import { MobileBottomNav } from './MobileBottomNav';
import { MobileSendView } from './MobileSendView';

import { lazyWithRetry } from '../../utils/lazyWithRetry';

const SettingsModal = lazyWithRetry(() => import('../SettingsModal').then(m => ({ default: m.SettingsModal })));

// Lazy loaded secondary mobile views to optimize mobile initial bundle and startup listeners
const MobileReceiveView = lazyWithRetry(() => import('./MobileReceiveView').then(m => ({ default: m.MobileReceiveView })));
const MobileChatView = lazyWithRetry(() => import('./MobileChatView').then(m => ({ default: m.MobileChatView })));
const MobileCloudView = lazyWithRetry(() => import('./MobileCloudView').then(m => ({ default: m.MobileCloudView })));
import { SilkFabricBackground } from '../SilkFabricBackground';
import { db } from '../../supabase/config';
import { collection, query, where, onSnapshot } from '../../supabase/firestoreCompat';
import { notifyScrolling } from '../../utils/scrollPerformance';
import { useAnimatedUnmount } from '../AnimatedPresence';

const MemoMobileSendView = React.memo(MobileSendView);
const MemoMobileReceiveView = React.memo(MobileReceiveView);
const MemoMobileChatView = React.memo(MobileChatView);
const MemoMobileCloudView = React.memo(MobileCloudView);

interface MobileLayoutProps {
  activeTab?: 'send' | 'receive' | 'chat' | 'drive';
  onTabChange?: (tab: 'send' | 'receive' | 'chat' | 'drive') => void;
  isSettingsOpen?: boolean;
  onOpenSettings?: () => void;
  onCloseSettings?: () => void;
  settingsInitialTab?: string;
  onOpenAchievementsPage?: () => void;
  onOpenBugsPage?: () => void;
  onToggleViewMode: () => void;
  onOpenRules: () => void;
  onOpenDevConsole?: () => void;
  onOpenDevPage?: () => void;
  unreadMessagesCount?: number;
  onResetUnreadChat?: () => void;
  onOpenInstall?: () => void;
  onOpenQuickLogin?: () => void;
  onSettingsTabChange?: (tabSeg?: string) => void;
}

export const MobileLayout: React.FC<MobileLayoutProps> = ({
  activeTab: controlledActiveTab,
  onTabChange,
  isSettingsOpen: controlledSettingsOpen,
  onOpenSettings,
  onCloseSettings,
  settingsInitialTab,
  onOpenAchievementsPage,
  onOpenBugsPage,
  onToggleViewMode,
  onOpenRules,
  onOpenDevConsole,
  onOpenDevPage,
  unreadMessagesCount,
  onResetUnreadChat,
  onOpenInstall,
  onOpenQuickLogin,
  onSettingsTabChange
}) => {
  const { currentUser } = useAuth();
  const [internalActiveTab, setInternalActiveTab] = useState<'send' | 'receive' | 'chat' | 'drive'>(controlledActiveTab || 'send');
  const activeTab = controlledActiveTab ?? internalActiveTab;
  const [visitedTabs, setVisitedTabs] = useState<Set<'send' | 'receive' | 'chat' | 'drive'>>(() => new Set([activeTab]));
  const [tabDirection, setTabDirection] = useState<'right' | 'left'>('right');
  const [tabVisitEpochs, setTabVisitEpochs] = useState<Record<'send' | 'receive' | 'chat' | 'drive', number>>(() => ({
    send: activeTab === 'send' ? 1 : 0,
    receive: activeTab === 'receive' ? 1 : 0,
    chat: activeTab === 'chat' ? 1 : 0,
    drive: activeTab === 'drive' ? 1 : 0,
  }));
  const prevTabRef = React.useRef<'send' | 'receive' | 'chat' | 'drive'>(activeTab);
  const [internalSettingsOpen, setInternalSettingsOpen] = useState(false);
  const isSettingsOpen = controlledSettingsOpen ?? internalSettingsOpen;
  const mobileSettingsAnim = useAnimatedUnmount(isSettingsOpen, 180);
  const [incomingCount, setIncomingCount] = useState(0);
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  useEffect(() => {
    const prevTab = prevTabRef.current;
    if (prevTab !== activeTab) {
      const order: Record<'send' | 'receive' | 'chat' | 'drive', number> = { send: 0, receive: 1, chat: 2, drive: 3 };
      setTabDirection(order[activeTab] >= order[prevTab] ? 'right' : 'left');
      prevTabRef.current = activeTab;
      setTabVisitEpochs((prev) => ({ ...prev, [activeTab]: prev[activeTab] + 1 }));
    }
    setVisitedTabs((prev) => {
      if (prev.has(activeTab)) return prev;
      const next = new Set(prev);
      next.add(activeTab);
      return next;
    });
  }, [activeTab]);

  const handleOpenSettings = () => {
    if (onOpenSettings) onOpenSettings();
    else setInternalSettingsOpen(true);
  };

  const handleCloseSettings = () => {
    if (onCloseSettings) onCloseSettings();
    else setInternalSettingsOpen(false);
  };

  // Track pending incoming transfers for receive badge
  useEffect(() => {
    if (!currentUser) return;

    const transfersRef = collection(db, 'transfers');
    const q = query(
      transfersRef,
      where('receiverId', '==', currentUser.uid)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const pendingCount = snapshot.docs.filter(d => d.data()?.status === 'pending').length;
      setIncomingCount(pendingCount);
    }, (err) => {
      console.warn('MobileLayout transfers listener notice:', err);
    });

    return () => unsubscribe();
  }, [currentUser?.uid]);

  return (
    <div className="h-[100dvh] min-h-[100dvh] max-h-[100dvh] w-full bg-[#0b0f19] text-slate-100 flex flex-col relative overflow-hidden selection:bg-emerald-500 selection:text-slate-950 font-sans touch-manipulation">
      {/* Living Dynamic Silk Ribbon & Floating Particles Background */}
      <SilkFabricBackground className="fixed inset-0 pointer-events-none -z-10" intensity="subtle" showParticles={true} showGrid={false} />

      {/* Mobile Top Header */}
      <MobileHeader
        onOpenSettings={handleOpenSettings}
        onToggleViewMode={onToggleViewMode}
        viewMode="mobile"
        onOpenDevPage={onOpenDevPage}
        onOpenInstall={onOpenInstall}
      />

      {/* Centered Main Tab Content Area (Symmetrically balanced, never skewed or shifted) */}
      <div className="w-full max-w-lg mx-auto flex-1 min-h-0 flex flex-col overflow-hidden">
        <main className="flex-1 min-h-0 w-full relative overflow-hidden pb-[calc(52px+env(safe-area-inset-bottom,0px))]">
          <React.Suspense fallback={
            <div className="w-full h-full flex items-center justify-center p-8 text-emerald-400">
              <div className="w-6 h-6 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
            </div>
          }>
            {visitedTabs.has('send') && (
              <div 
                onScroll={(e) => notifyScrolling(e.currentTarget)}
                style={{ 
                  contain: activeTab === 'send' ? 'layout paint' : 'strict',
                  contentVisibility: activeTab === 'send' ? 'visible' : 'hidden'
                }}
                className={`w-full h-full overflow-y-auto no-scrollbar smooth-scroll-pane ${
                  tabVisitEpochs.send % 2 === 1 ? 'clsend-tab-phase-a' : 'clsend-tab-phase-b'
                } ${
                  activeTab === 'send' 
                    ? `relative z-10 opacity-100 pointer-events-auto visible ${tabDirection === 'left' ? 'clsend-tab-from-left' : 'clsend-tab-from-right'}` 
                    : 'absolute inset-0 -z-10 opacity-0 pointer-events-none invisible'
                }`}
              >
                <MemoMobileSendView />
              </div>
            )}

            {visitedTabs.has('receive') && (
              <div 
                onScroll={(e) => notifyScrolling(e.currentTarget)}
                style={{ 
                  contain: activeTab === 'receive' ? 'layout paint' : 'strict',
                  contentVisibility: activeTab === 'receive' ? 'visible' : 'hidden'
                }}
                className={`w-full h-full overflow-y-auto no-scrollbar smooth-scroll-pane ${
                  tabVisitEpochs.receive % 2 === 1 ? 'clsend-tab-phase-a' : 'clsend-tab-phase-b'
                } ${
                  activeTab === 'receive' 
                    ? `relative z-10 opacity-100 pointer-events-auto visible ${tabDirection === 'left' ? 'clsend-tab-from-left' : 'clsend-tab-from-right'}` 
                    : 'absolute inset-0 -z-10 opacity-0 pointer-events-none invisible'
                }`}
              >
                <MemoMobileReceiveView />
              </div>
            )}

            {visitedTabs.has('chat') && (
              <div 
                style={{ 
                  contain: activeTab === 'chat' ? 'layout paint' : 'strict',
                  contentVisibility: activeTab === 'chat' ? 'visible' : 'hidden'
                }}
                className={`w-full h-full flex flex-col overflow-hidden ${
                  tabVisitEpochs.chat % 2 === 1 ? 'clsend-tab-phase-a' : 'clsend-tab-phase-b'
                } ${
                  activeTab === 'chat' 
                    ? `relative z-10 opacity-100 pointer-events-auto visible ${tabDirection === 'left' ? 'clsend-tab-from-left' : 'clsend-tab-from-right'}` 
                    : 'absolute inset-0 -z-10 opacity-0 pointer-events-none invisible'
                }`}
              >
                <MemoMobileChatView />
              </div>
            )}

            {visitedTabs.has('drive') && (
              <div 
                onScroll={(e) => notifyScrolling(e.currentTarget)}
                style={{ 
                  contain: activeTab === 'drive' ? 'layout paint' : 'strict',
                  contentVisibility: activeTab === 'drive' ? 'visible' : 'hidden'
                }}
                className={`w-full h-full overflow-y-auto no-scrollbar smooth-scroll-pane ${
                  tabVisitEpochs.drive % 2 === 1 ? 'clsend-tab-phase-a' : 'clsend-tab-phase-b'
                } ${
                  activeTab === 'drive' 
                    ? `relative z-10 opacity-100 pointer-events-auto visible ${tabDirection === 'left' ? 'clsend-tab-from-left' : 'clsend-tab-from-right'}` 
                    : 'absolute inset-0 -z-10 opacity-0 pointer-events-none invisible'
                }`}
              >
                <MemoMobileCloudView />
              </div>
            )}
          </React.Suspense>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <MobileBottomNav
        activeTab={activeTab}
        onTabChange={(tab) => {
          setVisitedTabs((prev) => {
            if (prev.has(tab)) return prev;
            const next = new Set(prev);
            next.add(tab);
            return next;
          });
          if (onTabChange) onTabChange(tab);
          else setInternalActiveTab(tab);
          if (tab === 'chat') {
            setUnreadChatCount(0);
            onResetUnreadChat?.();
          }
        }}
        onOpenSettings={handleOpenSettings}
        incomingCount={incomingCount}
        unreadChatCount={unreadMessagesCount !== undefined ? unreadMessagesCount : unreadChatCount}
      />

      {/* Settings Modal */}
      {mobileSettingsAnim.shouldRender && (
        <React.Suspense fallback={null}>
          <SettingsModal
            isOpen={mobileSettingsAnim.shouldRender}
            isClosing={mobileSettingsAnim.isClosing}
            onClose={handleCloseSettings}
            onOpenRules={onOpenRules}
            onOpenDevConsole={onOpenDevConsole || (() => {})}
            onOpenDevPage={onOpenDevPage || (() => {
              handleCloseSettings();
              window.history.pushState(null, '', '/?page=datastore');
              window.location.reload();
            })}
            onOpenAchievementsPage={onOpenAchievementsPage}
            onOpenBugsPage={onOpenBugsPage}
            onOpenQuickLogin={onOpenQuickLogin}
            onActiveTabChange={onSettingsTabChange}
            basePage={activeTab}
            initialTab={settingsInitialTab}
            forceMobileLayout={true}
          />
        </React.Suspense>
      )}
    </div>
  );
};
