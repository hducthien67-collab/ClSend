import React, { useEffect, useRef } from 'react';
import { playClickSound } from '../utils/sound';

const RIPPLE_POOL_SIZE = 6;

const INTERACTIVE_SELECTOR = [
  'button',
  'a[href]',
  '[role="button"]',
  'summary',
  '[data-interactive="true"]',
  '.clsend-card-interactive',
  '.achievement-card-interactive',
  '.clsend-nav-item',
].join(',');

function resolveAccentColor(el: HTMLElement): string {
  const cls = typeof el.className === 'string' ? el.className : '';
  if (cls.includes('rose-') || cls.includes('red-')) return 'rgba(244, 63, 94, 0.34)';
  if (cls.includes('amber-') || cls.includes('yellow-')) return 'rgba(245, 158, 11, 0.32)';
  if (cls.includes('cyan-') || cls.includes('sky-') || cls.includes('blue-')) return 'rgba(56, 189, 248, 0.34)';
  if (cls.includes('purple-') || cls.includes('violet-') || cls.includes('indigo-')) return 'rgba(167, 139, 250, 0.34)';
  return 'rgba(16, 185, 129, 0.36)';
}

/**
 * Zero-re-render global touch & click ripple manager.
 * Uses a pre-allocated DOM node pool + Web Animations API (compositor-only)
 * to deliver instant tactile feedback across desktop and mobile without React state churn.
 */
export const TouchFeedbackManager: React.FC = () => {
  const layerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const layer = layerRef.current;
    if (!layer) return;

    const pool = Array.from(layer.children) as HTMLDivElement[];
    if (pool.length === 0) return;

    const reducedMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let cursor = 0;

    const isMotionReduced = () =>
      Boolean(reducedMotionQuery?.matches) ||
      document.documentElement.classList.contains('clsend-reduce-motion');

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button > 0) return;

      const rawTarget = e.target as HTMLElement | null;
      if (!rawTarget || typeof rawTarget.closest !== 'function') return;

      // Skip full-viewport modal backdrops and explicit opt-outs
      if (rawTarget.closest('[data-no-ripple="true"]')) return;
      if (
        rawTarget.classList.contains('fixed') &&
        rawTarget.classList.contains('inset-0')
      ) {
        return;
      }

      const interactiveEl = rawTarget.closest(INTERACTIVE_SELECTOR) as HTMLElement | null;
      if (!interactiveEl) return;

      if (
        interactiveEl.hasAttribute('disabled') ||
        interactiveEl.getAttribute('aria-disabled') === 'true'
      ) {
        return;
      }

      if (
        interactiveEl.dataset.noClickSound !== 'true' &&
        !rawTarget.closest('input, textarea, [contenteditable="true"]')
      ) {
        playClickSound();
      }

      if (
        isMotionReduced() ||
        interactiveEl.dataset.noRipple === 'true' ||
        interactiveEl.getAttribute('role') === 'switch'
      ) {
        return;
      }

      const node = pool[cursor];
      cursor = (cursor + 1) % pool.length;

      const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
      const baseSize = isTouch ? 40 : 28;
      const accent = resolveAccentColor(interactiveEl);

      node.style.left = `${e.clientX - baseSize / 2}px`;
      node.style.top = `${e.clientY - baseSize / 2}px`;
      node.style.width = `${baseSize}px`;
      node.style.height = `${baseSize}px`;
      node.style.borderColor = accent;
      node.style.background = `radial-gradient(circle, ${accent} 0%, transparent 68%)`;

      try {
        node.getAnimations().forEach((anim) => anim.cancel());
        node.animate(
          [
            {
              opacity: isTouch ? 0.62 : 0.42,
              transform: 'translate3d(0, 0, 0) scale(0.45)',
            },
            {
              opacity: 0,
              transform: 'translate3d(0, 0, 0) scale(1.26)',
            },
          ],
          {
            duration: 210,
            easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
            fill: 'forwards',
          }
        );
      } catch {
        // Fallback if Web Animations API is unavailable
      }
    };

    document.addEventListener('pointerdown', handlePointerDown, { passive: true, capture: true });
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, { capture: true });
    };
  }, []);

  return (
    <div
      ref={layerRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-[999998] overflow-hidden"
    >
      {Array.from({ length: RIPPLE_POOL_SIZE }).map((_, idx) => (
        <div
          key={idx}
          className="fixed rounded-full border pointer-events-none opacity-0"
          style={{
            willChange: 'transform, opacity',
            transform: 'translate3d(0, 0, 0) scale(0)',
          }}
        />
      ))}
    </div>
  );
};
