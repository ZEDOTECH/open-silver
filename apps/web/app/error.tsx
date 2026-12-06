'use client';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="error-page">
      <span>ZEDOTECH Design</span>
      <h1>內容暫時無法載入</h1>
      <p>請確認 API 服務已啟動；預覽連結可能已過期。</p>
      <button className="cta" onClick={reset}>
        重新載入 ↗
      </button>
      <a href="/">返回首頁</a>
    </main>
  );
}
