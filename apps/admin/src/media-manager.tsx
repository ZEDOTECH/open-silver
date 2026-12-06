import { useEffect, useState } from 'react';
import { API, api, send } from './api';
import { Pagination } from './pagination';
import { localeName } from './status';
import { confirmLeave, useUnsaved } from './unsaved';

export function MediaManager({ report, notify }: any) {
  const [items, setItems] = useState<any[]>([]),
    [page, setPage] = useState(1),
    [total, setTotal] = useState(0),
    [search, setSearch] = useState(''),
    [archived, setArchived] = useState(false),
    [busy, setBusy] = useState(false),
    [edit, setEdit] = useState<any>(null),
    [baseline, setBaseline] = useState(''),
    [usage, setUsage] = useState<any[] | null>(null);
  useUnsaved(edit, baseline);
  async function load() {
    const r = await api(
      `admin/media?page=${page}&search=${encodeURIComponent(search)}&archived=${archived}`,
    );
    setItems(r.data);
    setTotal(r.meta.total);
    if (!r.data.length && page > 1) setPage(page - 1);
  }
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (active) load().catch(report);
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [page, search, archived]);
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">MEDIA LIBRARY</div>
          <h1>媒體資料庫</h1>
          <p>上傳圖片與 PDF，供各類內容引用。可為圖片填寫「圖片說明（替代文字）」，並查看每個檔案被哪些內容使用。沒有被使用的檔案可封存，之後能從「檢視已封存素材」還原。</p>
        </div>
      </div>
      <section className="panel form-panel">
        <div className="form-grid">
          <label>
            搜尋素材
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="檔名或圖片說明"
            />
          </label>
          <label>
            上傳素材（PNG、JPEG、WebP、PDF，最多 10 MB）
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              disabled={busy}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const input = e.target;
                const body = new FormData();
                body.append('file', file);
                setBusy(true);
                try {
                  await api('admin/media', { method: 'POST', body });
                  setArchived(false);
                  setPage(1);
                  await load();
                  notify('媒體已上傳');
                } catch (e) {
                  report(e);
                } finally {
                  setBusy(false);
                  input.value = '';
                }
              }}
            />
          </label>
        </div>
        <button
          className="text-link"
          onClick={() => {
            if (confirmLeave()) {
              setArchived(!archived);
              setPage(1);
              setEdit(null);
              setBaseline('');
            }
          }}
        >
          {archived ? '返回使用中素材' : '檢視已封存素材'}
        </button>
      </section>
      {edit && (
        <form
          className="panel form-panel"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await api('admin/media/' + edit.id, send('PATCH', { alt: edit.alt }));
              setEdit(null);
              setBaseline('');
              await load();
              notify('圖片說明已更新');
            } catch (e) {
              report(e);
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2>{edit.filename}</h2>
          <label>
            圖片說明（替代文字）
            <textarea
              maxLength={300}
              value={edit.alt}
              onChange={(e) => setEdit({ ...edit, alt: e.target.value })}
            />
            <small className="muted">
              給看不到圖片的訪客（螢幕閱讀器）與搜尋引擎看的簡短描述，例如「淺色木質餐桌與四張椅子」。
            </small>
          </label>
          <button className="button" disabled={busy}>
            儲存
          </button>{' '}
          <button
            type="button"
            className="text-link"
            onClick={() => {
              if (confirmLeave()) {
                setEdit(null);
                setBaseline('');
              }
            }}
          >
            取消
          </button>
        </form>
      )}
      {usage && (
        <section className="panel form-panel">
          <h2>素材使用位置</h2>
          <p className="muted">以下內容正在使用這個檔案。要封存檔案，需先從這些內容中移除它。</p>
          {usage.length ? (
            <ul>
              {usage.map((u, i) => (
                <li key={i}>
                  {u.model} · {u.title} · {localeName(u.locale)} · {u.published ? '已發布' : '草稿'}{' '}
                  {u.archived ? '（已封存內容）' : ''}
                </li>
              ))}
            </ul>
          ) : (
            <p>目前沒有內容引用此素材。</p>
          )}
          <button className="text-link" onClick={() => setUsage(null)}>
            關閉
          </button>
        </section>
      )}
      <div className="media-grid">
        {items.map((m) => (
          <article key={m.id} className="panel media-card">
            {m.mime.startsWith('image/') ? (
              <img src={`${API}/api/v1/admin/media/${m.id}/file`} alt={m.alt || m.filename} />
            ) : (
              <div className="pdf-preview">PDF</div>
            )}
            <div>
              <strong>{m.filename}</strong>
              <small>
                {Math.round(m.size / 1024)} KB · {m.alt || '尚未填寫圖片說明'}
              </small>
              <button
                className="text-link"
                onClick={() => {
                  if (!confirmLeave()) return;
                  const value = { id: m.id, filename: m.filename, alt: m.alt };
                  setEdit(value);
                  setBaseline(JSON.stringify(value));
                }}
              >
                編輯圖片說明（替代文字）
              </button>
              <button
                className="text-link"
                onClick={async () => {
                  try {
                    setUsage((await api(`admin/media/${m.id}/usage`)).data);
                  } catch (e) {
                    report(e);
                  }
                }}
              >
                使用位置（{m._count.references}）
              </button>
              <button
                className="text-link"
                disabled={busy || (!archived && m._count.references > 0)}
                title={
                  archived
                    ? '還原後可再次在內容中選用'
                    : m._count.references
                      ? '這個檔案仍被內容使用，請先從內容中移除後才能封存'
                      : '封存後會從列表隱藏，可從「檢視已封存素材」還原'
                }
                onClick={async () => {
                  setBusy(true);
                  try {
                    await api('admin/media/' + m.id, send('PATCH', { archived: !archived }));
                    await load();
                    notify(archived ? '素材已還原' : '素材已封存');
                  } catch (e) {
                    report(e);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {archived ? '還原素材' : '封存未使用素材'}
              </button>
            </div>
          </article>
        ))}
      </div>
      {!items.length && (
        <section className="panel form-panel">
          <p>{archived ? '沒有已封存的素材。' : '沒有符合條件的素材。可用上方「上傳素材」新增。'}</p>
        </section>
      )}
      <Pagination page={page} total={total} onChange={setPage} busy={busy} />
    </>
  );
}
