export function Pagination({
  page,
  total,
  pageSize = 20,
  onChange,
  busy = false,
}: {
  page: number;
  total: number;
  pageSize?: number;
  onChange: (page: number) => void;
  busy?: boolean;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="list-pagination">
      <span>
        共 {total} 筆 · 第 {page} / {pages} 頁
      </span>
      <button
        className="button secondary"
        disabled={busy || page <= 1}
        onClick={() => onChange(page - 1)}
      >
        上一頁
      </button>
      <button
        className="button secondary"
        disabled={busy || page >= pages}
        onClick={() => onChange(page + 1)}
      >
        下一頁
      </button>
    </div>
  );
}
