import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import {
  ContactFormBlock,
  ContactFormView,
  ContentListBlock,
  HeroBlock,
  SiteFooter,
  SiteHeader,
  type BlockEnv,
} from '../../../packages/blocks/src/index';

// React lives with the apps that render blocks; the API package only checks the shared markup.
const web = createRequire(join(__dirname, '../../web/package.json'));
const { createElement } = web('react') as typeof import('react');
const { renderToStaticMarkup } = web('react-dom/server') as typeof import('react-dom/server');
const html = (component: any, props: Record<string, unknown>) =>
  renderToStaticMarkup(createElement(component, props));

const env = (locale = 'zh-TW', contactForm?: BlockEnv['contactForm']): BlockEnv => ({
  theme: 'studio',
  locale,
  mediaUrl: (id) => `/media/${id}`,
  href: (value) => value,
  contactForm,
});
const hero = { eyebrow: 'E', title: 'T', body: 'B', button: '', href: '' };

test('Hero: empty optional texts render the built-in captions and sculpture (unchanged markup)', () => {
  const expected =
    '<section class="page-block block-hero tone-light space-normal"><div class="hero-content">' +
    '<div class="eyebrow"><span></span> E</div><h1>T</h1><p>B</p><div class="hero-note">' +
    '<span>01 — IDEAS INTO IMPACT</span><span>SCROLL TO EXPLORE ↓</span></div></div>' +
    '<div class="hero-art" aria-hidden="true"><div class="sculpture"><div class="sculpture-ball"></div>' +
    '<div class="sculpture-arch"></div><div class="sculpture-block"></div></div>' +
    '<span class="art-caption">FORM / MATERIAL / EVERYDAY</span><span class="art-number">Z—01</span>' +
    '</div></section>';
  assert.equal(html(HeroBlock, { ...hero, env: env() }), expected);
  const blank = { note: '', scrollHint: '', artCaption: '', artIndex: '', art: 'sculpture' };
  assert.equal(html(HeroBlock, { ...hero, ...blank, env: env() }), expected);
  // An image artwork without a chosen image keeps the sculpture.
  assert.equal(html(HeroBlock, { ...hero, art: 'image', image: '', env: env() }), expected);
});

test('Hero: configured captions, image artwork and no artwork', () => {
  const custom = html(HeroBlock, {
    ...hero,
    note: 'N1',
    scrollHint: 'S1',
    artCaption: 'C1',
    artIndex: 'I1',
    env: env(),
  });
  for (const text of ['<span>N1</span>', '<span>S1</span>', '>C1</span>', '>I1</span>'])
    assert.ok(custom.includes(text), text);
  assert.ok(!custom.includes('IDEAS INTO IMPACT'));
  const image = html(HeroBlock, {
    ...hero,
    art: 'image',
    image: '11111111-1111-4111-8111-111111111111',
    alt: 'Photo',
    env: env(),
  });
  assert.ok(
    image.includes(
      '<div class="hero-art hero-art-image"><img src="/media/11111111-1111-4111-8111-111111111111" alt="Photo"/>',
    ),
  );
  assert.ok(!image.includes('sculpture'));
  const none = html(HeroBlock, { ...hero, art: 'none', env: env() });
  assert.ok(
    none.startsWith('<section class="page-block block-hero tone-light space-normal hero-no-art">'),
  );
  assert.ok(!none.includes('class="hero-art') && !none.includes('sculpture'));
  assert.ok(none.includes('IDEAS INTO IMPACT'));
});

test('ContentList: locale-aware defaults, configured texts and hiding "view all"', () => {
  const list = (locale: string, extra: Record<string, unknown> = {}) =>
    html(ContentListBlock, {
      title: 'L',
      model: 'products',
      items: [],
      env: env(locale),
      ...extra,
    });
  assert.equal(
    list('zh-TW'),
    '<section class="page-block block-contentlist tone-light space-normal"><div class="section-top">' +
      '<div><div class="eyebrow">SELECTED / COLLECTION</div><h2>L</h2></div>' +
      '<a class="subtle-link" href="/studio/zh-TW/content/products">查看全部 ↗</a></div>' +
      '<div class="cards"></div><p>目前尚無已發布內容。</p></section>',
  );
  assert.equal(list('zh-TW', { eyebrow: '', viewAllLabel: '', emptyText: '' }), list('zh-TW'));
  const english = list('en');
  assert.ok(english.includes('View all ↗') && english.includes('No published content yet.'));
  const custom = list('en', {
    eyebrow: 'PICKS',
    viewAllLabel: 'Everything',
    emptyText: 'Nothing yet',
  });
  assert.ok(custom.includes('<div class="eyebrow">PICKS</div>'));
  assert.ok(custom.includes('Everything ↗') && custom.includes('<p>Nothing yet</p>'));
  assert.ok(!list('en', { showViewAll: false }).includes('subtle-link'));
  assert.ok(list('en', { showViewAll: true }).includes('subtle-link'));
});

test('ContactForm: default and configured eyebrow and form labels', () => {
  const seen: unknown[] = [];
  const form = (locale: string) => (labels: any) => {
    seen.push(labels);
    return createElement(ContactFormView, { english: locale === 'en', labels });
  };
  const block = (locale: string, extra: Record<string, unknown> = {}) =>
    html(ContactFormBlock, { title: 'T', body: 'B', env: env(locale, form(locale)), ...extra });
  const zh = block('zh-TW');
  assert.ok(zh.includes('<div class="eyebrow">LET’S TALK</div>'));
  for (const text of ['姓名', '電子信箱', '告訴我們你的想法', '開始對話 ↗'])
    assert.ok(zh.includes(text));
  const en = block('en');
  for (const text of ['Your name', 'Email address', 'What are you thinking about?'])
    assert.ok(en.includes(text), text);
  assert.ok(en.includes('Start a conversation ↗'));
  assert.equal(
    block('en', {
      eyebrow: '',
      nameLabel: '',
      emailLabel: '',
      messageLabel: '',
      submitLabel: '',
    }),
    en,
  );
  const custom = block('en', {
    eyebrow: 'HELLO',
    nameLabel: 'Name',
    emailLabel: 'Mail',
    messageLabel: 'Note',
    submitLabel: 'Send',
    successMessage: 'Done',
  });
  assert.ok(custom.includes('<div class="eyebrow">HELLO</div>'));
  for (const text of ['>Name<', '>Mail<', '>Note<', '>Send</button>'])
    assert.ok(custom.includes(text), text);
  assert.deepEqual(seen.at(-1), {
    nameLabel: 'Name',
    emailLabel: 'Mail',
    messageLabel: 'Note',
    submitLabel: 'Send',
    successMessage: 'Done',
  });
});

test('Site header/footer: logo image, footer note and copyright with {year}', () => {
  const year = new Date().getFullYear();
  const site = { title: 'Acme', tagline: 'Tag', email: 'a@example.com', address: 'Addr' };
  const footer = html(SiteFooter, { site, homeHref: '/studio/en' });
  assert.ok(
    footer.includes(
      `<div class="footer-bottom"><span>© ${year} Acme. ALL RIGHTS RESERVED.</span><span>DESIGNED TO KEEP EVOLVING.</span></div>`,
    ),
  );
  assert.equal(
    html(SiteFooter, { site: { ...site, copyright: '', footer_note: '' }, homeHref: '/studio/en' }),
    footer,
  );
  const custom = html(SiteFooter, {
    site: { ...site, copyright: '© {year} Acme Ltd. Since {year}', footer_note: 'Made well.' },
    homeHref: '/studio/en',
  });
  assert.ok(
    custom.includes(`<span>© ${year} Acme Ltd. Since ${year}</span><span>Made well.</span>`),
  );
  const logo = '22222222-2222-4222-8222-222222222222';
  const header = (extra: Record<string, unknown>) =>
    html(SiteHeader, {
      site: { ...site, ...extra },
      homeHref: '/',
      nav: null,
      mediaUrl: (id: string) => `/m/${id}`,
    });
  const plain = header({});
  assert.ok(plain.includes('class="logo-icon logo-monogram"'));
  assert.ok(plain.includes('>A</span>') && plain.includes('Acme'));
  const withLogo = header({ logo });
  assert.ok(withLogo.includes(`<img class="logo-image" src="/m/${logo}" alt="Acme"/>`));
  assert.ok(!withLogo.includes('logo-icon'));
  // Without a media resolver the default wordmark is kept.
  assert.ok(
    html(SiteHeader, { site: { ...site, logo }, homeHref: '/', nav: null }).includes('logo-icon'),
  );
});
