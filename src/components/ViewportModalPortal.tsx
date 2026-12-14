import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

let activePortalLocks = 0;
const savedBodyOverflow = { body: '', html: '' };
const savedPaneOverflows = new Map<HTMLElement, string>();

function lockViewportScroll() {
  if (typeof document === 'undefined') return;
  if (activePortalLocks === 0) {
    savedBodyOverflow.body = document.body.style.overflow;
    savedBodyOverflow.html = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    savedPaneOverflows.clear();
    document.querySelectorAll<HTMLElement>('.smooth-scroll-pane').forEach((pane) => {
      savedPaneOverflows.set(pane, pane.style.overflowY);
      pane.style.overflowY = 'hidden';
    });
  }
  activePortalLocks += 1;
}

function unlockViewportScroll() {
  if (typeof document === 'undefined') return;
  activePortalLocks = Math.max(0, activePortalLocks - 1);
  if (activePortalLocks === 0) {
    document.body.style.overflow = savedBodyOverflow.body;
    document.documentElement.style.overflow = savedBodyOverflow.html;
    savedPaneOverflows.forEach((prevOverflow, pane) => {
      pane.style.overflowY = prevOverflow;
    });
    savedPaneOverflows.clear();
  }
}

interface ViewportModalPortalProps {
  children: React.ReactNode;
  onClose?: () => void;
}

export const ViewportModalPortal: React.FC<ViewportModalPortalProps> = ({ children, onClose }) => {
  useEffect(() => {
    lockViewportScroll();
    return () => {
      unlockViewportScroll();
    };
  }, []);

  useEffect(() => {
    if (!onClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (typeof document === 'undefined') return null;
  return createPortal(children, document.body);
};
