import type { Metadata } from 'next';
import '@silver/blocks/styles.css';
export const metadata: Metadata = {
  title: '企業網站',
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant">
      <body>{children}</body>
    </html>
  );
}
