import type { ComponentType, FormEventHandler, ReactNode } from 'react';
import type {
  BlockSpacing,
  BlockTone,
  BlockType,
  ColumnRatio,
  ContentDocument,
} from '@silver/contracts';
import type { BlockEnv } from './env';

/**
 * Text props are typed as ReactNode: the public site passes strings, while the editor canvas may
 * pass inline-editable elements in their place.
 */
type Text = ReactNode;
type Style = { tone?: BlockTone | string; spacing?: BlockSpacing | string };
type WithEnv<P> = P & Style & { env: BlockEnv };

export const blockClassName = (type: string, p: Style) =>
  `page-block block-${type.toLowerCase()} tone-${p.tone ?? 'light'} space-${p.spacing ?? 'normal'}`;

const en = (env: BlockEnv) => env.locale === 'en';

export function HeroBlock(
  p: WithEnv<{ eyebrow?: Text; title?: Text; body?: Text; button?: Text; href?: string }>,
) {
  return (
    <section className={blockClassName('Hero', p)}>
      <div className="hero-content">
        <div className="eyebrow">
          <span /> {p.eyebrow}
        </div>
        <h1>{p.title}</h1>
        <p>{p.body}</p>
        {p.button && (
          <a className="cta" href={p.env.href(p.href ?? '')}>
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
}

/** Rich text HTML must already be sanitized by the caller (the API stores it cleaned). */
export function RichTextBlock(p: WithEnv<{ html?: string }>) {
  return (
    <section className={blockClassName('RichText', p)}>
      <div className="prose" dangerouslySetInnerHTML={{ __html: p.html ?? '' }} />
    </section>
  );
}

export function ImageBlock(p: WithEnv<{ image?: string; alt?: string }>) {
  return p.image ? (
    <section className={blockClassName('Image', p)}>
      <img className="detail-image" src={p.env.mediaUrl(p.image)} alt={p.alt} />
    </section>
  ) : null;
}

export function ImageTextBlock(
  p: WithEnv<{ title?: Text; body?: Text; image?: string; alt?: string }>,
) {
  return (
    <section className={`${blockClassName('ImageText', p)} image-text`}>
      {p.image && <img src={p.env.mediaUrl(p.image)} alt={p.alt} />}
      <div>
        <h2>{p.title}</h2>
        <p>{p.body}</p>
      </div>
    </section>
  );
}

export function GalleryBlock(
  p: WithEnv<{ title?: Text; images?: { image: string; alt?: string }[] }>,
) {
  return (
    <section className={blockClassName('Gallery', p)}>
      <h2>{p.title}</h2>
      <div className="gallery">
        {(p.images ?? []).map((i, n) => (
          <img key={n} src={p.env.mediaUrl(i.image)} alt={i.alt} />
        ))}
      </div>
    </section>
  );
}

export function ButtonBlock(p: WithEnv<{ label?: Text; href?: string }>) {
  return (
    <section className={blockClassName('Button', p)}>
      <a className="cta" href={p.env.href(p.href ?? '')}>
        {p.label} ↗
      </a>
    </section>
  );
}

export function FAQBlock(
  p: WithEnv<{ title?: Text; items?: { question?: Text; answer?: Text }[] }>,
) {
  return (
    <section className={blockClassName('FAQ', p)}>
      <h2>{p.title}</h2>
      {(p.items ?? []).map((i, n) => (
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
}

export function ContactFormBlock(p: WithEnv<{ title?: Text; body?: Text }>) {
  return (
    <section id="contact" className={`${blockClassName('ContactForm', p)} contact-section`}>
      <div>
        <div className="eyebrow">LET’S TALK</div>
        <h2>{p.title}</h2>
        <p>{p.body}</p>
      </div>
      {p.env.contactForm}
    </section>
  );
}

/** Markup of the public contact form. State and submission are supplied by the caller. */
export function ContactFormView({
  english,
  busy = false,
  status = '',
  disabled,
  onSubmit,
}: {
  english: boolean;
  busy?: boolean;
  status?: string;
  /** Render every control disabled (editor canvas). */
  disabled?: boolean;
  onSubmit?: FormEventHandler<HTMLFormElement>;
}) {
  return (
    <form className="contact-form" onSubmit={onSubmit}>
      <div className="form-row">
        <label>
          {english ? 'Your name' : '姓名'}
          <input name="name" autoComplete="name" required maxLength={100} disabled={disabled} />
        </label>
        <label>
          {english ? 'Email address' : '電子信箱'}
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            disabled={disabled}
          />
        </label>
      </div>
      <label>
        {english ? 'What are you thinking about?' : '告訴我們你的想法'}
        <textarea
          name="message"
          required
          minLength={5}
          maxLength={5000}
          rows={3}
          disabled={disabled}
        />
      </label>
      <div className="honeypot" aria-hidden="true">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" disabled={disabled} />
        </label>
      </div>
      <button className="cta" disabled={busy || disabled}>
        {busy
          ? english
            ? 'Sending…'
            : '傳送中…'
          : english
            ? 'Start a conversation ↗'
            : '開始對話 ↗'}
      </button>
      <p role="status" className="form-status">
        {status}
      </p>
    </form>
  );
}

export type CardFields = {
  titleField: string;
  summaryField: string;
  imageField: string;
  linkField: string;
};
const defaultCardFields: CardFields = {
  titleField: 'title',
  summaryField: 'summary',
  imageField: 'image',
  linkField: '',
};

export function Cards({
  items,
  fields = defaultCardFields,
  env,
}: {
  items: ContentDocument[];
  fields?: CardFields;
  env: BlockEnv;
}) {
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
                ? env.href(String(item.data[fields.linkField]))
                : `/${env.theme}/${env.locale}/content/${item.type}/${item.id}`
            }
          >
            <div className={`card-visual visual-${i % 3}`}>
              {image ? (
                <img
                  src={env.mediaUrl(String(image))}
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

/** ContentList with its items already loaded (the caller fetches published content). */
export function ContentListBlock(
  p: WithEnv<{ title?: Text; model?: string; items: ContentDocument[] } & Partial<CardFields>>,
) {
  const fields: CardFields = {
    titleField: p.titleField ?? defaultCardFields.titleField,
    summaryField: p.summaryField ?? defaultCardFields.summaryField,
    imageField: p.imageField ?? defaultCardFields.imageField,
    linkField: p.linkField ?? defaultCardFields.linkField,
  };
  return (
    <section className={blockClassName('ContentList', p)}>
      <div className="section-top">
        <div>
          <div className="eyebrow">SELECTED / COLLECTION</div>
          <h2>{p.title}</h2>
        </div>
        <a className="subtle-link" href={`/${p.env.theme}/${p.env.locale}/content/${p.model}`}>
          {en(p.env) ? 'View all' : '查看全部'} ↗
        </a>
      </div>
      <Cards items={p.items} env={p.env} fields={fields} />
      {!p.items.length && <p>{en(p.env) ? 'No published content yet.' : '目前尚無已發布內容。'}</p>}
    </section>
  );
}

/** Columns with both sides already rendered (nested blocks on the site, drop zones in the editor). */
export function ColumnsBlock(
  p: Style & { ratio?: ColumnRatio | string; left: ReactNode; right: ReactNode },
) {
  return (
    <section className={`${blockClassName('Columns', p)} columns ${p.ratio}`}>
      <div>{p.left}</div>
      <div>{p.right}</div>
    </section>
  );
}

/**
 * The renderer of every block type. ContentList and Columns need data/children prepared by the
 * caller (items, rendered sides); the rest render straight from their stored props plus env.
 */
export const blockRenderers: { [K in BlockType]: ComponentType<any> } = {
  Hero: HeroBlock,
  ImageText: ImageTextBlock,
  Image: ImageBlock,
  RichText: RichTextBlock,
  Gallery: GalleryBlock,
  Button: ButtonBlock,
  FAQ: FAQBlock,
  ContentList: ContentListBlock,
  ContactForm: ContactFormBlock,
  Columns: ColumnsBlock,
};
