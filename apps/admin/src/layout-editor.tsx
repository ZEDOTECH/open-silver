import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, LayoutTemplate, Menu } from 'lucide-react';
import type { Locale, SiteTheme } from '@silver/contracts';
import {
  SiteFooter,
  SiteHeader,
  SiteNav,
  themes,
  type NavLink,
  type SiteSettings,
} from '@silver/blocks';
// Loaded into the preview iframe only (see canvas-iframe.tsx), never into the admin document.
import siteCssUrl from '@silver/blocks/styles.css?url';
import { api, send } from './api';
import { AssetPicker } from './asset-picker';
import {
  adminMediaUrl,
  loadSiteDefaultTheme,
  rememberTheme,
  storedTheme,
  ThemeContext,
  ThemeSwitcher,
  useSiteFrame,
} from './canvas';
import { useRouter } from './router';
import { StatusPill, translationStatus } from './status';
import { confirmLeave, useUnsaved } from './unsaved';

type User = { role: string };
type Form = {
  slug: string;
  data: Record<string, any>;
  seo: Record<string, any>;
  page: unknown;
  expectedRevision: number;
};

/** The numbered areas of the preview, each edited by the form section with the same number. */
const AREAS = [
  { n: 1, label: 'Logo 與網站名稱', selector: '.site-header .wordmark' },
  { n: 2, label: '導覽選單', selector: '.site-header nav' },
  { n: 3, label: '頁尾資訊', selector: '.site-footer > div:not(.footer-bottom)' },
  { n: 4, label: '版權與頁尾標語', selector: '.site-footer .footer-bottom' },
  { n: 5, label: '外觀切換列', selector: '.demo-switch, .lp-hidden-switch' },
] as const;
const sectionId = (n: number) => `layout-section-${n}`;

/**
 * 「頁首與頁尾」: the site-wide header and footer (fields of the `site` singleton) with a live,
 * numbered preview. Saving and publishing use the same API and revision checks as the site
 * settings form; EDITOR sees it read-only (the API refuses their writes to the site settings).
 */
export function LayoutEditor({
  user,
  report,
  notify,
}: {
  user: User;
  report: (e: unknown) => void;
  notify: (s: string) => void;
}) {
  const { link } = useRouter();
  const readOnly = user.role === 'EDITOR';
  /** undefined while loading; null when the site settings entry does not exist yet. */
  const [entry, setEntry] = useState<any>(undefined);
  const [locale, setLocale] = useState<Locale>('zh-TW');
  const [form, setForm] = useState<Form | null>(null);
  const [baseline, setBaseline] = useState('');
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const [theme, setThemeState] = useState<SiteTheme>(storedTheme);
  const dirty = useUnsaved(form, baseline);
  // Published menu of this language (the menu itself is edited in 「導覽選單」).
  const { nav } = useSiteFrame(locale);
  const themeState = useMemo(
    () => ({
      theme,
      setTheme: (next: SiteTheme) => {
        rememberTheme(next);
        setThemeState(next);
      },
    }),
    [theme],
  );

  function open(next: any, l: Locale) {
    const t = next?.translations?.find((t: any) => t.locale === l);
    const other = next?.translations?.find((t: any) => t.locale !== l);
    const value: Form = {
      // A language not created yet reuses the other language's identifier.
      slug: t?.slug ?? other?.slug ?? 'company',
      data: t?.draft?.data ?? {},
      seo: t?.draft?.seo ?? {},
      page: t?.draft?.page ?? null,
      expectedRevision: t?.revision ?? 0,
    };
    setEntry(next);
    setForm(value);
    setBaseline(JSON.stringify(value));
  }
  const fetchEntry = (id: string) =>
    api(`admin/content/site/${encodeURIComponent(id)}`).then((r) => r.data);
  useEffect(() => {
    let live = true;
    api('admin/content/site?pageSize=1')
      .then(async (r) => {
        const first = r.data.find((e: any) => !e.archived) ?? r.data[0];
        const full = first ? await fetchEntry(first.id) : null;
        if (!live) return;
        if (full) open(full, 'zh-TW');
        else setEntry(null);
      })
      .catch((e) => {
        if (live) {
          setEntry(null);
          report(e);
        }
      });
    return () => {
      live = false;
    };
  }, []);

  const set = (key: string, value: unknown) =>
    setForm((old) => (old ? { ...old, data: { ...old.data, [key]: value } } : old));

  async function save(manageBusy = true) {
    if (!form || !entry) throw new Error('網站設定尚未載入');
    if (manageBusy) setBusy(true);
    try {
      const r = await api(
        `admin/content/site/${encodeURIComponent(entry.id)}`,
        send('PUT', { ...form, locale }),
      );
      open(await fetchEntry(entry.id), locale);
      return r.data as { entryId: string; revision: number };
    } finally {
      if (manageBusy) setBusy(false);
    }
  }
  async function saveDraft() {
    try {
      await save();
      notify('草稿已儲存；發布後才會更新網站。');
    } catch (e) {
      report(e);
    }
  }
  async function publish() {
    if (
      !window.confirm(
        `發布${locale === 'en' ? '英文' : '繁體中文'}版的頁首與頁尾？\n目前的修改會先儲存；發布後，所有前台頁面的頁首與頁尾都會立即更新。`,
      )
    )
      return;
    setBusy(true);
    try {
      const saved = await save(false);
      await api(
        `admin/entries/${encodeURIComponent(saved.entryId)}/publish`,
        send('POST', { locale, expectedRevision: saved.revision }),
      );
      open(await fetchEntry(saved.entryId), locale);
      // The published site settings decide the default preview design.
      void loadSiteDefaultTheme();
      notify('已發布，所有前台頁面的頁首與頁尾已更新');
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  function switchLocale(l: Locale) {
    if (l === locale || !entry) return;
    if (!confirmLeave()) return;
    setLocale(l);
    open(entry, l);
  }
  const pick = useCallback((n: number) => {
    setActive(n);
    document.getElementById(sectionId(n))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []);
  /** Hover/focus on a form section highlights its area in the preview. */
  const sectionProps = (n: number) => ({
    id: sectionId(n),
    className: 'layout-section' + (active === n ? ' is-active' : ''),
    onMouseEnter: () => setActive(n),
    onFocus: () => setActive(n),
  });

  const heading = (
    <div className="page-heading">
      <div>
        <div className="eyebrow">SHARED HEADER &amp; FOOTER</div>
        <h1>頁首與頁尾</h1>
        <p className="muted">
          頁首與頁尾是<strong>所有前台頁面共用</strong>的，修改一次就會套用到全站。
          頁面中間的內容每一頁都不同，請到左側「前台頁面」中的各頁面，以頁面編輯器修改。
        </p>
      </div>
      {!readOnly && (
        <a className="button secondary" {...link({ name: 'list', model: 'site' })}>
          其他網站設定（SEO、預設外觀…）
        </a>
      )}
    </div>
  );
  if (entry === undefined)
    return (
      <>
        {heading}
        <section className="panel">
          <p className="muted" style={{ padding: 24 }}>
            正在載入網站設定…
          </p>
        </section>
      </>
    );
  if (entry === null || !form)
    return (
      <>
        {heading}
        <section className="panel form-panel">
          <h2>尚未建立網站設定</h2>
          <p className="muted">
            頁首與頁尾的內容來自「網站設定」。
            {readOnly
              ? '請聯絡企業管理者先建立網站設定。'
              : '請先建立一筆網站設定，再回到這裡調整。'}
          </p>
          {!readOnly && (
            <a
              className="button"
              {...link({ name: 'entry', model: 'site', id: null, locale: 'zh-TW' })}
            >
              建立網站設定
            </a>
          )}
        </section>
      </>
    );

  const status = translationStatus(entry, locale);
  const translation = entry.translations?.find((t: any) => t.locale === locale);
  const site = form.data as SiteSettings;
  const field = (
    key: string,
    label: string,
    options: { hint?: ReactNode; placeholder?: string; required?: boolean; max?: number } = {},
  ) => (
    <div className="field">
      <label htmlFor={'layout-' + key}>
        {label}
        {options.required && <span className="required"> *</span>}
      </label>
      <input
        id={'layout-' + key}
        value={form.data[key] ?? ''}
        maxLength={options.max}
        placeholder={options.placeholder}
        onChange={(e) => set(key, e.target.value)}
      />
      {options.hint && <small className="field-hint">{options.hint}</small>}
    </div>
  );
  return (
    <ThemeContext.Provider value={themeState}>
      {heading}
      <ol className="layout-anatomy" aria-label="前台頁面的組成">
        <li>
          <b>頁首</b>
          <span>全站共用 · 在此編輯</span>
        </li>
        <li className="is-page">
          <b>頁面內容</b>
          <span>每頁不同 · 在頁面編輯器編輯</span>
        </li>
        <li>
          <b>頁尾</b>
          <span>全站共用 · 在此編輯</span>
        </li>
      </ol>
      {readOnly && (
        <div className="guide-callout">
          <LayoutTemplate size={20} />
          <p>
            <strong>僅供檢視。</strong>
            你的角色（企業編輯者）無法修改頁首與頁尾；如需調整，請聯絡企業管理者。導覽選單仍可在「導覽選單」編輯。
          </p>
        </div>
      )}
      <div className="layout-editor">
        <section className="panel layout-preview">
          <div className="layout-preview-bar">
            <div>
              <strong>即時預覽</strong>
              <span className="muted">
                {dirty ? '顯示尚未儲存的修改' : '與目前草稿相同'} · 點選編號可跳到對應欄位
              </span>
            </div>
            <ThemeSwitcher />
          </div>
          <SitePreview
            theme={theme}
            locale={locale}
            site={site}
            nav={nav}
            active={active}
            onPick={pick}
          />
          <ul className="layout-legend">
            {AREAS.map((area) => (
              <li key={area.n}>
                <button
                  type="button"
                  className={active === area.n ? 'is-active' : ''}
                  onClick={() => pick(area.n)}
                >
                  <span className="layout-num">{area.n}</span>
                  {area.label}
                </button>
              </li>
            ))}
          </ul>
        </section>
        <div className="layout-form">
          <section className="panel form-panel">
            <h3>發布設定</h3>
            <div className="publish-status">
              <StatusPill status={status ?? 'draft'} locale={locale} />
              {translation?.publishedAt && status !== 'draft' && (
                <span className="muted">
                  上次發布 {new Date(translation.publishedAt).toLocaleString('zh-TW')}
                </span>
              )}
            </div>
            <div className="publish-status other">
              <span className="muted">其他語言</span>
              {(['zh-TW', 'en'] as Locale[])
                .filter((l) => l !== locale)
                .map((l) => (
                  <StatusPill key={l} status={translationStatus(entry, l)} locale={l} />
                ))}
            </div>
            <p className="muted">
              修訂版本 {form.expectedRevision} · {locale}
              {dirty ? ' · 有未儲存的修改' : ''}
            </p>
            {!readOnly && (
              <>
                <p className="layout-publish-note">
                  儲存草稿不會影響網站；按「發布」後，<strong>所有前台頁面</strong>
                  的頁首與頁尾會同時更新。
                </p>
                <button className="button full" disabled={busy} onClick={publish}>
                  發布到所有頁面 <ArrowUpRight size={16} />
                </button>
                <button className="button secondary full" disabled={busy} onClick={saveDraft}>
                  儲存草稿
                </button>
              </>
            )}
          </section>
          <fieldset className="panel form-panel layout-fields" disabled={busy || readOnly}>
            <div className="tabs">
              {(['zh-TW', 'en'] as Locale[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  className={locale === l ? 'selected' : ''}
                  onClick={() => switchLocale(l)}
                >
                  {l === 'zh-TW' ? '繁體中文' : 'English'}
                </button>
              ))}
            </div>
            <div className="layout-group-title">頁首</div>
            <section {...sectionProps(1)}>
              <h3>
                <span className="layout-num">1</span>Logo 與網站名稱
              </h3>
              <p className="muted">顯示在每一頁的左上角，頁尾也會使用相同的 Logo 與名稱。</p>
              <div className="field">
                <label>網站標誌圖片</label>
                <AssetPicker value={form.data.logo ?? ''} onChange={(id) => set('logo', id)} />
                <small className="field-hint">留空時使用以網站名稱第一個字產生的內建標誌。</small>
              </div>
              {field('title', '網站名稱（企業名稱）', { required: true })}
            </section>
            <section {...sectionProps(2)}>
              <h3>
                <span className="layout-num">2</span>導覽選單
              </h3>
              <p className="muted">
                選單項目、連結與順序在「導覽選單」統一管理，這裡只顯示目前已發布的選單。
              </p>
              {nav.length ? (
                <ol className="layout-nav-list">
                  {nav.map((item: NavLink) => (
                    <li key={item.id}>
                      <span>{item.title}</span>
                      <code>{item.url}</code>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="muted">此語言尚無已發布的選單項目。</p>
              )}
              <a className="button secondary" {...link({ name: 'screen', screen: 'navigation' })}>
                <Menu size={16} /> 前往導覽選單編輯選單項目
              </a>
            </section>
            <div className="layout-group-title">頁尾</div>
            <section {...sectionProps(3)}>
              <h3>
                <span className="layout-num">3</span>頁尾資訊
              </h3>
              {field('tagline', '品牌標語', { placeholder: '例如：讓好的想法，成為日常。' })}
              {field('email', '聯絡信箱', { placeholder: 'hello@example.com' })}
              {field('address', '公司地址')}
            </section>
            <section {...sectionProps(4)}>
              <h3>
                <span className="layout-num">4</span>版權與頁尾標語
              </h3>
              {field('copyright', '版權文字', {
                max: 200,
                placeholder: `© {year} ${site.title || '網站名稱'}. ALL RIGHTS RESERVED.`,
                hint: (
                  <>
                    <code>{'{year}'}</code> 會自動換成當年年份；留空使用預設文字。
                  </>
                ),
              })}
              {field('footer_note', '頁尾標語', {
                max: 200,
                placeholder: 'DESIGNED TO KEEP EVOLVING.',
                hint: '顯示在頁尾右下角；留空使用預設文字。',
              })}
            </section>
            <div className="layout-group-title">外觀切換列</div>
            <section {...sectionProps(5)}>
              <h3>
                <span className="layout-num">5</span>外觀切換列
              </h3>
              <p className="muted">
                前台底部讓訪客切換四種外觀的浮動列；正式上線的網站通常會關閉。
              </p>
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={form.data.show_theme_switcher !== false}
                  onChange={(e) => set('show_theme_switcher', e.target.checked)}
                />
                顯示外觀切換列
              </label>
              {field('theme_switcher_label', '切換列文字', {
                max: 200,
                placeholder: 'DEMO / SAME CONTENT, DIFFERENT DESIGN',
                hint: '留空使用預設文字。',
              })}
            </section>
          </fieldset>
          {!readOnly && (
            <p className="layout-more">
              <a className="text-link" {...link({ name: 'list', model: 'site' })}>
                其他網站設定（SEO、預設外觀…） →
              </a>
            </p>
          )}
        </div>
      </div>
    </ThemeContext.Provider>
  );
}

/** Styles only used inside the preview iframe (on top of the public site stylesheet). */
const PREVIEW_CSS = `
html,body{background:#f8f8f2}
.site{min-height:0}
.site .demo-switch{position:static;transform:none;margin:18px auto 26px;width:max-content;max-width:calc(100% - 24px)}
.layout-preview-root{position:relative}
.lp-placeholder{margin:28px 6%;padding:52px 24px;border:2px dashed #9aa89a;border-radius:10px;text-align:center;color:#5e6e5e;background:#ffffff99;display:grid;gap:4px;font:15px/1.6 Arial,'Noto Sans TC',sans-serif}
.lp-placeholder strong{font-size:17px;color:#33463a}
.lp-hidden-switch{margin:18px auto 26px;width:max-content;max-width:calc(100% - 24px);padding:8px 16px;border:1px dashed #b8c2b5;border-radius:30px;font:12px/1.5 Arial,'Noto Sans TC',sans-serif;color:#6f7d6f;background:#fff}
.lp-markers{position:absolute;inset:0;pointer-events:none}
.lp-box{position:absolute;border:2px dashed #d4632b99;border-radius:8px;transition:background .15s,border-color .15s}
.lp-box.is-active{border:2px solid #d4632b;background:#d4632b14}
.lp-num{position:absolute;top:-12px;left:-12px;width:26px;height:26px;border-radius:50%;border:2px solid #fff;background:#d4632b;color:#fff;font:700 13px/22px Arial,sans-serif;text-align:center;padding:0;cursor:pointer;pointer-events:auto;box-shadow:0 2px 8px #0003}
.lp-num:hover,.lp-box.is-active .lp-num{background:#a9471a}
`;

/**
 * The public header, a placeholder for page content, the public footer and the design switcher
 * bar, rendered with the site stylesheet in an isolated iframe so neither side's styles leak.
 */
function SitePreview({
  theme,
  locale,
  site,
  nav,
  active,
  onPick,
}: {
  theme: SiteTheme;
  locale: string;
  site: SiteSettings;
  nav: NavLink[];
  active: number | null;
  onPick: (n: number) => void;
}) {
  const [doc, setDoc] = useState<Document | null>(null);
  const [height, setHeight] = useState(520);
  function setup(iframe: HTMLIFrameElement) {
    const d = iframe.contentDocument;
    if (!d || d.getElementById('silver-site-css')) return;
    const css = d.createElement('link');
    css.id = 'silver-site-css';
    css.rel = 'stylesheet';
    css.href = new URL(siteCssUrl, window.location.href).href;
    const root = d.documentElement;
    root.style.visibility = 'hidden';
    const reveal = () => root.style.removeProperty('visibility');
    css.addEventListener('load', reveal, { once: true });
    css.addEventListener('error', reveal, { once: true });
    d.head.appendChild(css);
    const style = d.createElement('style');
    style.textContent = PREVIEW_CSS;
    d.head.appendChild(style);
    // The preview is not a browser: links and forms stay put.
    d.addEventListener(
      'click',
      (event) => {
        if ((event.target as Element | null)?.closest?.('a[href]')) event.preventDefault();
      },
      true,
    );
    setDoc(d);
  }
  return (
    <>
      <iframe
        className="layout-preview-frame"
        title="頁首與頁尾預覽"
        srcDoc="<!DOCTYPE html><html><head><meta charset='utf-8'></head><body></body></html>"
        style={{ height }}
        onLoad={(event) => setup(event.currentTarget)}
      />
      {doc &&
        createPortal(
          <PreviewContent
            theme={theme}
            locale={locale}
            site={site}
            nav={nav}
            active={active}
            onPick={onPick}
            onHeight={setHeight}
          />,
          doc.body,
        )}
    </>
  );
}

function PreviewContent({
  theme,
  locale,
  site,
  nav,
  active,
  onPick,
  onHeight,
}: {
  theme: SiteTheme;
  locale: string;
  site: SiteSettings;
  nav: NavLink[];
  active: number | null;
  onPick: (n: number) => void;
  onHeight: (height: number) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [boxes, setBoxes] = useState<
    { n: number; label: string; top: number; left: number; width: number; height: number }[]
  >([]);
  const home = `/${theme}/${locale}`;
  const english = locale === 'en';
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = () => {
      const base = root.getBoundingClientRect();
      onHeight(Math.ceil(base.height));
      const next = AREAS.flatMap((area) => {
        const rects = Array.from(root.querySelectorAll(area.selector)).map((el) =>
          el.getBoundingClientRect(),
        );
        if (!rects.length) return [];
        const pad = 6;
        const top = Math.min(...rects.map((r) => r.top)) - base.top - pad;
        const left = Math.min(...rects.map((r) => r.left)) - base.left - pad;
        const bottom = Math.max(...rects.map((r) => r.bottom)) - base.top + pad;
        const right = Math.max(...rects.map((r) => r.right)) - base.left + pad;
        const clampedLeft = Math.max(14, left);
        const clampedTop = Math.max(14, top);
        return [
          {
            n: area.n,
            label: area.label,
            top: clampedTop,
            left: clampedLeft,
            width: Math.max(0, Math.min(base.width - 4, right) - clampedLeft),
            height: Math.max(0, bottom - clampedTop),
          },
        ];
      });
      setBoxes((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    };
    measure();
    // Observe with the iframe's own ResizeObserver: it follows the iframe document's rendering.
    const Observer = root.ownerDocument.defaultView?.ResizeObserver ?? ResizeObserver;
    const observer = new Observer(measure);
    observer.observe(root);
    for (const area of AREAS)
      root.querySelectorAll(area.selector).forEach((el) => observer.observe(el));
    // Logo images and web fonts change the layout after the first paint.
    root.addEventListener('load', measure, true);
    root.ownerDocument.fonts?.ready.then(measure).catch(() => {});
    return () => {
      observer.disconnect();
      root.removeEventListener('load', measure, true);
    };
  }, [theme, locale, site, nav]);
  return (
    <div className="layout-preview-root" ref={rootRef}>
      <div className={`site ${theme}`} lang={english ? 'en' : 'zh-Hant'}>
        <SiteHeader
          site={site}
          homeHref={home}
          mediaUrl={adminMediaUrl}
          nav={<SiteNav links={nav} theme={theme} locale={locale} />}
        />
        <main className="lp-placeholder">
          <strong>各頁面內容</strong>
          <span>每一頁不同，在頁面編輯器編輯</span>
        </main>
        <SiteFooter site={site} homeHref={home} mediaUrl={adminMediaUrl} />
        {site.show_theme_switcher !== false ? (
          <nav className="demo-switch" aria-label="示範外觀">
            <span>{site.theme_switcher_label || 'DEMO / SAME CONTENT, DIFFERENT DESIGN'}</span>
            {themes.map((item) => (
              <a key={item.id} className={theme === item.id ? 'current' : ''} href={`/${item.id}`}>
                <i className="theme-swatch" style={{ background: item.color }} aria-hidden="true" />
                {item.label}
              </a>
            ))}
          </nav>
        ) : (
          <div className="lp-hidden-switch">外觀切換列目前隱藏（前台不顯示）</div>
        )}
      </div>
      <div className="lp-markers">
        {boxes.map((box) => (
          <div
            key={box.n}
            className={'lp-box' + (active === box.n ? ' is-active' : '')}
            style={{ top: box.top, left: box.left, width: box.width, height: box.height }}
          >
            <button
              type="button"
              className="lp-num"
              title={`${box.n}. ${box.label}`}
              aria-label={`${box.n}. ${box.label}：跳到對應欄位`}
              onClick={() => onPick(box.n)}
            >
              {box.n}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
