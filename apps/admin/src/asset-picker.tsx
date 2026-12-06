import { useEffect, useState } from 'react';
import { API, api } from './api';
export function AssetPicker({
  value,
  onChange,
  imagesOnly = true,
}: {
  value: string;
  onChange: (id: string) => void;
  imagesOnly?: boolean;
}) {
  const [items, setItems] = useState<any[]>([]),
    [selected, setSelected] = useState<any>(null),
    [query, setQuery] = useState(''),
    [page, setPage] = useState(1),
    [total, setTotal] = useState(0),
    [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      api(
        `admin/media?page=${page}&pageSize=12&search=${encodeURIComponent(query)}${imagesOnly ? '&kind=image' : ''}`,
      )
        .then((r) => {
          if (active) {
            setItems(r.data);
            setTotal(r.meta.total);
            setError('');
          }
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [page, query, imagesOnly]);
  useEffect(() => {
    let active = true;
    if (value)
      api('admin/media/' + value)
        .then((r) => {
          if (active) setSelected(r.data);
        })
        .catch(() => {
          if (active) setSelected(null);
        });
    else setSelected(null);
    return () => {
      active = false;
    };
  }, [value]);
  return (
    <div className="asset-picker">
      <input
        aria-label="搜尋可選素材"
        placeholder="搜尋檔名或圖片說明…"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setPage(1);
        }}
      />
      <select aria-label="選擇素材" value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">（不使用素材）</option>
        {selected && !items.some((m) => m.id === selected.id) && (
          <option value={selected.id}>{selected.filename}</option>
        )}
        {items.map((m) => (
          <option key={m.id} value={m.id}>
            {m.filename}
          </option>
        ))}
      </select>
      {!total && !error && (
        <small className="muted">
          媒體庫中沒有符合的素材。請先到左側「媒體資料庫」上傳，再回來選擇。
        </small>
      )}
      <div className="asset-picker-pages">
        <button
          type="button"
          className="text-link"
          disabled={page === 1}
          onClick={() => setPage(page - 1)}
        >
          上一頁
        </button>
        <small>
          第 {page} / {Math.max(1, Math.ceil(total / 12))} 頁，共 {total} 個
        </small>
        <button
          type="button"
          className="text-link"
          disabled={page * 12 >= total}
          onClick={() => setPage(page + 1)}
        >
          下一頁
        </button>
      </div>
      {error && <small role="alert">{error}</small>}
      {selected?.mime.startsWith('image/') && (
        <img
          className="field-image"
          src={`${API}/api/v1/admin/media/${selected.id}/file`}
          alt={selected.alt || selected.filename}
        />
      )}
    </div>
  );
}
