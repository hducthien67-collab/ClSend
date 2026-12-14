import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Code2, Copy, Download, Image as ImageIcon, ShieldCheck, Square } from 'lucide-react';
import { pickActiveLang } from '../context/LanguageContext';

interface CloudSendLogoProps {
  className?: string;
  size?: number;
  showRays?: boolean;
  showVerifiedShield?: boolean;
  disableContextMenu?: boolean;
}

/**
 * Logo chính thức của ClSend (Cloud & High-Speed Lightning Bolt):
 * - Biểu tượng đám mây cách điệu kết hợp tia sét truyền tải siêu tốc xuyên tâm
 * - Thiết kế độc bản cho thương hiệu ClSend, sắc nét trên mọi kích thước
 * - Hỗ trợ nhấn chuột phải để tải PNG (1024x1024 / vuông nền kín) hoặc SVG Vector gốc
 */
export const CloudSendLogo: React.FC<CloudSendLogoProps> = ({
  className = 'w-10 h-10',
  size = 40,
  showVerifiedShield = false,
  disableContextMenu = false,
}) => {
  const rawUid = useId();
  const uid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '');
  const svgRef = useRef<SVGSVGElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [copiedSvg, setCopiedSvg] = useState(false);
  const [isExporting, setIsExporting] = useState<string | null>(null);

  const ids = {
    bg: `csl-bg-${uid}`,
    aura: `csl-aura-${uid}`,
    cloud: `csl-cloud-${uid}`,
    bolt: `csl-bolt-${uid}`,
    glow: `csl-glow-${uid}`,
  };

  useEffect(() => {
    if (!menuPos) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuPos(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuPos(null);
      }
    };
    const handleScrollOrResize = () => {
      setMenuPos(null);
    };

    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [menuPos]);

  const buildStandaloneSvgMarkup = (options?: { square?: boolean; pixelSize?: number }): string => {
    if (!svgRef.current) return '';
    const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
    const exportSize = options?.pixelSize ?? 1024;

    clone.removeAttribute('class');
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(exportSize));
    clone.setAttribute('height', String(exportSize));
    clone.setAttribute('viewBox', '0 0 64 64');

    if (options?.square) {
      const rects = clone.querySelectorAll('rect');
      rects.forEach((rect) => {
        rect.setAttribute('rx', '0');
      });
    }

    const serializer = new XMLSerializer();
    let markup = serializer.serializeToString(clone);
    if (!markup.startsWith('<?xml')) {
      markup = `<?xml version="1.0" encoding="UTF-8"?>\n${markup}`;
    }
    return markup;
  };

  const triggerDownload = (href: string, filename: string, revokeObjectUrl = false) => {
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      try {
        document.body.removeChild(a);
      } catch {}
      if (revokeObjectUrl && href.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(href);
        } catch {}
      }
    }, 1500);
  };

  const handleDownloadSvg = () => {
    const markup = buildStandaloneSvgMarkup({ pixelSize: 512 });
    if (!markup) return;
    const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, 'clsend-icon.svg', true);
    setMenuPos(null);
  };

  const handleDownloadPng = async (square: boolean, pixelSize = 1024) => {
    const modeKey = square ? 'png-square' : 'png-rounded';
    setIsExporting(modeKey);
    try {
      const markup = buildStandaloneSvgMarkup({ square, pixelSize });
      if (!markup) throw new Error('SVG unavailable');

      const svgBlob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
      const svgUrl = URL.createObjectURL(svgBlob);

      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const image = new Image();
          image.onload = () => resolve(image);
          image.onerror = () => reject(new Error('Failed to load SVG into image'));
          image.src = svgUrl;
        });

        const canvas = document.createElement('canvas');
        canvas.width = pixelSize;
        canvas.height = pixelSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable');

        ctx.clearRect(0, 0, pixelSize, pixelSize);
        ctx.drawImage(img, 0, 0, pixelSize, pixelSize);

        const pngBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((blob) => resolve(blob), 'image/png', 1.0)
        );
        if (!pngBlob) throw new Error('PNG encoding failed');

        const pngUrl = URL.createObjectURL(pngBlob);
        const filename = square
          ? `clsend-icon-square-${pixelSize}x${pixelSize}.png`
          : `clsend-icon-${pixelSize}x${pixelSize}.png`;
        triggerDownload(pngUrl, filename, true);
      } finally {
        URL.revokeObjectURL(svgUrl);
      }
    } catch {
      triggerDownload(
        square ? '/clsend-oauth-logo.png' : '/pwa-512x512.png',
        square ? 'clsend-icon-square-512x512.png' : 'clsend-icon-512x512.png',
        false
      );
    } finally {
      setIsExporting(null);
      setMenuPos(null);
    }
  };

  const handleCopySvg = async () => {
    const markup = buildStandaloneSvgMarkup({ pixelSize: 512 });
    if (!markup) return;
    try {
      await navigator.clipboard.writeText(markup);
      setCopiedSvg(true);
      setTimeout(() => {
        setCopiedSvg(false);
        setMenuPos(null);
      }, 900);
    } catch {
      setMenuPos(null);
    }
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if (disableContextMenu) return;
    e.preventDefault();
    e.stopPropagation();

    const menuWidth = 276;
    const menuHeight = 272;
    const margin = 12;
    const maxX = Math.max(margin, window.innerWidth - menuWidth - margin);
    const maxY = Math.max(margin, window.innerHeight - menuHeight - margin);

    setCopiedSvg(false);
    setMenuPos({
      x: Math.min(Math.max(margin, e.clientX), maxX),
      y: Math.min(Math.max(margin, e.clientY), maxY),
    });
  };

  return (
    <>
      <div
        onContextMenu={handleContextMenu}
        style={{ width: size, height: size }}
        title={
          disableContextMenu
            ? undefined
            : pickActiveLang(
                'Nhấn chuột phải để tải biểu tượng ClSend',
                'Right-click to download ClSend icon',
                '右键点击下载 ClSend 图标'
              )
        }
        className={`relative group flex items-center justify-center rounded-2xl select-none shrink-0 isolate overflow-hidden ${className}`}
      >
        <div className="absolute -inset-1 rounded-2xl bg-gradient-to-tr from-emerald-500 via-teal-400 to-cyan-400 blur-sm opacity-45 group-hover:opacity-85 group-hover:blur-md transition-all duration-300 pointer-events-none" />

        <svg
          ref={svgRef}
          viewBox="0 0 64 64"
          className="w-full h-full relative z-10 transition-transform duration-300 group-hover:scale-105"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id={ids.bg} x1="6" y1="2" x2="58" y2="62" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#059669" />
              <stop offset="42%" stopColor="#065f46" />
              <stop offset="78%" stopColor="#042f2e" />
              <stop offset="100%" stopColor="#020617" />
            </linearGradient>

            <radialGradient id={ids.aura} cx="34" cy="31" r="24" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#34d399" stopOpacity="0.38" />
              <stop offset="100%" stopColor="#042f2e" stopOpacity="0" />
            </radialGradient>

            <linearGradient id={ids.cloud} x1="12" y1="18" x2="52" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="65%" stopColor="#ecfdf5" />
              <stop offset="100%" stopColor="#a7f3d0" />
            </linearGradient>

            <linearGradient id={ids.bolt} x1="22" y1="48" x2="46" y2="14" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="50%" stopColor="#d1fae5" />
              <stop offset="100%" stopColor="#ffffff" />
            </linearGradient>

            <linearGradient id={`${ids.bolt}-fill`} x1="24" y1="46" x2="46" y2="16" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0d9488" stopOpacity="0.55" />
              <stop offset="55%" stopColor="#2dd4bf" stopOpacity="0.7" />
              <stop offset="100%" stopColor="#99f6e4" stopOpacity="0.85" />
            </linearGradient>

            <filter id={ids.glow} x="-25%" y="-25%" width="150%" height="150%">
              <feDropShadow dx="0" dy="0" stdDeviation="2.2" floodColor="#34d399" floodOpacity="0.58" />
            </filter>
          </defs>

          <rect width="64" height="64" rx="18" fill={`url(#${ids.bg})`} />
          <rect width="64" height="64" rx="18" fill={`url(#${ids.aura})`} />
          <rect
            x="1.25"
            y="1.25"
            width="61.5"
            height="61.5"
            rx="16.75"
            stroke="#6ee7b7"
            strokeOpacity="0.35"
            strokeWidth="1.5"
          />

          <g filter={`url(#${ids.glow})`}>
            <path
              d="M22 45.5 H19 C13.5 45.5 9.5 41.2 9.5 36 C9.5 31.3 12.9 27.4 17.5 26.7 C18.8 21.1 23.9 17 30 17 C33.9 17 37.3 18.7 39.6 21.4"
              stroke={`url(#${ids.cloud})`}
              strokeWidth="3.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M44.6 30 C49.6 30 53.6 33.6 53.6 38 C53.6 42.2 49.9 45.5 45 45.5 H32.5"
              stroke={`url(#${ids.cloud})`}
              strokeWidth="3.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          <path d="M13.8 38.5 C12.8 34.8 14.5 31.4 17.6 30.2" stroke="#5eead4" strokeWidth="1.5" strokeLinecap="round" opacity="0.85" />
          <path d="M23.5 22.8 C26.2 20.6 30.2 20.3 33.4 21.8" stroke="#5eead4" strokeWidth="1.5" strokeLinecap="round" opacity="0.85" />
          <path d="M46.8 33.6 C49.1 34.6 50.1 37.4 48.8 39.9" stroke="#5eead4" strokeWidth="1.5" strokeLinecap="round" opacity="0.85" />

          <g filter={`url(#${ids.glow})`}>
            <path
              d="M47.8 13.0 L24.5 34.0 H32.4 L23.5 51.0 L42.5 29.5 H34.6 L47.8 13.0 Z"
              fill={`url(#${ids.bolt}-fill)`}
              stroke={`url(#${ids.bolt})`}
              strokeWidth="2.6"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </g>
        </svg>

        {showVerifiedShield && (
          <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 bg-emerald-400 rounded-full flex items-center justify-center shadow-md ring-2 ring-slate-950 z-20">
            <ShieldCheck className="w-2.5 h-2.5 text-slate-950 stroke-[3]" />
          </div>
        )}
      </div>

      {menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            onClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            style={{ top: menuPos.y, left: menuPos.x, width: 264 }}
            className="fixed z-[9999] rounded-2xl border border-emerald-500/30 bg-slate-950/95 p-1.5 text-slate-100 shadow-2xl shadow-black/70 backdrop-blur-xl"
          >
            <div className="flex items-center gap-2.5 px-2.5 py-2 border-b border-white/10 mb-1">
              <CloudSendLogo size={24} className="w-6 h-6 rounded-lg" disableContextMenu />
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">
                  {pickActiveLang('Tải Biểu Tượng ClSend', 'Download ClSend Icon', '下载 ClSend 图标')}
                </div>
                <div className="text-[10px] text-emerald-400/90">
                  {pickActiveLang('Bộ nhận diện chất lượng cao', 'High-res Brand Asset', '高清品牌图标')}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleDownloadPng(true, 120)}
              disabled={isExporting !== null}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left text-xs font-medium text-emerald-200 bg-emerald-500/10 hover:bg-emerald-500/20 hover:text-emerald-100 transition-colors disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="flex-1 truncate">
                {pickActiveLang('Tải Logo Google OAuth (120×120)', 'Google OAuth Logo (120×120 PNG)', '下载 Google OAuth 图标 (120×120)')}
              </span>
              <Download className="w-3.5 h-3.5 opacity-70 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => handleDownloadPng(false, 512)}
              disabled={isExporting !== null}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left text-xs font-medium text-slate-100 hover:bg-emerald-500/15 hover:text-emerald-300 transition-colors disabled:opacity-50"
            >
              <ImageIcon className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="flex-1 truncate">
                {pickActiveLang('Tải PNG (512×512 Bo góc)', 'Download PNG (512×512)', '下载 PNG (512×512 圆角)')}
              </span>
              <Download className="w-3.5 h-3.5 opacity-60 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => handleDownloadPng(true, 512)}
              disabled={isExporting !== null}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left text-xs font-medium text-slate-100 hover:bg-teal-500/15 hover:text-teal-300 transition-colors disabled:opacity-50"
            >
              <Square className="w-4 h-4 text-teal-400 shrink-0" />
              <span className="flex-1 truncate">
                {pickActiveLang('Tải PNG Vuông (512×512)', 'Download Square PNG (512px)', '下载方形 PNG (512×512)')}
              </span>
              <Download className="w-3.5 h-3.5 opacity-60 shrink-0" />
            </button>

            <button
              type="button"
              onClick={handleDownloadSvg}
              disabled={isExporting !== null}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left text-xs font-medium text-slate-100 hover:bg-cyan-500/15 hover:text-cyan-300 transition-colors disabled:opacity-50"
            >
              <Code2 className="w-4 h-4 text-cyan-400 shrink-0" />
              <span className="flex-1 truncate">
                {pickActiveLang('Tải SVG (Vector gốc)', 'Download SVG (Vector)', '下载 SVG (矢量原图)')}
              </span>
              <Download className="w-3.5 h-3.5 opacity-60 shrink-0" />
            </button>

            <div className="my-1 border-t border-white/10" />

            <button
              type="button"
              onClick={handleCopySvg}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors"
            >
              {copiedSvg ? (
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <Copy className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <span className="flex-1 truncate">
                {copiedSvg
                  ? pickActiveLang('Đã sao chép mã SVG!', 'Copied SVG code!', '已复制 SVG 代码！')
                  : pickActiveLang('Sao chép mã SVG', 'Copy SVG markup', '复制 SVG 代码')}
              </span>
            </button>
          </div>,
          document.body
        )}
    </>
  );
};
