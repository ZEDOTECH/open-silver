import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  LayoutDashboard,
  FileText,
  Boxes,
  Image,
  Settings,
  Users,
  Inbox,
  ArrowUpRight,
  Plus,
  Search,
  LogOut,
  Layers,
  ChevronRight,
  Check,
  ArrowUp,
  ArrowDown,
  Globe,
  Menu,
  X,
  LayoutTemplate,
} from 'lucide-react';
import {
  ADMIN_SCREENS,
  adminRouteAllowed,
  adminRouteModel,
  type AdminRoute,
  type AdminScreen,
  type ContentModel,
  type FieldDefinition,
  type Locale,
} from '@silver/contracts';
import { API, api, send, setCsrf, allAdminContent } from './api';
import { WebsiteStructure } from './website-structure';
import { LayoutEditor } from './layout-editor';
import { FrontendPagesNav, Nav, pagesChanged } from './sidebar-nav';
import { NavigationManager } from './navigation-manager';
import { MediaManager } from './media-manager';
import { Account } from './account';
import { confirmLeave, useUnsaved } from './unsaved';
import { Pagination } from './pagination';
import { AssetPicker } from './asset-picker';
import { PageEditor } from './editor';
import { loadSiteDefaultTheme, storedTheme } from './canvas';
import { openPreview, StatusPill, translationStatus, ViewOnSite, liveUrl } from './status';
import './style.css';
import { RichInput } from './rich-input';
import { RouterProvider, routeHref, useRouter } from './router';
import { AdminBrand } from './brand';
type User = { id: string; name: string; role: string; email: string };
function App() {
  const [user, setUser] = useState<User | null>(null),
    [ready, setReady] = useState(false),
    [models, setModels] = useState<ContentModel[]>([]),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [mobile, setMobile] = useState(false),
    [health, setHealth] = useState('正在檢查連線'),
    // Bumped when the sidebar's 內容模型 is clicked while already open, to return to its grid.
    [modelsReset, setModelsReset] = useState(0);
  const { route, navigate, link } = useRouter();
  // Message to show once the next route is on screen (e.g. why a page was not opened).
  const flash = useRef('');
  const pathKey = routeHref(route).split('?')[0];
  useEffect(() => {
    setError(flash.current);
    flash.current = '';
    setMobile(false);
  }, [pathKey]);
  const allowed = !user || adminRouteAllowed(route, user.role);
  useEffect(() => {
    if (allowed) return;
    flash.current = '你的帳號沒有開啟此頁面的權限，已返回工作概覽。';
    navigate({ name: 'screen', screen: 'dashboard' }, { replace: true, guard: false });
  }, [allowed]);
  useEffect(() => {
    const check = () =>
      api('health')
        .then(() => setHealth('系統運作正常'))
        .catch(() => setHealth('服務連線異常'));
    void check();
    const timer = setInterval(check, 30000);
    return () => clearInterval(timer);
  }, []);
  async function refresh() {
    const r = await api('admin/models');
    setModels(r.data);
  }
  useEffect(() => {
    Promise.all([
      api('admin/me')
        .then((r) => {
          setUser(r.data);
          setCsrf(r.data.csrf);
          return refresh();
        })
        .catch(() => {}),
      // Preview and "view on site" links default to the site's design (see storedTheme).
      loadSiteDefaultTheme(),
    ]).finally(() => setReady(true));
  }, []);
  function report(e: unknown) {
    setError((e as Error).message);
  }
  function notify(s: string) {
    setNotice(s);
    setTimeout(() => setNotice(''), 4500);
  }
  if (!ready)
    return (
      <div className="loading">
        <AdminBrand /> <span>正在開啟工作室…</span>
      </div>
    );
  // The URL is left alone while signed out, so signing in returns to the requested page.
  if (!user)
    return (
      <Login
        onLogin={async (u) => {
          setUser(u);
          await refresh();
        }}
      />
    );
  /** Open a screen or a content model's list (or one of its entries). */
  const select = (s: string, id?: string) => {
    navigate(
      (ADMIN_SCREENS as readonly string[]).includes(s)
        ? { name: 'screen', screen: s as AdminScreen }
        : id
          ? { name: 'entry', model: s, id, locale: 'zh-TW' }
          : { name: 'list', model: s },
    );
  };
  // Until the fallback effect above runs, a forbidden route renders the dashboard.
  const shown: AdminRoute = allowed ? route : { name: 'screen', screen: 'dashboard' };
  const screen = shown.name === 'screen' ? shown.screen : null;
  const modelKey = adminRouteModel(shown);
  const model = models.find((m) => m.key === modelKey);
  const go = (s: AdminScreen) => link({ name: 'screen', screen: s });
  const modelsLink = go('models');
  const titles: Record<string, string> = {
    dashboard: '工作概覽',
    models: '內容模型',
    media: '媒體資料庫',
    users: '團隊與權限',
    inquiries: '聯絡詢問',
    audit: '操作紀錄',
    structure: '所有頁面與網址',
    layout: '頁首與頁尾',
    navigation: '導覽選單',
    account: '我的帳號',
  };
  return (
    <div className="app-shell">
      <aside className={'sidebar ' + (mobile ? 'is-open' : '')}>
        <a className="brand" aria-label="Silver，返回工作概覽" {...go('dashboard')}>
          <AdminBrand />
        </a>
        <div className="workspace">
          <div className="workspace-symbol">S</div>
          <div>
            <strong>企業內容工作室</strong>
            <small>獨立網站 · Workspace</small>
          </div>
          <span className="online" />
        </div>
        <div className="nav-caption">工作空間</div>
        <Nav icon={LayoutDashboard} active={screen === 'dashboard'} {...go('dashboard')}>
          工作概覽
        </Nav>
        <Nav icon={Image} active={screen === 'media'} {...go('media')}>
          媒體資料庫
        </Nav>
        <FrontendPagesNav />
        <div className="nav-caption spaced">
          內容管理{' '}
          <span>
            {models.filter((m) => !['pages', 'site', 'navigation'].includes(m.key)).length}
          </span>
        </div>
        {models
          .filter((m) => !['pages', 'site', 'navigation'].includes(m.key))
          .map((m) => (
            <Nav
              key={m.key}
              icon={Boxes}
              active={modelKey === m.key}
              {...link({ name: 'list', model: m.key })}
            >
              {m.name}
            </Nav>
          ))}
        <div className="nav-caption spaced">網站與團隊</div>
        {user.role !== 'EDITOR' && (
          <>
            <Nav icon={Inbox} active={screen === 'inquiries'} {...go('inquiries')}>
              聯絡詢問
            </Nav>
            <Nav
              icon={Settings}
              active={modelKey === 'site'}
              {...link({ name: 'list', model: 'site' })}
            >
              網站設定
            </Nav>
            <Nav icon={Users} active={screen === 'users'} {...go('users')}>
              團隊與權限
            </Nav>
          </>
        )}
        <Nav icon={Users} active={screen === 'account'} {...go('account')}>
          我的帳號
        </Nav>
        {user.role === 'BUILDER' && (
          <>
            <Nav
              icon={Layers}
              active={screen === 'models'}
              href={modelsLink.href}
              onClick={(e) => {
                // Plain click on the open models screen: ask about unsaved edits, then show the grid.
                if (
                  screen === 'models' &&
                  e.button === 0 &&
                  !e.metaKey &&
                  !e.ctrlKey &&
                  !e.shiftKey &&
                  !e.altKey
                ) {
                  if (!confirmLeave()) {
                    e.preventDefault();
                    return;
                  }
                  setModelsReset((n) => n + 1);
                }
                modelsLink.onClick(e);
              }}
            >
              內容模型
            </Nav>
            <Nav icon={FileText} active={screen === 'audit'} {...go('audit')}>
              操作紀錄
            </Nav>
          </>
        )}
        <div className="sidebar-footer">
          <div className="avatar">{user.name.slice(0, 1)}</div>
          <div>
            <strong>{user.name}</strong>
            <small>
              {
                ({ BUILDER: '建置人員', ADMIN: '企業管理者', EDITOR: '企業編輯者' } as any)[
                  user.role
                ]
              }
            </small>
          </div>
          <button
            className="icon-button"
            aria-label="登出"
            onClick={async () => {
              if (!confirmLeave()) return;
              try {
                await api('admin/logout', send('POST'));
                // The next person to sign in starts from the overview.
                navigate({ name: 'screen', screen: 'dashboard' }, { replace: true, guard: false });
                setUser(null);
                setCsrf('');
              } catch (e) {
                report(e);
              }
            }}
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <button
            className="icon-button mobile-toggle"
            aria-label="開啟選單"
            onClick={() => setMobile(!mobile)}
          >
            <Menu />
          </button>
          <div className="breadcrumb">
            {screen === 'layout' ||
            screen === 'navigation' ||
            screen === 'structure' ||
            modelKey === 'pages'
              ? '前台頁面'
              : '工作空間'}{' '}
            <ChevronRight size={13} />{' '}
            <strong>{model?.name ?? (screen ? titles[screen] : '找不到頁面')}</strong>
          </div>
          <div className="top-actions">
            <span className="status-dot" />
            {health}
            <a
              className="text-link"
              target="_blank"
              rel="noreferrer"
              href={import.meta.env.VITE_WEB_URL ?? 'http://localhost:3000'}
            >
              檢視網站 <ArrowUpRight size={15} />
            </a>
          </div>
        </header>
        <div className="content-area">
          {error && (
            <div className="alert" role="alert">
              {error}
              <button onClick={() => setError('')} aria-label="關閉錯誤">
                <X size={16} />
              </button>
            </div>
          )}
          {notice && (
            <div className="toast" role="status">
              <Check size={16} />
              {notice}
            </div>
          )}
          {screen === 'dashboard' ? (
            <Dashboard models={models} user={user} select={select} report={report} />
          ) : screen === 'structure' ? (
            <WebsiteStructure select={select} report={report} />
          ) : screen === 'layout' ? (
            <LayoutEditor user={user} report={report} notify={notify} />
          ) : screen === 'navigation' ? (
            <NavigationManager report={report} notify={notify} />
          ) : screen === 'account' ? (
            <Account user={user} report={report} notify={notify} />
          ) : screen === 'models' ? (
            <Models
              key={modelsReset}
              models={models}
              refresh={refresh}
              report={report}
              notify={notify}
            />
          ) : screen === 'media' ? (
            <MediaManager report={report} notify={notify} />
          ) : screen === 'users' ? (
            <Team user={user} report={report} notify={notify} />
          ) : screen === 'inquiries' ? (
            <Inquiries report={report} />
          ) : screen === 'audit' ? (
            <Audit report={report} />
          ) : model && (shown.name === 'list' || shown.name === 'entry') ? (
            <Contents
              key={model.key}
              route={shown}
              model={model}
              models={models}
              report={report}
              notify={notify}
            />
          ) : (
            <NotFound
              title={modelKey ? '找不到此內容類型' : '找不到這個頁面'}
              text={
                modelKey
                  ? `內容模型「${modelKey}」不存在或已被移除。`
                  : '網址可能有誤，或頁面已經移動。'
              }
            />
          )}
        </div>
        <footer className="app-footer">
          SILVER CONTENT PLATFORM <span>內容自在管理，設計自由發生。</span>
        </footer>
      </main>
    </div>
  );
}
/** Fallback for unknown addresses, models and entries. */
function NotFound({ title, text, back }: { title: string; text: string; back?: AdminRoute }) {
  const { link } = useRouter();
  const target = back ?? { name: 'screen', screen: 'dashboard' };
  return (
    <section className="panel">
      <Empty title={title} text={text} />
      <p style={{ textAlign: 'center', paddingBottom: 24 }}>
        <a className="text-link" {...link(target)}>
          {back ? '← 返回列表' : '← 返回工作概覽'}
        </a>
      </p>
    </section>
  );
}
function Login({ onLogin }: { onLogin: (u: User) => Promise<void> }) {
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <div className="login">
      <section className="login-story">
        <div className="brand">
          <AdminBrand />
        </div>
        <small>YOUR CONTENT. YOUR POSSIBILITIES.</small>
        <h1>
          內容有序，
          <br />
          創意自由。
        </h1>
        <p>
          讓企業資料成為穩固的基礎，
          <br />
          讓每一次設計，都能重新出發。
        </p>
        <div className="orbit-art">
          <i />
          <i />
          <i />
        </div>
        <span className="login-foot">企業內容工作室 / EST. 2026</span>
      </section>
      <section className="login-form">
        <div>
          <div className="login-mobile-brand">
            <AdminBrand />
          </div>
          <div className="eyebrow">WELCOME BACK</div>
          <h2>登入你的工作空間</h2>
          <p className="muted">管理內容，開始下一個好想法。</p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError('');
              try {
                const r = await api('admin/login', send('POST', { email, password }));
                setCsrf(r.data.csrf);
                await onLogin(r.data);
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              電子信箱
              <input
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
              />
            </label>
            <label>
              密碼
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button className="button full" disabled={busy}>
              {busy ? '登入中…' : '進入工作空間'} <ArrowUpRight size={17} />
            </button>
          </form>
          <small className="muted">請使用建置人員提供的企業帳號。</small>
        </div>
      </section>
    </div>
  );
}
function Heading({ eyebrow, title, description, children }: any) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p className="muted">{description}</p>
      </div>
      <div>{children}</div>
    </div>
  );
}
function Dashboard({ models, user, select, report }: any) {
  const [entries, setEntries] = useState<any[]>([]),
    [media, setMedia] = useState(0),
    [stats, setStats] = useState({ total: 0, published: 0, drafts: 0 });
  useEffect(() => {
    api('admin/dashboard')
      .then((r) => {
        setEntries(r.data.recent);
        setMedia(r.data.media);
        setStats(r.data);
      })
      .catch(report);
  }, [models]);
  const active = entries.filter((e) => !e.archived),
    published = active.filter((e) => e.translations.some((t: any) => t.published)),
    drafts = active.filter((e) =>
      e.translations.some(
        (t: any) => !t.published || JSON.stringify(t.draft) !== JSON.stringify(t.published),
      ),
    );
  return (
    <>
      <Heading
        eyebrow="WORKSPACE OVERVIEW"
        title={`${user.name}，歡迎回來。`}
        description="從這裡掌握網站內容，讓每個好想法準備上線。"
      >
        <button className="button" onClick={() => select('pages')}>
          <Plus size={17} />
          建立網站內容
        </button>
      </Heading>
      <section className="welcome-banner">
        <div>
          <span className="pill light">你的內容，更多可能</span>
          <h2>
            專注內容。
            <br />
            讓設計自由發生。
          </h2>
          <p>
            一個工作空間，連結品牌的每一種樣貌。
            <br />
            更新資料，即可為你的網站注入新想法。
          </p>
          <button onClick={() => select('pages')}>
            開始管理頁面 <ArrowUpRight size={17} />
          </button>
        </div>
        <div className="banner-art" aria-hidden="true">
          <div className="art-grid" />
          <div className="art-panel back">
            <span>BRAND / 02</span>
            <i />
            <i />
            <i />
          </div>
          <div className="art-panel front">
            <span>CONTENT / 01</span>
            <div className="art-circle" />
            <b />
            <b />
            <b />
            <div className="art-bottom">
              Built to evolve. <ArrowUpRight />
            </div>
          </div>
          <span className="art-label">ONE SOURCE. ENDLESS EXPRESSIONS.</span>
        </div>
      </section>
      <section className="stats">
        {[
          [FileText, '內容總數', stats.total, '所有語言共用的內容項目'],
          [Globe, '已發布內容', stats.published, '正在與世界分享'],
          [Layers, '待整理草稿', stats.drafts, '讓好想法再更完整'],
          [Image, '媒體素材', media, '品牌的每一個細節'],
        ].map(([Icon, label, note, sub]: any) => (
          <div className="stat" key={label}>
            <div>
              <span>{label}</span>
              <Icon size={18} />
            </div>
            <strong>
              {note}
              <small>項</small>
            </strong>
            <p>{sub}</p>
          </div>
        ))}
      </section>
      <div className="dashboard-bottom">
        <section className="panel">
          <div className="panel-heading">
            <h2>最近建立的內容</h2>
            <button className="text-link" onClick={() => select('pages')}>
              管理內容 <ArrowUpRight size={15} />
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>內容名稱</th>
                  <th>類型</th>
                  <th>狀態</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {[...active]
                  .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                  .slice(0, 5)
                  .map((e) => (
                    <tr key={e.id} onClick={() => select(e.model.key)}>
                      <td>
                        <span className="table-icon">
                          <FileText size={16} />
                        </span>
                        {e.translations[0]?.draft.data.title ?? e.translations[0]?.slug ?? '未命名'}
                      </td>
                      <td>{e.model.name}</td>
                      <td>
                        <span
                          className={
                            'pill ' +
                            (e.translations.some((t: any) => t.published) ? 'green' : 'amber')
                          }
                        >
                          {e.translations.some((t: any) => t.published) ? '已發布' : '草稿'}
                        </span>
                      </td>
                      <td>
                        <ChevronRight size={15} />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {!active.length && (
              <Empty title="從第一筆內容開始" text="建立頁面或產品，讓品牌故事在這裡展開。" />
            )}
          </div>
        </section>
        <section className="panel quick-panel">
          <div className="eyebrow">MAKE IT YOURS</div>
          <h2>
            下一步，
            <br />
            讓品牌更完整。
          </h2>
          <p className="muted">用清楚的內容，建立一致的品牌體驗。</p>
          {[
            ['media', '整理品牌素材', '圖片、文件與品牌資產'],
            ['products', '更新產品資訊', '讓每個產品被好好看見'],
            ['navigation', '調整網站導覽', '讓訪客更容易找到方向'],
          ].map(([key, title, desc]) => (
            <button className="quick-link" key={key} onClick={() => select(key)}>
              <div>
                <strong>{title}</strong>
                <small>{desc}</small>
              </div>
              <ArrowUpRight size={17} />
            </button>
          ))}
        </section>
      </div>
    </>
  );
}
function Empty({ title, text }: any) {
  return (
    <div className="empty">
      <Layers size={30} />
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}
type ListRoute = Extract<AdminRoute, { name: 'list' }>;
type EntryRoute = Extract<AdminRoute, { name: 'entry' }>;
/**
 * Entry list and entry form of one model. Which one is shown, the open entry, its language and
 * the page editor all follow the URL (`route`); list search/page/archive view live in the URL too.
 */
function Contents({
  model,
  models,
  report,
  notify,
  route,
}: {
  model: any;
  models: ContentModel[];
  report: (e: unknown) => void;
  notify: (s: string) => void;
  route: ListRoute | EntryRoute;
}) {
  const { navigate, link } = useRouter();
  const [entries, setEntries] = useState<any[]>([]),
    [current, setCurrent] = useState<any>(null),
    [locale, setLocale] = useState<Locale>(route.name === 'entry' ? route.locale : 'zh-TW'),
    [total, setTotal] = useState(0),
    [baseline, setBaseline] = useState(''),
    [history, setHistory] = useState<any[] | null>(null),
    [form, setForm] = useState<any>(null),
    [missing, setMissing] = useState(''),
    [busy, setBusy] = useState(false),
    [media, setMedia] = useState<any[]>([]),
    [relations, setRelations] = useState<Record<string, any[]>>({});
  const dirty = useUnsaved(form, baseline);
  const entryRoute = route.name === 'entry' ? route : null;
  // The list keeps its search/page while an entry is open, so "back to list" returns to it.
  const lastList = useRef<ListRoute>({ name: 'list', model: model.key });
  if (route.name === 'list') lastList.current = route;
  const listRoute = lastList.current;
  const search = listRoute.search ?? '',
    pageNumber = listRoute.page ?? 1,
    showArchived = !!listRoute.archived;
  const changeList = (patch: Partial<ListRoute>, replace = false) =>
    navigate({ ...listRoute, ...patch }, { replace });
  /** Entry and language whose form is loaded (null while none). */
  const loaded = useRef<{ id: string | null; locale: Locale } | null>(null);
  async function load() {
    const r = await api(
      `admin/content/${model.key}?page=${pageNumber}&search=${encodeURIComponent(search)}&archived=${showArchived}`,
    );
    setEntries(r.data);
    setTotal(r.meta.total);
    // Keep the sidebar's page list in step (titles, order, new and archived pages).
    if (model.key === 'pages') pagesChanged();
    if (!r.data.length && pageNumber > 1 && !entryRoute) changeList({ page: pageNumber - 1 }, true);
    return r.data;
  }
  async function movePage(id: string, direction: number) {
    const active = await allAdminContent('pages');
    const index = active.findIndex((entry) => entry.id === id);
    const target = index + direction;
    if (busy || index < 0 || target < 0 || target >= active.length) return;
    const expectedIds = active.map((entry) => entry.id);
    const ids = [...expectedIds];
    [ids[index], ids[target]] = [ids[target], ids[index]];
    setBusy(true);
    try {
      await api('admin/pages/order', send('POST', { ids, expectedIds }));
      await load();
      notify('頁面排序已儲存');
    } catch (error) {
      report(error);
      await load().catch(report);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    load().catch(report);
  }, [model, pageNumber, search, showArchived]);
  // Follow the URL: open the requested entry/language, or go back to the list.
  const entryId = entryRoute ? entryRoute.id : undefined,
    entryLocale = entryRoute?.locale;
  useEffect(() => {
    if (!entryRoute) {
      loaded.current = null;
      setForm(null);
      setBaseline(''); // no form, nothing unsaved
      setCurrent(null);
      setHistory(null);
      setMissing('');
      return;
    }
    const want = { id: entryRoute.id, locale: entryRoute.locale };
    const have = loaded.current;
    if (have && have.id === want.id && have.locale === want.locale) return;
    setMissing('');
    // Same entry in another language (or a new entry): no request needed.
    if (have && have.id === want.id) return open(current, want.locale);
    if (want.id === null) return open(null, want.locale);
    let cancelled = false;
    loaded.current = null;
    setForm(null);
    setBaseline('');
    setCurrent(null);
    api(`admin/content/${model.key}/${encodeURIComponent(want.id)}`)
      .then((r) => {
        if (!cancelled) open(r.data, want.locale);
      })
      .catch((e) => {
        if (!cancelled) setMissing((e as Error).message);
      });
    return () => {
      cancelled = true;
    };
  }, [entryId, entryLocale]);
  useEffect(() => {
    api('admin/media?pageSize=100')
      .then((r) => setMedia(r.data))
      .catch(report);
    for (const f of model.fields)
      if (f.type === 'relation')
        allAdminContent(f.target)
          .then((rows) => setRelations((old) => ({ ...old, [f.target]: rows })))
          .catch(report);
  }, [model]);
  /** Show an entry (null: a new one) in a language; only called for the entry in the URL. */
  function open(entry: any, l: Locale = locale) {
    const t = entry?.translations?.find((t: any) => t.locale === l);
    loaded.current = { id: entry?.id ?? null, locale: l };
    setCurrent(entry ?? { id: null });
    setLocale(l);
    const next = {
      slug: t?.slug ?? '',
      data: t?.draft.data ?? {},
      seo: t?.draft.seo ?? {},
      page: t?.draft.page ?? null,
      expectedRevision: t?.revision ?? 0,
    };
    setForm(next);
    setBaseline(JSON.stringify(next));
    setHistory(null);
  }
  async function save(page = form.page, manageBusy = true) {
    if (manageBusy) setBusy(true);
    try {
      const r = await api(
        'admin/content/' + model.key + (current.id ? '/' + current.id : ''),
        send(current.id ? 'PUT' : 'POST', { ...form, page, locale }),
      );
      await load();
      const entry = (await api(`admin/content/${model.key}/${r.data.entryId}`)).data;
      setCurrent(entry);
      if (!current.id) {
        // A new entry got its ID: give it its own URL (the user stays on the same form).
        loaded.current = { id: entry.id, locale };
        navigate(
          { name: 'entry', model: model.key, id: entry.id, locale, editor: entryRoute?.editor },
          { replace: true, guard: false },
        );
      }
      const next = {
        slug: r.data.slug,
        data: r.data.draft.data,
        seo: r.data.draft.seo ?? {},
        page: r.data.draft.page ?? null,
        expectedRevision: r.data.revision,
      };
      setForm(next);
      setBaseline(JSON.stringify(next));
      notify('草稿已儲存');
      return r.data;
    } finally {
      if (manageBusy) setBusy(false);
    }
  }
  /** Save (unless unpublishing) and change the publication of this locale; throws on failure. */
  async function changePublication(unpublish = false, page = form.page) {
    setBusy(true);
    try {
      let revision = form.expectedRevision,
        id = current.id;
      if (!unpublish) {
        const result = await save(page, false);
        revision = result.revision;
        id = result.entryId;
      }
      await api(
        `admin/entries/${id}/${unpublish ? 'unpublish' : 'publish'}`,
        send('POST', { locale, expectedRevision: revision }),
      );
      await load();
      const entry = (await api(`admin/content/${model.key}/${id}`)).data;
      open(entry);
      notify(unpublish ? '此語言版本已下架' : '內容已發布');
      return entry;
    } finally {
      setBusy(false);
    }
  }
  async function publish(unpublish = false) {
    try {
      await changePublication(unpublish);
      // The published site settings decide the default preview design.
      if (model.key === 'site') void loadSiteDefaultTheme();
    } catch (e) {
      report(e);
    }
  }
  /** Save the draft and open it on its real page URL with a preview token. */
  async function preview(page = form.page, theme: string = storedTheme()) {
    await openPreview(model.key, locale, theme, async () => {
      const saved = await save(page);
      return { entryId: saved.entryId, slug: saved.slug };
    });
  }
  const translation = current?.translations?.find((t: any) => t.locale === locale);
  const status = current?.id ? translationStatus(current, locale) : null;
  const hasEditor = model.key === 'pages' || model.key === 'services';
  const editorBlocked =
    model.key === 'services' && !form?.page && (form?.data.body?.length ?? 0) > 10000;
  const editor = !!(form && entryRoute?.editor && hasEditor && !editorBlocked);
  function openEditor() {
    if (!entryRoute) return;
    // Marked so closing it can step back instead of stacking another history entry.
    navigate({ ...entryRoute, editor: true }, { state: { editorFromForm: true } });
  }
  const editLayout = useCallback(() => navigate({ name: 'screen', screen: 'layout' }), [navigate]);
  function closeEditor() {
    if (!entryRoute) return;
    if ((window.history.state as any)?.editorFromForm) window.history.back();
    else navigate({ ...entryRoute, editor: false }, { replace: true });
  }
  if (entryRoute && missing)
    return (
      <NotFound
        title="找不到此內容"
        text={`這筆內容可能已被刪除，或網址有誤。（${missing}）`}
        back={listRoute}
      />
    );
  if (entryRoute && !form)
    return (
      <section className="panel">
        <p className="muted" style={{ padding: 24 }}>
          正在載入內容…
        </p>
      </section>
    );
  if (form)
    return (
      <>
        <Heading
          eyebrow={model.key.toUpperCase()}
          title={current.id ? '編輯內容' : '建立內容'}
          description={
            dirty
              ? '尚有未儲存的修改。儲存草稿不影響線上版本。'
              : '草稿與線上版本分開保存，準備好後再發布。'
          }
        >
          <a className="button secondary" {...link(listRoute)}>
            ← 返回列表
          </a>
        </Heading>
        {model.key === 'site' && (
          <div className="guide-callout">
            <LayoutTemplate size={20} />
            <p>
              <strong>想看著畫面調整頁首與頁尾？</strong>
              網站標誌、名稱、頁尾文字與外觀切換列，也可以在「頁首與頁尾」邊看即時預覽邊修改；這裡保留完整欄位（SEO、預設外觀等）。
            </p>
            <a className="button secondary" {...link({ name: 'screen', screen: 'layout' })}>
              前往頁首與頁尾
            </a>
          </div>
        )}
        <div className="editing-layout">
          <fieldset className="panel form-panel" disabled={busy}>
            <div className="tabs">
              {(['zh-TW', 'en'] as Locale[]).map((l) => (
                <button
                  key={l}
                  className={locale === l ? 'selected' : ''}
                  onClick={() => {
                    if (l !== locale && entryRoute)
                      navigate({ ...entryRoute, locale: l, editor: false }, { replace: true });
                  }}
                >
                  {l === 'zh-TW' ? '繁體中文' : 'English'}
                </button>
              ))}
            </div>
            <label>
              網址識別名稱
              <input
                required
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                placeholder="例如：our-story"
              />
            </label>
            {model.fields
              .filter(
                (f: FieldDefinition) =>
                  !f.disabled &&
                  !(
                    model.key === 'services' &&
                    f.key === 'body' &&
                    (form.page || (form.data.body?.length ?? 0) <= 10000)
                  ),
              )
              .map((f: FieldDefinition) => (
                <DynamicField
                  key={f.key}
                  f={f}
                  value={form.data[f.key]}
                  media={media}
                  entries={relations[f.target ?? ''] ?? []}
                  onChange={(v: unknown) =>
                    setForm({ ...form, data: { ...form.data, [f.key]: v } })
                  }
                />
              ))}
            {(model.key === 'pages' || model.key === 'services') && (
              <div className="editor-callout">
                <Layers />
                <div>
                  <strong>讓內容，以更好的方式呈現。</strong>
                  <p>
                    {model.key === 'services'
                      ? '拖拉元件編輯服務內容；首次開啟會帶入原有說明。第一張圖片／封面也會顯示於服務列表。'
                      : '拖拉品牌元件，組合這一頁的內容；頁首與頁尾為全站共用，請到「頁首與頁尾」修改。'}
                  </p>
                  {model.key === 'services' &&
                    !form.page &&
                    (form.data.body?.length ?? 0) > 10000 && (
                      <p>原有服務說明超過單一區塊上限，請先縮短至 10,000 字元以內再開啟編輯器。</p>
                    )}
                </div>
                <button className="button" disabled={editorBlocked} onClick={openEditor}>
                  開啟頁面編輯器
                </button>
              </div>
            )}
          </fieldset>
          <aside className="editor-side">
            <section className="panel form-panel">
              <h3>發布設定</h3>
              <div className="publish-status">
                <StatusPill status={status ?? 'draft'} locale={locale} />
                {translation?.publishedAt && status !== 'draft' && (
                  <span className="muted">
                    上次發布 {new Date(translation.publishedAt).toLocaleString('zh-TW')}
                  </span>
                )}
                <ViewOnSite type={model.key} entry={current} locale={locale} />
              </div>
              {current.id && (
                <div className="publish-status other">
                  <span className="muted">其他語言</span>
                  {(['zh-TW', 'en'] as Locale[])
                    .filter((l) => l !== locale)
                    .map((l) => (
                      <StatusPill key={l} status={translationStatus(current, l)} locale={l} />
                    ))}
                </div>
              )}
              <p className="muted">
                修訂版本 {form.expectedRevision} · {locale}
                {dirty ? ' · 有未儲存的修改' : ''}
              </p>
              <button className="button full" disabled={busy} onClick={() => publish()}>
                儲存並發布 <ArrowUpRight size={16} />
              </button>
              <button
                className="button secondary full"
                disabled={busy}
                onClick={() => save().catch(report)}
              >
                儲存草稿
              </button>
              {current.id && (
                <>
                  <button
                    className="button secondary full"
                    disabled={busy}
                    onClick={async () => {
                      try {
                        setHistory(
                          (await api(`admin/entries/${current.id}/revisions?locale=${locale}`))
                            .data,
                        );
                      } catch (e) {
                        report(e);
                      }
                    }}
                  >
                    檢視修訂歷史
                  </button>
                  <button
                    className="button secondary full"
                    disabled={busy}
                    onClick={() => preview().catch(report)}
                  >
                    儲存並預覽
                  </button>
                  <button
                    className="text-link danger"
                    disabled={busy}
                    onClick={() => publish(true)}
                  >
                    下架此語言
                  </button>
                </>
              )}
            </section>
            <section className="panel form-panel">
              <h3>搜尋引擎資訊</h3>
              <label>
                SEO 標題
                <input
                  maxLength={160}
                  value={form.seo.title ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, seo: { ...form.seo, title: e.target.value } })
                  }
                />
              </label>
              <label>
                SEO 描述
                <textarea
                  maxLength={320}
                  value={form.seo.description ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, seo: { ...form.seo, description: e.target.value } })
                  }
                />
              </label>
            </section>
          </aside>
        </div>
        {editor && (
          <PageEditor
            locale={locale}
            value={
              form.page ??
              (model.key === 'services' && form.data.body
                ? {
                    schemaVersion: 1,
                    root: { props: { brand: 'forest', font: 'sans' } },
                    content: [
                      {
                        type: 'RichText',
                        props: { id: 'service-existing-body', html: form.data.body },
                      },
                    ],
                  }
                : null)
            }
            status={status}
            dirty={dirty}
            liveUrl={(theme) => liveUrl(model.key, current, locale, theme)}
            onChange={(page) => setForm((old: any) => ({ ...old, page }))}
            onClose={closeEditor}
            onSave={async (page) => {
              await save(page);
            }}
            onPreview={(page, theme) => preview(page, theme)}
            onPublish={async (page) => {
              await changePublication(false, page);
            }}
            onEditLayout={editLayout}
          />
        )}
        {history && (
          <section className="panel form-panel">
            <h2>修訂歷史（最近 50 筆）</h2>
            <p>還原只更新草稿，重新發布前不影響線上內容。</p>
            {history.map((revision) => (
              <div key={revision.id} className="history-row">
                <span>
                  修訂 {revision.revision} · {new Date(revision.createdAt).toLocaleString('zh-TW')}
                </span>
                <button
                  className="text-link"
                  disabled={busy}
                  onClick={async () => {
                    if (!confirmLeave() || !confirm('將此修訂還原為草稿？')) return;
                    setBusy(true);
                    try {
                      await api(
                        `admin/entries/${current.id}/revisions/${revision.revision}/restore`,
                        send('POST', { locale, expectedRevision: form.expectedRevision }),
                      );
                      open((await api(`admin/content/${model.key}/${current.id}`)).data);
                      notify('已還原為草稿');
                    } catch (e) {
                      report(e);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  還原為草稿
                </button>
              </div>
            ))}
            <button className="text-link" onClick={() => setHistory(null)}>
              關閉歷史
            </button>
          </section>
        )}
      </>
    );
  const shown = entries.filter(
    (e: any) =>
      e.archived === showArchived &&
      JSON.stringify(e.translations).toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <Heading
        eyebrow="CONTENT LIBRARY"
        title={model.name}
        description={
          model.key === 'pages'
            ? '此處管理一般頁面資料順序；所有前台選單的順序與連結請至「導覽選單」統一設定。'
            : '讓內容井然有序，隨時準備與世界分享。'
        }
      >
        <button
          className="button"
          disabled={model.singleton && entries.length > 0}
          onClick={() => navigate({ name: 'entry', model: model.key, id: null, locale })}
        >
          <Plus size={17} />
          新增內容
        </button>
      </Heading>
      <section className="panel">
        <div className="list-toolbar">
          <strong>
            {showArchived ? '已封存內容' : '全部內容'} <span className="count">{shown.length}</span>
          </strong>
          <button
            className="text-link"
            onClick={() => changeList({ archived: !showArchived || undefined, page: undefined })}
          >
            {showArchived ? '返回使用中內容' : '檢視已封存'}
          </button>
          <div className="search">
            <Search size={16} />
            <input
              aria-label="搜尋內容"
              placeholder="搜尋內容…"
              value={search}
              onChange={(e) =>
                changeList({ search: e.target.value || undefined, page: undefined }, true)
              }
            />
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {model.key === 'pages' && !showArchived && <th>排序</th>}
                <th>內容名稱</th>
                <th>語言與發布狀態</th>
                <th>建立日期</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((e: any) => (
                <tr key={e.id}>
                  {model.key === 'pages' && !showArchived && (
                    <td>
                      <div className="page-order-controls">
                        <span>
                          {(pageNumber - 1) * 20 +
                            entries
                              .filter((entry) => !entry.archived)
                              .findIndex((entry) => entry.id === e.id) +
                            1}
                        </span>
                        <button
                          type="button"
                          className="text-link"
                          aria-label={`上移 ${e.translations[0]?.draft.data.title ?? '未命名'}`}
                          title={search ? '請先清除搜尋再調整排序' : '上移'}
                          disabled={
                            busy ||
                            !!search ||
                            (pageNumber === 1 &&
                              entries.find((entry) => !entry.archived)?.id === e.id)
                          }
                          onClick={() => movePage(e.id, -1)}
                        >
                          <ArrowUp size={16} />
                        </button>
                        <button
                          type="button"
                          className="text-link"
                          aria-label={`下移 ${e.translations[0]?.draft.data.title ?? '未命名'}`}
                          title={search ? '請先清除搜尋再調整排序' : '下移'}
                          disabled={
                            busy ||
                            !!search ||
                            (pageNumber * 20 >= total &&
                              entries.filter((entry) => !entry.archived).at(-1)?.id === e.id)
                          }
                          onClick={() => movePage(e.id, 1)}
                        >
                          <ArrowDown size={16} />
                        </button>
                      </div>
                    </td>
                  )}
                  <td>
                    <button
                      className="row-title"
                      disabled={e.archived}
                      onClick={() =>
                        navigate({ name: 'entry', model: model.key, id: e.id, locale })
                      }
                    >
                      <FileText size={18} />
                      {e.translations[0]?.draft.data.title ?? e.translations[0]?.slug ?? '未命名'}
                    </button>
                  </td>
                  <td>
                    {e.archived ? (
                      <StatusPill status="archived" />
                    ) : (
                      <div className="locale-statuses">
                        {e.translations.map((t: any) => (
                          <div key={t.locale}>
                            <StatusPill status={translationStatus(e, t.locale)} locale={t.locale} />
                            <ViewOnSite
                              type={model.key}
                              entry={e}
                              locale={t.locale}
                              label="查看 ↗"
                              className="text-link small"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                  <td>{new Date(e.createdAt).toLocaleDateString('zh-TW')}</td>
                  <td>
                    <button
                      className="text-link"
                      disabled={e.archived}
                      onClick={() =>
                        navigate({ name: 'entry', model: model.key, id: e.id, locale })
                      }
                    >
                      編輯
                    </button>
                    {e.archived ? (
                      <button
                        className="text-link"
                        onClick={async () => {
                          try {
                            await api(`admin/entries/${e.id}/restore`, send('POST'));
                            await load();
                            notify('已還原為草稿，可重新編輯發布');
                          } catch (error) {
                            report(error);
                          }
                        }}
                      >
                        還原為草稿
                      </button>
                    ) : (
                      !model.singleton && (
                        <button
                          className="text-link danger"
                          onClick={async () => {
                            if (confirm('封存後將從公開網站移除，確定封存？'))
                              try {
                                await api(`admin/entries/${e.id}/archive`, send('POST'));
                                await load();
                                notify('內容已封存');
                              } catch (e) {
                                report(e);
                              }
                          }}
                        >
                          封存
                        </button>
                      )
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!shown.length && (
          <Empty title="準備你的第一筆內容" text="點選「新增內容」，開始整理品牌資訊。" />
        )}
      </section>
      <Pagination
        page={pageNumber}
        total={total}
        onChange={(page: number) => changeList({ page: page > 1 ? page : undefined })}
        busy={busy}
      />
    </>
  );
}
function DynamicField({ f, value, onChange, media, entries }: any) {
  const id = 'field-' + f.key;
  let input;
  if (f.type === 'boolean')
    input = (
      <input
        id={id}
        type="checkbox"
        checked={!!value}
        onChange={(e) => onChange(e.target.checked)}
      />
    );
  else if (f.type === 'select')
    input = (
      <select id={id} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">請選擇</option>
        {f.options?.map((o: string) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    );
  else if (f.type === 'image' || f.type === 'file')
    input = <AssetPicker value={value ?? ''} onChange={onChange} imagesOnly={f.type === 'image'} />;
  else if (f.type === 'relation')
    input = (
      <select
        id={id}
        multiple={f.multiple}
        value={value ?? (f.multiple ? [] : '')}
        onChange={(e) =>
          onChange(
            f.multiple ? Array.from(e.target.selectedOptions).map((o) => o.value) : e.target.value,
          )
        }
      >
        {!f.multiple && <option value="">選擇關聯內容</option>}
        {entries.map((e: any) => (
          <option key={e.id} value={e.id}>
            {e.translations[0]?.draft.data.title ?? e.translations[0]?.slug ?? e.id}
          </option>
        ))}
      </select>
    );
  else if (f.type === 'richtext') input = <RichInput value={value ?? ''} onChange={onChange} />;
  else
    input = (
      <input
        id={id}
        type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'}
        value={value ?? ''}
        min={f.min}
        max={f.max}
        onChange={(e) =>
          onChange(
            f.type === 'number'
              ? e.target.value === ''
                ? null
                : Number(e.target.value)
              : e.target.value,
          )
        }
      />
    );
  return (
    <div className="field">
      <label htmlFor={id}>
        {f.label}
        {f.required && <span className="required"> *</span>}
        {f.public === false && <span className="locale-chip">僅限內部</span>}
      </label>
      {input}
    </div>
  );
}
function Models({ models, refresh, report, notify }: any) {
  const [selected, setSelected] = useState<any>(null),
    [form, setForm] = useState<any>(null),
    [busy, setBusy] = useState(false),
    [baseline, setBaseline] = useState('');
  useUnsaved(form, baseline);
  const fresh = () => ({ key: '', name: '', nameEn: '', singleton: false, fields: [] });
  function edit(m: any) {
    if (!confirmLeave()) return;
    setSelected(m);
    const next = m
      ? {
          key: m.key,
          name: m.name,
          nameEn: m.nameEn ?? '',
          singleton: m.singleton,
          fields: m.fields,
        }
      : fresh();
    setForm(next);
    setBaseline(JSON.stringify(next));
  }
  function field(i: number, patch: any) {
    setForm({
      ...form,
      fields: form.fields.map((f: any, n: number) => (n === i ? { ...f, ...patch } : f)),
    });
  }
  return (
    <>
      <Heading
        eyebrow="CONTENT ARCHITECTURE"
        title={form ? (selected ? selected.name : '建立模型') : '內容模型'}
        description={
          form
            ? selected
              ? '編輯欄位與設定；已建立的欄位鍵與型別無法變更。'
              : '設定模型名稱、識別碼與欄位。'
            : '定義資料結構，讓新的內容需求立即開始。'
        }
      >
        {form ? (
          <button
            className="button secondary"
            onClick={() => {
              if (confirmLeave()) setForm(null);
            }}
          >
            ← 返回內容模型
          </button>
        ) : (
          <button className="button" onClick={() => edit(null)}>
            <Plus size={17} />
            建立模型
          </button>
        )}
      </Heading>
      {form ? (
        <section className="panel form-panel">
          <div className="form-grid">
            <label>
              模型名稱
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
            <label>
              英文顯示名稱
              <input
                value={form.nameEn ?? ''}
                onChange={(e) => setForm({ ...form, nameEn: e.target.value })}
                placeholder="例如：Products"
              />
            </label>
            <label>
              API 識別碼
              <input
                disabled={!!selected}
                placeholder="case_studies"
                value={form.key}
                onChange={(e) => setForm({ ...form, key: e.target.value })}
              />
            </label>
          </div>
          <label className="check-label">
            <input
              type="checkbox"
              disabled={!!selected}
              checked={form.singleton}
              onChange={(e) => setForm({ ...form, singleton: e.target.checked })}
            />
            單筆內容（例如公司資訊）
          </label>
          <div className="section-heading">
            <h3>欄位設定</h3>
            <button
              className="button secondary"
              onClick={() =>
                setForm({
                  ...form,
                  fields: [
                    ...form.fields,
                    { key: '', label: '', type: 'text', public: true, required: false },
                  ],
                })
              }
            >
              <Plus size={15} />
              新增欄位
            </button>
          </div>
          {form.fields.map((f: any, i: number) => (
            <div className="model-field" key={i}>
              <div className="model-field-index">{String(i + 1).padStart(2, '0')}</div>
              <div className="form-grid">
                <label>
                  欄位名稱
                  <input value={f.label} onChange={(e) => field(i, { label: e.target.value })} />
                </label>
                <label>
                  欄位鍵
                  <input
                    disabled={!!selected?.fields.some((o: any) => o.key === f.key)}
                    value={f.key}
                    onChange={(e) => field(i, { key: e.target.value })}
                  />
                </label>
                <label>
                  型別
                  <select
                    value={f.type}
                    disabled={!!selected?.fields.some((o: any) => o.key === f.key)}
                    onChange={(e) => field(i, { type: e.target.value })}
                  >
                    {Object.entries({
                      text: '文字',
                      richtext: '富文字',
                      number: '數字',
                      boolean: '布林',
                      date: '日期',
                      select: '選項',
                      image: '圖片',
                      file: '檔案',
                      relation: '內容關聯',
                    }).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
                {f.type === 'select' && (
                  <label>
                    選項（以逗號分隔）
                    <input
                      value={f.options?.join(',') ?? ''}
                      onChange={(e) => field(i, { options: e.target.value.split(',') })}
                    />
                  </label>
                )}
                {f.type === 'relation' && (
                  <label>
                    目標模型
                    <select
                      value={f.target ?? ''}
                      disabled={!!selected?.fields.some((o: any) => o.key === f.key)}
                      onChange={(e) => field(i, { target: e.target.value })}
                    >
                      <option value="">請選擇</option>
                      {models.map((m: any) => (
                        <option key={m.key} value={m.key}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {['text', 'richtext', 'number'].includes(f.type) && (
                  <>
                    <label>
                      {f.type === 'number' ? '最小值' : '最小長度'}
                      <input
                        type="number"
                        value={f.min ?? ''}
                        onChange={(e) =>
                          field(i, {
                            min: e.target.value === '' ? undefined : Number(e.target.value),
                          })
                        }
                      />
                    </label>
                    <label>
                      {f.type === 'number' ? '最大值' : '最大長度'}
                      <input
                        type="number"
                        value={f.max ?? ''}
                        onChange={(e) =>
                          field(i, {
                            max: e.target.value === '' ? undefined : Number(e.target.value),
                          })
                        }
                      />
                    </label>
                  </>
                )}
              </div>
              <div className="field-flags">
                {[
                  ['required', '必填'],
                  ['public', '公開'],
                  ['disabled', '停用'],
                  ['filterable', '可篩選'],
                  ...(f.type === 'relation' ? [['multiple', '多筆關聯']] : []),
                ].map(([key, label]) => (
                  <label className="check-label" key={key}>
                    <input
                      type="checkbox"
                      disabled={
                        key === 'multiple' && !!selected?.fields.some((o: any) => o.key === f.key)
                      }
                      checked={!!f[key]}
                      onChange={(e) => field(i, { [key]: e.target.checked })}
                    />
                    {label}
                  </label>
                ))}
                <button
                  className="text-link"
                  disabled={i === 0}
                  onClick={() => {
                    const fields = [...form.fields];
                    [fields[i - 1], fields[i]] = [fields[i], fields[i - 1]];
                    setForm({ ...form, fields });
                  }}
                >
                  上移
                </button>
              </div>
            </div>
          ))}
          <div className="form-actions">
            <button
              className="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await api(
                    'admin/models' + (selected ? '/' + selected.id : ''),
                    send(selected ? 'PUT' : 'POST', {
                      definition: form,
                      expectedVersion: selected?.version ?? 0,
                    }),
                  );
                  await refresh();
                  setForm(null);
                  notify('模型已更新，無需重新部署');
                } catch (e) {
                  report(e);
                } finally {
                  setBusy(false);
                }
              }}
            >
              儲存模型
            </button>
            <button
              className="button secondary"
              onClick={() => {
                if (confirmLeave()) setForm(null);
              }}
            >
              取消
            </button>
          </div>
        </section>
      ) : (
        <div className="model-grid">
          {models.map((m: any) => (
            <button className="panel model-card" key={m.id} onClick={() => edit(m)}>
              <div className="model-symbol">
                <Boxes />
              </div>
              <span className="pill">v{m.version}</span>
              <h2>{m.name}</h2>
              <code>{m.key}</code>
              <div className="model-card-footer">
                <span>
                  {m.fields.length} 個欄位 · {m.singleton ? '單筆內容' : '多筆內容'}
                </span>
                <ArrowUpRight size={18} />
              </div>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
function Team({ user, report, notify }: any) {
  const [items, setItems] = useState<any[]>([]),
    [form, setForm] = useState<any>(null),
    [baseline, setBaseline] = useState(''),
    [resetTarget, setResetTarget] = useState<any>(null),
    [resetPassword, setResetPassword] = useState('');
  useUnsaved(form, baseline);
  useUnsaved(resetPassword, JSON.stringify(''));
  const load = async () => setItems((await api('admin/users')).data);
  useEffect(() => {
    load().catch(report);
  }, []);
  return (
    <>
      <Heading
        eyebrow="PEOPLE & ACCESS"
        title="團隊與權限"
        description="讓合適的人，在合適的位置一起工作。"
      >
        <button
          className="button"
          onClick={() => {
            if (!confirmLeave()) return;
            const value = { name: '', email: '', password: '', role: 'EDITOR' };
            setForm(value);
            setBaseline(JSON.stringify(value));
            setResetTarget(null);
            setResetPassword('');
          }}
        >
          <Plus size={17} />
          新增成員
        </button>
      </Heading>
      {resetTarget && (
        <form
          className="panel form-panel"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api(
                'admin/users/' + resetTarget.id,
                send('PATCH', { password: resetPassword }),
              );
              setResetTarget(null);
              setResetPassword('');
              notify('密碼已重設，該成員需重新登入');
            } catch (error) {
              report(error);
            }
          }}
        >
          <h2>重設 {resetTarget.name} 的密碼</h2>
          <label>
            新密碼（至少 12 字元）
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={128}
              value={resetPassword}
              onChange={(e) => setResetPassword(e.target.value)}
            />
          </label>
          <button className="button">重設密碼</button>{' '}
          <button
            type="button"
            className="text-link"
            onClick={() => {
              if (confirmLeave()) {
                setResetTarget(null);
                setResetPassword('');
              }
            }}
          >
            取消
          </button>
        </form>
      )}
      {form && (
        <form
          className="panel form-panel"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api('admin/users', send('POST', form));
              setForm(null);
              await load();
              notify('成員已建立');
            } catch (e) {
              report(e);
            }
          }}
        >
          <div className="form-grid">
            {[
              ['name', '姓名'],
              ['email', '電子信箱'],
              ['password', '初始密碼（至少 12 字元）'],
            ].map(([k, label]) => (
              <label key={k}>
                {label}
                <input
                  required
                  type={k === 'password' ? 'password' : k === 'email' ? 'email' : 'text'}
                  minLength={k === 'password' ? 12 : undefined}
                  value={form[k]}
                  onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                />
              </label>
            ))}
            <label>
              角色
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                <option value="EDITOR">企業編輯者</option>
                {user.role === 'BUILDER' && (
                  <>
                    <option value="ADMIN">企業管理者</option>
                    <option value="BUILDER">建置人員</option>
                  </>
                )}
              </select>
            </label>
          </div>
          <button className="button">建立帳號</button>
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              if (confirmLeave()) setForm(null);
            }}
          >
            取消
          </button>
        </form>
      )}
      <section className="panel table-wrap">
        <table>
          <thead>
            <tr>
              <th>成員</th>
              <th>電子信箱</th>
              <th>角色</th>
              <th>狀態</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td>{u.email}</td>
                <td>{u.role}</td>
                <td>
                  <span className={'pill ' + (u.active ? 'green' : 'amber')}>
                    {u.active ? '啟用' : '停用'}
                  </span>
                </td>
                <td>
                  {u.id !== user.id && (user.role === 'BUILDER' || u.role === 'EDITOR') && (
                    <>
                      <button
                        className="text-link"
                        onClick={() => {
                          if (confirmLeave()) {
                            setForm(null);
                            setResetTarget(u);
                            setResetPassword('');
                          }
                        }}
                      >
                        重設密碼
                      </button>
                      <button
                        className="text-link"
                        onClick={async () => {
                          try {
                            await api('admin/users/' + u.id, send('PATCH', { active: !u.active }));
                            await load();
                          } catch (e) {
                            report(e);
                          }
                        }}
                      >
                        {u.active ? '停用' : '啟用'}
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
function Inquiries({ report }: any) {
  const [items, setItems] = useState<any[]>([]),
    [page, setPage] = useState(1),
    [total, setTotal] = useState(0),
    [search, setSearch] = useState(''),
    [status, setStatus] = useState('');
  const load = async () => {
    const r = await api(
      `admin/inquiries?page=${page}&search=${encodeURIComponent(search)}${status ? '&status=' + status : ''}`,
    );
    setItems(r.data);
    setTotal(r.meta.total);
  };
  useEffect(() => {
    load().catch(report);
  }, [page, search, status]);
  return (
    <>
      <Heading
        eyebrow="CONVERSATIONS"
        title="聯絡詢問"
        description="每一次對話，都是下一個可能的開始。"
      />
      <section className="panel form-panel">
        <div className="form-grid">
          <label>
            搜尋詢問
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <label>
            處理狀態
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">全部</option>
              <option value="NEW">未讀</option>
              <option value="READ">處理中</option>
              <option value="DONE">已完成</option>
            </select>
          </label>
        </div>
      </section>
      {items.map((i) => (
        <article key={i.id} className="panel inquiry">
          <div>
            <h3>{i.name}</h3>
            <a href={'mailto:' + i.email}>{i.email}</a>
            <small>{new Date(i.createdAt).toLocaleString('zh-TW')}</small>
          </div>
          <p>{i.message}</p>
          <select
            aria-label="處理狀態"
            value={i.status}
            onChange={async (e) => {
              try {
                await api('admin/inquiries/' + i.id, send('PATCH', { status: e.target.value }));
                await load();
              } catch (e) {
                report(e);
              }
            }}
          >
            <option value="NEW">未讀</option>
            <option value="READ">處理中</option>
            <option value="DONE">已完成</option>
          </select>
        </article>
      ))}
      {!items.length && (
        <section className="panel">
          <Empty title="目前沒有新詢問" text="網站訪客送出的聯絡表單會顯示在這裡。" />
        </section>
      )}
      <Pagination page={page} total={total} onChange={setPage} />
    </>
  );
}
function Audit({ report }: any) {
  const [items, setItems] = useState<any[]>([]);
  useEffect(() => {
    api('admin/audit')
      .then((r) => setItems(r.data))
      .catch(report);
  }, []);
  return (
    <>
      <Heading
        eyebrow="ACTIVITY LOG"
        title="操作紀錄"
        description="最近 100 筆模型與內容異動紀錄。"
      />
      <section className="panel table-wrap audit-table">
        <table>
          <thead>
            <tr>
              <th>時間</th>
              <th>操作</th>
              <th>項目</th>
              <th>操作人員</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td data-label="時間">{new Date(i.createdAt).toLocaleString('zh-TW')}</td>
                <td data-label="操作">{i.action}</td>
                <td data-label="項目">
                  <code>{i.subjectId}</code>
                </td>
                <td data-label="操作人員">
                  <div className="audit-actor">
                    <strong>{i.actor.name}</strong>
                    {i.actor.status === 'INACTIVE' && <small className="muted">帳號已停用</small>}
                    {i.actor.status === 'MISSING' && (
                      <small className="muted">帳號已失效／查無成員</small>
                    )}
                    {i.actor.nameSource === 'CURRENT' && (
                      <small className="muted">目前姓名（舊紀錄未保存姓名）</small>
                    )}
                    {i.actor.nameSource === 'SNAPSHOT' &&
                      i.actor.currentName &&
                      i.actor.currentName !== i.actor.name && (
                        <small className="muted">目前姓名：{i.actor.currentName}</small>
                      )}
                    <details>
                      <summary>識別碼</summary>
                      <code>{i.actorId}</code>
                    </details>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
createRoot(document.getElementById('root')!).render(
  <RouterProvider>
    <App />
  </RouterProvider>,
);
