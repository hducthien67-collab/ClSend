import React from 'react';
import { BugReport } from '../../types';
import { getShortReporterName } from './bugFeedbackUtils';
import { ReporterAvatar } from './BugAvatar';

interface BugChangelogViewProps {
  changelogGroups: [string, BugReport[]][];
  onOpenBugDetail: (bug: BugReport) => void;
  formatDate: (iso: string) => string;
  pick: <T,>(vi: T, en: T, zh?: T) => T;
}

export const BugChangelogView: React.FC<BugChangelogViewProps> = ({
  changelogGroups,
  onOpenBugDetail,
  formatDate,
  pick,
}) => {
  return (
    <div className="w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-white">
            {pick('Nhật ký các lỗi đã được khắc phục', 'Resolved Issues & Fix Changelog', '已修复问题日志')}
          </h2>
          <p className="text-xs text-slate-400">
            {pick(
              'Tổng hợp theo từng phiên bản cập nhật cùng ghi chú xác nhận từ đội ngũ phát triển ClSend.',
              'Grouped by release version with official verification notes from the ClSend team.',
              '按发布版本汇总并附带 ClSend 开发团队的验证说明。'
            )}
          </p>
        </div>
      </div>

      {changelogGroups.length === 0 ? (
        <div className="py-16 text-center text-sm text-slate-500">
          {pick('Chưa có báo lỗi nào được đánh dấu Đã sửa.', 'No resolved issues recorded yet.', '暂无已修复记录。')}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {changelogGroups.map(([version, items]) => (
            <section key={version} className="space-y-3 bg-[#101624] border border-slate-800/90 rounded-2xl p-4 sm:p-5">
              <div className="flex items-center gap-2.5">
                <span className="font-mono font-bold text-sm text-emerald-400">{version}</span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="text-xs text-slate-400 tabular-nums">
                  {items.length} {pick('lỗi đã sửa', 'fixed issues', '项已修复')}
                </span>
              </div>

              <div className="divide-y divide-slate-800/80 border border-slate-800/80 rounded-xl bg-[#0a0f1a] overflow-hidden">
                {items.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => onOpenBugDetail(item)}
                    className="p-3.5 hover:bg-slate-900/80 transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <ReporterAvatar
                          name={item.reporterName}
                          avatarUrl={item.reporterAvatarUrl}
                          avatarColor={item.reporterAvatarColor}
                          sizeClass="w-5 h-5"
                          textClass="text-[10px]"
                        />
                        <span className="text-slate-300 font-medium truncate">
                          {getShortReporterName(item.reporterName)}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span className="font-mono text-slate-400">{item.code}</span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                        {formatDate(item.updatedAt)}
                      </span>
                    </div>

                    <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                    {item.devResponse?.text && (
                      <p className="text-xs text-slate-400 leading-relaxed">
                        <strong className="text-emerald-400 font-semibold">DEV:</strong>{' '}
                        {item.devResponse.text}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
