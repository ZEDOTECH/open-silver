import { Button, Puck, useGetPuck, type Data, type Overrides } from '@puckeditor/core';
import '@puckeditor/core/puck.css';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { PublishStatus, SiteTheme } from '@silver/contracts';
import { localeName, StatusPill } from './status';
import { dictionary } from './editor-dictionary';
import { editorConfig } from './editor-config';
import {
  CanvasProvider,
  rememberTheme,
  storedTheme,
  ThemeContext,
  ThemeSwitcher,
  useSiteFrame,
} from './canvas';
import { CanvasIframe } from './canvas-iframe';

/** What the header actions need from the surrounding editor (provided below Puck's overrides). */
type EditorActions = {
  locale: string;
  status: PublishStatus | null;
  dirty: boolean;
  busy: boolean;
  save: (page: any) => void;
  preview: (page: any) => void;
  publish: (page: any) => void;
};
const ActionsContext = createContext<EditorActions | null>(null);
function HeaderActions(_: { children: ReactNode }) {
  const actions = useContext(ActionsContext);
  const getPuck = useGetPuck();
  if (!actions) return <></>;
  const page = () => toPage(getPuck().appState.data);
  return (
    <>
      <span className="editor-status" title={actions.dirty ? '有尚未儲存的修改' : undefined}>
        <StatusPill status={actions.status ?? 'draft'} locale={actions.locale} />
        {actions.dirty && <i aria-label="有尚未儲存的修改">未儲存</i>}
      </span>
      <ThemeSwitcher />
      <Button variant="secondary" disabled={actions.busy} onClick={() => actions.preview(page())}>
        預覽
      </Button>
      <Button variant="secondary" disabled={actions.busy} onClick={() => actions.save(page())}>
        儲存頁面草稿
      </Button>
      <Button variant="primary" disabled={actions.busy} onClick={() => actions.publish(page())}>
        發布
      </Button>
    </>
  );
}
// Stable module-level overrides: Puck remounts overridden parts when these identities change.
const overrides: Partial<Overrides> = {
  iframe: CanvasIframe,
  headerActions: HeaderActions,
};
// Site styles are injected by CanvasIframe; mirroring the admin styles would distort the canvas.
const iframe = { syncHostStyles: false };

export function PageEditor({
  locale,
  value,
  status,
  dirty,
  liveUrl,
  onChange,
  onClose,
  onSave,
  onPreview,
  onPublish,
  onEditLayout,
}: {
  locale: string;
  value: any;
  /** Publication state of this locale (null before the entry is first saved). */
  status: PublishStatus | null;
  /** The page has edits that are not saved as a draft yet. */
  dirty: boolean;
  /** Live URL of this locale in the given design, or null when it is not published. */
  liveUrl: (theme: SiteTheme) => string | null;
  onChange: (v: any) => void;
  onClose: () => void;
  /** These reuse the entry form's save/preview/publish paths (same revision checks). */
  onSave: (v: any) => Promise<void>;
  onPreview: (v: any, theme: SiteTheme) => Promise<void>;
  onPublish: (v: any) => Promise<void>;
  /** Leave for the shared header/footer screen (asks first when there are unsaved edits). */
  onEditLayout: () => void;
}) {
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [theme, setThemeState] = useState<SiteTheme>(storedTheme);
  const frame = useSiteFrame(locale);
  // The editor overlays the form; start at the top even when the page was scrolled (or a deep link
  // restored a scroll position), otherwise its header and canvas sit above the viewport.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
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
  const canvas = useMemo(
    () => ({ theme, locale, ...frame, editLayout: onEditLayout }),
    [theme, locale, frame, onEditLayout],
  );
  async function run(task: () => Promise<string | null>) {
    if (busy) return;
    setBusy(true);
    try {
      const text = await task();
      if (text) setMessage({ text });
    } catch (e) {
      setMessage({ text: (e as Error).message, error: true });
    } finally {
      setBusy(false);
    }
  }
  const language = locale === 'en' ? '英文' : '繁體中文';
  const actions: EditorActions = {
    locale,
    status,
    dirty,
    busy,
    save: (page) =>
      run(async () => {
        await onSave(page);
        return status === 'published' || status === 'changed'
          ? '草稿已儲存；線上版本不變，按「發布」後更新網站。'
          : '草稿已儲存；按「發布」後才會公開。';
      }),
    preview: (page) =>
      run(async () => {
        await onPreview(page, theme);
        return '草稿已儲存，已在新分頁開啟預覽。';
      }),
    publish: (page) =>
      run(async () => {
        if (
          !window.confirm(
            `發布${language}版本？
目前的編輯會先儲存，發布後網站立即更新。`,
          )
        )
          return null;
        await onPublish(page);
        return `已發布${language}版本，網站已更新。`;
      }),
  };
  const url = liveUrl(theme);
  const data: Data = value
    ? { content: value.content, root: value.root }
    : { content: [], root: { props: { brand: 'forest', font: 'sans' } } };
  return (
    <ThemeContext.Provider value={themeState}>
      <CanvasProvider value={canvas}>
        <div className="editor-overlay">
          <div className="editor-bar">
            <button onClick={onClose}>← 返回內容</button>
            <span>
              頁面編輯器 · {localeName(locale)} ·
              中間區域是這一頁的內容；虛線框住的頁首與頁尾為全站共用，請在「頁首與頁尾」修改
            </span>
            {message && (
              <strong
                role={message.error ? 'alert' : 'status'}
                className={message.error ? 'error' : ''}
              >
                {message.text}
              </strong>
            )}
            {url && (
              <a href={url} target="_blank" rel="noopener noreferrer">
                在網站上查看 ↗
              </a>
            )}
          </div>
          <ActionsContext.Provider value={actions}>
            <Puck
              dictionary={dictionary}
              config={editorConfig}
              data={data}
              iframe={iframe}
              overrides={overrides}
              onChange={(d) => onChange(toPage(d))}
              viewports={[
                { width: 1280, height: 'auto', label: '桌面' },
                { width: 390, height: 'auto', label: '手機' },
              ]}
            />
          </ActionsContext.Provider>
        </div>
      </CanvasProvider>
    </ThemeContext.Provider>
  );
}
// Puck adds editor-only metadata (including the root id). Keep it out of the API contract.
function toPage(data: Data) {
  const block = (b: any): any => ({
    type: b.type,
    props: {
      ...b.props,
      ...(b.type === 'Columns'
        ? { left: (b.props.left ?? []).map(block), right: (b.props.right ?? []).map(block) }
        : {}),
    },
  });
  const root = data.root.props as any;
  return {
    schemaVersion: 1,
    root: { props: { brand: root.brand ?? 'forest', font: root.font ?? 'sans' } },
    content: data.content.map(block),
  };
}
