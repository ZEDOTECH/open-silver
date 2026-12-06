import { isValidElement } from 'react';
import type { ComponentConfig, Config, Field } from '@puckeditor/core';
import {
  BLOCK_SPACINGS,
  BLOCK_TONES,
  COLUMN_RATIOS,
  PAGE_BRANDS,
  PAGE_FONTS,
  type BlockFieldsOf,
  type BlockType,
  type ContentModel,
  type FieldDefinition,
} from '@silver/contracts';
import {
  ButtonBlock,
  ColumnsBlock,
  ContactFormBlock,
  ContentListBlock,
  FAQBlock,
  GalleryBlock,
  HeroBlock,
  ImageBlock,
  ImageTextBlock,
  RichTextBlock,
} from '@silver/blocks';
import { CanvasFrame, loadModels, useBlockEnv, useCanvas, usePublishedItems } from './canvas';
import { RichInput } from './rich-input';
import { AssetPicker } from './asset-picker';

/** Text fields marked `inline` can also be edited directly on the canvas. */
const text = (label: string, inline = false) => ({
  type: 'text' as const,
  label,
  ...(inline ? { contentEditable: true } : {}),
});
/**
 * Optional text with a built-in default: the placeholder shows the default, which the block renders
 * while the field is empty.
 */
const optionalText = (label: string, placeholder: string, inline = false) => ({
  ...text(label, inline),
  placeholder,
});
const optionalTextarea = (label: string, placeholder: string) => ({
  type: 'textarea' as const,
  label,
  placeholder,
});
const toggle = (label: string) => ({
  type: 'radio' as const,
  label,
  options: [
    { label: '顯示', value: true },
    { label: '隱藏', value: false },
  ],
});
const textarea = (label: string, inline = false) => ({
  type: 'textarea' as const,
  label,
  ...(inline ? { contentEditable: true } : {}),
});
const choices = (label: string, values: readonly string[]) => ({
  type: 'select' as const,
  label,
  options: values.map((value) => ({ label: value, value })),
});
const common = {
  tone: choices('色調', BLOCK_TONES),
  spacing: choices('留白', BLOCK_SPACINGS),
};
const media = {
  type: 'custom' as const,
  label: '圖片',
  render: ({ value, onChange }: any) => <AssetPicker value={value ?? ''} onChange={onChange} />,
};

// ContentList field pickers: options come from the chosen model's field definitions.
const fieldOptions = (
  model: ContentModel | undefined,
  types: FieldDefinition['type'][],
  current: unknown,
  empty?: string,
) => {
  const options = (model?.fields ?? [])
    .filter((f) => types.includes(f.type))
    .map((f) => ({ label: `${f.label}（${f.key}）`, value: f.key }));
  if (empty !== undefined) options.unshift({ label: empty, value: '' });
  // Keep a stored value selectable even when the model no longer defines it.
  if (typeof current === 'string' && !options.some((o) => o.value === current))
    options.push({ label: current ? `${current}（未定義）` : (empty ?? '—'), value: current });
  return options;
};
async function contentListFields(data: { props: Record<string, unknown> }, fields: any) {
  let models: ContentModel[] = [];
  try {
    models = await loadModels();
  } catch {
    return fields;
  }
  const p = data.props;
  const model = models.find((m) => m.key === p.model);
  const select = (label: string, options: { label: string; value: string }[]) => ({
    type: 'select' as const,
    label,
    options,
  });
  const modelOptions = models
    .filter((m) => !m.singleton)
    .map((m) => ({ label: m.name, value: m.key }));
  if (typeof p.model === 'string' && !modelOptions.some((o) => o.value === p.model))
    modelOptions.unshift({
      label: p.model ? `${p.model}（未定義）` : '選擇內容類型',
      value: p.model,
    });
  return {
    ...fields,
    model: select('內容類型', modelOptions),
    titleField: select(
      '標題欄位',
      fieldOptions(model, ['text', 'select', 'number', 'date'], p.titleField),
    ),
    imageField: select('圖片欄位', fieldOptions(model, ['image'], p.imageField, '（不使用）')),
    summaryField: select(
      '摘要欄位',
      fieldOptions(model, ['text', 'select'], p.summaryField, '（不使用）'),
    ),
    linkField: select('連結欄位', fieldOptions(model, ['text'], p.linkField, '（使用詳情頁）')),
  };
}

/**
 * Puck turns an inline-editable field into an editing element even when its value is empty, which
 * would hide the block's built-in default text on the canvas. For the listed optional fields an
 * empty editing element is dropped, so the canvas shows the same default as the site (the field is
 * then edited in the sidebar until it has a value).
 */
function withDefaults(props: any, keys: readonly string[]) {
  const out = { ...props };
  for (const key of keys) {
    const value = out[key];
    if (isValidElement(value)) {
      const inner = (value.props as { value?: unknown }).value;
      if (inner === undefined || inner === null || inner === '') out[key] = undefined;
    }
  }
  return out;
}
const HERO_DEFAULT_TEXTS = ['note', 'scrollHint', 'artCaption', 'artIndex'] as const;
const LIST_DEFAULT_TEXTS = ['eyebrow', 'viewAllLabel', 'emptyText'] as const;
const CONTACT_DEFAULT_TEXTS = ['eyebrow'] as const;

function CanvasContentList(p: any) {
  const env = useBlockEnv();
  const { locale } = useCanvas();
  const items = usePublishedItems(p.model, Number(p.limit) || 3, locale);
  return <ContentListBlock {...withDefaults(p, LIST_DEFAULT_TEXTS)} items={items} env={env} />;
}
/** Render a shared block with the canvas environment. */
const withEnv = (Block: (props: any) => any, defaults: readonly string[] = []) =>
  function CanvasBlock(props: any) {
    return <Block {...withDefaults(props, defaults)} env={useBlockEnv()} />;
  };

type BlockConfig<K extends BlockType> = ComponentConfig<any> & {
  fields: Record<BlockFieldsOf<K> | 'tone' | 'spacing', Field>;
};
/** One Puck component per block type in @silver/contracts, rendered by the shared @silver/blocks. */
const components: { [K in BlockType]: BlockConfig<K> } = {
  Hero: {
    label: '主視覺',
    fields: {
      eyebrow: text('引言', true),
      title: textarea('標題', true),
      body: textarea('內文', true),
      button: text('按鈕文字', true),
      href: text('連結'),
      art: {
        type: 'select',
        label: '右側視覺',
        options: [
          { label: '幾何插畫（預設）', value: 'sculpture' },
          { label: '圖片', value: 'image' },
          { label: '不顯示（文字滿版）', value: 'none' },
        ],
      },
      image: { ...media, label: '視覺圖片' },
      alt: text('圖片說明'),
      ...common,
      note: optionalText('底部標註（留空使用預設）', '01 — IDEAS INTO IMPACT', true),
      scrollHint: optionalText('捲動提示（留空使用預設）', 'SCROLL TO EXPLORE ↓', true),
      artCaption: optionalText('視覺說明（留空使用預設）', 'FORM / MATERIAL / EVERYDAY', true),
      artIndex: optionalText('視覺編號（留空使用預設）', 'Z—01', true),
    },
    // The image fields only apply to the image artwork.
    resolveFields: (data, { fields }) => {
      const image = data.props.art === 'image';
      return {
        ...fields,
        image: { ...fields.image, visible: image },
        alt: { ...fields.alt, visible: image },
      };
    },
    defaultProps: {
      eyebrow: '為每一種可能',
      title: '讓好的想法，成為日常。',
      body: '在這裡說說你的品牌。',
      button: '了解更多',
      href: '/content/products',
      art: 'sculpture',
    },
    render: withEnv(HeroBlock, HERO_DEFAULT_TEXTS),
  },
  Image: {
    label: '圖片／封面',
    fields: { image: media, alt: text('圖片說明'), ...common },
    defaultProps: { image: '', alt: '' },
    render: withEnv(ImageBlock),
  },
  ImageText: {
    label: '圖文',
    fields: {
      title: text('標題', true),
      body: textarea('內文', true),
      image: media,
      alt: text('圖片說明'),
      ...common,
    },
    defaultProps: { title: '用心，成就不同', body: '介紹你的服務與理念。', image: '', alt: '' },
    render: withEnv(ImageTextBlock),
  },
  RichText: {
    label: '富文字',
    fields: {
      html: {
        type: 'custom',
        label: '內文',
        render: ({ value, onChange }: any) => <RichInput value={value ?? ''} onChange={onChange} />,
      },
      ...common,
    },
    defaultProps: { html: '<h2>從理解開始</h2><p>分享你的故事。</p>' },
    render: withEnv((p: any) => <RichTextBlock {...p} html={safeHtml(p.html ?? '')} />),
  },
  Gallery: {
    label: '圖片集',
    fields: {
      title: text('標題', true),
      images: {
        type: 'array',
        label: '圖片',
        arrayFields: { image: media, alt: text('圖片說明') },
      },
      ...common,
    },
    defaultProps: { title: '細節之間', images: [] },
    render: withEnv(GalleryBlock),
  },
  Button: {
    label: '按鈕',
    fields: { label: text('文字', true), href: text('連結'), ...common },
    defaultProps: { label: '了解更多', href: '/' },
    render: withEnv(ButtonBlock),
  },
  FAQ: {
    label: '常見問題',
    fields: {
      title: text('標題', true),
      items: {
        type: 'array',
        label: '問答',
        arrayFields: { question: text('問題', true), answer: textarea('回答', true) },
      },
      ...common,
    },
    defaultProps: {
      title: '常見問題',
      items: [{ question: '如何開始合作？', answer: '透過聯絡表單告訴我們你的需求。' }],
    },
    render: withEnv(FAQBlock),
  },
  ContentList: {
    label: '內容列表',
    fields: {
      title: text('標題', true),
      // Replaced by selects built from the content models (see resolveFields).
      model: text('內容類型'),
      titleField: text('標題欄位'),
      imageField: text('圖片欄位'),
      summaryField: text('摘要欄位'),
      linkField: text('連結欄位（留空使用詳情頁）'),
      limit: { type: 'number', label: '顯示筆數', min: 1, max: 24 },
      showViewAll: toggle('「查看全部」連結'),
      ...common,
      eyebrow: optionalText('標題上方小字（留空使用預設）', 'SELECTED / COLLECTION', true),
      viewAllLabel: optionalText('「查看全部」文字（留空使用預設）', '查看全部 / View all', true),
      emptyText: optionalTextarea(
        '沒有內容時的說明（留空使用預設）',
        '目前尚無已發布內容。 / No published content yet.',
      ),
    },
    resolveFields: (data, { fields }) => contentListFields(data, fields),
    defaultProps: {
      title: '精選內容',
      model: 'products',
      titleField: 'title',
      imageField: 'image',
      summaryField: 'summary',
      linkField: '',
      limit: 3,
      showViewAll: true,
    },
    render: CanvasContentList,
  },
  ContactForm: {
    label: '聯絡表單',
    fields: {
      title: text('標題', true),
      body: textarea('說明', true),
      ...common,
      eyebrow: optionalText('標題上方小字（留空使用預設）', 'LET’S TALK', true),
      // Form texts are edited here only: on the canvas they sit inside disabled form controls.
      nameLabel: optionalText('姓名欄標籤（留空使用預設）', '姓名 / Your name'),
      emailLabel: optionalText('信箱欄標籤（留空使用預設）', '電子信箱 / Email address'),
      messageLabel: optionalText(
        '訊息欄標籤（留空使用預設）',
        '告訴我們你的想法 / What are you thinking about?',
      ),
      submitLabel: optionalText(
        '送出按鈕文字（留空使用預設）',
        '開始對話 ↗ / Start a conversation ↗',
      ),
      successMessage: optionalTextarea(
        '送出成功訊息（留空使用預設）',
        '謝謝你，我們已收到你的訊息。 / Thank you. Your message has been received.',
      ),
    },
    defaultProps: { title: '一起，讓想法成真。', body: '告訴我們你的需求。' },
    render: withEnv(ContactFormBlock, CONTACT_DEFAULT_TEXTS),
  },
  Columns: {
    label: '欄位容器',
    fields: {
      ratio: choices('欄寬', COLUMN_RATIOS),
      left: { type: 'slot' },
      right: { type: 'slot' },
      ...common,
    },
    defaultProps: { ratio: 'equal', left: [], right: [] },
    render: ({ left: Left, right: Right, ...p }: any) => (
      <ColumnsBlock {...p} left={<Left />} right={<Right />} />
    ),
  },
};

export const editorConfig: Config<any> = {
  root: {
    fields: {
      brand: choices('品牌色', PAGE_BRANDS),
      font: choices('字體', PAGE_FONTS),
    },
    defaultProps: { brand: 'forest', font: 'sans' },
    render: ({ children, brand, font }: any) => (
      <CanvasFrame brand={brand} font={font}>
        {children}
      </CanvasFrame>
    ),
  },
  components,
};

const allowedTags = [
  'P',
  'BR',
  'STRONG',
  'EM',
  'U',
  'H2',
  'H3',
  'UL',
  'OL',
  'LI',
  'BLOCKQUOTE',
  'A',
];
// Editor HTML is never inserted unsanitized; DOMParser allowlists formatting locally.
function safeHtml(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const el of Array.from(doc.body.querySelectorAll('*'))) {
    if (!allowedTags.includes(el.tagName)) {
      el.replaceWith(...Array.from(el.childNodes));
      continue;
    }
    for (const attr of Array.from(el.attributes)) el.removeAttribute(attr.name);
  }
  return doc.body.innerHTML;
}
