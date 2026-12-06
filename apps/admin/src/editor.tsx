import { Puck, type Config, type Data } from '@puckeditor/core';
import '@puckeditor/core/puck.css';
import { API, api } from './api';
import { useEffect, useState, createContext, useContext } from 'react';
const EditorLocale = createContext('zh-TW');
import { dictionary } from './editor-dictionary';
import { RichInput } from './rich-input';
import { AssetPicker } from './asset-picker';
const text = (label: string) => ({ type: 'text' as const, label });
const textarea = (label: string) => ({ type: 'textarea' as const, label });
const choices = (label: string, values: string[]) => ({
  type: 'select' as const,
  label,
  options: values.map((value) => ({ label: value, value })),
});
const common = {
  tone: choices('色調', ['light', 'brand', 'dark']),
  spacing: choices('留白', ['compact', 'normal', 'generous']),
};
const media = {
  type: 'custom' as const,
  label: '圖片',
  render: ({ value, onChange }: any) => <AssetPicker value={value ?? ''} onChange={onChange} />,
};
function ModelField({ value, onChange }: any) {
  const [models, setModels] = useState<any[]>([]);
  useEffect(() => {
    api('admin/models')
      .then((r) => setModels(r.data))
      .catch(() => {});
  }, []);
  return (
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">選擇內容類型</option>
      {models
        .filter((m) => !m.singleton)
        .map((m) => (
          <option key={m.key} value={m.key}>
            {m.name}
          </option>
        ))}
    </select>
  );
}
function PreviewList(p: any) {
  const locale = useContext(EditorLocale);
  const [items, setItems] = useState<any[]>([]);
  useEffect(() => {
    api(`content/${p.model}?pageSize=${p.limit}&locale=${locale}`)
      .then((r) => setItems(r.data))
      .catch(() => setItems([]));
  }, [p.model, p.limit, locale]);
  return (
    <section className="block-preview">
      <h2>{p.title}</h2>
      <div className="preview-cards">
        {items.map((i) => (
          <article key={i.id}>
            <h3>{String(i.data[p.titleField] ?? '')}</h3>
            <p>{String(i.data[p.summaryField] ?? '')}</p>
          </article>
        ))}
      </div>
      <small>列表預覽顯示已發布資料</small>
    </section>
  );
}
export const editorConfig: Config<any> = {
  root: {
    fields: {
      brand: choices('品牌色', ['forest', 'navy', 'clay']),
      font: choices('字體', ['sans', 'serif']),
    },
    defaultProps: { brand: 'forest', font: 'sans' },
    render: ({ children, brand, font }: any) => (
      <div className={`canvas-page brand-${brand} font-${font}`}>{children}</div>
    ),
  },
  components: {
    Hero: {
      label: '主視覺',
      fields: {
        eyebrow: text('引言'),
        title: textarea('標題'),
        body: textarea('內文'),
        button: text('按鈕文字'),
        href: text('連結'),
        ...common,
      },
      defaultProps: {
        eyebrow: '為每一種可能',
        title: '讓好的想法，成為日常。',
        body: '在這裡說說你的品牌。',
        button: '了解更多',
        href: '/content/products',
      },
      render: (p: any) => (
        <section className="block-preview hero-preview">
          <small>{p.eyebrow}</small>
          <h1>{p.title}</h1>
          <p>{p.body}</p>
          <span className="button">{p.button}</span>
        </section>
      ),
    },
    Image: {
      label: '圖片／封面',
      fields: { image: media, alt: text('圖片說明'), ...common },
      defaultProps: { image: '', alt: '' },
      render: (p: any) => (
        <section className="block-preview">
          {p.image ? (
            <img src={`${API}/api/v1/admin/media/${p.image}/file`} alt={p.alt} />
          ) : (
            <div className="image-placeholder">選擇圖片</div>
          )}
        </section>
      ),
    },
    ImageText: {
      label: '圖文',
      fields: {
        title: text('標題'),
        body: textarea('內文'),
        image: media,
        alt: text('圖片說明'),
        ...common,
      },
      defaultProps: { title: '用心，成就不同', body: '介紹你的服務與理念。', image: '', alt: '' },
      render: (p: any) => (
        <section className="block-preview preview-cards">
          {p.image ? (
            <img src={`${API}/api/v1/admin/media/${p.image}/file`} alt={p.alt} />
          ) : (
            <div className="image-placeholder">圖片</div>
          )}
          <div>
            <h2>{p.title}</h2>
            <p>{p.body}</p>
          </div>
        </section>
      ),
    },
    RichText: {
      label: '富文字',
      fields: {
        html: {
          type: 'custom',
          label: '內文',
          render: ({ value, onChange }: any) => (
            <RichInput value={value ?? ''} onChange={onChange} />
          ),
        },
        ...common,
      },
      defaultProps: { html: '<h2>從理解開始</h2><p>分享你的故事。</p>' },
      render: (p: any) => (
        <section className="block-preview">
          <SafeHtml html={p.html} />
        </section>
      ),
    },
    Gallery: {
      label: '圖片集',
      fields: {
        title: text('標題'),
        images: {
          type: 'array',
          label: '圖片',
          arrayFields: { image: media, alt: text('圖片說明') },
        },
        ...common,
      },
      defaultProps: { title: '細節之間', images: [] },
      render: (p: any) => (
        <section className="block-preview">
          <h2>{p.title}</h2>
          <div className="preview-cards">
            {p.images.map((i: any, n: number) => (
              <img key={n} src={`${API}/api/v1/admin/media/${i.image}/file`} alt={i.alt} />
            ))}
          </div>
        </section>
      ),
    },
    Button: {
      label: '按鈕',
      fields: { label: text('文字'), href: text('連結'), ...common },
      defaultProps: { label: '了解更多', href: '/' },
      render: (p: any) => (
        <section className="block-preview">
          <span className="button">{p.label}</span>
        </section>
      ),
    },
    FAQ: {
      label: '常見問題',
      fields: {
        title: text('標題'),
        items: {
          type: 'array',
          label: '問答',
          arrayFields: { question: text('問題'), answer: textarea('回答') },
        },
        ...common,
      },
      defaultProps: {
        title: '常見問題',
        items: [{ question: '如何開始合作？', answer: '透過聯絡表單告訴我們你的需求。' }],
      },
      render: (p: any) => (
        <section className="block-preview">
          <h2>{p.title}</h2>
          {p.items.map((i: any, n: number) => (
            <div key={n}>
              <h3>{i.question}</h3>
              <p>{i.answer}</p>
            </div>
          ))}
        </section>
      ),
    },
    ContentList: {
      label: '內容列表',
      fields: {
        title: text('標題'),
        model: { type: 'custom', label: '內容類型', render: ModelField },
        titleField: text('標題欄位'),
        imageField: text('圖片欄位'),
        summaryField: text('摘要欄位'),
        linkField: text('連結欄位（留空使用詳情頁）'),
        limit: { type: 'number', label: '顯示筆數', min: 1, max: 24 },
        ...common,
      },
      defaultProps: {
        title: '精選內容',
        model: 'products',
        titleField: 'title',
        imageField: 'image',
        summaryField: 'summary',
        linkField: '',
        limit: 3,
      },
      render: PreviewList,
    },
    ContactForm: {
      label: '聯絡表單',
      fields: { title: text('標題'), body: textarea('說明'), ...common },
      defaultProps: { title: '一起，讓想法成真。', body: '告訴我們你的需求。' },
      render: (p: any) => (
        <section className="block-preview">
          <h2>{p.title}</h2>
          <p>{p.body}</p>
          <div className="fake-input">姓名</div>
          <div className="fake-input">電子信箱</div>
          <div className="fake-input">你的需求</div>
        </section>
      ),
    },
    Columns: {
      label: '欄位容器',
      fields: {
        ratio: choices('欄寬', ['equal', 'wide-left', 'wide-right']),
        left: { type: 'slot' },
        right: { type: 'slot' },
        ...common,
      },
      defaultProps: { ratio: 'equal', left: [], right: [] },
      render: ({ left: Left, right: Right, ratio }: any) => (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns:
              ratio === 'wide-left' ? '2fr 1fr' : ratio === 'wide-right' ? '1fr 2fr' : '1fr 1fr',
            gap: 16,
            padding: 16,
          }}
        >
          <Left />
          <Right />
        </div>
      ),
    },
  },
};
for (const component of Object.values(editorConfig.components)) {
  const Render = component.render;
  component.render = (props: any) => (
    <div
      className={`preview-tone-${props.tone ?? 'light'} preview-space-${props.spacing ?? 'normal'}`}
    >
      <Render {...props} />
    </div>
  );
}
// Editor HTML is never inserted unsanitized; DOMParser allowlists formatting locally.
function SafeHtml({ html }: { html: string }) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const el of Array.from(doc.body.querySelectorAll('*'))) {
    if (
      !['P', 'BR', 'STRONG', 'EM', 'U', 'H2', 'H3', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'A'].includes(
        el.tagName,
      )
    ) {
      el.replaceWith(...Array.from(el.childNodes));
      continue;
    }
    for (const attr of Array.from(el.attributes)) el.removeAttribute(attr.name);
  }
  return <div dangerouslySetInnerHTML={{ __html: doc.body.innerHTML }} />;
}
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
  const data: Data = value
    ? { content: value.content, root: value.root }
    : { content: [], root: { props: { brand: 'forest', font: 'sans' } } };
  return (
    <EditorLocale.Provider value={locale}>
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
    </EditorLocale.Provider>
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
