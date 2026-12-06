export default function NotFound() {
  return (
    <main className="error-page">
      <span>404 / NOT FOUND</span>
      <h1>這個頁面尚未公開。</h1>
      <p>請返回首頁，或切換其他語言。</p>
      <a className="cta" href="/">
        返回首頁 ↗
      </a>
    </main>
  );
}
