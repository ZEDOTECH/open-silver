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
  entryDisplayName,
  entryPath,
  siteUrl,
  UNROUTABLE_MODELS,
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
import { openPreview, StatusPill, translationStatus, ViewOnSite, liveUrl, WEB_URL } from './status';
import './style.css';
import { RichInput } from './rich-input';
import { RouterProvider, routeHref, useRouter } from './router';
import { AdminBrand } from './brand';
import { Models } from './models-editor';
type User = { id: string; name: string; role: string; email: string };
/** Role names shown to people (the API codes are never shown). */
const ROLE_LABELS: Record<string, string> = {
  BUILDER: '建置人員',
  ADMIN: '企業管理者',
  EDITOR: '企業編輯者',
};
/** What each role may do; mirrors adminRouteAllowed and the API's role checks. */
const ROLE_DESCRIPTIONS: Record<string, string> = {
  EDITOR:
    '編輯頁面、各類內容、導覽選單與媒體資料庫；不能修改網站設定（含頁首與頁尾）、管理成員或查看聯絡詢問。',
  ADMIN: '企業編輯者的所有權限，加上網站設定（含頁首與頁尾）、聯絡詢問，以及新增與管理企業編輯者。',
  BUILDER: '企業管理者的所有權限，加上內容模型、操作紀錄，並可管理所有角色的成員。',
};
const LOCALE_LABELS: Record<Locale, string> = { 'zh-TW': '繁體中文', en: 'English' };
/** Models the site itself uses; they have their own screens instead of a content list. */
const SYSTEM_MODELS = ['pages', 'site', 'navigation'];
/** Readable name of an entry, using its model's fields (see entryDisplayName). */
const nameOf = (entry: any, models: ContentModel[], locale: Locale = 'zh-TW') =>
  entryDisplayName(
    entry,
    entry?.model?.fields ? entry.model : models.find((m) => m.key === entry?.model?.key),
    locale,
  );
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
            <small>{ROLE_LABELS[user.role] ?? user.role}</small>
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
            modelKey === 'pages' ||
            modelKey === 'navigation'
              ? '前台頁面'
              : modelKey === 'site' ||
                  (
                    ['inquiries', 'users', 'account', 'models', 'audit'] as (string | null)[]
                  ).includes(screen)
                ? '網站與團隊'
                : modelKey
                  ? '內容管理'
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
            <Dashboard models={models} user={user} report={report} />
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
function Dashboard({
  models,
  user,
  report,
}: {
  models: ContentModel[];
  user: User;
  report: (e: unknown) => void;
}) {
  const { link } = useRouter();
  const [data, setData] = useState<{
    total: number;
    published: number;
    drafts: number;
    media: number;
    recent: any[];
    pending: any[];
    unreadInquiries: number | null;
  } | null>(null);
  useEffect(() => {
    api('admin/dashboard')
      .then((r) => setData(r.data))
      .catch(report);
  }, [models]);
  const allowed = (route: AdminRoute) => adminRouteAllowed(route, user.role);
  // Suggest an everyday content type: skip lookup lists other models link to (e.g. categories).
  const collections = models.filter((m) => !SYSTEM_MODELS.includes(m.key) && !m.singleton);
  const linkTargets = new Set(
    models.flatMap((m) => m.fields.filter((f) => f.type === 'relation').map((f) => f.target)),
  );
  const firstCollection =
    collections.find((m) => !linkTargets.has(m.key) && m.fields.some((f) => f.key === 'title')) ??
    collections.find((m) => !linkTargets.has(m.key)) ??
    collections[0];
  const quick: [AdminRoute, string, string, typeof FileText][] = [
    [
      { name: 'screen', screen: 'structure' },
      '修改頁面內容',
      '選一個頁面，修改文字、圖片與版面區塊。',
      FileText,
    ],
    // EDITOR may only view the shared header and footer (saving needs the site settings role).
    ...(user.role === 'EDITOR'
      ? []
      : ([
          [
            { name: 'screen', screen: 'layout' },
            '修改頁首與頁尾',
            '網站標誌、名稱與頁尾文字，所有頁面共用。',
            LayoutTemplate,
          ],
        ] as [AdminRoute, string, string, typeof FileText][])),
    ...(firstCollection
      ? ([
          [
            { name: 'entry', model: firstCollection.key, id: null, locale: 'zh-TW' },
            `新增一則${firstCollection.name}`,
            `建立新的${firstCollection.name}，儲存草稿後再決定何時發布。`,
            Plus,
          ],
        ] as [AdminRoute, string, string, typeof FileText][])
      : []),
    [
      { name: 'screen', screen: 'media' },
      '上傳圖片',
      '把圖片或檔案放進媒體資料庫，之後在內容中選用。',
      Image,
    ],
    [
      { name: 'screen', screen: 'navigation' },
      '調整選單',
      '修改網站頂端選單的項目、順序與連結。',
      Menu,
    ],
  ];
  /** Where a listed entry is edited (menu items live on the navigation screen). */
  const editRoute = (e: any): AdminRoute =>
    e.model.key === 'navigation'
      ? { name: 'screen', screen: 'navigation' }
      : { name: 'entry', model: e.model.key, id: e.id, locale: 'zh-TW' };
  const pendingLocales = (e: any) =>
    e.translations
      .filter((t: any) => t.status === 'draft' || t.status === 'changed')
      .map((t: any) => ({ locale: t.locale, status: t.status }));
  return (
    <>
      <Heading
        eyebrow="WORKSPACE OVERVIEW"
        title={`${user.name}，歡迎回來。`}
        description="從下方快速開始常用工作，並查看還沒發布的修改。"
      />
      <section className="dashboard-section" aria-labelledby="dashboard-quick-title">
        <h2 id="dashboard-quick-title" className="dashboard-section-title">
          快速開始
        </h2>
        <div className="quick-start">
          {quick
            .filter(([route]) => allowed(route))
            .map(([route, title, desc, Icon]) => (
              <a key={title} className="quick-card" {...link(route)}>
                <span className="quick-card-icon" aria-hidden="true">
                  <Icon size={18} />
                </span>
                <span>
                  <strong>{title}</strong>
                  <small>{desc}</small>
                </span>
                <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            ))}
        </div>
      </section>
      <section className="dashboard-section" aria-labelledby="dashboard-todo-title">
        <h2 id="dashboard-todo-title" className="dashboard-section-title">
          待處理
        </h2>
        <div className="todo-grid">
          <div className="panel todo-card">
            <div className="todo-head">
              <strong>
                有未發布修改的內容 <span className="count">{data?.drafts ?? '…'}</span>
              </strong>
              <small className="muted">已儲存草稿、但還沒發布到網站上的內容。</small>
            </div>
            {data?.pending?.length ? (
              <ul className="todo-list">
                {data.pending.map((e) => {
                  const route = editRoute(e);
                  const name = nameOf(e, models);
                  return (
                    <li key={e.id}>
                      {allowed(route) ? <a {...link(route)}>{name}</a> : <span>{name}</span>}
                      <small className="muted">{e.model.name}</small>
                      <span className="todo-statuses">
                        {pendingLocales(e).map((t: any) => (
                          <StatusPill key={t.locale} status={t.status} locale={t.locale} />
                        ))}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              data && <p className="muted todo-empty">目前沒有未發布的修改。</p>
            )}
            {data?.pending && data.drafts > data.pending.length && (
              <p className="muted todo-more">
                只列出最近 {data.pending.length} 筆，其餘可在各內容列表查看狀態。
              </p>
            )}
          </div>
          {data?.unreadInquiries !== null && user.role !== 'EDITOR' && (
            <div className="panel todo-card">
              <div className="todo-head">
                <strong>
                  未讀聯絡詢問 <span className="count">{data?.unreadInquiries ?? '…'}</span>
                </strong>
                <small className="muted">網站聯絡表單送來、還沒有人查看的訊息。</small>
              </div>
              <a className="text-link" {...link({ name: 'screen', screen: 'inquiries' })}>
                前往聯絡詢問 <ArrowUpRight size={15} />
              </a>
            </div>
          )}
        </div>
      </section>
      <section className="stats">
        {[
          [FileText, '內容總數', data?.total, '所有內容類型合計，含頁面與選單項目（不含封存）'],
          [Globe, '已發布內容', data?.published, '至少有一個語言已顯示在網站上'],
          [Layers, '未發布的修改', data?.drafts, '有草稿還沒發布的內容（含從未發布）'],
          [Image, '媒體素材', data?.media, '媒體資料庫中的圖片與檔案（不含封存）'],
        ].map(([Icon, label, note, sub]: any) => (
          <div className="stat" key={label}>
            <div>
              <span>{label}</span>
              <Icon size={18} />
            </div>
            <strong>
              {note ?? '…'}
              <small>項</small>
            </strong>
            <p>{sub}</p>
          </div>
        ))}
      </section>
      <section className="panel">
        <div className="panel-heading">
          <h2>最近更新的內容</h2>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>內容名稱</th>
                <th>內容類型</th>
                <th>語言與發布狀態</th>
                <th>最後儲存</th>
              </tr>
            </thead>
            <tbody>
              {(data?.recent ?? []).map((e) => {
                const updated = Math.max(
                  ...e.translations.map((t: any) => new Date(t.updatedAt).getTime()),
                );
                return (
                  <tr key={e.id}>
                    <td>
                      <a className="row-title" {...link(editRoute(e))}>
                        <span className="table-icon">
                          <FileText size={16} />
                        </span>
                        {nameOf(e, models)}
                      </a>
                    </td>
                    <td>{e.model.name}</td>
                    <td>
                      <div className="locale-statuses">
                        {e.translations.map((t: any) => (
                          <StatusPill
                            key={t.locale}
                            status={translationStatus(e, t.locale)}
                            locale={t.locale}
                          />
                        ))}
                      </div>
                    </td>
                    <td>
                      {Number.isFinite(updated) ? new Date(updated).toLocaleString('zh-TW') : ''}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {data && !data.recent?.length && (
            <Empty title="還沒有內容" text="用上方「快速開始」建立第一筆內容。" />
          )}
        </div>
      </section>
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
      notify(
        unpublish
          ? `${LOCALE_LABELS[locale]}版本已下架，內容與草稿仍保留`
          : `${LOCALE_LABELS[locale]}版本已發布`,
      );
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
            <div className="tabs" role="tablist" aria-label="編輯語言">
              {(['zh-TW', 'en'] as Locale[]).map((l) => {
                const tabStatus = current.id ? translationStatus(current, l) : null;
                return (
                  <button
                    key={l}
                    type="button"
                    role="tab"
                    aria-selected={locale === l}
                    className={locale === l ? 'selected' : ''}
                    onClick={() => {
                      if (l !== locale && entryRoute)
                        navigate({ ...entryRoute, locale: l, editor: false }, { replace: true });
                    }}
                  >
                    {LOCALE_LABELS[l]}
                    <small className={'tab-status ' + (tabStatus ?? 'none')}>
                      {TAB_STATUS[tabStatus ?? 'none']}
                    </small>
                  </button>
                );
              })}
            </div>
            <p className="form-note">
              中文與英文分開儲存、分開發布：發布其中一個語言，不會同時發布另一個。切換語言前請先儲存。
            </p>
            <SlugField
              model={model}
              entryId={current.id}
              locale={locale}
              value={form.slug}
              onChange={(slug) => setForm({ ...form, slug })}
            />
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
                  models={models}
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
              <p
                className="muted"
                title={form.expectedRevision ? `修訂版本 ${form.expectedRevision}` : undefined}
              >
                {translation?.updatedAt
                  ? `上次儲存：${new Date(translation.updatedAt).toLocaleString('zh-TW')}`
                  : `${LOCALE_LABELS[locale]}版本尚未儲存`}
                {dirty ? ' · 有未儲存的修改' : ''}
              </p>
              <button className="button full" disabled={busy} onClick={() => publish()}>
                儲存並發布 <ArrowUpRight size={16} />
              </button>
              <button
                className="button secondary full"
                disabled={busy}
                title="只儲存修改，網站上的內容不會改變"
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
                    title="網站上不再顯示這個語言；內容與草稿會保留，可再次發布"
                    onClick={() => publish(true)}
                  >
                    下架此語言
                  </button>
                </>
              )}
              <ul className="action-help" aria-label="按鈕說明">
                <li>
                  <strong>儲存並發布</strong>：儲存後，{LOCALE_LABELS[locale]}
                  版本立即顯示在網站上。
                </li>
                <li>
                  <strong>儲存草稿</strong>：只儲存修改，網站上的內容不會改變。
                </li>
                {current.id && (
                  <>
                    <li>
                      <strong>儲存並預覽</strong>：儲存草稿，並在新分頁預覽網站上的樣子（預覽連結 30
                      分鐘內有效）。
                    </li>
                    <li>
                      <strong>下架此語言</strong>：網站上不再顯示{LOCALE_LABELS[locale]}
                      版本；內容與草稿都會保留，之後可再次發布。
                    </li>
                  </>
                )}
              </ul>
            </section>
            {model.key !== 'navigation' && (
              <section className="panel form-panel">
                <h3>搜尋引擎資訊</h3>
                <p className="field-help">
                  Google 等搜尋結果與分享連結時顯示的文字。可留空，系統會自動使用內容本身的文字。
                </p>
                <label>
                  SEO 標題
                  <input
                    maxLength={160}
                    aria-describedby="seo-title-help"
                    value={form.seo.title ?? ''}
                    onChange={(e) =>
                      setForm({ ...form, seo: { ...form.seo, title: e.target.value } })
                    }
                  />
                  <small id="seo-title-help" className="field-help">
                    {seoHelp(model.key).title}
                    <CharCount value={form.seo.title} recommended={60} />
                  </small>
                </label>
                <label>
                  SEO 描述
                  <textarea
                    maxLength={320}
                    aria-describedby="seo-description-help"
                    value={form.seo.description ?? ''}
                    onChange={(e) =>
                      setForm({ ...form, seo: { ...form.seo, description: e.target.value } })
                    }
                  />
                  <small id="seo-description-help" className="field-help">
                    {seoHelp(model.key).description}
                    <CharCount value={form.seo.description} recommended={160} />
                  </small>
                </label>
              </section>
            )}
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
            : model.singleton
              ? `${model.name}只有一份。修改後按「儲存並發布」才會套用到網站上。`
              : `這裡列出所有${model.name}。點「新增內容」建立，草稿發布後才會出現在網站上。`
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
                          aria-label={`上移 ${nameOf({ ...e, model }, models)}`}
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
                          aria-label={`下移 ${nameOf({ ...e, model }, models)}`}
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
                      {nameOf({ ...e, model }, models)}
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
                        title="移回使用中的內容，成為草稿；需要再次發布才會顯示在網站上"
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
                          title="從網站與列表移除；之後可在「檢視已封存」還原"
                          onClick={async () => {
                            if (
                              confirm(
                                '封存後，這筆內容會從網站與列表移除（所有語言）。之後可在「檢視已封存」還原。確定封存？',
                              )
                            )
                              try {
                                await api(`admin/entries/${e.id}/archive`, send('POST'));
                                await load();
                                notify('內容已封存，可在「檢視已封存」還原');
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
        {!shown.length &&
          (showArchived ? (
            <Empty title="沒有已封存的內容" text="封存的內容會出現在這裡，可隨時還原。" />
          ) : (
            <Empty title="還沒有內容" text="點選右上角「新增內容」建立第一筆。" />
          ))}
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
/** Short status shown inside the language tabs of the entry form. */
const TAB_STATUS: Record<string, string> = {
  draft: '草稿',
  published: '已發布',
  changed: '有未發布修改',
  archived: '已封存',
  none: '未建立',
};
/** Characters the API accepts in a slug (pages add their own path rules on save). */
const SLUG_PATTERN = /^[a-zA-Z0-9\u3400-\u9fff/_-]*$/;
/** Readable form of a site URL (Chinese slugs are percent-encoded in the real link). */
function readableUrl(url: string) {
  try {
    return decodeURI(url);
  } catch {
    return url;
  }
}
/** 網址識別名稱 input with what it is, the allowed characters and the resulting public address. */
function SlugField({
  model,
  entryId,
  locale,
  value,
  onChange,
}: {
  model: ContentModel;
  entryId: string | null;
  locale: Locale;
  value: string;
  onChange: (slug: string) => void;
}) {
  const internal = (UNROUTABLE_MODELS as readonly string[]).includes(model.key);
  const isPage = model.key === 'pages';
  const invalid = !SLUG_PATTERN.test(value) || /\s/.test(value);
  let address: string | null = null;
  if (isPage) {
    const path = entryPath({ type: 'pages', id: entryId ?? '', slug: value.trim() });
    if (path !== null) address = siteUrl(WEB_URL, storedTheme(), locale, path);
  } else if (!internal && entryId) {
    const path = entryPath({ type: model.key, id: entryId });
    if (path !== null) address = siteUrl(WEB_URL, storedTheme(), locale, path);
  }
  return (
    <label>
      網址識別名稱
      <input
        required
        value={value}
        aria-invalid={invalid || undefined}
        aria-describedby={internal ? 'slug-help' : 'slug-help slug-address'}
        onChange={(e) => onChange(e.target.value)}
        placeholder={isPage ? '例如：about 或 about/team' : '例如：spring-sale'}
      />
      <small id="slug-help" className={'field-help' + (invalid ? ' is-error' : '')}>
        {internal
          ? '系統用來辨識這筆資料的代號，不會出現在網站網址上，通常不需要修改。'
          : isPage
            ? '這個頁面在網址中的名稱，例如 about。可用英文、數字、中文、短橫線「-」與底線「_」，可用斜線「/」分層（例如 about/team）；不可有空格，首尾不可是斜線。填 home 代表首頁。'
            : '這筆內容的代號，供系統與 API 辨識，例如 spring-sale。可用英文、數字、中文、短橫線「-」與底線「_」，不可有空格。網站上的網址使用系統編號，修改這個名稱不會改變網址。'}
        {invalid && <strong>（目前含有不允許的字元或空格）</strong>}
      </small>
      {!internal && (
        <small id="slug-address" className="slug-address">
          網址預覽：
          {address ? (
            <code>{readableUrl(address)}</code>
          ) : isPage ? (
            '填入網址識別名稱後顯示'
          ) : (
            `儲存後產生（${readableUrl(siteUrl(WEB_URL, storedTheme(), locale, '/content/' + model.key))}/系統編號）`
          )}
        </small>
      )}
    </label>
  );
}
/** What the SEO inputs do, and what the website uses when they are left empty (apps/web metadata). */
function seoHelp(modelKey: string) {
  if (modelKey === 'site')
    return {
      title: '網站設定的 SEO 標題目前不會用在網站上；各頁標題會自動加上企業名稱。',
      description:
        '全站預設的介紹文字，建議 160 字元內（中文約 80 字）。其他頁面或內容沒有自己的描述時，會使用這段文字；留空則使用品牌標語。',
    };
  const hasPage = modelKey === 'pages' || modelKey === 'services';
  return {
    title:
      '搜尋結果與瀏覽器分頁上顯示的標題（後面會自動加上企業名稱），建議 60 字元內（中文約 30 字）。留空時使用這筆內容的標題。',
    description:
      '搜尋結果標題下方的簡短介紹，建議 160 字元內（中文約 80 字）。' +
      (hasPage
        ? '留空時使用頁面主視覺區塊的內文（首頁為聯絡表單區塊），沒有則使用「摘要」欄位，再沒有則使用網站設定的預設描述。'
        : '留空時使用「摘要」欄位，沒有則使用網站設定的預設描述。'),
  };
}
function CharCount({ value, recommended }: { value?: string; recommended: number }) {
  const n = value?.length ?? 0;
  return (
    <span className={'char-count' + (n > recommended ? ' is-over' : '')}>
      {' '}
      目前 {n} 字元{n > recommended ? `，超過建議的 ${recommended} 字元` : ''}
    </span>
  );
}
function DynamicField({ f, value, onChange, media, entries, models }: any) {
  const id = 'field-' + f.key;
  const helpId = f.help?.trim() ? id + '-help' : undefined;
  const targetModel = (models as ContentModel[] | undefined)?.find((m) => m.key === f.target);
  let input;
  if (f.type === 'boolean')
    input = (
      <input
        id={id}
        type="checkbox"
        aria-describedby={helpId}
        checked={!!value}
        onChange={(e) => onChange(e.target.checked)}
      />
    );
  else if (f.type === 'select')
    input = (
      <select
        id={id}
        aria-describedby={helpId}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
      >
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
        aria-describedby={helpId}
        multiple={f.multiple}
        value={value ?? (f.multiple ? [] : '')}
        onChange={(e) =>
          onChange(
            f.multiple ? Array.from(e.target.selectedOptions).map((o) => o.value) : e.target.value,
          )
        }
      >
        {!f.multiple && (
          <option value="">{targetModel ? `選擇${targetModel.name}` : '選擇關聯內容'}</option>
        )}
        {entries.map((e: any) => (
          <option key={e.id} value={e.id}>
            {entryDisplayName(e, targetModel)}
          </option>
        ))}
      </select>
    );
  else if (f.type === 'richtext') input = <RichInput value={value ?? ''} onChange={onChange} />;
  else
    input = (
      <input
        id={id}
        aria-describedby={helpId}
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
  // Rich text and media pickers have no single input to describe: the group carries the help.
  const grouped = ['richtext', 'image', 'file'].includes(f.type);
  return (
    <div
      className="field"
      {...(grouped
        ? { role: 'group', 'aria-labelledby': id + '-label', 'aria-describedby': helpId }
        : {})}
    >
      <label htmlFor={id} id={id + '-label'}>
        {f.label}
        {f.required && <span className="required"> *</span>}
        {f.public === false && (
          <span className="locale-chip" title="不會顯示在網站上">
            僅限內部
          </span>
        )}
      </label>
      {helpId && (
        <small id={helpId} className="field-help">
          {f.help.trim()}
        </small>
      )}
      {input}
    </div>
  );
}
function Team({ user, report, notify }: any) {
  const [items, setItems] = useState<any[]>([]),
    [form, setForm] = useState<any>(null),
    [baseline, setBaseline] = useState(''),
    [resetTarget, setResetTarget] = useState<any>(null),
    [resetPassword, setResetPassword] = useState('');
  // A closed form (null) is never dirty, even if the last baseline is still stored.
  useUnsaved(form, form ? baseline : '');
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
        description="管理可以登入後台的成員。每位成員的角色決定他能使用哪些功能；停用的成員無法登入。"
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
                aria-describedby="role-help"
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                {(user.role === 'BUILDER' ? ['EDITOR', 'ADMIN', 'BUILDER'] : ['EDITOR']).map(
                  (role) => (
                    <option key={role} value={role}>
                      {ROLE_LABELS[role]}
                    </option>
                  ),
                )}
              </select>
            </label>
          </div>
          <ul id="role-help" className="role-help" aria-label="各角色可以做什麼">
            {(user.role === 'BUILDER' ? ['EDITOR', 'ADMIN', 'BUILDER'] : ['EDITOR']).map((role) => (
              <li key={role} className={form.role === role ? 'is-selected' : ''}>
                <strong>{ROLE_LABELS[role]}</strong>：{ROLE_DESCRIPTIONS[role]}
              </li>
            ))}
            {user.role !== 'BUILDER' && (
              <li className="muted">企業管理者只能新增企業編輯者；其他角色請洽建置人員。</li>
            )}
          </ul>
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
                <td title={ROLE_DESCRIPTIONS[u.role]}>{ROLE_LABELS[u.role] ?? u.role}</td>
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
        description="網站上聯絡表單送出的訊息會出現在這裡。可將每則詢問標記為「未讀」、「處理中」或「已完成」，方便團隊追蹤。"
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
/** People-facing names of the audit action codes written by the API (unknown codes show as is). */
const AUDIT_ACTIONS: Record<string, string> = {
  'content.save': '儲存草稿',
  'content.publish': '發布',
  'content.unpublish': '下架',
  'content.archive': '封存',
  'content.restore': '還原',
  'model.create': '建立內容模型',
  'model.update': '修改內容模型',
  'pages.reorder': '調整頁面排序',
  'navigation.reorder': '調整選單排序',
};
const auditAction = (code: string) =>
  AUDIT_ACTIONS[code] ?? (code.endsWith('.reorder') ? '調整排序' : code);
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
        description="最近 100 筆內容與內容模型的異動：誰在什麼時候儲存、發布、下架、封存或調整了哪個項目。"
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
                <td data-label="操作">
                  <span title={i.action}>{auditAction(i.action)}</span>
                </td>
                <td data-label="項目">
                  <div className="audit-subject">
                    {i.subject && i.subject.kind !== 'missing' ? (
                      <>
                        <strong>{i.subject.name ?? '未命名'}</strong>
                        <small className="muted">
                          {i.subject.kind === 'model' ? '內容模型' : i.subject.model}
                        </small>
                      </>
                    ) : (
                      <span className="muted">已刪除的項目</span>
                    )}
                    <details>
                      <summary>識別碼</summary>
                      <code>{i.subjectId}</code>
                    </details>
                  </div>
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
