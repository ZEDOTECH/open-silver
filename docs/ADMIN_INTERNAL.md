# 內部管理介面

此文件供核心維護使用，不列入對外 OpenAPI／Scalar。後台仍以伺服器工作階段、HttpOnly Cookie、Origin、CSRF 與角色限制操作，隱藏文件不能取代存取控制。

- `/api/v1/admin/*` 為內部管理介面。建模限 BUILDER，帳號、詢問及網站設定依角色限制。
- 後台為單頁應用，使用 History API 路由（`apps/admin/src/router.tsx`），路徑定義與解析在 `packages/contracts/src/admin-routes.ts`，前台「編輯此頁」共用同一份。網址前綴由建置時的 `VITE_ADMIN_BASE` 決定：本機開發為 `/`，Docker 為 `/admin/`（proxy 會將 `/admin` 轉址到 `/admin/`）。離開有未儲存修改的表單前會先提醒；頁面編輯器開關不算離開。路徑相對於前綴：

| 路徑 | 畫面 |
| --- | --- |
| `/` | 儀表板 |
| `/structure`、`/layout`、`/navigation`、`/media`、`/inquiries`、`/users`、`/account`、`/models`、`/audit` | 所有頁面與網址（網站結構）、頁首與頁尾、導覽選單、素材、詢問、帳號、個人帳號、內容模型、操作紀錄 |
| `/content/{model}` | 內容列表，查詢字串 `search`、`page`、`archived=1`；網站設定使用 `/site` |
| `/content/{model}/new`、`/content/{model}/{id}` | 內容表單，`locale=zh-TW｜en`；加 `editor=1` 開啟頁面編輯器 |

  路由僅決定顯示什麼畫面（`models`、`audit` 限 BUILDER，`users`、`inquiries`、`site` 不開放 EDITOR；`layout` 開放 EDITOR 唯讀檢視），實際權限仍由 API 檢查。
- 側欄「前台頁面」（`apps/admin/src/sidebar-nav.tsx`）：頁首與頁尾、導覽選單、前 8 個一般頁面（直接開啟 `editor=1`）、新增頁面、所有頁面與網址。頁面清單來自 `/admin/site-structure`，路徑變更或一般頁面列表重新載入（儲存、發布、排序、封存後）時重新取得（250ms 合併）。
- 頁首與頁尾（`apps/admin/src/layout-editor.tsx`）：編輯 `site` 單筆內容中的 logo、title、tagline、email、address、copyright、footer_note、show_theme_switcher、theme_switcher_label，其餘欄位原樣保留。儲存與發布沿用 `PUT /admin/content/site/{id}` 與 `POST /admin/entries/{id}/publish`（含 expectedRevision）。預覽在獨立 iframe 使用 `@silver/blocks` 的 SiteHeader／SiteFooter 與前台樣式，選單為該語言已發布的選單。頁面編輯器畫布中的共用頁首／頁尾設為 `inert`，以虛線與標籤標示，並提供前往 `/layout` 的按鈕（經未儲存修改提醒）。
- 儲存內容需 locale、slug、data、expectedRevision，頁面可含 page；草稿不會自動發布。內容表單與頁面編輯器都可在同一處儲存草稿、預覽與發布，沿用相同的 expectedRevision 檢查；發布前會先儲存目前的編輯並確認。
- 新登入的工作階段及 Cookie 自登入起有效 30 天，不因操作自動延長；既有工作階段維持原到期時間。
- 服務項目可使用頁面編輯器；首次開啟會帶入既有服務說明，保存草稿後才採用版面。超過 10,000 字元的舊說明需先縮短。第一個已選素材的「圖片／封面」元件同時用作服務列表封面；圖片權限依草稿、預覽與發布狀態控制。
- 導覽另有 navigation：`{ kind: 'page', pageId }`、`{ kind: 'collection', model }` 或 `{ kind: 'external', url }`。舊導覽升級成穩定目標並留下修訂，保留原本草稿與發布狀態。
- 網站結構：`/admin/site-structure`；完整選單排序：`/admin/navigation/order`，需完整 ids 與 expectedIds 做衝突檢查。
- 內容、素材、詢問列表有 page／pageSize／search；另可篩選 archived、素材 kind 或詢問 status。pageSize 上限 100。
- `/admin/entries/{id}/revisions?locale=...` 提供最近 50 筆修訂；還原需 expectedRevision，僅更新草稿。
- 個人變更密碼需目前密碼，保留本次工作階段並登出其他裝置；重設其他帳號密碼會清除該帳號所有工作階段。
- 素材支援替代文字與使用位置；封存只允許沒有目前草稿／發布引用的素材，原檔不刪除，可還原。
- 預覽：`POST /admin/entries/{id}/preview`（body 為 `{ locale }`）回傳 `{ token, expiresIn: 1800 }`。憑證有效 30 分鐘，限定單一內容與語言。後台以 `/{外觀}/{語言}/{路徑}?preview=<token>` 開啟前台實際網址（路徑組法為 `packages/contracts/src/routes.ts`），外觀為編輯器目前選擇的外觀；沒有獨立頁面的內容（網站設定、導覽連結）仍由前台 `/preview?token=` 顯示。公開列表圖片正常讀取，其他草稿媒體仍被拒絕。
- 發布狀態：後台內容的每個 translation 附 `status` 與 `hasUnpublishedChanges`，由草稿與已發布快照比對得出。`draft`＝從未發布；`published`＝草稿與線上相同；`changed`＝已發布但草稿有未發布修改；`archived`＝整筆內容已封存（優先於其他狀態）。標示文字集中於 `PUBLISH_STATUS_LABELS`，內容表單、列表、頁面編輯器與網站結構共用。已發布（含 `changed`）的語言提供「在網站上查看」連結，指向線上版本，外觀為編輯器選擇的外觀，未選擇時使用網站設定的預設外觀。
- 頁面編輯器：畫布使用 `@silver/blocks` 的元件與樣式，只注入畫布 iframe（`canvas-iframe.tsx`，`syncHostStyles: false`），不影響後台樣式。上方「預覽外觀」僅影響編輯畫面，選擇存於瀏覽器 localStorage `silver.editor.theme`，不寫入頁面。區塊與欄位鍵由 `BLOCK_TYPES`／`BLOCK_FIELDS` 單一定義，`apps/api/test/blocks.test.ts` 檢查 API 驗證與編輯器設定皆與契約一致。
- 登入狀態：`GET /admin/me` 回傳目前使用者（id、name、email、role）與 csrf。登入時除 HttpOnly 的 `silver_session` 外，另設非 HttpOnly 的提示 cookie `silver_editor=1`（同 Secure／SameSite=Lax／30 天），內容不含機密也不授權任何操作，僅讓公開前台判斷是否顯示「編輯此頁」：前台有該 cookie 才呼叫 `admin/me`，確認角色可開啟目標畫面後才出現連結（網址以 `PUBLIC_ADMIN_URL` 組成），一般訪客不會產生額外請求。登出、以及 AdminGuard 在後台請求得到 401（工作階段過期或撤銷）且帶有任一 cookie 時，兩個 cookie 都會被清除。
- 欄位定義 `help?: string`：給編輯者看的填寫說明，後台會 trim，最多 200 字元，選填；顯示於內容表單與內容模型編輯器預覽，`GET /schemas` 與 `GET /schemas/{type}` 的公開欄位會省略它。內容模型畫面（`apps/admin/src/models-editor.tsx`）分「網站內建模型」與「自訂內容」兩組，欄位列預設收合。
- `GET /admin/dashboard`：回傳 `total`、`published`、`drafts`、`media`，以及 `recent`（依翻譯最後儲存時間排序、不重複的最近 5 筆內容，不含網站設定與導覽項目）、`pending`（最多 5 筆有語言草稿與已發布內容不同的內容，包含從未發布；依最後儲存時間排序）、`unreadInquiries`（狀態為 NEW 的詢問數，EDITOR 為 `null`）。`recent`、`pending` 的項目為附 `status` 的內容（含 model 與 translations）。
- `GET /admin/audit`：每列除原欄位外附 `subject: { kind: 'entry' | 'model' | 'missing', name, model }`，由伺服器批次解析。`entry` 的 `name` 為內容名稱（title、name、第一個文字欄位，最後 slug；優先 zh-TW），`model` 為所屬模型名稱；`model` 的 `name` 為模型名稱（`{model}.reorder` 以模型 key 對應），`model` 為 null；對象不存在時為 `missing`，`name`、`model` 皆為 null。動作名稱的中文由後台對照顯示。
- 模型變更列出受影響內容與頁面映射；需先修正映射再停用／設為私有。停用欄位禁止任意寫入，重啟時驗證及清理舊快照。

升級先執行 pnpm db:migrate。API 啟動時另會執行 `initializeSiteSettings()`：若網站設定模型缺少 `logo`、`footer_note`、`copyright`、`default_theme`、`show_theme_switcher`、`theme_switcher_label`，會補上欄位、升模型版本並留下紀錄；`default_theme` 與 `show_theme_switcher` 另寫入初始值（`studio`、顯示）到既有的草稿與發布內容，不改變發布狀態；全部已存在時不做任何事，可重複執行。第三版遷移加入媒體引用索引、網站版本、頁面轉址及模型英文名稱。API 初始化補齊既有媒體索引與舊導覽目標。正式部署需先備份並完成 Docker／原生 PostgreSQL 還原演練。
