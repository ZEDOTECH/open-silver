export type Locale = 'zh-TW' | 'en';
export type Role = 'BUILDER' | 'ADMIN' | 'EDITOR';
export type FieldType =
  | 'text'
  | 'richtext'
  | 'number'
  | 'boolean'
  | 'date'
  | 'select'
  | 'image'
  | 'file'
  | 'relation';
export interface FieldDefinition {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  public?: boolean;
  disabled?: boolean;
  min?: number;
  max?: number;
  options?: string[];
  target?: string;
  multiple?: boolean;
  filterable?: boolean;
}
export interface ContentModel {
  id: string;
  key: string;
  name: string;
  nameEn?: string;
  singleton: boolean;
  version: number;
  fields: FieldDefinition[];
}
export interface Seo {
  title?: string;
  description?: string;
}
export interface PageBlock {
  type: string;
  props: Record<string, unknown> & { id: string };
}
export interface PageDocument {
  schemaVersion: 1;
  content: PageBlock[];
  root: { props: Record<string, unknown> };
  zones?: Record<string, PageBlock[]>;
}
export interface ContentDocument {
  id: string;
  type: string;
  locale: Locale;
  slug: string;
  data: Record<string, unknown>;
  seo: Seo;
  page?: PageDocument | null;
  revision: number;
  translations?: { locale: Locale; slug: string }[];
}
export interface ApiResponse<T> {
  data: T;
  meta?: { page: number; pageSize: number; total: number };
}
export interface ApiError {
  error: { code: string; message: string; details?: unknown };
}
export const LOCALES: Locale[] = ['zh-TW', 'en'];
export const BLOCK_TYPES = [
  'Hero',
  'ImageText',
  'Image',
  'RichText',
  'Gallery',
  'Button',
  'FAQ',
  'ContentList',
  'ContactForm',
  'Columns',
] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];
export const BLOCK_TONES = ['light', 'brand', 'dark'] as const;
export const BLOCK_SPACINGS = ['compact', 'normal', 'generous'] as const;
export const COLUMN_RATIOS = ['equal', 'wide-left', 'wide-right'] as const;
export const PAGE_BRANDS = ['forest', 'navy', 'clay'] as const;
export const PAGE_FONTS = ['sans', 'serif'] as const;
export const SITE_THEMES = ['studio', 'editorial', 'graphite', 'signal'] as const;
export type BlockTone = (typeof BLOCK_TONES)[number];
export type BlockSpacing = (typeof BLOCK_SPACINGS)[number];
export type ColumnRatio = (typeof COLUMN_RATIOS)[number];
export type PageBrand = (typeof PAGE_BRANDS)[number];
export type PageFont = (typeof PAGE_FONTS)[number];
export type SiteTheme = (typeof SITE_THEMES)[number];
/** Props shared by every page block (stored in the Puck document). */
export interface BlockBaseProps {
  id: string;
  tone?: BlockTone;
  spacing?: BlockSpacing;
}
/** Stored props of each block type; the single reference for API validation, editor fields and renderers. */
export interface BlockPropsMap {
  Hero: BlockBaseProps & {
    eyebrow: string;
    title: string;
    body: string;
    button: string;
    href: string;
  };
  ImageText: BlockBaseProps & { title: string; body: string; image: string; alt: string };
  Image: BlockBaseProps & { image: string; alt: string };
  RichText: BlockBaseProps & { html: string };
  Gallery: BlockBaseProps & { title: string; images: { image: string; alt: string }[] };
  Button: BlockBaseProps & { label: string; href: string };
  FAQ: BlockBaseProps & { title: string; items: { question: string; answer: string }[] };
  ContentList: BlockBaseProps & {
    title: string;
    model: string;
    titleField: string;
    imageField: string;
    summaryField: string;
    linkField: string;
    limit: number;
  };
  ContactForm: BlockBaseProps & { title: string; body: string };
  Columns: BlockBaseProps & { ratio: ColumnRatio; left: PageBlock[]; right: PageBlock[] };
}
/** Field keys of each block type (excluding the shared id/tone/spacing). */
export const BLOCK_FIELDS = {
  Hero: ['eyebrow', 'title', 'body', 'button', 'href'],
  ImageText: ['title', 'body', 'image', 'alt'],
  Image: ['image', 'alt'],
  RichText: ['html'],
  Gallery: ['title', 'images'],
  Button: ['label', 'href'],
  FAQ: ['title', 'items'],
  ContentList: ['title', 'model', 'titleField', 'imageField', 'summaryField', 'linkField', 'limit'],
  ContactForm: ['title', 'body'],
  Columns: ['ratio', 'left', 'right'],
} as const satisfies {
  [K in BlockType]: readonly Exclude<keyof BlockPropsMap[K], keyof BlockBaseProps>[];
};
type MissingBlockFields = {
  [K in BlockType]: Exclude<
    Exclude<keyof BlockPropsMap[K], keyof BlockBaseProps>,
    (typeof BLOCK_FIELDS)[K][number]
  >;
}[BlockType];
// Compile-time guard: BLOCK_FIELDS must list every stored field of every block type.
export const BLOCK_FIELDS_COMPLETE: [MissingBlockFields] extends [never] ? true : never = true;
export type BlockFieldsOf<K extends BlockType> = (typeof BLOCK_FIELDS)[K][number];
export * from './routes';
export * from './admin-routes';
