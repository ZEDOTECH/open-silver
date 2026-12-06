'use client';
import { useEffect, useState, useRef } from 'react';
import { href } from '../lib/api';

type Link = { id: string; title: string; url: string };
export function SiteNavigation({
  initialLinks,
  theme,
  locale,
  alternatePath,
  initialVersion,
}: {
  initialLinks: Link[];
  theme: string;
  locale: string;
  alternatePath?: string | null;
  initialVersion: number;
}) {
  const [links, setLinks] = useState(initialLinks);
  const version = useRef(initialVersion);
  useEffect(() => {
    setLinks(initialLinks);
    version.current = initialVersion;
  }, [initialLinks, initialVersion]);
  useEffect(() => {
    let disposed = false;
    let pending = false;
    let controller: AbortController | undefined;
    async function refresh() {
      if (pending || document.visibilityState === 'hidden') return;
      pending = true;
      controller = new AbortController();
      const timeout = setTimeout(() => controller?.abort(), 10000);
      try {
        const response = await fetch(
          `/navigation-state?locale=${encodeURIComponent(locale)}&version=${version.current}`,
          {
            cache: 'no-store',
            signal: controller.signal,
          },
        );
        if (!response.ok) return;
        const result = await response.json();
        if (!disposed && Array.isArray(result.data)) {
          setLinks(result.data);
          version.current = result.version;
        }
      } catch {
        // Keep the last working menu during temporary API outages.
      } finally {
        clearTimeout(timeout);
        pending = false;
      }
    }
    const timer = setInterval(refresh, 5000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      disposed = true;
      clearInterval(timer);
      controller?.abort();
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [locale]);
  return (
    <nav aria-label="網站導覽">
      {links.map((link) => (
        <a key={link.id} href={href(link.url, theme, locale)}>
          {link.title}
        </a>
      ))}
      <a
        className="language"
        title={
          alternatePath === null
            ? locale === 'en'
              ? 'This page has no Chinese translation. Visit the Chinese homepage.'
              : '此頁尚無英文翻譯，前往英文首頁。'
            : '切換此頁語言'
        }
        href={`/${theme}/${locale === 'en' ? 'zh-TW' : 'en'}${alternatePath ?? ''}`}
      >
        {locale === 'en' ? '中文' : 'EN'}
        {alternatePath === null ? (locale === 'en' ? ' · 首頁' : ' · Home') : ''} ↗
      </a>
    </nav>
  );
}
