'use client';
import { useEffect, useState } from 'react';
import { adminRouteAllowed, formatAdminRoute, type AdminRoute } from '@silver/contracts';

/** Set by the API next to the session cookie on admin sign-in; carries no secret. */
const HINT_COOKIE = 'silver_editor';

/**
 * "Edit this page" link for people signed in to the admin. Renders nothing on the server and for
 * ordinary visitors (no hint cookie → no request), so their HTML and layout never change. With the
 * hint, the session is confirmed with the admin API before the link appears.
 */
export function EditThisPage({
  adminUrl,
  api,
  target,
  english,
}: {
  /** Admin base URL (`PUBLIC_ADMIN_URL`), e.g. `http://localhost:5173` or `/admin`. */
  adminUrl: string;
  /** Public API origin. */
  api: string;
  /** Admin screen for what this page shows. */
  target: AdminRoute;
  english: boolean;
}) {
  const [href, setHref] = useState<string | null>(null);
  const key = JSON.stringify(target);
  useEffect(() => {
    setHref(null);
    if (!document.cookie.split(';').some((c) => c.trim().startsWith(HINT_COOKIE + '='))) return;
    const controller = new AbortController();
    fetch(api.replace(/\/+$/, '') + '/api/v1/admin/me', {
      credentials: 'include',
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((r) => {
        const role = r?.data?.role;
        if (role && adminRouteAllowed(target, role)) setHref(formatAdminRoute(target, adminUrl));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [adminUrl, api, key]);
  if (!href) return null;
  return (
    <a className="staff-edit" href={href}>
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
      {english ? 'Edit this page' : '編輯此頁'}
    </a>
  );
}
