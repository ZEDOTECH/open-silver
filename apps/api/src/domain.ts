import { z } from 'zod';
import sanitizeHtml from 'sanitize-html';
// Type-only: block names/fields are defined once in @silver/contracts (the API never loads it at runtime).
import type { BlockPropsMap, BlockType } from '@silver/contracts';
export class DomainError extends Error {}
export const localeSchema = z.enum(['zh-TW', 'en']);
export const keySchema = z.string().regex(/^[a-z][a-z0-9_]{0,47}$/);
export const fieldSchema = z
  .object({
    key: keySchema,
    label: z.string().min(1).max(80),
    type: z.enum([
      'text',
      'richtext',
      'number',
      'boolean',
      'date',
      'select',
      'image',
      'file',
      'relation',
    ]),
    required: z.boolean().default(false),
    public: z.boolean().default(true),
    disabled: z.boolean().default(false),
    min: z.number().optional(),
    max: z.number().optional(),
    options: z.array(z.string().min(1).max(100)).max(100).optional(),
    target: keySchema.optional(),
    multiple: z.boolean().default(false),
    filterable: z.boolean().default(false),
    /** Guidance shown to editors under the field on the editing form. */
    help: z.string().trim().max(200).optional(),
  })
  .strict()
  .superRefine((f, c) => {
    if (f.min !== undefined && f.max !== undefined && f.min > f.max)
      c.addIssue({ code: 'custom', message: '最小值不可大於最大值' });
    if (f.type === 'select' && !f.options?.length)
      c.addIssue({ code: 'custom', message: '選項不可為空' });
    if (f.type === 'relation' && !f.target)
      c.addIssue({ code: 'custom', message: '關聯需指定內容類型' });
  });
export type Field = z.infer<typeof fieldSchema>;
export const modelSchema = z
  .object({
    key: keySchema,
    name: z.string().min(1).max(80),
    nameEn: z.string().max(80).optional(),
    singleton: z.boolean().default(false),
    fields: z.array(fieldSchema).max(60),
  })
  .strict()
  .superRefine((m, c) => {
    if (new Set(m.fields.map((f) => f.key)).size !== m.fields.length)
      c.addIssue({ code: 'custom', message: '欄位鍵不可重複' });
    if (m.fields.some((f) => ['__proto__', 'prototype', 'constructor'].includes(f.key)))
      c.addIssue({ code: 'custom', message: '保留欄位名稱' });
  });
export function cleanHtml(value: string) {
  return sanitizeHtml(value, {
    allowedTags: ['p', 'br', 'strong', 'em', 'u', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 'a'],
    // The admin editor's bold/italic buttons (execCommand) emit <b>/<i>; keep them as <strong>/<em>.
    transformTags: { b: 'strong', i: 'em' },
    allowedAttributes: { a: ['href', 'title'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowProtocolRelative: false,
  });
}
export function safeUrl(value: string) {
  return (
    value === '' ||
    (/^(https?:\/\/|mailto:|\/(?!\/)|#)/.test(value) && !/[\\\u0000-\u0020]/.test(value))
  );
}
const text = z.string().max(10000);
const url = z.string().max(2048).refine(safeUrl, '不安全的連結');
const mediaId = z.union([z.string().uuid(), z.literal('')]);
/** Optional short block texts (captions, labels); empty falls back to the built-in default. */
const label = z.string().max(200).optional();
const message = z.string().max(500).optional();
const base = {
  id: z.string().min(1).max(120),
  spacing: z.enum(['compact', 'normal', 'generous']).optional(),
  tone: z.enum(['light', 'brand', 'dark']).optional(),
};
export const blockProps = {
  Hero: z
    .object({
      ...base,
      eyebrow: text,
      title: text,
      body: text,
      button: text,
      href: url,
      art: z.enum(['sculpture', 'image', 'none']).optional(),
      image: mediaId.optional(),
      alt: label,
      note: label,
      scrollHint: label,
      artCaption: label,
      artIndex: label,
    })
    .strict(),
  ImageText: z.object({ ...base, title: text, body: text, image: mediaId, alt: text }).strict(),
  Image: z.object({ ...base, image: mediaId, alt: text }).strict(),
  RichText: z.object({ ...base, html: text.transform(cleanHtml) }).strict(),
  Gallery: z
    .object({
      ...base,
      title: text,
      images: z.array(z.object({ image: mediaId, alt: text }).strict()).max(24),
    })
    .strict(),
  Button: z.object({ ...base, label: text, href: url }).strict(),
  FAQ: z
    .object({
      ...base,
      title: text,
      items: z.array(z.object({ question: text, answer: text }).strict()).max(30),
    })
    .strict(),
  ContentList: z
    .object({
      ...base,
      title: text,
      model: keySchema,
      titleField: keySchema,
      imageField: z.string().max(48),
      summaryField: z.string().max(48),
      linkField: z.string().max(48),
      limit: z.number().int().min(1).max(24),
      showViewAll: z.boolean().optional(),
      eyebrow: label,
      viewAllLabel: label,
      emptyText: message,
    })
    .strict(),
  ContactForm: z
    .object({
      ...base,
      title: text,
      body: text,
      eyebrow: label,
      nameLabel: label,
      emailLabel: label,
      messageLabel: label,
      submitLabel: label,
      successMessage: message,
    })
    .strict(),
  Columns: z
    .object({
      ...base,
      ratio: z.enum(['equal', 'wide-left', 'wide-right']),
      left: z.array(z.unknown()),
      right: z.array(z.unknown()),
    })
    .strict(),
} satisfies { [K in BlockType]: z.ZodType };
type BlockKeyMismatch = {
  [K in BlockType]:
    | Exclude<keyof z.input<(typeof blockProps)[K]>, keyof BlockPropsMap[K]>
    | Exclude<keyof BlockPropsMap[K], keyof z.input<(typeof blockProps)[K]>>;
}[BlockType];
// Compile-time guard: every block schema accepts exactly the fields declared in @silver/contracts.
export const blockPropsMatchContracts: [BlockKeyMismatch] extends [never] ? true : never = true;
export type Page = { schemaVersion: 1; content: any[]; root: { props: Record<string, unknown> } };
export function validatePage(input: unknown): Page | null {
  if (input == null) return null;
  const p = z
    .object({
      schemaVersion: z.literal(1),
      content: z.array(z.unknown()).max(60),
      root: z
        .object({
          props: z
            .object({
              brand: z.enum(['forest', 'navy', 'clay']).default('forest'),
              font: z.enum(['sans', 'serif']).default('sans'),
            })
            .strict(),
        })
        .strict(),
    })
    .strict()
    .parse(input);
  let count = 0;
  const ids = new Set<string>();
  function block(b: unknown, depth = 0): any {
    if (depth > 3 || ++count > 100) throw new DomainError('頁面區塊過多或層級過深');
    const envelope = z.object({ type: z.string(), props: z.unknown() }).strict().parse(b);
    const schema = (blockProps as Record<string, z.ZodType>)[envelope.type];
    if (!schema) throw new DomainError('未知的頁面元件');
    const props = schema.parse(envelope.props) as any;
    if (ids.has(props.id)) throw new DomainError('頁面元件 ID 重複');
    ids.add(props.id);
    if (envelope.type === 'Columns') {
      props.left = props.left.map((x: unknown) => block(x, depth + 1));
      props.right = props.right.map((x: unknown) => block(x, depth + 1));
    }
    return { type: envelope.type, props };
  }
  return { ...p, content: p.content.map((b) => block(b)) };
}
export function validateData(
  fields: Field[],
  input: unknown,
  requireFields = false,
): Record<string, unknown> {
  const source = z.record(z.string(), z.unknown()).parse(input);
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(source))
    if (!fields.some((f) => f.key === key)) throw new DomainError(`未知欄位：${key}`);
  for (const f of fields) {
    let v = source[f.key];
    const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
    if (empty) {
      if (requireFields && f.required && !f.disabled) throw new DomainError(`${f.label}為必填`);
      if (v !== undefined) out[f.key] = v;
      continue;
    }
    switch (f.type) {
      case 'text':
      case 'richtext':
        v = z
          .string()
          .min(f.min ?? 0)
          .max(f.max ?? 50000)
          .parse(v);
        if (f.type === 'richtext') v = cleanHtml(v as string);
        break;
      case 'number':
        v = z
          .number()
          .finite()
          .min(f.min ?? -Number.MAX_VALUE)
          .max(f.max ?? Number.MAX_VALUE)
          .parse(v);
        break;
      case 'boolean':
        v = z.boolean().parse(v);
        break;
      case 'date':
        v = z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .refine((s) => !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s)
          .parse(v);
        break;
      case 'select':
        v = z
          .string()
          .refine((s) => f.options?.includes(s) ?? false)
          .parse(v);
        break;
      case 'image':
      case 'file':
        v = z.string().uuid().parse(v);
        break;
      case 'relation':
        v = f.multiple ? z.array(z.string().uuid()).max(100).parse(v) : z.string().uuid().parse(v);
        break;
    }
    out[f.key] = v;
  }
  return out;
}
export function validateModelChange(
  old: { key: string; singleton: boolean; fields: unknown },
  next: z.infer<typeof modelSchema>,
) {
  if (old.key !== next.key || old.singleton !== next.singleton)
    throw new DomainError('API 識別碼與單筆設定不可變更');
  for (const f of old.fields as Field[]) {
    const n = next.fields.find((x) => x.key === f.key);
    if (!n) throw new DomainError(`請停用欄位 ${f.key}，不可移除`);
    if (f.type !== n.type || f.target !== n.target || Boolean(f.multiple) !== Boolean(n.multiple))
      throw new DomainError(`欄位 ${f.key} 的型別與關聯不可變更`);
  }
}
export function validatePagePath(path: string) {
  if (!/^[a-zA-Z0-9\u3400-\u9fff_-]+(?:\/[a-zA-Z0-9\u3400-\u9fff_-]+)*$/.test(path))
    throw new DomainError('頁面網址請使用文字、數字、短橫線與單一斜線，且不得以斜線開頭或結尾');
  if (
    [
      'content',
      'api',
      'admin',
      'preview',
      'navigation-state',
      'studio',
      'editorial',
      '_next',
      '_not-found',
    ].includes(path.split('/')[0].toLowerCase())
  )
    throw new DomainError('此路徑為系統保留，請選擇其他頁面網址');
}
export const draftSchema = z
  .object({
    locale: localeSchema,
    slug: z
      .string()
      .min(1)
      .max(200)
      .regex(/^[a-zA-Z0-9\u3400-\u9fff/_-]+$/),
    data: z.record(z.string(), z.unknown()),
    seo: z
      .object({
        title: z.string().max(160).optional(),
        description: z.string().max(320).optional(),
      })
      .strict()
      .default({}),
    page: z.unknown().optional(),
    navigation: z
      .discriminatedUnion('kind', [
        z.object({ kind: z.literal('page'), pageId: z.string().uuid() }).strict(),
        z.object({ kind: z.literal('collection'), model: keySchema }).strict(),
        z.object({ kind: z.literal('external'), url }).strict(),
      ])
      .optional(),
    expectedRevision: z.number().int().min(0),
  })
  .strict();
export function publicFields(fields: Field[], data: Record<string, unknown>) {
  return Object.fromEntries(
    fields
      .filter((f) => f.public && !f.disabled && data[f.key] !== undefined)
      .map((f) => [
        f.key,
        f.type === 'richtext' && typeof data[f.key] === 'string'
          ? cleanHtml(data[f.key] as string)
          : data[f.key],
      ]),
  );
}
export function mediaReferences(
  fields: Field[],
  data: Record<string, unknown>,
  page?: Page | null,
): string[] {
  const ids = fields
    .filter((f) => !f.disabled && f.public && ['image', 'file'].includes(f.type))
    .map((f) => data[f.key])
    .filter((x): x is string => typeof x === 'string' && !!x);
  function walk(blocks: any[]) {
    for (const b of blocks) {
      if ((b.type === 'ImageText' || b.type === 'Image' || b.type === 'Hero') && b.props.image)
        ids.push(b.props.image);
      if (b.type === 'Gallery') for (const i of b.props.images) if (i.image) ids.push(i.image);
      if (b.type === 'Columns') {
        walk(b.props.left);
        walk(b.props.right);
      }
    }
  }
  if (page) walk(page.content);
  return [...new Set(ids)];
}
