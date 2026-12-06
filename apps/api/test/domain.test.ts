import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  modelSchema,
  validateData,
  validateModelChange,
  validatePage,
  publicFields,
  mediaReferences,
  safeUrl,
  cleanHtml,
  validatePagePath,
} from '../src/domain';
const model = modelSchema.parse({
  key: 'cases',
  name: '案例',
  fields: [
    { key: 'title', label: '標題', type: 'text', required: true },
    { key: 'secret', label: '內部', type: 'text', public: false },
  ],
});
test('drafts allow incomplete fields; publishing requires them', () => {
  assert.deepEqual(validateData(model.fields, {}), {});
  assert.throws(() => validateData(model.fields, {}, true));
});
test('internal and disabled fields never serialize publicly', () => {
  assert.deepEqual(publicFields(model.fields, { title: 'Public', secret: 'Private' }), {
    title: 'Public',
  });
});
test('model keys and field types cannot be changed or removed', () => {
  assert.throws(() => validateModelChange(model, { ...model, key: 'new' }));
  assert.throws(() => validateModelChange(model, { ...model, fields: [] }));
  assert.throws(() =>
    validateModelChange(model, {
      ...model,
      fields: [{ ...model.fields[0], type: 'number' }, model.fields[1]],
    }),
  );
  assert.doesNotThrow(() =>
    validateModelChange(model, {
      ...model,
      fields: [...model.fields, { ...model.fields[0], key: 'extra', required: false }],
    }),
  );
});
test('scripts, unsafe links and unknown page props are rejected or sanitized', () => {
  assert.equal(safeUrl('javascript:alert(1)'), false);
  assert.equal(safeUrl('//evil.example'), false);
  assert.equal(safeUrl('/\\evil.example'), false);
  assert.equal(safeUrl('/products'), true);
  assert.equal(cleanHtml('<script>alert(1)</script><p onclick="x()">Hello</p>'), '<p>Hello</p>');
  assert.equal(
    cleanHtml('<p><b style="color:red">Bold</b> and <i>italic</i></p>'),
    '<p><strong>Bold</strong> and <em>italic</em></p>',
  );
  assert.throws(() =>
    validatePage({
      schemaVersion: 1,
      root: { props: {} },
      content: [{ type: 'Button', props: { id: 'x', label: 'x', href: 'javascript:alert(1)' } }],
    }),
  );
});
test('page validation is recursive and rejects duplicate IDs', () => {
  const block = { type: 'Button', props: { id: 'a', label: 'Go', href: '/products' } };
  assert.throws(() =>
    validatePage({ schemaVersion: 1, root: { props: {} }, content: [block, block] }),
  );
  const page = validatePage({
    schemaVersion: 1,
    root: { props: {} },
    content: [{ type: 'Columns', props: { id: 'cols', ratio: 'equal', left: [block], right: [] } }],
  });
  assert.equal(page?.content[0].props.left.length, 1);
});
test('media allowlist ignores private fields and includes nested page images', () => {
  const fields = modelSchema.parse({
    key: 'photos',
    name: '照片',
    fields: [{ key: 'private', label: '私有圖片', type: 'image', public: false }],
  }).fields;
  const page = validatePage({
    schemaVersion: 1,
    root: { props: {} },
    content: [
      {
        type: 'ImageText',
        props: {
          id: 'photo',
          title: '',
          body: '',
          image: '550e8400-e29b-41d4-a716-446655440000',
          alt: '',
        },
      },
    ],
  });
  assert.deepEqual(mediaReferences(fields, { private: 'secret' }, page), [
    '550e8400-e29b-41d4-a716-446655440000',
  ]);
});
test('invalid calendar dates and undeclared fields are rejected', () => {
  const fields = modelSchema.parse({
    key: 'events',
    name: '活動',
    fields: [{ key: 'date', label: '日期', type: 'date' }],
  }).fields;
  assert.throws(() => validateData(fields, { date: '2026-02-31' }));
  assert.throws(() => validateData(fields, { extra: 'x' }));
});
test('page routes reject system paths and ambiguous slash forms', () => {
  for (const path of [
    'content/news',
    'API/v1',
    'preview',
    'admin/help',
    '/about',
    'about/',
    'our//story',
  ])
    assert.throws(() => validatePagePath(path));
  for (const path of ['home', 'about-us', 'company/history', '關於我們'])
    assert.doesNotThrow(() => validatePagePath(path));
});
test('disabled richtext still sanitizes and public output cleans legacy snapshots', () => {
  const fields = modelSchema.parse({
    key: 'safe',
    name: 'Safe',
    fields: [{ key: 'body', label: 'Body', type: 'richtext', disabled: true }],
  }).fields;
  const raw = '<p>Safe</p><img src=x onerror="alert(1)">';
  assert.equal(validateData(fields, { body: raw }).body, '<p>Safe</p>');
  assert.equal(
    publicFields(
      fields.map((f) => ({ ...f, disabled: false })),
      { body: raw },
    ).body,
    '<p>Safe</p>',
  );
});
