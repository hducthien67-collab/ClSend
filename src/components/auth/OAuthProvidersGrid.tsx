import React from 'react';
import { Loader2 } from 'lucide-react';
import { type SupportedOAuthProvider } from '../../supabase/authCompat';

export interface OAuthProviderMeta {
  id: SupportedOAuthProvider;
  label: string;
  hoverClass: string;
  spinnerClass: string;
  note?: string;
}

export const OAUTH_PROVIDER_ITEMS: OAuthProviderMeta[] = [
  {
    id: 'google',
    label: 'Google',
    hoverClass: 'hover:border-emerald-500/45 hover:bg-slate-800',
    spinnerClass: 'text-emerald-400',
  },
  {
    id: 'facebook',
    label: 'Facebook',
    hoverClass: 'hover:border-[#1877F2]/60 hover:bg-[#1877F2]/15',
    spinnerClass: 'text-[#1877F2]',
  },
  {
    id: 'github',
    label: 'GitHub',
    hoverClass: 'hover:border-slate-500 hover:bg-slate-800',
    spinnerClass: 'text-white',
  },
  {
    id: 'discord',
    label: 'Discord',
    hoverClass: 'hover:border-[#5865F2]/60 hover:bg-[#5865F2]/15',
    spinnerClass: 'text-[#5865F2]',
  },
  {
    id: 'spotify',
    label: 'Spotify',
    hoverClass: 'hover:border-[#1DB954]/60 hover:bg-[#1DB954]/15',
    spinnerClass: 'text-[#1DB954]',
  },
  {
    id: 'twitch',
    label: 'Twitch',
    hoverClass: 'hover:border-[#9146FF]/60 hover:bg-[#9146FF]/15',
    spinnerClass: 'text-[#9146FF]',
  },
  {
    id: 'gitlab',
    label: 'GitLab',
    hoverClass: 'hover:border-[#FC6D26]/60 hover:bg-[#FC6D26]/15',
    spinnerClass: 'text-[#FC6D26]',
  },
  {
    id: 'figma',
    label: 'Figma',
    hoverClass: 'hover:border-[#F24E1E]/55 hover:bg-[#F24E1E]/10',
    spinnerClass: 'text-[#F24E1E]',
    note: 'Beta',
  },
  {
    id: 'bitbucket',
    label: 'Bitbucket',
    hoverClass: 'hover:border-[#2684FF]/60 hover:bg-[#0052CC]/20',
    spinnerClass: 'text-[#2684FF]',
  },
];

export const OAuthProviderIcon: React.FC<{ provider: SupportedOAuthProvider; className?: string }> = ({
  provider,
  className = 'w-4 h-4',
}) => {
  switch (provider) {
    case 'google':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#EA4335" d="M12 5c1.6 0 3 .6 4.1 1.7l3.1-3.1C17.3 1.8 14.8 1 12 1 7.5 1 3.7 3.6 1.9 7.3l3.7 2.9C6.5 7.4 9 5 12 5z" />
          <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.8z" />
          <path fill="#FBBC05" d="M5.6 14.8c-.2-.7-.4-1.5-.4-2.3s.2-1.6.4-2.3L1.9 7.3C.7 9.7 0 12 0 14.5s.7 4.8 1.9 7.2l3.7-2.9z" />
          <path fill="#34A853" d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3 0-5.5-2.4-6.4-5.2L1.9 16c1.8 3.7 5.6 7 10.1 7z" />
        </svg>
      );
    case 'facebook':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="#1877F2" aria-hidden="true">
          <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.971H15.83c-1.491 0-1.956.93-1.956 1.886v2.267h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z" />
        </svg>
      );
    case 'github':
      return (
        <svg className={`${className} text-white fill-current`} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
        </svg>
      );
    case 'discord':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="#5865F2" aria-hidden="true">
          <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
        </svg>
      );
    case 'spotify':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="#1DB954" aria-hidden="true">
          <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z" />
        </svg>
      );
    case 'twitch':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="#9146FF" aria-hidden="true">
          <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z" />
        </svg>
      );
    case 'gitlab':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#E24329" d="m23.6 9.593-.033-.086L20.3.98a.851.851 0 0 0-.336-.405.874.874 0 0 0-1.001.072.874.874 0 0 0-.29.439l-2.206 6.748H7.535L5.329 1.086a.857.857 0 0 0-.29-.44.874.874 0 0 0-1-.071.852.852 0 0 0-.337.405L.433 9.506l-.032.087a6.066 6.066 0 0 0 2.012 7.01l.011.008.03.022 4.97 3.722 2.462 1.863 1.498 1.132a1.009 1.009 0 0 0 1.22 0l1.499-1.132 2.46-1.863 4.998-3.744.014-.01a6.068 6.068 0 0 0 2.018-7.01Z" />
          <path fill="#FC6D26" d="m23.6 9.593-.033-.086a11.002 11.002 0 0 0-4.383 1.976L12 16.925l4.53 3.428 4.997-3.744.015-.01a6.068 6.068 0 0 0 2.058-7.006Z" />
          <path fill="#FCA326" d="m7.425 20.355 2.462 1.863 1.498 1.132a1.009 1.009 0 0 0 1.22 0l1.498-1.132 2.462-1.863-4.57-3.43-4.57 3.43Z" />
          <path fill="#FC6D26" d="M4.815 11.483A11.003 11.003 0 0 0 .433 9.506l-.032.087a6.066 6.066 0 0 0 2.012 7.01l.011.008.03.022 4.97 3.722 4.57-3.43-7.18-5.442Z" />
        </svg>
      );
    case 'figma':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#0ACF83" d="M8.5 24A3.5 3.5 0 0 0 12 20.5V17H8.5a3.5 3.5 0 0 0 0 7Z" />
          <path fill="#A259FF" d="M5 13.5A3.5 3.5 0 0 1 8.5 10H12v7H8.5A3.5 3.5 0 0 1 5 13.5Z" />
          <path fill="#F24E1E" d="M5 6.5A3.5 3.5 0 0 1 8.5 3H12v7H8.5A3.5 3.5 0 0 1 5 6.5Z" />
          <path fill="#FF7262" d="M12 3h3.5a3.5 3.5 0 1 1 0 7H12V3Z" />
          <path fill="#1ABCFE" d="M19 13.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z" />
        </svg>
      );
    case 'bitbucket':
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#2684FF" d="M.778 1.213a.768.768 0 0 0-.768.892l3.263 19.81c.084.5.515.868 1.022.873H19.95a.772.772 0 0 0 .77-.646l3.27-20.03a.768.768 0 0 0-.768-.891L.778 1.213ZM14.52 15.53H9.522L8.17 8.466h7.561l-1.211 7.064Z" />
        </svg>
      );
  }
};

interface OAuthProvidersGridProps {
  onSelect: (provider: SupportedOAuthProvider) => void;
  activeLoading: SupportedOAuthProvider | null;
  disabled?: boolean;
  compact?: boolean;
  figmaPendingTooltip?: string;
}

export const OAuthProvidersGrid: React.FC<OAuthProvidersGridProps> = ({
  onSelect,
  activeLoading,
  disabled = false,
  compact = false,
  figmaPendingTooltip,
}) => {
  return (
    <div className={`grid grid-cols-3 ${compact ? 'gap-1.5' : 'gap-2'}`}>
      {OAUTH_PROVIDER_ITEMS.map((item, idx) => {
        const isItemLoading = activeLoading === item.id;
        const tooltip =
          item.id === 'figma'
            ? figmaPendingTooltip || 'Figma (Đang chờ duyệt Public — hỗ trợ tester)'
            : item.label;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            disabled={disabled}
            title={tooltip}
            style={{ '--stagger-index': 7 + idx } as React.CSSProperties}
            className={`relative clsend-btn-pop clsend-chip-interactive rounded-xl bg-slate-950 border border-slate-800 ${item.hoverClass} flex ${
              compact ? 'py-2 px-1.5 flex-row items-center justify-center gap-1.5' : 'py-2.5 px-2 flex-col items-center justify-center gap-1'
            } cursor-pointer disabled:opacity-50`}
          >
            {item.note && !compact && (
              <span className="absolute top-1 right-1.5 text-[8px] font-mono uppercase tracking-tight text-amber-300/80">
                {item.note}
              </span>
            )}
            {isItemLoading ? (
              <Loader2 className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} animate-spin ${item.spinnerClass}`} />
            ) : (
              <OAuthProviderIcon provider={item.id} className={compact ? 'w-3.5 h-3.5 shrink-0' : 'w-4 h-4 shrink-0'} />
            )}
            <span className={`${compact ? 'text-[11px]' : 'text-[10px]'} font-semibold text-slate-300 truncate`}>
              {item.label}
            </span>
          </button>
        );
      })}
    </div>
  );
};
