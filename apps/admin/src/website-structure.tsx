import { useEffect, useState } from 'react';
import { collectionPath, entryPath, siteUrl } from '@silver/contracts';
import { api } from './api';
import { useRouter } from './router';
import { storedTheme } from './canvas';
import { StatusPill, localeName, translationStatus, WEB_URL } from './status';

export function WebsiteStructure({ select, report }: any) {
  const { link } = useRouter();
  const [structure, setStructure] = useState<any>(null),
    [search, setSearch] = useState('');
  // Links open the live site in the design last chosen in the page editor.
  const theme = storedTheme();
  useEffect(() => {
    api('admin/site-structure')
      .then((r) => setStructure(r.data))
      .catch(report);
  }, []);
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">WEBSITE STRUCTURE</div>
          <h1>所有頁面與網址</h1>
          <p>所有前台頁面與內容入口，集中查看路徑、語言和發布狀態。</p>
        </div>
        <button className="button" onClick={() => select('navigation')}>
          管理導覽與順序
        </button>
      </div>
      <section className="panel form-panel structure-anatomy">
        <h2>每個前台頁面都由三個部分組成</h2>
        <ol className="layout-anatomy">
          <li>
            <b>共用頁首</b>
            <span>Logo、網站名稱、導覽選單 · 全站相同</span>
          </li>
          <li className="is-page">
            <b>頁面內容</b>
            <span>每一頁不同 · 在各頁面的頁面編輯器編輯</span>
          </li>
          <li>
            <b>共用頁尾</b>
            <span>聯絡資訊、版權文字 · 全站相同</span>
          </li>
        </ol>
        <p className="muted">
          頁首與頁尾修改一次就會套用到所有頁面：文字與 Logo 請到{' '}
          <a className="text-link" {...link({ name: 'screen', screen: 'layout' })}>
            頁首與頁尾
          </a>
          ，選單項目與順序請到{' '}
          <a className="text-link" {...link({ name: 'screen', screen: 'navigation' })}>
            導覽選單
          </a>
          。頁面中間的內容則在下方各頁面按「編輯頁面」修改。
        </p>
      </section>
      <section className="panel form-panel">
        <div className="section-heading">
          <h2>一般頁面</h2>
          <button className="button secondary" onClick={() => select('pages')}>
            新增／管理頁面
          </button>
        </div>
        <label>
          搜尋頁面
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="頁面名稱或網址"
          />
        </label>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>頁面</th>
                <th>語言與網址</th>
                <th>狀態</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {structure?.pages
                .filter((e: any) =>
                  JSON.stringify(e.translations).toLowerCase().includes(search.toLowerCase()),
                )
                .map((entry: any) => (
                  <tr key={entry.id}>
                    <td>{entry.translations[0]?.draft.data.title ?? '未命名'}</td>
                    <td>
                      {entry.translations.map((t: any) => {
                        const path =
                          entryPath({
                            type: 'pages',
                            id: entry.id,
                            slug: (t.published ?? t.draft).slug,
                          }) || '/';
                        return (
                          <div key={t.locale}>
                            <span className="locale-chip">{localeName(t.locale)}</span>
                            {t.published ? (
                              <a
                                className="text-link small"
                                href={siteUrl(WEB_URL, theme, t.locale, path === '/' ? '' : path)}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="在網站上查看"
                              >
                                {path} ↗
                              </a>
                            ) : (
                              <span className="muted"> {path}</span>
                            )}
                          </div>
                        );
                      })}
                    </td>
                    <td>
                      <div className="locale-statuses">
                        {entry.translations.map((t: any) => (
                          <div key={t.locale}>
                            <StatusPill
                              status={translationStatus(entry, t.locale)}
                              locale={t.locale}
                            />
                          </div>
                        ))}
                      </div>
                    </td>
                    <td>
                      <button className="text-link" onClick={() => select('pages', entry.id)}>
                        編輯頁面
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {structure && !structure.pages.length && <p>尚無一般頁面，建立後可在此查看。</p>}
      </section>
      <section className="panel form-panel">
        <h2>內容列表與詳情</h2>
        <p className="muted">
          列表由內容模型產生；編輯資料請進入對應模組，連結與排序請至導覽管理。
        </p>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>類型</th>
                <th>列表路徑</th>
                <th>詳情規則</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {structure?.collections.map((model: any) => (
                <tr key={model.key}>
                  <td>{model.name}</td>
                  <td>
                    <a
                      className="text-link small"
                      href={siteUrl(WEB_URL, theme, 'zh-TW', collectionPath(model.key))}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="在網站上查看"
                    >
                      {collectionPath(model.key)} ↗
                    </a>
                  </td>
                  <td>/content/{model.key}/內容 ID</td>
                  <td>
                    <button className="text-link" onClick={() => select(model.key)}>
                      管理內容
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
