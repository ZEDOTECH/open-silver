export function AdminBrand() {
  return (
    <span className="admin-brand" role="img" aria-label="ZEDOTECH Design">
      <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" focusable="false">
        <path
          d="M21 39L15 45A10 10 0 0 1 1 31L20 12A10 10 0 0 1 34 26L28 32"
          transform="translate(8 0)"
          stroke="currentColor"
          strokeWidth="7"
          strokeLinecap="round"
        />
        <path
          className="admin-brand-secondary"
          d="M35 25L41 19A10 10 0 0 1 55 33L36 52A10 10 0 0 1 22 38L28 32"
          strokeWidth="7"
          strokeLinecap="round"
        />
      </svg>
      <span className="admin-brand-type" aria-hidden="true">
        <strong className="admin-brand-name">ZEDOTECH</strong>
        <span className="admin-brand-descriptor">
          <i />
          DESIGN
          <i />
        </span>
      </span>
    </span>
  );
}
