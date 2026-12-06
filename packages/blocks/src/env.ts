import type { ReactNode } from 'react';
import type { ContactFormLabels } from './blocks';

/**
 * Everything environment-specific a block needs. The public site and the admin canvas each build
 * one of these, so the block markup itself stays identical in both places.
 */
export interface BlockEnv {
  theme: string;
  locale: string;
  /** URL of a media asset id. */
  mediaUrl: (id: string) => string;
  /** Turn a stored link ("/about", "https://…", "mailto:…") into an href for this environment. */
  href: (value: string) => string;
  /**
   * The form placed inside ContactForm blocks (interactive on the site, inert in the editor), given
   * the block's configurable labels.
   */
  contactForm?: (labels: ContactFormLabels) => ReactNode;
}

/** Site routing for stored links: internal paths gain the theme/locale prefix; unsafe values become "#". */
export function siteHref(value: string, theme: string, locale: string) {
  if (value.startsWith('/') && !value.startsWith('//'))
    return `/${theme}/${locale}${value === '/' ? '' : value}`;
  return /^(https?:\/\/|mailto:|#)/.test(value) && !/[\\\u0000- ]/.test(value) ? value : '#';
}
