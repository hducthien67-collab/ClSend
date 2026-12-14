import React from 'react';
import {
  Check,
  CheckCircle2,
  ChevronUp,
  Clock,
  Copy,
  Eye,
  Loader2,
  MessageSquare,
  Pin,
  Send,
  ShieldCheck,
  Terminal,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { BugReport, BugReportStatus } from '../../types';
import { CATEGORY_META, SEVERITY_META, STATUS_META } from './bugFeedbackUtils';
import { DeviceMiniIcon, ReporterAvatar } from './BugAvatar';

interface BugDetailModalProps {
  selectedBug: BugReport;
  actorUid: string;
  effectiveDevMode: boolean;
  realIsDev: boolean;
  copiedId: string | null;
  confirmDeleteId: string | null;
  setConfirmDeleteId: (id: string | null) => void;
  devDraftStatus: BugReportStatus;
  setDevDraftStatus: (status: BugReportStatus) => void;
  devDraftFixedVersion: string;
  setDevDraftFixedVersion: (v: string) => void;
  devDraftReply: string;
  setDevDraftReply: (v: string) => void;
  isSavingDevPanel: boolean;
  commentText: string;
  setCommentText: (v: string) => void;
  isPostingComment: boolean;
  onClose: () => void;
  onCopyLink: (bug: BugReport) => void;
  onToggleUpvote: (bug: BugReport, e?: React.MouseEvent) => void;
  onTogglePin: (bug: BugReport) => void;
  onDeleteBug: (bug: BugReport) => void;
  onSaveDevUpdate: (e: React.FormEvent) => void;
  onPostComment: (e: React.FormEvent) => void;
  onOpenLightbox: (url: string | null) => void;
  formatDateTime: (iso: string) => string;
  pick: <T,>(vi: T, en: T, zh?: T) => T;
}

export const BugDetailModal: React.FC<BugDetailModalProps> = ({
  selectedBug,
  actorUid,
  effectiveDevMode,
  realIsDev,
  copiedId,
  confirmDeleteId,
  setConfirmDeleteId,
  devDraftStatus,
  setDevDraftStatus,
  devDraftFixedVersion,
  setDevDraftFixedVersion,
  devDraftReply,
  setDevDraftReply,
  isSavingDevPanel,
  commentText,
  setCommentText,
  isPostingComment,
  onClose,
  onCopyLink,
  onToggleUpvote,
  onTogglePin,
  onDeleteBug,
  onSaveDevUpdate,
  onPostComment,
  onOpenLightbox,
  formatDateTime,
  pick,
}) => {
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/85 backdrop-blur-md overscroll-contain overflow-hidden animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[88dvh] sm:max-h-[90dvh] flex flex-col bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Modal Top Header */}
        <div className="shrink-0 px-4 sm:px-5 py-3 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-900/95">
          <div className="flex flex-wrap items-center gap-1.5 text-xs min-w-0">
            <span className="font-mono font-bold text-slate-200">{selectedBug.code}</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className={`font-semibold ${STATUS_META[selectedBug.status].textClass}`}>
              {pick(
                STATUS_META[selectedBug.status].vi,
                STATUS_META[selectedBug.status].en,
                STATUS_META[selectedBug.status].zh
              )}
            </span>
            <span className="text-slate-600 hidden xs:inline" aria-hidden="true">·</span>
            <span className={`font-semibold hidden xs:inline ${SEVERITY_META[selectedBug.severity].textClass}`}>
              {pick(
                SEVERITY_META[selectedBug.severity].vi,
                SEVERITY_META[selectedBug.severity].en,
                SEVERITY_META[selectedBug.severity].zh
              )}
            </span>
            {selectedBug.fixedVersion && (
              <>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="font-mono text-emerald-400 font-semibold">
                  {selectedBug.fixedVersion}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onCopyLink(selectedBug)}
              className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs font-medium cursor-pointer"
            >
              {copiedId === selectedBug.id ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {copiedId === selectedBug.id ? pick('Đã chép', 'Copied', '已复制') : pick('Chia sẻ', 'Share', '分享')}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onToggleUpvote(selectedBug)}
              className={`min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                selectedBug.upvoterIds.includes(actorUid)
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
              }`}
            >
              <ChevronUp className="w-3.5 h-3.5" />
              <span className="font-mono tabular-nums">{selectedBug.upvoterIds.length}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              aria-label={pick('Đóng', 'Close', '关闭')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-5">
          {/* Reporter Identity Banner */}
          <div className="flex items-start gap-3.5 pb-4 border-b border-slate-800/80">
            <ReporterAvatar
              name={selectedBug.reporterName}
              avatarUrl={selectedBug.reporterAvatarUrl}
              avatarColor={selectedBug.reporterAvatarColor}
              sizeClass="w-11 h-11"
              textClass="text-sm"
            />
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-white">
                  {selectedBug.reporterName}
                </span>
                <span className="text-xs font-mono text-slate-400 tabular-nums inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {formatDateTime(selectedBug.createdAt)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
                <span>
                  {pick(
                    CATEGORY_META[selectedBug.category].vi,
                    CATEGORY_META[selectedBug.category].en,
                    CATEGORY_META[selectedBug.category].zh
                  )}
                </span>
                <span className="text-slate-600">·</span>
                <span className="inline-flex items-center gap-1">
                  <DeviceMiniIcon envText={selectedBug.environment || selectedBug.reporterDevice} />
                  <span>{selectedBug.environment || selectedBug.reporterDevice || 'Web'}</span>
                </span>
                {selectedBug.appVersion && (
                  <>
                    <span className="text-slate-600">·</span>
                    <span className="font-mono text-slate-300">{selectedBug.appVersion}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Full Title & Message */}
          <div className="space-y-3">
            <h2 className="text-lg sm:text-xl font-bold text-white leading-snug">
              {selectedBug.title}
            </h2>
            <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line">
              {selectedBug.description}
            </p>
          </div>

          {selectedBug.stepsToReproduce && (
            <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-4 space-y-1.5">
              <h4 className="text-xs font-semibold text-slate-400">
                {pick('Các bước tái hiện lỗi', 'Steps to Reproduce', '复现步骤')}
              </h4>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                {selectedBug.stepsToReproduce}
              </p>
            </div>
          )}

          {selectedBug.errorLog && (
            <div className="rounded-xl bg-[#050810] border border-slate-800 p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                <Terminal className="w-3.5 h-3.5 text-amber-400" />
                <span>{pick('Nhật ký lỗi kỹ thuật', 'Diagnostic Log', '错误日志')}</span>
              </div>
              <pre className="text-xs font-mono text-amber-300/90 overflow-x-auto whitespace-pre-wrap break-words">
                {selectedBug.errorLog}
              </pre>
            </div>
          )}

          {selectedBug.screenshotUrl && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-400">
                {pick('Hình ảnh lỗi đính kèm', 'Attached Error Screenshot', '附带错误截图')}
              </h4>
              <button
                type="button"
                onClick={() => onOpenLightbox(selectedBug.screenshotUrl || null)}
                className="group relative rounded-xl overflow-hidden border border-slate-800 hover:border-emerald-500/50 transition-colors cursor-pointer block w-full max-w-md bg-slate-950"
              >
                <img
                  src={selectedBug.screenshotUrl}
                  alt={selectedBug.title}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-72 object-contain"
                />
                <span className="absolute bottom-2 right-2 px-2 py-1 rounded-md bg-slate-950/85 text-[11px] text-slate-200 inline-flex items-center gap-1">
                  <Eye className="w-3 h-3" />
                  {pick('Phóng to ảnh', 'Zoom Image', '查看大图')}
                </span>
              </button>
            </div>
          )}

          {/* OFFICIAL DEV RESPONSE */}
          <div
            className={`rounded-2xl border p-4 space-y-2 ${
              selectedBug.devResponse?.text
                ? 'bg-emerald-950/25 border-emerald-500/35'
                : 'bg-slate-950/50 border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className={`w-4 h-4 ${
                    selectedBug.devResponse?.text ? 'text-emerald-400' : 'text-slate-500'
                  }`}
                />
                <h4 className="text-xs font-bold text-emerald-300">
                  {pick('Phản hồi chính thức từ DEV', 'Official DEV Response', '开发者官方回应')}
                </h4>
              </div>
              {selectedBug.devResponse?.updatedAt && (
                <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                  {formatDateTime(selectedBug.devResponse.updatedAt)}
                </span>
              )}
            </div>

            {selectedBug.devResponse?.text ? (
              <>
                <p className="text-sm text-slate-100 leading-relaxed whitespace-pre-line">
                  {selectedBug.devResponse.text}
                </p>
                <p className="text-xs text-emerald-400/90 font-medium">
                  — {selectedBug.devResponse.responderName}
                </p>
              </>
            ) : (
              <p className="text-xs text-slate-400">
                {pick(
                  'Báo lỗi này đang chờ DEV kiểm tra và phản hồi.',
                  'This report is awaiting developer triage and response.',
                  '该报告正在等待开发者排查并回复。'
                )}
              </p>
            )}
          </div>

          {/* OWNER DELETE ACTION */}
          {!effectiveDevMode && selectedBug.reporterUid === actorUid && (
            <div className="flex justify-end">
              {confirmDeleteId === selectedBug.id ? (
                <div className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onDeleteBug(selectedBug)}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    {pick('Xác nhận xóa báo lỗi này', 'Confirm Delete', '确认删除')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs cursor-pointer"
                  >
                    {pick('Hủy', 'Cancel', '取消')}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(selectedBug.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-medium cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{pick('Xóa báo lỗi của tôi', 'Delete my report', '删除我的反馈')}</span>
                </button>
              )}
            </div>
          )}

          {/* DEV MANAGEMENT PANEL */}
          {effectiveDevMode && (
            <form
              onSubmit={onSaveDevUpdate}
              className="rounded-2xl bg-slate-950/70 border border-emerald-500/30 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-emerald-400" />
                  <h4 className="text-xs font-bold text-white">
                    {realIsDev
                      ? pick('Bảng điều khiển DEV', 'DEV Triage Controls', '开发者管理面板')
                      : pick('Bảng điều khiển DEV (Xem thử cục bộ)', 'DEV Controls (Local Preview)', '开发者面板（本地演示）')}
                  </h4>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onTogglePin(selectedBug)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                      selectedBug.isPinned
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Pin className="w-3 h-3" />
                    <span>{selectedBug.isPinned ? pick('Bỏ ghim', 'Unpin', '取消置顶') : pick('Ghim', 'Pin', '置顶')}</span>
                  </button>

                  {confirmDeleteId === selectedBug.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onDeleteBug(selectedBug)}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        {pick('Xác nhận xóa', 'Confirm', '确认删除')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 text-xs cursor-pointer"
                      >
                        {pick('Hủy', 'Cancel', '取消')}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(selectedBug.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-medium cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{pick('Xóa', 'Delete', '删除')}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    {pick('Trạng thái xử lý', 'Resolution Status', '处理状态')}
                  </label>
                  <select
                    value={devDraftStatus}
                    onChange={(e) => setDevDraftStatus(e.target.value as BugReportStatus)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500/50 cursor-pointer"
                  >
                    {(Object.keys(STATUS_META) as BugReportStatus[]).map((st) => (
                      <option key={st} value={st}>
                        {pick(STATUS_META[st].vi, STATUS_META[st].en, STATUS_META[st].zh)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    {pick('Phiên bản đã sửa (nếu có)', 'Fixed in Version (optional)', '修复版本（可选）')}
                  </label>
                  <input
                    type="text"
                    value={devDraftFixedVersion}
                    onChange={(e) => setDevDraftFixedVersion(e.target.value)}
                    placeholder="v2.6.0"
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-400 mb-1">
                  {pick('Nội dung phản hồi chính thức gửi người dùng', 'Official Developer Reply', '开发者官方回复内容')}
                </label>
                <textarea
                  rows={3}
                  value={devDraftReply}
                  onChange={(e) => setDevDraftReply(e.target.value)}
                  placeholder={pick(
                    'Nhập giải pháp, nguyên nhân hoặc phiên bản dự kiến khắc phục...',
                    'Explain root cause, workaround, or target fix version...',
                    '说明原因、临时解决方案或计划修复版本...'
                  )}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500/50 resize-y"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isSavingDevPanel}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSavingDevPanel ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>{pick('Lưu cập nhật DEV', 'Save DEV Update', '保存更新')}</span>
                </button>
              </div>
            </form>
          )}

          {/* DISCUSSION THREAD */}
          <div className="space-y-3 pt-2 border-t border-slate-800/80">
            <h4 className="text-xs font-bold text-slate-400 flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
              <span>
                {pick('Trao đổi & Bổ sung thông tin', 'Discussion Thread', '讨论交流')} ({selectedBug.comments?.length || 0})
              </span>
            </h4>

            {selectedBug.comments && selectedBug.comments.length > 0 ? (
              <div className="space-y-2.5">
                {selectedBug.comments.map((cmt) => (
                  <div
                    key={cmt.id}
                    className={`rounded-xl border px-3.5 py-2.5 space-y-1.5 ${
                      cmt.authorRole === 'dev'
                        ? 'bg-emerald-950/20 border-emerald-500/30'
                        : 'bg-slate-950/60 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <ReporterAvatar
                          name={cmt.authorName}
                          sizeClass="w-6 h-6"
                          textClass="text-[10px]"
                          avatarColor={cmt.authorRole === 'dev' ? '#059669' : '#334155'}
                        />
                        <span className="font-semibold text-white">{cmt.authorName}</span>
                        {cmt.authorRole === 'dev' && (
                          <span className="text-[10px] font-mono font-bold text-emerald-400">
                            DEV
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                        {formatDateTime(cmt.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-line pl-8">
                      {cmt.text}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                {pick(
                  'Chưa có bình luận nào. Bạn có thể bổ sung thêm bối cảnh thiết bị hoặc cách tái hiện lỗi.',
                  'No comments yet. Add extra context or device details below.',
                  '暂无评论，欢迎补充设备环境或复现信息。'
                )}
              </p>
            )}

            <form onSubmit={onPostComment} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={
                  effectiveDevMode
                    ? pick('Viết phản hồi với tư cách DEV...', 'Reply as DEV...', '以开发者身份回复...')
                    : pick('Bổ sung thêm thông tin hoặc bình luận...', 'Add a comment or extra context...', '添加评论或补充信息...')
                }
                className="flex-1 bg-slate-950 border border-slate-800 focus:border-emerald-500/50 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!commentText.trim() || isPostingComment}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                {isPostingComment ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>{pick('Gửi', 'Send', '发送')}</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
