# 部署與維運

## 首次部署

1. 複製 `deploy/production.env.example` 為 `.env`，設定唯一密鑰、資料庫密碼、初始帳號與網站 HTTPS origin。資料庫密碼使用隨機英數字，避免 URL 特殊字元未編碼。
2. 在受信任的 HTTPS ingress / load balancer 後方部署。Compose proxy 只接收內部 HTTP，不自行申請憑證。
3. 執行 `docker compose --env-file .env up -d --build`。migrate 等待資料庫健康後套用 migration；API 等待 migration 成功。
4. 執行 `docker compose --env-file .env exec api pnpm db:seed`。初始資料建立中英文首頁、產品、服務、消息與選單；已有內容不覆寫。
5. 開啟 `/admin/` 登入（Docker 映像的管理介面建置於 `/admin/` 前綴，`/admin` 會轉址過去）；前台根目錄使用網站設定的預設外觀（初始為 Studio）。示範外觀位於 `/studio/zh-TW`、`/editorial/zh-TW`、`/graphite/zh-TW` 與 `/signal/zh-TW`。
6. 確認 `/api/v1/health`、API 文件、登入、儲存、預覽、發布與媒體上傳。

前台的「編輯此頁」連結指向 `PUBLIC_ADMIN_URL`，Compose 預設為 `/admin`；管理介面放在其他網址時才需設定。本機開發則在 `.env` 設定 `PUBLIC_ADMIN_URL`（預設 `http://localhost:5173`）與 `VITE_ADMIN_BASE`（開發 `/`，Docker 建置為 `/admin/`，需與 `PUBLIC_ADMIN_URL` 的路徑一致）。

本機 HTTP 驗證可直接使用正式設定（`COOKIE_SECURE=true`、`APP_ENV=production`），只把 `SITE_ORIGIN` 設為 `http://localhost:<HTTP_PORT>`（須含連接埠）並以 `http://localhost` 開啟：瀏覽器將 localhost 視為安全來源，會儲存並送出 Secure cookie。若改用區網 IP 或其他主機名稱以 HTTP 連線，Secure cookie 不會生效，登入後會立即失去工作階段；此時才設定 `COOKIE_SECURE=false`、`APP_ENV=development`。正式環境必須使用 HTTPS 與 Secure cookie。不要公開 PostgreSQL port。

## 升級

- 發布新的版本化映像，設定 SILVER_VERSION，先備份。
- 建置並執行 migration，成功後重建 API、web、admin 與 proxy。
- 逐一檢查企業的模型與已發布內容；seed 僅供初始化，不能作為強制同步客戶資料的工具。
- 完整性 migration 新增媒體引用索引、網站版本與頁面轉址表；API 首次啟動會補建既有媒體索引並將舊導覽網址轉為固定頁面／模型目標。大型內容庫請預留維護時間，啟動成功後檢查各語言選單。
- API 啟動時還會執行網站設定升級：若 `site` 模型缺少標誌、頁尾標語、版權、預設外觀、外觀切換列等欄位，自動補上並將預設外觀與切換列的初始值（Studio、顯示）寫入既有內容，不改變發布狀態；重複啟動不會再變動，不覆寫已填的設定。升級後以後台「網站設定」確認內容。
- 升級後管理介面網址固定在 `VITE_ADMIN_BASE` 前綴下；若自行建置管理介面或自訂反向代理，需確認該前綴與 `/admin` 轉址一致，且前台的 `PUBLIC_ADMIN_URL` 指向相同位置。
- 模型清理若改變既有快照會提高內容修訂；管理者升級後應重新載入後台，避免持舊修訂儲存。
- 使用 `docker compose logs --since=15m api` 查看錯誤。`/api/v1/health` 包含資料庫連線檢查。

## 一致性備份

```sh
node scripts/backup.mjs backup backups/2026-10-25 --env-file .env
```

腳本先停止會寫入資料的應用與 proxy，保留資料庫運作；透過 pg_dump custom format 備份資料，tar 備份媒體。完成後建立 SHA-256 manifest，再重新啟動應用。此流程會產生維護停機時間。密鑰與 `.env` 請用部署環境的祕密管理另行備份，不會寫入資料封存檔。

## 還原

在正確的目標部署、相容的程式版本、已有空白／可覆寫的資料庫環境執行：

```sh
node scripts/backup.mjs restore backups/2026-10-25 --env-file .env --confirm-restore
```

腳本先檢查 checksum，停止應用，以單一交易還原資料庫，再還原媒體。任何還原步驟失敗會中止並保持應用停止，供管理者排除，不會繼續啟動不完整的網站。

還原後驗證帳號登入、中英文內容、模型版本、頁面元件、已發布圖片與未發布圖片不可公開。定期在隔離環境演練 Docker／原生 PostgreSQL 的完整還原；開發測試的 PGlite snapshot 不能取代這項驗證。

## 隔離演練

測試部署請在獨立 env 設定 `COMPOSE_PROJECT_NAME`、不同 `HTTP_PORT` 與版本標籤（`SILVER_VERSION`），避免覆蓋既有部署的映像或 volumes；`compose.yaml` 預設專案名稱為 `silver`，env 檔中的 `COMPOSE_PROJECT_NAME` 會覆寫它，備份腳本也依賴這個設定找到正確的專案。管理介面映像名稱為 `<專案名稱>-admin`，平台映像為 `silver-platform:<SILVER_VERSION>`；演練結束以 `docker compose --env-file <env> down -v` 移除容器與 volumes，再刪除這兩個映像標籤。備份與還原命令必須使用同一份 `--env-file`；先確認專案名稱、目標資料庫與連接埠，再執行還原。

Windows 若已安裝 Docker Desktop 但終端找不到 `docker`，請將其 `resources/bin` 加入該終端 PATH，之後再執行 Node 備份腳本；只用完整路徑執行 compose 不會讓腳本內的 `docker` 自動可用。

2026-10-25 已完成獨立 PostgreSQL 17 的容器建置、遷移及完整資料／媒體備份還原，這次演練使用本機 HTTP；正式交付仍應驗證 HTTPS ingress 與實際企業環境設定。
