export function BrandMark() {
  return (
    <span className="logo-icon" aria-hidden="true">
      <svg viewBox="0 0 64 64" fill="none" focusable="false">
        <path
          d="M21 39L15 45A10 10 0 0 1 1 31L20 12A10 10 0 0 1 34 26L28 32"
          transform="translate(8 0)"
          stroke="currentColor"
          strokeWidth="7"
          strokeLinecap="round"
        />
        <path
          className="brand-mark-secondary"
          d="M35 25L41 19A10 10 0 0 1 55 33L36 52A10 10 0 0 1 22 38L28 32"
          strokeWidth="7"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

export function BrandName({ name }: { name: string }) {
  if (name.toLowerCase() !== 'zedotech design') return <span>{name}</span>;
  return (
    <span className="brand-type" aria-hidden="true">
      <span className="brand-title">ZEDOTECH</span>
      <span className="brand-descriptor">
        <i />
        DESIGN
      </span>
    </span>
  );
}
