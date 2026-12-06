import { notFound, permanentRedirect } from 'next/navigation';
import { get, siteDefaultTheme } from '../../lib/api';
import { Shell, Pages, Cards, Detail, modelLabel } from '../../components/site';
import { alternateContentPath, previewQuery } from '../../lib/routing';
import { themes } from '../../lib/themes';
import {
  canonicalUrl,
  faqJsonLd,
  isIndexablePath,
  jsonLdString,
  languageUrls,
  pageDescription,
} from '../../lib/seo';
import type { Metadata } from 'next';
import type { AdminRoute, Locale } from '@silver/contracts';
export const dynamic = 'force-dynamic';
type SearchParams = {
  page?: string;
  filterField?: string;
  filterValue?: string;
  /** Draft preview token issued by the admin; only unlocks its own entry and locale. */
  preview?: string;
};
const previewToken = (search: SearchParams) =>
  typeof search.preview === 'string' && search.preview ? search.preview : undefined;
/**
 * Route segments: /{theme}/{locale}/... The bare "/" uses the default design from the site settings
 * (see siteDefaultTheme); every other URL names its theme explicitly.
 */
async function parse(path: string[] = []) {
  const [theme = await siteDefaultTheme(), locale = 'zh-TW', ...rest] = path;
  if (!themes.some((item) => item.id === theme) || !['zh-TW', 'en'].includes(locale)) notFound();
  if (rest[0] === 'content' && rest.length > 3) notFound();
  return { theme, locale, rest };
}
export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
  const { locale, rest } = await parse((await params).path);
  const search = await searchParams;
  const requestedPage = Number(search.page ?? 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const isCollection = rest[0] === 'content' && !!rest[1] && !rest[2];
  const site = await get(`site?locale=${locale}`);
  const company = site.data?.data?.title ?? '企業網站';
  let title: string;
  let description: string | undefined;
  let languages: Record<string, string> | undefined;
  if (isCollection) {
    const schema = await get(`schemas/${encodeURIComponent(rest[1])}`);
    title = locale === 'en' ? schema.data.nameEn || schema.data.name : schema.data.name;
    description = site.data?.seo?.description || site.data?.data?.tagline;
    if (page === 1)
      languages = {
        'zh-TW': canonicalUrl('zh-TW', '/' + rest.join('/')),
        en: canonicalUrl('en', '/' + rest.join('/')),
      };
  } else {
    const r =
      rest[0] === 'content' && rest[2]
        ? await get(
            `content/${encodeURIComponent(rest[1])}/${encodeURIComponent(rest[2])}?locale=${locale}${previewQuery(previewToken(search))}`,
          )
        : await get(
            `pages?locale=${locale}&path=${encodeURIComponent(rest.join('/') || 'home')}${previewQuery(previewToken(search))}`,
          );
    const entry = Array.isArray(r.data) ? r.data[0] : r.data;
    if (!entry) notFound();
    title =
      entry.type === 'pages' && entry.slug === 'home' && entry.seo?.title === entry.data?.title
        ? company
        : entry.seo?.title || entry.data?.title || company;
    description =
      pageDescription(entry, company, locale) ||
      entry.data?.summary ||
      site.data?.seo?.description ||
      site.data?.data?.tagline;
    languages = languageUrls(entry);
  }
  const fullTitle = title === company ? company : `${title} · ${company}`;
  const path = rest.length ? '/' + rest.map(encodeURIComponent).join('/') : '';
  const canonical = canonicalUrl(locale, path, isCollection ? page : 1);
  // Preview links carry a credential: never index them or leak them through the referrer.
  const preview = previewToken(search) !== undefined;
  return {
    title: fullTitle,
    description,
    alternates: { canonical, ...(languages && Object.keys(languages).length ? { languages } : {}) },
    ...(preview ? { referrer: 'no-referrer' as const } : {}),
    robots: preview
      ? { index: false, follow: false }
      : search.filterField || search.filterValue || !isIndexablePath('/' + rest.join('/'))
        ? { index: false, follow: true }
        : undefined,
    openGraph: {
      type: 'website',
      title: fullTitle,
      description,
      url: canonical,
      siteName: company,
      locale: locale === 'en' ? 'en_US' : 'zh_TW',
    },
    twitter: { card: 'summary', title: fullTitle, description },
  };
}
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<SearchParams>;
}) {
  const ctx = await parse((await params).path);
  const search = await searchParams;
  const token = previewToken(search);
  // Set when the API actually served the draft for this route (the token matched it).
  let preview: string | undefined;
  const requestedPage = Number(search.page ?? 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const filters = search.filterField
    ? `&filterField=${encodeURIComponent(search.filterField)}&filterValue=${encodeURIComponent(search.filterValue ?? '')}`
    : '';
  let body;
  let structuredData: object | null = null;
  let alternatePath: string | null = ctx.rest.length ? '/' + ctx.rest.join('/') : '';
  // Admin screen for staff's "edit this page" link (IDs are public already).
  let edit: AdminRoute | undefined;
  const entryEdit = (entry: { type: string; id: string }): AdminRoute => ({
    name: 'entry',
    model: entry.type,
    id: entry.id,
    locale: ctx.locale as Locale,
    ...(entry.type === 'pages' ? { editor: true } : {}),
  });
  if (ctx.rest[0] === 'content' && ctx.rest[1]) {
    if (ctx.rest[2]) {
      const r = await get(
        `content/${encodeURIComponent(ctx.rest[1])}/${encodeURIComponent(ctx.rest[2])}?locale=${ctx.locale}${previewQuery(token)}`,
      );
      if (r.preview) preview = token;
      body = <Detail entry={r.data} {...ctx} preview={preview} />;
      alternatePath = alternateContentPath(r.data, ctx.locale);
      edit = entryEdit(r.data);
    } else {
      edit = { name: 'list', model: ctx.rest[1] };
      const [r, schema] = await Promise.all([
        get(
          `content/${encodeURIComponent(ctx.rest[1])}?locale=${ctx.locale}&page=${page}&pageSize=12${filters}`,
        ),
        get(`schemas/${encodeURIComponent(ctx.rest[1])}`),
      ]);
      const category = schema.data.fields.find(
        (f: any) => f.type === 'relation' && f.filterable && !f.multiple,
      );
      const categories = category
        ? await get(
            `content/${encodeURIComponent(category.target)}?locale=${ctx.locale}&pageSize=100`,
          )
        : null;
      if (categories) {
        for (let page = 2; categories.data.length < categories.meta.total; page++) {
          const next = await get(
            `content/${encodeURIComponent(category.target)}?locale=${ctx.locale}&pageSize=100&page=${page}`,
          );
          if (!next.data.length) break;
          categories.data.push(...next.data);
        }
      }
      const listFields = {
        titleField:
          schema.data.fields.find((f: any) => f.key === 'title')?.key ??
          schema.data.fields.find((f: any) => f.type === 'text')?.key ??
          'title',
        summaryField: 'summary',
        imageField: schema.data.fields.find((f: any) => f.type === 'image')?.key ?? 'image',
        linkField: '',
      };
      body = (
        <main className="page-block listing">
          <div className="eyebrow">EXPLORE / {modelLabel(schema.data, ctx.locale)}</div>
          <h1>{ctx.locale === 'en' ? schema.data.nameEn || schema.data.name : schema.data.name}</h1>
          {category && Boolean(categories?.data.length) && (
            <form method="get" className="category-filter">
              <input type="hidden" name="filterField" value={category.key} />
              <label>
                {ctx.locale === 'en' ? 'Category' : '分類'}
                <select name="filterValue" defaultValue={search.filterValue ?? ''} required>
                  <option value="" disabled>
                    {ctx.locale === 'en' ? 'Select a category' : '請選擇分類'}
                  </option>
                  {categories.data.map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.data.title ?? c.slug}
                    </option>
                  ))}
                </select>
              </label>
              <button className="cta" type="submit">
                {ctx.locale === 'en' ? 'Filter' : '套用'}
              </button>
              <a href={`/${ctx.theme}/${ctx.locale}/content/${ctx.rest[1]}`}>
                {ctx.locale === 'en' ? 'Clear' : '清除篩選'}
              </a>
            </form>
          )}
          <Cards items={r.data} {...ctx} fields={listFields} />
          <nav className="pagination" aria-label="內容分頁">
            {page > 1 && (
              <a className="subtle-link" href={`?page=${page - 1}${filters}`}>
                {ctx.locale === 'en' ? '← Previous' : '← 上一頁'}
              </a>
            )}
            <span>
              {page} / {Math.max(1, Math.ceil(r.meta.total / 12))}
            </span>
            {page * 12 < r.meta.total && (
              <a className="subtle-link" href={`?page=${page + 1}${filters}`}>
                {ctx.locale === 'en' ? 'Next →' : '下一頁 →'}
              </a>
            )}
          </nav>
          {r.data.length === 0 && (
            <p>{ctx.locale === 'en' ? 'No published content yet.' : '目前尚無已發布內容。'}</p>
          )}
        </main>
      );
    }
  } else {
    const r = await get(
      `pages?locale=${ctx.locale}&path=${encodeURIComponent(ctx.rest.join('/') || 'home')}${previewQuery(token)}`,
    );
    if (!r.data[0]) notFound();
    if (r.preview) preview = token;
    if (r.redirect)
      permanentRedirect(`/${ctx.theme}/${ctx.locale}${r.redirect === '/' ? '' : r.redirect}`);
    alternatePath = alternateContentPath(r.data[0], ctx.locale);
    edit = entryEdit(r.data[0]);
    structuredData = faqJsonLd(r.data[0].page);
    body = r.data[0].page ? (
      <Pages page={r.data[0].page} {...ctx} preview={preview} />
    ) : (
      <Detail entry={r.data[0]} {...ctx} preview={preview} />
    );
  }
  return (
    <Shell
      {...ctx}
      path={ctx.rest.length ? '/' + ctx.rest.join('/') : ''}
      alternatePath={alternatePath}
      edit={edit}
      preview={preview}
      previewRejected={
        token !== undefined && !preview && !(ctx.rest[0] === 'content' && !ctx.rest[2])
      }
    >
      {structuredData && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdString(structuredData) }}
        />
      )}
      {body}
    </Shell>
  );
}
