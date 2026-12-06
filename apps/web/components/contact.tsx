'use client';
import { useState } from 'react';
import { ContactFormView } from '@silver/blocks';
export function Contact({ api, english }: { api: string; english: boolean }) {
  const [status, setStatus] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <ContactFormView
      english={english}
      busy={busy}
      status={status}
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
    />
  );
}
