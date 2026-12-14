import React, { useRef } from 'react';
import { useLanguage, pickLang } from '../context/LanguageContext';

interface SmoothSpaceTextareaProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  placeholder?: string;
  rows?: number;
  className?: string;
}

const SmoothSpaceTextareaComponent: React.FC<SmoothSpaceTextareaProps> = ({
  id = "send-text-input",
  value,
  onChange,
  onKeyDown,
  placeholder,
  rows = 3,
  className = ""
}) => {
  const { currentLang } = useLanguage();
  const resolvedPlaceholder = placeholder ?? pickLang(currentLang, "Nhập văn bản hoặc link (https://...)...", "Enter text or link (https://...)...", "输入文本或链接 (https://...)...");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  return (
    <div
      className={`relative w-full rounded-xl overflow-hidden bg-slate-950/70 border border-slate-800 transition-colors ${className}`}
    >
      <textarea
        ref={textareaRef}
        id={id}
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={resolvedPlaceholder}
        className="relative z-10 w-full p-4 pb-11 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-500/40 font-mono leading-relaxed resize-none transition-colors selection:bg-emerald-500/30 selection:text-white"
        style={{
          boxSizing: 'border-box',
          wordBreak: 'break-word',
          overflowWrap: 'break-word',
          caretColor: 'var(--theme-primary, #10b981)'
        }}
      />
    </div>
  );
};

export const SmoothSpaceTextarea = React.memo(SmoothSpaceTextareaComponent);
