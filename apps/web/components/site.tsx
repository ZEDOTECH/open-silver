import type { AdminRoute, ContentDocument, PageBlock, PageDocument } from '@silver/contracts';
import {
  blockRenderers,
  Cards as SharedCards,
  ColumnsBlock,
  ContentListBlock,
  pageClassName,
  SiteFooter,
  SiteHeader,
  type BlockEnv,
  type CardFields,
  type SiteSettings,
} from '@silver/blocks';
import { adminBase, get, href, publicBase } from '../lib/api';
import { Contact } from './contact';
import { EditThisPage } from './edit-this-page';
import { SiteNavigation } from './site-navigation';
import { loadNavigation } from '../lib/navigation';
import { themes } from '../lib/themes';
type Context = {
  theme: string;
  locale: string;
  /** Draft preview token, set only while the draft of this page is being shown. */
  preview?: string;
  path?: string;
  alternatePath?: string | null;
};
export async function Shell({
  children,
  theme,
  locale,
  preview,
  previewRejected,
  path = '',
  alternatePath,
  edit,
}: {
  children: React.ReactNode;
  /** A preview token was given but does not unlock this page (expired, invalid or another page). */
  previewRejected?: boolean;
  /** Admin screen that edits what this page shows (for signed-in staff only). */
  edit?: AdminRoute;
} & Context) {
  const [site, nav] = await Promise.all([get(`site?locale=${locale}`), loadNavigation(locale)]);
  const data: SiteSettings = site.data?.data ?? {};
  const root = `/${theme}/${locale}`;
  const mediaUrl = (id: string) => imageUrl(id, preview);
  return (
    <div className={`site ${theme}`} lang={locale === 'en' ? 'en' : 'zh-Hant'}>
      {preview && <div className="preview-notice">草稿預覽 · 不會公開 · 連結 30 分鐘內有效</div>}
      {previewRejected && (
        <div className="preview-notice">預覽連結已失效或不適用此頁，目前顯示線上版本</div>
      )}
      <SiteHeader
        site={data}
        homeHref={root}
        mediaUrl={mediaUrl}
        nav={
          <SiteNavigation
            initialLinks={nav.navigation}
            initialVersion={nav.version}
            theme={theme}
            locale={locale}
            alternatePath={alternatePath}
            // A preview token covers one language only, so there is nothing to switch to.
            languageSwitch={!preview}
          />
        }
      />
      {children}
      <SiteFooter site={data} homeHref={root} mediaUrl={mediaUrl} />
      {data.show_theme_switcher !== false && (
        <ThemeSwitcherBar
          theme={theme}
          locale={locale}
          path={path}
          preview={preview}
          label={data.theme_switcher_label || 'DEMO / SAME CONTENT, DIFFERENT DESIGN'}
        />
      )}
      {edit && (
        <EditThisPage
          adminUrl={adminBase()}
          api={publicBase()}
          target={edit}
          english={locale === 'en'}
        />
      )}
    </div>
  );
}
/** The public design switcher bar (hidden by the site setting "show_theme_switcher"). */
function ThemeSwitcherBar({
  theme,
  locale,
  path,
  preview,
  label,
}: {
  theme: string;
  locale: string;
  path: string;
  preview?: string;
  label: string;
}) {
  return (
    <nav className="demo-switch" aria-label="示範外觀">
      <span>{label}</span>
      {themes.map((item) => (
        <a
          key={item.id}
          className={theme === item.id ? 'current' : ''}
          aria-current={theme === item.id ? 'page' : undefined}
          // While previewing, other designs keep showing the same draft.
          href={`/${item.id}/${locale}${path}${preview ? '?preview=' + encodeURIComponent(preview) : ''}`}
        >
          <i className="theme-swatch" style={{ background: item.color }} aria-hidden="true" />
          {item.label}
        </a>
      ))}
    </nav>
  );
}
/**
 * Uppercase display name of a content model for eyebrows: the Chinese name on Chinese pages; on
 * English pages the English name, else the API key in words (a Chinese name would look out of place).
 */
export function modelLabel(model: { key: string; name: string; nameEn?: string }, locale: string) {
  const name = locale === 'en' ? model.nameEn || model.key.replace(/_/g, ' ') : model.name;
  return name.toUpperCase();
}
const imageUrl = (id: string, preview?: string) =>
  `${publicBase()}/api/v1/media/${encodeURIComponent(id)}${preview ? '?preview=' + encodeURIComponent(preview) : ''}`;
/** Environment for the shared @silver/blocks renderers on the public site. */
function blockEnv(ctx: Context): BlockEnv {
  return {
    theme: ctx.theme,
    locale: ctx.locale,
    mediaUrl: (id) => imageUrl(id, ctx.preview),
    href: (value) => href(value, ctx.theme, ctx.locale),
    contactForm: (labels) => (
      <Contact api={publicBase()} english={ctx.locale === 'en'} labels={labels} />
    ),
  };
}
export function Pages({ page, ...ctx }: { page: PageDocument } & Context) {
  return (
    <main className={pageClassName(page.root.props)}>
      {page.content.map((b) => (
        <Block key={b.props.id} block={b} {...ctx} />
      ))}
    </main>
  );
}
function Block({ block, ...ctx }: { block: PageBlock } & Context) {
  const p = block.props as any;
  const env = blockEnv(ctx);
  if (block.type === 'Columns')
    return (
      <ColumnsBlock
        {...p}
        left={p.left.map((b: PageBlock) => (
          <Block key={b.props.id} block={b} {...ctx} />
        ))}
        right={p.right.map((b: PageBlock) => (
          <Block key={b.props.id} block={b} {...ctx} />
        ))}
      />
    );
  if (block.type === 'ContentList') return <ContentList p={p} {...ctx} />;
  const Render = Object.hasOwn(blockRenderers, block.type)
    ? blockRenderers[block.type as keyof typeof blockRenderers]
    : null;
  return Render ? <Render {...p} env={env} /> : null;
}
async function ContentList({ p, ...ctx }: { p: any } & Context) {
  const result = await get(
    `content/${encodeURIComponent(p.model)}?locale=${ctx.locale}&pageSize=${p.limit}`,
  );
  // Listing cards always link to published media (no preview token).
  return (
    <ContentListBlock {...p} items={result.data} env={blockEnv({ ...ctx, preview: undefined })} />
  );
}
export function Cards({
  items,
  fields,
  ...ctx
}: { items: ContentDocument[]; fields?: CardFields } & Context) {
  return <SharedCards items={items} fields={fields} env={blockEnv(ctx)} />;
}
export async function Detail({ entry, ...ctx }: { entry: ContentDocument } & Context) {
  const schema = await get(`schemas/${encodeURIComponent(entry.type)}`);
  const rich = schema.data.fields.some((f: any) => f.key === 'body' && f.type === 'richtext');
  return (
    <main className="detail page-block">
      <a className="subtle-link" href={`/${ctx.theme}/${ctx.locale}/content/${entry.type}`}>
        ← {ctx.locale === 'en' ? 'Back to collection' : '返回列表'}
      </a>
      <div className="eyebrow">{modelLabel(schema.data, ctx.locale)}</div>
      <h1>{String(entry.data.title ?? entry.slug)}</h1>
      {!!entry.data.summary && <p className="lead">{String(entry.data.summary)}</p>}
      {!!entry.data.image && (
        <img
          className="detail-image"
          src={imageUrl(String(entry.data.image), ctx.preview)}
          alt={String(entry.data.title ?? '')}
        />
      )}
      {entry.type === 'services' && entry.page ? (
        <div
          className={`detail-blocks brand-${entry.page.root.props.brand ?? 'forest'} font-${entry.page.root.props.font ?? 'sans'}`}
        >
          {entry.page.content.map((block) => (
            <Block key={block.props.id} block={block} {...ctx} />
          ))}
        </div>
      ) : rich ? (
        <div
          className="prose"
          dangerouslySetInnerHTML={{
            __html: typeof entry.data.body === 'string' ? entry.data.body : '',
          }}
        />
      ) : (
        <p className="prose">{String(entry.data.body ?? '')}</p>
      )}
      {!!entry.data.specification && (
        <p className="specification">{String(entry.data.specification)}</p>
      )}
      <dl className="dynamic-details">
        {schema.data.fields
          .filter(
            (field: any) =>
              !['title', 'summary', 'body', 'image', 'specification'].includes(field.key) &&
              entry.data[field.key] != null &&
              entry.data[field.key] !== '',
          )
          .map((field: any) => (
            <div key={field.key}>
              <dt>{field.label}</dt>
              <dd>
                <FieldValue field={field} value={entry.data[field.key]} {...ctx} />
              </dd>
            </div>
          ))}
      </dl>
    </main>
  );
}
async function FieldValue({ field, value, ...ctx }: { field: any; value: unknown } & Context) {
  if (field.type === 'richtext')
    return <div className="prose" dangerouslySetInnerHTML={{ __html: String(value) }} />;
  if (field.type === 'image')
    return (
      <img className="detail-image" src={imageUrl(String(value), ctx.preview)} alt={field.label} />
    );
  if (field.type === 'file')
    return (
      <a className="subtle-link" href={imageUrl(String(value), ctx.preview)}>
        {ctx.locale === 'en' ? 'Download file ↗' : '下載檔案 ↗'}
      </a>
    );
  if (field.type === 'boolean')
    return <>{value ? (ctx.locale === 'en' ? 'Yes' : '是') : ctx.locale === 'en' ? 'No' : '否'}</>;
  if (field.type === 'relation') {
    const ids = Array.isArray(value) ? value : [value];
    return (
      <ul>
        {await Promise.all(
          ids.map(async (id) => {
            try {
              const r = await get(`content/${field.target}/${id}?locale=${ctx.locale}`);
              return (
                <li key={String(id)}>
                  <a href={`/${ctx.theme}/${ctx.locale}/content/${field.target}/${id}`}>
                    {String(r.data.data.title ?? r.data.slug)} ↗
                  </a>
                </li>
              );
            } catch {
              return null;
            }
          }),
        )}
      </ul>
    );
  }
  return <>{String(value)}</>;
}
