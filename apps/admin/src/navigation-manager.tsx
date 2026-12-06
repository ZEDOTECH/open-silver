import { useEffect, useState } from 'react';
import { allAdminContent, api, send } from './api';
import { StatusPill, localeLongName, translationStatus } from './status';
import { confirmLeave, useUnsaved } from './unsaved';

const KIND_HELP: Record<string, string> = {
  page: '網站頁面：連到後台建立的一般頁面，頁面改網址時選單會自動跟著更新。',
  collection: '內容列表：連到某類內容的列表頁，例如所有最新消息。',
  external: '自訂／外部連結：輸入完整網址（例如 https://…），或站內路徑（例如 /about）。',
};

export function NavigationManager({ report, notify }: any) {
  const [items, setItems] = useState<any[]>([]),
    [storedOrder, setStoredOrder] = useState<string[]>([]),
    [structure, setStructure] = useState<any>(null),
    [form, setForm] = useState<any>(null),
    [baseline, setBaseline] = useState(''),
    [locale, setLocale] = useState('zh-TW'),
    [busy, setBusy] = useState(false),
    [archived, setArchived] = useState(false);
  useUnsaved(form, baseline);
  async function load() {
    const [rows, site] = await Promise.all([
      allAdminContent('navigation', archived),
      api('admin/site-structure'),
    ]);
    setStoredOrder(rows.map((entry) => entry.id));
    if (!archived && !site.data.navigationOrdered) {
      const rank = new Map<string, number>(
        site.data.navigation.map((n: any, index: number) => [n.id, index]),
      );
      const published = rows
        .filter((entry) => rank.has(entry.id))
        .sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
      let index = 0;
      setItems(rows.map((entry) => (rank.has(entry.id) ? published[index++] : entry)));
    } else setItems(rows);
    setStructure(site.data);
  }
  useEffect(() => {
    load().catch(report);
  }, [archived]);
  function edit(entry: any, language = locale) {
    if (!confirmLeave()) return;
    const t = entry?.translations.find((t: any) => t.locale === language);
    const publicTarget = structure.navigation?.find((n: any) => n.id === entry?.id)?.target;
    const legacyPage = structure.pages.find((p: any) =>
      p.translations.some(
        (x: any) => '/' + (x.draft.slug === 'home' ? '' : x.draft.slug) === t?.draft.data.url,
      ),
    );
    const match = t?.draft.data.url?.match(/^\/content\/([a-z][a-z0-9_]*)$/);
    const target =
      t?.draft.navigation ??
      publicTarget ??
      (legacyPage
        ? { kind: 'page', pageId: legacyPage.id }
        : match
          ? { kind: 'collection', model: match[1] }
          : { kind: 'external', url: t?.draft.data.url ?? '' });
    const next = {
      id: entry?.id ?? null,
      slug: t?.slug ?? 'menu-' + crypto.randomUUID(),
      title: t?.draft.data.title ?? '',
      data: t?.draft.data ?? {},
      target,
      expectedRevision: t?.revision ?? 0,
    };
    setLocale(language);
    setForm(next);
    setBaseline(JSON.stringify(next));
  }
  async function save(publish: boolean) {
    setBusy(true);
    try {
      if (!form.title.trim()) throw new Error('請輸入選單名稱');
      let url = form.target.url ?? '';
      if (form.target.kind === 'page') {
        const page = structure.pages.find((p: any) => p.id === form.target.pageId);
        const translation = page?.translations.find((t: any) => t.locale === locale);
        if (!page || !translation) throw new Error('請選擇已有此語言內容的頁面');
        const slug = (translation.published ?? translation.draft).slug;
        url = slug === 'home' ? '/' : '/' + slug;
      }
      if (form.target.kind === 'collection') {
        if (!form.target.model) throw new Error('請選擇內容列表');
        url = '/content/' + form.target.model;
      }
      const result = await api(
        'admin/content/navigation' + (form.id ? '/' + form.id : ''),
        send(form.id ? 'PUT' : 'POST', {
          locale,
          slug: form.slug,
          expectedRevision: form.expectedRevision,
          data: { ...form.data, title: form.title, url },
          navigation: form.target,
        }),
      );
      const saved = { ...form, id: result.data.entryId, expectedRevision: result.data.revision };
      setForm(saved);
      setBaseline(JSON.stringify(saved));
      if (publish) {
        await api(
          `admin/entries/${result.data.entryId}/publish`,
          send('POST', { locale, expectedRevision: result.data.revision }),
        );
        setForm(null);
        setBaseline('');
      }
      await load();
      notify(publish ? '選單已發布，前台將自動更新' : '選單草稿已儲存');
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  async function move(index: number, direction: number) {
    if (busy) return;
    const ids = items.map((e) => e.id),
      expectedIds = storedOrder;
    [ids[index], ids[index + direction]] = [ids[index + direction], ids[index]];
    setBusy(true);
    try {
      await api('admin/navigation/order', send('POST', { ids, expectedIds }));
      await load();
      notify('完整選單順序已儲存');
    } catch (e) {
      report(e);
      await load();
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">SITE NAVIGATION</div>
          <h1>導覽選單</h1>
          <p>
            這裡設定網站最上方的選單（頁首），所有頁面共用。連到頁面的項目會隨頁面網址自動更新；該語言未發布時不會顯示。封存的項目可從「檢視已封存」還原。
          </p>
        </div>
        <button className="button" disabled={!structure || busy} onClick={() => edit(null)}>
          新增選單項目
        </button>
      </div>
      {form && (
        <section className="panel form-panel">
          <fieldset disabled={busy}>
            <div className="tabs">
              {['zh-TW', 'en'].map((language) => (
                <button
                  key={language}
                  className={locale === language ? 'selected' : ''}
                  onClick={() =>
                    edit(
                      items.find((e) => e.id === form.id),
                      language,
                    )
                  }
                >
                  {localeLongName(language)}
                </button>
              ))}
            </div>
            <label>
              選單名稱
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </label>
            <label>
              連結類型
              <select
                value={form.target.kind}
                onChange={(e) =>
                  setForm({
                    ...form,
                    target: {
                      kind: e.target.value,
                      ...(e.target.value === 'external' ? { url: '' } : {}),
                    },
                  })
                }
              >
                <option value="page">網站頁面</option>
                <option value="collection">內容列表</option>
                <option value="external">自訂／外部連結</option>
              </select>
              <small className="muted">{KIND_HELP[form.target.kind]}</small>
            </label>
            {form.target.kind === 'page' && (
              <label>
                目標頁面
                <select
                  value={form.target.pageId ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, target: { kind: 'page', pageId: e.target.value } })
                  }
                >
                  <option value="">請選擇</option>
                  {structure.pages.map((p: any) => (
                    <option key={p.id} value={p.id}>
                      {p.translations.find((t: any) => t.locale === locale)?.draft.data.title ??
                        p.translations[0]?.draft.data.title}{' '}
                      {p.translations.some((t: any) => t.locale === locale && t.published)
                        ? ''
                        : '（此語言尚未發布）'}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {form.target.kind === 'collection' && (
              <label>
                內容列表
                <select
                  value={form.target.model ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, target: { kind: 'collection', model: e.target.value } })
                  }
                >
                  <option value="">請選擇</option>
                  {structure.collections.map((m: any) => (
                    <option key={m.key} value={m.key}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {form.target.kind === 'external' && (
              <label>
                網址
                <input
                  value={form.target.url ?? ''}
                  placeholder="https://example.com 或 /自訂路徑"
                  onChange={(e) =>
                    setForm({ ...form, target: { kind: 'external', url: e.target.value } })
                  }
                />
              </label>
            )}
            <p className="muted">
              「儲存草稿」只存起來，不會改變網站上的選單；「儲存並發布」會讓這個語言的選單項目立即顯示在網站上。
            </p>
            <button className="button" onClick={() => save(true)}>
              儲存並發布
            </button>{' '}
            <button className="button secondary" onClick={() => save(false)}>
              儲存草稿
            </button>{' '}
            <button
              className="text-link"
              onClick={() => {
                if (confirmLeave()) {
                  setForm(null);
                  setBaseline('');
                }
              }}
            >
              取消
            </button>
          </fieldset>
        </section>
      )}
      <section className="panel form-panel">
        <button
          className="text-link"
          onClick={() => {
            if (confirmLeave()) {
              setArchived(!archived);
              setForm(null);
              setBaseline('');
            }
          }}
        >
          {archived ? '返回使用中選單' : '檢視已封存'}
        </button>
        {!archived && (
          <p className="muted">
            順序（↑↓）即網站選單由左到右的順序。調整後會立即儲存並套用到網站，不需另外發布；尚未發布的項目不會顯示，但仍佔有順位。
          </p>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>順序</th>
                <th>選單</th>
                <th>發布狀態</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, index) => (
                <tr key={item.id}>
                  <td>
                    {index + 1}{' '}
                    {!archived && (
                      <>
                        <button
                          className="text-link"
                          aria-label={`上移選單 ${(item.translations.find((t: any) => t.locale === 'zh-TW') ?? item.translations[0])?.draft.data.title}`}
                          disabled={busy || !!form || index === 0}
                          onClick={() => move(index, -1)}
                        >
                          ↑
                        </button>
                        <button
                          className="text-link"
                          aria-label={`下移選單 ${(item.translations.find((t: any) => t.locale === 'zh-TW') ?? item.translations[0])?.draft.data.title}`}
                          disabled={busy || !!form || index === items.length - 1}
                          onClick={() => move(index, 1)}
                        >
                          ↓
                        </button>
                      </>
                    )}
                  </td>
                  <td>
                    {(
                      item.translations.find((t: any) => t.locale === 'zh-TW') ??
                      item.translations[0]
                    )?.draft.data.title ?? '未命名'}
                  </td>
                  <td>
                    {item.translations.map((t: any) => (
                      <div key={t.locale}>
                        <StatusPill status={translationStatus(item, t.locale)} locale={t.locale} />
                      </div>
                    ))}
                  </td>
                  <td>
                    {!archived && (
                      <button className="text-link" onClick={() => edit(item)}>
                        編輯
                      </button>
                    )}
                    <button
                      className="text-link"
                      disabled={busy}
                      onClick={async () => {
                        if (!confirmLeave()) return;
                        if (!archived && !confirm('封存此選單項目？可以稍後還原為草稿。')) return;
                        try {
                          await api(
                            `admin/entries/${item.id}/${archived ? 'restore' : 'archive'}`,
                            send('POST'),
                          );
                          setForm(null);
                          setBaseline('');
                          await load();
                        } catch (e) {
                          report(e);
                        }
                      }}
                    >
                      {archived ? '還原為草稿' : '封存'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
