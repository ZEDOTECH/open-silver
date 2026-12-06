import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { ContentDocument, ContentModel, SiteTheme } from '@silver/contracts';
import {
  ContactFormView,
  pageClassName,
  siteHref,
  SiteFooter,
  SiteHeader,
  SiteNav,
  themes,
  type BlockEnv,
  type NavLink,
  type SiteSettings,
} from '@silver/blocks';
import { API, api } from './api';

/** What the canvas needs to render blocks exactly like the public site. */
export type CanvasState = {
  theme: SiteTheme;
  locale: string;
  site: SiteSettings;
  nav: NavLink[];
  /** Open the 「頁首與頁尾」 screen (through the unsaved-changes guard). */
  editLayout?: () => void;
};
const CanvasContext = createContext<CanvasState>({
  theme: 'studio',
  locale: 'zh-TW',
  site: {},
  nav: [],
});
export const CanvasProvider = CanvasContext.Provider;
export const useCanvas = () => useContext(CanvasContext);

const THEME_KEY = 'silver.editor.theme';
/** The site's default design (site settings "default_theme"), used until the user picks one. */
let siteDefaultTheme: SiteTheme = 'studio';
/**
 * Load the published default design of the Traditional Chinese site settings (the same value the
 * public "/" route uses). Resolves even when the site settings are unavailable.
 */
export async function loadSiteDefaultTheme() {
  try {
    const value = (await api('site?locale=zh-TW'))?.data?.data?.default_theme;
    if (themes.some((t) => t.id === value)) siteDefaultTheme = value;
  } catch {
    // Keep the built-in default.
  }
}
/** The editor's preview design: the user's last choice, else the site's default design. */
export function storedTheme(): SiteTheme {
  try {
    const value = localStorage.getItem(THEME_KEY);
    if (themes.some((t) => t.id === value)) return value as SiteTheme;
  } catch {
    // Storage may be unavailable (private mode); fall back to the default design.
  }
  return siteDefaultTheme;
}
export function rememberTheme(theme: SiteTheme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Not persisting the preview choice is harmless.
  }
}

/** Published site settings and menu for the header/footer frame around the canvas. */
export function useSiteFrame(locale: string) {
  const [frame, setFrame] = useState<{ site: SiteSettings; nav: NavLink[] }>({ site: {}, nav: [] });
  useEffect(() => {
    let live = true;
    Promise.all([
      api(`site?locale=${encodeURIComponent(locale)}`).catch(() => null),
      api(`site/structure?locale=${encodeURIComponent(locale)}`).catch(() => null),
    ]).then(([site, structure]) => {
      if (live)
        setFrame({
          site: site?.data?.data ?? {},
          nav: Array.isArray(structure?.data?.navigation) ? structure.data.navigation : [],
        });
    });
    return () => {
      live = false;
    };
  }, [locale]);
  return frame;
}

/** Block environment inside the editor: admin media URLs, site routing, an inert contact form. */
export const adminMediaUrl = (id: string) =>
  `${API}/api/v1/admin/media/${encodeURIComponent(id)}/file`;
export function useBlockEnv(): BlockEnv {
  const { theme, locale } = useCanvas();
  return {
    theme,
    locale,
    mediaUrl: adminMediaUrl,
    href: (value) => siteHref(value, theme, locale),
    contactForm: (labels) => <ContactFormView english={locale === 'en'} labels={labels} disabled />,
  };
}

const listCache = new Map<string, Promise<ContentDocument[]>>();
/** Published items of a content model, as the public ContentList shows them. */
export function usePublishedItems(model: string | undefined, limit: number, locale: string) {
  const [items, setItems] = useState<ContentDocument[]>([]);
  useEffect(() => {
    if (!model) {
      setItems([]);
      return;
    }
    let live = true;
    const key = `content/${encodeURIComponent(model)}?locale=${encodeURIComponent(locale)}&pageSize=${limit}`;
    let request = listCache.get(key);
    if (!request) {
      request = api(key)
        .then((r) => r.data as ContentDocument[])
        .catch(() => {
          listCache.delete(key);
          return [];
        });
      listCache.set(key, request);
    }
    request.then((data) => live && setItems(data));
    return () => {
      live = false;
    };
  }, [model, limit, locale]);
  return items;
}

let modelsRequest: Promise<ContentModel[]> | null = null;
/** Content models (cached for the editor session; refetched after a failure). */
export function loadModels() {
  modelsRequest ??= api('admin/models')
    .then((r) => r.data as ContentModel[])
    .catch((e) => {
      modelsRequest = null;
      throw e;
    });
  return modelsRequest;
}

/** Puck root render: the same outer structure the public site renders around a page. */
export function CanvasFrame({
  children,
  brand,
  font,
}: {
  children?: ReactNode;
  brand?: string;
  font?: string;
}) {
  const { theme, locale, site, nav } = useCanvas();
  const home = `/${theme}/${locale}`;
  return (
    <div className={`site ${theme}`} lang={locale === 'en' ? 'en' : 'zh-Hant'}>
      <SharedPart label="共用頁首 · 所有頁面相同">
        <SiteHeader
          site={site}
          homeHref={home}
          mediaUrl={adminMediaUrl}
          nav={<SiteNav links={nav} theme={theme} locale={locale} />}
        />
      </SharedPart>
      <main className={pageClassName({ brand, font })}>{children}</main>
      <SharedPart label="共用頁尾 · 所有頁面相同" bottom>
        <SiteFooter site={site} homeHref={home} mediaUrl={adminMediaUrl} />
      </SharedPart>
    </div>
  );
}

/**
 * The site-wide header or footer in the canvas: not editable here, outlined and labelled, with a
 * way to the 「頁首與頁尾」 screen (through the unsaved-changes guard). Styled in canvas-iframe.tsx.
 */
function SharedPart({
  label,
  bottom,
  children,
}: {
  label: string;
  bottom?: boolean;
  children: ReactNode;
}) {
  const { editLayout } = useCanvas();
  return (
    <div
      className={'silver-shared' + (bottom ? ' is-bottom' : '')}
      title="全站共用的區域，無法在頁面編輯器中修改"
    >
      <div className="silver-shared-badge">
        <span>{label}</span>
        {editLayout && (
          <button type="button" onClick={editLayout}>
            編輯頁首與頁尾 →
          </button>
        )}
      </div>
      <div className="silver-shared-body" inert>
        {children}
      </div>
    </div>
  );
}

/** Preview-only design switcher shown in the Puck header (never saved to the page). */
export const ThemeContext = createContext<{ theme: SiteTheme; setTheme: (t: SiteTheme) => void }>({
  theme: 'studio',
  setTheme: () => {},
});
export function ThemeSwitcher() {
  const { theme, setTheme } = useContext(ThemeContext);
  return (
    <label className="canvas-theme">
      <span>預覽外觀</span>
      <select value={theme} onChange={(e) => setTheme(e.target.value as SiteTheme)}>
        {themes.map((t) => (
          <option key={t.id} value={t.id}>
            {t.label}
          </option>
        ))}
      </select>
    </label>
  );
}
