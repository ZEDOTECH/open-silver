import { useState } from 'react';
import { api, send } from './api';
import { useUnsaved } from './unsaved';

export function Account({ user, report, notify }: any) {
  const empty = { currentPassword: '', newPassword: '', confirmPassword: '' };
  const [form, setForm] = useState(empty),
    [busy, setBusy] = useState(false);
  useUnsaved(form, JSON.stringify(empty));
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>我的帳號</h1>
          <p>
            {user.name} · {user.email} ·{' '}
            {({ BUILDER: '建置人員', ADMIN: '企業管理者', EDITOR: '企業編輯者' } as any)[
              user.role
            ] ?? user.role}
          </p>
          <p className="muted">
            你可以在這裡變更自己的登入密碼，變更後其他裝置會自動登出。姓名、電子信箱與角色無法自行修改。
          </p>
        </div>
      </div>
      <form
        className="panel form-panel"
        onSubmit={async (event) => {
          event.preventDefault();
          if (form.newPassword !== form.confirmPassword) {
            report(new Error('兩次輸入的新密碼不同'));
            return;
          }
          setBusy(true);
          try {
            await api(
              'admin/password',
              send('POST', {
                currentPassword: form.currentPassword,
                newPassword: form.newPassword,
              }),
            );
            setForm(empty);
            notify('密碼已更新，其他裝置的工作階段已登出');
          } catch (e) {
            report(e);
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2>變更密碼</h2>
        <label>
          目前密碼
          <input
            type="password"
            autoComplete="current-password"
            required
            value={form.currentPassword}
            onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
          />
        </label>
        <label>
          新密碼（至少 12 字元）
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={128}
            value={form.newPassword}
            onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
          />
        </label>
        <label>
          再次輸入新密碼
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={128}
            value={form.confirmPassword}
            onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
          />
        </label>
        <button className="button" disabled={busy}>
          更新密碼
        </button>
      </form>
    </>
  );
}
