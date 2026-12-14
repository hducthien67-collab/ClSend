import { AchievementCategory, CATEGORY_ORDER_100 } from '../data/achievements100';
import { isSmartTv } from './device';

export function parseAchievementCategorySegment(seg?: string): 'all' | AchievementCategory {
  if (seg && CATEGORY_ORDER_100.includes(seg as AchievementCategory)) {
    return seg as AchievementCategory;
  }
  return 'all';
}

export function checkIsMobileDPI(): boolean {
  if (typeof window === 'undefined') return false;

  // Smart TVs always use the widescreen layout
  if (isSmartTv()) {
    return false;
  }

  const width = window.innerWidth;
  const ua = navigator.userAgent || '';
  const isTv = /(smart-tv|smarttv|googletv|appletv|android tv|hbbtv|pov_tv|netcast|webos|web0s|tizen|viera|bravia|sonydtv|roku|firetv|hisense|tcl|crkey|chromecast|\btv\b|lgbrowser|lg browser)/i.test(ua);
  if (isTv) {
    return false;
  }

  const isMobileUA = /mobile|iphone|ipod|blackberry|opera mini|iemobile|wpdesktop|android.*mobile/i.test(ua);

  // Large desktop / laptop screen (>= 1024px) without mobile UA is Desktop
  if (width >= 1024 && !isMobileUA) {
    return false;
  }

  // Standard phone viewport / mobile preview (<= 840px)
  if (width <= 840) {
    return true;
  }

  const isMobileScreenWidth =
    typeof window.screen !== 'undefined' && window.screen.width > 0 && window.screen.width <= 840;

  const isCoarseTouch =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const isTouchMobileViewport =
    isCoarseTouch &&
    (width <= 900 || (typeof window.screen !== 'undefined' && window.screen.width <= 900));

  const isHighDPIPhone =
    (window.devicePixelRatio || 1) >= 1.5 && width <= 900 && (isMobileUA || isCoarseTouch);

  return isMobileScreenWidth || isMobileUA || isTouchMobileViewport || isHighDPIPhone;
}
