# 架構與資料規則

```mermaid
flowchart LR
  Admin[React 管理介面 / Puck] -->|Session + CSRF| API[NestJS REST API]
  Web[Next.js 前台 / 兩種外觀] -->|公開 JSON API| API
  Other[其他框架的客製前台] -->|相同 API| API
  API --> DB[(PostgreSQL)]
  API --> Media[私有媒體目錄]
```

## 工作區

| 工作區 | 說明 |
| --- | --- |
| `apps/api` | NestJS、Prisma、PostgreSQL 的 REST API |
| `apps/admin` | React / Vite 管理介面與 Puck 頁面編輯器 |
| `apps/web` | Next.js 參考前台（四種外觀），只經 HTTP API 讀取資料 |
| `packages/contracts` | 內容與頁面契約、區塊類型與欄位鍵（`BLOCK_TYPES`、`BLOCK_FIELDS`、`BlockPropsMap`）、前台網址組法（`routes.ts`）與後台路徑（`admin-routes.ts`） |
| `packages/blocks` | `@silver/blocks`：前台與後台編輯畫布共用的區塊、頁首頁尾元件及網站樣式 |

## 模型與版本

ContentModel 儲存欄位定義（含選用的 `help` 填寫說明，最多 200 字元，只供後台表單顯示，公開模型描述會省略），ModelVersion 保存不可變模型歷史。Entry 是跨語言穩定 ID；Translation 儲存每個語言的草稿、公開快照及修訂計數；Revision 保存每次儲存與發布時的內容。資料庫結構固定，動態欄位在 JSONB 中，因此新增模型不需要 DDL、程式碼生成或重新部署。

模型修改、內容儲存與發布透過 PostgreSQL 交易鎖定對應模型，並檢查 expectedVersion / expectedRevision，避免同一模型的競爭寫入。單筆模型在交易內檢查唯一性。模型及欄位鍵不允許重新命名；欄位型別、關聯目標、多筆設定固定。停用欄位保留資料但禁止任意覆寫，型別與富文字清理仍有效。模型變更會驗證並保存清理後的快照；公開序列化也再次清理富文字。若停用／隱藏欄位會破壞既有頁面的內容列表映射，先回報受影響頁面，修正映射後才能變更。

## 公開與私有邊界

公開內容永遠讀 published 快照，再用**目前模型**過濾公開欄位。因此把欄位改成私有會立即停止公開，不需重新發布所有內容。公開關聯另外檢查目標的封存與同語言發布狀態。沒有遞迴關聯展開。

頁面配置儲存結構與內容 ID／模型欄位映射，產品、消息等仍為獨立內容。四個示範外觀共用相同配置，差異只在前台 CSS 與呈現方式。區塊類型與欄位鍵只在 `packages/contracts` 定義一次；前台與後台編輯畫布使用同一套 `@silver/blocks` 元件，編輯畫面與正式網站一致，網站樣式只載入畫布 iframe，不進入後台文件。新增特殊元件須在契約定義欄位，並同步實作 `@silver/blocks` 元件、`apps/api/src/domain.ts` 的 zod 驗證與 Puck 編輯器設定；`apps/api/test/blocks.test.ts` 檢查三者一致。

網站設定（`site` 單例）決定前台標誌、頁尾文字、預設外觀（網站首頁 `/`、舊式預覽與後台編輯器預設）及外觀切換列；欄位空值時使用內建預設。既有部署由 API 啟動時的冪等升級補欄位。

媒體檔案置於非公開目錄，不提供靜態目錄。MediaReference 在內容交易內更新草稿與發布引用；公開請求查詢索引並確認來源仍為已發布且未封存，私有欄位不授權公開檔案。預覽憑證只額外授權該內容／語言的公開媒體欄位（含頁面 Hero 圖片）；已公開媒體不因其他預覽憑證被拒絕。封存媒體時鎖定資料列並拒絕仍有引用的資產，保留原始檔供還原。第一版使用 no-store，確保下架不被應用層快取延後。

SiteState 提供單調遞增網站版本，網站結構 API 只傳送路徑、標題、導覽與翻譯資訊；版本不變時不讀取完整頁面配置。導覽用固定頁面 ID 或模型鍵保存目標，各語言獨立發布；PageRedirect 保存已發布舊路徑。一般頁面拒絕與系統路由衝突的網址。第一次完整導覽排序之後，不再混用一般頁面排序。

草稿預覽使用前台真實網址（`/{外觀}/{語言}/{路徑}?preview=<token>`）。憑證 30 分鐘內有效，限定單一內容與語言；公開的頁面與詳情端點在憑證相符時改回草稿，不符、無效或過期時退回已發布版本。帶憑證的回應為 no-store、no-referrer，前台並輸出 noindex。每個語言的發布狀態（`draft`／`published`／`changed`／`archived`）由草稿與發布快照比對，僅在後台回應提供。

後台以 History API 路由運作，登入時另設非 HttpOnly 的 `silver_editor` 提示 cookie，供公開前台決定是否向 `admin/me` 確認並顯示「編輯此頁」；它不含機密、不授權任何操作，登出或工作階段失效時清除。

Scalar 與 OpenAPI 僅公開前台契約，管理與預覽介面從規格移除。這不取代存取控制：內部端點仍有伺服器 Session、角色與 CSRF 驗證，匿名者不能讀取詢問。

## 安全與維運

密碼使用帶隨機 salt 的 scrypt，工作階段隨機 token 僅以 SHA-256 存入資料庫。預覽憑證使用 HMAC-SHA256，30 分鐘到期，不可跨內容或語言重用。登入與詢問速率限制持久化於資料庫。管理寫入同時驗證 Origin 與 CSRF token。

富文字由後端清理；頁面連結拒絕 javascript、協定相對網址與反斜線。上傳使用檔頭簽章辨識允許的圖片／PDF，儲存名稱由伺服器產生，不採用原始檔名。檔案讀取為 no-store，PDF 強制附件下載。

固定資料表變動使用 Prisma migration。每家企業的模型與內容留在自己的資料庫，核心升級不可覆寫企業設定。升級前先建立一致性備份；舊版程式回復時需搭配相容資料庫版本，不能假設 migration 可任意回退。
