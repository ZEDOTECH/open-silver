import { useEffect, type ReactNode } from 'react';
// The public site stylesheet is only ever loaded inside the Puck canvas iframe; importing it as a
// URL (not as a module) keeps its global selectors out of the admin document.
import siteCssUrl from '@silver/blocks/styles.css?url';

/**
 * The site-wide header and footer in the canvas (`SharedPart` in canvas.tsx): a dashed outline and a
 * label, so it is clear they are not part of this page and are edited in 「頁首與頁尾」.
 */
const SHARED_PART_CSS = `
.silver-shared{position:relative;outline:2px dashed #8aa08a;outline-offset:-6px;background:repeating-linear-gradient(135deg,transparent 0 14px,#6e865f08 14px 28px)}
.silver-shared-body{opacity:.82;cursor:not-allowed}
.silver-shared-badge{position:absolute;z-index:5;top:10px;right:12px;display:flex;align-items:center;gap:8px;padding:4px 4px 4px 12px;border-radius:999px;background:#254c3e;color:#fff;font:500 12px/1.4 Arial,'Noto Sans TC',sans-serif;letter-spacing:.3px;box-shadow:0 4px 14px #0002}
.silver-shared.is-bottom .silver-shared-badge{top:auto;bottom:10px}
.silver-shared-badge button{border:0;border-radius:999px;padding:4px 10px;background:#fff;color:#254c3e;font:600 12px/1.4 Arial,'Noto Sans TC',sans-serif;cursor:pointer}
.silver-shared-badge button:hover{background:#eaf0e6}
`;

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
        '.site .eyebrow > span[data-puck-overlay-portal][contenteditable]{width:auto;height:auto;background:none;border-radius:0}' +
        SHARED_PART_CSS;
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
