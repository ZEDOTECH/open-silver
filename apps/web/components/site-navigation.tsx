'use client';
import { useEffect, useState, useRef } from 'react';
import { SiteNav, type NavLink as Link } from '@silver/blocks';

/** Live site menu: the shared SiteNav markup, refreshed when the published navigation changes. */
export function SiteNavigation({
  initialLinks,
  theme,
  locale,
  alternatePath,
  initialVersion,
  languageSwitch = true,
}: {
  initialLinks: Link[];
  theme: string;
  locale: string;
  alternatePath?: string | null;
  initialVersion: number;
  languageSwitch?: boolean;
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
    <SiteNav
      links={links}
      theme={theme}
      locale={locale}
      alternatePath={alternatePath}
      languageSwitch={languageSwitch}
    />
  );
}
