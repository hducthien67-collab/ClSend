import React, { useState, useMemo } from 'react';
import {
  Scale,
  ArrowLeft,
  Search,
  ShieldCheck,
  AlertTriangle,
  Copy,
  Check,
  FileText,
  ExternalLink,
  ChevronDown,
} from 'lucide-react';
import {
  OFFICIAL_TERMS_OF_SERVICE,
  OFFICIAL_TERMS_OF_SERVICE_EN,
  OFFICIAL_TERMS_OF_SERVICE_ZH,
  MainArticle,
  SubClause,
} from '../data/officialTerms';
import { CloudSendLogo } from './CloudSendLogo';
import { SilkFabricBackground } from './SilkFabricBackground';
import { useLanguage, pickLang } from '../context/LanguageContext';

interface TermsOfServicePageProps {
  onBack: () => void;
  backLabel?: string;
}

export const TermsOfServicePage: React.FC<TermsOfServicePageProps> = ({
  onBack,
  backLabel,
}) => {
  const { currentLang, setLanguage } = useLanguage();
  const isZh = currentLang === 'zh-CN' || currentLang === 'zh-TW';
  const pick = <T,>(vi: T, en: T, zh?: T): T => pickLang(currentLang, vi, en, zh);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [copiedClauseId, setCopiedClauseId] = useState<string | null>(null);
  const [showMobilePrivacy, setShowMobilePrivacy] = useState(false);
  const [expandedClauseIds, setExpandedClauseIds] = useState<Record<string, boolean>>({});

  const activeTermsData = useMemo(() => {
    if (currentLang === 'vi') return OFFICIAL_TERMS_OF_SERVICE;
    if (currentLang === 'zh-CN') return OFFICIAL_TERMS_OF_SERVICE_ZH;
    if (currentLang === 'en') return OFFICIAL_TERMS_OF_SERVICE_EN;
    return OFFICIAL_TERMS_OF_SERVICE_EN.map((enArt, i) => {
      const viArt = OFFICIAL_TERMS_OF_SERVICE[i] || enArt;
      const zhArt = OFFICIAL_TERMS_OF_SERVICE_ZH[i] || enArt;
      return {
        ...enArt,
        articleNumber: pickLang(currentLang, viArt.articleNumber, enArt.articleNumber, zhArt.articleNumber),
        title: pickLang(currentLang, viArt.title, enArt.title, zhArt.title),
        categoryLabel: pickLang(currentLang, viArt.categoryLabel, enArt.categoryLabel, zhArt.categoryLabel),
        summary: pickLang(currentLang, viArt.summary, enArt.summary, zhArt.summary),
        subClauses: enArt.subClauses.map((enClause, j) => {
          const viClause = viArt.subClauses[j] || enClause;
          const zhClause = zhArt.subClauses[j] || enClause;
          return {
            ...enClause,
            title: pickLang(currentLang, viClause.title, enClause.title, zhClause.title),
            description: pickLang(currentLang, viClause.description, enClause.description, zhClause.description),
            severityLabel: pickLang(currentLang, viClause.severityLabel, enClause.severityLabel, zhClause.severityLabel),
            penalty: pickLang(currentLang, viClause.penalty, enClause.penalty, zhClause.penalty),
            examples: enClause.examples.map((ex, k) =>
              pickLang(currentLang, viClause.examples[k] ?? ex, ex, zhClause.examples[k] ?? ex)
            ),
          };
        }),
      };
    });
  }, [currentLang]);

  const filteredArticles = useMemo(() => {
    return activeTermsData
      .map((article) => {
        const categoryMatch =
          selectedCategory === 'all' ||
          article.category === selectedCategory ||
          article.id === selectedCategory;
        if (!categoryMatch) return null;

        if (!searchQuery.trim()) return article;

        const q = searchQuery.toLowerCase().trim();
        const articleMatches =
          article.title.toLowerCase().includes(q) ||
          article.summary.toLowerCase().includes(q) ||
          article.articleNumber.toLowerCase().includes(q);

        const matchingClauses = article.subClauses.filter((clause) => {
          return (
            clause.clauseNumber.toLowerCase().includes(q) ||
            clause.title.toLowerCase().includes(q) ||
            clause.description.toLowerCase().includes(q) ||
            clause.penalty.toLowerCase().includes(q) ||
            clause.examples.some((ex) => ex.toLowerCase().includes(q))
          );
        });

        if (articleMatches) return article;
        if (matchingClauses.length > 0) {
          return {
            ...article,
            subClauses: matchingClauses,
          };
        }
        return null;
      })
      .filter(Boolean) as MainArticle[];
  }, [searchQuery, selectedCategory, activeTermsData]);

  const totalClauses = useMemo(() => {
    return activeTermsData.reduce((acc, curr) => acc + curr.subClauses.length, 0);
  }, [activeTermsData]);

  const handleCopyCitation = (clause: SubClause, article: MainArticle) => {
    const citation = pick(
      '[Trích dẫn ClSend: {article} - Khoản {clause}: {title}]\nNội dung: {desc}\nChế tài: {penalty}\nNguồn chính thức: {origin}/?page=rules#clause-{id}',
      '[ClSend Citation: {article} - Clause {clause}: {title}]\nContent: {desc}\nPenalty: {penalty}\nOfficial Source: {origin}/?page=rules#clause-{id}',
      '[ClSend 条款引用: {article} - 第 {clause} 款: {title}]\n内容：{desc}\n处罚：{penalty}\n官方来源：{origin}/?page=rules#clause-{id}'
    )
      .replace('{article}', article.articleNumber)
      .replace('{clause}', clause.clauseNumber)
      .replace('{title}', clause.title)
      .replace('{desc}', clause.description)
      .replace('{penalty}', clause.penalty)
      .replace('{origin}', window.location.origin)
      .replace('{id}', clause.id);

    navigator.clipboard.writeText(citation);
    setCopiedClauseId(clause.id);
    setTimeout(() => setCopiedClauseId(null), 2500);
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const getSeverityTextStyle = (severity: string) => {
    switch (severity) {
      case 'critical':
        return 'text-rose-400';
      case 'high':
        return 'text-orange-400';
      case 'medium':
        return 'text-amber-300';
      default:
        return 'text-emerald-400';
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#080c14] text-slate-100 flex flex-col font-sans selection:bg-emerald-500/30 selection:text-emerald-200 relative overflow-x-hidden">
      <SilkFabricBackground
        className="fixed inset-0 pointer-events-none -z-10"
        intensity="subtle"
        showParticles={false}
        showGrid={false}
      />

      {/* Top Bar Contract */}
      <header className="sticky top-0 z-40 w-full bg-[#0b101b]/98 md:bg-[#0b101b]/95 md:backdrop-blur-md border-b border-slate-800/80">
        <div className="max-w-6xl mx-auto px-3 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-8">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-800 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4 text-emerald-400" />
              <span className="sm:hidden">{pick('Quay lại', 'Back', '返回')}</span>
              <span className="hidden sm:inline truncate max-w-[200px]">
                {backLabel || pick('Quay lại ứng dụng', 'Back to App', '返回应用')}
              </span>
            </button>

            <div className="hidden sm:flex items-center gap-2.5 pl-3 border-l border-slate-800 min-w-0">
              <CloudSendLogo className="w-6 h-6 shrink-0" size={24} />
              <span className="font-bold text-white text-sm whitespace-nowrap">
                {pick('Nội Quy & Pháp Lý ClSend', 'ClSend Legal & Rules', 'ClSend 条款与隐私')}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">

            <div
              translate="no"
              className="notranslate flex items-center rounded-xl bg-slate-900 border border-slate-800 p-0.5"
            >
              <button
                type="button"
                onClick={() => setLanguage('vi')}
                className={`min-h-[32px] px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  currentLang === 'vi'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="Tiếng Việt"
              >
                <span className="sm:hidden">VI</span>
                <span className="hidden sm:inline">Tiếng Việt</span>
              </button>
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`min-h-[32px] px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  currentLang === 'en'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="English"
              >
                <span className="sm:hidden">EN</span>
                <span className="hidden sm:inline">English</span>
              </button>
              <button
                type="button"
                onClick={() => setLanguage('zh-CN')}
                className={`min-h-[32px] px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  isZh
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="中文"
              >
                <span>中文</span>
              </button>
            </div>

            <span className="hidden md:inline text-xs font-mono text-slate-400 whitespace-nowrap tabular-nums">
              {pick('Ban hành 2026', 'Issued 2026', '2026 版')}
            </span>
          </div>
        </div>
      </header>

      {/* Editorial Hero */}
      <div className="w-full max-w-6xl mx-auto px-3 sm:px-8 pt-4 sm:pt-10 pb-3 sm:pb-4">
        <div className="p-4 sm:p-8 lg:p-10 rounded-2xl bg-[#0e1422] border border-slate-800/90 space-y-3 sm:space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-400">
            <Scale className="w-4 h-4 shrink-0" />
            <span>
              {pick(
                'Quy chuẩn cộng đồng & Bảo mật ClSend',
                'Official ClSend Legal & Community Standards',
                'ClSend 官方法律与社区安全标准'
              )}
            </span>
          </div>

          <h1
            className="text-xl sm:text-3xl lg:text-4xl font-extrabold text-white tracking-tight leading-tight max-w-3xl"
            style={{ textWrap: 'balance' }}
          >
            {pick(
              'Nội Quy, Điều Khoản & An Toàn Dữ Liệu',
              'ClSend Rules, Terms & Data Safety Policy',
              'ClSend 社区规范、服务条款与数据安全政策'
            )}
          </h1>

          <p className="hidden sm:block text-sm text-slate-300 leading-relaxed max-w-3xl">
            {pick(
              'Bộ quy định áp dụng thống nhất cho mọi hoạt động truyền tệp P2P & Cloud Relay, phòng trò chuyện và Kho Cloud Drive trên hệ sinh thái ClSend.',
              'These regulations apply consistently across all P2P & Cloud Relay file transfers, chat rooms, and Cloud Drive storage on ClSend.',
              '本规范统一适用于 ClSend 生态下的 P2P/中继文件传输、在线聊天室以及个人云盘存储服务。'
            )}
          </p>

          {/* Unboxed Editorial Metrics */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400 font-medium tabular-nums">
            <span className="text-slate-200 font-semibold">
              {activeTermsData.length} {pick('Điều khoản', 'Articles', '条款')}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-200 font-semibold">
              {totalClauses} {pick('Khoản luật', 'Clauses', '细则')}
            </span>
            <span aria-hidden="true">·</span>
            <span>{pick('Kháng cáo 48h', '48h Appeal', '48h 申诉')}</span>
          </div>

          {/* Anchor Jump Buttons */}
          <div className="pt-1 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => scrollToSection('privacy-policy')}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{pick('Chính Sách Bảo Mật', 'Privacy Policy', '隐私政策')}</span>
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('terms-rules')}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-4 h-4 text-emerald-400" />
              <span>{pick('Danh Sách Nội Quy', 'Terms & Rules', '完整条款')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-8 py-3 sm:py-6 space-y-4 sm:space-y-6">
        {/* Privacy Policy & Google API Compliance (collapsible on mobile for faster browsing) */}
        <section
          id="privacy-policy"
          className="rounded-2xl bg-[#0d1320] border border-slate-800/90 overflow-hidden"
        >
          <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                <ShieldCheck className="w-4 h-4" />
                <span>{pick('Chính Sách Bảo Mật Chính Thức', 'Official Privacy Policy', '官方隐私政策')}</span>
              </div>
              <h2 className="text-base sm:text-xl font-bold text-white tracking-tight">
                {pick(
                  'Thu Thập, Sử Dụng & Bảo Vệ Dữ Liệu',
                  'Data Collection, Usage & Protection',
                  '用户数据收集、使用与保护'
                )}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400">
                {pick(
                  'Cập nhật 2026 · Tuân thủ Google API Limited Use',
                  'Updated 2026 · Google API Limited Use Compliant',
                  '2026 年更新 · 遵守 Google API Limited Use'
                )}
              </p>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-center">
              <button
                type="button"
                onClick={() => setShowMobilePrivacy((v) => !v)}
                className="sm:hidden min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                <span>{showMobilePrivacy ? pick('Thu gọn', 'Collapse', '收起') : pick('Xem 4 mục chi tiết', 'View 4 sections', '查看 4 项详情')}</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showMobilePrivacy ? 'rotate-180' : ''}`} />
              </button>

              <a
                href="/privacy.html"
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-emerald-300 shrink-0 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="sm:hidden">Privacy</span>
                <span className="hidden sm:inline">{pick('Trang Privacy HTML', 'Standalone Privacy HTML', '独立隐私页面')}</span>
              </a>
            </div>
          </div>

          <div className={`${showMobilePrivacy ? 'grid' : 'hidden sm:grid'} p-4 sm:p-6 grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4 text-xs sm:text-sm text-slate-300 leading-relaxed`}>
            <div className="p-4 sm:p-5 rounded-xl bg-[#090d16] border border-slate-800/80 space-y-2.5">
              <h3 className="font-bold text-white text-sm sm:text-base">
                {pick('01. Dữ liệu chúng tôi thu thập', '01. Information We Collect', '01. 我们收集的信息')}
              </h3>
              <ul className="space-y-2 text-xs text-slate-300 list-disc pl-4">
                <li>
                  <strong className="text-emerald-300">
                    {pick('Tài khoản Google (Google Sign-In): ', 'Google Account Data: ', 'Google 账号数据：')}
                  </strong>
                  {pick(
                    'Chỉ lấy tên hiển thị, địa chỉ email, ảnh đại diện và mã định danh UID khi bạn chọn đăng nhập bằng Google.',
                    'Collects only display name, email address, avatar URL, and unique UID when signing in with Google.',
                    '仅收集显示名称、电子邮箱、头像 URL 与唯一用户 UID。'
                  )}
                </li>
                <li>
                  <strong className="text-emerald-300">
                    {pick('Tệp tin & tin nhắn chủ động gửi: ', 'User-Provided Content & Files: ', '用户主动发送的内容：')}
                  </strong>
                  {pick(
                    'Tin nhắn chat, ảnh, video và tệp bạn tải lên để truyền P2P/Relay hoặc lưu trên Cloud Drive cá nhân.',
                    'Chat messages, media, and files you explicitly upload for transfer or personal Cloud Drive.',
                    '您主动上传用于传输或个人云盘保存的消息与文件。'
                  )}
                </li>
                <li>
                  <strong className="text-emerald-300">
                    {pick('Thông tin thiết bị nhận diện: ', 'Device Metadata: ', '设备识别信息：')}
                  </strong>
                  {pick(
                    'Tên thiết bị, trạng thái trực tuyến và ngôn ngữ hiển thị để ghép nối gửi nhận.',
                    'Device display name, online status, and language preference solely to pair your devices.',
                    '设备名称、在线状态与语言偏好，仅用于设备配对。'
                  )}
                </li>
              </ul>
            </div>

            <div className="p-4 sm:p-5 rounded-xl bg-[#090d16] border border-slate-800/80 space-y-2.5">
              <h3 className="font-bold text-white text-sm sm:text-base">
                {pick('02. Mục đích sử dụng dữ liệu', '02. How We Use Collected Data', '02. 数据使用目的')}
              </h3>
              <ul className="space-y-2 text-xs text-slate-300 list-disc pl-4">
                <li>
                  {pick(
                    'Xác thực phiên đăng nhập an toàn và hiển thị hồ sơ đúng thiết bị trong phòng chat hoặc phiên truyền tệp.',
                    'Authenticate secure login sessions and display your profile accurately in chats or file transfers.',
                    '验证安全登录会话并在聊天室或文件传输中展示资料。'
                  )}
                </li>
                <li>
                  {pick(
                    'Đồng bộ tức thì tệp truyền, danh sách bạn bè và Kho Cloud Drive giữa các thiết bị của bạn.',
                    'Synchronize file transfers, friend connections, and Cloud Drive storage across your devices.',
                    '在您的各设备间实时同步文件传输、好友与个人云盘。'
                  )}
                </li>
                <li>
                  {pick(
                    'Ngăn chặn spam, mã độc và xử lý vi phạm theo bộ nội quy cộng đồng.',
                    'Prevent spam, malware distribution, and violations in line with community safety rules.',
                    '防范垃圾信息、恶意软件及违规行为，维护社区安全。'
                  )}
                </li>
              </ul>
            </div>

            <div className="p-4 sm:p-5 rounded-xl bg-[#090d16] border border-slate-800/80 space-y-2.5">
              <h3 className="font-bold text-white text-sm sm:text-base">
                {pick('03. Chia sẻ dữ liệu & Google API Limited Use', '03. Data Sharing & Google API Compliance', '03. 数据共享与 Google API 合规')}
              </h3>
              <p className="text-xs text-slate-300">
                {pick(
                  'ClSend không bán, cho thuê hay chia sẻ dữ liệu cá nhân hoặc dữ liệu Google của bạn cho bên quảng cáo thứ ba.',
                  'ClSend never sells, rents, or shares your personal or Google account data with third-party advertisers or brokers.',
                  'ClSend 绝不向任何第三方广告商出售、出租或共享您的个人或 Google 账号数据。'
                )}
              </p>
              <p className="text-xs text-emerald-200/90 bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3">
                {pick(
                  'Việc sử dụng dữ liệu nhận từ Google API tuân thủ đầy đủ Chính sách Dữ liệu Người dùng Google API (bao gồm Limited Use).',
                  "Use of information received from Google APIs strictly adheres to Google API Services User Data Policy, including Limited Use requirements.",
                  '来自 Google API 的信息使用严格遵守《Google API 服务用户数据政策》（含 Limited Use 条款）。'
                )}
              </p>
            </div>

            <div className="p-4 sm:p-5 rounded-xl bg-[#090d16] border border-slate-800/80 space-y-2.5">
              <h3 className="font-bold text-white text-sm sm:text-base">
                {pick('04. Lưu trữ & Quyền Xóa Dữ Liệu', '04. Storage, Retention & Deletion Rights', '04. 存储与删除权利')}
              </h3>
              <ul className="space-y-2 text-xs text-slate-300 list-disc pl-4">
                <li>
                  {pick(
                    'Mọi kết nối đều mã hóa qua HTTPS/TLS trên hạ tầng Google Cloud / Firebase Firestore.',
                    'All traffic is encrypted via HTTPS/TLS on Google Cloud / Firebase infrastructure.',
                    '所有传输均通过 HTTPS/TLS 加密并托管于 Google Cloud / Firebase 基础设施。'
                  )}
                </li>
                <li>
                  {pick(
                    'Dữ liệu truyền tạm (Relay) tự động hết hạn và được dọn sạch sau khi hoàn tất hoặc quá hạn.',
                    'Transient Relay file transfers expire automatically after completion or timeout.',
                    '临时中继传输文件在完成后或超时会自动清理。'
                  )}
                </li>
                <li>
                  {pick(
                    'Bạn có thể tự xóa tệp/tin nhắn bất cứ lúc nào hoặc gửi yêu cầu xóa toàn bộ dữ liệu tới support@clsend.app (xử lý trong 24–48h).',
                    'Delete messages or Cloud Drive files anytime, or request full account deletion via support@clsend.app (processed within 24–48h).',
                    '随时可自行删除消息/文件，或发送邮件至 support@clsend.app 申请删除全部账号数据（24–48 小时处理）。'
                  )}
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Search & Article Category Filter */}
        <div id="terms-rules" className="p-3.5 sm:p-4 rounded-2xl bg-[#0e1422] border border-slate-800/90 space-y-2.5 sm:space-y-3">
          <div className="relative w-full">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={pick(
                'Tìm từ khóa: 1.1, mã độc, cloud, khiếu nại...',
                'Search: 1.1, malware, cloud, appeal...',
                '搜索：1.1、病毒、云盘、申诉...'
              )}
              className="w-full min-h-[40px] pl-10 pr-16 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-500 text-xs sm:text-sm focus:outline-none focus:border-emerald-500/60 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-white px-2 py-1 rounded-lg bg-slate-800 cursor-pointer"
              >
                {pick('Xóa', 'Clear', '清除')}
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar text-xs">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`min-h-[34px] px-3 py-1 rounded-xl font-semibold transition-colors shrink-0 cursor-pointer whitespace-nowrap ${
                selectedCategory === 'all'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-[#090d16] hover:bg-slate-800 text-slate-300 border border-slate-800'
              }`}
            >
              {pick('Tất cả', 'All', '全部')}
            </button>
            {activeTermsData.map((art) => (
              <button
                key={art.id}
                type="button"
                onClick={() => setSelectedCategory(art.category)}
                className={`min-h-[34px] px-3 py-1 rounded-xl font-semibold transition-colors shrink-0 cursor-pointer whitespace-nowrap ${
                  selectedCategory === art.category
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-[#090d16] hover:bg-slate-800 text-slate-300 border border-slate-800'
                }`}
              >
                <span className="sm:hidden">{art.articleNumber}</span>
                <span className="hidden sm:inline">{art.articleNumber} · {art.categoryLabel}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Articles & SubClauses */}
        <div className="space-y-4 sm:space-y-6">
          {filteredArticles.length === 0 ? (
            <div className="p-8 sm:p-10 text-center bg-[#0e1422] border border-slate-800 rounded-2xl space-y-3">
              <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" />
              <h3 className="text-base font-bold text-white">
                {pick('Không tìm thấy điều khoản phù hợp', 'No matching terms found', '未找到匹配的条款')}
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {pick(
                  'Thử tìm với từ khóa khác như "xúc phạm", "mã độc", "cloud", "1.1" hoặc chọn tab "Tất cả".',
                  'Try searching with keywords like "abuse", "malware", "cloud", "1.1" or select "All".',
                  '请尝试搜索“侮辱”、“病毒”、“云盘”、“1.1”等关键词，或选择“全部”。'
                )}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer"
              >
                {pick('Xem lại toàn bộ điều khoản', 'View all terms', '查看全部条款')}
              </button>
            </div>
          ) : (
            filteredArticles.map((article) => (
              <div
                key={article.id}
                id={`article-${article.id}`}
                className="rounded-2xl bg-[#0e1422] border border-slate-800/90 overflow-hidden"
              >
                {/* Article Header */}
                <div className="px-4 sm:px-6 py-3.5 sm:py-5 border-b border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-bold text-emerald-400">{article.articleNumber}</span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="font-medium text-slate-400">{article.categoryLabel}</span>
                    </div>
                    <h2 className="text-base sm:text-xl font-bold text-white tracking-tight">
                      {article.title}
                    </h2>
                    <p className="text-xs text-slate-400 leading-relaxed">{article.summary}</p>
                  </div>

                  <span className="text-xs font-mono text-slate-400 tabular-nums self-start sm:self-center shrink-0">
                    {article.subClauses.length} {pick('Khoản', 'Clauses', '细则')}
                  </span>
                </div>

                {/* SubClauses */}
                <div className="p-3 sm:p-6 space-y-3 sm:space-y-4">
                  {article.subClauses.map((clause) => {
                    const isExamplesOpen = Boolean(expandedClauseIds[clause.id]);
                    return (
                      <div
                        key={clause.id}
                        id={`clause-${clause.id}`}
                        className="p-3 sm:p-5 rounded-xl bg-[#090d16] border border-slate-800/80 hover:border-slate-700 transition-colors space-y-2 sm:space-y-3"
                      >
                        <div className="flex items-start sm:items-center justify-between gap-2 pb-2 border-b border-slate-800/70">
                          <div className="flex items-baseline gap-1.5 sm:gap-2 flex-wrap min-w-0">
                            <span className="font-mono font-bold text-xs text-emerald-400 tabular-nums shrink-0">
                              {`${pick('Khoản', 'Clause', '第')} ${clause.clauseNumber}`}
                            </span>
                            <span className="text-slate-600" aria-hidden="true">·</span>
                            <span className={`sm:hidden text-[11px] font-semibold shrink-0 ${getSeverityTextStyle(clause.severity)}`}>
                              {clause.severityLabel}
                            </span>
                            <h3 className="w-full sm:w-auto font-bold text-white text-xs sm:text-base leading-snug">
                              {clause.title}
                            </h3>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className={`hidden sm:inline text-xs font-semibold ${getSeverityTextStyle(clause.severity)}`}>
                              {clause.severityLabel}
                            </span>

                            <button
                              type="button"
                              onClick={() => handleCopyCitation(clause, article)}
                              title={pick('Sao chép trích dẫn điều khoản này', 'Copy this clause citation', '复制此条款引用')}
                              className="min-h-[32px] sm:min-h-[34px] inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-emerald-300 text-xs font-medium transition-colors border border-slate-800 cursor-pointer whitespace-nowrap"
                            >
                              {copiedClauseId === clause.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  <span className="hidden sm:inline text-emerald-400">{pick('Đã chép', 'Copied', '已复制')}</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span className="hidden sm:inline">{pick('Trích dẫn', 'Cite', '引用')}</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{clause.description}</p>

                        {/* Mobile compact penalty + collapsible examples */}
                        <div className="sm:hidden flex items-center justify-between gap-2 pt-0.5 text-[11px]">
                          <span className="text-rose-300/90 font-medium truncate">
                            {pick('Xử lý:', 'Penalty:', '处理:')} {clause.penalty}
                          </span>
                          {clause.examples && clause.examples.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedClauseIds((prev) => ({
                                  ...prev,
                                  [clause.id]: !prev[clause.id],
                                }))
                              }
                              className="text-emerald-400 hover:underline font-medium shrink-0 cursor-pointer"
                            >
                              {isExamplesOpen
                                ? pick('Ẩn ví dụ', 'Hide', '收起')
                                : pick('Xem ví dụ', 'Examples', '示例')}
                            </button>
                          )}
                        </div>

                        {clause.examples && clause.examples.length > 0 && (
                          <div className={`${isExamplesOpen ? 'block' : 'hidden sm:block'} space-y-1.5 pt-1`}>
                            <p className="text-xs font-semibold text-slate-300">
                              {pick('Hành vi bị nghiêm cấm cụ thể:', 'Specifically prohibited actions:', '具体禁止行为：')}
                            </p>
                            <ul className="space-y-1 text-xs text-slate-400 pl-1">
                              {clause.examples.map((ex, idx) => (
                                <li key={idx} className="flex items-start gap-2">
                                  <span className="text-rose-400 font-bold shrink-0">•</span>
                                  <span>{ex}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div className="hidden sm:flex p-3 rounded-xl bg-[#0d1320] border border-slate-800/80 items-start gap-2.5 text-xs">
                          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                          <div className="leading-relaxed">
                            <strong className="text-amber-300">
                              {pick('Biện pháp chế tài kỹ thuật: ', 'Technical sanction: ', '技术处罚措施：')}
                            </strong>
                            <span className="text-slate-300">{clause.penalty}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Appeal and Support */}
        <div className="p-6 sm:p-8 rounded-2xl bg-[#0e1422] border border-slate-800/90 text-center space-y-3.5">
          <h3 className="text-base sm:text-lg font-bold text-white flex items-center justify-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <span>
              {pick(
                'Kênh Hỗ Trợ Pháp Lý & Tiếp Nhận Kháng Cáo Chính Thức',
                'Official Legal Support & Appeal Channel',
                '官方法律支持与申诉受理通道'
              )}
            </span>
          </h3>
          <p className="text-xs sm:text-sm text-slate-400 max-w-xl mx-auto leading-relaxed">
            {pick(
              'Nếu bạn phát hiện nội dung độc hại hoặc tài khoản bị kiểm duyệt nhầm lẫn, vui lòng liên hệ trực tiếp Ban Quản Trị qua kênh chính thức.',
              'If you detect harmful content or believe your account was restricted in error, please contact our team directly.',
              '如发现违规有害内容或账号被误判限制，请通过官方渠道直接联系管理团队。'
            )}
          </p>
          <div className="inline-flex flex-wrap items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#090d16] border border-slate-800 text-xs font-mono text-emerald-400">
            <span>{pick('Kênh Hỗ Trợ & Khiếu Nại:', 'Support & Appeals:', '支持与申诉邮箱：')}</span>
            <strong className="text-white">support@clsend.app</strong>
          </div>
          <p className="text-xs text-slate-500">
            {pick(
              'Thời hạn xử lý và phản hồi kết quả xem xét: Trong vòng 24–48 giờ làm việc.',
              'Review and response timeframe: Within 24–48 business hours.',
              '审核处理与反馈时效：24–48 个工作小时内回复。'
            )}
          </p>
        </div>
      </main>

      <footer className="w-full py-6 px-4 text-center text-xs text-slate-500 border-t border-slate-900 bg-[#070a12]">
        <p>
          {pick(
            '© 2012 - 2026 ClSend P2P Cloud Suite · Văn bản Điều khoản & Quy tắc An toàn có hiệu lực từ ngày 01/01/2026.',
            '© 2012 - 2026 ClSend P2P Cloud Suite · Terms of Service & Safety Regulations effective January 1, 2026.',
            '© 2012 - 2026 ClSend P2P Cloud Suite · 服务条款与安全规范自 2026 年 1 月 1 日起生效。'
          )}
        </p>
      </footer>
    </div>
  );
};
