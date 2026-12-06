'use client';
import { useState } from 'react';
export function Contact({ api, english }: { api: string; english: boolean }) {
  const [status, setStatus] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <form
      className="contact-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const d = new FormData(form);
        setBusy(true);
        setStatus('');
        try {
          const response = await fetch(api + '/api/v1/inquiries', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(Object.fromEntries(d)),
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error?.message ?? 'Unable to send');
          setStatus(
            english ? 'Thank you. Your message has been received.' : '謝謝你，我們已收到你的訊息。',
          );
          form.reset();
        } catch (e) {
          setStatus((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="form-row">
        <label>
          {english ? 'Your name' : '姓名'}
          <input name="name" autoComplete="name" required maxLength={100} />
        </label>
        <label>
          {english ? 'Email address' : '電子信箱'}
          <input name="email" type="email" autoComplete="email" required maxLength={254} />
        </label>
      </div>
      <label>
        {english ? 'What are you thinking about?' : '告訴我們你的想法'}
        <textarea name="message" required minLength={5} maxLength={5000} rows={3} />
      </label>
      <div className="honeypot" aria-hidden="true">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <button className="cta" disabled={busy}>
        {busy
          ? english
            ? 'Sending…'
            : '傳送中…'
          : english
            ? 'Start a conversation ↗'
            : '開始對話 ↗'}
      </button>
      <p role="status" className="form-status">
        {status}
      </p>
    </form>
  );
}
