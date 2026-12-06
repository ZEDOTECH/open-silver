import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlignLeft,
  ArrowDown,
  ArrowUp,
  Boxes,
  Calendar,
  ChevronDown,
  Hash,
  Image,
  Link2,
  List,
  Paperclip,
  Plus,
  ToggleLeft,
  Trash2,
  TriangleAlert,
  Type,
} from 'lucide-react';
import type { FieldType } from '@silver/contracts';
import { api, send } from './api';
import { confirmLeave, useUnsaved } from './unsaved';
import { useRouter } from './router';

/** Models the website itself reads (site settings, menus, pages). */
const SYSTEM_MODELS = ['site', 'navigation', 'pages'];
const KEY_PATTERN = /^[a-z][a-z0-9_]{0,47}$/;

const FIELD_TYPES: Record<FieldType, { label: string; help: string; icon: typeof Type }> = {
  text: { label: '文字', help: '單行文字，例如標題、作者。', icon: Type },
  richtext: { label: '富文字', help: '可加粗、連結、段落的長文，例如內文。', icon: AlignLeft },
  number: { label: '數字', help: '只能輸入數字，例如價格、排序。', icon: Hash },
  boolean: { label: '是／否', help: '勾選框，例如「是否置頂」。', icon: ToggleLeft },
  date: { label: '日期', help: '從日曆選擇日期，例如發布日期、活動日期。', icon: Calendar },
  select: { label: '選項', help: '從固定選項中選一個，例如分類、狀態。', icon: List },
  image: { label: '圖片', help: '從媒體庫選圖，例如封面、產品照片。', icon: Image },
  file: { label: '檔案', help: '從媒體庫選檔案（如 PDF），例如型錄、說明書。', icon: Paperclip },
  relation: {
    label: '內容關聯',
    help: '連到另一個內容模型的內容，例如消息的分類。',
    icon: Link2,
  },
};
const typeInfo = (type: string) => FIELD_TYPES[type as FieldType] ?? FIELD_TYPES.text;

const FLAGS: [key: string, label: string, help: string][] = [
  ['required', '必填', '未填寫不能儲存。'],
  ['public', '公開', '會顯示在前台與公開 API；取消則只在後台可見。'],
  ['filterable', '可篩選', '可在內容列表與 API 依此欄位篩選。'],
  ['disabled', '停用', '從表單隱藏，保留既有資料。'],
];

type Draft = { key: string; name: string; nameEn: string; singleton: boolean; fields: any[] };

export function Models({ models, refresh, report, notify }: any) {
  const { link } = useRouter();
  const [selected, setSelected] = useState<any>(null),
    [form, setForm] = useState<Draft | null>(null),
    [busy, setBusy] = useState(false),
    [baseline, setBaseline] = useState(''),
    // Stable ids parallel to form.fields: React keys, the expanded row, and "already saved" (prefix s).
    [rows, setRows] = useState<string[]>([]),
    [open, setOpen] = useState<string | null>(null),
    [scrollTo, setScrollTo] = useState<string | null>(null);
  const counter = useRef(0);
  // A closed form (null) is never dirty, even if the last baseline is still stored.
  const dirty = useUnsaved(form, form ? baseline : '');

  useEffect(() => {
    if (!scrollTo) return;
    const row = document.getElementById(`models-field-${scrollTo}`);
    row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    row?.querySelector<HTMLInputElement>('.models-field-details input')?.focus({
      preventScroll: true,
    });
    setScrollTo(null);
  }, [scrollTo]);

  function edit(m: any) {
    if (!confirmLeave()) return;
    setSelected(m);
    const next: Draft = m
      ? { key: m.key, name: m.name, nameEn: m.nameEn ?? '', singleton: m.singleton, fields: m.fields }
      : { key: '', name: '', nameEn: '', singleton: false, fields: [] };
    setForm(next);
    setBaseline(JSON.stringify(next));
    setRows(next.fields.map((_: any, i: number) => (m ? 's' : 'n') + i));
    setOpen(null);
    window.scrollTo({ top: 0 });
  }
  function close() {
    setForm(null);
    setBaseline('');
    setOpen(null);
  }
  function leave() {
    if (confirmLeave()) close();
  }

  if (!form) return <ModelGrid models={models} edit={edit} link={link} />;

  const locked = (i: number) => !!selected && rows[i]?.startsWith('s');
  const system = !!selected && SYSTEM_MODELS.includes(selected.key);
  const field = (i: number, patch: any) =>
    setForm({
      ...form,
      fields: form.fields.map((f, n) => (n === i ? { ...f, ...patch } : f)),
    });
  const move = (i: number, j: number) => {
    if (j < 0 || j >= form.fields.length) return;
    const fields = [...form.fields],
      ids = [...rows];
    [fields[i], fields[j]] = [fields[j], fields[i]];
    [ids[i], ids[j]] = [ids[j], ids[i]];
    setForm({ ...form, fields });
    setRows(ids);
  };
  const remove = (i: number) => {
    if (rows[i] === open) setOpen(null);
    setForm({ ...form, fields: form.fields.filter((_, n) => n !== i) });
    setRows(rows.filter((_, n) => n !== i));
  };
  const add = () => {
    const id = 'n' + rows.length + '-' + ++counter.current;
    setForm({
      ...form,
      fields: [...form.fields, { key: '', label: '', type: 'text', public: true, required: false }],
    });
    setRows([...rows, id]);
    setOpen(id);
    setScrollTo(id);
  };
  async function save() {
    if (!form) return;
    setBusy(true);
    try {
      await api(
        'admin/models' + (selected ? '/' + selected.id : ''),
        send(selected ? 'PUT' : 'POST', {
          definition: form,
          expectedVersion: selected?.version ?? 0,
        }),
      );
      await refresh();
      close();
      notify('模型已更新，無需重新部署');
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }

  const keyInvalid = form.key !== '' && !KEY_PATTERN.test(form.key);
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">CONTENT ARCHITECTURE</div>
          <h1>{selected ? selected.name : '建立模型'}</h1>
          <p className="muted">
            {selected
              ? '編輯欄位與設定；已建立的欄位鍵與型別無法變更。'
              : '設定模型名稱、識別碼與欄位。'}
          </p>
        </div>
        <div>
          <button className="button secondary" onClick={leave}>
            ← 返回內容模型
          </button>
        </div>
      </div>
      <div className="models-editor">
        {system && (
          <div className="models-callout warning" role="note">
            <TriangleAlert size={18} aria-hidden="true" />
            <div>
              <strong>這是網站內建模型</strong>
              <p>網站本身會使用這些欄位。修改或停用欄位前，請先確認前台的用途。</p>
            </div>
          </div>
        )}
        <div className="models-editor-grid">
          <div className="models-editor-main">
            <section className="panel models-section" aria-labelledby="models-basic-title">
              <h2 id="models-basic-title" className="models-section-title">
                <span className="models-step">1</span>基本資料
              </h2>
              <div className="form-grid">
                <label>
                  模型名稱
                  <input
                    value={form.name}
                    placeholder="例如：最新消息"
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                  <small className="models-help">左側選單與內容管理顯示的名稱。</small>
                </label>
                <label>
                  英文顯示名稱
                  <input
                    value={form.nameEn ?? ''}
                    onChange={(e) => setForm({ ...form, nameEn: e.target.value })}
                    placeholder="例如：News"
                  />
                  <small className="models-help">英文版網站使用的名稱，可留空。</small>
                </label>
                <label>
                  API 識別碼
                  <input
                    disabled={!!selected}
                    placeholder="例如：case_studies"
                    value={form.key}
                    aria-invalid={keyInvalid || undefined}
                    onChange={(e) => setForm({ ...form, key: e.target.value })}
                  />
                  <small className={'models-help' + (keyInvalid ? ' is-error' : '')}>
                    API 與網址使用的英文代號，只能用小寫英文、數字與底線，建立後無法變更
                  </small>
                </label>
              </div>
              <fieldset className="models-kind" disabled={!!selected}>
                <legend>內容筆數{selected && <small>（建立後無法變更）</small>}</legend>
                {[
                  [true, '單筆', '整個網站只有一份，例如公司資訊。'],
                  [false, '多筆', '可以新增很多筆，例如消息、產品。'],
                ].map(([value, title, help]) => (
                  <label
                    key={String(value)}
                    className={
                      'models-kind-option' + (form.singleton === value ? ' is-selected' : '')
                    }
                  >
                    <input
                      type="radio"
                      name="models-kind"
                      checked={form.singleton === value}
                      onChange={() => setForm({ ...form, singleton: value as boolean })}
                    />
                    <span>
                      <strong>{title}</strong>
                      <small>{help}</small>
                    </span>
                  </label>
                ))}
              </fieldset>
            </section>

            <section className="panel models-section" aria-labelledby="models-fields-title">
              <div className="models-section-head">
                <h2 id="models-fields-title" className="models-section-title">
                  <span className="models-step">2</span>欄位
                  <span className="pill">{form.fields.length}</span>
                </h2>
                <button className="button secondary" onClick={add}>
                  <Plus size={15} />
                  新增欄位
                </button>
              </div>
              <p className="models-help models-section-intro">
                每個欄位就是編輯者表單上的一個輸入項。點選欄位可展開設定。
              </p>
              {form.fields.length === 0 ? (
                <div className="models-fields-empty">
                  尚未加入欄位。先想想這種內容需要哪些資料，例如標題、日期、封面圖片。
                </div>
              ) : (
                <ol className="models-field-list">
                  {form.fields.map((f, i) => {
                    const id = rows[i] ?? String(i);
                    return (
                      <FieldRow
                        key={id}
                        id={id}
                        index={i}
                        count={form.fields.length}
                        f={f}
                        locked={locked(i)}
                        expanded={open === id}
                        toggle={() => setOpen(open === id ? null : id)}
                        change={(patch: any) => field(i, patch)}
                        move={(dir: number) => move(i, i + dir)}
                        remove={() => remove(i)}
                        models={models}
                      />
                    );
                  })}
                </ol>
              )}
              {form.fields.length > 0 && (
                <button className="button secondary models-add-bottom" onClick={add}>
                  <Plus size={15} />
                  新增欄位
                </button>
              )}
            </section>
          </div>
          <FormPreview
            form={form}
            activeIndex={open ? rows.indexOf(open) : -1}
            models={models}
          />
        </div>
        <div className="models-actionbar">
          <div className="models-actionbar-status">
            {dirty && <strong className="models-dirty">有未儲存的修改</strong>}
            <small>儲存後立即生效，不需要重新部署</small>
          </div>
          <div className="models-actionbar-buttons">
            <button className="button secondary" onClick={leave}>
              取消
            </button>
            <button className="button" disabled={busy} onClick={save}>
              {busy ? '儲存中…' : '儲存模型'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

function ModelGrid({ models, edit, link }: any) {
  const system = SYSTEM_MODELS.map((key) => models.find((m: any) => m.key === key)).filter(
      Boolean,
    ),
    custom = models.filter((m: any) => !SYSTEM_MODELS.includes(m.key));
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">CONTENT ARCHITECTURE</div>
          <h1>內容模型</h1>
          <p className="muted">定義資料結構，讓新的內容需求立即開始。</p>
        </div>
        <div>
          <button className="button" onClick={() => edit(null)}>
            <Plus size={17} />
            建立模型
          </button>
        </div>
      </div>
      <section className="panel models-intro" aria-label="內容模型說明">
        <p className="models-intro-title">
          <strong>內容模型是一種內容的表單樣板</strong>
        </p>
        <ol className="models-steps">
          <li>
            <span className="models-step">1</span>
            <span>在這裡定義欄位（例如最新消息要有標題、日期、封面）</span>
          </li>
          <li>
            <span className="models-step">2</span>
            <span>編輯者在左側「內容管理」用這份表單新增內容</span>
          </li>
          <li>
            <span className="models-step">3</span>
            <span>發布後顯示在前台列表與詳情頁</span>
          </li>
        </ol>
      </section>
      {system.length > 0 && (
        <section className="models-group" aria-labelledby="models-system-title">
          <div className="models-group-head">
            <h2 id="models-system-title">網站內建模型</h2>
            <p className="models-help">網站本身使用，修改欄位前請先確認前台用途。</p>
          </div>
          <div className="models-card-grid">
            {system.map((m: any) => (
              <ModelCard key={m.id} m={m} edit={edit} link={link} system />
            ))}
          </div>
        </section>
      )}
      <section className="models-group" aria-labelledby="models-custom-title">
        <div className="models-group-head">
          <h2 id="models-custom-title">自訂內容</h2>
          <p className="models-help">依網站需求建立的內容類型，例如最新消息、產品、案例。</p>
        </div>
        {custom.length ? (
          <div className="models-card-grid">
            {custom.map((m: any) => (
              <ModelCard key={m.id} m={m} edit={edit} link={link} />
            ))}
          </div>
        ) : (
          <div className="panel models-fields-empty">
            還沒有自訂內容模型。按右上角「建立模型」開始，例如建立「最新消息」。
          </div>
        )}
      </section>
    </>
  );
}

function ModelCard({ m, edit, link, system }: any) {
  const active = m.fields.filter((f: any) => !f.disabled).length;
  return (
    <div className={'panel models-card' + (system ? ' is-system' : '')}>
      <button className="models-card-body" onClick={() => edit(m)}>
        <span className="models-card-top">
          <span className="model-symbol">
            <Boxes />
          </span>
          <span className="pill">{m.singleton ? '單筆' : '多筆'}</span>
        </span>
        <span className="models-card-name">{m.name}</span>
        <code>{m.key}</code>
        <span className="models-card-meta">
          {active} 個欄位{active !== m.fields.length && `（另有 ${m.fields.length - active} 個停用）`}
          {' · '}編輯模型
        </span>
      </button>
      <a className="text-link models-card-link" {...link({ name: 'list', model: m.key })}>
        管理內容 →
      </a>
    </div>
  );
}

function FieldRow({
  id,
  index,
  count,
  f,
  locked,
  expanded,
  toggle,
  change,
  move,
  remove,
  models,
}: any) {
  const info = typeInfo(f.type),
    Icon = info.icon,
    detailsId = `models-field-details-${id}`;
  const keyInvalid = f.key !== '' && !KEY_PATTERN.test(f.key);
  return (
    <li
      id={`models-field-${id}`}
      className={
        'models-field' + (expanded ? ' is-open' : '') + (f.disabled ? ' is-disabled' : '')
      }
    >
      <div className="models-field-row">
        <button
          type="button"
          className="models-field-toggle"
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={toggle}
        >
          <span className="models-field-num">{String(index + 1).padStart(2, '0')}</span>
          <span className="models-field-main">
            <span className="models-field-title">{f.label || '未命名欄位'}</span>
            <span className="models-field-meta">
              <span className="models-type-chip">
                <Icon size={13} aria-hidden="true" />
                {info.label}
              </span>
              {f.key && <code>{f.key}</code>}
              {f.required && <span className="models-badge required-badge">必填</span>}
              {!f.public && <span className="models-badge">不公開</span>}
              {f.disabled && <span className="models-badge muted-badge">已停用</span>}
            </span>
          </span>
          <ChevronDown className="models-chevron" size={18} aria-hidden="true" />
        </button>
        <div className="models-field-actions">
          <button
            type="button"
            className="icon-button"
            aria-label={`上移「${f.label || '未命名欄位'}」`}
            title="上移"
            disabled={index === 0}
            onClick={() => move(-1)}
          >
            <ArrowUp size={16} />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={`下移「${f.label || '未命名欄位'}」`}
            title="下移"
            disabled={index === count - 1}
            onClick={() => move(1)}
          >
            <ArrowDown size={16} />
          </button>
          {!locked && (
            <button
              type="button"
              className="icon-button danger"
              aria-label={`移除「${f.label || '未命名欄位'}」`}
              title="移除"
              onClick={remove}
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </div>
      {expanded && (
        <div className="models-field-details" id={detailsId}>
          {locked && (
            <p className="models-hint">已建立的欄位無法刪除，可改為停用</p>
          )}
          <Group title="基本">
            <div className="form-grid">
              <label>
                欄位名稱
                <input
                  value={f.label}
                  placeholder="例如：標題"
                  onChange={(e) => change({ label: e.target.value })}
                />
                <small className="models-help">編輯者在表單上看到的名稱</small>
              </label>
              <label>
                欄位鍵
                <input
                  disabled={locked}
                  value={f.key}
                  placeholder="例如：title"
                  aria-invalid={keyInvalid || undefined}
                  onChange={(e) => change({ key: e.target.value })}
                />
                <small className={'models-help' + (keyInvalid ? ' is-error' : '')}>
                  API 中使用的代號，建立後無法變更
                  {keyInvalid && '（只能用小寫英文、數字與底線，且以英文開頭）'}
                </small>
              </label>
            </div>
            <label>
              填寫說明（顯示在編輯表單上，可留空）
              <input
                value={f.help ?? ''}
                maxLength={200}
                placeholder="例如：建議尺寸 1600×900"
                onChange={(e) => change({ help: e.target.value || undefined })}
              />
              <small className="models-help">
                提醒編輯者怎麼填，例如建議字數、圖片尺寸或格式。最多 200 字。
              </small>
            </label>
          </Group>
          <Group title="型別">
            <label>
              欄位型別
              <select
                value={f.type}
                disabled={locked}
                onChange={(e) => change({ type: e.target.value })}
              >
                {Object.entries(FIELD_TYPES).map(([v, t]) => (
                  <option key={v} value={v}>
                    {t.label}
                  </option>
                ))}
              </select>
              <small className="models-help">
                <strong>{info.label}：</strong>
                {info.help}
              </small>
            </label>
            {f.type === 'select' && (
              <label>
                選項
                <input
                  value={f.options?.join(',') ?? ''}
                  placeholder="例如：公告,活動,新聞"
                  onChange={(e) => change({ options: e.target.value.split(',') })}
                />
                <small className="models-help">以半形逗號「,」分隔每個選項</small>
              </label>
            )}
            {f.type === 'relation' && (
              <>
                <label>
                  目標模型
                  <select
                    value={f.target ?? ''}
                    disabled={locked}
                    onChange={(e) => change({ target: e.target.value })}
                  >
                    <option value="">請選擇</option>
                    {models.map((m: any) => (
                      <option key={m.key} value={m.key}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <small className="models-help">要連到哪一種內容，例如「分類」。</small>
                </label>
                <Flag
                  label="多筆關聯"
                  help="可以一次選擇多筆內容；建立後無法變更。"
                  checked={!!f.multiple}
                  disabled={locked}
                  onChange={(v: boolean) => change({ multiple: v })}
                />
              </>
            )}
            {['text', 'richtext', 'number'].includes(f.type) && (
              <div className="form-grid">
                <label>
                  {f.type === 'number' ? '最小值' : '最少字數'}
                  <input
                    type="number"
                    value={f.min ?? ''}
                    onChange={(e) =>
                      change({ min: e.target.value === '' ? undefined : Number(e.target.value) })
                    }
                  />
                  <small className="models-help">留空表示不限制</small>
                </label>
                <label>
                  {f.type === 'number' ? '最大值' : '最多字數'}
                  <input
                    type="number"
                    value={f.max ?? ''}
                    onChange={(e) =>
                      change({ max: e.target.value === '' ? undefined : Number(e.target.value) })
                    }
                  />
                  <small className="models-help">留空表示不限制</small>
                </label>
              </div>
            )}
          </Group>
          <Group title="設定">
            <div className="models-flags">
              {FLAGS.map(([key, label, help]) => (
                <Flag
                  key={key}
                  label={label}
                  help={help}
                  checked={!!f[key]}
                  onChange={(v: boolean) => change({ [key]: v })}
                />
              ))}
            </div>
          </Group>
        </div>
      )}
    </li>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="models-group-block">
      <h4>{title}</h4>
      {children}
    </div>
  );
}

function Flag({ label, help, checked, disabled, onChange }: any) {
  return (
    <label className="models-flag">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <strong>{label}</strong>
        <small>{help}</small>
      </span>
    </label>
  );
}

function FormPreview({ form, activeIndex, models }: any) {
  const shown = form.fields
    .map((f: any, i: number) => ({ f, i }))
    .filter(({ f }: any) => !f.disabled);
  const name = form.name || '這個模型';
  return (
    <aside className="panel models-preview" aria-labelledby="models-preview-title">
      <div className="models-preview-head">
        <h2 id="models-preview-title">編輯者看到的表單</h2>
        <p className="models-help">
          在「內容管理 → {name}」新增內容時，會看到這份表單
        </p>
      </div>
      <div className="models-preview-form">
        {shown.length === 0 ? (
          <p className="models-help">加入欄位後，這裡會顯示表單的樣子。</p>
        ) : (
          shown.map(({ f, i }: any) => (
            <div
              key={i}
              className={'models-preview-field' + (i === activeIndex ? ' is-active' : '')}
            >
              <div className="models-preview-label">
                {f.label || '未命名欄位'}
                {f.required && <span className="required"> *</span>}
              </div>
              {f.help?.trim() && <p className="models-preview-help">{f.help.trim()}</p>}
              <PreviewControl f={f} models={models} />
            </div>
          ))
        )}
      </div>
    </aside>
  );
}

function PreviewControl({ f, models }: any) {
  switch (f.type) {
    case 'richtext':
      return (
        <div className="models-preview-rich">
          <div className="models-preview-toolbar" aria-hidden="true">
            <b>B</b>
            <i>I</i>
            <Link2 size={13} />
          </div>
          <textarea disabled tabIndex={-1} rows={3} />
        </div>
      );
    case 'boolean':
      return (
        <span className="models-preview-check">
          <input type="checkbox" disabled tabIndex={-1} />是
        </span>
      );
    case 'select':
      return (
        <select disabled tabIndex={-1}>
          <option>{f.options?.filter(Boolean)[0] ?? '請選擇'}</option>
        </select>
      );
    case 'relation': {
      const target = models.find((m: any) => m.key === f.target);
      return (
        <select disabled tabIndex={-1}>
          <option>
            {target ? `選擇${target.name}${f.multiple ? '（可多選）' : ''}` : '請選擇'}
          </option>
        </select>
      );
    }
    case 'image':
    case 'file': {
      const Icon = f.type === 'image' ? Image : Paperclip;
      return (
        <div className="models-preview-media">
          <Icon size={18} aria-hidden="true" />
          {f.type === 'image' ? '從媒體庫選擇圖片' : '從媒體庫選擇檔案'}
        </div>
      );
    }
    case 'number':
      return <input type="number" disabled tabIndex={-1} />;
    case 'date':
      return <input type="date" disabled tabIndex={-1} />;
    default:
      return <input disabled tabIndex={-1} />;
  }
}
