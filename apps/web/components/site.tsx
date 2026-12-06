import type { ContentDocument, PageDocument } from '@silver/contracts';
import { get, href, publicBase } from '../lib/api';
import { Contact } from './contact';
import { SiteNavigation } from './site-navigation';
import { loadNavigation } from '../lib/navigation';
import { themes } from '../lib/themes';
import { BrandMark, BrandName } from './brand-mark';
type Context = {
  theme: string;
  locale: string;
  preview?: string;
  path?: string;
  alternatePath?: string | null;
};
export async function Shell({
  children,
  theme,
  locale,
  preview,
  path = '',
  alternatePath,
}: { children: React.ReactNode } & Context) {
  const [site, nav] = await Promise.all([get(`site?locale=${locale}`), loadNavigation(locale)]);
  const data = site.data?.data ?? {};
  const root = `/${theme}/${locale}`;
  return (
    <div className={`site ${theme}`} lang={locale === 'en' ? 'en' : 'zh-Hant'}>
      {preview && <div className="preview-notice">草稿預覽 · 連結於 5 分鐘後失效 · 不會公開</div>}
      <header className="site-header">
        <a className="wordmark" href={root} aria-label={data.title ?? 'ZEDOTECH Design'}>
          <BrandMark />
          <BrandName name={data.title ?? 'ZEDOTECH Design'} />
        </a>
        <SiteNavigation
          initialLinks={nav.navigation}
          initialVersion={nav.version}
          theme={theme}
          locale={locale}
          alternatePath={alternatePath}
        />
      </header>
      {children}
      <footer className="site-footer">
        <div>
          <a className="wordmark" href={root} aria-label={data.title ?? 'ZEDOTECH Design'}>
            <BrandMark />
            <BrandName name={data.title ?? 'ZEDOTECH Design'} />
          </a>
          <p>{data.tagline}</p>
        </div>
        <div>
          <a href={'mailto:' + data.email}>{data.email}</a>
          <p>{data.address}</p>
        </div>
        <div className="footer-bottom">
          <span>
            © {new Date().getFullYear()} {data.title}. ALL RIGHTS RESERVED.
          </span>
          <span>DESIGNED TO KEEP EVOLVING.</span>
        </div>
      </footer>
      <nav className="demo-switch" aria-label="示範外觀">
        <span>DEMO / SAME CONTENT, DIFFERENT DESIGN</span>
        {themes.map((item) => (
          <a
            key={item.id}
            className={theme === item.id ? 'current' : ''}
            aria-current={theme === item.id ? 'page' : undefined}
            href={`/${item.id}/${locale}${path}`}
          >
            <i className="theme-swatch" style={{ background: item.color }} aria-hidden="true" />
            {item.label}
          </a>
        ))}
      </nav>
    </div>
  );
}
const imageUrl = (id: string, preview?: string) =>
  `${publicBase()}/api/v1/media/${encodeURIComponent(id)}${preview ? '?preview=' + encodeURIComponent(preview) : ''}`;
export function Pages({ page, ...ctx }: { page: PageDocument } & Context) {
  return (
    <main
      className={`brand-${page.root.props.brand ?? 'forest'} font-${page.root.props.font ?? 'sans'}`}
    >
      {page.content.map((b: any) => (
        <Block key={b.props.id} block={b} {...ctx} />
      ))}
    </main>
  );
}
async function Block({ block, ...ctx }: { block: any } & Context) {
  const p = block.props;
  const en = ctx.locale === 'en';
  const className = `page-block block-${block.type.toLowerCase()} tone-${p.tone ?? 'light'} space-${p.spacing ?? 'normal'}`;
  if (block.type === 'Columns')
    return (
      <section className={`${className} columns ${p.ratio}`}>
        <div>
          {p.left.map((b: any) => (
            <Block key={b.props.id} block={b} {...ctx} />
          ))}
        </div>
        <div>
          {p.right.map((b: any) => (
            <Block key={b.props.id} block={b} {...ctx} />
          ))}
        </div>
      </section>
    );
  if (block.type === 'Hero')
    return (
      <section className={className}>
        <div className="hero-content">
          <div className="eyebrow">
            <span /> {p.eyebrow}
          </div>
          <h1>{p.title}</h1>
          <p>{p.body}</p>
          {p.button && (
            <a className="cta" href={href(p.href, ctx.theme, ctx.locale)}>
              {p.button} <span>↗</span>
            </a>
          )}
          <div className="hero-note">
            <span>01 — IDEAS INTO IMPACT</span>
            <span>SCROLL TO EXPLORE ↓</span>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="sculpture">
            <div className="sculpture-ball" />
            <div className="sculpture-arch" />
            <div className="sculpture-block" />
          </div>
          <span className="art-caption">FORM / MATERIAL / EVERYDAY</span>
          <span className="art-number">Z—01</span>
        </div>
      </section>
    );
  if (block.type === 'RichText')
    return (
      <section className={className}>
        <div className="prose" dangerouslySetInnerHTML={{ __html: p.html }} />
      </section>
    );
  if (block.type === 'Image')
    return p.image ? (
      <section className={className}>
        <img className="detail-image" src={imageUrl(p.image, ctx.preview)} alt={p.alt} />
      </section>
    ) : null;
  if (block.type === 'ImageText')
    return (
      <section className={`${className} image-text`}>
        {p.image && <img src={imageUrl(p.image, ctx.preview)} alt={p.alt} />}
        <div>
          <h2>{p.title}</h2>
          <p>{p.body}</p>
        </div>
      </section>
    );
  if (block.type === 'Gallery')
    return (
      <section className={className}>
        <h2>{p.title}</h2>
        <div className="gallery">
          {p.images.map((i: any, n: number) => (
            <img key={n} src={imageUrl(i.image, ctx.preview)} alt={i.alt} />
          ))}
        </div>
      </section>
    );
  if (block.type === 'Button')
    return (
      <section className={className}>
        <a className="cta" href={href(p.href, ctx.theme, ctx.locale)}>
          {p.label} ↗
        </a>
      </section>
    );
  if (block.type === 'FAQ')
    return (
      <section className={className}>
        <h2>{p.title}</h2>
        {p.items.map((i: any, n: number) => (
          <details key={n}>
            <summary>
              {i.question}
              <span>＋</span>
            </summary>
            <p>{i.answer}</p>
          </details>
        ))}
      </section>
    );
  if (block.type === 'ContactForm')
    return (
      <section id="contact" className={`${className} contact-section`}>
        <div>
          <div className="eyebrow">LET’S TALK</div>
          <h2>{p.title}</h2>
          <p>{p.body}</p>
        </div>
        <Contact api={publicBase()} english={en} />
      </section>
    );
  if (block.type === 'ContentList') {
    const result = await get(
      `content/${encodeURIComponent(p.model)}?locale=${ctx.locale}&pageSize=${p.limit}`,
    );
    return (
      <section className={className}>
        <div className="section-top">
          <div>
            <div className="eyebrow">SELECTED / COLLECTION</div>
            <h2>{p.title}</h2>
          </div>
          <a className="subtle-link" href={`/${ctx.theme}/${ctx.locale}/content/${p.model}`}>
            {en ? 'View all' : '查看全部'} ↗
          </a>
        </div>
        <Cards items={result.data} {...ctx} preview={undefined} fields={p} />
        {!result.data.length && <p>{en ? 'No published content yet.' : '目前尚無已發布內容。'}</p>}
      </section>
    );
  }
  return null;
}
export function Cards({
  items,
  fields = { titleField: 'title', summaryField: 'summary', imageField: 'image', linkField: '' },
  ...ctx
}: { items: ContentDocument[]; fields?: any } & Context) {
  return (
    <div className="cards">
      {items.map((item, i) => {
        const cover =
          item.type === 'services'
            ? item.page?.content.find((block) => block.type === 'Image' && block.props.image)
            : undefined;
        const image = item.data[fields.imageField] || cover?.props.image;
        return (
          <a
            className="content-card"
            key={item.id}
            href={
              fields.linkField && item.data[fields.linkField]
                ? href(String(item.data[fields.linkField]), ctx.theme, ctx.locale)
                : `/${ctx.theme}/${ctx.locale}/content/${item.type}/${item.id}`
            }
          >
            <div className={`card-visual visual-${i % 3}`}>
              {image ? (
                <img
                  src={imageUrl(String(image), ctx.preview)}
                  alt={String(cover?.props.alt || item.data[fields.titleField] || '')}
                />
              ) : (
                <div className="object-art">
                  <i />
                  <i />
                  <i />
                </div>
              )}
              <span>{String(i + 1).padStart(2, '0')} / COLLECTION</span>
              <b>↗</b>
            </div>
            <div className="card-title">
              <h3>{String(item.data[fields.titleField] ?? item.slug)}</h3>
              <span>↗</span>
            </div>
            <p>{String(item.data[fields.summaryField] ?? '')}</p>
          </a>
        );
      })}
    </div>
  );
}
export async function Detail({ entry, ...ctx }: { entry: ContentDocument } & Context) {
  const schema = await get(`schemas/${encodeURIComponent(entry.type)}`);
  const rich = schema.data.fields.some((f: any) => f.key === 'body' && f.type === 'richtext');
  return (
    <main className="detail page-block">
      <a className="subtle-link" href={`/${ctx.theme}/${ctx.locale}/content/${entry.type}`}>
        ← {ctx.locale === 'en' ? 'Back to collection' : '返回列表'}
      </a>
      <div className="eyebrow">{entry.type.toUpperCase()}</div>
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
