import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import {
  adminRouteLeavesForm,
  formatAdminRoute,
  parseAdminRoute,
  type AdminRoute,
} from '@silver/contracts';
import { confirmLeave } from './unsaved';

/** Admin base path from Vite's `base` (`/` in development, `/admin/` in the Docker build). */
export const ADMIN_BASE: string = import.meta.env?.BASE_URL ?? '/';
export const routeHref = (route: AdminRoute) => formatAdminRoute(route, ADMIN_BASE);
const currentRoute = () =>
  parseAdminRoute(window.location.pathname + window.location.search, ADMIN_BASE);

type NavigateOptions = {
  /** Replace the current history entry instead of adding one. */
  replace?: boolean;
  /** Ask before discarding unsaved changes (default); skip when the caller already asked. */
  guard?: boolean;
  /** `history.state` of the new entry. */
  state?: unknown;
};
type Router = {
  route: AdminRoute;
  /** Go to a route; returns false when the user chose to stay with unsaved changes. */
  navigate: (to: AdminRoute, options?: NavigateOptions) => boolean;
  /** `href` + click handler for a real link (modified clicks still open a new tab). */
  link: (to: AdminRoute) => {
    href: string;
    onClick: (event: MouseEvent<HTMLAnchorElement>) => void;
  };
};
const RouterContext = createContext<Router | null>(null);

export function RouterProvider({ children }: { children: ReactNode }) {
  const [route, setRoute] = useState<AdminRoute>(currentRoute);
  const current = useRef(route);
  const navigate = useCallback((to: AdminRoute, options: NavigateOptions = {}) => {
    const { replace = false, guard = true, state = null } = options;
    if (guard && adminRouteLeavesForm(current.current, to) && !confirmLeave()) return false;
    const url = routeHref(to);
    const here = window.location.pathname + window.location.search;
    if (replace) window.history.replaceState(state, '', url);
    else if (url !== here) window.history.pushState(state, '', url);
    current.current = to;
    setRoute(to);
    return true;
  }, []);
  useEffect(() => {
    const onPopState = () => {
      const next = currentRoute();
      const previous = current.current;
      // Back/forward already moved the URL: put it back if the user keeps the unsaved edits.
      if (adminRouteLeavesForm(previous, next) && !confirmLeave()) {
        window.history.pushState(null, '', routeHref(previous));
        return;
      }
      current.current = next;
      setRoute(next);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const value = useMemo<Router>(
    () => ({
      route,
      navigate,
      link: (to) => ({
        href: routeHref(to),
        onClick: (event) => {
          if (
            event.defaultPrevented ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
          )
            return;
          event.preventDefault();
          navigate(to);
        },
      }),
    }),
    [route, navigate],
  );
  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter() {
  const router = useContext(RouterContext);
  if (!router) throw new Error('useRouter must be used inside RouterProvider');
  return router;
}
