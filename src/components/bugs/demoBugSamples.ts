import { BugReport } from '../../types';
import { LanguageCode, pickLang } from '../../context/LanguageContext';

export function getDemoBugReports(lang: LanguageCode): BugReport[] {
  const pick = <T,>(vi: T, en: T, zh: T): T => pickLang(lang, vi, en, zh);
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString();

  return [
    {
      id: 'demo_bug_105',
      code: 'BUG-105',
      title: pick(
        'Upload video 4K trên Safari iPhone đứng ở 99% khi gửi qua Cloud Relay',
        '4K video upload stalls at 99% on iPhone Safari over Cloud Relay',
        'iPhone Safari 通过云中继上传 4K 视频在 99% 时停滞'
      ),
      description: pick(
        'Khi chọn video quay 4K dung lượng khoảng 420MB từ Thư viện ảnh iOS để gửi sang máy tính, thanh tiến trình chạy tới 99% rồi dừng khá lâu mới báo hoàn tất.',
        'When selecting a ~420MB 4K video from iOS Photos to send to PC, the progress bar reaches 99% and pauses before completing.',
        '从 iOS 相册选择约 420MB 的 4K 视频发送到电脑时，进度条达到 99% 后会卡顿较长时间才完成。'
      ),
      stepsToReproduce: pick(
        '1. Mở tab Gửi trên Safari iOS\n2. Chọn video 4K > 300MB\n3. Gửi qua chế độ Cloud Relay và quan sát ở 99%',
        '1. Open Send tab on iOS Safari\n2. Pick a 4K video > 300MB\n3. Send via Cloud Relay and watch at 99%',
        '1. 在 iOS Safari 打开发送页\n2. 选择大于 300MB 的 4K 视频\n3. 使用云中继发送并观察 99% 阶段'
      ),
      category: 'transfer',
      severity: 'high',
      status: 'in_progress',
      reporterUid: 'demo_user_minhanh',
      reporterName: 'Nguyễn Minh Anh',
      reporterAvatarColor: '#0ea5e9',
      reporterDevice: 'iPhone 15 Pro · Safari iOS 18',
      environment: 'Safari · iOS · Mobile',
      appVersion: 'v2.5.5',
      errorLog: 'RelayChunkAckTimeout: finalizing stream segment #48 (408)',
      upvoterIds: ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7', 'u8', 'u9', 'u10', 'u11', 'u12'],
      isPinned: true,
      fixedVersion: 'v2.6.0-rc1',
      devResponse: {
        text: pick(
          'DEV đã xác nhận nguyên nhân do Safari giới hạn buffer kết thúc phiên chunk cuối. Bản cập nhật v2.6.0-rc1 đang tối ưu bước flush metadata để hoàn tất tức thì ở 100%.',
          'Confirmed Safari buffers the final chunk flush. v2.6.0-rc1 optimizes stream finalization to complete immediately at 100%.',
          '已确认是 Safari 末段缓冲刷写问题。v2.6.0-rc1 已优化流结束确认逻辑。'
        ),
        responderName: 'Hoàng Đức Thiện (DEV)',
        updatedAt: hoursAgo(2),
      },
      comments: [
        {
          id: 'demo_cmt_1',
          authorId: 'demo_user_khanh',
          authorName: 'Trần Bảo Khánh',
          authorRole: 'user',
          text: pick(
            'Mình cũng bị y hệt trên iPhone 14 khi gửi file MP4 380MB, đợi thêm ~15 giây là xong.',
            'Same on iPhone 14 with a 380MB MP4 file; waiting ~15s finishes it.',
            '我的 iPhone 14 发 380MB 视频也会这样，等十几秒后完成。'
          ),
          createdAt: hoursAgo(4),
        },
        {
          id: 'demo_cmt_2',
          authorId: 'dev_thien',
          authorName: 'Hoàng Đức Thiện',
          authorRole: 'dev',
          text: pick(
            'Cảm ơn hai bạn! Đã đưa bản sửa vào nhánh thử nghiệm và cập nhật tiến độ trực tiếp tại đây.',
            'Thanks both! Fix is in staging and will roll out shortly.',
            '感谢反馈！修复补丁已进入测试分支。'
          ),
          createdAt: hoursAgo(2),
        },
      ],
      createdAt: hoursAgo(6),
      updatedAt: hoursAgo(2),
      isDemoSeed: true,
    },
    {
      id: 'demo_bug_104',
      code: 'BUG-104',
      title: pick(
        'Bàn phím ảo điện thoại Android che mất thanh nhập tin nhắn khi xoay ngang',
        'Android soft keyboard covers chat input bar in landscape mode',
        'Android 手机横屏时虚拟键盘遮挡聊天输入框'
      ),
      description: pick(
        'Khi mở phòng chat trên màn hình điện thoại xoay ngang và chạm vào ô nhập tin nhắn, bàn phím hiện lên làm phần khung nhập bị khuất nhẹ.',
        'In landscape view on mobile chat, tapping the composer brings up the keyboard and slightly overlaps the input bar.',
        '在手机横屏状态下点击聊天输入框，弹出键盘后会轻微遮挡输入栏。'
      ),
      category: 'ui',
      severity: 'medium',
      status: 'investigating',
      reporterUid: 'demo_user_tuan',
      reporterName: 'Lê Quốc Tuấn',
      reporterAvatarColor: '#8b5cf6',
      reporterDevice: 'Galaxy S24 · Chrome Android',
      environment: 'Chrome · Android · Mobile',
      appVersion: 'v2.5.5',
      upvoterIds: ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7'],
      isPinned: false,
      devResponse: null,
      comments: [],
      createdAt: hoursAgo(14),
      updatedAt: hoursAgo(12),
      isDemoSeed: true,
    },
    {
      id: 'demo_bug_103',
      code: 'BUG-103',
      title: pick(
        'Quét mã QR Đăng nhập nhanh phản hồi hơi chậm trong phòng thiếu sáng',
        'Quick Sign-In QR scanner takes longer to focus in dim lighting',
        '暗光环境下快速登录二维码扫描对焦偏慢'
      ),
      description: pick(
        'Đề xuất thêm nút bật đèn flash nhỏ hoặc tự tăng tương phản khung ngắm khi quét mã QR đăng nhập trên điện thoại.',
        'Suggest adding a quick flashlight toggle or contrast boost inside the mobile QR login scanner.',
        '建议在手机扫码登录界面增加闪光灯开关以提升暗光识别率。'
      ),
      category: 'other',
      severity: 'low',
      status: 'open',
      reporterUid: 'demo_user_linh',
      reporterName: 'Phạm Thùy Linh',
      reporterAvatarColor: '#f59e0b',
      reporterDevice: 'Pixel 8 · Android PWA',
      environment: 'Chrome PWA · Android · Mobile',
      appVersion: 'v2.5.5',
      upvoterIds: ['u1', 'u2', 'u3', 'u4', 'u5'],
      isPinned: false,
      devResponse: null,
      comments: [],
      createdAt: hoursAgo(22),
      updatedAt: hoursAgo(22),
      isDemoSeed: true,
    },
    {
      id: 'demo_bug_102',
      code: 'BUG-102',
      title: pick(
        'Tên tệp tiếng Việt có dấu bị cắt ký tự khi tải từ Kho Cloud Drive',
        'Vietnamese accented filenames get truncated when downloading from Cloud Drive',
        '从云盘下载带重音符号的文件名时出现截断'
      ),
      description: pick(
        'File tên "Báo cáo tổng kết quý IV.pdf" khi nhấn tải về bị đổi thành ký tự không dấu hoặc mất phần đuôi mở rộng.',
        'Files with accented Unicode names had characters stripped or lost extension headers on download.',
        '带重音符号的 PDF 文件在下载时文件名会出现编码异常。'
      ),
      category: 'drive',
      severity: 'medium',
      status: 'resolved',
      reporterUid: 'demo_user_nam',
      reporterName: 'Vũ Hải Nam',
      reporterAvatarColor: '#10b981',
      reporterDevice: 'Windows 11 · Chrome',
      environment: 'Chrome · Windows · Desktop',
      appVersion: 'v2.5.4',
      fixedVersion: 'v2.5.5',
      upvoterIds: ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7', 'u8', 'u9', 'u10', 'u11', 'u12', 'u13', 'u14'],
      isPinned: false,
      devResponse: {
        text: pick(
          'Đã chuẩn hóa mã hóa UTF-8 filename* cho toàn bộ liên kết tải từ Cloud Drive ở bản v2.5.5.',
          'Normalized UTF-8 filename* encoding across all Cloud Drive download headers in v2.5.5.',
          '已在 v2.5.5 中统一修复云盘下载响应头的 UTF-8 文件名编码。'
        ),
        responderName: 'Hoàng Đức Thiện (DEV)',
        updatedAt: hoursAgo(30),
      },
      comments: [],
      createdAt: hoursAgo(48),
      updatedAt: hoursAgo(30),
      isDemoSeed: true,
    },
    {
      id: 'demo_bug_101',
      code: 'BUG-101',
      title: pick(
        'Âm báo nhận tệp phát 2 lần khi mở ClSend ở hai tab trình duyệt',
        'Incoming transfer chime plays twice when ClSend is open in two tabs',
        '同时打开两个标签页时文件接收提示音播放两次'
      ),
      description: pick(
        'Khi đang mở cả tab Gửi và tab Kho Cloud cùng lúc, lúc có người gửi tệp tới thì cả 2 tab đều phát âm thanh.',
        'Having two ClSend tabs open caused duplicate audio chimes on incoming transfer events.',
        '同时开启两个标签页时，收到新文件会触发双倍提示音。'
      ),
      category: 'notification',
      severity: 'low',
      status: 'resolved',
      reporterUid: 'demo_user_hoa',
      reporterName: 'Đặng Quỳnh Hoa',
      reporterAvatarColor: '#ec4899',
      reporterDevice: 'macOS · Edge',
      environment: 'Edge · macOS · Laptop',
      appVersion: 'v2.5.4',
      fixedVersion: 'v2.5.5',
      upvoterIds: ['u1', 'u2', 'u3', 'u4'],
      isPinned: false,
      devResponse: {
        text: pick(
          'Đã bổ sung khóa chống trùng âm báo giữa các tab cùng trình duyệt.',
          'Added cross-tab BroadcastChannel deduplication lock for notification chimes.',
          '已添加跨标签页提示音去重锁机制。'
        ),
        responderName: 'Hoàng Đức Thiện (DEV)',
        updatedAt: hoursAgo(50),
      },
      comments: [],
      createdAt: hoursAgo(72),
      updatedAt: hoursAgo(50),
      isDemoSeed: true,
    },
  ];
}
