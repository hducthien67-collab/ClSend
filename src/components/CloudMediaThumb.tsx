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

/**
 * Renders real image thumbnails for ALL image formats and real opening-frame
 * video thumbnails (either stored poster or `<video #t=0.1>` opening clip)
 * for ALL video formats on Cloud Drive cards, falling back to FileDocIcon only
 * when the media cannot be decoded by the browser.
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
  const videoThumbSrc = file.thumbnail ? resolveApiUrl(file.thumbnail) : '';

  const [imgFailed, setImgFailed] = useState(false);
  const [imgOverrideSrc, setImgOverrideSrc] = useState<string | null>(null);
  const [videoThumbFailed, setVideoThumbFailed] = useState(false);
  const [videoSrcOverride, setVideoSrcOverride] = useState<string | null>(null);
  const [videoFrameFailed, setVideoFrameFailed] = useState(false);
  const [videoFrameReady, setVideoFrameReady] = useState(false);

  const imgFallbackTriedRef = useRef(false);
  const videoFallbackTriedRef = useRef(false);
  const blobUrlToRevokeRef = useRef<string | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    setImgFailed(false);
    setImgOverrideSrc(null);
    setVideoThumbFailed(false);
    setVideoSrcOverride(null);
    setVideoFrameFailed(false);
    setVideoFrameReady(false);
    imgFallbackTriedRef.current = false;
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
    if (imgFallbackTriedRef.current) {
      setImgFailed(true);
      return;
    }
    imgFallbackTriedRef.current = true;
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

  // 1. ALL IMAGE FORMATS -> Render real image directly
  if (isImg) {
    const resolvedImg = imgOverrideSrc || primaryImageSrc;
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
            <span className="pointer-events-none absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/75 text-[9px] font-mono font-semibold text-slate-200 border border-slate-700/60 backdrop-blur-xs">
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

  // 2. ALL VIDEO FORMATS -> Show saved poster OR actual opening clip/frame (<video #t=0.1>)
  if (isVid) {
    const playBadgeClass = compact
      ? 'w-7 h-7 rounded-full bg-emerald-500/90 text-slate-950 flex items-center justify-center shadow group-hover:scale-110 transition-transform duration-200'
      : 'w-10 h-10 rounded-full bg-emerald-500/90 text-slate-950 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform duration-200';
    const playIconClass = compact ? 'w-3.5 h-3.5 fill-current ml-0.5' : 'w-5 h-5 fill-current ml-0.5';
    const extBadge = getDocumentTypeInfo(file.name, file.type || 'video/mp4', currentLang).badge;

    if (videoThumbSrc && !videoThumbFailed) {
      return (
        <div className="relative w-full h-full flex items-center justify-center overflow-hidden bg-slate-950">
          <img
            src={videoThumbSrc}
            alt={file.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
            decoding="async"
            onError={() => setVideoThumbFailed(true)}
          />
          <div className="absolute inset-0 bg-black/35 group-hover:bg-black/25 transition-colors flex items-center justify-center">
            <div className={playBadgeClass}>
              <Play className={playIconClass} />
            </div>
          </div>
          {!compact && extBadge && (
            <span className="pointer-events-none absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/75 text-[9px] font-mono font-semibold text-emerald-300 border border-emerald-500/30 backdrop-blur-xs">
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
                el.currentTime = 0.1;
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
            <span className="pointer-events-none absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/75 text-[9px] font-mono font-semibold text-emerald-300 border border-emerald-500/30 backdrop-blur-xs">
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
