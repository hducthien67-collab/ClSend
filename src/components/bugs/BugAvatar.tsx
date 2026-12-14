import React, { useState } from 'react';
import { Monitor, Smartphone, Laptop, Tablet, Tv } from 'lucide-react';
import { getAvatarInitial } from './bugFeedbackUtils';

interface ReporterAvatarProps {
  name?: string;
  avatarUrl?: string;
  avatarColor?: string;
  sizeClass?: string;
  textClass?: string;
}

export const ReporterAvatar: React.FC<ReporterAvatarProps> = ({
  name,
  avatarUrl,
  avatarColor,
  sizeClass = 'w-8 h-8',
  textClass = 'text-xs',
}) => {
  const [imgError, setImgError] = useState(false);

  return (
    <div
      className={`${sizeClass} rounded-full flex items-center justify-center font-bold text-white shrink-0 overflow-hidden border border-slate-700/80 select-none ${textClass}`}
      style={{ backgroundColor: avatarColor || '#10b981' }}
    >
      {avatarUrl && !imgError ? (
        <img
          src={avatarUrl}
          alt={name || 'User'}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{getAvatarInitial(name)}</span>
      )}
    </div>
  );
};

export const DeviceMiniIcon: React.FC<{ envText?: string }> = ({ envText }) => {
  const low = (envText || '').toLowerCase();
  if (low.includes('mobile') || low.includes('ios') || low.includes('android')) {
    return <Smartphone className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
  }
  if (low.includes('tablet') || low.includes('ipad')) {
    return <Tablet className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
  }
  if (low.includes('tv')) {
    return <Tv className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
  }
  if (low.includes('macbook') || low.includes('laptop')) {
    return <Laptop className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
  }
  return <Monitor className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
};
