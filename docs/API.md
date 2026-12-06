# 前台 API v1

Base URL：`https://your-company.example.com/api/v1`。Scalar：`/api/docs`；OpenAPI JSON：`/api/openapi.json`。

此文件與 Scalar 僅列出前台所需介面。公開資料不需要管理帳號，只有指定語言的已發布內容與公開欄位可取得；缺少翻譯不混用其他語言。後台與草稿預覽是受保護的內部流程，維護說明另見 `ADMIN_INTERNAL.md`。

成功回應為 `{ data: ... }`；列表另有 `meta: { page, pageSize, total }`。錯誤為 `{ error: { code, message, details } }`。

| 方法與路徑 | 用途 |
| --- | --- |
| `GET /site?locale=zh-TW` | 公司、網站設定與 SEO，未發布為 null |
| `GET /site/structure?locale=zh-TW` | 輕量網站結構、已解析的導覽連結、頁面路徑與內容列表 |
| `GET /site/structure?locale=zh-TW&version=123` | 版本相同只回傳 `{ data: { version: 123, unchanged: true } }` |
| `GET /pages?path=about&locale=zh-TW` | 一般頁面、品牌元件與 SEO；首頁 path 為 home；可帶 `preview`（見「草稿預覽」） |
| `GET /content/{type}?locale=zh-TW&page=1&pageSize=12` | 已發布列表；page 預設 1，pageSize 預設 20／上限 100 |
| `GET /content/{type}/{id}?locale=zh-TW` | 穩定 ID 的詳情，缺少語言或下架時為 404；可帶 `preview`（見「草稿預覽」） |
| `GET /schemas` | 可用模型與公開欄位目錄 |
| `GET /schemas/{type}` | 模型公開欄位、版本、中英文名稱及單筆設定（欄位的 `help` 填寫說明不會出現在公開回應） |
| `GET /media/{id}` | 已發布內容引用的圖片或附件，未授權為 404 |
| `POST /inquiries` | 提交聯絡詢問，沒有公開收件讀取介面 |

## 網站結構與導覽

優先使用 `/site/structure` 建立選單。navigation 依後台「導覽選單」排序，使用頁面 ID 解析目前語言網址。頁面下架、封存或缺少翻譯時，對應項目不顯示。pages 只提供 id、title、slug、url、已發布 translations 等輕量資訊，不包含內文與元件配置。

參考前台每 5 秒查版本，未變更時不重新讀取完整頁面，暫時斷線保留最後成功的選單。`GET /content/navigation` 也提供已解析的選單，供舊前台相容。

頁面改網址後，舊路徑的 `/pages` 查詢會回傳目標頁面並附 `redirect`。客製前台應據此永久轉址。一般頁面會拒絕系統保留路徑、開頭／結尾斜線及重複斜線。

## 草稿預覽

後台「預覽」會產生短效憑證，前台以真實網址 `/{外觀}/{語言}/{路徑}?preview=<token>` 顯示草稿。憑證有效 30 分鐘（建立時回傳 `expiresIn: 1800`，單位為秒），只對應一筆內容與一個語言。客製前台可在 `GET /pages` 與 `GET /content/{type}/{id}` 加上 `preview=<token>` 查詢草稿，不需要管理帳號：

- 憑證有效，且與請求的內容 ID（頁面則為該草稿的路徑）及語言完全相符：回傳該筆草稿，另附 `preview: { expiresAt }`（ISO 時間）。`/pages` 的 `data` 為單筆陣列。
- 憑證無效、已過期，或屬於其他內容／語言：不報錯也不授權，回應退回已發布版本（沒有已發布版本時為 404），且沒有 `preview` 欄位。前台可據此提示「預覽連結已失效，顯示線上版本」。
- 帶 `preview` 的請求，無論結果，回應都加上 `Cache-Control: private, no-store` 與 `Referrer-Policy: no-referrer`；前台頁面同時輸出 noindex，避免憑證被索引或經 Referer 外流。
- 憑證也只授權該草稿的公開媒體欄位：`GET /media/{id}?preview=<token>`；已公開的媒體不受影響。
- 列表、網站設定與結構等其他端點不接受預覽。舊的 `GET /preview?token=` 仍可由憑證取回該筆草稿，前台舊連結 `/preview?token=` 會轉到上述真實網址。

## 動態內容與多語

```ts
import type { ApiResponse, ContentDocument } from '@silver/contracts';
const origin = 'https://your-company.example.com';
const response = await fetch(`${origin}/api/v1/content/blog_posts?locale=zh-TW&page=1&pageSize=12`);
if (!response.ok) throw new Error('無法取得文章');
const result: ApiResponse<ContentDocument[]> = await response.json();
```

模型建立後即可查詢，不需重新部署。data 的欄位以 `/schemas/{type}` 為準；title、summary、body、image 是示範模型慣例，自訂模型不必使用這些鍵。

每筆公開內容的 translations 只列已發布語言與 slug。語言切換用相同內容 ID 找目標語言，不直接猜 slug；沒有翻譯時明確提示。關聯只回傳同語言已發布的目標 ID。

## 篩選與分頁

filterField／filterValue 僅適用允許篩選的公開欄位；數字及布林轉成對應型別，多筆關聯採包含查詢。關聯目標若下架或缺少翻譯，回傳空列表。

```text
GET /api/v1/content/products?locale=zh-TW&filterField=category&filterValue=分類ID&page=1&pageSize=12
```

預設消息與產品的公開 category 關聯支援分類篩選；其他自訂模型需由建置人員啟用欄位篩選。參考前台在有可篩選的單筆關聯時顯示分類選取。

## 聯絡表單

```ts
await fetch(`${origin}/api/v1/inquiries`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name: '王小姐', email: 'visitor@example.com', message: '希望了解合作方式。', website: '' }),
});
```

message 為 5–5000 字元、name 為 1–100 字元，另有驗證與限流。website 是蜜罐，正常使用者保持空白。成功回傳 `{ data: { received: true } }`，詢問由企業在後台處理。

## 頁面與媒體

配置有 schemaVersion:1、root.props 與 content 區塊；元件包含 Hero、ImageText、Image、RichText、Gallery、Button、FAQ、ContentList、ContactForm、Columns；各元件的欄位鍵以 `@silver/contracts` 的 `BLOCK_FIELDS`／`BlockPropsMap` 為準。以下為選用文字欄位，留空時前台使用內建預設：Hero 的 `art`（`sculpture`／`image`／`none`）、`image`、`alt`、`note`、`scrollHint`、`artCaption`、`artIndex`；ContentList 的 `showViewAll`、`eyebrow`、`viewAllLabel`、`emptyText`；ContactForm 的 `eyebrow`、`nameLabel`、`emailLabel`、`messageLabel`、`submitLabel`、`successMessage`。Hero 的 `image` 與 ImageText／Image／Gallery 的圖片一樣會計入媒體引用。Columns 使用 left／right 陣列，每個區塊 ID 唯一。品牌色 forest／navy／clay，字體 sans／serif。客製前台自行映射元件，不需載入 Puck。

`GET /site` 的 data 含網站設定的選用欄位（空值時使用內建預設，不會破壞既有前台）：`logo`（圖片 ID）、`footer_note`（頁尾標語）、`copyright`（版權文字，`{year}` 由前台換成年份）、`default_theme`（`studio`／`editorial`／`graphite`／`signal`，網站首頁 `/` 使用；以 zh-TW 設定為準）、`show_theme_switcher`（是否顯示外觀切換列）與 `theme_switcher_label`。既有部署於 API 啟動時自動補上這些欄位。

媒體用 ID 參照，公開網址為 `/api/v1/media/{id}`，PDF 以附件提供。富文字已由後端清理。公開內容與媒體使用 no-store，下架後停止授權新請求；未發布素材及內部欄位不會公開。
