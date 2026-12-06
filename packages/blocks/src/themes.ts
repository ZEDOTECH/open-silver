import type { SiteTheme } from '@silver/contracts';

/** The public site designs, chosen by URL prefix on the site and by the theme switcher in the editor. */
export const themes = [
  { id: 'studio', label: '01 Studio', color: '#6e865f' },
  { id: 'editorial', label: '02 Editorial', color: '#a65536' },
  { id: 'graphite', label: '03 炭黑科技', color: '#343438' },
  { id: 'signal', label: '04 亮黃品牌', color: '#ffcb2f' },
] as const satisfies readonly { id: SiteTheme; label: string; color: string }[];
