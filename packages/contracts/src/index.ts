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
