import React, { useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Image as ImageIcon,
  Loader2,
  Send,
  Upload,
  X,
} from 'lucide-react';
import { BugReport, BugReportCategory, BugReportSeverity } from '../../types';
import { CATEGORY_META, SEVERITY_META, getShortReporterName } from './bugFeedbackUtils';
import { ReporterAvatar } from './BugAvatar';

interface BugCreateModalProps {
  actorName: string;
  actorAvatarUrl: string;
  actorAvatarColor: string;
  createError: string;
  newTitle: string;
  setNewTitle: (v: string) => void;
  newCategory: BugReportCategory;
  setNewCategory: (v: BugReportCategory) => void;
  newSeverity: BugReportSeverity;
  setNewSeverity: (v: BugReportSeverity) => void;
  newDescription: string;
  setNewDescription: (v: string) => void;
  newSteps: string;
  setNewSteps: (v: string) => void;
  newEnv: string;
  setNewEnv: (v: string) => void;
  newScreenshot: string;
  setNewScreenshot: (v: string) => void;
  newErrorLog: string;
  setNewErrorLog: (v: string) => void;
  isSubmittingBug: boolean;
  similarExistingBugs: BugReport[];
  screenshotInputRef: React.RefObject<HTMLInputElement | null>;
  onScreenshotSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onScreenshotFile?: (file: File) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
  onSelectSimilarBug: (bug: BugReport) => void;
  pick: <T,>(vi: T, en: T, zh?: T) => T;
}

export const BugCreateModal: React.FC<BugCreateModalProps> = ({
  actorName,
  actorAvatarUrl,
  actorAvatarColor,
  createError,
  newTitle,
  setNewTitle,
  newCategory,
  setNewCategory,
  newSeverity,
  setNewSeverity,
  newDescription,
  setNewDescription,
  newSteps,
  setNewSteps,
  newEnv,
  setNewEnv,
  newScreenshot,
  setNewScreenshot,
  newErrorLog,
  setNewErrorLog,
  isSubmittingBug,
  similarExistingBugs,
  screenshotInputRef,
  onScreenshotSelect,
  onScreenshotFile,
  onSubmit,
  onClose,
  onSelectSimilarBug,
  pick,
}) => {
  const [isDraggingImage, setIsDraggingImage] = useState(false);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md overscroll-contain overflow-hidden animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88dvh] sm:max-h-[90dvh] flex flex-col bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="shrink-0 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ReporterAvatar
              name={actorName}
              avatarUrl={actorAvatarUrl}
              avatarColor={actorAvatarColor}
              sizeClass="w-8 h-8 shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white leading-tight truncate">
                {pick('Gửi báo cáo lỗi mới', 'Submit a New Bug Report', '提交新缺陷报告')}
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {pick('Hiển thị với tên:', 'Displayed as:', '显示名称：')}{' '}
                <span className="text-emerald-300 font-semibold">{getShortReporterName(actorName)}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4">
          {createError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{createError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              {pick('Tiêu đề ngắn gọn về lỗi *', 'Short Bug Title *', '问题标题 *')}
            </label>
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={pick(
                'Ví dụ: Không tải được ảnh PNG lớn hơn 50MB trong Cloud Drive',
                'e.g. PNG uploads over 50MB stall in Cloud Drive',
                '例如：Cloud Drive 上传超过 50MB 的 PNG 图像卡住'
              )}
              className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500/60 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:outline-none"
            />

            {similarExistingBugs.length > 0 && (
              <div className="mt-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1.5">
                <p className="text-[11px] font-semibold text-amber-300">
                  {pick(
                    'Có báo lỗi tương tự đã được gửi — bấm để xem hoặc nhấn +1:',
                    'Similar issues already exist — click to inspect or +1:',
                    '已存在相似反馈，点击查看或投票：'
                  )}
                </p>
                <div className="space-y-1">
                  {similarExistingBugs.map((sim) => (
                    <button
                      key={sim.id}
                      type="button"
                      onClick={() => onSelectSimilarBug(sim)}
                      className="w-full text-left text-xs text-slate-200 hover:text-emerald-300 flex items-center justify-between gap-2 py-1 px-2 rounded-lg hover:bg-slate-900/80 cursor-pointer"
                    >
                      <span className="truncate">
                        <span className="font-mono text-amber-300 mr-1.5">{sim.code}</span>
                        {sim.title}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                        +{sim.upvoterIds.length}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                {pick('Phân hệ gặp lỗi', 'Category', '所属模块')}
              </label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as BugReportCategory)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-500/60 cursor-pointer"
              >
                {(Object.keys(CATEGORY_META) as BugReportCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {pick(CATEGORY_META[cat].vi, CATEGORY_META[cat].en, CATEGORY_META[cat].zh)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                {pick('Mức độ ảnh hưởng', 'Severity', '严重程度')}
              </label>
              <select
                value={newSeverity}
                onChange={(e) => setNewSeverity(e.target.value as BugReportSeverity)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-500/60 cursor-pointer"
              >
                {(Object.keys(SEVERITY_META) as BugReportSeverity[]).map((sev) => (
                  <option key={sev} value={sev}>
                    {pick(SEVERITY_META[sev].vi, SEVERITY_META[sev].en, SEVERITY_META[sev].zh)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              {pick('Tin nhắn báo lỗi chi tiết *', 'Bug Message / Description *', '详细问题描述 *')}
            </label>
            <textarea
              rows={3}
              required
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder={pick(
                'Mô tả hiện tượng xảy ra, kết quả thực tế so với mong đợi...',
                'Describe what happened vs. what you expected...',
                '请描述实际发生的现象与预期结果的差异...'
              )}
              className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500/60 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder:text-slate-600 focus:outline-none resize-y"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              {pick('Các bước tái hiện lỗi (tùy chọn)', 'Steps to Reproduce (optional)', '复现步骤（可选）')}
            </label>
            <textarea
              rows={2}
              value={newSteps}
              onChange={(e) => setNewSteps(e.target.value)}
              placeholder={pick(
                '1. Mở tab...\n2. Nhấn vào...',
                '1. Open tab...\n2. Click...',
                '1. 打开页面...\n2. 点击...'
              )}
              className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500/60 rounded-xl px-3.5 py-2 text-xs text-white placeholder:text-slate-600 focus:outline-none resize-y"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                {pick('Thiết bị & Trình duyệt', 'Environment', '运行环境')}
              </label>
              <input
                type="text"
                value={newEnv}
                onChange={(e) => setNewEnv(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-emerald-500/60"
              />
            </div>

            <div
              onDragEnter={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDraggingImage(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                e.dataTransfer.dropEffect = 'copy';
                if (!isDraggingImage) setIsDraggingImage(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setIsDraggingImage(false);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDraggingImage(false);
                const file = e.dataTransfer.files?.[0];
                if (file && onScreenshotFile) {
                  onScreenshotFile(file);
                }
              }}
            >
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                {pick('Đính kèm hình ảnh lỗi (tùy chọn)', 'Attach Error Image (optional)', '附带错误图片（可选）')}
              </label>
              <input
                ref={screenshotInputRef}
                type="file"
                accept="image/*"
                onChange={onScreenshotSelect}
                className="hidden"
              />
              {newScreenshot ? (
                <div className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-950 border transition-colors ${isDraggingImage ? 'border-emerald-400 ring-2 ring-emerald-500/30' : 'border-emerald-500/40'}`}>
                  <span className="text-xs text-emerald-300 inline-flex items-center gap-1.5 truncate">
                    <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                    {pick('Đã đính kèm ảnh (kéo thả để thay)', 'Image ready (drop to replace)', '已附带图片（拖放替换）')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setNewScreenshot('')}
                    className="text-xs text-rose-400 hover:text-rose-300 cursor-pointer shrink-0"
                  >
                    <Ban className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => screenshotInputRef.current?.click()}
                  className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs transition-colors cursor-pointer ${
                    isDraggingImage
                      ? 'bg-emerald-500/15 border-emerald-400 text-emerald-200 ring-2 ring-emerald-500/30'
                      : 'bg-slate-950 hover:bg-slate-800 border-dashed border-slate-700 hover:border-emerald-500/50 text-slate-300'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{pick('Kéo thả hoặc chọn ảnh lỗi', 'Drop or choose error image', '拖放或选择错误图片')}</span>
                </button>
              )}
            </div>
          </div>

          {newScreenshot && (
            <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-950 max-h-44 flex items-center justify-center">
              <img
                src={newScreenshot}
                alt="Preview"
                className="max-h-44 w-auto object-contain"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              {pick('Dòng báo lỗi Console / Mã lỗi (nếu có)', 'Error Log / Console Output (optional)', '控制台错误日志（可选）')}
            </label>
            <input
              type="text"
              value={newErrorLog}
              onChange={(e) => setNewErrorLog(e.target.value)}
              placeholder="TypeError / WebRTC ICE disconnected / HTTP 500..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-amber-300 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500/60"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
            >
              {pick('Hủy', 'Cancel', '取消')}
            </button>
            <button
              type="submit"
              disabled={isSubmittingBug}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSubmittingBug ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>{pick('Gửi báo lỗi', 'Submit Report', '提交报告')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
