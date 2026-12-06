'use client';
import { useState } from 'react';
import { ContactFormView, contactFormDefaults, type ContactFormLabels } from '@silver/blocks';
export function Contact({
  api,
  english,
  labels = {},
}: {
  api: string;
  english: boolean;
  /** The block's configurable texts (empty values use the defaults). */
  labels?: ContactFormLabels;
}) {
  const [status, setStatus] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <ContactFormView
      english={english}
      labels={labels}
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
          setStatus(labels.successMessage || contactFormDefaults(english).successMessage);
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
