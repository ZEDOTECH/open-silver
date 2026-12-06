import type { SiteTheme } from '@silver/contracts';

/** Designs a site can default to (mirrors SITE_THEMES in @silver/contracts; type-checked below). */
const THEMES = [
  'studio',
  'editorial',
  'graphite',
  'signal',
] as const satisfies readonly SiteTheme[];
type MissingTheme = Exclude<SiteTheme, (typeof THEMES)[number]>;
export const siteThemesComplete: [MissingTheme] extends [never] ? true : never = true;

/**
 * Optional fields of the `site` singleton added after the first release. New installs get them from
 * the seed; existing deployments get them at startup (ContentService.initializeSiteSettings). Every
 * empty value renders the built-in default, so adding them never changes the public site.
 */
export const SITE_SETTINGS_FIELDS = [
  { key: 'logo', label: '網站標誌圖片（留空使用內建標誌）', type: 'image', public: true },
  {
    key: 'footer_note',
    label: '頁尾標語（留空：DESIGNED TO KEEP EVOLVING.）',
    type: 'text',
    public: true,
    max: 200,
  },
  {
    key: 'copyright',
    label: '版權文字（留空使用預設；{year} 會換成年份）',
    type: 'text',
    public: true,
    max: 200,
  },
  {
    key: 'default_theme',
    label: '預設外觀（首頁 / 與後台預覽使用，以繁體中文版設定為準）',
    type: 'select',
    public: true,
    options: [...THEMES],
  },
  { key: 'show_theme_switcher', label: '顯示外觀切換列', type: 'boolean', public: true },
  {
    key: 'theme_switcher_label',
    label: '外觀切換列文字（留空：DEMO / SAME CONTENT, DIFFERENT DESIGN）',
    type: 'text',
    public: true,
    max: 200,
  },
] as const;

/**
 * Values written when a field is first added to existing site entries, so the admin form shows the
 * effective setting (an unchecked box would otherwise misrepresent the visible switcher).
 */
export const SITE_SETTINGS_INITIAL_VALUES: Record<string, unknown> = {
  default_theme: 'studio',
  show_theme_switcher: true,
};
