# QuestLog 免費 Cloudflare Worker 同步設定指南（5 分鐘完成）

呢套架構完全行 **Cloudflare Free Plan**（每日 100,000 次免費請求，無需信用卡），將以下三個來源 100% 唯讀匯總到你嘅 QuestLog：
1. **iPhone 多組 iCloud 日曆**（Personal Weekday、Weekend、朋友、屋企等）→ 透過 Apple 捷徑自動背景同步
2. **工作 Google 日曆**（即使無加落 iPhone 原生日曆）→ 透過 100% 唯讀 Google Apps Script 自動同步
3. **工作 Gmail 星標／Pin 郵件** → 自動同步入你個人 Todoist 嘅專屬「💼 工作跟進」分區並加上 `#work` `#gmail` 標籤（完全唔碰共享 `EMTMENA`！）

---

## 第一步：建立免費 Cloudflare Worker ＋ KV（約 2 分鐘）

1. 去 [dash.cloudflare.com](https://dash.cloudflare.com/) 免費登入／註冊帳號。
2. 左側選單撳 **Storage & Databases → Workers KV**：
   - 撳 **Create a namespace**
   - 名稱填 `QL_BRIDGE` → 撳 **Add**
3. 左側選單撳 **Compute (Workers) → Workers & Pages**：
   - 撳 **Create → Create Worker**（揀 Start with Hello World）
   - 名稱填例如 `questlog-bridge` → 撳 **Deploy**
4. 撳 **Edit code**，全選貼上 QuestLog 設定頁複製（或本 repo 嘅 `cloudflare-worker/worker.js`）全部程式碼 → 撳右上角 **Deploy**。
5. 返回 Worker 頁面 → 撳 **Settings → Bindings**：
   - 撳 **Add → KV namespace**
   - **Variable name** 必須填：`QL_BRIDGE`
   - **KV namespace** 揀頭先建立嘅 `QL_BRIDGE` → **Deploy**
6. 喺同一個 **Settings → Variables and Secrets** 頁面：
   - 撳 **Add → Type 揀 Secret**
   - **Variable name** 填：`BRIDGE_TOKEN`
   - **Value** 自己作一串長少少嘅隨機密碼（例如 `ql_mySecret_2026_xxxx`，記低佢）→ **Deploy**
7. 抄低你嘅 Worker 網址（格式類似 `https://questlog-bridge.xxx.workers.dev`）。

---

## 第二步：將 Worker 網址同密鑰貼入 QuestLog（約 30 秒）

1. 打開 QuestLog → **系統設定** → 解鎖「底層後台與 API 連線管理」。
2. 填入 **「日曆／工作橋接 Worker 網址」** 同 **「橋接密鑰（BRIDGE_TOKEN）」** → 儲存並重新鎖定（亦可順手同步入加密保險庫，跨 MacBook / iPhone 免重填）。
3. 撳 **「測試橋接連線」** 確認出現綠色「正常」。

---

## 第三步：設定工作 Google 日曆＋星標 Gmail（100% 唯讀，約 2 分鐘）

1. 用你嘅**工作 Google 帳號**打開 [script.google.com](https://script.google.com/) → 撳 **「新專案」**（改名 `QuestLog Read-Only Sync`）。
2. 喺 QuestLog 設定頁撳 **「複製工作 Google Apps Script（已自動代入網址與密鑰）」**，全選貼入編輯器並儲存。
   - **安全確認**：成段程式只有讀取（`CalendarApp.getEvents`、`GmailApp.search("is:starred ...")`），完全冇任何發送／回覆／修改郵件程式碼。
3. **（強烈推薦 · 協議級鎖死 100% 唯讀權限）**：喺 Apps Script 左側 **專案設定 → 勾選「在編輯器中顯示 appsscript.json 資訊清單檔案」**，打開 `appsscript.json` 貼上本 repo `cloudflare-worker/appsscript.json`（只授權 `gmail.readonly` 與 `calendar.readonly`，連 Google 授權畫面都會列明只能唯讀、無法發送或修改郵件）。
4. 撳上方 **「執行」**（`syncWorkGoogleReadOnly`）一次並授權唯讀權限。
5. 左側撳 **「觸發條件（鬧鐘圖示）」→ 新增觸發條件**：
   - 函數：`syncWorkGoogleReadOnly`
   - 事件來源：時間驅動 → 小時計時器 → 每小時（或每 30 分鐘）→ 儲存。

---

## 第四步：設定 iPhone 多組 iCloud 日曆自動同步（約 1 分鐘）

1. 喺 QuestLog 設定頁撳 **「複製 iCloud 多日曆 Apple 捷徑 AI 指令」**（已自動代入你嘅 Worker 網址同密鑰）。
2. 打開 iPhone **捷徑 App**，將指令貼畀 Apple 捷徑 AI 建立（或按步驟加入「尋找日曆行程（揀晒你要同步嘅 Personal Weekday / Weekend / 朋友 / 屋企日曆）」→「取得 URL 內容 POST」）。
3. 設為每日 **08:45、13:00、18:30** 自動「立即執行」，你所有 iCloud 日曆就會自動同工作 Google 日曆合併顯示喺 QuestLog 首頁最頂！
