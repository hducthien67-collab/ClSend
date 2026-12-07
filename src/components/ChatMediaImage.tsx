import React, { useState, useEffect, useRef } from 'react';
import { Image as ImageIcon, RefreshCw, Download, Film } from 'lucide-react';
import { useLanguage, pickLang } from '../context/LanguageContext';
import { resolveMediaFallbackUrl } from '../utils/fileDownload';
import { resolveApiUrl } from '../utils/apiOrigin';

function isExternalHttpUrl(url?: string): boolean {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  if (typeof window === 'undefined') return true;
  return !url.startsWith(window.location.origin);
}

interface ChatMediaImageProps {
  src: string;
  backupSrc?: string;
  alt: string;
  className?: string;
  isGif?: boolean;
  minHeightClass?: string;
  onDownload?: (e: React.MouseEvent) => void;
}

type ViewportCallback = (isIntersecting: boolean) => void;

let sharedMediaObserver: IntersectionObserver | null = null;
const observedElements = new WeakMap<Element, ViewportCallback>();

function getSharedMediaObserver(): IntersectionObserver | null {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
    return null;
  }
  if (!sharedMediaObserver) {
    sharedMediaObserver = new IntersectionObserver(
      (entries) => {
        for (let i = 0; i < entries.length; i++) {
          const entry = entries[i];
          const cb = observedElements.get(entry.target);
          if (cb) {
            cb(entry.isIntersecting);
          }
        }
      },
      { rootMargin: '360px 0px' }
    );
  }
  return sharedMediaObserver;
}

const ChatMediaImageComponent: React.FC<ChatMediaImageProps> = ({
  src,
  backupSrc,
  alt,
  className = '',
  isGif = false,
  minHeightClass = 'min-h-[120px] min-w-[180px]',
  onDownload
}) => {
  const { currentLang } = useLanguage();
  const normalizedSrc = resolveApiUrl(src);
  const normalizedBackupSrc = backupSrc ? resolveApiUrl(backupSrc) : backupSrc;
  const [activeSrc, setActiveSrc] = useState<string>(normalizedSrc);
  const [triedBackup, setTriedBackup] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [renderAsVideo, setRenderAsVideo] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [hasEnteredViewport, setHasEnteredViewport] = useState<boolean>(() =>
    Boolean(normalizedSrc && normalizedSrc.startsWith('data:image/'))
  );
  const [isInViewport, setIsInViewport] = useState(true);
  const [isLoaded, setIsLoaded] = useState<boolean>(() => Boolean(normalizedSrc && normalizedSrc.startsWith('data:image/')));
  const prevSrcRef = useRef<string>(normalizedSrc);
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const triedFallbackRef = useRef(false);
  const fallbackBlobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (fallbackBlobUrlRef.current) {
        try {
          URL.revokeObjectURL(fallbackBlobUrlRef.current);
        } catch {}
        fallbackBlobUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (prevSrcRef.current === normalizedSrc) {
      if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
        setIsLoaded(true);
        setHasError(false);
      }
      return;
    }
    prevSrcRef.current = normalizedSrc;
    if (fallbackBlobUrlRef.current) {
      try {
        URL.revokeObjectURL(fallbackBlobUrlRef.current);
      } catch {}
      fallbackBlobUrlRef.current = null;
    }
    triedFallbackRef.current = false;
    setActiveSrc(normalizedSrc);
    setTriedBackup(false);
    setRetryCount(0);
    setRenderAsVideo(false);
    setHasError(false);
    setHasEnteredViewport(Boolean(normalizedSrc && normalizedSrc.startsWith('data:image/')));
    setIsLoaded(Boolean(normalizedSrc && normalizedSrc.startsWith('data:image/')));
  }, [normalizedSrc]);

  // Shared singleton IntersectionObserver to avoid allocating one observer per image
  useEffect(() => {
    const el = containerRef.current;
    const observer = getSharedMediaObserver();
    if (!el || !observer) {
      setHasEnteredViewport(true);
      setIsInViewport(true);
      return;
    }

    observedElements.set(el, (intersecting) => {
      setIsInViewport(intersecting);
      if (intersecting) {
        setHasEnteredViewport(true);
      }
    });
    observer.observe(el);

    return () => {
      observer.unobserve(el);
      observedElements.delete(el);
    };
  }, [src]);

  // Pause animated video GIF loops when off-screen
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !renderAsVideo) return;
    if (isInViewport) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [isInViewport, renderAsVideo]);

  // Also detect synchronous cache completion whenever activeSrc or retryCount updates
  useEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setIsLoaded(true);
      setHasError(false);
    }
  }, [activeSrc, retryCount, hasEnteredViewport]);

  const handleImageError = async () => {
    if (!triedBackup && normalizedBackupSrc && normalizedBackupSrc !== activeSrc) {
      setTriedBackup(true);
      setActiveSrc(normalizedBackupSrc);
      return;
    }

    if (!triedFallbackRef.current && activeSrc && !activeSrc.startsWith('data:image/')) {
      triedFallbackRef.current = true;
      const fb = await resolveMediaFallbackUrl(activeSrc);
      if (fb?.url && fb.url !== activeSrc) {
        if (fallbackBlobUrlRef.current) {
          try {
            URL.revokeObjectURL(fallbackBlobUrlRef.current);
          } catch {}
          fallbackBlobUrlRef.current = null;
        }
        if (fb.revoke) {
          fallbackBlobUrlRef.current = fb.url;
        }
        setActiveSrc(fb.url);
        return;
      }
    }

    if (isGif && !renderAsVideo && activeSrc && !activeSrc.startsWith('data:image/')) {
      try {
        const headRes = await fetch(activeSrc, { method: 'HEAD' });
        const ct = (headRes.headers.get('content-type') || '').toLowerCase();
        if (headRes.ok && ct.startsWith('video/')) {
          setRenderAsVideo(true);
          setHasError(false);
          return;
        }
      } catch {
        if (isExternalHttpUrl(activeSrc) && !activeSrc.includes('api.telegram.org/')) {
          setRenderAsVideo(true);
          setHasError(false);
          return;
        }
      }
    }

    setHasError(true);
  };

  if (hasError) {
    return (
      <div
        ref={containerRef}
        className={`w-full ${minHeightClass} bg-slate-900/90 flex flex-col items-center justify-center gap-2 p-4 text-center`}
      >
        <div className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-400">
          {isGif ? <Film className="w-4 h-4 text-emerald-400" /> : <ImageIcon className="w-4 h-4 text-sky-400" />}
        </div>
        <p className="text-[11px] text-slate-300 font-medium truncate max-w-[200px]" title={alt}>
          {alt}
        </p>
        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => {
              if (fallbackBlobUrlRef.current) {
                try {
                  URL.revokeObjectURL(fallbackBlobUrlRef.current);
                } catch {}
                fallbackBlobUrlRef.current = null;
              }
              triedFallbackRef.current = false;
              setHasError(false);
              setRenderAsVideo(false);
              setTriedBackup(false);
              setIsLoaded(false);
              setRetryCount((c) => c + 1);
              setActiveSrc(normalizedSrc);
            }}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer border border-slate-700"
          >
            <RefreshCw className="w-3 h-3" />
            <span>{pickLang(currentLang, 'Thử lại', 'Retry', '重试')}</span>
          </button>
          {onDownload && (
            <button
              type="button"
              onClick={onDownload}
              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>{pickLang(currentLang, 'Tải về', 'Download', '下载')}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (renderAsVideo) {
    return (
      <div ref={containerRef} className={`relative w-full bg-slate-950/60 ${!isLoaded ? minHeightClass : ''}`}>
        <video
          ref={videoRef}
          key={`vid_${activeSrc}_${retryCount}`}
          src={hasEnteredViewport ? activeSrc : undefined}
          autoPlay
          loop
          muted
          playsInline
          preload={hasEnteredViewport ? 'metadata' : 'none'}
          onLoadedData={() => {
            setHasError(false);
            setIsLoaded(true);
          }}
          onCanPlay={() => {
            setHasError(false);
            setIsLoaded(true);
          }}
          onError={() => setHasError(true)}
          className={`relative z-[1] ${className}`}
        />
      </div>
    );
  }

  // Pause Chromium GIF frame decoding/rasterization when scrolled well outside viewport while keeping exact box size
  const hideOffscreenAnimatedGif = Boolean(isGif && isLoaded && !isInViewport);

  return (
    <div ref={containerRef} className={`relative w-full bg-slate-950/60 ${!isLoaded ? minHeightClass : ''}`}>
      {!isLoaded && (
        <div className="absolute inset-0 z-0 bg-slate-900/70 flex items-center justify-center pointer-events-none">
          {isGif ? (
            <Film className="w-5 h-5 text-emerald-400/50" />
          ) : (
            <ImageIcon className="w-5 h-5 text-slate-500/50" />
          )}
        </div>
      )}
      {hasEnteredViewport && (
        <img
          ref={imgRef}
          key={`img_${activeSrc}_${retryCount}`}
          src={activeSrc}
          alt={alt}
          loading="lazy"
          decoding="async"
          referrerPolicy={isExternalHttpUrl(activeSrc) ? 'no-referrer' : undefined}
          style={hideOffscreenAnimatedGif ? { visibility: 'hidden' } : undefined}
          onLoad={() => {
            setIsLoaded(true);
            setHasError(false);
          }}
          onError={handleImageError}
          className={`relative z-[1] ${className}`}
        />
      )}
    </div>
  );
};

export const ChatMediaImage = React.memo(ChatMediaImageComponent);
