import React from 'react';
import { Send, Download, MessageSquareText, Cloud, Settings } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

interface MobileBottomNavProps {
  activeTab: 'send' | 'receive' | 'chat' | 'drive';
  onTabChange: (tab: 'send' | 'receive' | 'chat' | 'drive') => void;
  onOpenSettings: () => void;
  incomingCount: number;
  unreadChatCount: number;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onTabChange,
  onOpenSettings,
  incomingCount,
  unreadChatCount
}) => {
  const { t } = useLanguage();

  const navItems = [
    {
      id: 'send' as const,
      label: t('nav.mobile_send', 'Gửi'),
      icon: Send,
      badge: 0
    },
    {
      id: 'receive' as const,
      label: t('nav.mobile_receive', 'Nhận'),
      icon: Download,
      badge: incomingCount
    },
    {
      id: 'chat' as const,
      label: t('nav.mobile_chat', 'Chat'),
      icon: MessageSquareText,
      badge: unreadChatCount
    },
    {
      id: 'drive' as const,
      label: t('nav.mobile_drive', 'Kho Cloud'),
      icon: Cloud,
      badge: 0
    }
  ];

  const activeIdx = Math.max(0, navItems.findIndex((i) => i.id === activeTab));

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 bg-[#0b0f19] border-t border-slate-800/80 shadow-2xl safe-bottom safe-left safe-right"
    >
      <div className="max-w-lg mx-auto w-full flex items-center px-1.5 py-1">
        <div className="flex-1 grid grid-cols-4 relative">
          {/* Sliding active capsule */}
          <div
            aria-hidden="true"
            className="absolute inset-y-0 left-0 w-1/4 flex items-center justify-center pointer-events-none transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{ transform: `translate3d(${activeIdx * 100}%, 0, 0)` }}
          >
            <div className="w-10 h-7 rounded-full bg-emerald-500/20 border border-emerald-500/30 shadow-sm shadow-emerald-500/15" />
          </div>

          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            const IconComponent = item.icon;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                title={item.label}
                className={`clsend-nav-item relative z-10 flex items-center justify-center h-9 rounded-xl transition-colors duration-150 ${
                  isActive
                    ? 'text-emerald-400'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <div className="relative flex items-center justify-center w-10 h-7 rounded-full">
                  <IconComponent className={`w-4 h-4 transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${isActive ? 'stroke-[2.5] scale-110' : 'stroke-2 scale-100'}`} />

                  {/* Badge Counter */}
                  {item.badge > 0 && (
                    <span className="absolute -top-1 -right-1 px-1 py-0.1 min-w-[15px] h-[15px] rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center border-2 border-[#0b0f19] animate-in zoom-in-90 duration-150 shadow-md tabular-nums">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Settings Navigation Item - 1/5th column */}
        <button
          type="button"
          onClick={onOpenSettings}
          title={t('nav.mobile_settings', 'Cài đặt')}
          className="clsend-nav-item w-1/5 shrink-0 flex items-center justify-center h-9 rounded-xl text-slate-400 hover:text-slate-200 transition-colors duration-150"
        >
          <div className="flex items-center justify-center w-10 h-7 rounded-full hover:bg-slate-800/60 transition-colors duration-150">
            <Settings className="w-4 h-4 stroke-2" />
          </div>
        </button>
      </div>
    </nav>
  );
};
