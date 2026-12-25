(function () {
  if (window.__CLSEND_AI_BOOTED__) return;
  window.__CLSEND_AI_BOOTED__ = true;
  var root = document.getElementById("clsend-ai-chat-widget");
  var fabSlot = document.getElementById("clsend-ai-fab-slot");
  if (root && fabSlot && !document.getElementById("clsend-ai-panel")) {
    var tpl = document.createElement("template");
    tpl.innerHTML = "<section\n        id=\"clsend-ai-panel\"\n        class=\"clsend-ai-panel\"\n        role=\"dialog\"\n        aria-modal=\"false\"\n        aria-label=\"Trợ lý AI ClSend\"\n        aria-hidden=\"true\"\n      >\n        <aside id=\"clsend-ai-sidebar\" class=\"clsend-ai-sidebar\" aria-label=\"Đoạn chat đã lưu\">\n          <div class=\"clsend-ai-sidebar-top\">\n            <button type=\"button\" id=\"clsend-ai-newchat\" class=\"clsend-ai-newchat-btn\">\n              <svg width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\">\n                <path d=\"M12 5v14\" />\n                <path d=\"M5 12h14\" />\n              </svg>\n              <span>Cuộc trò chuyện mới</span>\n            </button>\n            <input\n              type=\"text\"\n              id=\"clsend-ai-search\"\n              class=\"clsend-ai-sidebar-search\"\n              placeholder=\"Tìm đoạn chat...\"\n              aria-label=\"Tìm đoạn chat đã lưu\"\n            />\n          </div>\n          <div id=\"clsend-ai-session-list\" class=\"clsend-ai-session-list\"></div>\n          <div class=\"clsend-ai-sidebar-footer\">\n            <span id=\"clsend-ai-session-count\">0 đã lưu</span>\n            <button type=\"button\" id=\"clsend-ai-clearall\" class=\"clsend-ai-clearall-btn\">Xóa tất cả</button>\n          </div>\n        </aside>\n\n        <div class=\"clsend-ai-main\">\n          <div id=\"clsend-ai-sidebar-backdrop\" class=\"clsend-ai-sidebar-backdrop\"></div>\n          <div id=\"clsend-ai-save-toast\" class=\"clsend-ai-save-toast\" aria-live=\"polite\">Đã lưu đoạn chat</div>\n\n          <header class=\"clsend-ai-header\">\n            <div class=\"clsend-ai-brand\">\n              <button\n                type=\"button\"\n                id=\"clsend-ai-sidebar-toggle\"\n                class=\"clsend-ai-icon-btn\"\n                title=\"Mở/ẩn danh sách đoạn chat đã lưu\"\n                aria-label=\"Mở/ẩn danh sách đoạn chat đã lưu\"\n              >\n                <svg width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\">\n                  <rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" />\n                  <path d=\"M9 3v18\" />\n                </svg>\n              </button>\n              <span class=\"clsend-ai-avatar\" aria-hidden=\"true\">AI</span>\n              <div class=\"clsend-ai-title-wrap\">\n                <h2 class=\"clsend-ai-title\">Trợ lý AI ClSend</h2>\n                <p id=\"clsend-ai-subtitle\" class=\"clsend-ai-subtitle\">Đa nguồn · Đa ngôn ngữ</p>\n              </div>\n            </div>\n            <div class=\"clsend-ai-header-actions\">\n              <button\n                type=\"button\"\n                id=\"clsend-ai-save-btn\"\n                class=\"clsend-ai-icon-btn\"\n                title=\"Lưu & ghim đoạn chat hiện tại\"\n                aria-label=\"Lưu đoạn chat\"\n              >\n                <svg width=\"15\" height=\"15\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\">\n                  <path d=\"m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z\" />\n                </svg>\n              </button>\n              <button\n                type=\"button\"\n                id=\"clsend-ai-reset-pos\"\n                class=\"clsend-ai-icon-btn\"\n                title=\"Đặt lại vị trí nút AI về góc mặc định\"\n                aria-label=\"Đặt lại vị trí nút AI\"\n              >\n                <svg width=\"15\" height=\"15\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\">\n                  <path d=\"M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z\" />\n                  <circle cx=\"12\" cy=\"10\" r=\"3\" />\n                </svg>\n              </button>\n              <button\n                type=\"button\"\n                id=\"clsend-ai-reset\"\n                class=\"clsend-ai-icon-btn\"\n                title=\"Cuộc trò chuyện mới\"\n                aria-label=\"Cuộc trò chuyện mới\"\n              >\n                <svg width=\"15\" height=\"15\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\">\n                  <path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\" />\n                  <path d=\"M3 3v5h5\" />\n                </svg>\n              </button>\n              <button\n                type=\"button\"\n                id=\"clsend-ai-close\"\n                class=\"clsend-ai-icon-btn\"\n                title=\"Đóng khung chat\"\n                aria-label=\"Đóng khung chat\"\n              >\n                <svg width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\">\n                  <path d=\"M18 6 6 18\" />\n                  <path d=\"m6 6 12 12\" />\n                </svg>\n              </button>\n            </div>\n          </header>\n\n          <div class=\"clsend-ai-provider-bar\">\n            <div class=\"clsend-ai-mode-group\" role=\"group\" aria-label=\"Chọn chế độ\">\n              <button\n                type=\"button\"\n                id=\"clsend-ai-mode-chat\"\n                class=\"clsend-ai-mode-btn is-active\"\n              >\n                Chat AI\n              </button>\n              <button\n                type=\"button\"\n                id=\"clsend-ai-mode-diag\"\n                class=\"clsend-ai-mode-btn\"\n              >\n                Chẩn đoán lỗi\n              </button>\n            </div>\n\n            <div class=\"clsend-ai-auth-area\">\n              <span id=\"clsend-diag-badge\" class=\"clsend-diag-status\">Ổn định</span>\n            </div>\n          </div>\n\n          <div id=\"clsend-ai-messages\" class=\"clsend-ai-messages\" role=\"log\" aria-live=\"polite\"></div>\n\n          <div id=\"clsend-ai-quickbar\" class=\"clsend-ai-quickbar\" role=\"group\" aria-label=\"Tác vụ nhanh\">\n            <button type=\"button\" class=\"clsend-ai-quick-btn\" data-ai-action=\"summarize\">Tóm tắt file</button>\n            <button type=\"button\" class=\"clsend-ai-quick-btn\" data-ai-action=\"room\">Tên phòng &amp; PIN</button>\n            <button type=\"button\" class=\"clsend-ai-quick-btn\" data-ai-action=\"pwa\">Cài App</button>\n            <button type=\"button\" class=\"clsend-ai-quick-btn\" data-ai-action=\"lan\">Lỗi LAN</button>\n          </div>\n\n          <div id=\"clsend-ai-attach-preview\" class=\"clsend-ai-attach-preview\" hidden>\n            <div class=\"clsend-ai-attach-info\">\n              <span id=\"clsend-ai-attach-icon\" class=\"clsend-ai-file-icon\" aria-hidden=\"true\"></span>\n              <div class=\"clsend-ai-attach-text\">\n                <span id=\"clsend-ai-attach-name\" class=\"clsend-ai-attach-name\"></span>\n                <span id=\"clsend-ai-attach-meta\" class=\"clsend-ai-attach-meta\"></span>\n              </div>\n            </div>\n            <button type=\"button\" id=\"clsend-ai-attach-clear\" class=\"clsend-ai-attach-clear\" title=\"Bỏ tệp đính kèm\" aria-label=\"Bỏ tệp đính kèm\">&times;</button>\n          </div>\n\n          <form id=\"clsend-ai-form\" class=\"clsend-ai-form\" autocomplete=\"off\">\n            <input\n              type=\"file\"\n              id=\"clsend-ai-file-input\"\n              hidden\n              accept=\"image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif,.pdf,.docx,.xlsx,.xls,.txt,.md,.markdown,.csv,.json,.log,.xml,.html,.htm,.js,.jsx,.ts,.tsx,.py,.css,.sql,.yml,.yaml\"\n            />\n            <button\n              type=\"button\"\n              id=\"clsend-ai-attach-btn\"\n              class=\"clsend-ai-attach-btn\"\n              title=\"Đính kèm ảnh (hoặc Ctrl+V), PDF, Word, Excel, TXT\"\n              aria-label=\"Đính kèm tệp hoặc ảnh\"\n            >\n              <svg width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\">\n                <path d=\"m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48\" />\n              </svg>\n            </button>\n            <div class=\"clsend-ai-input-wrap\">\n              <div id=\"clsend-ai-input-mirror\" class=\"clsend-ai-input-mirror\" aria-hidden=\"true\"></div>\n              <textarea\n                id=\"clsend-ai-input\"\n                class=\"clsend-ai-input\"\n                rows=\"1\"\n                maxlength=\"2000\"\n                enterkeyhint=\"send\"\n                placeholder=\"Hỏi AI, thả tệp hoặc Ctrl+V dán ảnh... (Shift/Ctrl+Enter xuống dòng)\"\n                aria-label=\"Nhập câu hỏi cho trợ lý AI\"\n              ></textarea>\n            </div>\n            <button\n              type=\"submit\"\n              id=\"clsend-ai-send\"\n              class=\"clsend-ai-send\"\n              title=\"Gửi tin nhắn\"\n              aria-label=\"Gửi tin nhắn\"\n            >\n              <svg width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\">\n                <path d=\"m22 2-7 20-4-9-9-4Z\" />\n                <path d=\"M22 2 11 13\" />\n              </svg>\n            </button>\n          </form>\n\n          <div id=\"clsend-diag-view\" class=\"clsend-diag-view\" hidden>\n            <div class=\"clsend-diag-scroll\">\n              <div id=\"clsend-diag-summary\" class=\"clsend-diag-summary\">\n                <p id=\"clsend-diag-summary-title\" class=\"clsend-diag-summary-title\">Sẵn sàng kiểm tra sâu hệ thống</p>\n                <p id=\"clsend-diag-summary-hint\" class=\"clsend-diag-summary-hint\">Kiểm tra kết nối API, Supabase, STUN/NAT, báo hiệu P2P, Service Worker, IndexedDB và quyền thiết bị.</p>\n              </div>\n\n              <div id=\"clsend-diag-checks\"></div>\n\n              <div>\n                <div class=\"clsend-diag-errors-head\">\n                  <p class=\"clsend-diag-section-title\" style=\"margin:0\">Nhật ký lỗi &amp; cảnh báo chậm</p>\n                  <button type=\"button\" id=\"clsend-diag-clear\" class=\"clsend-diag-clear-btn\">Xóa log</button>\n                </div>\n                <div id=\"clsend-diag-filters\" class=\"clsend-diag-filters\" role=\"group\" aria-label=\"Lọc loại lỗi\">\n                  <button type=\"button\" class=\"clsend-diag-filter-btn is-active\" data-diag-filter=\"all\">Tất cả</button>\n                  <button type=\"button\" class=\"clsend-diag-filter-btn\" data-diag-filter=\"network\">Mạng</button>\n                  <button type=\"button\" class=\"clsend-diag-filter-btn\" data-diag-filter=\"js\">JS</button>\n                  <button type=\"button\" class=\"clsend-diag-filter-btn\" data-diag-filter=\"console\">Console</button>\n                  <button type=\"button\" class=\"clsend-diag-filter-btn\" data-diag-filter=\"resource\">Tài nguyên</button>\n                  <button type=\"button\" class=\"clsend-diag-filter-btn\" data-diag-filter=\"slow\">Chậm</button>\n                </div>\n                <div id=\"clsend-diag-logs\" class=\"clsend-diag-log-box\">\n                  <p class=\"clsend-diag-empty\">Chưa ghi nhận lỗi nào.</p>\n                </div>\n              </div>\n            </div>\n\n            <div class=\"clsend-diag-actions\">\n              <button type=\"button\" id=\"clsend-diag-rescan\" class=\"clsend-diag-btn-secondary\">\n                Quét sâu lại\n              </button>\n              <button type=\"button\" id=\"clsend-diag-copy\" class=\"clsend-diag-btn-primary\">\n                Sao chép báo cáo sâu\n              </button>\n            </div>\n          </div>\n        </div>\n        <div class=\"clsend-ai-resize-handle is-n\" data-resize=\"n\" title=\"Kéo để chỉnh chiều cao (nhấn đúp để đặt lại cỡ mặc định)\" aria-hidden=\"true\"></div>\n        <div class=\"clsend-ai-resize-handle is-s\" data-resize=\"s\" title=\"Kéo để chỉnh chiều cao (nhấn đúp để đặt lại cỡ mặc định)\" aria-hidden=\"true\"></div>\n        <div class=\"clsend-ai-resize-handle is-e\" data-resize=\"e\" title=\"Kéo để chỉnh chiều rộng (nhấn đúp để đặt lại cỡ mặc định)\" aria-hidden=\"true\"></div>\n        <div class=\"clsend-ai-resize-handle is-w\" data-resize=\"w\" title=\"Kéo để chỉnh chiều rộng (nhấn đúp để đặt lại cỡ mặc định)\" aria-hidden=\"true\"></div>\n        <div class=\"clsend-ai-resize-handle is-nw\" data-resize=\"nw\" title=\"Kéo góc để đổi kích thước (nhấn đúp để đặt lại)\" aria-hidden=\"true\"></div>\n        <div class=\"clsend-ai-resize-handle is-ne\" data-resize=\"ne\" title=\"Kéo góc để đổi kích thước (nhấn đúp để đặt lại)\" aria-hidden=\"true\"></div>\n        <div class=\"clsend-ai-resize-handle is-sw\" data-resize=\"sw\" title=\"Kéo góc để đổi kích thước (nhấn đúp để đặt lại)\" aria-hidden=\"true\"></div>\n        <div class=\"clsend-ai-resize-handle is-se\" data-resize=\"se\" title=\"Kéo góc để đổi kích thước (nhấn đúp để đặt lại)\" aria-hidden=\"true\"></div>\n      </section>";
    root.insertBefore(tpl.content, fabSlot);
  }
})();
      (function () {
        var root = document.getElementById('clsend-ai-chat-widget');
        var fabSlot = document.getElementById('clsend-ai-fab-slot');
        var panel = document.getElementById('clsend-ai-panel');
        var subtitleEl = document.getElementById('clsend-ai-subtitle');
        var modeChatBtn = document.getElementById('clsend-ai-mode-chat');
        var modeDiagBtn = document.getElementById('clsend-ai-mode-diag');
        var diagBadgeEl = document.getElementById('clsend-diag-badge');
        var toggleBtn = document.getElementById('clsend-ai-toggle');
        var closeBtn = document.getElementById('clsend-ai-close');
        var resetBtn = document.getElementById('clsend-ai-reset');
        var resetPosBtn = document.getElementById('clsend-ai-reset-pos');
        var saveBtn = document.getElementById('clsend-ai-save-btn');
        var saveToastEl = document.getElementById('clsend-ai-save-toast');
        var sidebarEl = document.getElementById('clsend-ai-sidebar');
        var sidebarToggleBtn = document.getElementById('clsend-ai-sidebar-toggle');
        var sidebarBackdropEl = document.getElementById('clsend-ai-sidebar-backdrop');
        var newChatBtn = document.getElementById('clsend-ai-newchat');
        var searchInputEl = document.getElementById('clsend-ai-search');
        var sessionListEl = document.getElementById('clsend-ai-session-list');
        var sessionCountEl = document.getElementById('clsend-ai-session-count');
        var clearAllBtn = document.getElementById('clsend-ai-clearall');
        var messagesEl = document.getElementById('clsend-ai-messages');
        var quickbarEl = document.getElementById('clsend-ai-quickbar');
        var attachPreviewEl = document.getElementById('clsend-ai-attach-preview');
        var attachIconEl = document.getElementById('clsend-ai-attach-icon');
        var attachNameEl = document.getElementById('clsend-ai-attach-name');
        var attachMetaEl = document.getElementById('clsend-ai-attach-meta');
        var attachClearBtn = document.getElementById('clsend-ai-attach-clear');
        var fileInputEl = document.getElementById('clsend-ai-file-input');
        var attachBtn = document.getElementById('clsend-ai-attach-btn');
        var formEl = document.getElementById('clsend-ai-form');
        var inputMirrorEl = document.getElementById('clsend-ai-input-mirror');
        var inputEl = document.getElementById('clsend-ai-input');
        var sendBtn = document.getElementById('clsend-ai-send');
        var diagViewEl = document.getElementById('clsend-diag-view');
        var diagSummaryEl = document.getElementById('clsend-diag-summary');
        var diagSummaryTitleEl = document.getElementById('clsend-diag-summary-title');
        var diagSummaryHintEl = document.getElementById('clsend-diag-summary-hint');
        var diagChecksEl = document.getElementById('clsend-diag-checks');
        var diagFiltersEl = document.getElementById('clsend-diag-filters');
        var diagLogsEl = document.getElementById('clsend-diag-logs');
        var diagClearBtn = document.getElementById('clsend-diag-clear');
        var diagRescanBtn = document.getElementById('clsend-diag-rescan');
        var diagCopyBtn = document.getElementById('clsend-diag-copy');

        if (!root || !fabSlot || !panel || !toggleBtn || !messagesEl || !formEl || !inputEl || !sendBtn) {
          return;
        }

        var FAB_POS_STORAGE_KEY = 'clsend_ai_fab_pos_v2';
        var LEGACY_FAB_POS_STORAGE_KEY = 'clsend_ai_fab_pos_v1';
        var currentFabPos = { x: 0, y: 0 };
        var savedFabRecord = null;
        var hasCustomFabPos = false;
        var suppressNextToggleClick = false;
        var suppressResetTimer = null;
        var fabPosAnimTimer = null;
        var lastDragPersistAt = 0;

        function getViewportSize() {
          var vw = Math.max(window.innerWidth || 0, (document.documentElement && document.documentElement.clientWidth) || 0);
          var vh = Math.max(window.innerHeight || 0, (document.documentElement && document.documentElement.clientHeight) || 0);
          return { vw: vw, vh: vh };
        }

        function isViewportReady() {
          var vp = getViewportSize();
          return vp.vw >= 120 && vp.vh >= 120;
        }

        function getFabDimensions() {
          var vp = getViewportSize();
          var isMobile = vp.vw > 0 && vp.vw <= 767;
          var size = isMobile ? 46 : 52;
          return { w: size, h: size };
        }

        function getFabBounds() {
          var vp = getViewportSize();
          var dims = getFabDimensions();
          var margin = vp.vw <= 767 ? 10 : 12;
          var maxX = Math.max(margin, vp.vw - dims.w - margin);
          var maxY = Math.max(margin, vp.vh - dims.h - margin);
          return { vw: vp.vw, vh: vp.vh, dims: dims, margin: margin, maxX: maxX, maxY: maxY };
        }

        function clampFabPosition(x, y) {
          var b = getFabBounds();
          return {
            x: Math.round(Math.min(b.maxX, Math.max(b.margin, x))),
            y: Math.round(Math.min(b.maxY, Math.max(b.margin, y)))
          };
        }

        function getDefaultFabPosition() {
          var b = getFabBounds();
          var isMobile = b.vw <= 767;
          if (isMobile) {
            var needsLift = root.classList.contains('clsend-ai-lift');
            return clampFabPosition(
              b.vw - b.dims.w - 14,
              b.vh - b.dims.h - (needsLift ? 138 : 68)
            );
          }
          return clampFabPosition(
            b.vw - b.dims.w - 20,
            b.vh - b.dims.h - 20
          );
        }

        function buildFabRecord(clamped) {
          var b = getFabBounds();
          var distLeft = Math.max(0, clamped.x);
          var distRight = Math.max(0, b.vw - b.dims.w - clamped.x);
          var distTop = Math.max(0, clamped.y);
          var distBottom = Math.max(0, b.vh - b.dims.h - clamped.y);
          var spanX = Math.max(1, b.maxX - b.margin);
          var spanY = Math.max(1, b.maxY - b.margin);
          return {
            v: 2,
            x: clamped.x,
            y: clamped.y,
            rx: Math.min(1, Math.max(0, (clamped.x - b.margin) / spanX)),
            ry: Math.min(1, Math.max(0, (clamped.y - b.margin) / spanY)),
            vw: b.vw,
            vh: b.vh,
            anchorX: distRight <= distLeft ? 'right' : 'left',
            anchorY: distBottom <= distTop ? 'bottom' : 'top',
            distLeft: Math.round(distLeft),
            distRight: Math.round(distRight),
            distTop: Math.round(distTop),
            distBottom: Math.round(distBottom),
            updatedAt: Date.now()
          };
        }

        function parseStoredFabRecord(raw) {
          if (!raw) return null;
          try {
            var parsed = JSON.parse(raw);
            if (!parsed || typeof parsed.x !== 'number' || typeof parsed.y !== 'number' || !Number.isFinite(parsed.x) || !Number.isFinite(parsed.y)) {
              return null;
            }
            if (parsed.v === 2 && typeof parsed.vw === 'number' && typeof parsed.vh === 'number' && parsed.vw >= 120 && parsed.vh >= 120) {
              return parsed;
            }
            // Ignore legacy v1 entries that were accidentally clamped near top-left (<=12, <=12) during 0x0 viewport load
            if (parsed.x <= 14 && parsed.y <= 14) {
              return null;
            }
            return {
              v: 1,
              x: parsed.x,
              y: parsed.y,
              rx: (typeof parsed.rx === 'number' && Number.isFinite(parsed.rx)) ? parsed.rx : null,
              ry: (typeof parsed.ry === 'number' && Number.isFinite(parsed.ry)) ? parsed.ry : null,
              vw: 0,
              vh: 0
            };
          } catch (e) {
            return null;
          }
        }

        function readStoredFabRecord() {
          try {
            var v2 = parseStoredFabRecord(localStorage.getItem(FAB_POS_STORAGE_KEY));
            if (v2) return v2;
          } catch (e) {}
          return null;
        }

        function persistFabRecord(rec) {
          if (!rec || rec.vw < 120 || rec.vh < 120) return;
          savedFabRecord = rec;
          hasCustomFabPos = true;
          try {
            localStorage.setItem(FAB_POS_STORAGE_KEY, JSON.stringify(rec));
            try { localStorage.removeItem(LEGACY_FAB_POS_STORAGE_KEY); } catch (e2) {}
          } catch (e) {}
        }

        function resolvePositionFromRecord(rec) {
          var b = getFabBounds();
          if (!rec) return getDefaultFabPosition();

          // Exact pixel restore when viewport size matches saved size
          if (rec.v === 2 && rec.vw >= 120 && rec.vh >= 120 && Math.abs(rec.vw - b.vw) <= 4 && Math.abs(rec.vh - b.vh) <= 4) {
            return clampFabPosition(rec.x, rec.y);
          }

          var edgeThreshold = 180;
          var targetX = rec.x;
          var targetY = rec.y;
          var spanX = Math.max(0, b.maxX - b.margin);
          var spanY = Math.max(0, b.maxY - b.margin);

          if (rec.v === 2) {
            if (rec.anchorX === 'right' && typeof rec.distRight === 'number' && rec.distRight <= edgeThreshold) {
              targetX = b.vw - b.dims.w - rec.distRight;
            } else if (rec.anchorX === 'left' && typeof rec.distLeft === 'number' && rec.distLeft <= edgeThreshold) {
              targetX = rec.distLeft;
            } else if (typeof rec.rx === 'number' && Number.isFinite(rec.rx)) {
              targetX = b.margin + Math.min(1, Math.max(0, rec.rx)) * spanX;
            }

            if (rec.anchorY === 'bottom' && typeof rec.distBottom === 'number' && rec.distBottom <= edgeThreshold) {
              targetY = b.vh - b.dims.h - rec.distBottom;
            } else if (rec.anchorY === 'top' && typeof rec.distTop === 'number' && rec.distTop <= edgeThreshold) {
              targetY = rec.distTop;
            } else if (typeof rec.ry === 'number' && Number.isFinite(rec.ry)) {
              targetY = b.margin + Math.min(1, Math.max(0, rec.ry)) * spanY;
            }
          } else {
            if (typeof rec.rx === 'number' && Number.isFinite(rec.rx) && rec.rx > 0 && rec.rx < 1) {
              targetX = rec.rx * b.vw;
            }
            if (typeof rec.ry === 'number' && Number.isFinite(rec.ry) && rec.ry > 0 && rec.ry < 1) {
              targetY = rec.ry * b.vh;
            }
          }

          return clampFabPosition(targetX, targetY);
        }

        var PANEL_SIZE_STORAGE_KEY = 'clsend_ai_panel_size_v1';
        var PANEL_MIN_W = 380;
        var PANEL_MIN_H = 340;
        var PANEL_MARGIN = 10;
        var customPanelRect = null;
        var panelResizeRaf = null;
        var panelResetAnimTimer = null;

        function readStoredPanelRect() {
          try {
            var raw = localStorage.getItem(PANEL_SIZE_STORAGE_KEY);
            if (!raw) return null;
            var obj = JSON.parse(raw);
            if (!obj || typeof obj !== 'object') return null;
            var w = Number(obj.w);
            var h = Number(obj.h);
            var left = obj.left === null || obj.left === undefined ? null : Number(obj.left);
            var top = obj.top === null || obj.top === undefined ? null : Number(obj.top);
            if (!isFinite(w) || !isFinite(h) || w < PANEL_MIN_W || h < PANEL_MIN_H) return null;
            return {
              w: Math.round(w),
              h: Math.round(h),
              left: left !== null && isFinite(left) ? Math.round(left) : null,
              top: top !== null && isFinite(top) ? Math.round(top) : null
            };
          } catch (e) {
            return null;
          }
        }

        function persistPanelRect(rect) {
          try {
            if (!rect) {
              localStorage.removeItem(PANEL_SIZE_STORAGE_KEY);
              return;
            }
            localStorage.setItem(PANEL_SIZE_STORAGE_KEY, JSON.stringify({
              w: Math.round(rect.w),
              h: Math.round(rect.h),
              left: rect.left === null || rect.left === undefined ? null : Math.round(rect.left),
              top: rect.top === null || rect.top === undefined ? null : Math.round(rect.top)
            }));
          } catch (e) {}
        }

        function clampPanelRect(rect) {
          var vp = getViewportSize();
          var maxW = Math.max(PANEL_MIN_W, vp.vw - PANEL_MARGIN * 2);
          var maxH = Math.max(PANEL_MIN_H, vp.vh - PANEL_MARGIN * 2);
          var w = Math.max(PANEL_MIN_W, Math.min(maxW, Math.round(rect.w)));
          var h = Math.max(PANEL_MIN_H, Math.min(maxH, Math.round(rect.h)));
          var maxLeft = Math.max(PANEL_MARGIN, vp.vw - w - PANEL_MARGIN);
          var maxTop = Math.max(PANEL_MARGIN, vp.vh - h - PANEL_MARGIN);
          var left = rect.left !== null && rect.left !== undefined && isFinite(rect.left)
            ? Math.max(PANEL_MARGIN, Math.min(maxLeft, Math.round(rect.left)))
            : Math.max(PANEL_MARGIN, Math.min(maxLeft, Math.round((vp.vw - w) / 2)));
          var top = rect.top !== null && rect.top !== undefined && isFinite(rect.top)
            ? Math.max(PANEL_MARGIN, Math.min(maxTop, Math.round(rect.top)))
            : Math.max(PANEL_MARGIN, Math.min(maxTop, Math.round((vp.vh - h) / 2)));
          return { w: w, h: h, left: left, top: top };
        }

        function updatePanelFabOrigin(left, top, panelW, panelH) {
          var dims = getFabDimensions();
          var fabCenterX = currentFabPos.x + dims.w / 2;
          var fabCenterY = currentFabPos.y + dims.h / 2;
          var panelCenterX = left + panelW / 2;
          var panelCenterY = top + panelH / 2;
          var dx = Math.round(fabCenterX - panelCenterX);
          var dy = Math.round(fabCenterY - panelCenterY);
          panel.style.setProperty('--fab-dx', dx + 'px');
          panel.style.setProperty('--fab-dy', dy + 'px');
          panel.style.transformOrigin = 'center center';
        }

        function positionPanelRelativeToFab() {
          var vp = getViewportSize();
          if (vp.vw >= 768 && customPanelRect) {
            var fitted = clampPanelRect(customPanelRect);
            panel.style.width = fitted.w + 'px';
            panel.style.height = fitted.h + 'px';
            panel.style.left = fitted.left + 'px';
            panel.style.top = fitted.top + 'px';
            updatePanelFabOrigin(fitted.left, fitted.top, fitted.w, fitted.h);
            return;
          }

          panel.style.width = '';
          panel.style.height = '';

          var margin = vp.vw <= 767 ? 10 : 14;
          var gap = 12;
          var dims = getFabDimensions();
          var panelW = panel.offsetWidth || (vp.vw <= 767 ? Math.min(420, Math.max(260, vp.vw - 20)) : Math.min(760, Math.max(320, vp.vw - 28)));
          var panelH = panel.offsetHeight || (vp.vw <= 767 ? Math.min(520, Math.max(280, vp.vh - 120)) : Math.min(630, Math.max(320, vp.vh - 88)));

          var left;
          var maxLeft = Math.max(margin, vp.vw - panelW - margin);
          if (vp.vw >= 768 && panelW >= vp.vw * 0.52) {
            left = Math.round((vp.vw - panelW) / 2);
          } else {
            left = currentFabPos.x + dims.w - panelW;
            if (left < margin) {
              left = Math.min(maxLeft, currentFabPos.x);
            }
          }
          left = Math.max(margin, Math.min(maxLeft, left));

          var spaceAbove = currentFabPos.y - margin;
          var spaceBelow = vp.vh - (currentFabPos.y + dims.h) - margin;
          var placeAbove = spaceAbove >= panelH + gap || spaceAbove >= spaceBelow;

          var top;
          var maxTop = Math.max(margin, vp.vh - panelH - margin);
          if (vp.vw >= 768 && panelH >= vp.vh * 0.65) {
            top = Math.round((vp.vh - panelH) / 2);
          } else if (placeAbove) {
            top = Math.max(margin, currentFabPos.y - panelH - gap);
          } else {
            top = Math.min(maxTop, currentFabPos.y + dims.h + gap);
          }
          top = Math.max(margin, Math.min(maxTop, top));

          panel.style.left = Math.round(left) + 'px';
          panel.style.top = Math.round(top) + 'px';
          updatePanelFabOrigin(Math.round(left), Math.round(top), panelW, panelH);
        }

        function resetPanelSizeToDefault() {
          customPanelRect = null;
          persistPanelRect(null);
          panel.classList.add('is-reset-size-anim');
          positionPanelRelativeToFab();
          if (panelResetAnimTimer) window.clearTimeout(panelResetAnimTimer);
          panelResetAnimTimer = window.setTimeout(function () {
            panel.classList.remove('is-reset-size-anim');
          }, 220);
          showSaveToast('Đã đặt lại kích thước mặc định');
        }

        function initPanelResizeHandles() {
          var handles = panel.querySelectorAll('.clsend-ai-resize-handle');
          if (!handles || !handles.length) return;

          for (var i = 0; i < handles.length; i++) {
            (function (handle) {
              var dir = handle.getAttribute('data-resize') || '';
              var drag = null;

              handle.addEventListener('dblclick', function (e) {
                e.preventDefault();
                e.stopPropagation();
                resetPanelSizeToDefault();
              });

              handle.addEventListener('pointerdown', function (e) {
                if (e.button !== 0 && e.pointerType === 'mouse') return;
                if (getViewportSize().vw < 768) return;
                e.preventDefault();
                e.stopPropagation();

                var rect = panel.getBoundingClientRect();
                var startLeft = Math.round(rect.left);
                var startTop = Math.round(rect.top);
                var startW = Math.round(rect.width || panel.offsetWidth || 760);
                var startH = Math.round(rect.height || panel.offsetHeight || 630);

                drag = {
                  pointerId: e.pointerId,
                  dir: dir,
                  startX: e.clientX,
                  startY: e.clientY,
                  startLeft: startLeft,
                  startTop: startTop,
                  startW: startW,
                  startH: startH,
                  rightEdge: startLeft + startW,
                  bottomEdge: startTop + startH,
                  nextRect: { left: startLeft, top: startTop, w: startW, h: startH }
                };

                panel.classList.remove('is-opening');
                panel.classList.remove('is-reset-size-anim');
                panel.classList.add('is-resizing');
                handle.classList.add('is-active');

                panel.style.left = startLeft + 'px';
                panel.style.top = startTop + 'px';
                panel.style.width = startW + 'px';
                panel.style.height = startH + 'px';

                try {
                  handle.setPointerCapture(e.pointerId);
                } catch (err) {}
              });

              handle.addEventListener('pointermove', function (e) {
                if (!drag || e.pointerId !== drag.pointerId) return;
                e.preventDefault();

                var vp = getViewportSize();
                var dx = e.clientX - drag.startX;
                var dy = e.clientY - drag.startY;
                var newLeft = drag.startLeft;
                var newTop = drag.startTop;
                var newW = drag.startW;
                var newH = drag.startH;

                if (drag.dir.indexOf('e') !== -1) {
                  var maxEastW = Math.max(PANEL_MIN_W, vp.vw - PANEL_MARGIN - drag.startLeft);
                  newW = Math.max(PANEL_MIN_W, Math.min(maxEastW, drag.startW + dx));
                }
                if (drag.dir.indexOf('s') !== -1) {
                  var maxSouthH = Math.max(PANEL_MIN_H, vp.vh - PANEL_MARGIN - drag.startTop);
                  newH = Math.max(PANEL_MIN_H, Math.min(maxSouthH, drag.startH + dy));
                }
                if (drag.dir.indexOf('w') !== -1) {
                  var maxLeftEdge = drag.rightEdge - PANEL_MIN_W;
                  newLeft = Math.max(PANEL_MARGIN, Math.min(maxLeftEdge, drag.startLeft + dx));
                  newW = drag.rightEdge - newLeft;
                }
                if (drag.dir.indexOf('n') !== -1) {
                  var maxTopEdge = drag.bottomEdge - PANEL_MIN_H;
                  newTop = Math.max(PANEL_MARGIN, Math.min(maxTopEdge, drag.startTop + dy));
                  newH = drag.bottomEdge - newTop;
                }

                drag.nextRect = {
                  w: Math.round(newW),
                  h: Math.round(newH),
                  left: Math.round(newLeft),
                  top: Math.round(newTop)
                };

                if (!panelResizeRaf) {
                  panelResizeRaf = window.requestAnimationFrame(function () {
                    panelResizeRaf = null;
                    if (!drag) return;
                    var r = drag.nextRect;
                    panel.style.left = r.left + 'px';
                    panel.style.top = r.top + 'px';
                    panel.style.width = r.w + 'px';
                    panel.style.height = r.h + 'px';
                    if (r.w < 540 && !panel.classList.contains('is-sidebar-collapsed')) {
                      setSidebarOpen(false, false);
                    }
                  });
                }
              });

              function finishResize(e) {
                if (!drag) return;
                if (e && e.pointerId !== undefined && e.pointerId !== drag.pointerId) return;
                if (panelResizeRaf) {
                  window.cancelAnimationFrame(panelResizeRaf);
                  panelResizeRaf = null;
                }
                var finalRect = drag.nextRect;
                drag = null;
                panel.classList.remove('is-resizing');
                handle.classList.remove('is-active');
                try {
                  if (e && e.pointerId !== undefined && handle.hasPointerCapture(e.pointerId)) {
                    handle.releasePointerCapture(e.pointerId);
                  }
                } catch (err) {}
                customPanelRect = finalRect;
                panel.style.left = finalRect.left + 'px';
                panel.style.top = finalRect.top + 'px';
                panel.style.width = finalRect.w + 'px';
                panel.style.height = finalRect.h + 'px';
                persistPanelRect(finalRect);
                updatePanelFabOrigin(finalRect.left, finalRect.top, finalRect.w, finalRect.h);
              }

              handle.addEventListener('pointerup', finishResize);
              handle.addEventListener('pointercancel', finishResize);
              handle.addEventListener('lostpointercapture', finishResize);
            })(handles[i]);
          }
        }

        function applyFabPosition(x, y, persist) {
          if (!isViewportReady()) {
            return;
          }
          var clamped = clampFabPosition(x, y);
          currentFabPos = clamped;
          fabSlot.style.transform = 'translate3d(' + clamped.x + 'px, ' + clamped.y + 'px, 0)';
          fabSlot.classList.add('is-ready');
          if (isOpen) {
            positionPanelRelativeToFab();
          }
          if (persist) {
            persistFabRecord(buildFabRecord(clamped));
          }
        }

        function reconcileFabPosition(animate) {
          if (!isViewportReady()) {
            return;
          }
          if (animate) {
            fabSlot.classList.add('is-animating');
            if (fabPosAnimTimer) window.clearTimeout(fabPosAnimTimer);
            fabPosAnimTimer = window.setTimeout(function () {
              fabSlot.classList.remove('is-animating');
            }, 240);
          }
          if (hasCustomFabPos && savedFabRecord) {
            var resolved = resolvePositionFromRecord(savedFabRecord);
            applyFabPosition(resolved.x, resolved.y, false);
          } else {
            var def = getDefaultFabPosition();
            applyFabPosition(def.x, def.y, false);
          }
        }

        function loadInitialFabPosition() {
          var rec = readStoredFabRecord();
          if (rec) {
            savedFabRecord = rec;
            hasCustomFabPos = true;
            if (isViewportReady()) {
              var resolved = resolvePositionFromRecord(rec);
              applyFabPosition(resolved.x, resolved.y, false);
            }
            return;
          }
          savedFabRecord = null;
          hasCustomFabPos = false;
          if (isViewportReady()) {
            var def = getDefaultFabPosition();
            applyFabPosition(def.x, def.y, false);
          }
        }

        function resetFabPositionToDefault() {
          savedFabRecord = null;
          hasCustomFabPos = false;
          try {
            localStorage.removeItem(FAB_POS_STORAGE_KEY);
            localStorage.removeItem(LEGACY_FAB_POS_STORAGE_KEY);
          } catch (e) {}
          reconcileFabPosition(true);
        }

        var MODE_STORAGE_KEY = 'clsend_widget_tab_v2';
        var SYSTEM_PROMPT =
          'You are the knowledgeable, concise virtual assistant for ClSend (fast LAN Agent / WebRTC P2P DataChannel / Telegram+B2 Cloud file transfer, Supabase Auth/Realtime chat rooms with DMs/PIN/auto-translation/GIFs, voice/video calls with RNNoise AI noise suppression, Cloud Drive with PDF/Word/Excel/OOXML/video previews, 33-language 4-font & cursor customization, PWA/Desktop/Android apps, and deep Diagnostics tab). ' +
          'Routes: /?page=landing, send, receive, chat, drive, rules, achievements, bugs, video, datastore (DEV only). ' +
          'STRICT LANGUAGE RULE: Detect ONLY the language of the user\'s latest message and reply 100% in that exact same language. ' +
          'NEVER force Vietnamese or English when the user writes in another language. Format cleanly with standard Markdown (no raw HTML tags).';

        var AI_BOOTSTRAP_LOCALES = {
          vi: {
            title: 'Trợ lý AI ClSend',
            subtitleMulti: 'Đa nguồn · Đa ngôn ngữ',
            multiLang: 'Đa ngôn ngữ',
            subtitleDiag: 'Kiểm tra lỗi & sao chép báo cáo',
            newChat: 'Cuộc trò chuyện mới',
            searchPlaceholder: 'Tìm đoạn chat...',
            searchAria: 'Tìm đoạn chat đã lưu',
            savedCount: '{n} đoạn chat đã lưu',
            clearAll: 'Xóa tất cả',
            clearAllConfirm: 'Chắc chắn?',
            clearedAll: 'Đã xóa tất cả lịch sử',
            savedToast: 'Đã lưu đoạn chat',
            savedPinnedToast: 'Đã lưu & ghim đoạn chat ✓',
            unpinnedToast: 'Đã bỏ ghim đoạn chat',
            needMsgToSave: 'Hãy nhắn 1 câu để lưu đoạn chat',
            sidebarToggleTitle: 'Mở/ẩn danh sách đoạn chat đã lưu',
            saveTitle: 'Lưu & ghim đoạn chat hiện tại',
            savePinnedTitle: 'Đã lưu & ghim đoạn chat (bấm để bỏ ghim)',
            resetPosTitle: 'Đặt lại vị trí nút AI về góc mặc định',
            closeTitle: 'Đóng khung chat',
            tabChat: 'Chat AI',
            tabDiag: 'Chẩn đoán lỗi',
            tabsAria: 'Chọn chế độ',
            quickbarAria: 'Tác vụ nhanh',
            quickSummarize: 'Tóm tắt file',
            quickRoom: 'Tên phòng & PIN',
            quickPwa: 'Cài App',
            quickLan: 'Lỗi LAN',
            inputPlaceholder: 'Hỏi AI, thả tệp hoặc Ctrl+V... (Shift/Ctrl+Enter xuống dòng)',
            inputAria: 'Nhập câu hỏi cho trợ lý AI',
            attachTitle: 'Đính kèm ảnh (hoặc Ctrl+V), PDF, Word, Excel, TXT',
            attachAria: 'Đính kèm tệp hoặc ảnh',
            attachClearTitle: 'Bỏ tệp đính kèm',
            sendTitle: 'Gửi tin nhắn',
            sendAria: 'Gửi tin nhắn',
            welcomeTitle: 'Xin chào! Mình giúp gì được cho bạn?',
            welcomeSub: 'Hỏi mọi thứ, gõ công thức toán, Ctrl+V dán ảnh, thả PDF/Word/Excel/TXT hoặc bảo mình chuyển trang trên ClSend!',
            cardSummarizeTitle: 'Tóm tắt tài liệu',
            cardSummarizeDesc: 'Chọn hoặc kéo thả PDF, Word, Excel, TXT, ảnh',
            cardRoomTitle: 'Tên phòng & mã PIN',
            cardRoomDesc: 'Gợi ý tên vui nhộn và PIN dễ nhớ',
            cardPwaTitle: 'Cài ứng dụng ClSend',
            cardPwaDesc: 'Hướng dẫn nhanh iOS, Android, Windows',
            cardLanTitle: 'Sửa lỗi truyền LAN',
            cardLanDesc: '2 máy cùng mạng không thấy nhau',
            roleUser: 'Bạn',
            roleAssistant: 'Trợ lý AI ClSend',
            copy: 'Sao chép',
            copied: 'Đã sao chép ✓',
            typingAria: 'AI đang trả lời',
            fileSummaryLabel: 'Tóm tắt tệp',
            imageAnalyzeLabel: 'Phân tích ảnh',
            copyLatex: 'Sao chép LaTeX',
            mathLabel: 'Công thức',
            navigatedPrefix: 'Đã chuyển sang',
            openPagePrefix: 'Mở trang',
            untitledChat: 'Cuộc trò chuyện mới',
            msgUnit: 'tin',
            pinnedGroup: 'Đã ghim',
            recentGroup: 'Gần đây',
            historyGroup: 'Lịch sử đã lưu',
            emptySearch: 'Không tìm thấy đoạn chat nào khớp.',
            emptyHistory: 'Chưa có đoạn chat nào. Mọi cuộc trò chuyện sẽ tự động được lưu tại đây!',
            pinTitle: 'Ghim đoạn chat',
            unpinTitle: 'Bỏ ghim',
            renameTitle: 'Đổi tên',
            deleteTitle: 'Xóa đoạn chat',
            fabOpenAria: 'Mở khung chat Trợ lý AI',
            fabCloseAria: 'Đóng khung chat Trợ lý AI',
            fabTitle: 'Hỏi Trợ lý AI (kéo thả để di chuyển)',
            promptRoom: 'Gợi ý giúp mình 5 tên phòng chat dễ thương, vui nhộn và 3 mã PIN / mật khẩu an toàn, dễ nhớ trên ClSend nhé!',
            promptPwa: 'Hướng dẫn chi tiết cách cài ứng dụng ClSend (PWA) trên iOS, Android và Windows giúp mình nhé!',
            promptLan: 'Sao truyền file LAN trên ClSend 2 máy không thấy nhau? Chỉ mình cách khắc phục nhé!',
            diagBadgeOk: 'Ổn định',
            diagBadgeWarn: 'Lưu ý',
            diagBadgeErr: 'Cần kiểm tra',
            diagBadgeOffline: 'Mất mạng',
            diagBadgeCount: '{n} lỗi',
            diagSummaryTitle: 'Sẵn sàng kiểm tra sâu hệ thống',
            diagSummaryHint: 'Kiểm tra kết nối API, Supabase, STUN/NAT, báo hiệu P2P, Service Worker, IndexedDB và quyền thiết bị.',
            diagLogsTitle: 'Nhật ký lỗi & cảnh báo chậm',
            diagClear: 'Xóa log',
            diagEmpty: 'Chưa ghi nhận lỗi nào trong mục này.',
            diagEmptySlow: 'Chưa có yêu cầu mạng nào phản hồi chậm (>2.5s).',
            diagRescan: 'Quét sâu lại',
            diagScanning: 'Đang quét...',
            diagCopy: 'Sao chép báo cáo sâu',
            diagCopied: 'Đã sao chép báo cáo sâu!',
            diagFilterAll: 'Tất cả',
            diagFilterNet: 'Mạng',
            diagFilterJs: 'JS',
            diagFilterConsole: 'Console',
            diagFilterRes: 'Tài nguyên',
            diagFilterSlow: 'Chậm',
            fileTooLarge: 'Tệp **{name}** vượt quá giới hạn **8 MB** cho mỗi lần tóm tắt. Bạn chọn tệp nhỏ hơn nhé!',
            fileReadError: 'Không đọc được tệp **{name}**. Bạn thử lại giúp mình nhé.',
            fileEmptyError: 'Tệp đính kèm đang trống hoặc không hợp lệ.',
            serverFileError: 'Hiện chưa kết nối được tới máy chủ để đọc tệp đính kèm. Bạn thử lại sau giây lát nhé!',
            rateLimitedWait: 'Hệ thống AI miễn phí đang tạm giới hạn lượt gửi (vui lòng đợi khoảng {s} giây rồi thử lại nhé!).',
            rateLimited: 'Hệ thống AI miễn phí đang tạm giới hạn lượt gửi. Bạn thử lại sau giây lát nhé!',
            busyError: 'Các nguồn AI đang tạm bận hoặc hết lượt. Bạn đợi ít giây rồi thử lại hoặc mở tab "Chẩn đoán lỗi" nhé!',
            emptyReplyError: 'Mình chưa nhận được phản hồi từ AI, bạn thử hỏi lại giúp mình nhé.'
          },
          en: {
            title: 'ClSend AI Assistant',
            subtitleMulti: 'Multi-provider · Multilingual',
            multiLang: 'Multilingual',
            subtitleDiag: 'Diagnostics & report copy',
            newChat: 'New chat',
            searchPlaceholder: 'Search chats...',
            searchAria: 'Search saved chats',
            savedCount: '{n} saved',
            clearAll: 'Clear all',
            clearAllConfirm: 'Confirm?',
            clearedAll: 'All history cleared',
            savedToast: 'Chat saved',
            savedPinnedToast: 'Saved & pinned ✓',
            unpinnedToast: 'Chat unpinned',
            needMsgToSave: 'Send a message first to save this chat',
            sidebarToggleTitle: 'Toggle saved chats',
            saveTitle: 'Save & pin current chat',
            savePinnedTitle: 'Saved & pinned (click to unpin)',
            resetPosTitle: 'Reset AI button position',
            closeTitle: 'Close chat',
            tabChat: 'AI Chat',
            tabDiag: 'Diagnostics',
            tabsAria: 'Select mode',
            quickbarAria: 'Quick actions',
            quickSummarize: 'Summarize file',
            quickRoom: 'Room & PIN',
            quickPwa: 'Install App',
            quickLan: 'LAN Help',
            inputPlaceholder: 'Ask AI, drop a file, or Ctrl+V... (Shift/Ctrl+Enter new line)',
            inputAria: 'Type a message for the AI assistant',
            attachTitle: 'Attach an image (or Ctrl+V), PDF, Word, Excel, or TXT',
            attachAria: 'Attach document or image',
            attachClearTitle: 'Remove attachment',
            sendTitle: 'Send message',
            sendAria: 'Send message',
            welcomeTitle: 'Hello! How can I help?',
            welcomeSub: 'Ask anything, render math formulas, Ctrl+V paste images, drop PDF/Word/Excel/TXT files, or ask me to switch ClSend pages!',
            cardSummarizeTitle: 'Summarize a document',
            cardSummarizeDesc: 'Pick or drop PDF, Word, Excel, TXT, or image',
            cardRoomTitle: 'Room names & PINs',
            cardRoomDesc: 'Creative names & memorable safe PINs',
            cardPwaTitle: 'Install ClSend App',
            cardPwaDesc: 'Quick guide for iOS, Android & PC',
            cardLanTitle: 'Fix LAN transfer',
            cardLanDesc: 'Devices not showing up on same Wi-Fi',
            roleUser: 'You',
            roleAssistant: 'ClSend AI',
            copy: 'Copy',
            copied: 'Copied ✓',
            typingAria: 'AI is replying',
            fileSummaryLabel: 'File summary',
            imageAnalyzeLabel: 'Analyze image',
            copyLatex: 'Copy LaTeX',
            mathLabel: 'Formula',
            navigatedPrefix: 'Switched to',
            openPagePrefix: 'Open page',
            untitledChat: 'New chat',
            msgUnit: 'msgs',
            pinnedGroup: 'Pinned',
            recentGroup: 'Recent',
            historyGroup: 'Saved history',
            emptySearch: 'No matching chats found.',
            emptyHistory: 'No saved chats yet. Conversations are saved here automatically!',
            pinTitle: 'Pin chat',
            unpinTitle: 'Unpin',
            renameTitle: 'Rename',
            deleteTitle: 'Delete chat',
            fabOpenAria: 'Open AI Assistant chat',
            fabCloseAria: 'Close AI Assistant chat',
            fabTitle: 'Ask AI Assistant (drag to move)',
            promptRoom: 'Suggest 5 cute & fun chat room names and 3 safe, memorable PINs/passwords for ClSend.',
            promptPwa: 'How do I install ClSend as a PWA app on iOS, Android, and Windows?',
            promptLan: 'Why can devices not see each other during LAN file transfer on ClSend, and how do I fix it?',
            diagBadgeOk: 'Healthy',
            diagBadgeWarn: 'Notice',
            diagBadgeErr: 'Check',
            diagBadgeOffline: 'Offline',
            diagBadgeCount: '{n} errors',
            diagSummaryTitle: 'Ready for deep system check',
            diagSummaryHint: 'Checks API, Supabase, STUN/NAT, P2P signaling, Service Worker, IndexedDB, and device permissions.',
            diagLogsTitle: 'Error & slow request logs',
            diagClear: 'Clear logs',
            diagEmpty: 'No errors recorded yet.',
            diagEmptySlow: 'No slow network requests (>2.5s) yet.',
            diagRescan: 'Rescan',
            diagScanning: 'Scanning...',
            diagCopy: 'Copy deep report',
            diagCopied: 'Deep report copied!',
            diagFilterAll: 'All',
            diagFilterNet: 'Network',
            diagFilterJs: 'JS',
            diagFilterConsole: 'Console',
            diagFilterRes: 'Resources',
            diagFilterSlow: 'Slow',
            fileTooLarge: 'File **{name}** exceeds the **8 MB** summary limit. Please choose a smaller file!',
            fileReadError: 'Could not read **{name}**. Please try again.',
            fileEmptyError: 'The attached file is empty or invalid.',
            serverFileError: 'Cannot reach the server to read the attached file right now. Please try again in a moment!',
            rateLimitedWait: 'Free AI is briefly rate-limited (please wait about {s}s and try again).',
            rateLimited: 'Free AI is briefly rate-limited. Please try again in a moment!',
            busyError: 'AI providers are temporarily busy or rate-limited. Wait a few seconds and try again, or open the Diagnostics tab!',
            emptyReplyError: 'No response received from AI. Please try asking again.'
          },
          'zh-CN': {
            title: 'ClSend AI 助手',
            subtitleMulti: '多源 · 多语言',
            multiLang: '多语言',
            subtitleDiag: '系统诊断与报告复制',
            newChat: '新对话',
            searchPlaceholder: '搜索对话...',
            searchAria: '搜索已保存的对话',
            savedCount: '已保存 {n} 条',
            clearAll: '清空全部',
            clearAllConfirm: '确定？',
            clearedAll: '已清空所有记录',
            savedToast: '已保存对话',
            savedPinnedToast: '已保存并置顶 ✓',
            unpinnedToast: '已取消置顶',
            needMsgToSave: '请先发送一条消息再保存',
            sidebarToggleTitle: '显示/隐藏历史对话',
            saveTitle: '保存并置顶当前对话',
            savePinnedTitle: '已置顶（点击取消）',
            resetPosTitle: '重置 AI 按钮位置',
            closeTitle: '关闭聊天',
            tabChat: 'AI 聊天',
            tabDiag: '故障诊断',
            tabsAria: '选择模式',
            quickbarAria: '快捷操作',
            quickSummarize: '文档摘要',
            quickRoom: '房间名 & PIN',
            quickPwa: '安装应用',
            quickLan: 'LAN 帮助',
            inputPlaceholder: '向 AI 提问、拖放文档或 Ctrl+V... (Shift/Ctrl+Enter 换行)',
            inputAria: '输入给 AI 助手的问题',
            attachTitle: '附加图片（或 Ctrl+V）、PDF、Word、Excel、TXT',
            attachAria: '附加文档或图片',
            attachClearTitle: '移除附件',
            sendTitle: '发送消息',
            sendAria: '发送消息',
            welcomeTitle: '你好！今天我能帮你什么？',
            welcomeSub: '自由提问、渲染数学公式、Ctrl+V 粘贴图片、拖放 PDF/Word/Excel/TXT 文档，或让我为你切换 ClSend 页面！',
            cardSummarizeTitle: '文档摘要',
            cardSummarizeDesc: '选择或拖放 PDF、Word、Excel、TXT 或图片',
            cardRoomTitle: '房间名与 PIN',
            cardRoomDesc: '有趣的房间名与安全易记 PIN',
            cardPwaTitle: '安装 ClSend 应用',
            cardPwaDesc: 'iOS、Android 与 Windows 快捷指南',
            cardLanTitle: '修复 LAN 传输',
            cardLanDesc: '同一 Wi-Fi 下找不到设备',
            roleUser: '你',
            roleAssistant: 'ClSend AI 助手',
            copy: '复制',
            copied: '已复制 ✓',
            typingAria: 'AI 正在回复',
            fileSummaryLabel: '文件摘要',
            imageAnalyzeLabel: '分析图片',
            copyLatex: '复制 LaTeX',
            mathLabel: '公式',
            navigatedPrefix: '已切换到',
            openPagePrefix: '打开页面',
            untitledChat: '新对话',
            msgUnit: '条',
            pinnedGroup: '已置顶',
            recentGroup: '最近',
            historyGroup: '历史记录',
            emptySearch: '未找到匹配的对话。',
            emptyHistory: '暂无保存的对话，聊天会自动保存在这里！',
            pinTitle: '置顶对话',
            unpinTitle: '取消置顶',
            renameTitle: '重命名',
            deleteTitle: '删除对话',
            fabOpenAria: '打开 AI 助手聊天',
            fabCloseAria: '关闭 AI 助手聊天',
            fabTitle: '询问 AI 助手（可拖动）',
            promptRoom: '请帮我推荐 5 个有趣可爱的 ClSend 聊天室名称，以及 3 个安全易记的 PIN/密码。',
            promptPwa: '如何在 iOS、Android 和 Windows 上安装 ClSend PWA 应用？',
            promptLan: '为什么 ClSend 局域网传文件看不到对方设备？怎么解决？',
            diagBadgeOk: '正常',
            diagBadgeWarn: '提示',
            diagBadgeErr: '需检查',
            diagBadgeOffline: '离线',
            diagBadgeCount: '{n} 个错误',
            diagSummaryTitle: '准备进行深度系统检测',
            diagSummaryHint: '检测 API、Supabase、STUN/NAT、P2P 信令、Service Worker、IndexedDB 和设备权限。',
            diagLogsTitle: '错误与慢请求日志',
            diagClear: '清除日志',
            diagEmpty: '当前分类暂无错误记录。',
            diagEmptySlow: '暂无超过 2.5s 的慢请求。',
            diagRescan: '重新检测',
            diagScanning: '检测中...',
            diagCopy: '复制深度报告',
            diagCopied: '已复制深度报告！',
            diagFilterAll: '全部',
            diagFilterNet: '网络',
            diagFilterJs: 'JS',
            diagFilterConsole: '控制台',
            diagFilterRes: '资源',
            diagFilterSlow: '较慢',
            fileTooLarge: '文件 **{name}** 超过 **8 MB** 摘要限制，请选择更小的文件！',
            fileReadError: '无法读取文件 **{name}**，请重试。',
            fileEmptyError: '附件为空或无效。',
            serverFileError: '暂时无法连接服务器读取附件，请稍后重试！',
            rateLimitedWait: '免费 AI 当前请求受限（请等待约 {s} 秒后再试）。',
            rateLimited: '免费 AI 当前请求受限，请稍后重试！',
            busyError: 'AI 服务暂时繁忙或已达上限，请稍后再试或查看“故障诊断”标签！',
            emptyReplyError: '未收到 AI 回复，请重新提问。'
          }
        };

        var AI_RTL_SET = { ar: true, fa: true, he: true, ur: true };

        function getUserLangHint() {
          try {
            var saved = localStorage.getItem('app_language');
            if (saved && saved.trim()) return saved.trim();
            return String(document.documentElement.lang || navigator.language || 'vi').trim();
          } catch (e) {
            return 'vi';
          }
        }

        function getActiveAiLang() {
          if (window.__CLSEND_AI_I18N__ && window.__CLSEND_AI_I18N__.lang) {
            return String(window.__CLSEND_AI_I18N__.lang);
          }
          var raw = getUserLangHint().toLowerCase();
          if (raw.indexOf('zh-tw') === 0 || raw.indexOf('zh_tw') === 0 || raw.indexOf('zh-hk') === 0) return 'zh-TW';
          if (raw.indexOf('zh') === 0) return 'zh-CN';
          if (raw.indexOf('vi') === 0) return 'vi';
          return raw.split(/[-_]/)[0] || 'en';
        }

        function getActiveAiLocaleTag() {
          if (window.__CLSEND_AI_I18N__ && window.__CLSEND_AI_I18N__.locale) {
            return String(window.__CLSEND_AI_I18N__.locale);
          }
          var l = getActiveAiLang();
          if (l === 'vi') return 'vi-VN';
          if (l === 'zh-CN' || l === 'zh-TW') return l;
          return 'en-US';
        }

        function getActiveAiStrings() {
          if (window.__CLSEND_AI_I18N__ && window.__CLSEND_AI_I18N__.strings) {
            return window.__CLSEND_AI_I18N__.strings;
          }
          var l = getActiveAiLang();
          if (AI_BOOTSTRAP_LOCALES[l]) return AI_BOOTSTRAP_LOCALES[l];
          return AI_BOOTSTRAP_LOCALES.en;
        }

        function aiT(key, vars) {
          var dict = getActiveAiStrings();
          var val = (dict && dict[key]) || AI_BOOTSTRAP_LOCALES.en[key] || AI_BOOTSTRAP_LOCALES.vi[key] || '';
          if (vars) {
            for (var k in vars) {
              if (Object.prototype.hasOwnProperty.call(vars, k)) {
                val = val.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]));
              }
            }
          }
          return val;
        }

        function applyAiWidgetLocale() {
          var lang = getActiveAiLang();
          var isRtl = Boolean(
            (window.__CLSEND_AI_I18N__ && window.__CLSEND_AI_I18N__.dir === 'rtl') ||
            AI_RTL_SET[lang]
          );
          if (panel) {
            panel.setAttribute('aria-label', aiT('title'));
            panel.setAttribute('dir', isRtl ? 'rtl' : 'ltr');
          }
          if (sidebarEl) sidebarEl.setAttribute('aria-label', aiT('historyGroup'));
          var titleHeading = panel.querySelector ? panel.querySelector('.clsend-ai-title') : null;
          if (titleHeading) titleHeading.textContent = aiT('title');
          if (newChatBtn) {
            var newChatSpan = newChatBtn.querySelector ? newChatBtn.querySelector('span') : null;
            if (newChatSpan) newChatSpan.textContent = aiT('newChat');
          }
          if (searchInputEl) {
            searchInputEl.placeholder = aiT('searchPlaceholder');
            searchInputEl.setAttribute('aria-label', aiT('searchAria'));
          }
          if (clearAllBtn && !clearAllArmed) clearAllBtn.textContent = aiT('clearAll');
          if (sidebarToggleBtn) {
            sidebarToggleBtn.title = aiT('sidebarToggleTitle');
            sidebarToggleBtn.setAttribute('aria-label', aiT('sidebarToggleTitle'));
          }
          if (resetPosBtn) {
            resetPosBtn.title = aiT('resetPosTitle');
            resetPosBtn.setAttribute('aria-label', aiT('resetPosTitle'));
          }
          if (resetBtn) {
            resetBtn.title = aiT('newChat');
            resetBtn.setAttribute('aria-label', aiT('newChat'));
          }
          if (closeBtn) {
            closeBtn.title = aiT('closeTitle');
            closeBtn.setAttribute('aria-label', aiT('closeTitle'));
          }
          if (modeChatBtn) modeChatBtn.textContent = aiT('tabChat');
          if (modeDiagBtn) modeDiagBtn.textContent = aiT('tabDiag');
          var modeGroup = panel.querySelector ? panel.querySelector('.clsend-ai-mode-group') : null;
          if (modeGroup) modeGroup.setAttribute('aria-label', aiT('tabsAria'));
          if (quickbarEl) {
            quickbarEl.setAttribute('aria-label', aiT('quickbarAria'));
            var qBtns = quickbarEl.querySelectorAll('.clsend-ai-quick-btn');
            var qMap = {
              summarize: 'quickSummarize',
              room: 'quickRoom',
              pwa: 'quickPwa',
              lan: 'quickLan'
            };
            for (var qi = 0; qi < qBtns.length; qi++) {
              var qAct = qBtns[qi].getAttribute('data-ai-action');
              if (qMap[qAct]) qBtns[qi].textContent = aiT(qMap[qAct]);
            }
          }
          if (attachBtn) {
            attachBtn.title = aiT('attachTitle');
            attachBtn.setAttribute('aria-label', aiT('attachAria'));
          }
          if (attachClearBtn) {
            attachClearBtn.title = aiT('attachClearTitle');
            attachClearBtn.setAttribute('aria-label', aiT('attachClearTitle'));
          }
          if (inputEl) {
            inputEl.placeholder = aiT('inputPlaceholder');
            inputEl.setAttribute('aria-label', aiT('inputAria'));
          }
          if (sendBtn) {
            sendBtn.title = aiT('sendTitle');
            sendBtn.setAttribute('aria-label', aiT('sendAria'));
          }
          if (toggleBtn) {
            toggleBtn.title = aiT('fabTitle');
            toggleBtn.setAttribute('aria-label', isOpen ? aiT('fabCloseAria') : aiT('fabOpenAria'));
          }
          if (subtitleEl) {
            subtitleEl.textContent = activeTabMode === 'diag'
              ? aiT('subtitleDiag')
              : (lastProviderLabel ? lastProviderLabel + ' · ' + aiT('multiLang') : aiT('subtitleMulti'));
          }
          if (diagSummaryTitleEl && lastDiagGroups.length === 0) {
            diagSummaryTitleEl.textContent = aiT('diagSummaryTitle');
          }
          if (diagSummaryHintEl && lastDiagGroups.length === 0) {
            diagSummaryHintEl.textContent = aiT('diagSummaryHint');
          }
          var diagLogsHeading = diagViewEl && diagViewEl.querySelector ? diagViewEl.querySelector('.clsend-diag-section-title') : null;
          if (diagLogsHeading) diagLogsHeading.textContent = aiT('diagLogsTitle');
          if (diagClearBtn) diagClearBtn.textContent = aiT('diagClear');
          if (diagRescanBtn) diagRescanBtn.textContent = diagIsScanning ? aiT('diagScanning') : aiT('diagRescan');
          if (diagCopyBtn) diagCopyBtn.textContent = aiT('diagCopy');
          if (diagFiltersEl) {
            var dfBtns = diagFiltersEl.querySelectorAll('.clsend-diag-filter-btn');
            var dfMap = {
              all: 'diagFilterAll',
              network: 'diagFilterNet',
              js: 'diagFilterJs',
              console: 'diagFilterConsole',
              resource: 'diagFilterRes',
              slow: 'diagFilterSlow'
            };
            for (var dfi = 0; dfi < dfBtns.length; dfi++) {
              var dfKey = dfBtns[dfi].getAttribute('data-diag-filter');
              if (dfMap[dfKey]) dfBtns[dfi].textContent = aiT(dfMap[dfKey]);
            }
          }
          updateSaveHeaderBtnState();
          updateDiagBadge();
          renderDiagnosticsLogs();
          renderSessionList();
          if (messagesEl && messagesEl.querySelector && messagesEl.querySelector('.clsend-ai-welcome')) {
            renderWelcomeState();
          }
        }

        var MAX_CLIENT_FILE_BYTES = 8 * 1024 * 1024;
        var pendingAttachment = null;

        var isOpen = false;
        var isSending = false;
        var history = [];
        var lastProviderLabel = '';
        var PROVIDER_LABELS = {
          groq: 'Groq',
          gemini: 'Gemini',
          zai: 'Z.AI (GLM)',
          openrouter: 'OpenRouter',
          openai: 'OpenAI',
          gemma: 'Gemma 4'
        };
        var activeTabMode = 'chat';
        try {
          if (localStorage.getItem(MODE_STORAGE_KEY) === 'diag') {
            activeTabMode = 'diag';
          }
        } catch (e) {}

        var capturedErrors = [];
        var slowRequests = [];
        var lastDiagGroups = [];
        var lastDiagRecommendations = [];
        var lastDiagVerdict = { tone: 'is-ok', title: 'Hệ thống ổn định', hint: 'Chưa phát hiện vấn đề bất thường.' };
        var activeDiagFilter = 'all';
        var diagScanSeq = 0;
        var diagIsScanning = false;
        var copyResetTimer = null;

        function formatNowTime() {
          try {
            return new Date().toLocaleTimeString('vi-VN', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit'
            });
          } catch (e) {
            return '';
          }
        }

        function sanitizeDiagText(raw) {
          var s = String(raw || '');
          // Redact bearer tokens and sensitive query parameter values before displaying or copying
          s = s.replace(/(Bearer\s+)[A-Za-z0-9._\-~+/]+=*/gi, '$1[đã-ẩn]');
          s = s.replace(
            /([?&](?:access_token|refresh_token|id_token|token|apikey|api_key|key|secret|password|passwd|code|nonce|sig|signature|authorization)=)[^&\s#]*/gi,
            '$1[đã-ẩn]'
          );
          return s;
        }

        function sourceToDiagCategory(source) {
          var s = String(source || '').toLowerCase();
          if (s.indexOf('http') !== -1 || s.indexOf('mạng') !== -1 || s.indexOf('network') !== -1) return 'network';
          if (s.indexOf('js') !== -1 || s.indexOf('promise') !== -1) return 'js';
          if (s.indexOf('console') !== -1) return 'console';
          if (s.indexOf('tài nguyên') !== -1 || s.indexOf('resource') !== -1) return 'resource';
          return 'js';
        }

        function pushCapturedError(source, detail, extraDetail) {
          var text = sanitizeDiagText(detail || '').trim();
          if (
            !text ||
            text.indexOf('@vite/client') !== -1 ||
            text.indexOf('[vite] failed to connect to websocket') !== -1 ||
            text.indexOf('WebSocket closed without opened') !== -1
          ) {
            return;
          }
          text = text.slice(0, 320);
          var cleanExtra = extraDetail ? sanitizeDiagText(extraDetail).trim().slice(0, 220) : '';
          var category = sourceToDiagCategory(source);
          var nowStr = formatNowTime();

          for (var i = 0; i < capturedErrors.length; i++) {
            if (capturedErrors[i].message === text && capturedErrors[i].source === source) {
              capturedErrors[i].time = nowStr;
              capturedErrors[i].count = (capturedErrors[i].count || 1) + 1;
              if (cleanExtra && !capturedErrors[i].detail) capturedErrors[i].detail = cleanExtra;
              var moved = capturedErrors.splice(i, 1)[0];
              capturedErrors.unshift(moved);
              renderDiagnosticsLogs();
              updateDiagBadge();
              return;
            }
          }

          capturedErrors.unshift({
            time: nowStr,
            firstTime: nowStr,
            source: source,
            category: category,
            message: text,
            detail: cleanExtra,
            count: 1
          });
          if (capturedErrors.length > 40) {
            capturedErrors.length = 40;
          }
          renderDiagnosticsLogs();
          updateDiagBadge();
        }

        function pushSlowRequest(urlStr, ms, status) {
          var cleanUrl = sanitizeDiagText(urlStr || '').slice(0, 160);
          if (!cleanUrl) return;
          var nowStr = formatNowTime();
          slowRequests.unshift({
            time: nowStr,
            source: 'Chậm · ' + ms + 'ms' + (status ? ' (HTTP ' + status + ')' : ''),
            category: 'slow',
            message: cleanUrl,
            detail: '',
            count: 1
          });
          if (slowRequests.length > 10) {
            slowRequests.length = 10;
          }
          if (activeDiagFilter === 'slow' || activeDiagFilter === 'all') {
            renderDiagnosticsLogs();
          }
        }

        // Capture runtime JS errors (with stack snippet), unhandled promises, console errors, and failed/slow API calls
        window.addEventListener('error', function (event) {
          if (!event) return;
          if (event.message) {
            var loc = event.filename ? ' (' + event.filename.split('/').pop() + ':' + (event.lineno || 0) + (event.colno ? ':' + event.colno : '') + ')' : '';
            var stackLine = '';
            if (event.error && event.error.stack) {
              var sLines = String(event.error.stack).split('\n');
              stackLine = (sLines[1] || sLines[0] || '').trim();
            }
            pushCapturedError('JS', event.message + loc, stackLine);
          } else if (event.target && (event.target.src || event.target.href)) {
            var tag = event.target.tagName ? String(event.target.tagName).toUpperCase() : 'RES';
            pushCapturedError('Tài nguyên', '[' + tag + '] Không tải được: ' + (event.target.src || event.target.href));
          }
        }, true);

        window.addEventListener('unhandledrejection', function (event) {
          if (!event || !event.reason) return;
          var reason = event.reason;
          var namePrefix = reason && reason.name && reason.name !== 'Error' ? reason.name + ': ' : '';
          var msg = typeof reason === 'string'
            ? reason
            : namePrefix + (reason.message || String(reason));
          var stackLine = '';
          if (reason && reason.stack) {
            var sLines = String(reason.stack).split('\n');
            stackLine = (sLines[1] || '').trim();
          }
          pushCapturedError('Promise', msg, stackLine);
        });

        try {
          var prevConsoleError = console.error;
          console.error = function () {
            var args = Array.prototype.slice.call(arguments);
            var joined = args.map(function (a) {
              if (typeof a === 'string') return a;
              if (a && typeof a === 'object') return a.message || String(a);
              return String(a);
            }).join(' ');
            pushCapturedError('Console', joined);
            return prevConsoleError.apply(console, args);
          };
        } catch (e) {}

        try {
          if (typeof window.fetch === 'function') {
            var origFetch = window.fetch.bind(window);
            window.fetch = function (resource, init) {
              var urlStr = typeof resource === 'string' ? resource : (resource && resource.url ? resource.url : '');
              var isOptionalLanAgentProbe =
                urlStr.indexOf('127.0.0.1:53317') !== -1 ||
                urlStr.indexOf('localhost:53317') !== -1;
              var isDiagInternal =
                urlStr.indexOf('__clsend_diag_ping') !== -1 ||
                urlStr.indexOf('__clsend_diag_probe') !== -1;
              var skipLog = isOptionalLanAgentProbe || isDiagInternal;
              var startedAt = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
              return origFetch(resource, init).then(
                function (res) {
                  var elapsed = Math.round(((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - startedAt);
                  if (!skipLog && res) {
                    if (!res.ok && res.status >= 400) {
                      pushCapturedError('HTTP ' + res.status, urlStr.slice(0, 160), 'Thời gian phản hồi: ' + elapsed + ' ms');
                    } else if (elapsed >= 2500) {
                      pushSlowRequest(urlStr, elapsed, res.status);
                    }
                  }
                  return res;
                },
                function (err) {
                  var elapsed = Math.round(((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - startedAt);
                  var errMsg = err && err.message ? String(err.message) : String(err || '');
                  var isBenignFingerprintAbort =
                    urlStr.indexOf('/api/network-fingerprint') !== -1 &&
                    ((err && err.name === 'AbortError') ||
                      err === 'timeout' ||
                      errMsg.toLowerCase().indexOf('abort') !== -1 ||
                      errMsg.toLowerCase().indexOf('timeout') !== -1);
                  if (!skipLog && !isBenignFingerprintAbort) {
                    pushCapturedError('Mạng', (err && err.message ? err.message : 'Lỗi kết nối') + ' -> ' + urlStr.slice(0, 140), 'Sau ' + elapsed + ' ms');
                  }
                  throw err;
                }
              );
            };
          }
        } catch (e) {}

        function updateDiagBadge() {
          if (!diagBadgeEl) return;
          var count = capturedErrors.length;
          var offline = typeof navigator !== 'undefined' && navigator.onLine === false;
          diagBadgeEl.classList.remove('has-issues', 'has-errors');
          if (offline) {
            diagBadgeEl.textContent = aiT('diagBadgeOffline');
            diagBadgeEl.classList.add('has-errors');
          } else if (lastDiagVerdict && lastDiagVerdict.tone === 'is-err') {
            diagBadgeEl.textContent = count > 0 ? aiT('diagBadgeCount', { n: count }) : aiT('diagBadgeErr');
            diagBadgeEl.classList.add('has-errors');
          } else if (count > 0) {
            diagBadgeEl.textContent = aiT('diagBadgeCount', { n: count });
            diagBadgeEl.classList.add('has-issues');
          } else if (lastDiagVerdict && lastDiagVerdict.tone === 'is-warn') {
            diagBadgeEl.textContent = aiT('diagBadgeWarn');
            diagBadgeEl.classList.add('has-issues');
          } else {
            diagBadgeEl.textContent = aiT('diagBadgeOk');
          }
        }

        function renderDiagSummary() {
          if (!diagSummaryEl || !diagSummaryTitleEl || !diagSummaryHintEl) return;
          diagSummaryEl.classList.remove('is-warn', 'is-err');
          if (lastDiagVerdict.tone === 'is-err') diagSummaryEl.classList.add('is-err');
          else if (lastDiagVerdict.tone === 'is-warn') diagSummaryEl.classList.add('is-warn');
          diagSummaryTitleEl.textContent = lastDiagVerdict.title;
          diagSummaryHintEl.textContent = lastDiagVerdict.hint;
        }

        function renderDiagnosticsLogs() {
          if (!diagLogsEl) return;
          while (diagLogsEl.firstChild) {
            diagLogsEl.removeChild(diagLogsEl.firstChild);
          }

          var sourceList = [];
          if (activeDiagFilter === 'slow') {
            sourceList = slowRequests.slice();
          } else if (activeDiagFilter === 'all') {
            sourceList = capturedErrors.concat(slowRequests.slice(0, 4));
          } else {
            for (var f = 0; f < capturedErrors.length; f++) {
              if (capturedErrors[f].category === activeDiagFilter) {
                sourceList.push(capturedErrors[f]);
              }
            }
          }

          if (sourceList.length === 0) {
            var emptyP = document.createElement('p');
            emptyP.className = 'clsend-diag-empty';
            emptyP.textContent = activeDiagFilter === 'slow'
              ? aiT('diagEmptySlow')
              : aiT('diagEmpty');
            diagLogsEl.appendChild(emptyP);
            return;
          }
          for (var i = 0; i < sourceList.length; i++) {
            var entry = sourceList[i];
            var row = document.createElement('div');
            row.className = 'clsend-diag-log-entry';

            var timeSpan = document.createElement('span');
            timeSpan.className = 'clsend-diag-log-time' + (entry.category === 'slow' ? ' is-slow' : '');
            timeSpan.textContent = '[' + entry.time + ' · ' + entry.source + ']';
            row.appendChild(timeSpan);

            if (entry.count && entry.count > 1) {
              var countSpan = document.createElement('span');
              countSpan.className = 'clsend-diag-log-count';
              countSpan.textContent = '×' + entry.count;
              row.appendChild(countSpan);
            }

            row.appendChild(document.createTextNode(entry.message));

            if (entry.detail) {
              var detailSpan = document.createElement('span');
              detailSpan.className = 'clsend-diag-log-detail';
              detailSpan.textContent = entry.detail;
              row.appendChild(detailSpan);
            }

            diagLogsEl.appendChild(row);
          }
        }

        function renderGroupedChecks(groups) {
          if (!diagChecksEl) return;
          while (diagChecksEl.firstChild) {
            diagChecksEl.removeChild(diagChecksEl.firstChild);
          }
          for (var g = 0; g < groups.length; g++) {
            var group = groups[g];
            var wrap = document.createElement('div');
            wrap.className = 'clsend-diag-group';
            if (g > 0) wrap.style.marginTop = '10px';

            var heading = document.createElement('p');
            heading.className = 'clsend-diag-section-title';
            heading.textContent = group.title;
            wrap.appendChild(heading);

            var list = document.createElement('div');
            list.className = 'clsend-diag-list';
            for (var i = 0; i < group.items.length; i++) {
              var item = group.items[i];
              var row = document.createElement('div');
              row.className = 'clsend-diag-item';

              var left = document.createElement('div');
              left.className = 'clsend-diag-item-left';

              var lbl = document.createElement('span');
              lbl.className = 'clsend-diag-item-label';
              lbl.textContent = item.label;
              left.appendChild(lbl);

              if (item.sub) {
                var sub = document.createElement('span');
                sub.className = 'clsend-diag-item-sub';
                sub.textContent = item.sub;
                left.appendChild(sub);
              }

              var val = document.createElement('span');
              val.className = 'clsend-diag-item-val ' + (item.tone || '');
              val.textContent = item.value;

              row.appendChild(left);
              row.appendChild(val);
              list.appendChild(row);
            }
            wrap.appendChild(list);
            diagChecksEl.appendChild(wrap);
          }
        }

        function fetchWithTimeout(url, options, timeoutMs) {
          var opts = options || {};
          var controller = typeof AbortController === 'function' ? new AbortController() : null;
          var timer = null;
          if (controller) {
            opts.signal = controller.signal;
            timer = setTimeout(function () {
              try { controller.abort('timeout'); } catch (e) {}
            }, timeoutMs || 4500);
          }
          return fetch(url, opts).finally(function () {
            if (timer) clearTimeout(timer);
          });
        }

        function probeIndexedDb() {
          return new Promise(function (resolve) {
            if (typeof window.indexedDB === 'undefined') {
              resolve({ ok: false, label: 'Không hỗ trợ', tone: 'is-warn' });
              return;
            }
            var settled = false;
            var done = function (res) {
              if (settled) return;
              settled = true;
              clearTimeout(guard);
              resolve(res);
            };
            var guard = setTimeout(function () {
              done({ ok: false, label: 'Quá thời gian phản hồi', tone: 'is-warn' });
            }, 2500);

            try {
              var dbName = '__clsend_diag_idb';
              var req = window.indexedDB.open(dbName, 1);
              req.onupgradeneeded = function () {
                try {
                  if (!req.result.objectStoreNames.contains('probe')) {
                    req.result.createObjectStore('probe');
                  }
                } catch (e) {}
              };
              req.onerror = function () {
                done({ ok: false, label: 'Bị chặn / Lỗi mở', tone: 'is-err' });
              };
              req.onsuccess = function () {
                var idb = req.result;
                try {
                  var tx = idb.transaction('probe', 'readwrite');
                  var store = tx.objectStore('probe');
                  store.put('ok', 'k');
                  store.delete('k');
                  tx.oncomplete = function () {
                    try { idb.close(); } catch (e) {}
                    try { window.indexedDB.deleteDatabase(dbName); } catch (e) {}
                    done({ ok: true, label: 'Đọc/ghi tốt', tone: 'is-ok' });
                  };
                  tx.onerror = function () {
                    try { idb.close(); } catch (e) {}
                    done({ ok: false, label: 'Lỗi ghi dữ liệu', tone: 'is-err' });
                  };
                } catch (e) {
                  try { idb.close(); } catch (err) {}
                  done({ ok: false, label: 'Không tạo được transaction', tone: 'is-warn' });
                }
              };
            } catch (e) {
              done({ ok: false, label: 'Bị hạn chế', tone: 'is-err' });
            }
          });
        }

        function probeStunConnectivity() {
          return new Promise(function (resolve) {
            if (typeof window.RTCPeerConnection !== 'function') {
              resolve({ value: 'Không hỗ trợ', sub: 'Trình duyệt không có WebRTC', tone: 'is-err', srflx: 0, host: 0, relay: 0 });
              return;
            }
            var hostCount = 0;
            var srflxCount = 0;
            var relayCount = 0;
            var started = performance.now();
            var pc = null;
            var finished = false;

            var finish = function () {
              if (finished) return;
              finished = true;
              clearTimeout(timer);
              if (pc) {
                try { pc.onicecandidate = null; pc.onicegatheringstatechange = null; pc.close(); } catch (e) {}
              }
              var ms = Math.max(1, Math.round(performance.now() - started));
              var sub = 'host: ' + hostCount + ' · srflx: ' + srflxCount + ' · relay: ' + relayCount;
              if (srflxCount > 0 || relayCount > 0) {
                resolve({ value: 'Tốt · ' + ms + ' ms', sub: sub + ' (NAT xuyên tường OK)', tone: 'is-ok', srflx: srflxCount, host: hostCount, relay: relayCount });
              } else if (hostCount > 0) {
                resolve({ value: 'Chỉ LAN', sub: sub + ' (STUN bị chặn/chậm)', tone: 'is-warn', srflx: 0, host: hostCount, relay: 0 });
              } else {
                resolve({ value: 'Không lấy được ICE', sub: sub + ' (Tường lửa/VPN chặn UDP?)', tone: 'is-err', srflx: 0, host: 0, relay: 0 });
              }
            };

            var timer = setTimeout(finish, 2800);
            try {
              pc = new window.RTCPeerConnection({
                iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
              });
              pc.createDataChannel('__diag');
              pc.onicecandidate = function (ev) {
                if (!ev || !ev.candidate) {
                  if (ev && !ev.candidate) finish();
                  return;
                }
                var c = String(ev.candidate.candidate || '');
                if (c.indexOf(' typ host') !== -1) hostCount++;
                else if (c.indexOf(' typ srflx') !== -1) srflxCount++;
                else if (c.indexOf(' typ relay') !== -1) relayCount++;
                if (srflxCount > 0 && hostCount > 0) finish();
              };
              pc.onicegatheringstatechange = function () {
                if (pc && pc.iceGatheringState === 'complete') finish();
              };
              pc.createOffer().then(function (offer) {
                return pc.setLocalDescription(offer);
              }).catch(finish);
            } catch (e) {
              finish();
            }
          });
        }

        function queryPermissionSafe(name) {
          return new Promise(function (resolve) {
            try {
              if (!navigator.permissions || !navigator.permissions.query) {
                resolve('unknown');
                return;
              }
              navigator.permissions.query({ name: name }).then(
                function (status) { resolve(status && status.state ? String(status.state) : 'unknown'); },
                function () { resolve('unknown'); }
              );
            } catch (e) {
              resolve('unknown');
            }
          });
        }

        function computeLocalStorageUsageKb() {
          try {
            var bytes = 0;
            for (var i = 0; i < localStorage.length; i++) {
              var k = localStorage.key(i) || '';
              var v = localStorage.getItem(k) || '';
              bytes += (k.length + v.length) * 2;
            }
            return { keys: localStorage.length, kb: (bytes / 1024).toFixed(1) };
          } catch (e) {
            return { keys: 0, kb: '0' };
          }
        }

        async function runDiagnosticsScan() {
          var mySeq = ++diagScanSeq;
          diagIsScanning = true;
          if (diagRescanBtn) {
            diagRescanBtn.disabled = true;
            diagRescanBtn.textContent = aiT('diagScanning');
          }

          var isOnline = typeof navigator !== 'undefined' && navigator.onLine !== false;
          var runtimeLabel = '__TAURI_INTERNALS__' in window
            ? 'App Tauri'
            : (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches ? 'Ứng dụng PWA' : 'Trình duyệt Web');

          var rootEl = document.getElementById('root');
          var rootChildren = rootEl ? rootEl.childElementCount : 0;
          var appBridge = window.__CLSEND_DIAG__ || null;
          var appSnap = null;
          try {
            appSnap = appBridge && appBridge.getAppSnapshot ? appBridge.getAppSnapshot() : null;
          } catch (e) {}

          var localStorageOk = false;
          try {
            localStorage.setItem('__clsend_diag_test', '1');
            localStorage.removeItem('__clsend_diag_test');
            localStorageOk = true;
          } catch (e) {
            localStorageOk = false;
          }
          var lsStats = computeLocalStorageUsageKb();

          var sessionStorageOk = false;
          try {
            sessionStorage.setItem('__clsend_diag_test', '1');
            sessionStorage.removeItem('__clsend_diag_test');
            sessionStorageOk = true;
          } catch (e) {
            sessionStorageOk = false;
          }

          var webrtcOk = typeof window.RTCPeerConnection === 'function';
          var secureOk = Boolean(window.isSecureContext);
          var hasGum = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
          var hasGdm = Boolean(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);

          var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
          var netInfoItem = {
            label: 'Chất lượng mạng',
            value: conn ? String(conn.effectiveType || 'Không rõ').toUpperCase() + (conn.rtt ? ' · RTT ' + conn.rtt + ' ms' : '') : 'Không có thông tin',
            sub: conn ? (conn.downlink ? 'Tốc độ ước tính: ' + conn.downlink + ' Mbps' : '') + (conn.saveData ? ' · Đang bật tiết kiệm dữ liệu' : '') : 'Trình duyệt không hỗ trợ NetworkInfo API',
            tone: conn && (conn.effectiveType === '2g' || conn.effectiveType === 'slow-2g' || conn.rtt > 600) ? 'is-warn' : ''
          };

          var notifyState = 'Không hỗ trợ';
          var notifyTone = 'is-warn';
          if (typeof Notification !== 'undefined') {
            if (Notification.permission === 'granted') { notifyState = 'Đã bật'; notifyTone = 'is-ok'; }
            else if (Notification.permission === 'denied') { notifyState = 'Đang bị chặn'; notifyTone = 'is-err'; }
            else { notifyState = 'Chưa cấp quyền'; notifyTone = 'is-warn'; }
          }

          var clipboardOk = Boolean(navigator.clipboard && navigator.clipboard.writeText);

          var navPerfItem = { label: 'Hiệu năng & Bộ nhớ JS', value: 'Đang đo...', sub: '', tone: '' };
          try {
            var navEntries = performance.getEntriesByType ? performance.getEntriesByType('navigation') : [];
            var nav = navEntries && navEntries[0] ? navEntries[0] : null;
            var parts = [];
            if (nav) {
              var ttfb = Math.round(Math.max(0, nav.responseStart - nav.requestStart));
              var domReady = Math.round(Math.max(0, nav.domContentLoadedEventEnd));
              var loadEnd = nav.loadEventEnd > 0 ? Math.round(nav.loadEventEnd) : 0;
              if (ttfb > 0) parts.push('TTFB ' + ttfb + 'ms');
              if (domReady > 0) parts.push('DOM ' + domReady + 'ms');
              if (loadEnd > 0) parts.push('Load ' + loadEnd + 'ms');
            }
            var hwParts = [];
            if (navigator.hardwareConcurrency) hwParts.push(navigator.hardwareConcurrency + ' CPU');
            if (navigator.deviceMemory) hwParts.push(navigator.deviceMemory + ' GB RAM');
            if (performance.memory && performance.memory.usedJSHeapSize) {
              var usedHeap = Math.round(performance.memory.usedJSHeapSize / (1024 * 1024));
              var limitHeap = Math.round(performance.memory.jsHeapSizeLimit / (1024 * 1024));
              hwParts.push('JS ' + usedHeap + '/' + limitHeap + ' MB');
            }
            navPerfItem = {
              label: 'Hiệu năng & Bộ nhớ JS',
              value: parts.length > 0 ? parts.join(' · ') : 'Bình thường',
              sub: hwParts.join(' · '),
              tone: (nav && nav.domContentLoadedEventEnd > 5000) ? 'is-warn' : 'is-ok'
            };
          } catch (e) {
            navPerfItem = { label: 'Hiệu năng & Bộ nhớ JS', value: 'Không rõ', sub: '', tone: '' };
          }

          var signalingItem = {
            label: 'Báo hiệu P2P (Signaling)',
            value: appSnap ? 'Chưa đăng nhập' : 'Chưa tải React',
            sub: '',
            tone: appSnap ? '' : 'is-warn'
          };
          if (appSnap && appSnap.signaling) {
            var sig = appSnap.signaling;
            if (appSnap.authStatus === 'guest') {
              signalingItem = { label: 'Báo hiệu P2P (Signaling)', value: 'Chế độ khách', sub: 'Đăng nhập để bật kênh P2P & cuộc gọi', tone: '' };
            } else {
              var wsText = sig.wsState === 'open' ? 'WS mở' : (sig.wsState === 'connecting' ? 'WS đang nối' : 'WS tắt');
              var rtText = sig.realtimeInboxState === 'joined' ? 'Realtime OK' : ('Realtime: ' + sig.realtimeInboxState);
              var sigOk = sig.wsState === 'open' || sig.realtimeInboxState === 'joined' || sig.firestoreFallbackActive;
              signalingItem = {
                label: 'Báo hiệu P2P (Signaling)',
                value: sigOk ? 'Hoạt động' : 'Chưa kết nối',
                sub: wsText + ' · ' + rtText + ' · P2P nối: ' + sig.connectedPeerCount + '/' + sig.warmPeerCount + ' · LAN: ' + sig.lanPeerCount,
                tone: sigOk ? 'is-ok' : 'is-warn'
              };
            }
          }

          var iceCfgItem = {
            label: 'Cấu hình ICE / TURN',
            value: appSnap ? (appSnap.iceServerCount + ' máy chủ') : 'Không rõ',
            sub: appSnap ? (appSnap.hasTurnRelay ? 'Có TURN relay (xuyên NAT nghiêm ngặt)' : 'Chỉ STUN (mạng 4G/công ty chặt có thể khó nối)') : '',
            tone: appSnap ? (appSnap.hasTurnRelay ? 'is-ok' : 'is-warn') : ''
          };

          var groups = [
            {
              title: 'Kết nối & Máy chủ',
              items: [
                { label: 'Ping máy chủ web', value: isOnline ? 'Đang đo...' : 'Ngoại tuyến (Offline)', sub: '', tone: isOnline ? '' : 'is-err' },
                netInfoItem,
                { label: 'API nội bộ (/api/*)', value: isOnline ? 'Đang kiểm tra...' : 'Bỏ qua (Offline)', sub: '', tone: isOnline ? '' : 'is-err' },
                { label: 'Supabase (REST / Auth / Realtime)', value: isOnline ? 'Đang kiểm tra...' : 'Bỏ qua (Offline)', sub: appSnap && appSnap.supabaseHost ? appSnap.supabaseHost : '', tone: isOnline ? '' : 'is-err' },
                { label: 'Đồng hồ hệ thống vs Server', value: isOnline ? 'Đang đo lệch...' : 'Bỏ qua (Offline)', sub: 'Lệch >120s dễ gây lỗi JWT/TLS', tone: '' }
              ]
            },
            {
              title: 'P2P, Gọi & Thiết bị',
              items: [
                signalingItem,
                iceCfgItem,
                { label: 'Kiểm tra STUN / NAT', value: webrtcOk && isOnline ? 'Đang thu ICE...' : (webrtcOk ? 'Bỏ qua (Offline)' : 'Không hỗ trợ'), sub: '', tone: webrtcOk ? '' : 'is-err' },
                { label: 'Camera / Micro / Chia sẻ', value: 'Đang kiểm tra...', sub: '', tone: '' }
              ]
            },
            {
              title: 'Ứng dụng, Bộ nhớ & Quyền',
              items: [
                {
                  label: 'Khởi động & Môi trường',
                  value: rootChildren > 0 ? runtimeLabel + ' (' + window.innerWidth + '×' + window.innerHeight + ')' : 'Lỗi mount giao diện (#root trống)',
                  sub: appSnap ? ('Trạng thái: ' + (appSnap.authStatus === 'authenticated' ? 'Đã đăng nhập' : (appSnap.authStatus === 'guest' ? 'Khách' : 'Đang tải'))) : 'React chưa phản hồi',
                  tone: rootChildren > 0 ? 'is-ok' : 'is-err'
                },
                {
                  label: 'Ngữ cảnh bảo mật (HTTPS)',
                  value: secureOk ? 'An toàn' : 'Không bảo mật (HTTP)',
                  sub: window.location.protocol + '//' + window.location.host + (secureOk ? '' : ' · Cần HTTPS cho WebRTC/Mic/SW'),
                  tone: secureOk ? 'is-ok' : 'is-err'
                },
                { label: 'Service Worker & Cache', value: 'Đang kiểm tra...', sub: '', tone: '' },
                { label: 'Local / Session Storage', value: (localStorageOk && sessionStorageOk) ? 'Tốt' : 'Bị hạn chế', sub: lsStats.keys + ' khóa · ~' + lsStats.kb + ' KB', tone: (localStorageOk && sessionStorageOk) ? 'is-ok' : 'is-err' },
                { label: 'IndexedDB', value: 'Đang thử đọc/ghi...', sub: '', tone: '' },
                { label: 'Thông báo & Clipboard', value: notifyState, sub: 'Clipboard API: ' + (clipboardOk ? 'Hỗ trợ' : 'Hạn chế'), tone: notifyTone },
                navPerfItem
              ]
            }
          ];

          lastDiagGroups = groups;
          lastDiagVerdict = { tone: isOnline ? 'is-ok' : 'is-err', title: isOnline ? 'Đang quét sâu hệ thống...' : 'Thiết bị đang ngoại tuyến', hint: isOnline ? 'Vui lòng đợi khoảng 1–3 giây để hoàn tất các bài kiểm tra.' : 'Kiểm tra kết nối Wi-Fi hoặc dữ liệu di động rồi thử lại.' };
          renderDiagSummary();
          renderGroupedChecks(groups);

          var recommendations = [];

          // Run deep asynchronous probes in parallel
          var pingPromise = !isOnline ? Promise.resolve() : (async function () {
            var startMs = performance.now();
            try {
              var pingRes = await fetchWithTimeout('/manifest.json?__clsend_diag_ping=' + Date.now(), {
                method: 'HEAD',
                cache: 'no-store'
              }, 4500);
              var ms = Math.max(1, Math.round(performance.now() - startMs));
              if (pingRes.ok || pingRes.status === 304) {
                groups[0].items[0] = {
                  label: 'Ping máy chủ web',
                  value: 'Trực tuyến · ' + ms + ' ms',
                  sub: ms > 900 ? 'Độ trễ hơi cao' : 'Phản hồi nhanh',
                  tone: ms > 900 ? 'is-warn' : 'is-ok'
                };
              } else {
                groups[0].items[0] = { label: 'Ping máy chủ web', value: 'HTTP ' + pingRes.status, sub: '', tone: 'is-warn' };
              }
            } catch (e) {
              groups[0].items[0] = { label: 'Ping máy chủ web', value: 'Không phản hồi', sub: 'Kiểm tra máy chủ hoặc mạng', tone: 'is-err' };
              recommendations.push('Không ping được máy chủ web.');
            }
          })();

          var apiPromise = !isOnline ? Promise.resolve() : (async function () {
            var fpStatus = 'Lỗi';
            var fpMs = 0;
            var fpLan = '';
            var locStatus = 'Lỗi';
            var locMs = 0;
            var okCount = 0;

            try {
              var s1 = performance.now();
              var r1 = await fetchWithTimeout('/api/network-fingerprint?__clsend_diag_probe=1', { cache: 'no-store' }, 4500);
              fpMs = Math.max(1, Math.round(performance.now() - s1));
              if (r1.ok) {
                var j1 = await r1.json();
                if (j1 && j1.success) {
                  okCount++;
                  fpStatus = 'OK ' + fpMs + 'ms';
                  fpLan = j1.isPrivateLan ? ' (LAN)' : '';
                } else fpStatus = 'JSON lỗi';
              } else {
                fpStatus = 'HTTP ' + r1.status;
              }
            } catch (e) {
              fpStatus = 'Timeout/Lỗi';
            }

            try {
              var s2 = performance.now();
              var r2 = await fetchWithTimeout('/api/auth/detect-location?__clsend_diag_probe=1', { cache: 'no-store' }, 4500);
              locMs = Math.max(1, Math.round(performance.now() - s2));
              if (r2.ok) {
                var j2 = await r2.json();
                if (j2 && j2.success) {
                  okCount++;
                  locStatus = 'OK ' + locMs + 'ms';
                } else locStatus = 'JSON lỗi';
              } else {
                locStatus = 'HTTP ' + r2.status;
              }
            } catch (e) {
              locStatus = 'Timeout/Lỗi';
            }

            groups[0].items[2] = {
              label: 'API nội bộ (/api/*)',
              value: okCount === 2 ? '2/2 OK' : (okCount + '/2 hoạt động'),
              sub: 'fingerprint: ' + fpStatus + fpLan + ' · location: ' + locStatus,
              tone: okCount === 2 ? 'is-ok' : (okCount === 1 ? 'is-warn' : 'is-err')
            };
            if (okCount < 2) {
              recommendations.push('Một số endpoint /api/* không phản hồi ổn định (có thể thiếu route sau deploy).');
            }
          })();

          var supaPromise = !isOnline ? Promise.resolve() : (async function () {
            if (!appBridge || !appBridge.probeSupabase) {
              groups[0].items[3] = { label: 'Supabase (REST / Auth / Realtime)', value: 'Chưa sẵn sàng', sub: 'Ứng dụng React chưa khởi tạo bridge', tone: 'is-warn' };
              return;
            }
            var res = await appBridge.probeSupabase();
            var rt = res.realtime || null;
            var rtTxt = rt ? (' · RT: ' + (rt.socketConnected ? 'OK' : 'off') + ' (' + rt.joined + '/' + rt.totalChannels + ' kênh' + (rt.errored > 0 ? ', ' + rt.errored + ' lỗi' : '') + ')') : '';
            var sessLabel = res.sessionStatus === 'valid'
              ? ('JWT OK' + (typeof res.sessionExpiresInSec === 'number' ? ' (' + Math.round(res.sessionExpiresInSec / 60) + 'p)' : ''))
              : (res.sessionStatus === 'expiring_soon' ? 'JWT sắp hết hạn' : (res.sessionStatus === 'expired' ? 'JWT hết hạn' : (res.sessionStatus === 'guest' ? 'Khách' : 'Lỗi Auth')));

            if (!res.configured) {
              groups[0].items[3] = { label: 'Supabase (REST / Auth / Realtime)', value: 'Chưa cấu hình', sub: res.diagnosis || res.error || '', tone: 'is-err' };
              recommendations.push(res.diagnosis || 'Thiếu cấu hình biến môi trường Supabase.');
            } else if (res.ok) {
              var supaTone = (res.sessionStatus === 'expired' || (rt && rt.errored > 0)) ? 'is-err' : (res.latencyMs > 1200 || res.sessionStatus === 'expiring_soon' ? 'is-warn' : 'is-ok');
              groups[0].items[3] = {
                label: 'Supabase (REST / Auth / Realtime)',
                value: 'OK · ' + res.latencyMs + ' ms',
                sub: sessLabel + rtTxt + (typeof res.rowCount === 'number' ? ' · ' + res.rowCount + ' doc' : ''),
                tone: supaTone
              };
              if (supaTone !== 'is-ok' && res.diagnosis) {
                recommendations.push(res.diagnosis);
              }
            } else {
              groups[0].items[3] = {
                label: 'Supabase (REST / Auth / Realtime)',
                value: 'Lỗi kết nối',
                sub: (res.error || 'Không truy vấn được') + ' · ' + sessLabel + rtTxt,
                tone: 'is-err'
              };
              recommendations.push(res.diagnosis || ('Truy vấn Supabase gặp lỗi: ' + (res.error || 'không rõ') + '.'));
            }
          })();

          var deepReport = null;
          var deepPromise = (async function () {
            if (!appBridge || !appBridge.probeDeepSystem) {
              groups[0].items[4] = { label: 'Đồng hồ hệ thống vs Server', value: 'Chưa sẵn sàng', sub: '', tone: '' };
              return;
            }
            try {
              deepReport = await appBridge.probeDeepSystem();
              if (deepReport.clockSkewSec !== null) {
                var skewSign = deepReport.clockSkewSec > 0 ? '+' : '';
                groups[0].items[4] = {
                  label: 'Đồng hồ hệ thống vs Server',
                  value: (Math.abs(deepReport.clockSkewSec) <= 30 ? 'Chuẩn' : 'Lệch giờ') + ' (' + skewSign + deepReport.clockSkewSec + 's)',
                  sub: Math.abs(deepReport.clockSkewSec) > 120 ? 'Lệch >2 phút dễ làm lỗi JWT/HTTPS' : 'Đồng bộ tốt với máy chủ',
                  tone: deepReport.clockTone || 'is-ok'
                };
              } else {
                groups[0].items[4] = { label: 'Đồng hồ hệ thống vs Server', value: 'Không rõ', sub: 'Máy chủ không trả header Date', tone: '' };
              }
              if (deepReport.aiApi) {
                var apiSub = groups[0].items[2].sub || '';
                var aiTxt = 'ai: ' + deepReport.aiApi.note;
                groups[0].items[2].sub = apiSub ? (apiSub + ' · ' + aiTxt) : aiTxt;
                if (deepReport.aiApi.spaFallback) {
                  groups[0].items[2].tone = 'is-err';
                }
              }
              if (deepReport.storage) {
                var topTxt = (deepReport.storage.topKeys || []).slice(0, 2).map(function (k) { return k.key + ' (' + k.kb + 'KB)'; }).join(', ');
                var corruptTxt = deepReport.storage.corruptJsonKeys && deepReport.storage.corruptJsonKeys.length > 0
                  ? (' · JSON lỗi: ' + deepReport.storage.corruptJsonKeys.length)
                  : '';
                var idbTxt = typeof deepReport.storage.idbDbCount === 'number' ? (' · ' + deepReport.storage.idbDbCount + ' IDB') : '';
                groups[2].items.push({
                  label: 'Phân tích Storage sâu',
                  value: (deepReport.storage.corruptJsonKeys && deepReport.storage.corruptJsonKeys.length > 0) ? 'Có khóa JSON lỗi' : 'Sạch',
                  sub: (topTxt ? ('Lớn nhất: ' + topTxt) : 'Ít dữ liệu cục bộ') + idbTxt + corruptTxt,
                  tone: (deepReport.storage.corruptJsonKeys && deepReport.storage.corruptJsonKeys.length > 0) ? 'is-err' : 'is-ok'
                });
              }
              if (deepReport.perf) {
                var netStages = [];
                if (deepReport.perf.dnsMs > 0) netStages.push('DNS ' + deepReport.perf.dnsMs + 'ms');
                if (deepReport.perf.tcpMs > 0) netStages.push('TCP ' + deepReport.perf.tcpMs + 'ms');
                if (deepReport.perf.tlsMs > 0) netStages.push('TLS ' + deepReport.perf.tlsMs + 'ms');
                var slowCnt = (deepReport.perf.slowResources || []).length;
                var heavyCnt = (deepReport.perf.heavyMedia || []).length;
                var failCnt = deepReport.perf.failedSameOriginCount || 0;
                groups[2].items.push({
                  label: 'Tài nguyên & Kết nối sâu',
                  value: failCnt > 0 ? (failCnt + ' lỗi tải') : (slowCnt > 0 || heavyCnt > 0 ? (slowCnt + ' chậm · ' + heavyCnt + ' media nặng') : 'Tốt'),
                  sub: (netStages.length > 0 ? netStages.join(' · ') : 'Kết nối ổn định') + (heavyCnt > 0 ? (' · Nặng nhất: ' + deepReport.perf.heavyMedia[0].name + ' (' + deepReport.perf.heavyMedia[0].kb + 'KB)') : ''),
                  tone: failCnt > 0 ? 'is-err' : ((slowCnt >= 3 || heavyCnt > 0) ? 'is-warn' : 'is-ok')
                });
              }
              if (deepReport.rootCauses && deepReport.rootCauses.length > 0) {
                for (var rc = 0; rc < deepReport.rootCauses.length; rc++) {
                  recommendations.push(deepReport.rootCauses[rc]);
                }
              }
            } catch (e) {}
          })();

          var stunPromise = !isOnline ? Promise.resolve() : probeStunConnectivity().then(function (st) {
            groups[1].items[2] = { label: 'Kiểm tra STUN / NAT', value: st.value, sub: st.sub, tone: st.tone };
            if (st.tone === 'is-warn' || st.tone === 'is-err') {
              recommendations.push('STUN/NAT bị hạn chế — gọi video hoặc P2P ngoài mạng LAN có thể chậm hoặc không nối được.');
            }
          });

          var permPromise = Promise.all([
            queryPermissionSafe('camera'),
            queryPermissionSafe('microphone')
          ]).then(function (perms) {
            var camP = perms[0];
            var micP = perms[1];
            var labelMap = { granted: 'đã cấp', denied: 'bị chặn', prompt: 'hỏi khi dùng', unknown: 'chưa rõ' };
            var hasDenied = camP === 'denied' || micP === 'denied';
            var apiTxt = 'Cam: ' + (hasGum ? (labelMap[camP] || camP) : 'không hỗ trợ') + ' · Mic: ' + (hasGum ? (labelMap[micP] || micP) : 'không hỗ trợ') + ' · Share: ' + (hasGdm ? 'có' : 'không');
            groups[1].items[3] = {
              label: 'Camera / Micro / Chia sẻ',
              value: hasDenied ? 'Có quyền bị chặn' : (hasGum ? (hasGdm ? 'Sẵn sàng' : 'Cam/Mic OK') : 'Hạn chế'),
              sub: apiTxt,
              tone: hasDenied ? 'is-err' : (hasGum ? (hasGdm ? 'is-ok' : 'is-warn') : 'is-err')
            };
            if (hasDenied) {
              recommendations.push('Quyền Camera/Micro đang bị chặn — mở biểu tượng ổ khóa trên thanh địa chỉ để cho phép.');
            }
          });

          var swPromise = (async function () {
            if (!('serviceWorker' in navigator)) {
              groups[2].items[2] = { label: 'Service Worker & Cache', value: 'Không hỗ trợ', sub: '', tone: 'is-warn' };
              return;
            }
            try {
              var regs = await navigator.serviceWorker.getRegistrations();
              var cacheCount = 0;
              var cacheNames = [];
              if (window.caches && caches.keys) {
                cacheNames = await caches.keys();
                for (var c = 0; c < cacheNames.length; c++) {
                  try {
                    var co = await caches.open(cacheNames[c]);
                    var ck = await co.keys();
                    cacheCount += ck.length;
                  } catch (e) {}
                }
              }
              if (!regs || regs.length === 0) {
                groups[2].items[2] = {
                  label: 'Service Worker & Cache',
                  value: 'Chưa đăng ký',
                  sub: cacheNames.length + ' kho cache (' + cacheCount + ' mục)',
                  tone: ''
                };
              } else {
                var r0 = regs[0];
                var swState = r0.waiting ? 'Có bản cập nhật chờ' : (r0.installing ? 'Đang cài đặt' : (r0.active ? 'Đang hoạt động' : 'Không rõ'));
                var swTone = r0.waiting ? 'is-warn' : (r0.active ? 'is-ok' : '');
                groups[2].items[2] = {
                  label: 'Service Worker & Cache',
                  value: swState,
                  sub: regs.length + ' SW · ' + cacheNames.length + ' kho cache (' + cacheCount + ' mục)',
                  tone: swTone
                };
                if (r0.waiting) {
                  recommendations.push('Có bản cập nhật PWA đang chờ — tải lại trang để áp dụng bản mới nhất.');
                }
              }
            } catch (e) {
              groups[2].items[2] = { label: 'Service Worker & Cache', value: 'Lỗi đọc trạng thái', sub: '', tone: 'is-warn' };
            }
          })();

          var idbPromise = probeIndexedDb().then(function (idbRes) {
            groups[2].items[4] = { label: 'IndexedDB', value: idbRes.label, sub: idbRes.ok ? 'Dùng cho cache & hàng đợi offline' : 'Ảnh hưởng lưu offline', tone: idbRes.tone };
            if (!idbRes.ok) {
              recommendations.push('IndexedDB gặp vấn đề — có thể do chế độ ẩn danh hoặc bộ nhớ trình duyệt đầy.');
            }
          });

          var quotaPromise = (async function () {
            try {
              if (navigator.storage && navigator.storage.estimate) {
                var est = await navigator.storage.estimate();
                if (est && typeof est.usage === 'number' && typeof est.quota === 'number' && est.quota > 0) {
                  var usedMb = (est.usage / (1024 * 1024)).toFixed(1);
                  var quotaMb = Math.round(est.quota / (1024 * 1024));
                  var pct = Math.round((est.usage / est.quota) * 100);
                  groups[2].items[3] = {
                    label: 'Local / Session Storage',
                    value: ((localStorageOk && sessionStorageOk) ? 'Tốt' : 'Lỗi') + ' (' + pct + '%)',
                    sub: usedMb + ' / ' + quotaMb + ' MB · ' + lsStats.keys + ' khóa (~' + lsStats.kb + ' KB)',
                    tone: (!localStorageOk || !sessionStorageOk) ? 'is-err' : (pct >= 85 ? 'is-warn' : 'is-ok')
                  };
                  if (pct >= 85) {
                    recommendations.push('Dung lượng lưu trữ trình duyệt đã dùng ' + pct + '% — nên dọn cache.');
                  }
                }
              }
            } catch (e) {}
          })();

          await Promise.all([pingPromise, apiPromise, supaPromise, deepPromise, stunPromise, permPromise, swPromise, idbPromise, quotaPromise]);

          if (mySeq !== diagScanSeq) return;

          // Compute overall health verdict
          var errChecks = 0;
          var warnChecks = 0;
          for (var g = 0; g < groups.length; g++) {
            for (var k = 0; k < groups[g].items.length; k++) {
              if (groups[g].items[k].tone === 'is-err') errChecks++;
              else if (groups[g].items[k].tone === 'is-warn') warnChecks++;
            }
          }
          if (rootChildren === 0) {
            recommendations.unshift('Giao diện React chưa mount được — kiểm tra tab Tài nguyên/JS bên dưới.');
          }
          if (!secureOk) {
            recommendations.unshift('Đang chạy HTTP không bảo mật — nhiều tính năng P2P/mic/cam sẽ bị khóa.');
          }
          if (capturedErrors.length > 0 && recommendations.length === 0) {
            recommendations.push('Có ' + capturedErrors.length + ' lỗi runtime được ghi nhận bên dưới.');
          }

          lastDiagRecommendations = recommendations;
          if (!isOnline || errChecks > 0) {
            lastDiagVerdict = {
              tone: 'is-err',
              title: 'Phát hiện ' + errChecks + ' lỗi hệ thống' + (capturedErrors.length > 0 ? ' · ' + capturedErrors.length + ' log lỗi' : ''),
              hint: recommendations[0] || 'Sao chép báo cáo sâu bên dưới để kiểm tra chi tiết.'
            };
          } else if (warnChecks > 0 || capturedErrors.length > 0) {
            lastDiagVerdict = {
              tone: 'is-warn',
              title: 'Ổn định có lưu ý (' + warnChecks + ' cảnh báo' + (capturedErrors.length > 0 ? ', ' + capturedErrors.length + ' log' : '') + ')',
              hint: recommendations[0] || 'Mọi chức năng chính vẫn hoạt động bình thường.'
            };
          } else {
            lastDiagVerdict = {
              tone: 'is-ok',
              title: 'Hệ thống khỏe mạnh (' + (groups[0].items.length + groups[1].items.length + groups[2].items.length) + ' mục đạt chuẩn)',
              hint: 'Kết nối API, Supabase, STUN/NAT, lưu trữ và quyền thiết bị đều tốt.'
            };
          }

          diagIsScanning = false;
          if (diagRescanBtn) {
            diagRescanBtn.disabled = false;
            diagRescanBtn.textContent = 'Quét sâu lại';
          }
          renderDiagSummary();
          renderGroupedChecks(groups);
          renderDiagnosticsLogs();
          updateDiagBadge();
        }

        function buildDiagnosticReportText() {
          var lines = [
            '=== BÁO CÁO CHẨN ĐOÁN SÂU CLSEND ===',
            'Thời gian: ' + new Date().toLocaleString('vi-VN'),
            'Đường dẫn: ' + sanitizeDiagText(window.location.href),
            'Trình duyệt: ' + (navigator.userAgent || 'Không rõ'),
            'Kết luận: ' + lastDiagVerdict.title + ' — ' + lastDiagVerdict.hint
          ];
          if (lastDiagRecommendations.length > 0) {
            lines.push('');
            lines.push('--- Gợi ý khắc phục ---');
            for (var r = 0; r < lastDiagRecommendations.length; r++) {
              lines.push('- ' + lastDiagRecommendations[r]);
            }
          }
          for (var g = 0; g < lastDiagGroups.length; g++) {
            lines.push('');
            lines.push('--- ' + lastDiagGroups[g].title + ' ---');
            var items = lastDiagGroups[g].items;
            for (var i = 0; i < items.length; i++) {
              lines.push('- ' + items[i].label + ': ' + items[i].value + (items[i].sub ? ' (' + items[i].sub + ')' : ''));
            }
          }
          if (slowRequests.length > 0) {
            lines.push('');
            lines.push('--- Yêu cầu mạng chậm (>=2.5s) ---');
            for (var s = 0; s < slowRequests.length; s++) {
              lines.push('- [' + slowRequests[s].time + ' · ' + slowRequests[s].source + '] ' + slowRequests[s].message);
            }
          }
          lines.push('');
          lines.push('--- Nhật ký lỗi gần đây (' + capturedErrors.length + ') ---');
          if (capturedErrors.length === 0) {
            lines.push('- Không phát hiện lỗi nào.');
          } else {
            for (var j = 0; j < capturedErrors.length; j++) {
              var err = capturedErrors[j];
              var cnt = err.count && err.count > 1 ? ' [×' + err.count + ']' : '';
              lines.push('- [' + err.time + ' · ' + err.source + ']' + cnt + ' ' + err.message + (err.detail ? ' | ' + err.detail : ''));
            }
          }
          return lines.join('\n');
        }

        function copyTextToClipboard(text) {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).catch(function () {});
          }
          try {
            var ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.top = '-9999px';
            ta.style.left = '-9999px';
            document.body.appendChild(ta);
            ta.focus();
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
          } catch (e) {}
        }

        function setTabMode(nextMode) {
          activeTabMode = nextMode === 'diag' ? 'diag' : 'chat';
          try {
            localStorage.setItem(MODE_STORAGE_KEY, activeTabMode);
          } catch (e) {}

          var isDiag = activeTabMode === 'diag';
          if (modeChatBtn) modeChatBtn.classList.toggle('is-active', !isDiag);
          if (modeDiagBtn) modeDiagBtn.classList.toggle('is-active', isDiag);

          messagesEl.hidden = isDiag;
          if (quickbarEl) quickbarEl.hidden = isDiag;
          if (attachPreviewEl) attachPreviewEl.hidden = isDiag || !pendingAttachment;
          formEl.hidden = isDiag;
          if (diagViewEl) diagViewEl.hidden = !isDiag;
          if (resetBtn) resetBtn.hidden = isDiag;

          if (subtitleEl) {
            subtitleEl.textContent = isDiag
              ? aiT('subtitleDiag')
              : (lastProviderLabel ? lastProviderLabel + ' · ' + aiT('multiLang') : aiT('subtitleMulti'));
          }

          if (isDiag && isOpen) {
            runDiagnosticsScan();
          } else if (isOpen) {
            setTimeout(function () {
              inputEl.focus();
            }, 80);
          }
        }

        function scrollToBottom() {
          if (!isOpen) return;
          messagesEl.scrollTop = messagesEl.scrollHeight;
        }

        var NAVIGATE_PAGE_ALIASES = {
          home: 'landing',
          landing: 'landing',
          send: 'send',
          receive: 'receive',
          chat: 'chat',
          drive: 'drive',
          storage: 'drive',
          rules: 'rules',
          terms: 'rules',
          privacy: 'rules',
          achievements: 'achievements',
          bugs: 'bugs',
          feedback: 'bugs',
          login: 'login',
          auth: 'login',
          register: 'login',
          datastore: 'datastore',
          'dev-cloud': 'datastore'
        };

        var NAVIGATE_PAGE_LABELS = {
          landing: { vi: 'Trang chủ', en: 'Home', zh: '首页' },
          send: { vi: 'Gửi tệp', en: 'Send Files', zh: '发送文件' },
          receive: { vi: 'Nhận tệp', en: 'Receive Files', zh: '接收文件' },
          chat: { vi: 'Phòng chat', en: 'Chat Room', zh: '聊天室' },
          drive: { vi: 'Cloud Drive', en: 'Cloud Drive', zh: '云盘' },
          rules: { vi: 'Quy tắc & Bảo mật', en: 'Rules & Privacy', zh: '规则与隐私' },
          achievements: { vi: 'Thành tựu', en: 'Achievements', zh: '成就' },
          bugs: { vi: 'Báo lỗi & Góp ý', en: 'Bugs & Feedback', zh: '反馈与报障' },
          login: { vi: 'Đăng nhập', en: 'Sign In', zh: '登录' },
          datastore: { vi: 'Datastore (DEV)', en: 'Datastore (DEV)', zh: '数据存储 (DEV)' }
        };

        function getNavPageLabel(pageKey) {
          var lang = getActiveAiLang ? getActiveAiLang() : 'vi';
          var entry = NAVIGATE_PAGE_LABELS[pageKey];
          if (!entry) return pageKey;
          return entry[lang] || entry.vi || entry.en || pageKey;
        }

        function extractNavigateDirective(rawText) {
          var src = String(rawText || '');
          var target = null;
          var cleaned = src.replace(/\[\[\s*NAVIGATE\s*:\s*([a-z0-9_-]+)\s*\]\]/gi, function (_, rawPage) {
            var key = String(rawPage || '').toLowerCase();
            if (Object.prototype.hasOwnProperty.call(NAVIGATE_PAGE_ALIASES, key)) {
              target = NAVIGATE_PAGE_ALIASES[key];
            }
            return '';
          });
          cleaned = cleaned.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
          return { cleanText: cleaned, target: target };
        }

        function navigateClSendPage(pageKey) {
          var canonical = NAVIGATE_PAGE_ALIASES[String(pageKey || '').toLowerCase()];
          if (!canonical) return false;
          try {
            var nextUrl = '/?page=' + encodeURIComponent(canonical);
            if (window.location.search === '?page=' + encodeURIComponent(canonical)) {
              return true;
            }
            window.history.pushState(null, '', nextUrl);
            if (typeof PopStateEvent === 'function') {
              window.dispatchEvent(new PopStateEvent('popstate'));
            } else {
              var ev = document.createEvent('Event');
              ev.initEvent('popstate', false, false);
              window.dispatchEvent(ev);
            }
            syncMobileFabPosition();
            return true;
          } catch (e) {
            return false;
          }
        }

        var LATEX_SYMBOLS = {
          alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε',
          zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ',
          lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', varpi: 'ϖ', rho: 'ρ',
          sigma: 'σ', varsigma: 'ς', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ',
          chi: 'χ', psi: 'ψ', omega: 'ω',
          Alpha: 'Α', Beta: 'Β', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ',
          Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
          times: '×', cdot: '·', div: '÷', pm: '±', mp: '∓', ast: '∗', star: '⋆',
          circ: '∘', bullet: '•', oplus: '⊕', otimes: '⊗',
          leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈',
          equiv: '≡', sim: '∼', simeq: '≃', cong: '≅', propto: '∝', ll: '≪', gg: '≫',
          to: '→', rightarrow: '→', gets: '←', leftarrow: '←', leftrightarrow: '↔',
          Rightarrow: '⇒', implies: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔', iff: '⇔',
          mapsto: '↦', uparrow: '↑', downarrow: '↓', longrightarrow: '⟶',
          forall: '∀', exists: '∃', nexists: '∄', in: '∈', notin: '∉', ni: '∋',
          subset: '⊂', supset: '⊃', subseteq: '⊆', supseteq: '⊇',
          cup: '∪', cap: '∩', setminus: '∖', emptyset: '∅', varnothing: '∅',
          land: '∧', wedge: '∧', lor: '∨', vee: '∨', neg: '¬', lnot: '¬',
          infty: '∞', partial: '∂', nabla: '∇', hbar: 'ℏ', ell: 'ℓ', aleph: 'ℵ',
          Re: 'ℜ', Im: 'ℑ', degree: '°', prime: '′', perp: '⊥', parallel: '∥',
          angle: '∠', measuredangle: '∡', triangle: '△', square: '□', therefore: '∴',
          because: '∵', ldots: '…', cdots: '⋯', dots: '…', vdots: '⋮', ddots: '⋱',
          sum: '∑', prod: '∏', coprod: '∐', int: '∫', iint: '∬', iiint: '∭', oint: '∮',
          bigcup: '⋃', bigcap: '⋂',
          quad: '  ', qquad: '    ', ',': ' ', ';': ' ', ':': ' ', '!': '',
          '%': '%', '$': '$', '&': '&', '#': '#', '_': '_', '{': '{', '}': '}',
          sin: 'sin', cos: 'cos', tan: 'tan', cot: 'cot', sec: 'sec', csc: 'csc',
          arcsin: 'arcsin', arccos: 'arccos', arctan: 'arctan',
          sinh: 'sinh', cosh: 'cosh', tanh: 'tanh',
          log: 'log', ln: 'ln', exp: 'exp', lim: 'lim', limsup: 'limsup', liminf: 'liminf',
          max: 'max', min: 'min', sup: 'sup', inf: 'inf', det: 'det', dim: 'dim',
          ker: 'ker', gcd: 'gcd', mod: 'mod', bmod: 'mod', deg: 'deg', arg: 'arg'
        };

        var LATEX_BIG_OPS = {
          sum: 1, prod: 1, coprod: 1, int: 1, iint: 1, iiint: 1, oint: 1,
          bigcup: 1, bigcap: 1, lim: 1, limsup: 1, liminf: 1, max: 1, min: 1, sup: 1, inf: 1
        };

        var LATEX_BLACKBOARD = {
          R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ', P: 'ℙ', E: '𝔼', F: '𝔽', H: 'ℍ'
        };

        var LATEX_FUNCS = {
          sin: 1, cos: 1, tan: 1, cot: 1, sec: 1, csc: 1, arcsin: 1, arccos: 1, arctan: 1,
          sinh: 1, cosh: 1, tanh: 1, log: 1, ln: 1, exp: 1, lim: 1, limsup: 1, liminf: 1,
          max: 1, min: 1, sup: 1, inf: 1, det: 1, dim: 1, ker: 1, gcd: 1, mod: 1, bmod: 1, deg: 1, arg: 1
        };

        function readLatexGroup(src, pos) {
          while (pos < src.length && (src.charAt(pos) === ' ' || src.charAt(pos) === '\t')) pos++;
          if (pos >= src.length) return { content: '', nextPos: pos };
          if (src.charAt(pos) === '{') {
            var depth = 1;
            var i = pos + 1;
            while (i < src.length && depth > 0) {
              if (src.charAt(i) === '\\' && i + 1 < src.length) {
                i += 2;
                continue;
              }
              if (src.charAt(i) === '{') depth++;
              else if (src.charAt(i) === '}') depth--;
              i++;
            }
            var inner = depth === 0 ? src.slice(pos + 1, i - 1) : src.slice(pos + 1, i);
            return { content: inner, nextPos: i };
          }
          if (src.charAt(pos) === '\\') {
            var m = /^\\([A-Za-z]+|.)/.exec(src.slice(pos));
            if (m) return { content: m[0], nextPos: pos + m[0].length };
          }
          return { content: src.charAt(pos), nextPos: pos + 1 };
        }

        function readLatexBracketOpt(src, pos) {
          while (pos < src.length && (src.charAt(pos) === ' ' || src.charAt(pos) === '\t')) pos++;
          if (src.charAt(pos) !== '[') return null;
          var depth = 1;
          var i = pos + 1;
          while (i < src.length && depth > 0) {
            if (src.charAt(i) === '[') depth++;
            else if (src.charAt(i) === ']') depth--;
            i++;
          }
          if (depth !== 0) return null;
          return { content: src.slice(pos + 1, i - 1), nextPos: i };
        }

        function renderLatexSeq(src, depth) {
          var frag = document.createDocumentFragment();
          if (depth > 10 || !src) return frag;
          var s = String(src).slice(0, 1200);
          var pos = 0;

          function appendScripts(baseNode, isBigOp) {
            var subContent = null;
            var supContent = null;
            while (pos < s.length) {
              var saved = pos;
              while (pos < s.length && (s.charAt(pos) === ' ' || s.charAt(pos) === '\t')) pos++;
              var ch = s.charAt(pos);
              if (ch === '_' && subContent === null) {
                pos++;
                var sg = readLatexGroup(s, pos);
                subContent = sg.content;
                pos = sg.nextPos;
              } else if (ch === '^' && supContent === null) {
                pos++;
                var pg = readLatexGroup(s, pos);
                supContent = pg.content;
                pos = pg.nextPos;
              } else {
                pos = saved;
                break;
              }
            }
            if (subContent === null && supContent === null) {
              frag.appendChild(baseNode);
              return;
            }
            if (isBigOp) {
              var bo = document.createElement('span');
              bo.className = 'clsend-math-bigop';
              if (supContent !== null) {
                var up = document.createElement('span');
                up.className = 'clsend-math-bigop-lim';
                up.appendChild(renderLatexSeq(supContent, depth + 1));
                bo.appendChild(up);
              }
              var sym = document.createElement('span');
              sym.className = 'clsend-math-bigop-sym';
              sym.appendChild(baseNode);
              bo.appendChild(sym);
              if (subContent !== null) {
                var lo = document.createElement('span');
                lo.className = 'clsend-math-bigop-lim';
                lo.appendChild(renderLatexSeq(subContent, depth + 1));
                bo.appendChild(lo);
              }
              frag.appendChild(bo);
              return;
            }
            frag.appendChild(baseNode);
            if (subContent !== null && supContent !== null) {
              var ss = document.createElement('span');
              ss.className = 'clsend-math-subsup';
              var supE = document.createElement('span');
              supE.className = 'clsend-math-sup-inline';
              supE.appendChild(renderLatexSeq(supContent, depth + 1));
              var subE = document.createElement('span');
              subE.className = 'clsend-math-sub-inline';
              subE.appendChild(renderLatexSeq(subContent, depth + 1));
              ss.appendChild(supE);
              ss.appendChild(subE);
              frag.appendChild(ss);
            } else if (supContent !== null) {
              var sup = document.createElement('sup');
              sup.className = 'clsend-math-sup';
              sup.appendChild(renderLatexSeq(supContent, depth + 1));
              frag.appendChild(sup);
            } else {
              var sub = document.createElement('sub');
              sub.className = 'clsend-math-sub';
              sub.appendChild(renderLatexSeq(subContent, depth + 1));
              frag.appendChild(sub);
            }
          }

          while (pos < s.length) {
            var ch = s.charAt(pos);
            if (ch === '\n') {
              frag.appendChild(document.createTextNode(' '));
              pos++;
              continue;
            }
            if (ch === ' ' || ch === '\t') {
              if (frag.lastChild && frag.lastChild.textContent !== ' ') {
                frag.appendChild(document.createTextNode(' '));
              }
              while (pos < s.length && (s.charAt(pos) === ' ' || s.charAt(pos) === '\t')) pos++;
              continue;
            }
            if (ch === '~') {
              frag.appendChild(document.createTextNode('\u00A0'));
              pos++;
              continue;
            }
            if (ch === '{') {
              var grp = readLatexGroup(s, pos);
              pos = grp.nextPos;
              var grpSpan = document.createElement('span');
              grpSpan.appendChild(renderLatexSeq(grp.content, depth + 1));
              appendScripts(grpSpan, false);
              continue;
            }
            if (ch === '_' || ch === '^') {
              var emptyAnchor = document.createElement('span');
              appendScripts(emptyAnchor, false);
              continue;
            }
            if (ch === '\\') {
              var cmdMatch = /^\\([A-Za-z]+|.)/.exec(s.slice(pos));
              if (!cmdMatch) { pos++; continue; }
              var cmd = cmdMatch[1];
              pos += cmdMatch[0].length;

              if (cmd === '\\') {
                frag.appendChild(document.createElement('br'));
                continue;
              }
              if (cmd === 'left' || cmd === 'right' || cmd === 'big' || cmd === 'Big' || cmd === 'bigg' || cmd === 'Bigg') {
                while (pos < s.length && s.charAt(pos) === ' ') pos++;
                var delim = '';
                if (s.charAt(pos) === '\\') {
                  var dm = /^\\([{}|[\]().]|langle|rangle|lfloor|rfloor|lceil|rceil)/.exec(s.slice(pos));
                  if (dm) {
                    pos += dm[0].length;
                    delim = dm[1] === 'langle' ? '⟨' : dm[1] === 'rangle' ? '⟩'
                      : dm[1] === 'lfloor' ? '⌊' : dm[1] === 'rfloor' ? '⌋'
                      : dm[1] === 'lceil' ? '⌈' : dm[1] === 'rceil' ? '⌉'
                      : dm[1];
                  }
                } else if (pos < s.length) {
                  delim = s.charAt(pos);
                  pos++;
                }
                if (delim && delim !== '.') {
                  var dSpan = document.createElement('span');
                  dSpan.className = 'clsend-math-delim';
                  dSpan.textContent = delim;
                  frag.appendChild(dSpan);
                }
                continue;
              }
              if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac' || cmd === 'cfrac') {
                var numG = readLatexGroup(s, pos);
                pos = numG.nextPos;
                var denG = readLatexGroup(s, pos);
                pos = denG.nextPos;
                var fracEl = document.createElement('span');
                fracEl.className = 'clsend-math-frac';
                var numEl = document.createElement('span');
                numEl.className = 'clsend-math-num';
                numEl.appendChild(renderLatexSeq(numG.content, depth + 1));
                var denEl = document.createElement('span');
                denEl.className = 'clsend-math-den';
                denEl.appendChild(renderLatexSeq(denG.content, depth + 1));
                fracEl.appendChild(numEl);
                fracEl.appendChild(denEl);
                appendScripts(fracEl, false);
                continue;
              }
              if (cmd === 'sqrt') {
                var rootOpt = readLatexBracketOpt(s, pos);
                if (rootOpt) pos = rootOpt.nextPos;
                var radG = readLatexGroup(s, pos);
                pos = radG.nextPos;
                var sqrtEl = document.createElement('span');
                sqrtEl.className = 'clsend-math-sqrt';
                if (rootOpt && rootOpt.content) {
                  var idxEl = document.createElement('sup');
                  idxEl.className = 'clsend-math-root-idx';
                  idxEl.appendChild(renderLatexSeq(rootOpt.content, depth + 1));
                  sqrtEl.appendChild(idxEl);
                }
                var radSym = document.createElement('span');
                radSym.className = 'clsend-math-rad-sym';
                radSym.textContent = '√';
                var radBody = document.createElement('span');
                radBody.className = 'clsend-math-radicand';
                radBody.appendChild(renderLatexSeq(radG.content, depth + 1));
                sqrtEl.appendChild(radSym);
                sqrtEl.appendChild(radBody);
                appendScripts(sqrtEl, false);
                continue;
              }
              if (cmd === 'begin') {
                var envG = readLatexGroup(s, pos);
                pos = envG.nextPos;
                var envName = envG.content.trim();
                var endMarker = '\\end{' + envName + '}';
                var endIdx = s.indexOf(endMarker, pos);
                var bodyStr = endIdx >= 0 ? s.slice(pos, endIdx) : s.slice(pos);
                pos = endIdx >= 0 ? endIdx + endMarker.length : s.length;
                var isMatrix = /^(bmatrix|pmatrix|vmatrix|Vmatrix|Bmatrix|matrix|cases|aligned|array)$/.test(envName);
                var matWrap = document.createElement('span');
                matWrap.className = 'clsend-math-matrix is-' + (isMatrix ? envName : 'matrix');
                var rows = bodyStr.trim().split(/\\\\/);
                for (var mr = 0; mr < rows.length; mr++) {
                  var rowStr = rows[mr].trim();
                  if (!rowStr) continue;
                  var rowEl = document.createElement('span');
                  rowEl.className = 'clsend-math-mrow';
                  var cols = rowStr.split('&');
                  for (var mc = 0; mc < cols.length; mc++) {
                    var cellEl = document.createElement('span');
                    cellEl.className = 'clsend-math-mcell';
                    cellEl.appendChild(renderLatexSeq(cols[mc].trim(), depth + 1));
                    rowEl.appendChild(cellEl);
                  }
                  matWrap.appendChild(rowEl);
                }
                appendScripts(matWrap, false);
                continue;
              }
              if (cmd === 'text' || cmd === 'textrm' || cmd === 'mathrm' || cmd === 'operatorname') {
                var txtG = readLatexGroup(s, pos);
                pos = txtG.nextPos;
                var txtSpan = document.createElement('span');
                txtSpan.className = 'clsend-math-text';
                txtSpan.textContent = txtG.content;
                appendScripts(txtSpan, false);
                continue;
              }
              if (cmd === 'mathbf' || cmd === 'textbf' || cmd === 'boldsymbol' || cmd === 'bm') {
                var bfG = readLatexGroup(s, pos);
                pos = bfG.nextPos;
                var bfSpan = document.createElement('span');
                bfSpan.className = 'clsend-math-bold';
                bfSpan.appendChild(renderLatexSeq(bfG.content, depth + 1));
                appendScripts(bfSpan, false);
                continue;
              }
              if (cmd === 'mathit' || cmd === 'textit') {
                var itG = readLatexGroup(s, pos);
                pos = itG.nextPos;
                var itSpan = document.createElement('span');
                itSpan.className = 'clsend-math-var';
                itSpan.appendChild(renderLatexSeq(itG.content, depth + 1));
                appendScripts(itSpan, false);
                continue;
              }
              if (cmd === 'mathbb') {
                var bbG = readLatexGroup(s, pos);
                pos = bbG.nextPos;
                var bbSpan = document.createElement('span');
                bbSpan.className = 'clsend-math-bb';
                var bbTxt = bbG.content.trim();
                bbSpan.textContent = LATEX_BLACKBOARD[bbTxt] || bbTxt;
                appendScripts(bbSpan, false);
                continue;
              }
              if (cmd === 'boxed') {
                var bxG = readLatexGroup(s, pos);
                pos = bxG.nextPos;
                var bxSpan = document.createElement('span');
                bxSpan.className = 'clsend-math-boxed';
                bxSpan.appendChild(renderLatexSeq(bxG.content, depth + 1));
                appendScripts(bxSpan, false);
                continue;
              }
              if (cmd === 'vec' || cmd === 'bar' || cmd === 'overline' || cmd === 'hat' || cmd === 'tilde' || cmd === 'dot' || cmd === 'ddot' || cmd === 'underline') {
                var acG = readLatexGroup(s, pos);
                pos = acG.nextPos;
                var acSpan = document.createElement('span');
                acSpan.className = 'clsend-math-accent is-' + cmd;
                acSpan.appendChild(renderLatexSeq(acG.content, depth + 1));
                appendScripts(acSpan, false);
                continue;
              }
              if (Object.prototype.hasOwnProperty.call(LATEX_SYMBOLS, cmd)) {
                var symText = LATEX_SYMBOLS[cmd];
                if (cmd === 'quad' || cmd === 'qquad' || cmd === ',' || cmd === ';' || cmd === ':' || cmd === '!') {
                  frag.appendChild(document.createTextNode(symText));
                  continue;
                }
                var symSpan = document.createElement('span');
                symSpan.className = LATEX_FUNCS[cmd] ? 'clsend-math-fn' : (LATEX_BIG_OPS[cmd] ? 'clsend-math-bigop-glyph' : 'clsend-math-sym');
                symSpan.textContent = symText;
                appendScripts(symSpan, Boolean(LATEX_BIG_OPS[cmd]));
                continue;
              }
              var unkSpan = document.createElement('span');
              unkSpan.className = 'clsend-math-sym';
              unkSpan.textContent = cmd;
              appendScripts(unkSpan, false);
              continue;
            }
            if (/[A-Za-z]/.test(ch)) {
              var vSpan = document.createElement('span');
              vSpan.className = 'clsend-math-var';
              vSpan.textContent = ch;
              pos++;
              appendScripts(vSpan, false);
              continue;
            }
            if (ch === '-') {
              var mSpan = document.createElement('span');
              mSpan.className = 'clsend-math-op';
              mSpan.textContent = '−';
              pos++;
              appendScripts(mSpan, false);
              continue;
            }
            if (ch === '+' || ch === '=' || ch === '<' || ch === '>') {
              var oSpan = document.createElement('span');
              oSpan.className = 'clsend-math-op';
              oSpan.textContent = ' ' + ch + ' ';
              pos++;
              frag.appendChild(oSpan);
              continue;
            }
            var plainSpan = document.createElement('span');
            plainSpan.textContent = ch;
            pos++;
            appendScripts(plainSpan, false);
          }

          return frag;
        }

        function createMathInlineEl(latex) {
          var el = document.createElement('span');
          el.className = 'clsend-ai-math-inline';
          el.setAttribute('data-latex', String(latex || ''));
          el.appendChild(renderLatexSeq(String(latex || '').trim(), 0));
          return el;
        }

        function createMathBlockEl(latex) {
          var clean = String(latex || '').trim();
          var wrap = document.createElement('div');
          wrap.className = 'clsend-ai-math-block';

          var head = document.createElement('div');
          head.className = 'clsend-ai-math-head';
          var lbl = document.createElement('span');
          lbl.className = 'clsend-ai-math-label';
          lbl.textContent = aiT('mathLabel');
          var copyBtn = document.createElement('button');
          copyBtn.type = 'button';
          copyBtn.className = 'clsend-ai-codecopy';
          copyBtn.textContent = aiT('copyLatex');
          copyBtn.addEventListener('click', function () {
            copyTextToClipboard(clean);
            copyBtn.textContent = aiT('copied');
            window.setTimeout(function () {
              copyBtn.textContent = aiT('copyLatex');
            }, 1500);
          });
          head.appendChild(lbl);
          head.appendChild(copyBtn);

          var body = document.createElement('div');
          body.className = 'clsend-ai-math-body';
          body.appendChild(renderLatexSeq(clean, 0));

          wrap.appendChild(head);
          wrap.appendChild(body);
          return wrap;
        }

        function appendSafeInlineMarkdown(parent, text, depth) {
          var d = depth || 0;
          var src = String(text || '');
          // Convert safe inline HTML tags AI models occasionally emit into plain Markdown markers or breaks
          src = src
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<\s*(strong|b)\s*>([\s\S]*?)<\s*\/\s*\1\s*>/gi, '**$2**')
            .replace(/<\s*(em|i)\s*>([\s\S]*?)<\s*\/\s*\1\s*>/gi, '*$2*')
            .replace(/<\s*(s|del|strike)\s*>([\s\S]*?)<\s*\/\s*\1\s*>/gi, '~~$2~~')
            .replace(/<\s*u\s*>([\s\S]*?)<\s*\/\s*u\s*>/gi, '++$2++')
            .replace(/<\s*mark\s*>([\s\S]*?)<\s*\/\s*mark\s*>/gi, '==$2==')
            .replace(/<\s*code\s*>([\s\S]*?)<\s*\/\s*code\s*>/gi, '`$2`')
            .replace(/<\s*kbd\s*>([\s\S]*?)<\s*\/\s*kbd\s*>/gi, '[[KBD:$2]]');

          if (d > 4) {
            parent.appendChild(document.createTextNode(src));
            return;
          }

          var tokenRe = /(`[^`]+`|\[\[KBD:[^\]\n]+?\]\]|\\\([\s\S]+?\\\)|\$(?!\s)(?:\\.|[^$\\\n])+?(?<!\s)\$(?!\d)|\*\*\*[^*\n]+?\*\*\*|___[^_\n]+?___|\*\*[^*\n]+?\*\*|__[^_\n]+?__|==[^=\n]+?==|\+\+[^+\n]+?\+\+|~~[^~\n]+?~~|\[[^\]\n]+\]\((https?:\/\/[^\s)]+)\)|\*[^*\s\n](?:[^*\n]*?[^*\s\n])?\*|(?<![A-Za-z0-9])_[^_\s\n](?:[^_\n]*?[^_\s\n])?_(?![A-Za-z0-9])|https?:\/\/[^\s<>()]+|\n)/g;
          var lastIdx = 0;
          var match;
          while ((match = tokenRe.exec(src)) !== null) {
            if (match.index > lastIdx) {
              parent.appendChild(document.createTextNode(src.slice(lastIdx, match.index)));
            }
            var tok = match[0];
            if (tok === '\n') {
              parent.appendChild(document.createElement('br'));
            } else if (tok.charAt(0) === '`') {
              var codeEl = document.createElement('code');
              codeEl.className = 'clsend-ai-inline-code';
              codeEl.textContent = tok.slice(1, -1);
              parent.appendChild(codeEl);
            } else if (tok.indexOf('[[KBD:') === 0 && tok.slice(-2) === ']]') {
              var kbdEl = document.createElement('kbd');
              kbdEl.className = 'clsend-ai-kbd';
              kbdEl.textContent = tok.slice(6, -2).trim();
              parent.appendChild(kbdEl);
            } else if (tok.slice(0, 2) === '\\(' && tok.slice(-2) === '\\)') {
              parent.appendChild(createMathInlineEl(tok.slice(2, -2)));
            } else if (tok.charAt(0) === '$' && tok.charAt(tok.length - 1) === '$' && tok.length >= 3) {
              var mathInner = tok.slice(1, -1);
              if (/^\d+(?:[.,]\d+)?$/.test(mathInner.trim())) {
                parent.appendChild(document.createTextNode(tok));
              } else {
                parent.appendChild(createMathInlineEl(mathInner));
              }
            } else if ((tok.slice(0, 3) === '***' && tok.slice(-3) === '***') || (tok.slice(0, 3) === '___' && tok.slice(-3) === '___')) {
              var biStrong = document.createElement('strong');
              var biEm = document.createElement('em');
              appendSafeInlineMarkdown(biEm, tok.slice(3, -3), d + 1);
              biStrong.appendChild(biEm);
              parent.appendChild(biStrong);
            } else if ((tok.slice(0, 2) === '**' && tok.slice(-2) === '**') || (tok.slice(0, 2) === '__' && tok.slice(-2) === '__')) {
              var strongEl = document.createElement('strong');
              appendSafeInlineMarkdown(strongEl, tok.slice(2, -2), d + 1);
              parent.appendChild(strongEl);
            } else if (tok.slice(0, 2) === '==' && tok.slice(-2) === '==') {
              var markEl = document.createElement('mark');
              markEl.className = 'clsend-ai-mark';
              appendSafeInlineMarkdown(markEl, tok.slice(2, -2), d + 1);
              parent.appendChild(markEl);
            } else if (tok.slice(0, 2) === '++' && tok.slice(-2) === '++') {
              var insEl = document.createElement('ins');
              appendSafeInlineMarkdown(insEl, tok.slice(2, -2), d + 1);
              parent.appendChild(insEl);
            } else if (tok.slice(0, 2) === '~~' && tok.slice(-2) === '~~') {
              var delEl = document.createElement('s');
              appendSafeInlineMarkdown(delEl, tok.slice(2, -2), d + 1);
              parent.appendChild(delEl);
            } else if ((tok.charAt(0) === '*' && tok.charAt(tok.length - 1) === '*') || (tok.charAt(0) === '_' && tok.charAt(tok.length - 1) === '_')) {
              var emEl = document.createElement('em');
              appendSafeInlineMarkdown(emEl, tok.slice(1, -1), d + 1);
              parent.appendChild(emEl);
            } else if (tok.charAt(0) === '[' && match[2]) {
              var closeBracket = tok.indexOf('](');
              var linkText = tok.slice(1, closeBracket);
              var href = match[2];
              var aEl = document.createElement('a');
              aEl.className = 'clsend-ai-link';
              aEl.href = href;
              aEl.target = '_blank';
              aEl.rel = 'noopener noreferrer';
              appendSafeInlineMarkdown(aEl, linkText, d + 1);
              parent.appendChild(aEl);
            } else if (/^https?:\/\//i.test(tok)) {
              var trailing = '';
              var cleanUrl = tok;
              var trailMatch = /([.,;:!?]+)$/.exec(cleanUrl);
              if (trailMatch) {
                trailing = trailMatch[1];
                cleanUrl = cleanUrl.slice(0, -trailing.length);
              }
              var urlEl = document.createElement('a');
              urlEl.className = 'clsend-ai-link';
              urlEl.href = cleanUrl;
              urlEl.target = '_blank';
              urlEl.rel = 'noopener noreferrer';
              urlEl.textContent = cleanUrl;
              parent.appendChild(urlEl);
              if (trailing) {
                parent.appendChild(document.createTextNode(trailing));
              }
            } else {
              parent.appendChild(document.createTextNode(tok));
            }
            lastIdx = tokenRe.lastIndex;
          }
          if (lastIdx < src.length) {
            parent.appendChild(document.createTextNode(src.slice(lastIdx)));
          }
        }

        function splitTableCells(line) {
          var s = String(line || '').trim();
          if (s.charAt(0) === '|') s = s.slice(1);
          if (s.charAt(s.length - 1) === '|') s = s.slice(0, -1);
          return s.split('|').map(function (c) { return c.trim(); });
        }

        function isTableSeparatorLine(line) {
          var s = String(line || '').trim();
          if (s.indexOf('|') === -1 && s.indexOf('-') === -1) return false;
          var cells = splitTableCells(s);
          if (cells.length === 0) return false;
          return cells.every(function (c) { return /^:?-{2,}:?$/.test(c); });
        }

        function parseTableAlignments(line) {
          return splitTableCells(line).map(function (c) {
            if (c.charAt(0) === ':' && c.charAt(c.length - 1) === ':') return 'center';
            if (c.charAt(c.length - 1) === ':') return 'right';
            return 'left';
          });
        }

        function isHrLine(trimmed) {
          return /^(?:[-*_]\s*){3,}$/.test(trimmed);
        }

        function isListItemLine(raw) {
          return /^\s*(?:[-*+•]\s+|\d+[.)]\s+)/.test(raw);
        }

        function buildNestedList(rawLines, startIdx) {
          var idx = startIdx;
          var firstTrim = rawLines[idx].trim();
          var isOrdered = /^\d+[.)]\s+/.test(firstTrim);
          var hasTask = /^[-*+•]\s+\[[ xX]\]\s+/.test(firstTrim);
          var listEl = document.createElement(isOrdered ? 'ol' : 'ul');
          listEl.className = 'clsend-ai-md-list' + (hasTask ? ' is-task' : '');
          if (isOrdered) {
            var startNum = parseInt(firstTrim, 10);
            if (!isNaN(startNum) && startNum !== 1) listEl.setAttribute('start', String(startNum));
          }
          var baseIndent = (rawLines[idx].match(/^(\s*)/) || ['', ''])[1].length;

          while (idx < rawLines.length) {
            var cur = rawLines[idx];
            var curTrim = cur.trim();
            if (!curTrim) break;
            if (!isListItemLine(cur)) break;
            var curIndent = (cur.match(/^(\s*)/) || ['', ''])[1].length;
            if (curIndent < baseIndent) break;
            if (curIndent > baseIndent) {
              var nestedRes = buildNestedList(rawLines, idx);
              if (listEl.lastChild) {
                listEl.lastChild.appendChild(nestedRes.el);
              } else {
                listEl.appendChild(nestedRes.el);
              }
              idx = nestedRes.nextIdx;
              continue;
            }
            var curOrdered = /^\d+[.)]\s+/.test(curTrim);
            if (curOrdered !== isOrdered && idx > startIdx) break;

            var li = document.createElement('li');
            var taskMatch = /^[-*+•]\s+\[([ xX])\]\s+(.+)$/.exec(curTrim);
            if (taskMatch) {
              listEl.classList.add('is-task');
              var checked = taskMatch[1].toLowerCase() === 'x';
              var row = document.createElement('div');
              row.className = 'clsend-ai-task-row';
              var box = document.createElement('span');
              box.className = 'clsend-ai-task-box' + (checked ? ' is-checked' : '');
              box.textContent = checked ? '✓' : '';
              var txt = document.createElement('span');
              txt.className = 'clsend-ai-task-text' + (checked ? ' is-done' : '');
              appendSafeInlineMarkdown(txt, taskMatch[2], 0);
              row.appendChild(box);
              row.appendChild(txt);
              li.appendChild(row);
            } else {
              var content = isOrdered
                ? curTrim.replace(/^\d+[.)]\s+/, '')
                : curTrim.replace(/^[-*+•]\s+/, '');
              appendSafeInlineMarkdown(li, content, 0);
            }
            listEl.appendChild(li);
            idx++;
          }

          return { el: listEl, nextIdx: idx };
        }

        function createFormattedMarkdownFragment(text) {
          var frag = document.createDocumentFragment();
          var rawLines = String(text || '').replace(/\r\n/g, '\n').split('\n');
          var i = 0;

          while (i < rawLines.length) {
            var line = rawLines[i];
            var trimmed = line.trim();

            if (!trimmed) {
              i++;
              continue;
            }

            // Fenced code block ```lang ... ```
            if (trimmed.indexOf('```') === 0) {
              var langLabel = trimmed.slice(3).trim() || 'code';
              var codeLines = [];
              i++;
              while (i < rawLines.length && rawLines[i].trim().indexOf('```') !== 0) {
                codeLines.push(rawLines[i]);
                i++;
              }
              if (i < rawLines.length) i++;
              var codeText = codeLines.join('\n');
              var codeWrap = document.createElement('div');
              codeWrap.className = 'clsend-ai-codewrap';
              var codeHead = document.createElement('div');
              codeHead.className = 'clsend-ai-codehead';
              var langSpan = document.createElement('span');
              langSpan.className = 'clsend-ai-codelang';
              langSpan.textContent = langLabel;
              var copyCodeBtn = document.createElement('button');
              copyCodeBtn.type = 'button';
              copyCodeBtn.className = 'clsend-ai-codecopy';
              copyCodeBtn.textContent = 'Sao chép';
              (function (btnRef, snippet) {
                btnRef.addEventListener('click', function () {
                  copyTextToClipboard(snippet);
                  btnRef.textContent = 'Đã chép ✓';
                  window.setTimeout(function () {
                    btnRef.textContent = 'Sao chép';
                  }, 1600);
                });
              })(copyCodeBtn, codeText);
              codeHead.appendChild(langSpan);
              codeHead.appendChild(copyCodeBtn);
              var pre = document.createElement('pre');
              pre.className = 'clsend-ai-codeblock';
              var code = document.createElement('code');
              code.textContent = codeText;
              pre.appendChild(code);
              codeWrap.appendChild(codeHead);
              codeWrap.appendChild(pre);
              frag.appendChild(codeWrap);
              continue;
            }

            // Block math $$...$$ or \[...\]
            if (trimmed.indexOf('$$') === 0) {
              if (trimmed.length >= 4 && trimmed.lastIndexOf('$$') > 0) {
                var singleMath = trimmed.slice(2, trimmed.lastIndexOf('$$')).trim();
                if (singleMath) {
                  frag.appendChild(createMathBlockEl(singleMath));
                  i++;
                  continue;
                }
              }
              var mathLines = [];
              var firstMathRest = trimmed.slice(2).trim();
              if (firstMathRest) mathLines.push(firstMathRest);
              i++;
              while (i < rawLines.length) {
                var mTrim = rawLines[i].trim();
                var closeIdx = mTrim.indexOf('$$');
                if (closeIdx !== -1) {
                  var beforeClose = mTrim.slice(0, closeIdx).trim();
                  if (beforeClose) mathLines.push(beforeClose);
                  i++;
                  break;
                }
                mathLines.push(rawLines[i]);
                i++;
              }
              if (mathLines.join('\n').trim()) {
                frag.appendChild(createMathBlockEl(mathLines.join('\n')));
              }
              continue;
            }

            if (trimmed.indexOf('\\[') === 0) {
              var closeBrk = trimmed.indexOf('\\]');
              if (closeBrk > 0) {
                var singleBrk = trimmed.slice(2, closeBrk).trim();
                if (singleBrk) {
                  frag.appendChild(createMathBlockEl(singleBrk));
                  i++;
                  continue;
                }
              }
              var brkLines = [];
              var firstBrkRest = trimmed.slice(2).trim();
              if (firstBrkRest) brkLines.push(firstBrkRest);
              i++;
              while (i < rawLines.length) {
                var bTrim = rawLines[i].trim();
                var bClose = bTrim.indexOf('\\]');
                if (bClose !== -1) {
                  var bBefore = bTrim.slice(0, bClose).trim();
                  if (bBefore) brkLines.push(bBefore);
                  i++;
                  break;
                }
                brkLines.push(rawLines[i]);
                i++;
              }
              if (brkLines.join('\n').trim()) {
                frag.appendChild(createMathBlockEl(brkLines.join('\n')));
              }
              continue;
            }

            // Horizontal rule --- / *** / ___
            if (isHrLine(trimmed)) {
              var hr = document.createElement('hr');
              hr.className = 'clsend-ai-md-hr';
              frag.appendChild(hr);
              i++;
              continue;
            }

            // Heading (# .. ######)
            var headingMatch = /^(#{1,6})\s+(.+)$/.exec(trimmed);
            if (headingMatch) {
              var level = Math.min(4, headingMatch[1].length);
              var headingEl = document.createElement('div');
              headingEl.className = 'clsend-ai-md-heading is-h' + level;
              appendSafeInlineMarkdown(headingEl, headingMatch[2].replace(/\s+#+$/, ''), 0);
              frag.appendChild(headingEl);
              i++;
              continue;
            }

            // Markdown table
            if (trimmed.indexOf('|') !== -1 && i + 1 < rawLines.length && isTableSeparatorLine(rawLines[i + 1])) {
              var headers = splitTableCells(trimmed);
              var aligns = parseTableAlignments(rawLines[i + 1]);
              i += 2;
              var tableWrap = document.createElement('div');
              tableWrap.className = 'clsend-ai-table-wrap';
              var table = document.createElement('table');
              table.className = 'clsend-ai-table';
              var thead = document.createElement('thead');
              var headTr = document.createElement('tr');
              for (var h = 0; h < headers.length; h++) {
                var th = document.createElement('th');
                if (aligns[h] && aligns[h] !== 'left') th.style.textAlign = aligns[h];
                appendSafeInlineMarkdown(th, headers[h], 0);
                headTr.appendChild(th);
              }
              thead.appendChild(headTr);
              table.appendChild(thead);
              var tbody = document.createElement('tbody');
              while (i < rawLines.length && rawLines[i].trim() && rawLines[i].trim().indexOf('|') !== -1) {
                var rowCells = splitTableCells(rawLines[i]);
                var tr = document.createElement('tr');
                for (var c = 0; c < headers.length; c++) {
                  var td = document.createElement('td');
                  if (aligns[c] && aligns[c] !== 'left') td.style.textAlign = aligns[c];
                  appendSafeInlineMarkdown(td, rowCells[c] || '', 0);
                  tr.appendChild(td);
                }
                tbody.appendChild(tr);
                i++;
              }
              table.appendChild(tbody);
              tableWrap.appendChild(table);
              frag.appendChild(tableWrap);
              continue;
            }

            // Blockquote / Callout (> [!TIP] ...)
            if (/^>\s?/.test(trimmed)) {
              var quoteParts = [];
              while (i < rawLines.length && /^>\s?/.test(rawLines[i].trim())) {
                quoteParts.push(rawLines[i].trim().replace(/^>\s?/, ''));
                i++;
              }
              var quoteEl = document.createElement('blockquote');
              quoteEl.className = 'clsend-ai-md-quote';
              var calloutMatch = /^\[!(NOTE|TIP|WARNING|IMPORTANT|CAUTION)\]\s*(.*)$/i.exec(quoteParts[0] || '');
              var startQ = 0;
              if (calloutMatch) {
                var cKind = calloutMatch[1].toUpperCase();
                var toneCls = cKind === 'TIP' ? 'is-tip' : (cKind === 'WARNING' || cKind === 'CAUTION' ? 'is-warning' : (cKind === 'IMPORTANT' ? 'is-important' : 'is-note'));
                quoteEl.classList.add(toneCls);
                var cTitle = document.createElement('div');
                cTitle.className = 'clsend-ai-callout-title';
                cTitle.textContent = cKind === 'TIP' ? 'MẸO HAY' : (cKind === 'WARNING' || cKind === 'CAUTION' ? 'LƯU Ý' : (cKind === 'IMPORTANT' ? 'QUAN TRỌNG' : 'GHI CHÚ'));
                quoteEl.appendChild(cTitle);
                if (calloutMatch[2]) {
                  appendSafeInlineMarkdown(quoteEl, calloutMatch[2], 0);
                  if (quoteParts.length > 1) quoteEl.appendChild(document.createElement('br'));
                }
                startQ = 1;
              }
              for (var q = startQ; q < quoteParts.length; q++) {
                if (q > startQ) quoteEl.appendChild(document.createElement('br'));
                appendSafeInlineMarkdown(quoteEl, quoteParts[q], 0);
              }
              frag.appendChild(quoteEl);
              continue;
            }

            // Lists (unordered / task / ordered / nested)
            if (isListItemLine(line)) {
              var listRes = buildNestedList(rawLines, i);
              frag.appendChild(listRes.el);
              i = listRes.nextIdx;
              continue;
            }

            // Paragraph lines
            var p = document.createElement('p');
            p.className = 'clsend-ai-md-p';
            var paraCount = 0;
            while (i < rawLines.length) {
              var curLine = rawLines[i];
              var curTrim = curLine.trim();
              if (
                !curTrim ||
                curTrim.indexOf('```') === 0 ||
                curTrim.indexOf('$$') === 0 ||
                curTrim.indexOf('\\[') === 0 ||
                isHrLine(curTrim) ||
                /^#{1,6}\s+/.test(curTrim) ||
                /^>\s?/.test(curTrim) ||
                isListItemLine(curLine) ||
                (curTrim.indexOf('|') !== -1 && i + 1 < rawLines.length && isTableSeparatorLine(rawLines[i + 1]))
              ) {
                break;
              }
              if (paraCount > 0) p.appendChild(document.createElement('br'));
              appendSafeInlineMarkdown(p, curLine, 0);
              paraCount++;
              i++;
            }
            frag.appendChild(p);
          }

          return frag;
        }

        // Saved conversations storage (Gemini-style history sidebar)
        var SESSIONS_STORAGE_KEY = 'clsend_ai_sessions_v1';
        var ACTIVE_SESSION_STORAGE_KEY = 'clsend_ai_active_session_v1';
        var SIDEBAR_OPEN_STORAGE_KEY = 'clsend_ai_sidebar_open_v1';
        var MAX_SAVED_SESSIONS = 40;
        var savedSessions = [];
        var activeSessionId = null;
        var editingSessionId = null;
        var clearAllConfirmTimer = null;
        var clearAllArmed = false;
        var saveToastTimer = null;
        var panelAnimTimer = null;
        var fabPopTimer = null;

        function genSessionId() {
          return 'chat_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
        }

        function deriveSessionTitle(text) {
          var clean = String(text || '')
            .replace(/^📎\s*/, '')
            .replace(/[\r\n]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          if (!clean) return aiT('untitledChat');
          return clean.length > 44 ? clean.slice(0, 44).trim() + '…' : clean;
        }

        function formatSessionTime(ts) {
          if (!ts) return '';
          try {
            var d = new Date(ts);
            var now = new Date();
            var loc = getActiveAiLocaleTag();
            if (d.toDateString() === now.toDateString()) {
              return d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
            }
            return d.toLocaleDateString(loc, { day: '2-digit', month: '2-digit' });
          } catch (e) {
            return '';
          }
        }

        function loadSessionsFromStorage() {
          try {
            var raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
            if (raw) {
              var parsed = JSON.parse(raw);
              if (Array.isArray(parsed)) {
                savedSessions = parsed.filter(function (s) {
                  return s && typeof s.id === 'string' && Array.isArray(s.messages);
                }).slice(0, MAX_SAVED_SESSIONS);
              }
            }
          } catch (e) {
            savedSessions = [];
          }
          try {
            var savedActive = localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
            if (savedActive && savedSessions.some(function (s) { return s.id === savedActive; })) {
              activeSessionId = savedActive;
            }
          } catch (e) {}
        }

        function saveSessionsToStorage() {
          try {
            localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(savedSessions.slice(0, MAX_SAVED_SESSIONS)));
            if (activeSessionId) {
              localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, activeSessionId);
            } else {
              localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
            }
          } catch (e) {}
        }

        function findActiveSession() {
          if (!activeSessionId) return null;
          for (var i = 0; i < savedSessions.length; i++) {
            if (savedSessions[i].id === activeSessionId) return savedSessions[i];
          }
          return null;
        }

        function showSaveToast(msg) {
          if (!saveToastEl) return;
          saveToastEl.textContent = msg;
          saveToastEl.classList.add('is-show');
          if (saveToastTimer) window.clearTimeout(saveToastTimer);
          saveToastTimer = window.setTimeout(function () {
            saveToastEl.classList.remove('is-show');
          }, 1800);
        }

        function updateSaveHeaderBtnState() {
          if (!saveBtn) return;
          var sess = findActiveSession();
          var isPinned = Boolean(sess && sess.pinned);
          saveBtn.classList.toggle('is-saved', isPinned);
          saveBtn.title = isPinned ? aiT('savePinnedTitle') : aiT('saveTitle');
          saveBtn.setAttribute('aria-label', isPinned ? aiT('savePinnedTitle') : aiT('saveTitle'));
        }

        function setSidebarOpen(open, persist) {
          var next = Boolean(open);
          panel.classList.toggle('is-sidebar-collapsed', !next);
          if (persist) {
            try {
              localStorage.setItem(SIDEBAR_OPEN_STORAGE_KEY, next ? '1' : '0');
            } catch (e) {}
          }
        }

        function initSidebarPreference() {
          var vp = getViewportSize();
          if (vp.vw < 768) {
            setSidebarOpen(false, false);
            return;
          }
          try {
            var stored = localStorage.getItem(SIDEBAR_OPEN_STORAGE_KEY);
            if (stored === '0') {
              setSidebarOpen(false, false);
              return;
            }
          } catch (e) {}
          setSidebarOpen(true, false);
        }

        function ensureActiveSessionRecord(firstUserText) {
          var existing = findActiveSession();
          if (existing) return existing;
          var now = Date.now();
          var newSess = {
            id: genSessionId(),
            title: deriveSessionTitle(firstUserText),
            pinned: false,
            updatedAt: now,
            messages: []
          };
          activeSessionId = newSess.id;
          savedSessions.unshift(newSess);
          if (savedSessions.length > MAX_SAVED_SESSIONS) {
            savedSessions = savedSessions.slice(0, MAX_SAVED_SESSIONS);
          }
          saveSessionsToStorage();
          return newSess;
        }

        function appendMessageToActiveSession(role, content, extraMeta) {
          var defaultTitle = aiT('untitledChat');
          var sess = ensureActiveSessionRecord(role === 'user' ? content : defaultTitle);
          var rec = { role: role, content: content, ts: Date.now() };
          if (extraMeta && typeof extraMeta === 'object') {
            if (extraMeta.imageThumb && typeof extraMeta.imageThumb === 'string' && extraMeta.imageThumb.length < 38000) {
              rec.imageThumb = extraMeta.imageThumb;
            }
            if (extraMeta.navTarget && typeof extraMeta.navTarget === 'string') {
              rec.navTarget = extraMeta.navTarget;
            }
          }
          sess.messages.push(rec);
          if (sess.messages.length > 60) {
            sess.messages = sess.messages.slice(-60);
          }
          if ((!sess.title || sess.title === 'Cuộc trò chuyện mới' || sess.title === defaultTitle) && role === 'user') {
            sess.title = deriveSessionTitle(content);
          }
          sess.updatedAt = Date.now();
          savedSessions.sort(function (a, b) {
            if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
            return (b.updatedAt || 0) - (a.updatedAt || 0);
          });
          saveSessionsToStorage();
          renderSessionList();
          updateSaveHeaderBtnState();
        }

        function makeSvgIcon(pathDefs, size) {
          var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          svg.setAttribute('width', String(size || 13));
          svg.setAttribute('height', String(size || 13));
          svg.setAttribute('viewBox', '0 0 24 24');
          svg.setAttribute('fill', 'none');
          svg.setAttribute('stroke', 'currentColor');
          svg.setAttribute('stroke-width', '2');
          svg.setAttribute('stroke-linecap', 'round');
          svg.setAttribute('stroke-linejoin', 'round');
          for (var p = 0; p < pathDefs.length; p++) {
            var el = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            el.setAttribute('d', pathDefs[p]);
            svg.appendChild(el);
          }
          return svg;
        }

        function createSessionItemElement(sess) {
          var item = document.createElement('div');
          item.className = 'clsend-ai-session-item' +
            (sess.id === activeSessionId ? ' is-active' : '') +
            (sess.pinned ? ' is-pinned' : '');

          var body = document.createElement('div');
          body.className = 'clsend-ai-session-body';

          if (editingSessionId === sess.id) {
            var renameInput = document.createElement('input');
            renameInput.type = 'text';
            renameInput.className = 'clsend-ai-session-rename-input';
            renameInput.value = sess.title || '';
            renameInput.maxLength = 60;
            var committed = false;
            var commitRename = function () {
              if (committed) return;
              committed = true;
              var val = renameInput.value.trim();
              if (val) {
                sess.title = val;
                saveSessionsToStorage();
              }
              editingSessionId = null;
              renderSessionList();
            };
            renameInput.addEventListener('click', function (e) { e.stopPropagation(); });
            renameInput.addEventListener('keydown', function (e) {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitRename();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                committed = true;
                editingSessionId = null;
                renderSessionList();
              }
            });
            renameInput.addEventListener('blur', commitRename);
            body.appendChild(renameInput);
            window.setTimeout(function () {
              renameInput.focus();
              renameInput.select();
            }, 0);
          } else {
            var titleEl = document.createElement('div');
            titleEl.className = 'clsend-ai-session-title';
            titleEl.textContent = sess.title || aiT('untitledChat');
            var metaEl = document.createElement('div');
            metaEl.className = 'clsend-ai-session-meta';
            var countLabel = (sess.messages ? sess.messages.length : 0) + ' ' + aiT('msgUnit');
            var timeLabel = formatSessionTime(sess.updatedAt);
            metaEl.textContent = timeLabel ? countLabel + ' · ' + timeLabel : countLabel;
            body.appendChild(titleEl);
            body.appendChild(metaEl);
          }

          var actions = document.createElement('div');
          actions.className = 'clsend-ai-session-actions';

          var pinBtn = document.createElement('button');
          pinBtn.type = 'button';
          pinBtn.className = 'clsend-ai-mini-btn' + (sess.pinned ? ' is-pinned' : '');
          pinBtn.title = sess.pinned ? aiT('unpinTitle') : aiT('pinTitle');
          pinBtn.appendChild(makeSvgIcon(['m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z'], 12));
          pinBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            sess.pinned = !sess.pinned;
            savedSessions.sort(function (a, b) {
              if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
              return (b.updatedAt || 0) - (a.updatedAt || 0);
            });
            saveSessionsToStorage();
            renderSessionList();
            updateSaveHeaderBtnState();
          });

          var editBtn = document.createElement('button');
          editBtn.type = 'button';
          editBtn.className = 'clsend-ai-mini-btn';
          editBtn.title = aiT('renameTitle');
          editBtn.appendChild(makeSvgIcon(['M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'], 12));
          editBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            editingSessionId = sess.id;
            renderSessionList();
          });

          var delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'clsend-ai-mini-btn is-danger';
          delBtn.title = aiT('deleteTitle');
          delBtn.appendChild(makeSvgIcon(['M3 6h18', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6', 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'], 12));
          delBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            savedSessions = savedSessions.filter(function (s) { return s.id !== sess.id; });
            if (activeSessionId === sess.id) {
              activeSessionId = null;
              history = [];
              renderWelcomeState();
            }
            saveSessionsToStorage();
            renderSessionList();
            updateSaveHeaderBtnState();
          });

          actions.appendChild(pinBtn);
          actions.appendChild(editBtn);
          actions.appendChild(delBtn);

          item.appendChild(body);
          item.appendChild(actions);
          item.addEventListener('click', function () {
            if (editingSessionId === sess.id) return;
            openSessionById(sess.id);
          });
          return item;
        }

        function renderSessionList() {
          if (!sessionListEl) return;
          while (sessionListEl.firstChild) {
            sessionListEl.removeChild(sessionListEl.firstChild);
          }
          var q = searchInputEl ? searchInputEl.value.trim().toLowerCase() : '';
          var filtered = savedSessions.filter(function (s) {
            if (!q) return true;
            if (String(s.title || '').toLowerCase().indexOf(q) !== -1) return true;
            for (var m = 0; m < (s.messages || []).length; m++) {
              if (String(s.messages[m].content || '').toLowerCase().indexOf(q) !== -1) return true;
            }
            return false;
          });

          if (sessionCountEl) {
            sessionCountEl.textContent = aiT('savedCount', { n: savedSessions.length });
          }

          if (filtered.length === 0) {
            var empty = document.createElement('p');
            empty.className = 'clsend-ai-session-empty';
            empty.textContent = q
              ? aiT('emptySearch')
              : aiT('emptyHistory');
            sessionListEl.appendChild(empty);
            return;
          }

          var pinnedItems = filtered.filter(function (s) { return Boolean(s.pinned); });
          var recentItems = filtered.filter(function (s) { return !s.pinned; });

          if (pinnedItems.length > 0) {
            var pLbl = document.createElement('p');
            pLbl.className = 'clsend-ai-session-group-label';
            pLbl.textContent = aiT('pinnedGroup');
            sessionListEl.appendChild(pLbl);
            for (var pi = 0; pi < pinnedItems.length; pi++) {
              sessionListEl.appendChild(createSessionItemElement(pinnedItems[pi]));
            }
          }

          if (recentItems.length > 0) {
            var rLbl = document.createElement('p');
            rLbl.className = 'clsend-ai-session-group-label';
            rLbl.textContent = pinnedItems.length > 0 ? aiT('recentGroup') : aiT('historyGroup');
            sessionListEl.appendChild(rLbl);
            for (var ri = 0; ri < recentItems.length; ri++) {
              sessionListEl.appendChild(createSessionItemElement(recentItems[ri]));
            }
          }
        }

        function renderWelcomeState() {
          while (messagesEl.firstChild) {
            messagesEl.removeChild(messagesEl.firstChild);
          }
          var wrap = document.createElement('div');
          wrap.className = 'clsend-ai-welcome';

          var badge = document.createElement('div');
          badge.className = 'clsend-ai-welcome-badge';
          badge.textContent = '✦';

          var title = document.createElement('h3');
          title.className = 'clsend-ai-welcome-title';
          title.textContent = aiT('welcomeTitle');

          var sub = document.createElement('p');
          sub.className = 'clsend-ai-welcome-sub';
          sub.textContent = aiT('welcomeSub');

          var grid = document.createElement('div');
          grid.className = 'clsend-ai-welcome-grid';

          var cards = [
            { action: 'summarize', title: aiT('cardSummarizeTitle'), desc: aiT('cardSummarizeDesc') },
            { action: 'room', title: aiT('cardRoomTitle'), desc: aiT('cardRoomDesc') },
            { action: 'pwa', title: aiT('cardPwaTitle'), desc: aiT('cardPwaDesc') },
            { action: 'lan', title: aiT('cardLanTitle'), desc: aiT('cardLanDesc') }
          ];

          for (var ci = 0; ci < cards.length; ci++) {
            var card = document.createElement('button');
            card.type = 'button';
            card.className = 'clsend-ai-suggest-card';
            card.setAttribute('data-ai-action', cards[ci].action);
            var ct = document.createElement('span');
            ct.className = 'clsend-ai-suggest-title';
            ct.textContent = cards[ci].title;
            var cd = document.createElement('span');
            cd.className = 'clsend-ai-suggest-desc';
            cd.textContent = cards[ci].desc;
            card.appendChild(ct);
            card.appendChild(cd);
            card.addEventListener('click', (function (act) {
              return function () {
                handleQuickAction(act);
              };
            })(cards[ci].action));
            grid.appendChild(card);
          }

          wrap.appendChild(badge);
          wrap.appendChild(title);
          wrap.appendChild(sub);
          wrap.appendChild(grid);
          messagesEl.appendChild(wrap);
        }

        function openSessionById(sessionId) {
          var target = null;
          for (var i = 0; i < savedSessions.length; i++) {
            if (savedSessions[i].id === sessionId) {
              target = savedSessions[i];
              break;
            }
          }
          if (!target) return;
          activeSessionId = target.id;
          saveSessionsToStorage();
          history = (target.messages || []).slice(-24).map(function (m) {
            return { role: m.role, content: m.content };
          });
          while (messagesEl.firstChild) {
            messagesEl.removeChild(messagesEl.firstChild);
          }
          if (!target.messages || target.messages.length === 0) {
            renderWelcomeState();
          } else {
            for (var mIdx = 0; mIdx < target.messages.length; mIdx++) {
              var savedMsg = target.messages[mIdx];
              appendMessage(savedMsg.role, savedMsg.content, {
                autoNavigate: false,
                imageThumb: savedMsg.imageThumb || '',
                navTarget: savedMsg.navTarget || ''
              });
            }
          }
          setTabMode('chat');
          renderSessionList();
          updateSaveHeaderBtnState();
          if (getViewportSize().vw < 768) {
            setSidebarOpen(false, false);
          }
          scrollToBottom();
        }

        var lightboxEl = null;
        var lightboxImgEl = null;
        var lightboxCaptionEl = null;

        function closeImageLightbox() {
          if (lightboxEl && lightboxEl.parentNode) {
            lightboxEl.parentNode.removeChild(lightboxEl);
          }
          lightboxEl = null;
          lightboxImgEl = null;
          lightboxCaptionEl = null;
        }

        function openImageLightbox(src, title) {
          if (!src) return;
          closeImageLightbox();
          var overlay = document.createElement('div');
          overlay.className = 'clsend-ai-lightbox';
          overlay.setAttribute('role', 'dialog');
          overlay.setAttribute('aria-modal', 'true');
          overlay.setAttribute('aria-label', title || 'Xem ảnh');

          var closeBtnEl = document.createElement('button');
          closeBtnEl.type = 'button';
          closeBtnEl.className = 'clsend-ai-lightbox-close';
          closeBtnEl.textContent = '×';
          closeBtnEl.setAttribute('aria-label', 'Đóng ảnh');
          closeBtnEl.addEventListener('click', function (e) {
            e.stopPropagation();
            closeImageLightbox();
          });

          var img = document.createElement('img');
          img.className = 'clsend-ai-lightbox-img';
          img.src = src;
          img.alt = title || 'image';
          img.addEventListener('click', function (e) { e.stopPropagation(); });

          overlay.appendChild(closeBtnEl);
          overlay.appendChild(img);

          if (title) {
            var cap = document.createElement('div');
            cap.className = 'clsend-ai-lightbox-caption';
            cap.textContent = title;
            overlay.appendChild(cap);
            lightboxCaptionEl = cap;
          }

          overlay.addEventListener('click', closeImageLightbox);
          (document.body || root).appendChild(overlay);
          lightboxEl = overlay;
          lightboxImgEl = img;
        }

        function appendMessage(role, text, opts) {
          var options = opts || {};
          // Remove welcome hero if present
          var existingWelcome = messagesEl.querySelector ? messagesEl.querySelector('.clsend-ai-welcome') : null;
          if (existingWelcome && existingWelcome.parentNode) {
            existingWelcome.parentNode.removeChild(existingWelcome);
          }

          var navParsed = role === 'assistant' ? extractNavigateDirective(text) : { cleanText: String(text || ''), target: null };
          var displayText = navParsed.cleanText;
          var navTarget = navParsed.target || options.navTarget || null;
          var didAutoNav = false;
          if (role === 'assistant' && navTarget && options.autoNavigate === true) {
            didAutoNav = navigateClSendPage(navTarget);
          }

          var row = document.createElement('div');
          row.className = 'clsend-ai-row ' + (role === 'user' ? 'is-user' : 'is-assistant');

          var label = document.createElement('span');
          label.className = 'clsend-ai-role';
          label.textContent = role === 'user' ? aiT('roleUser') : aiT('roleAssistant');

          var bubble = document.createElement('div');
          bubble.className = 'clsend-ai-bubble';
          if (role === 'assistant') {
            if (displayText) {
              bubble.appendChild(createFormattedMarkdownFragment(displayText));
            }
          } else {
            var rawUserStr = String(text || '');
            var attachLineMatch = rawUserStr.match(/^(?:📎|🖼️)\s*(.+?)(?:\r?\n([\s\S]*))?$/);
            var isImgPrefix = rawUserStr.indexOf('🖼️') === 0;
            if (options.imageThumb) {
              var imgWrap = document.createElement('div');
              imgWrap.className = 'clsend-ai-msg-image-wrap';
              var msgImg = document.createElement('img');
              msgImg.className = 'clsend-ai-msg-image';
              msgImg.src = options.imageThumb;
              msgImg.alt = options.imageName || 'image';
              msgImg.title = 'Nhấn để phóng to ảnh';
              (function (zoomSrc, zoomTitle) {
                msgImg.addEventListener('click', function () {
                  openImageLightbox(zoomSrc, zoomTitle);
                });
              })(options.imageFull || options.imageThumb, options.imageName || '');
              imgWrap.appendChild(msgImg);
              bubble.appendChild(imgWrap);
            }
            if (attachLineMatch) {
              var firstLine = String(attachLineMatch[1] || '').trim();
              var bodyAfterFile = attachLineMatch[2] || '';
              var fileSumLbl = aiT('fileSummaryLabel');
              var imgSumLbl = aiT('imageAnalyzeLabel');
              var isSummaryOnly =
                /^Tóm tắt tệp:\s*/i.test(firstLine) ||
                /^File summary:\s*/i.test(firstLine) ||
                /^Phân tích ảnh:\s*/i.test(firstLine) ||
                /^Analyze image:\s*/i.test(firstLine) ||
                (fileSumLbl && firstLine.indexOf(fileSumLbl + ':') === 0) ||
                (imgSumLbl && firstLine.indexOf(imgSumLbl + ':') === 0);
              var parsedFileName = firstLine
                .replace(/^Tóm tắt tệp:\s*/i, '')
                .replace(/^File summary:\s*/i, '')
                .replace(/^Phân tích ảnh:\s*/i, '')
                .replace(/^Analyze image:\s*/i, '')
                .replace(new RegExp('^' + fileSumLbl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ':\\s*', 'i'), '')
                .replace(new RegExp('^' + imgSumLbl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ':\\s*', 'i'), '')
                .trim() || firstLine;
              if (!options.imageThumb || !isImgPrefix) {
                var fileChip = createAiFileChipEl(
                  parsedFileName,
                  isImgPrefix ? 'image/png' : '',
                  isSummaryOnly ? (isImgPrefix ? imgSumLbl : fileSumLbl) : ''
                );
                bubble.appendChild(fileChip);
              }
              if (bodyAfterFile.trim()) {
                var bodyWrap = document.createElement('div');
                bodyWrap.className = 'clsend-ai-msg-text';
                var bodyLines = bodyAfterFile.split(/\r?\n/);
                for (var biIdx = 0; biIdx < bodyLines.length; biIdx++) {
                  if (biIdx > 0) bodyWrap.appendChild(document.createElement('br'));
                  bodyWrap.appendChild(document.createTextNode(bodyLines[biIdx]));
                }
                bubble.appendChild(bodyWrap);
              }
            } else {
              var lines = rawUserStr.split(/\r?\n/);
              for (var liIdx = 0; liIdx < lines.length; liIdx++) {
                if (liIdx > 0) bubble.appendChild(document.createElement('br'));
                bubble.appendChild(document.createTextNode(lines[liIdx]));
              }
            }
          }

          row.appendChild(label);
          row.appendChild(bubble);

          if (role === 'assistant') {
            var actions = document.createElement('div');
            actions.className = 'clsend-ai-msg-actions';
            var copyMsgBtn = document.createElement('button');
            copyMsgBtn.type = 'button';
            copyMsgBtn.className = 'clsend-ai-copy-msg-btn';
            copyMsgBtn.textContent = aiT('copy');
            (function (btnRef, rawContent) {
              btnRef.addEventListener('click', function () {
                copyTextToClipboard(rawContent);
                btnRef.textContent = aiT('copied');
                window.setTimeout(function () {
                  btnRef.textContent = aiT('copy');
                }, 1500);
              });
            })(copyMsgBtn, displayText);
            actions.appendChild(copyMsgBtn);

            if (navTarget) {
              var navBtn = document.createElement('button');
              navBtn.type = 'button';
              navBtn.className = 'clsend-ai-nav-chip';
              navBtn.textContent = '↗ ' + (didAutoNav ? aiT('navigatedPrefix') : aiT('openPagePrefix')) + ' ' + getNavPageLabel(navTarget);
              (function (targetPage) {
                navBtn.addEventListener('click', function () {
                  navigateClSendPage(targetPage);
                });
              })(navTarget);
              actions.appendChild(navBtn);
            }
            row.appendChild(actions);
          }

          messagesEl.appendChild(row);
          scrollToBottom();
          return row;
        }

        function showTypingIndicator() {
          var existingWelcome = messagesEl.querySelector ? messagesEl.querySelector('.clsend-ai-welcome') : null;
          if (existingWelcome && existingWelcome.parentNode) {
            existingWelcome.parentNode.removeChild(existingWelcome);
          }

          var row = document.createElement('div');
          row.className = 'clsend-ai-row is-assistant';

          var label = document.createElement('span');
          label.className = 'clsend-ai-role';
          label.textContent = aiT('roleAssistant');

          var bubble = document.createElement('div');
          bubble.className = 'clsend-ai-bubble';

          var dotsWrap = document.createElement('div');
          dotsWrap.className = 'clsend-ai-typing';
          dotsWrap.setAttribute('aria-label', aiT('typingAria'));

          for (var i = 0; i < 3; i++) {
            var dot = document.createElement('span');
            dot.className = 'clsend-ai-dot';
            dotsWrap.appendChild(dot);
          }

          bubble.appendChild(dotsWrap);
          row.appendChild(label);
          row.appendChild(bubble);
          messagesEl.appendChild(row);
          scrollToBottom();
          return row;
        }

        function triggerFabPopPulse() {
          toggleBtn.classList.remove('is-popping');
          if (fabPopTimer) window.clearTimeout(fabPopTimer);
          window.requestAnimationFrame(function () {
            toggleBtn.classList.add('is-popping');
            fabPopTimer = window.setTimeout(function () {
              toggleBtn.classList.remove('is-popping');
            }, 420);
          });
        }

        function setOpenState(nextOpen) {
          var wantOpen = Boolean(nextOpen);
          if (wantOpen === isOpen && (panel.classList.contains('is-open') === wantOpen)) {
            return;
          }
          isOpen = wantOpen;
          if (panelAnimTimer) {
            window.clearTimeout(panelAnimTimer);
            panelAnimTimer = null;
          }

          positionPanelRelativeToFab();
          panel.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
          toggleBtn.classList.toggle('is-open', isOpen);
          toggleBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
          toggleBtn.setAttribute('aria-label', isOpen ? aiT('fabCloseAria') : aiT('fabOpenAria'));

          if (isOpen) {
            triggerFabPopPulse();
            panel.classList.remove('is-closing');
            panel.classList.remove('is-opening');
            panel.classList.add('is-open');
            panel.classList.add('is-opening');
            panelAnimTimer = window.setTimeout(function () {
              panel.classList.remove('is-opening');
              if (isOpen) {
                if (activeTabMode === 'diag') {
                  runDiagnosticsScan();
                } else {
                  try {
                    inputEl.focus({ preventScroll: true });
                  } catch (e) {
                    inputEl.focus();
                  }
                  scrollToBottom();
                }
              }
            }, 620);
          } else {
            panel.classList.remove('is-opening');
            panel.classList.remove('is-open');
            panel.classList.add('is-closing');
            panelAnimTimer = window.setTimeout(function () {
              panel.classList.remove('is-closing');
            }, 200);
          }
        }

        function resetConversation() {
          activeSessionId = null;
          history = [];
          try {
            localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
          } catch (e) {}
          renderWelcomeState();
          renderSessionList();
          updateSaveHeaderBtnState();
          if (getViewportSize().vw < 768) {
            setSidebarOpen(false, false);
          }
        }

        function detectMessageLangQuick(text) {
          var s = String(text || '');
          if (/[ăâđêôơưĂÂĐÊÔƠƯáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/.test(s)) return 'vi';
          if (/[\u3040-\u30ff]/.test(s)) return 'ja';
          if (/[\uac00-\ud7af]/.test(s)) return 'ko';
          if (/[\u4e00-\u9fff]/.test(s)) return 'zh';
          if (/[\u0600-\u06ff]/.test(s)) return 'ar';
          if (/[\u0400-\u04ff]/.test(s)) return 'ru';
          if (/[\u0e00-\u0e7f]/.test(s)) return 'th';
          return 'en';
        }

        function buildLocalClSendFallback(userMessage) {
          var q = String(userMessage || '').toLowerCase();
          var msgLang = detectMessageLangQuick(userMessage);
          var isVi = msgLang === 'vi';

          var isLan = /\b(lan|wifi|wi-fi|local|cùng mạng|không thấy nhau|not see each other|discover|mạng nội bộ|局域网|見つからない|안 보|не видят)\b/i.test(q);
          var isPwa = /\b(pwa|cài app|cài ứng dụng|install|home screen|màn hình chính|ios|android|windows|安装|インストール|설치|установить)\b/i.test(q);
          var isRoom = /\b(pin|tên phòng|room name|password|mật khẩu|房间名|ルーム名|방 이름|назван.*комнат)\b/i.test(q);

          if (isLan) {
            return isVi
              ? '### Cách khắc phục khi truyền file LAN không thấy nhau\n1. Đảm bảo cả 2 thiết bị đang dùng **cùng một mạng Wi-Fi / LAN** (tắt 4G/5G trên điện thoại).\n2. Tạm tắt **VPN**, tường lửa/chặn quảng cáo quá chặt, hoặc kiểm tra chế độ **AP Isolation / Client Isolation** trên router Wi-Fi.\n3. Mở trình duyệt ở chế độ thường (hoặc cài **LAN Agent** trên PC để tốc độ tối đa và dò máy ổn định hơn).\n4. Nếu vẫn chưa thấy, ClSend sẽ tự chuyển sang **P2P (WebRTC) / Cloud**. Bạn có thể mở tab **Chẩn đoán lỗi** ngay phía trên để kiểm tra STUN/WebRTC!'
              : '### Fixing LAN Discovery on ClSend\n1. Make sure both devices are on the **same Wi-Fi / LAN** (turn off mobile data on one device).\n2. Temporarily disable **VPN**, strict firewalls/ad blockers, or check **AP Isolation / Client Isolation** on your router.\n3. Open ClSend in a normal browser window (or install the **LAN Agent** on PC for faster, more reliable discovery).\n4. If devices still do not appear, ClSend automatically falls back to **P2P (WebRTC) / Cloud**. You can also open the **Diagnostics** tab above to test STUN/WebRTC!';
          }
          if (isPwa) {
            return isVi
              ? '### Cách cài ứng dụng ClSend (PWA)\n- **iPhone / iPad (iOS):** Mở ClSend bằng **Safari** → nhấn **Chia sẻ** → chọn **Thêm vào Màn hình chính**.\n- **Android:** Mở bằng **Chrome** → nhấn **⋮** → chọn **Cài đặt ứng dụng** hoặc **Thêm vào màn hình chính**.\n- **Windows / macOS:** Mở bằng **Chrome / Edge** → nhấn biểu tượng **Cài đặt** ở cuối thanh địa chỉ (hoặc tải bản Desktop/APK trong mục Tải ứng dụng).'
              : '### How to Install ClSend (PWA)\n- **iPhone / iPad (iOS):** Open ClSend in **Safari** → tap **Share** → select **Add to Home Screen**.\n- **Android:** Open in **Chrome** → tap **⋮** → select **Install app** or **Add to home screen**.\n- **Windows / macOS:** Open in **Chrome / Edge** → click the **Install** icon in the address bar (or download the Desktop/APK installer from ClSend).';
          }
          if (isRoom) {
            var pool = isVi
              ? ['Cà phê Sáng', 'Trà Đá Chiều', 'Góc Chill 24h', 'Mèo Lười Club', 'Trạm Gửi File']
              : ['Night Owl Hub', 'Cloud Coffee', 'Pixel Lounge', 'Quick Drop Base', 'Chill Station'];
            var pins = [];
            for (var p = 0; p < 3; p++) {
              pins.push(String(Math.floor(100000 + Math.random() * 899999)));
            }
            return isVi
              ? '### Gợi ý tên phòng & mã PIN\n**Tên phòng:**\n- ' + pool.join('\n- ') + '\n\n**Mã PIN ngẫu nhiên gợi ý:**\n- `' + pins[0] + '`\n- `' + pins[1] + '`\n- `' + pins[2] + '`'
              : '### Room Name & PIN Ideas\n**Room names:**\n- ' + pool.join('\n- ') + '\n\n**Random PIN ideas:**\n- `' + pins[0] + '`\n- `' + pins[1] + '`\n- `' + pins[2] + '`';
          }
          return '';
        }

        function fetchWithTimeoutClient(url, init, timeoutMs) {
          if (typeof AbortController !== 'function') {
            return fetch(url, init);
          }
          var controller = new AbortController();
          var timer = window.setTimeout(function () {
            try { controller.abort(); } catch (e) {}
          }, timeoutMs || 12000);
          var opts = {};
          for (var k in init) {
            if (Object.prototype.hasOwnProperty.call(init, k)) opts[k] = init[k];
          }
          opts.signal = controller.signal;
          return fetch(url, opts).finally(function () {
            window.clearTimeout(timer);
          });
        }

        function formatBytesCompact(bytes) {
          if (bytes < 1024) return bytes + ' B';
          if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
          return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
        }

        function getAiFileFormatMeta(fileName, mimeType) {
          var name = String(fileName || '').trim();
          var dotIdx = name.lastIndexOf('.');
          var ext = dotIdx >= 0 ? name.slice(dotIdx + 1).toLowerCase() : '';
          var mime = String(mimeType || '').toLowerCase();

          if (mime.indexOf('image/') === 0 || ext === 'png' || ext === 'jpg' || ext === 'jpeg' || ext === 'webp' || ext === 'gif') {
            return { kind: 'image', label: (ext === 'jpeg' ? 'JPG' : (ext || 'IMG')).toUpperCase().slice(0, 4), color: '#2dd4bf', bg: 'rgba(20, 184, 166, 0.2)', border: 'rgba(45, 212, 191, 0.48)' };
          }
          if (ext === 'pdf' || mime === 'application/pdf') {
            return { kind: 'pdf', label: 'PDF', color: '#f87171', bg: 'rgba(239, 68, 68, 0.16)', border: 'rgba(248, 113, 113, 0.42)' };
          }
          if (ext === 'docx' || ext === 'doc' || mime.indexOf('wordprocessingml') !== -1 || mime === 'application/msword') {
            return { kind: 'doc', label: (ext || 'DOC').toUpperCase(), color: '#60a5fa', bg: 'rgba(59, 130, 246, 0.18)', border: 'rgba(96, 165, 250, 0.42)' };
          }
          if (ext === 'xlsx' || ext === 'xls' || ext === 'csv' || ext === 'tsv' || mime.indexOf('spreadsheetml') !== -1 || mime === 'application/vnd.ms-excel' || mime === 'text/csv') {
            return { kind: 'sheet', label: (ext || 'XLS').toUpperCase(), color: '#34d399', bg: 'rgba(16, 185, 129, 0.2)', border: 'rgba(52, 211, 153, 0.45)' };
          }
          if (ext === 'json' || ext === 'yml' || ext === 'yaml' || ext === 'toml' || ext === 'ini' || ext === 'conf' || ext === 'env' || ext === 'sql' || mime === 'application/json') {
            return { kind: 'data', label: (ext || 'JSON').toUpperCase().slice(0, 4), color: '#fbbf24', bg: 'rgba(245, 158, 11, 0.18)', border: 'rgba(251, 191, 36, 0.42)' };
          }
          if (ext === 'html' || ext === 'htm' || ext === 'xml' || ext === 'css' || ext === 'scss') {
            return { kind: 'markup', label: ext.toUpperCase().slice(0, 4), color: '#fb923c', bg: 'rgba(249, 115, 22, 0.18)', border: 'rgba(251, 146, 60, 0.42)' };
          }
          if (ext === 'js' || ext === 'jsx' || ext === 'ts' || ext === 'tsx' || ext === 'mjs' || ext === 'cjs' || ext === 'py' || ext === 'java' || ext === 'c' || ext === 'cpp' || ext === 'h' || ext === 'cs' || ext === 'go' || ext === 'rs' || ext === 'php' || ext === 'rb' || ext === 'sh' || ext === 'bat' || ext === 'ps1') {
            return { kind: 'code', label: ext.toUpperCase().slice(0, 4), color: '#a78bfa', bg: 'rgba(139, 92, 246, 0.2)', border: 'rgba(167, 139, 250, 0.44)' };
          }
          if (ext === 'txt' || ext === 'md' || ext === 'markdown' || ext === 'log' || mime.indexOf('text/') === 0) {
            return { kind: 'text', label: (ext === 'markdown' ? 'MD' : (ext || 'TXT')).toUpperCase().slice(0, 4), color: '#cbd5e1', bg: 'rgba(148, 163, 184, 0.18)', border: 'rgba(148, 163, 184, 0.36)' };
          }
          return { kind: 'file', label: ext ? ext.toUpperCase().slice(0, 4) : 'FILE', color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.14)', border: 'rgba(148, 163, 184, 0.32)' };
        }

        function createSvgNode(tag, attrs) {
          var el = document.createElementNS('http://www.w3.org/2000/svg', tag);
          for (var key in attrs) {
            if (Object.prototype.hasOwnProperty.call(attrs, key)) {
              el.setAttribute(key, String(attrs[key]));
            }
          }
          return el;
        }

        function fillAiFileIconEl(targetEl, meta) {
          if (!targetEl) return;
          while (targetEl.firstChild) targetEl.removeChild(targetEl.firstChild);
          targetEl.style.color = meta.color;
          targetEl.style.background = meta.bg;
          targetEl.style.borderColor = meta.border;

          var svg = createSvgNode('svg', {
            width: 17,
            height: 17,
            viewBox: '0 0 24 24',
            fill: 'none',
            stroke: 'currentColor',
            'stroke-width': 1.9,
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
            'aria-hidden': 'true'
          });

          if (meta.kind === 'image') {
            svg.appendChild(createSvgNode('rect', { x: 3, y: 3, width: 18, height: 18, rx: 2 }));
            svg.appendChild(createSvgNode('circle', { cx: 9, cy: 9, r: 2 }));
            svg.appendChild(createSvgNode('path', { d: 'm21 15-5-5L5 21' }));
          } else if (meta.kind === 'sheet') {
            svg.appendChild(createSvgNode('rect', { x: 3, y: 3, width: 18, height: 18, rx: 2 }));
            svg.appendChild(createSvgNode('path', { d: 'M3 9h18M3 15h18M9 9v12M15 9v12' }));
          } else if (meta.kind === 'code' || meta.kind === 'markup') {
            svg.appendChild(createSvgNode('polyline', { points: '8 6 2 12 8 18' }));
            svg.appendChild(createSvgNode('polyline', { points: '16 6 22 12 16 18' }));
            svg.appendChild(createSvgNode('line', { x1: 13.5, y1: 5, x2: 10.5, y2: 19 }));
          } else if (meta.kind === 'data') {
            svg.appendChild(createSvgNode('path', { d: 'M8 4H7a2 2 0 0 0-2 2v3a2 2 0 0 1-2 2 2 2 0 0 1 2 2v3a2 2 0 0 0 2 2h1' }));
            svg.appendChild(createSvgNode('path', { d: 'M16 4h1a2 2 0 0 1 2 2v3a2 2 0 0 0 2 2 2 2 0 0 0-2 2v3a2 2 0 0 1-2 2h-1' }));
          } else if (meta.kind === 'pdf') {
            svg.appendChild(createSvgNode('path', { d: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z' }));
            svg.appendChild(createSvgNode('polyline', { points: '14 2 14 8 20 8' }));
            var pdfTxt = createSvgNode('text', {
              x: 12,
              y: 16.8,
              'text-anchor': 'middle',
              fill: 'currentColor',
              stroke: 'none',
              'font-size': 6.4,
              'font-weight': 800,
              'font-family': 'system-ui, -apple-system, sans-serif'
            });
            pdfTxt.textContent = 'PDF';
            svg.appendChild(pdfTxt);
          } else if (meta.kind === 'doc') {
            svg.appendChild(createSvgNode('path', { d: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z' }));
            svg.appendChild(createSvgNode('polyline', { points: '14 2 14 8 20 8' }));
            var docTxt = createSvgNode('text', {
              x: 12,
              y: 17,
              'text-anchor': 'middle',
              fill: 'currentColor',
              stroke: 'none',
              'font-size': 8.2,
              'font-weight': 800,
              'font-family': 'system-ui, -apple-system, sans-serif'
            });
            docTxt.textContent = 'W';
            svg.appendChild(docTxt);
          } else if (meta.kind === 'text') {
            svg.appendChild(createSvgNode('path', { d: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z' }));
            svg.appendChild(createSvgNode('polyline', { points: '14 2 14 8 20 8' }));
            svg.appendChild(createSvgNode('line', { x1: 8, y1: 13, x2: 16, y2: 13 }));
            svg.appendChild(createSvgNode('line', { x1: 8, y1: 17, x2: 13.5, y2: 17 }));
          } else {
            svg.appendChild(createSvgNode('path', { d: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z' }));
            svg.appendChild(createSvgNode('polyline', { points: '14 2 14 8 20 8' }));
          }
          targetEl.appendChild(svg);
        }

        function createAiFileChipEl(fileName, mimeType, extraMeta) {
          var meta = getAiFileFormatMeta(fileName, mimeType);
          var chip = document.createElement('div');
          chip.className = 'clsend-ai-msg-file';

          var iconBox = document.createElement('span');
          iconBox.className = 'clsend-ai-file-icon';
          fillAiFileIconEl(iconBox, meta);

          var textCol = document.createElement('div');
          textCol.className = 'clsend-ai-msg-file-text';

          var nameEl = document.createElement('span');
          nameEl.className = 'clsend-ai-msg-file-name';
          nameEl.textContent = fileName;
          nameEl.title = fileName;

          var metaEl = document.createElement('span');
          metaEl.className = 'clsend-ai-msg-file-meta';
          metaEl.textContent = extraMeta ? meta.label + ' · ' + extraMeta : meta.label;

          textCol.appendChild(nameEl);
          textCol.appendChild(metaEl);
          chip.appendChild(iconBox);
          chip.appendChild(textCol);
          return chip;
        }

        function isSupportedImageFile(file) {
          if (!file) return false;
          var t = String(file.type || '').toLowerCase();
          if (t === 'image/png' || t === 'image/jpeg' || t === 'image/webp' || t === 'image/gif') return true;
          var n = String(file.name || '').toLowerCase();
          return /\.(png|jpe?g|webp|gif)$/.test(n);
        }

        function updateAttachmentPreview() {
          if (!attachPreviewEl || !attachNameEl) return;
          if (pendingAttachment && activeTabMode !== 'diag') {
            var meta = getAiFileFormatMeta(pendingAttachment.name, pendingAttachment.mimeType);
            if (attachIconEl) {
              if (pendingAttachment.previewUrl) {
                while (attachIconEl.firstChild) attachIconEl.removeChild(attachIconEl.firstChild);
                attachIconEl.classList.add('is-thumb');
                attachIconEl.style.background = 'transparent';
                attachIconEl.style.borderColor = 'rgba(45, 212, 191, 0.5)';
                var thumbImg = document.createElement('img');
                thumbImg.className = 'clsend-ai-attach-thumb';
                thumbImg.src = pendingAttachment.previewUrl;
                thumbImg.alt = pendingAttachment.name;
                attachIconEl.appendChild(thumbImg);
              } else {
                attachIconEl.classList.remove('is-thumb');
                fillAiFileIconEl(attachIconEl, meta);
              }
            }
            attachNameEl.textContent = pendingAttachment.name;
            attachNameEl.title = pendingAttachment.name;
            if (attachMetaEl) {
              attachMetaEl.textContent = meta.label + ' · ' + formatBytesCompact(pendingAttachment.size);
            }
            attachPreviewEl.hidden = false;
          } else {
            attachPreviewEl.hidden = true;
            attachNameEl.textContent = '';
            if (attachMetaEl) attachMetaEl.textContent = '';
            if (attachIconEl) {
              attachIconEl.classList.remove('is-thumb');
              while (attachIconEl.firstChild) attachIconEl.removeChild(attachIconEl.firstChild);
            }
          }
        }

        function clearPendingAttachment() {
          pendingAttachment = null;
          if (fileInputEl) fileInputEl.value = '';
          updateAttachmentPreview();
        }

        function makeSmallThumbFromImg(imgEl) {
          try {
            var w = imgEl.naturalWidth || imgEl.width || 0;
            var h = imgEl.naturalHeight || imgEl.height || 0;
            if (!w || !h) return '';
            var maxThumb = 220;
            var scale = Math.min(1, maxThumb / Math.max(w, h));
            var tw = Math.max(1, Math.round(w * scale));
            var th = Math.max(1, Math.round(h * scale));
            var cv = document.createElement('canvas');
            cv.width = tw;
            cv.height = th;
            var ctx = cv.getContext('2d');
            if (!ctx) return '';
            ctx.drawImage(imgEl, 0, 0, tw, th);
            var out = cv.toDataURL('image/jpeg', 0.65);
            return out.length < 38000 ? out : '';
          } catch (e) {
            return '';
          }
        }

        function processImageDataUrl(dataUrl, file, done) {
          var isGif = String(file.type || '').toLowerCase() === 'image/gif' || /\.gif$/i.test(file.name || '');
          var img = new Image();
          img.onload = function () {
            try {
              var w = img.naturalWidth || img.width || 0;
              var h = img.naturalHeight || img.height || 0;
              var thumbUrl = makeSmallThumbFromImg(img);
              var needsCompress = !isGif && (w > 1120 || h > 1120 || (file.size || 0) > 220 * 1024);
              if (!needsCompress) {
                var cIdx = dataUrl.indexOf(',');
                done({
                  mimeType: file.type || 'image/png',
                  size: file.size || 0,
                  base64: cIdx >= 0 ? dataUrl.slice(cIdx + 1) : dataUrl,
                  previewUrl: dataUrl,
                  thumbUrl: thumbUrl || (dataUrl.length < 38000 ? dataUrl : '')
                });
                return;
              }
              var maxDim = 1120;
              var ratio = Math.min(1, maxDim / Math.max(w, h));
              var nw = Math.max(1, Math.round(w * ratio));
              var nh = Math.max(1, Math.round(h * ratio));
              var canvas = document.createElement('canvas');
              canvas.width = nw;
              canvas.height = nh;
              var ctx = canvas.getContext('2d');
              if (!ctx) throw new Error('no_ctx');
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, nw, nh);
              ctx.drawImage(img, 0, 0, nw, nh);
              var compressedUrl = canvas.toDataURL('image/jpeg', 0.76);
              var ccIdx = compressedUrl.indexOf(',');
              var b64 = ccIdx >= 0 ? compressedUrl.slice(ccIdx + 1) : compressedUrl;
              done({
                mimeType: 'image/jpeg',
                size: Math.round((b64.length * 3) / 4),
                base64: b64,
                previewUrl: compressedUrl,
                thumbUrl: thumbUrl || (compressedUrl.length < 38000 ? compressedUrl : '')
              });
            } catch (e) {
              var fbIdx = dataUrl.indexOf(',');
              done({
                mimeType: file.type || 'image/png',
                size: file.size || 0,
                base64: fbIdx >= 0 ? dataUrl.slice(fbIdx + 1) : dataUrl,
                previewUrl: dataUrl,
                thumbUrl: dataUrl.length < 38000 ? dataUrl : ''
              });
            }
          };
          img.onerror = function () {
            var erIdx = dataUrl.indexOf(',');
            done({
              mimeType: file.type || 'image/png',
              size: file.size || 0,
              base64: erIdx >= 0 ? dataUrl.slice(erIdx + 1) : dataUrl,
              previewUrl: dataUrl,
              thumbUrl: ''
            });
          };
          img.src = dataUrl;
        }

        function stageFileForSummary(file, autoSendIfIdle) {
          if (!file) return;
          var isImg = isSupportedImageFile(file);
          var maxAllowed = isImg ? 15 * 1024 * 1024 : MAX_CLIENT_FILE_BYTES;
          if (file.size > maxAllowed) {
            appendMessage('assistant', aiT('fileTooLarge', { name: file.name || 'file' }));
            return;
          }
          var reader = new FileReader();
          reader.onerror = function () {
            appendMessage('assistant', aiT('fileReadError', { name: file.name || 'file' }));
          };
          reader.onload = function () {
            var resStr = typeof reader.result === 'string' ? reader.result : '';
            if (!resStr) {
              appendMessage('assistant', aiT('fileEmptyError'));
              return;
            }
            if (isImg) {
              processImageDataUrl(resStr, file, function (out) {
                if (!out.base64) {
                  appendMessage('assistant', aiT('fileEmptyError'));
                  return;
                }
                pendingAttachment = {
                  kind: 'image',
                  name: file.name || 'image.png',
                  mimeType: out.mimeType,
                  size: out.size,
                  contentBase64: out.base64,
                  previewUrl: out.previewUrl,
                  thumbUrl: out.thumbUrl
                };
                updateAttachmentPreview();
                if (autoSendIfIdle && !isSending && !inputEl.value.trim()) {
                  handleSendMessage();
                } else if (isOpen && activeTabMode === 'chat') {
                  inputEl.focus();
                }
              });
              return;
            }
            var commaIdx = resStr.indexOf(',');
            var base64 = commaIdx >= 0 ? resStr.slice(commaIdx + 1) : resStr;
            if (!base64) {
              appendMessage('assistant', aiT('fileEmptyError'));
              return;
            }
            pendingAttachment = {
              kind: 'file',
              name: file.name || 'document',
              mimeType: file.type || '',
              size: file.size || 0,
              contentBase64: base64
            };
            updateAttachmentPreview();
            if (autoSendIfIdle && !isSending && !inputEl.value.trim()) {
              handleSendMessage();
            } else if (isOpen && activeTabMode === 'chat') {
              inputEl.focus();
            }
          };
          reader.readAsDataURL(file);
        }

        function collectLiveAssistantContext() {
          var pageParam = '';
          try {
            var sp = new URLSearchParams(window.location.search || '');
            pageParam = sp.get('page') || 'home/landing';
          } catch (e) {}

          var appBridge = window.__CLSEND_DIAG__ || null;
          var snap = null;
          try {
            snap = appBridge && appBridge.getAppSnapshot ? appBridge.getAppSnapshot() : null;
          } catch (e) {}

          var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
          var netTxt = conn ? (String(conn.effectiveType || '').toUpperCase() + (conn.rtt ? ' RTT ' + conn.rtt + 'ms' : '') + (conn.downlink ? ' ' + conn.downlink + 'Mbps' : '')) : '';
          var heapTxt = '';
          try {
            if (performance.memory && performance.memory.usedJSHeapSize && performance.memory.jsHeapSizeLimit) {
              heapTxt = Math.round(performance.memory.usedJSHeapSize / (1024 * 1024)) + '/' + Math.round(performance.memory.jsHeapSizeLimit / (1024 * 1024)) + ' MB';
            }
          } catch (e) {}

          var supaStatus = '';
          var clockSkewSec = null;
          var storageUsage = '';
          var swState = '';
          try {
            for (var g = 0; g < lastDiagGroups.length; g++) {
              var items = lastDiagGroups[g].items || [];
              for (var i = 0; i < items.length; i++) {
                var lbl = items[i].label || '';
                if (lbl.indexOf('Supabase') !== -1) supaStatus = items[i].value + (items[i].sub ? ' (' + items[i].sub + ')' : '');
                else if (lbl.indexOf('Đồng hồ') !== -1) clockSkewSec = items[i].value;
                else if (lbl.indexOf('Service Worker') !== -1) swState = items[i].value;
                else if (lbl.indexOf('Local / Session') !== -1) storageUsage = items[i].value + (items[i].sub ? ' · ' + items[i].sub : '');
              }
            }
          } catch (e) {}

          var nowDate = new Date();
          var tz = '';
          try {
            tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
          } catch (e) {}
          var offsetMin = -nowDate.getTimezoneOffset();
          var offsetSign = offsetMin >= 0 ? '+' : '-';
          var offsetAbs = Math.abs(offsetMin);
          var offsetH = Math.floor(offsetAbs / 60);
          var offsetM = offsetAbs % 60;
          var offsetLabel = 'GMT' + offsetSign + offsetH + (offsetM ? ':' + (offsetM < 10 ? '0' : '') + offsetM : '');
          var localFmt = '';
          try {
            localFmt = new Intl.DateTimeFormat('vi-VN', {
              weekday: 'long',
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
              hour12: false
            }).format(nowDate);
          } catch (e) {
            localFmt = nowDate.toLocaleString();
          }

          return {
            page: pageParam,
            runtime: '__TAURI_INTERNALS__' in window ? 'Tauri' : ((window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ? 'PWA' : 'Web'),
            viewport: window.innerWidth + 'x' + window.innerHeight,
            online: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
            timeZone: tz || undefined,
            utcOffsetMin: offsetMin,
            utcOffsetLabel: offsetLabel,
            clientTimeIso: nowDate.toISOString(),
            localDateTime: localFmt,
            authStatus: snap ? snap.authStatus : 'unknown',
            networkInfo: netTxt || undefined,
            supabaseConfigured: snap ? Boolean(snap.supabaseConfigured) : undefined,
            supabaseStatus: supaStatus || undefined,
            realtimeState: snap && snap.realtime ? ('socket:' + (snap.realtime.socketConnected ? 'open' : 'closed') + ' joined:' + snap.realtime.joined + '/' + snap.realtime.totalChannels + (snap.realtime.errored > 0 ? ' err:' + snap.realtime.errored : '')) : undefined,
            signalingState: snap && snap.signaling ? ('ws:' + snap.signaling.wsState + ' rt:' + snap.signaling.realtimeInboxState + ' p2p:' + snap.signaling.connectedPeerCount + '/' + snap.signaling.warmPeerCount + ' lan:' + snap.signaling.lanPeerCount) : undefined,
            hasTurnRelay: snap ? Boolean(snap.hasTurnRelay) : undefined,
            swState: swState || undefined,
            clockSkewSec: clockSkewSec || undefined,
            storageUsage: storageUsage || undefined,
            jsHeap: heapTxt || undefined,
            errorCount: capturedErrors.length,
            slowCount: slowRequests.length,
            rootCauses: lastDiagRecommendations.slice(0, 6),
            recentErrors: capturedErrors.slice(0, 5).map(function (e) { return '[' + e.source + '] ' + sanitizeDiagText(e.message); })
          };
        }

        async function askAssistant(userMessage, attachmentPayload) {
          var recentHistory = history.slice(-16);
          var pageContext = collectLiveAssistantContext();

          try {
            var apiRes = await fetchWithTimeoutClient('/api/ai-assistant', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                message: userMessage,
                history: recentHistory,
                pageContext: pageContext,
                attachment: attachmentPayload ? {
                  name: attachmentPayload.name,
                  mimeType: attachmentPayload.mimeType,
                  contentBase64: attachmentPayload.contentBase64
                } : undefined
              })
            }, attachmentPayload ? 28000 : 15000);

            var contentType = apiRes.headers.get('content-type') || '';
            if (contentType.indexOf('application/json') !== -1) {
              var payload = await apiRes.json();
              if (apiRes.ok && payload && payload.success && payload.reply) {
                var pLabel = PROVIDER_LABELS[payload.provider] || 'AI';
                lastProviderLabel = pLabel;
                if (subtitleEl && activeTabMode !== 'diag') {
                  subtitleEl.textContent = pLabel + ' · ' + aiT('multiLang');
                }
                return String(payload.reply).trim();
              }
              if (payload && Array.isArray(payload.errors) && payload.errors.length > 0) {
                return '### Lỗi kết nối API AI (' + apiRes.status + ')\n' +
                  payload.errors.map(function (e) { return '- `' + String(e) + '`'; }).join('\n');
              }
              if (payload && payload.error) {
                return String(payload.error);
              }
              return apiRes.status >= 400
                ? ('Máy chủ AI trả về lỗi HTTP ' + apiRes.status + '. Vui lòng kiểm tra API Key trên Vercel.')
                : aiT('emptyReplyError');
            }
            return 'Máy chủ /api/ai-assistant trả về dữ liệu không hợp lệ (HTTP ' + apiRes.status + '). Kiểm tra cấu hình route API trên Vercel.';
          } catch (apiErr) {
            if (attachmentPayload) {
              return aiT('serverFileError');
            }
            return 'Không thể kết nối tới máy chủ /api/ai-assistant (' + (apiErr && apiErr.name === 'AbortError' ? 'quá thời gian chờ' : 'lỗi mạng') + '). Vui lòng thử lại sau giây lát.';
          }
        }

        async function sendQuickPrompt(promptText) {
          if (isSending) return;
          setTabMode('chat');
          inputEl.value = promptText;
          await handleSendMessage();
        }

        function handleQuickAction(action) {
          if (action === 'summarize') {
            if (fileInputEl) fileInputEl.click();
          } else if (action === 'room') {
            void sendQuickPrompt(aiT('promptRoom'));
          } else if (action === 'pwa') {
            void sendQuickPrompt(aiT('promptPwa'));
          } else if (action === 'lan') {
            void sendQuickPrompt(aiT('promptLan'));
          }
        }

        if (quickbarEl) {
          quickbarEl.addEventListener('click', function (e) {
            var target = e.target;
            if (!target || !target.getAttribute) return;
            var btn = target.closest ? target.closest('.clsend-ai-quick-btn') : target;
            if (!btn) return;
            handleQuickAction(btn.getAttribute('data-ai-action'));
          });
        }

        if (attachBtn && fileInputEl) {
          attachBtn.addEventListener('click', function () {
            if (!isSending) fileInputEl.click();
          });
          fileInputEl.addEventListener('change', function () {
            var picked = fileInputEl.files && fileInputEl.files[0];
            if (picked) stageFileForSummary(picked, false);
          });
        }

        if (attachClearBtn) {
          attachClearBtn.addEventListener('click', clearPendingAttachment);
        }

        panel.addEventListener('dragover', function (e) {
          if (activeTabMode === 'diag') return;
          if (e.dataTransfer && e.dataTransfer.types && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') !== -1) {
            e.preventDefault();
            panel.classList.add('is-dragover');
          }
        });
        panel.addEventListener('dragleave', function (e) {
          if (e.target === panel || !panel.contains(e.relatedTarget)) {
            panel.classList.remove('is-dragover');
          }
        });
        panel.addEventListener('drop', function (e) {
          panel.classList.remove('is-dragover');
          if (activeTabMode === 'diag') return;
          if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            e.preventDefault();
            stageFileForSummary(e.dataTransfer.files[0], true);
          }
        });

        function handleClipboardImagePaste(e) {
          if (!isOpen || activeTabMode === 'diag') return;
          var cb = e.clipboardData || window.clipboardData;
          if (!cb) return;
          var foundFile = null;
          if (cb.items && cb.items.length) {
            for (var pi = 0; pi < cb.items.length; pi++) {
              var it = cb.items[pi];
              if (it && it.kind === 'file' && String(it.type || '').indexOf('image/') === 0) {
                foundFile = it.getAsFile ? it.getAsFile() : null;
                if (foundFile) break;
              }
            }
          }
          if (!foundFile && cb.files && cb.files.length) {
            for (var fi = 0; fi < cb.files.length; fi++) {
              if (isSupportedImageFile(cb.files[fi])) {
                foundFile = cb.files[fi];
                break;
              }
            }
          }
          if (!foundFile) return;
          e.preventDefault();
          var ext = (String(foundFile.type || '').split('/')[1] || 'png').replace('jpeg', 'jpg').replace(/[^a-z0-9]/gi, '') || 'png';
          var dNow = new Date();
          var hh = String(dNow.getHours()).padStart(2, '0');
          var mm = String(dNow.getMinutes()).padStart(2, '0');
          var ss = String(dNow.getSeconds()).padStart(2, '0');
          var namedFile = foundFile;
          if (!foundFile.name || foundFile.name === 'image.png' || foundFile.name === 'blob') {
            try {
              namedFile = new File([foundFile], 'anh-dan-' + hh + mm + ss + '.' + ext, { type: foundFile.type || 'image/png' });
            } catch (err) {
              namedFile = foundFile;
            }
          }
          stageFileForSummary(namedFile, false);
        }

        var inputLayoutRaf = 0;
        var cachedInputMetrics = null;

        function getInputBoxMetrics() {
          if (cachedInputMetrics && cachedInputMetrics.width === inputEl.clientWidth) {
            return cachedInputMetrics;
          }
          var cs = window.getComputedStyle(inputEl);
          var fontSize = parseFloat(cs.fontSize) || 13;
          var lineHeight = parseFloat(cs.lineHeight) || fontSize * 1.48;
          var padTop = parseFloat(cs.paddingTop) || 9;
          var padBottom = parseFloat(cs.paddingBottom) || 9;
          var padRight = parseFloat(cs.paddingRight) || 13;
          cachedInputMetrics = {
            width: inputEl.clientWidth,
            minH: Math.max(40, Math.ceil(lineHeight + padTop + padBottom)),
            maxH: Math.ceil(lineHeight * 6 + padTop + padBottom),
            padRight: padRight
          };
          return cachedInputMetrics;
        }

        function syncInputMirrorScroll() {
          if (!inputMirrorEl) return;
          inputMirrorEl.scrollTop = inputEl.scrollTop;
          inputMirrorEl.scrollLeft = inputEl.scrollLeft;
        }

        function renderInputMirror() {
          if (!inputMirrorEl) return;
          var value = inputEl.value || '';
          inputMirrorEl.textContent = '';
          if (!value || value.indexOf('\n') === -1) {
            syncInputMirrorScroll();
            return;
          }
          var parts = value.split('\n');
          var frag = document.createDocumentFragment();
          for (var i = 0; i < parts.length; i++) {
            if (parts[i]) {
              frag.appendChild(document.createTextNode(parts[i]));
            }
            if (i < parts.length - 1) {
              var marker = document.createElement('span');
              marker.className = 'clsend-ai-nl-mark';
              marker.textContent = '\u21B5';
              frag.appendChild(marker);
              frag.appendChild(document.createTextNode('\n'));
            }
          }
          if (value.charAt(value.length - 1) === '\n') {
            frag.appendChild(document.createTextNode('\u200B'));
          }
          inputMirrorEl.appendChild(frag);
          syncInputMirrorScroll();
        }

        function syncAiInputLayout() {
          if (!inputEl) return;
          var m = getInputBoxMetrics();
          var prevScrollTop = inputEl.scrollTop;
          var value = inputEl.value || '';
          if (!value) {
            inputEl.style.height = m.minH + 'px';
            inputEl.classList.remove('is-scrollable');
            inputEl.scrollTop = 0;
            if (inputMirrorEl) {
              inputMirrorEl.style.paddingRight = m.padRight + 'px';
            }
            renderInputMirror();
            return;
          }
          inputEl.style.height = 'auto';
          var scrollH = inputEl.scrollHeight;
          var nextH = Math.min(m.maxH, Math.max(m.minH, scrollH));
          var isScrollable = scrollH > m.maxH + 1;
          inputEl.style.height = nextH + 'px';
          inputEl.classList.toggle('is-scrollable', isScrollable);
          inputEl.scrollTop = isScrollable ? prevScrollTop : 0;
          if (inputMirrorEl) {
            var scrollbarW = Math.max(0, inputEl.offsetWidth - inputEl.clientWidth);
            inputMirrorEl.style.paddingRight = (m.padRight + scrollbarW) + 'px';
          }
          renderInputMirror();
        }

        function scheduleInputLayoutSync() {
          if (inputLayoutRaf) return;
          if (typeof window.requestAnimationFrame === 'function') {
            inputLayoutRaf = window.requestAnimationFrame(function () {
              inputLayoutRaf = 0;
              syncAiInputLayout();
            });
          } else {
            syncAiInputLayout();
          }
        }

        function insertNewlineAtCursor(el) {
          var val = el.value || '';
          var start = typeof el.selectionStart === 'number' ? el.selectionStart : val.length;
          var end = typeof el.selectionEnd === 'number' ? el.selectionEnd : start;
          var maxLen = parseInt(el.getAttribute('maxlength') || '2000', 10);
          if (maxLen > 0 && val.length - (end - start) >= maxLen) return;
          el.value = val.slice(0, start) + '\n' + val.slice(end);
          var nextCaret = start + 1;
          try {
            el.selectionStart = nextCaret;
            el.selectionEnd = nextCaret;
          } catch (err) {}
          syncAiInputLayout();
          if (nextCaret >= el.value.length && el.classList.contains('is-scrollable')) {
            el.scrollTop = el.scrollHeight;
            syncInputMirrorScroll();
          }
        }

        inputEl.addEventListener('input', scheduleInputLayoutSync);
        inputEl.addEventListener('scroll', syncInputMirrorScroll, { passive: true });
        inputEl.addEventListener('keydown', function (e) {
          if (e.isComposing || e.keyCode === 229) return;
          if (e.key !== 'Enter') return;
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            insertNewlineAtCursor(inputEl);
            return;
          }
          if (e.shiftKey) {
            scheduleInputLayoutSync();
            return;
          }
          if (e.altKey) return;
          e.preventDefault();
          handleSendMessage();
        });

        inputEl.addEventListener('paste', handleClipboardImagePaste);
        panel.addEventListener('paste', function (e) {
          if (e.target === inputEl) return;
          handleClipboardImagePaste(e);
        });

        async function handleSendMessage(event) {
          if (event) event.preventDefault();
          if (isSending) return;

          var text = inputEl.value.trim();
          var staged = pendingAttachment;
          var filePayload = staged ? {
            kind: staged.kind || (isSupportedImageFile(staged) ? 'image' : 'file'),
            name: staged.name,
            mimeType: staged.mimeType,
            contentBase64: staged.contentBase64,
            previewUrl: staged.previewUrl || '',
            thumbUrl: staged.thumbUrl || ''
          } : null;

          if (!text && !filePayload) return;

          inputEl.value = '';
          syncAiInputLayout();
          clearPendingAttachment();
          isSending = true;
          sendBtn.disabled = true;

          var isImgPayload = Boolean(filePayload && filePayload.kind === 'image');
          var displayUserText = filePayload
            ? (isImgPayload
              ? (text ? '🖼️ ' + filePayload.name + '\n' + text : '🖼️ ' + aiT('imageAnalyzeLabel') + ': ' + filePayload.name)
              : (text ? '📎 ' + filePayload.name + '\n' + text : '📎 ' + aiT('fileSummaryLabel') + ': ' + filePayload.name))
            : text;

          appendMessage('user', displayUserText, isImgPayload ? {
            imageThumb: filePayload.thumbUrl || filePayload.previewUrl,
            imageFull: filePayload.previewUrl || filePayload.thumbUrl,
            imageName: filePayload.name
          } : undefined);
          appendMessageToActiveSession('user', displayUserText, isImgPayload && filePayload.thumbUrl ? {
            imageThumb: filePayload.thumbUrl
          } : undefined);
          var typingRow = showTypingIndicator();

          try {
            var answer = await askAssistant(text, filePayload);
            if (typingRow && typingRow.parentNode) {
              typingRow.parentNode.removeChild(typingRow);
            }
            var navCheck = extractNavigateDirective(answer);
            appendMessage('assistant', answer, { autoNavigate: true });
            appendMessageToActiveSession('assistant', navCheck.cleanText, navCheck.target ? { navTarget: navCheck.target } : undefined);
            history.push({ role: 'user', content: displayUserText });
            history.push({ role: 'assistant', content: navCheck.cleanText });
            if (history.length > 24) {
              history = history.slice(-24);
            }
          } catch (err) {
            if (typingRow && typingRow.parentNode) {
              typingRow.parentNode.removeChild(typingRow);
            }
            appendMessage('assistant', buildLocalClSendFallback(text) || aiT('busyError'));
          } finally {
            isSending = false;
            sendBtn.disabled = false;
            if (isOpen && activeTabMode === 'chat') {
              inputEl.focus();
            }
          }
        }

        function syncMobileFabPosition() {
          try {
            var params = new URLSearchParams(window.location.search);
            var pageParam = (params.get('page') || params.get('tab') || '').toLowerCase();
            var pathLower = (window.location.pathname || '').toLowerCase();
            var needsLift =
              pageParam.indexOf('drive') !== -1 ||
              pageParam.indexOf('chat') !== -1 ||
              pathLower.indexOf('/drive') !== -1 ||
              pathLower.indexOf('/chat') !== -1;
            root.classList.toggle('clsend-ai-lift', needsLift);
            reconcileFabPosition(false);
          } catch (e) {}
        }

        try {
          var origPushState = window.history.pushState;
          window.history.pushState = function () {
            var ret = origPushState.apply(this, arguments);
            syncMobileFabPosition();
            return ret;
          };
          var origReplaceState = window.history.replaceState;
          window.history.replaceState = function () {
            var ret = origReplaceState.apply(this, arguments);
            syncMobileFabPosition();
            return ret;
          };
        } catch (e) {}

        window.addEventListener('popstate', syncMobileFabPosition);
        window.addEventListener('online', updateDiagBadge);
        window.addEventListener('offline', updateDiagBadge);

        if (modeChatBtn) {
          modeChatBtn.addEventListener('click', function () {
            setTabMode('chat');
          });
        }

        if (modeDiagBtn) {
          modeDiagBtn.addEventListener('click', function () {
            setTabMode('diag');
          });
        }

        if (diagRescanBtn) {
          diagRescanBtn.addEventListener('click', function () {
            if (!diagIsScanning) runDiagnosticsScan();
          });
        }

        if (diagFiltersEl) {
          diagFiltersEl.addEventListener('click', function (ev) {
            var btn = ev.target && ev.target.closest ? ev.target.closest('.clsend-diag-filter-btn') : null;
            if (!btn) return;
            var nextFilter = btn.getAttribute('data-diag-filter') || 'all';
            activeDiagFilter = nextFilter;
            var allBtns = diagFiltersEl.querySelectorAll('.clsend-diag-filter-btn');
            for (var b = 0; b < allBtns.length; b++) {
              allBtns[b].classList.toggle('is-active', allBtns[b] === btn);
            }
            renderDiagnosticsLogs();
          });
        }

        if (diagClearBtn) {
          diagClearBtn.addEventListener('click', function () {
            capturedErrors = [];
            slowRequests = [];
            renderDiagnosticsLogs();
            updateDiagBadge();
          });
        }

        if (diagCopyBtn) {
          diagCopyBtn.addEventListener('click', function () {
            if (lastDiagGroups.length === 0 && !diagIsScanning) {
              runDiagnosticsScan();
            }
            var report = buildDiagnosticReportText();
            copyTextToClipboard(report);
            diagCopyBtn.textContent = aiT('diagCopied');
            if (copyResetTimer) window.clearTimeout(copyResetTimer);
            copyResetTimer = window.setTimeout(function () {
              diagCopyBtn.textContent = aiT('diagCopy');
            }, 2200);
          });

          // Add a one-click button to send the deep diagnostics snapshot straight to AI Chat for root-cause analysis
          var diagActionsWrap = diagCopyBtn.parentElement;
          if (diagActionsWrap && !document.getElementById('clsend-diag-ask-ai')) {
            var askAiBtn = document.createElement('button');
            askAiBtn.type = 'button';
            askAiBtn.id = 'clsend-diag-ask-ai';
            askAiBtn.className = 'clsend-diag-btn-secondary';
            askAiBtn.textContent = 'Phân tích bằng AI';
            askAiBtn.addEventListener('click', async function () {
              if (lastDiagGroups.length === 0 && !diagIsScanning) {
                await runDiagnosticsScan();
              }
              var compactReport = buildDiagnosticReportText().slice(0, 1200);
              setTabMode('chat');
              if (inputEl) {
                inputEl.value = 'Hãy phân tích nguyên nhân gốc và cách sửa từ báo cáo chẩn đoán sâu sau của mình:\n' + compactReport;
              }
              if (!isSending && typeof handleSendMessage === 'function') {
                handleSendMessage();
              }
            });
            diagActionsWrap.appendChild(askAiBtn);
          }
        }

        // Drag-and-drop controller for the floating AI button (mouse + touch)
        (function setupFabDragging() {
          var dragState = null;

          function onPointerMove(e) {
            if (!dragState || e.pointerId !== dragState.pointerId) return;
            var dx = e.clientX - dragState.startX;
            var dy = e.clientY - dragState.startY;
            if (!dragState.moved && Math.hypot(dx, dy) > 6) {
              dragState.moved = true;
              suppressNextToggleClick = true;
              fabSlot.classList.remove('is-animating');
              toggleBtn.classList.add('is-dragging');
            }
            if (dragState.moved) {
              var now = Date.now();
              var shouldPersist = now - lastDragPersistAt >= 100;
              if (shouldPersist) {
                lastDragPersistAt = now;
              }
              applyFabPosition(dragState.originX + dx, dragState.originY + dy, shouldPersist);
            }
          }

          function endDrag(e) {
            if (!dragState) return;
            if (e && typeof e.pointerId === 'number' && e.pointerId !== dragState.pointerId) return;
            var finished = dragState;
            dragState = null;
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', endDrag);
            window.removeEventListener('pointercancel', endDrag);
            toggleBtn.removeEventListener('lostpointercapture', endDrag);
            try {
              if (typeof toggleBtn.releasePointerCapture === 'function' && toggleBtn.hasPointerCapture && toggleBtn.hasPointerCapture(finished.pointerId)) {
                toggleBtn.releasePointerCapture(finished.pointerId);
              }
            } catch (err) {}
            toggleBtn.classList.remove('is-dragging');
            if (finished.moved) {
              applyFabPosition(currentFabPos.x, currentFabPos.y, true);
              if (suppressResetTimer) window.clearTimeout(suppressResetTimer);
              suppressResetTimer = window.setTimeout(function () {
                suppressNextToggleClick = false;
              }, 80);
            }
          }

          toggleBtn.addEventListener('pointerdown', function (e) {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            if (!isViewportReady()) return;
            dragState = {
              pointerId: e.pointerId,
              startX: e.clientX,
              startY: e.clientY,
              originX: currentFabPos.x,
              originY: currentFabPos.y,
              moved: false
            };
            lastDragPersistAt = 0;
            try {
              if (typeof toggleBtn.setPointerCapture === 'function') {
                toggleBtn.setPointerCapture(e.pointerId);
              }
            } catch (err) {}
            window.addEventListener('pointermove', onPointerMove);
            window.addEventListener('pointerup', endDrag);
            window.addEventListener('pointercancel', endDrag);
            toggleBtn.addEventListener('lostpointercapture', endDrag);
          });

          window.addEventListener('pagehide', function () {
            if (dragState && dragState.moved) {
              applyFabPosition(currentFabPos.x, currentFabPos.y, true);
            }
          });
          window.addEventListener('beforeunload', function () {
            if (dragState && dragState.moved) {
              applyFabPosition(currentFabPos.x, currentFabPos.y, true);
            }
          });
        })();

        window.addEventListener('resize', function () {
          reconcileFabPosition(false);
        });
        window.addEventListener('orientationchange', function () {
          window.setTimeout(function () { reconcileFabPosition(false); }, 60);
        });
        window.addEventListener('pageshow', function () {
          reconcileFabPosition(false);
        });
        window.addEventListener('storage', function (e) {
          if (e && e.key === FAB_POS_STORAGE_KEY) {
            var updated = parseStoredFabRecord(e.newValue);
            if (updated) {
              savedFabRecord = updated;
              hasCustomFabPos = true;
              reconcileFabPosition(true);
            } else {
              savedFabRecord = null;
              hasCustomFabPos = false;
              reconcileFabPosition(true);
            }
          }
        });

        try {
          if (typeof ResizeObserver === 'function' && document.documentElement) {
            var vpObserver = new ResizeObserver(function () {
              reconcileFabPosition(false);
              cachedInputMetrics = null;
              scheduleInputLayoutSync();
            });
            vpObserver.observe(document.documentElement);
            if (panel) {
              var panelInputObserver = new ResizeObserver(function () {
                cachedInputMetrics = null;
                scheduleInputLayoutSync();
              });
              panelInputObserver.observe(panel);
            }
          }
        } catch (e) {}

        toggleBtn.addEventListener('click', function (e) {
          if (suppressNextToggleClick) {
            e.preventDefault();
            e.stopPropagation();
            suppressNextToggleClick = false;
            return;
          }
          setOpenState(!isOpen);
        });

        if (closeBtn) {
          closeBtn.addEventListener('click', function () {
            setOpenState(false);
          });
        }

        if (sidebarToggleBtn) {
          sidebarToggleBtn.addEventListener('click', function () {
            var collapsed = panel.classList.contains('is-sidebar-collapsed');
            setSidebarOpen(collapsed, getViewportSize().vw >= 768);
          });
        }

        if (sidebarBackdropEl) {
          sidebarBackdropEl.addEventListener('click', function () {
            setSidebarOpen(false, false);
          });
        }

        if (newChatBtn) {
          newChatBtn.addEventListener('click', function () {
            if (isSending) return;
            setTabMode('chat');
            resetConversation();
            inputEl.focus();
          });
        }

        if (searchInputEl) {
          searchInputEl.addEventListener('input', function () {
            renderSessionList();
          });
        }

        if (clearAllBtn) {
          clearAllBtn.addEventListener('click', function () {
            if (savedSessions.length === 0) return;
            if (!clearAllArmed) {
              clearAllArmed = true;
              clearAllBtn.classList.add('is-confirm');
              clearAllBtn.textContent = aiT('clearAllConfirm');
              if (clearAllConfirmTimer) window.clearTimeout(clearAllConfirmTimer);
              clearAllConfirmTimer = window.setTimeout(function () {
                clearAllArmed = false;
                clearAllBtn.classList.remove('is-confirm');
                clearAllBtn.textContent = aiT('clearAll');
              }, 3000);
              return;
            }
            clearAllArmed = false;
            if (clearAllConfirmTimer) window.clearTimeout(clearAllConfirmTimer);
            clearAllBtn.classList.remove('is-confirm');
            clearAllBtn.textContent = aiT('clearAll');
            savedSessions = [];
            activeSessionId = null;
            history = [];
            saveSessionsToStorage();
            renderWelcomeState();
            renderSessionList();
            updateSaveHeaderBtnState();
            showSaveToast(aiT('clearedAll'));
          });
        }

        if (saveBtn) {
          saveBtn.addEventListener('click', function () {
            var sess = findActiveSession();
            if (!sess) {
              showSaveToast(aiT('needMsgToSave'));
              return;
            }
            sess.pinned = !sess.pinned;
            savedSessions.sort(function (a, b) {
              if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
              return (b.updatedAt || 0) - (a.updatedAt || 0);
            });
            saveSessionsToStorage();
            renderSessionList();
            updateSaveHeaderBtnState();
            showSaveToast(sess.pinned ? aiT('savedPinnedToast') : aiT('unpinnedToast'));
          });
        }

        if (resetPosBtn) {
          resetPosBtn.addEventListener('click', function () {
            resetFabPositionToDefault();
          });
        }

        if (resetBtn) {
          resetBtn.addEventListener('click', function () {
            if (!isSending) {
              resetConversation();
              inputEl.focus();
            }
          });
        }

        formEl.addEventListener('submit', handleSendMessage);

        document.addEventListener('pointerdown', function (e) {
          if (isOpen && !root.contains(e.target)) {
            setOpenState(false);
          }
        });

        window.addEventListener('keydown', function (e) {
          if (e.key === 'Escape') {
            if (lightboxEl) {
              closeImageLightbox();
              return;
            }
            if (isOpen) {
              if (editingSessionId) {
                editingSessionId = null;
                renderSessionList();
                return;
              }
              setOpenState(false);
            }
          }
        });

        customPanelRect = readStoredPanelRect();
        initPanelResizeHandles();
        loadInitialFabPosition();
        syncMobileFabPosition();
        if (typeof window.requestAnimationFrame === 'function') {
          window.requestAnimationFrame(function () {
            reconcileFabPosition(false);
          });
        }
        window.addEventListener('DOMContentLoaded', function () {
          reconcileFabPosition(false);
        });
        window.addEventListener('load', function () {
          reconcileFabPosition(false);
        });
        loadSessionsFromStorage();
        initSidebarPreference();
        applyAiWidgetLocale();
        window.addEventListener('clsend:lang-changed', function () {
          applyAiWidgetLocale();
        });
        window.addEventListener('storage', function (e) {
          if (e && e.key === 'app_language') {
            applyAiWidgetLocale();
          }
        });
        if (activeSessionId) {
          openSessionById(activeSessionId);
        } else {
          resetConversation();
        }
        setTabMode(activeTabMode);
        window.__CLSEND_AI_OPEN__ = function () { setOpenState(true); };
      })();
