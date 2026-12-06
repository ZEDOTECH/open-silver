import { Puck, type Data, type Overrides } from '@puckeditor/core';
import '@puckeditor/core/puck.css';
import { useMemo, useState } from 'react';
import type { SiteTheme } from '@silver/contracts';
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

// Stable module-level overrides: Puck remounts overridden parts when these identities change.
const overrides: Partial<Overrides> = {
  iframe: CanvasIframe,
  headerActions: ({ children }) => (
    <>
      <ThemeSwitcher />
      {children}
    </>
  ),
};
// Site styles are injected by CanvasIframe; mirroring the admin styles would distort the canvas.
const iframe = { syncHostStyles: false };

export function PageEditor({
  locale,
  value,
  onChange,
  onClose,
  onSave,
}: {
  locale: string;
  value: any;
  onChange: (v: any) => void;
  onClose: () => void;
  onSave: (v: any) => Promise<void>;
}) {
  const [error, setError] = useState('');
  const [theme, setThemeState] = useState<SiteTheme>(storedTheme);
  const frame = useSiteFrame(locale);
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
  const canvas = useMemo(() => ({ theme, locale, ...frame }), [theme, locale, frame]);
  const data: Data = value
    ? { content: value.content, root: value.root }
    : { content: [], root: { props: { brand: 'forest', font: 'sans' } } };
  return (
    <ThemeContext.Provider value={themeState}>
      <CanvasProvider value={canvas}>
        <div className="editor-overlay">
          <div className="editor-bar">
            <button onClick={onClose}>← 返回內容</button>
            <span>頁面編輯器 · 拖拉品牌元件，自由組合內容</span>
            {error && <strong role="alert">{error}</strong>}
          </div>
          <Puck
            dictionary={dictionary}
            config={editorConfig}
            data={data}
            iframe={iframe}
            overrides={overrides}
            onChange={(d) => onChange(toPage(d))}
            onPublish={async (d) => {
              try {
                await onSave(toPage(d));
                setError('草稿已儲存；返回內容後可發布。');
              } catch (e) {
                setError((e as Error).message);
              }
            }}
            viewports={[
              { width: 1280, height: 'auto', label: '桌面' },
              { width: 390, height: 'auto', label: '手機' },
            ]}
          />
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
