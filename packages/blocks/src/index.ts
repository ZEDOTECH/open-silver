export * from './env';
export * from './blocks';
export * from './shell';
export * from './themes';

/** Class names of the <main> element wrapping a page document. */
export const pageClassName = (root: { brand?: unknown; font?: unknown }) =>
  `brand-${root.brand ?? 'forest'} font-${root.font ?? 'sans'}`;
