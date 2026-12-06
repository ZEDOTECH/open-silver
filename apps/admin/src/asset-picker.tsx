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
        placeholder="搜尋檔名或替代文字…"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setPage(1);
        }}
      />
      <select aria-label="選擇素材" value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">未選擇素材</option>
        {selected && !items.some((m) => m.id === selected.id) && (
          <option value={selected.id}>{selected.filename}</option>
        )}
        {items.map((m) => (
          <option key={m.id} value={m.id}>
            {m.filename}
          </option>
        ))}
      </select>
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
          {page} / {Math.max(1, Math.ceil(total / 12))}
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
