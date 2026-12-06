# 內部管理介面

此文件供核心維護使用，不列入對外 OpenAPI／Scalar。後台仍以伺服器工作階段、HttpOnly Cookie、Origin、CSRF 與角色限制操作，隱藏文件不能取代存取控制。

- `/api/v1/admin/*` 為內部管理介面。建模限 BUILDER，帳號、詢問及網站設定依角色限制。
- 儲存內容需 locale、slug、data、expectedRevision，頁面可含 page；草稿不會自動發布。
- 新登入的工作階段及 Cookie 自登入起有效 30 天，不因操作自動延長；既有工作階段維持原到期時間。
- 服務項目可使用頁面編輯器；首次開啟會帶入既有服務說明，保存草稿後才採用版面。超過 10,000 字元的舊說明需先縮短。第一個已選素材的「圖片／封面」元件同時用作服務列表封面；圖片權限依草稿、預覽與發布狀態控制。
- 導覽另有 navigation：`{ kind: 'page', pageId }`、`{ kind: 'collection', model }` 或 `{ kind: 'external', url }`。舊導覽升級成穩定目標並留下修訂，保留原本草稿與發布狀態。
- 網站結構：`/admin/site-structure`；完整選單排序：`/admin/navigation/order`，需完整 ids 與 expectedIds 做衝突檢查。
- 內容、素材、詢問列表有 page／pageSize／search；另可篩選 archived、素材 kind 或詢問 status。pageSize 上限 100。
- `/admin/entries/{id}/revisions?locale=...` 提供最近 50 筆修訂；還原需 expectedRevision，僅更新草稿。
- 個人變更密碼需目前密碼，保留本次工作階段並登出其他裝置；重設其他帳號密碼會清除該帳號所有工作階段。
- 素材支援替代文字與使用位置；封存只允許沒有目前草稿／發布引用的素材，原檔不刪除，可還原。
- 預覽憑證短效且限定內容與語言；公開列表圖片正常讀取，其他草稿媒體仍被拒絕。
- 模型變更列出受影響內容與頁面映射；需先修正映射再停用／設為私有。停用欄位禁止任意寫入，重啟時驗證及清理舊快照。

升級先執行 pnpm db:migrate。第三版遷移加入媒體引用索引、網站版本、頁面轉址及模型英文名稱。API 初始化補齊既有媒體索引與舊導覽目標。正式部署需先備份並完成 Docker／原生 PostgreSQL 還原演練。
