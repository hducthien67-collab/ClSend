import React, { useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  buildCustomCursorCss,
  renderUploadedCursorAtSize,
  resolveCursorConfig,
} from '../utils/customCursor';

const STYLE_ELEMENT_ID = 'clsend-custom-cursor-style';

function applyCursorCss(cssText: string) {
  if (typeof document === 'undefined') return;
  let styleEl = document.getElementById(STYLE_ELEMENT_ID) as HTMLStyleElement | null;
  if (!cssText) {
    if (styleEl) styleEl.remove();
    return;
  }

  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_ELEMENT_ID;
    document.head.appendChild(styleEl);
  }

  if (styleEl.textContent !== cssText) {
    styleEl.textContent = cssText;
  }
}

export const CustomCursorManager: React.FC = () => {
  const { settings } = useAuth();

  useEffect(() => {
    if (typeof document === 'undefined') return;

    let cancelled = false;
    const config = resolveCursorConfig(settings);

    if (!config.enabled) {
      applyCursorCss('');
      return;
    }

    if (config.customImageUrl) {
      renderUploadedCursorAtSize(config.customImageUrl, config.sizePx, config.opacity).then(
        (resolvedUrl) => {
          if (cancelled) return;
          applyCursorCss(buildCustomCursorCss(config, resolvedUrl));
        }
      );
    } else {
      applyCursorCss(buildCustomCursorCss(config));
    }

    return () => {
      cancelled = true;
    };
  }, [
    settings.customCursorEnabled,
    settings.customCursorPreset,
    settings.customCursorFill,
    settings.customCursorStroke,
    settings.customCursorSize,
    settings.customCursorSizePx,
    settings.customCursorStrokeWidth,
    settings.customCursorShadow,
    settings.customCursorOpacity,
    settings.customCursorImageUrl,
    settings.customCursorHotspot,
  ]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleDisabledClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const blockedEl = target.closest(
        '[disabled], :disabled, [aria-disabled="true"], [data-disabled="true"], .cursor-not-allowed'
      );
      if (blockedEl) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    document.addEventListener('click', handleDisabledClick, true);
    return () => {
      document.removeEventListener('click', handleDisabledClick, true);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.getElementById(STYLE_ELEMENT_ID)?.remove();
      }
    };
  }, []);

  return null;
};
