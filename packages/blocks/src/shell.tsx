import type { ReactNode } from 'react';
import { siteHref } from './env';

const DEFAULT_TITLE = 'Silver';

/** Neutral default mark: a monogram badge with the first character of the site title. */
export function BrandMark({ name }: { name: string }) {
  const initial = Array.from(name.trim())[0]?.toUpperCase() ?? 'S';
  return (
    <span className="logo-icon logo-monogram" aria-hidden="true">
      {initial}
    </span>
  );
}

/** Published site settings (the `site` singleton) used by the header, footer and site frame. */
export type SiteSettings = {
  title?: string;
  tagline?: string;
  email?: string;
  address?: string;
  /** Media id of a logo image replacing the default text wordmark. */
  logo?: string;
  footer_note?: string;
  /** Footer copyright line; `{year}` is replaced by the current year. */
  copyright?: string;
  default_theme?: string;
  show_theme_switcher?: boolean;
  theme_switcher_label?: string;
};
/** Turns a media id into an image URL for the current environment. */
type MediaUrl = (id: string) => string;
export type NavLink = { id: string; title: string; url: string };

function Wordmark({
  site,
  homeHref,
  mediaUrl,
}: {
  site: SiteSettings;
  homeHref: string;
  mediaUrl?: MediaUrl;
}) {
  const title = site.title?.trim() || DEFAULT_TITLE;
  return (
    <a className="wordmark" href={homeHref} aria-label={title}>
      {site.logo && mediaUrl ? (
        <img className="logo-image" src={mediaUrl(site.logo)} alt={site.title ?? ''} />
      ) : (
        <BrandMark name={title} />
      )}
      <span className="brand-name">{title}</span>
    </a>
  );
}

export function SiteHeader({
  site,
  homeHref,
  nav,
  mediaUrl,
}: {
  site: SiteSettings;
  homeHref: string;
  /** Needed to show an uploaded logo (`site.logo`); without it the default wordmark is shown. */
  mediaUrl?: MediaUrl;
  /** The navigation element (the site keeps it live; the editor renders it statically). */
  nav: ReactNode;
}) {
  return (
    <header className="site-header">
      <Wordmark site={site} homeHref={homeHref} mediaUrl={mediaUrl} />
      {nav}
    </header>
  );
}

export function SiteNav({
  links,
  theme,
  locale,
  alternatePath,
  languageSwitch = true,
}: {
  links: NavLink[];
  theme: string;
  locale: string;
  /** Path of this page in the other language; null when there is no translation. */
  alternatePath?: string | null;
  /** Hide the language link (e.g. during a single-language draft preview). */
  languageSwitch?: boolean;
}) {
  return (
    <nav aria-label="網站導覽">
      {links.map((link) => (
        <a key={link.id} href={siteHref(link.url, theme, locale)}>
          {link.title}
        </a>
      ))}
      {languageSwitch && (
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
      )}
    </nav>
  );
}

export function SiteFooter({
  site,
  homeHref,
  mediaUrl,
}: {
  site: SiteSettings;
  homeHref: string;
  mediaUrl?: MediaUrl;
}) {
  const year = new Date().getFullYear();
  return (
    <footer className="site-footer">
      <div>
        <Wordmark site={site} homeHref={homeHref} mediaUrl={mediaUrl} />
        <p>{site.tagline}</p>
      </div>
      <div>
        <a href={'mailto:' + site.email}>{site.email}</a>
        <p>{site.address}</p>
      </div>
      <div className="footer-bottom">
        <span>
          {site.copyright ? (
            site.copyright.replaceAll('{year}', String(year))
          ) : (
            <>
              © {year} {site.title}. ALL RIGHTS RESERVED.
            </>
          )}
        </span>
        <span>{site.footer_note || 'DESIGNED TO KEEP EVOLVING.'}</span>
      </div>
    </footer>
  );
}
