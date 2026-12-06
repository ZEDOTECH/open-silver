import { useEffect, type ReactNode } from 'react';
// The public site stylesheet is only ever loaded inside the Puck canvas iframe; importing it as a
// URL (not as a module) keeps its global selectors out of the admin document.
import siteCssUrl from '@silver/blocks/styles.css?url';

/**
 * Puck `overrides.iframe`: loads the public site stylesheet into the canvas iframe only, and keeps
 * links and forms in the canvas from navigating away from the editor. Host (admin) styles are not
 * mirrored into the iframe (`iframe.syncHostStyles: false`), so neither side leaks into the other.
 */
export function CanvasIframe({
  children,
  document: doc,
}: {
  children: ReactNode;
  document?: Document;
}) {
  useEffect(() => {
    if (!doc) return;
    if (!doc.getElementById('silver-site-css')) {
      const link = doc.createElement('link');
      link.id = 'silver-site-css';
      link.rel = 'stylesheet';
      link.href = new URL(siteCssUrl, window.location.href).href;
      // Hide the canvas until the site styles apply, avoiding a flash of unstyled blocks.
      const root = doc.documentElement;
      root.style.visibility = 'hidden';
      const reveal = () => root.style.removeProperty('visibility');
      link.addEventListener('load', reveal, { once: true });
      link.addEventListener('error', reveal, { once: true });
      doc.head.appendChild(link);
      // Puck wraps inline-editable text in a <span>; the hero eyebrow styles its direct child span
      // as a decorative dot, so give the editable wrapper its plain text box back.
      const fixes = doc.createElement('style');
      fixes.id = 'silver-canvas-fixes';
      fixes.textContent =
        '.site .eyebrow > span[data-puck-overlay-portal][contenteditable]{width:auto;height:auto;background:none;border-radius:0}';
      doc.head.appendChild(fixes);
    }
    const stopNavigation = (event: Event) => {
      if ((event.target as Element | null)?.closest?.('a[href]')) event.preventDefault();
    };
    const stopSubmit = (event: Event) => event.preventDefault();
    doc.addEventListener('click', stopNavigation, true);
    doc.addEventListener('submit', stopSubmit, true);
    return () => {
      doc.removeEventListener('click', stopNavigation, true);
      doc.removeEventListener('submit', stopSubmit, true);
    };
  }, [doc]);
  return <>{children}</>;
}
