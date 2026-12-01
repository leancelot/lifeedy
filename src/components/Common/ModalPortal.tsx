import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

interface ModalPortalProps {
  children: React.ReactNode;
}

let activeModalCount = 0;
let previousHtmlOverflow = '';

/**
 * Renders modal overlays directly inside document.body so ancestor animations,
 * transforms, or overflow containers never trap fixed positioning or stacking order.
 */
export const ModalPortal: React.FC<ModalPortalProps> = ({ children }) => {
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const html = document.documentElement;
    if (activeModalCount === 0) {
      previousHtmlOverflow = html.style.overflow;
      html.style.overflow = 'hidden';
    }
    activeModalCount += 1;
    return () => {
      activeModalCount = Math.max(0, activeModalCount - 1);
      if (activeModalCount === 0) {
        html.style.overflow = previousHtmlOverflow;
      }
    };
  }, []);

  if (typeof document === 'undefined' || !document.body) {
    return <>{children}</>;
  }

  return createPortal(children, document.body);
};
