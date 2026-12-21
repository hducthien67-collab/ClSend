import React, { useEffect, useState } from 'react';
import { useLanguage, pickLang } from '../context/LanguageContext';

interface OnlineDocViewerFrameProps {
  msUrl: string;
  googleUrl?: string | null;
  title: string;
}

export const OnlineDocViewerFrame: React.FC<OnlineDocViewerFrameProps> = ({
  msUrl,
  googleUrl,
  title,
}) => {
  const { currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh: string) => pickLang(currentLang, vi, en, zh);

  const [engine, setEngine] = useState<'ms' | 'gg'>('ms');

  useEffect(() => {
    setEngine('ms');
  }, [msUrl, googleUrl]);

  const activeUrl = engine === 'gg' && googleUrl ? googleUrl : msUrl;

  return (
    <div className="w-full flex-1 min-h-[380px] flex flex-col rounded-2xl overflow-hidden border border-slate-800 bg-slate-900">
      <div className="flex items-center gap-2 px-3 py-2 bg-slate-900/95 border-b border-slate-800 flex-wrap shrink-0">
        <span className="text-[11px] font-medium text-slate-400">
          {pick('Trình xem:', 'Viewer:', '查看器：')}
        </span>
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setEngine('ms')}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
              engine === 'ms'
                ? 'bg-sky-500/20 border-sky-500/50 text-sky-300'
                : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
            }`}
          >
            {pick('Microsoft (Chính)', 'Microsoft (Primary)', 'Microsoft（主）')}
          </button>
          {googleUrl && (
            <button
              type="button"
              onClick={() => setEngine('gg')}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                engine === 'gg'
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              {pick('Google (Dự phòng)', 'Google (Fallback)', 'Google（备用）')}
            </button>
          )}
        </div>
      </div>

      <iframe
        key={activeUrl}
        src={activeUrl}
        title={title}
        className="w-full flex-1 min-h-[340px] border-0 bg-white"
      />
    </div>
  );
};
