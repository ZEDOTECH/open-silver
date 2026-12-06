import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { FileText, LayoutTemplate, ListTree, Menu, Plus, Rows3 } from 'lucide-react';
import type { AdminRoute } from '@silver/contracts';
import { api } from './api';
import { useRouter } from './router';
import { translationStatus } from './status';

/** One sidebar link (a real link: modified clicks still open a new tab). */
export function Nav({
  icon: Icon,
  active,
  href,
  onClick,
  children,
  badge,
  title,
}: {
  icon: ComponentType<{ size?: number }>;
  active?: boolean;
  href: string;
  onClick: (event: React.MouseEvent<HTMLAnchorElement>) => void;
  children: ReactNode;
  /** Small marker after the label (e.g. a status dot). */
  badge?: ReactNode;
  title?: string;
}) {
  return (
    <a
      className={'nav-item ' + (active ? 'active' : '')}
      href={href}
      onClick={onClick}
      title={title}
      aria-current={active ? 'page' : undefined}
    >
      <Icon size={17} />
      <span>{children}</span>
      {badge}
      {active && <span className="nav-active-dot" />}
    </a>
  );
}

const PAGES_CHANGED = 'silver:pages-changed';
/** Tell the sidebar page list that general pages were created, renamed, reordered or archived. */
export function pagesChanged() {
  window.dispatchEvent(new Event(PAGES_CHANGED));
}

/** How many pages the sidebar lists before linking to the full list. */
const SIDEBAR_PAGES = 8;

/**
 * Sidebar group 「前台頁面」: the shared header/footer, the menu, and one link per general page
 * that opens it straight in the page editor.
 */
export function FrontendPagesNav() {
  const { route, link } = useRouter();
  const [pages, setPages] = useState<any[] | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Refetch (debounced, so a route change plus a save cost one request) when the path changes
  // or a page form reports a change.
  const pathKey =
    route.name === 'entry'
      ? `${route.model}/${route.id}`
      : route.name === 'screen'
        ? route.screen
        : route.name === 'list'
          ? route.model
          : route.path;
  useEffect(() => {
    let live = true;
    const fetchPages = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        api('admin/site-structure')
          .then((r) => live && setPages(r.data.pages))
          .catch(() => {
            // The sidebar keeps its last list; screens report their own errors.
          });
      }, 250);
    };
    fetchPages();
    window.addEventListener(PAGES_CHANGED, fetchPages);
    return () => {
      live = false;
      clearTimeout(timer.current);
      window.removeEventListener(PAGES_CHANGED, fetchPages);
    };
  }, [pathKey]);
  const screen = route.name === 'screen' ? route.screen : null;
  const pageEntry = route.name === 'entry' && route.model === 'pages' ? route : null;
  const shown = (pages ?? []).slice(0, SIDEBAR_PAGES);
  const allPagesItem = !!pages && pages.length > SIDEBAR_PAGES;
  const pagesList = route.name === 'list' && route.model === 'pages';
  // Pages not listed in the sidebar (and the page list when it has no item of its own) belong to
  // 「所有頁面與網址」.
  const otherPage =
    !!pageEntry && pageEntry.id !== null && !shown.some((p) => p.id === pageEntry.id);
  const structureActive = screen === 'structure' || otherPage || (pagesList && !allPagesItem);
  const editorRoute = (id: string): AdminRoute => ({
    name: 'entry',
    model: 'pages',
    id,
    locale: 'zh-TW',
    editor: true,
  });
  return (
    <>
      <div className="nav-caption spaced">前台頁面</div>
      <Nav
        icon={LayoutTemplate}
        active={screen === 'layout'}
        {...link({ name: 'screen', screen: 'layout' })}
      >
        頁首與頁尾
      </Nav>
      <Nav
        icon={Menu}
        active={screen === 'navigation'}
        {...link({ name: 'screen', screen: 'navigation' })}
      >
        導覽選單
      </Nav>
      <div className="nav-subcaption">各頁面內容</div>
      {shown.map((page) => {
        const title = page.translations.find((t: any) => t.locale === 'zh-TW')?.draft?.data?.title;
        const status = translationStatus(page, 'zh-TW');
        const note =
          status === 'draft' || status === null
            ? '尚未發布'
            : status === 'changed'
              ? '有未發布的修改'
              : '';
        return (
          <Nav
            key={page.id}
            icon={FileText}
            active={pageEntry?.id === page.id}
            title={`在頁面編輯器開啟「${title || '未命名'}」${note ? `（${note}）` : ''}`}
            badge={
              note ? (
                <i
                  className={'nav-status ' + (status === 'changed' ? 'blue' : 'amber')}
                  aria-label={note}
                />
              ) : undefined
            }
            {...link(editorRoute(page.id))}
          >
            {title || '未命名'}
          </Nav>
        );
      })}
      {allPagesItem && (
        <Nav icon={Rows3} active={pagesList} {...link({ name: 'list', model: 'pages' })}>
          查看全部頁面（{pages!.length}）
        </Nav>
      )}
      <Nav
        icon={Plus}
        active={!!pageEntry && pageEntry.id === null}
        {...link({ name: 'entry', model: 'pages', id: null, locale: 'zh-TW' })}
      >
        新增頁面
      </Nav>
      <Nav
        icon={ListTree}
        active={structureActive}
        {...link({ name: 'screen', screen: 'structure' })}
      >
        所有頁面與網址
      </Nav>
    </>
  );
}
