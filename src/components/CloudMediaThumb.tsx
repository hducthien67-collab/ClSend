import React, { useEffect, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import { resolveApiUrl } from '../utils/apiOrigin';
import { isImageFile, isVideoFile } from '../utils/fileUpload';
import { resolveMediaFallbackUrl } from '../utils/fileDownload';
import { getFileBlobLocally } from '../utils/idbStorage';
import { FileDocIcon, getDocumentTypeInfo } from './FileDocIcon';
import { useLanguage, pickLang } from '../context/LanguageContext';

interface CloudMediaThumbProps {
  file: {
    id: string;
    name: string;
    type?: string;
    url?: string;
    viewUrl?: string;
    thumbnail?: string | null;
    category?: string;
  };
  iconSize?: 'sm' | 'md';
  compact?: boolean;
  showDocLabel?: boolean;
}

export function deriveMediaPosterUrl(rawUrl?: string | null): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  if (rawUrl.includes('/api/files/view/')) {
    return resolveApiUrl(rawUrl.replace('/api/files/view/', '/api/files/poster/').split('#')[0]);
  }
  if (rawUrl.includes('/api/files/download/')) {
    return resolveApiUrl(rawUrl.replace('/api/files/download/', '/api/files/poster/').split('#')[0]);
  }
  if (rawUrl.includes('/api/storage/view/')) {
    return resolveApiUrl(rawUrl.replace('/api/storage/view/', '/api/storage/poster/').split('#')[0]);
  }
  if (rawUrl.includes('/api/storage/download/')) {
    return resolveApiUrl(rawUrl.replace('/api/storage/download/', '/api/storage/poster/').split('#')[0]);
  }
  return '';
}

/**
 * Renders real image thumbnails for ALL image formats and real opening-frame
 * video thumbnails (saved poster, server poster, or `<video #t=0.1>` opening clip)
 * for ALL video formats on Cloud Drive cards, falling back to FileDocIcon only
 * when the media cannot be decoded.
 */
export const CloudMediaThumb: React.FC<CloudMediaThumbProps> = ({
  file,
  iconSize = 'md',
  compact = false,
  showDocLabel = true,
}) => {
  const { currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);

  const isImg = file.category === 'image' || isImageFile(file);
  const isVid = !isImg && (file.category === 'video' || isVideoFile(file));

  const primaryImageSrc = resolveApiUrl(file.thumbnail || file.viewUrl || file.url || '');
  const primaryVideoSrc = resolveApiUrl(file.viewUrl || file.url || '');
  const serverPosterUrl = deriveMediaPosterUrl(file.viewUrl || file.url);
  const videoThumbSrc = file.thumbnail ? resolveApiUrl(file.thumbnail) : '';

  const [imgFailed, setImgFailed] = useState(false);
  const [imgOverrideSrc, setImgOverrideSrc] = useState<string | null>(null);
  const [videoThumbFailed, setVideoThumbFailed] = useState(false);
  const [serverPosterFailed, setServerPosterFailed] = useState(false);
  const [videoSrcOverride, setVideoSrcOverride] = useState<string | null>(null);
  const [videoFrameFailed, setVideoFrameFailed] = useState(false);
  const [videoFrameReady, setVideoFrameReady] = useState(false);

  const imgFallbackTriedRef = useRef(0);
  const videoFallbackTriedRef = useRef(false);
  const blobUrlToRevokeRef = useRef<string | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    setImgFailed(false);
    setImgOverrideSrc(null);
    setVideoThumbFailed(false);
    setServerPosterFailed(false);
    setVideoSrcOverride(null);
    setVideoFrameFailed(false);
    setVideoFrameReady(false);
    imgFallbackTriedRef.current = 0;
    videoFallbackTriedRef.current = false;

    return () => {
      if (blobUrlToRevokeRef.current) {
        try {
          URL.revokeObjectURL(blobUrlToRevokeRef.current);
        } catch {}
        blobUrlToRevokeRef.current = null;
      }
    };
  }, [file.id, file.url, file.viewUrl, file.thumbnail]);

  const tryRecoverImage = async (brokenUrl: string) => {
    if (imgFallbackTriedRef.current === 0 && serverPosterUrl && brokenUrl !== serverPosterUrl) {
      imgFallbackTriedRef.current = 1;
      setImgOverrideSrc(serverPosterUrl);
      return;
    }
    if (imgFallbackTriedRef.current >= 2) {
      setImgFailed(true);
      return;
    }
    imgFallbackTriedRef.current = 2;
    try {
      const localBlob =
        (file.id && (await getFileBlobLocally(file.id).catch(() => null))) ||
        (file.name && (await getFileBlobLocally(file.name).catch(() => null)));
      if (localBlob && localBlob.size > 0) {
        const objUrl = URL.createObjectURL(localBlob);
        blobUrlToRevokeRef.current = objUrl;
        setImgOverrideSrc(objUrl);
        return;
      }
      const fb = await resolveMediaFallbackUrl(brokenUrl || primaryImageSrc, file.id, {
        allowManifestAssembly: true,
        maxManifestBytes: 25 * 1024 * 1024,
      });
      if (fb?.url) {
        if (fb.revoke) blobUrlToRevokeRef.current = fb.url;
        setImgOverrideSrc(fb.url);
        return;
      }
    } catch {}
    setImgFailed(true);
  };

  const tryRecoverVideo = async (brokenUrl: string) => {
    if (videoFallbackTriedRef.current) {
      setVideoFrameFailed(true);
      return;
    }
    videoFallbackTriedRef.current = true;
    try {
      const localBlob =
        (file.id && (await getFileBlobLocally(file.id).catch(() => null))) ||
        (file.name && (await getFileBlobLocally(file.name).catch(() => null)));
      if (localBlob && localBlob.size > 0) {
        const objUrl = URL.createObjectURL(localBlob);
        blobUrlToRevokeRef.current = objUrl;
        setVideoSrcOverride(objUrl);
        return;
      }
      const fb = await resolveMediaFallbackUrl(brokenUrl || primaryVideoSrc, file.id);
      if (fb?.url) {
        if (fb.revoke) blobUrlToRevokeRef.current = fb.url;
        setVideoSrcOverride(fb.url);
        return;
      }
    } catch {}
    setVideoFrameFailed(true);
  };

  // 1. ALL IMAGE FORMATS -> Render real image directly (with server poster & IDB fallback)
  if (isImg) {
    const resolvedImg = imgOverrideSrc || primaryImageSrc || serverPosterUrl;
    if (resolvedImg && !imgFailed) {
      const extBadge = getDocumentTypeInfo(file.name, file.type, currentLang).badge;
      return (
        <div className="relative w-full h-full flex items-center justify-center bg-slate-950 overflow-hidden">
          <img
            src={resolvedImg}
            alt={file.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
            decoding="async"
            onError={(e) => {
              void tryRecoverImage(e.currentTarget.currentSrc || e.currentTarget.src);
            }}
          />
          {!compact && extBadge && (
            <span className="pointer-events-none absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/85 text-[9px] font-mono font-semibold text-slate-200 border border-slate-700/60">
              {extBadge}
            </span>
          )}
        </div>
      );
    }
    return (
      <div className="flex flex-col items-center gap-1.5">
        <FileDocIcon fileName={file.name} mimeType={file.type} size={iconSize} />
      </div>
    );
  }

  // 2. ALL VIDEO FORMATS -> Show saved poster OR server poster OR actual opening frame (<video #t=0.1>)
  if (isVid) {
    const playBadgeClass = compact
      ? 'w-7 h-7 rounded-full bg-emerald-500/90 text-slate-950 flex items-center justify-center shadow group-hover:scale-110 transition-transform duration-200'
      : 'w-10 h-10 rounded-full bg-emerald-500/90 text-slate-950 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform duration-200';
    const playIconClass = compact ? 'w-3.5 h-3.5 fill-current ml-0.5' : 'w-5 h-5 fill-current ml-0.5';
    const extBadge = getDocumentTypeInfo(file.name, file.type || 'video/mp4', currentLang).badge;

    const effectivePoster =
      (videoThumbSrc && !videoThumbFailed ? videoThumbSrc : '') ||
      (serverPosterUrl && !serverPosterFailed ? serverPosterUrl : '');

    if (effectivePoster) {
      return (
        <div className="relative w-full h-full flex items-center justify-center overflow-hidden bg-slate-950">
          <img
            src={effectivePoster}
            alt={file.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
            decoding="async"
            onError={() => {
              if (videoThumbSrc && !videoThumbFailed && effectivePoster === videoThumbSrc) {
                setVideoThumbFailed(true);
              } else {
                setServerPosterFailed(true);
              }
            }}
          />
          <div className="absolute inset-0 bg-black/30 group-hover:bg-black/20 transition-colors flex items-center justify-center">
            <div className={playBadgeClass}>
              <Play className={playIconClass} />
            </div>
          </div>
          {!compact && extBadge && (
            <span className="pointer-events-none absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/85 text-[9px] font-mono font-semibold text-emerald-300 border border-emerald-500/30">
              {extBadge}
            </span>
          )}
        </div>
      );
    }

    const activeVideoSrc = videoSrcOverride || primaryVideoSrc;
    const videoSrcWithOpeningFrame = activeVideoSrc
      ? activeVideoSrc.includes('#')
        ? activeVideoSrc
        : `${activeVideoSrc}#t=0.1`
      : '';

    if (videoSrcWithOpeningFrame && !videoFrameFailed) {
      return (
        <div
          className="relative w-full h-full flex items-center justify-center overflow-hidden bg-slate-950"
          onMouseEnter={() => {
            if (compact) return;
            const el = videoElRef.current;
            if (el && el.readyState >= 2) {
              try {
                if (el.currentTime > 4) el.currentTime = 0;
                void el.play().catch(() => {});
              } catch {}
            }
          }}
          onMouseLeave={() => {
            const el = videoElRef.current;
            if (el) {
              try {
                el.pause();
                el.currentTime = el.duration > 0.25 ? 0.1 : 0;
              } catch {}
            }
          }}
        >
          {!videoFrameReady && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-950">
              <FileDocIcon fileName={file.name} mimeType={file.type || 'video/mp4'} size={iconSize} />
            </div>
          )}
          <video
            ref={videoElRef}
            src={videoSrcWithOpeningFrame}
            muted
            playsInline
            loop
            preload="metadata"
            onLoadedMetadata={(e) => {
              const el = e.currentTarget;
              try {
                const dur = Number.isFinite(el.duration) ? el.duration : 0;
                el.currentTime = dur > 0.25 ? 0.1 : 0;
              } catch {}
            }}
            onSeeked={() => setVideoFrameReady(true)}
            onLoadedData={() => setVideoFrameReady(true)}
            onCanPlay={() => setVideoFrameReady(true)}
            onError={() => {
              void tryRecoverVideo(activeVideoSrc);
            }}
            className={`w-full h-full object-cover group-hover:scale-105 transition-all duration-300 ${
              videoFrameReady ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <div className="pointer-events-none absolute inset-0 bg-black/30 group-hover:bg-black/15 transition-colors flex items-center justify-center">
            <div className={playBadgeClass}>
              <Play className={playIconClass} />
            </div>
          </div>
          {!compact && extBadge && (
            <span className="pointer-events-none absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/85 text-[9px] font-mono font-semibold text-emerald-300 border border-emerald-500/30">
              {extBadge}
            </span>
          )}
        </div>
      );
    }

    return (
      <div className="relative w-full h-full flex items-center justify-center">
        <FileDocIcon fileName={file.name} mimeType={file.type || 'video/mp4'} size={iconSize} />
        <div className="pointer-events-none absolute inset-0 bg-black/20 flex items-center justify-center">
          <div className={playBadgeClass}>
            <Play className={playIconClass} />
          </div>
        </div>
      </div>
    );
  }

  // 3. AUDIO
  if (file.category === 'audio' || file.type?.toLowerCase().startsWith('audio/')) {
    return (
      <div className="flex flex-col items-center gap-1.5 text-slate-400">
        <FileDocIcon fileName={file.name} mimeType={file.type} size={iconSize} />
        {showDocLabel && !compact && (
          <span className="text-[10px] text-slate-400">{pick('Nghe nhạc', 'Play Audio', '播放音频')}</span>
        )}
      </div>
    );
  }

  // 4. DOCUMENTS / OTHER
  return (
    <div className="flex flex-col items-center gap-1.5">
      <FileDocIcon fileName={file.name} mimeType={file.type} size={iconSize} />
      {showDocLabel && !compact && (
        <span className="text-[10px] text-slate-400 text-center px-2 truncate max-w-full">
          {getDocumentTypeInfo(file.name, file.type, currentLang).label}
        </span>
      )}
    </div>
  );
};
