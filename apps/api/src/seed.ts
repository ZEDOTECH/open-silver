import './config';
import { Database } from './database';
import { ContentService } from './content.service';
import { passwordHash } from './security';
import { modelSchema } from './domain';
import { populateDemo } from './demo-seed';
import { SITE_SETTINGS_FIELDS } from './site-settings';
export async function seed(db: Database) {
  const email = process.env.SEED_EMAIL,
    password = process.env.SEED_PASSWORD;
  if (!email || !password || password.length < 12)
    throw new Error('Set SEED_EMAIL and a SEED_PASSWORD of at least 12 characters');
  const user = await db.user.upsert({
    where: { email },
    create: { email, name: '建置管理員', role: 'BUILDER', passwordHash: passwordHash(password) },
    update: {},
  });
  const service = new ContentService(db);
  const text = (key: string, label: string, required = false) => ({
    key,
    label,
    type: 'text',
    public: true,
    required,
  });
  const models = [
    {
      key: 'site',
      name: '公司與網站設定',
      singleton: true,
      fields: [
        text('title', '企業名稱', true),
        text('tagline', '品牌標語'),
        text('email', '聯絡信箱'),
        text('address', '公司地址'),
        ...SITE_SETTINGS_FIELDS,
      ],
    },
    {
      key: 'navigation',
      name: '導覽選單',
      fields: [text('title', '選單名稱', true), text('url', '連結', true)],
    },
    { key: 'pages', name: '一般頁面', fields: [text('title', '頁面名稱', true)] },
    { key: 'news_categories', name: '消息分類', fields: [text('title', '分類名稱', true)] },
    { key: 'product_categories', name: '產品分類', fields: [text('title', '分類名稱', true)] },
    {
      key: 'news',
      name: '最新消息',
      fields: [
        text('title', '標題', true),
        text('summary', '摘要'),
        { key: 'body', label: '內文', type: 'richtext' },
        { key: 'image', label: '封面圖片', type: 'image' },
        { key: 'category', label: '分類', type: 'relation', target: 'news_categories' },
      ],
    },
    {
      key: 'products',
      name: '產品展示',
      fields: [
        text('title', '產品名稱', true),
        text('summary', '產品摘要'),
        { key: 'body', label: '產品介紹', type: 'richtext' },
        { key: 'image', label: '產品圖片', type: 'image' },
        { key: 'category', label: '分類', type: 'relation', target: 'product_categories' },
        text('specification', '規格'),
        { key: 'internal_note', label: '內部備註', type: 'text', public: false },
      ],
    },
    {
      key: 'services',
      name: '服務項目',
      fields: [
        text('title', '服務名稱', true),
        text('summary', '服務摘要'),
        { key: 'body', label: '服務說明', type: 'richtext' },
      ],
    },
  ];
  for (const raw of models) {
    const definition = modelSchema.parse(raw);
    if (!(await db.contentModel.findUnique({ where: { key: definition.key } })))
      await service.saveModel({ definition, expectedVersion: 0 }, user.id);
  }
  if ((await db.entry.count()) === 0) await populateDemo(db, user.id);
  console.log('Seed complete. Existing accounts and content were preserved.');
}
if (require.main === module) {
  const db = new Database();
  seed(db)
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => db.$disconnect());
}
