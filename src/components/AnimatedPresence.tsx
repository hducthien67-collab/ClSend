import { useEffect, useState } from 'react';

/**
 * Keeps modal/overlay mounted briefly while playing exit animations before unmounting.
 */
export function useAnimatedUnmount(isOpen: boolean, exitDurationMs: number = 190) {
  const [shouldRender, setShouldRender] = useState<boolean>(isOpen);
  const [isClosing, setIsClosing] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      setIsClosing(false);
      return;
    }

    if (!shouldRender) return;

    const prefersReducedMotion =
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('clsend-reduce-motion');

    if (prefersReducedMotion || exitDurationMs <= 0) {
      setIsClosing(false);
      setShouldRender(false);
      return;
    }

    setIsClosing(true);
    const timer = window.setTimeout(() => {
      setIsClosing(false);
      setShouldRender(false);
    }, exitDurationMs);

    return () => window.clearTimeout(timer);
  }, [isOpen, exitDurationMs, shouldRender]);

  return { shouldRender, isClosing };
}

/**
 * Preserves the last non-null item snapshot while exit animations play before clearing.
 */
export function useAnimatedValue<T>(value: T | null | undefined, exitDurationMs: number = 190) {
  const [snapshot, setSnapshot] = useState<T | null>(value ?? null);
  const { shouldRender, isClosing } = useAnimatedUnmount(Boolean(value), exitDurationMs);

  useEffect(() => {
    if (value) {
      setSnapshot(value);
    }
  }, [value]);

  useEffect(() => {
    if (!shouldRender && !value) {
      setSnapshot(null);
    }
  }, [shouldRender, value]);

  return {
    renderedValue: (value ?? (shouldRender ? snapshot : null)) as T | null,
    shouldRender: Boolean(value ?? (shouldRender ? snapshot : null)),
    isClosing: !value && isClosing,
  };
}
