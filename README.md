# Silver · 企業內容工作室

[![CI](https://github.com/ZEDOTECH/open-silver/actions/workflows/ci.yml/badge.svg)](https://github.com/ZEDOTECH/open-silver/actions/workflows/ci.yml)

獨立部署的企業 Headless CMS：線上動態建模、多語發布、品牌元件頁面編輯與 API 驅動前台。

## 專案

| 工作區 | 用途 |
| --- | --- |
| `apps/api` | NestJS、Prisma、PostgreSQL、權限與版本化 REST API |
| `apps/admin` | React / Vite 繁體中文管理介面、Puck 編輯器 |
| `apps/web` | Next.js 參考前台，Studio / Editorial / 炭黑科技 / 亮黃品牌四種外觀 |
| `packages/contracts` | 內容與頁面契約、區塊欄位定義、前台／後台路徑組法 |
| `packages/blocks` | 前台與後台編輯器共用的區塊、頁首頁尾元件及網站樣式 |

前台只經由 HTTP API 讀取資料，不匯入 ORM 或後端服務。前台與後台頁面編輯器使用同一套 `@silver/blocks` 元件，編輯畫面與正式網站一致。

專案名稱為 **Silver**，示範企業品牌為 **ZEDOTECH Design**。目前採用提案 10 的雙向連結圖形搭配提案 05 的厚實字體及 DESIGN 副標，前台頁首頁尾與後台登入頁、側邊欄皆套用同一設計。中英文企業名稱與 SEO 由網站設定 API 提供；初始化 seed 使用同一名稱，既有企業資料不會被 seed 覆寫。

Logo 選型提案頁位於 `/logo-concepts.html`，提供 10 種不同圖形與字體方向、深淺背景切換及偏好標記。此頁僅供比較，選擇款式不會更動現有網站的 Logo。

## 本機啟動（PostgreSQL）

需求：Node.js 24、pnpm 11.25.0、PostgreSQL 17。

```sh
pnpm install
cp .env.example .env
# 編輯 .env，設定資料庫、SESSION_SECRET、SEED_EMAIL、SEED_PASSWORD
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Windows PowerShell 可用 `Copy-Item .env.example .env`。API 的設定會讀取根目錄 `.env`；前台預設連接 `http://localhost:4000`。若變更位址，請在啟動前設定 `API_INTERNAL_URL`、`PUBLIC_API_URL`、`PUBLIC_ADMIN_URL`（前台「編輯此頁」連往的後台位址），以及 Vite 的 `VITE_API_URL` / `VITE_WEB_URL` / `VITE_ADMIN_BASE`（後台的網址前綴，開發時為 `/`，Docker 部署為 `/admin/`）。可放在各應用自己的 `.env.local`。

若 `pnpm` 不在 PATH 上，先執行一次 `corepack enable pnpm`；專案腳本會在內部再呼叫 `pnpm`。

- 管理介面：[localhost:5173](http://localhost:5173)
- 參考前台：[localhost:3000](http://localhost:3000)
- Scalar API 文件：[localhost:4000/api/docs](http://localhost:4000/api/docs)，OpenAPI JSON：`/api/openapi.json`。文件前端資源隨套件自行託管。
- 初始帳號由 `.env` 指定；沒有硬編碼密碼。Seed 不會覆寫既有帳號或內容。

### 沒有 Docker / PostgreSQL 的本機預覽

```sh
pnpm --filter @silver/api exec tsx scripts/local-preview.ts
# 另開兩個終端
pnpm --filter @silver/admin dev
pnpm --filter @silver/web dev
```

這個開發工具使用 PGlite + PostgreSQL socket，僅綁定 loopback，資料放在忽略追蹤的 `.local/`。首次帳號為 `builder@silver.local`，隨機密碼顯示在本機終端；也可先設定 `SEED_EMAIL` / `SEED_PASSWORD`。既有資料庫不會重設密碼。這不是正式部署資料庫，也不能代替正式 PostgreSQL 的併發與備份演練。

## 使用方式

1. 以建置人員登入，在「內容模型」新增例如 `case_studies`，設定標題、摘要與圖片欄位。
2. 左側導覽立即出現新內容類型。新增繁體中文或英文內容，儲存草稿。
3. 點選「儲存並發布」，公開 API 即可取得該語言內容。
4. 在「網站結構 → 新增／管理頁面」編輯首頁，開啟頁面編輯器；加入內容列表區塊，從下拉選單選擇 `case_studies` 及要顯示的欄位。
5. 在編輯器上方按「預覽」確認草稿，再按「發布」。四種前台外觀使用同一份資料與版面配置。

前台底部可切換 Studio、Editorial、炭黑科技（`/graphite/zh-TW`）與亮黃品牌（`/signal/zh-TW`），切換時保留目前的內容路徑與語言。後兩者參考 ZEDOTECH 名片的亮黃 `#ffcb2f`、炭灰與圓弧切角；僅調整前台視覺，企業名稱與內容仍由 API 提供。網站首頁使用的外觀與是否顯示這個切換列，可在「網站設定」調整。

### 所見即所得的頁面編輯器

- 編輯畫布直接使用前台的區塊元件與樣式，並包含真實的頁首、選單與頁尾；前台樣式只載入畫布 iframe，不影響後台介面。
- 上方「預覽外觀」可切換四種外觀，只影響編輯畫面，不存入頁面；選擇會記在瀏覽器中。
- 主視覺、圖文、常見問題、按鈕、聯絡表單等區塊的文字可直接在畫布上點擊修改。
- 內容列表區塊會顯示已發布的真實資料與圖片，欄位以下拉選單選擇。
- 主視覺可設定四段裝飾文字，右側插圖可選內建雕塑、自訂圖片或不顯示；內容列表的小標、「查看全部」及空白提示，聯絡表單的小標、欄位名稱、按鈕與送出成功訊息也都可以修改。留空時使用原本的預設文字。

### 預覽、發布與狀態

- 「預覽」會開啟該內容在前台的實際網址（`/{外觀}/{語言}/{路徑}?preview=…`），使用編輯器目前選擇的外觀；預覽中切換外觀仍顯示草稿，連結 30 分鐘內有效，只能看到該筆內容與該語言的草稿。
- 頁面編輯器內可直接「儲存頁面草稿」、「預覽」與「發布」，發布前會先確認。
- 每個語言分別顯示狀態：草稿（未發布）、已發布、已發布・有未發布修改、已封存。內容表單、內容列表、頁面編輯器與網站結構使用相同標示。
- 已發布的內容在表單、列表與網站結構都有「在網站上查看」連結。

封存內容可還原為草稿，還原後需重新發布才會公開。新增內容模型不需重新部署；新增元件種類需工程師在 `packages/contracts` 定義欄位，並在 `packages/blocks`、API 驗證與編輯器設定中實作（測試會檢查三者一致）。

### 後台網址與「編輯此頁」

- 後台每個畫面、每筆內容與頁面編輯器都有自己的網址（例如 `/content/pages/<id>?locale=zh-TW&editor=1`），重新整理不會回到首頁，可分享給同事；瀏覽器上一頁／下一頁可用，有未儲存修改時會先提醒。
- 已登入後台的人瀏覽前台時，左下角會出現「編輯此頁」，直接開啟對應的後台畫面（一般頁面會開啟頁面編輯器）。一般訪客看不到這個按鈕，也不會產生額外請求。

### 網站設定

「網站設定」除了企業名稱、標語、信箱與地址，還可設定：

- 網站標誌圖片（留空使用內建標誌）
- 頁尾標語與版權文字（`{year}` 會換成當年年份）
- 預設外觀（網站首頁 `/` 與後台預覽、「在網站上查看」使用，以繁體中文版設定為準）
- 是否顯示前台外觀切換列，以及切換列上的文字

既有部署升級後，API 啟動時會自動在網站設定模型補上這些欄位，不會覆寫已填的設定。

### 其他後台功能

「網站結構」集中列出一般頁面、各語言發布狀態及自動產生的內容列表／詳情入口。「導覽選單」管理整個選單的名稱、頁面／內容列表／外部目標及順序；第一次儲存完整選單順序後，以此處為唯一的前台選單排序來源。一般頁面的排序仍控制公開頁面列表；舊部署尚未調整完整選單前，保留原本的頁面排序相容行為。前台每 5 秒及切回視窗時檢查輕量版本，僅在變更時更新選單。頁面改網址後，選單依固定 ID 跟隨，舊網址轉址；目標下架或缺少翻譯則隱藏。

內容編輯支援修訂歷史還原為草稿、未儲存離開提醒與搜尋分頁。媒體可編輯替代文字、查詢引用及封存／還原；被草稿或發布內容引用時不能封存。所有角色可在「我的帳號」更改自己的密碼，管理者依角色權限重設其他帳號密碼。

對外 API 與 Scalar 文件只包含前台所需的公開資料、模型描述、網站結構、頁面、媒體及詢問提交。後台以受 Session、角色及 CSRF 保護的內部介面運作，介面說明見 `docs/ADMIN_INTERNAL.md`。升級既有部署先備份並執行 `pnpm db:migrate`；本機預覽會在完整性遷移前建立 `.local/backups/` 快照，啟動時補建媒體索引並轉換舊選單目標。

## 驗證

```sh
pnpm typecheck
pnpm test
pnpm test:integration
pnpm test:demo
pnpm test:navigation
pnpm build
```

單元測試涵蓋區塊定義在契約、API 驗證與編輯器設定之間的一致性、區塊預設文字、前台與後台路徑組法。整合測試啟動獨立、短暫的 PGlite PostgreSQL socket 與 NestJS HTTP 伺服器，驗證權限、CSRF、草稿隔離、修訂衝突、模型變更、預覽連結的範圍與過期、各語言發布狀態、登入提示 cookie、網站設定升級、媒體公開規則、關聯過濾、頁面往返與資料快照還原，不會連線至 `.env` 的正式資料庫。

## 文件

- [API 契約與範例](docs/API.md)
- [後台內部介面](docs/ADMIN_INTERNAL.md)
- [架構與資料規則](docs/ARCHITECTURE.md)
- [部署、備份與還原](docs/OPERATIONS.md)
- [後續功能 Roadmap](docs/ROADMAP.md)

## 第一版邊界

單一企業／單一網站／每個部署；沒有計費、購物車、審核流程或任意程式碼編輯。沒有 SSO、排程發布、批次匯入、跨企業管理中心。資料列表採簡單篩選與分頁，不提供任意 SQL、巢狀查詢或全文搜尋。模型 API 鍵與欄位型別建立後固定，停用欄位保留歷史資料。

媒體支援 PNG、JPEG、WebP、PDF，單檔 10 MB；PDF 以附件下載。第一版取消快取以確保下架與預覽不透過應用快取外洩。客戶已下載的檔案無法追回。

## 宣傳展示內容

完整中英文家具品牌 Demo、原創示意圖與網站建置服務頁由 seed 建立。一般 seed 僅於空白網站建立展示內容，不覆寫既有部署。

## 授權

本專案程式碼以 [MIT License](LICENSE) 授權釋出。

「ZEDOTECH」名稱與標誌為 ZEDOTECH 的商標，不在程式碼授權範圍內。
