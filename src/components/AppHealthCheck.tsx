import React, { useEffect, useState } from 'react';
import { db, isSupabaseConfigured } from '../supabase/config';
import { collection, getDocs, limit, query } from '../supabase/firestoreCompat';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useLanguage, pickLang } from '../context/LanguageContext';

export const AppHealthCheck: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);
  const [status, setStatus] = useState<'checking' | 'healthy' | 'warning'>('checking');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const runDiagnostics = async () => {
    setStatus('checking');
    setErrorMessage(null);
    if (!isSupabaseConfigured) {
      setStatus('warning');
      setErrorMessage(
        pick(
          'Chưa cấu hình VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY. Hãy thêm vào biến môi trường và chạy supabase_schema.sql trong Supabase SQL Editor.',
          'VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are not configured yet. Add them to environment variables and run supabase_schema.sql in Supabase SQL Editor.',
          '尚未配置 VITE_SUPABASE_URL 和 VITE_SUPABASE_ANON_KEY。'
        )
      );
      return;
    }

    try {
      await getDocs(query(collection(db, 'presence'), limit(1)));
      setStatus('healthy');
    } catch (err: any) {
      console.warn('Startup health check notice:', err);
      setStatus('warning');
      setErrorMessage(
        err?.message ||
          pick(
            'Kết nối Supabase đang hoạt động ở chế độ ngoại tuyến hoặc mạng chập chờn.',
            'Supabase connection is operating offline or on an unstable network.',
            'Supabase 连接处于离线或网络不稳定状态。'
          )
      );
    }
  };

  useEffect(() => {
    runDiagnostics();
  }, []);

  return (
    <>
      {status === 'warning' && (
        <div className="fixed top-0 left-0 right-0 z-[9999] bg-amber-600 text-white px-4 py-2 text-xs flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              <strong>{pick('Kiểm tra hệ thống:', 'System check:', '系统检查：')}</strong> {errorMessage}
            </span>
          </div>
          <button
            onClick={runDiagnostics}
            className="flex items-center gap-1 bg-amber-700 hover:bg-amber-800 px-2.5 py-1 rounded text-xs font-medium transition-colors"
          >
            <RefreshCw className="w-3 h-3" />
            {pick('Thử lại', 'Retry', '重试')}
          </button>
        </div>
      )}
      {children}
    </>
  );
};
