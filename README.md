# 狂飆福爾摩沙 Formosa Rush

台灣主題的 3D 賽車遊戲，直接在瀏覽器裡玩，不需要安裝或建置。

**線上遊玩：<https://stasischen.github.io/mini-games/games/formosa-rush/>**

- **四條賽道**：雨夜的台北信義區、黃昏的九份山城、太魯閣清水斷崖、晴天下的澎湖跨海大橋
- **六台車**：雲豹 GT、藍鵲 RS、黑熊 V8、小黃 TAXI、花布甩尾號、藍色小發財
- **三種模式**：環島巡迴賽（四站積分）、單場競速、計時挑戰（跟自己的幽靈車比）

## 第四站「澎湖」｜縣道 203

全長約 4.33 公里，單場與巡迴各跑兩圈，計時挑戰三圈。穿過白拱後是約 1.36 公里的直線，適合使用氮氣。比賽期間封路，只有參賽車輛。

- 橋上有三段側風。紅白風向袋和綠色箭頭會提前 110 公尺提示風吹的方向，黃牌亮起時向反方向稍微修正。「輕鬆」會代為修正。
- 下橋後從四車道縮成兩車道，沿著石牆和紅瓦屋連續轉彎。海岸有五段薄沙，壓上去會揚沙，抓地力較低，輕打方向就能配合手煞車甩尾。
- 巡迴每站按名次得 10、8、6、5、4、3 分。跑完澎湖才排總名次，同分以四站合計用時較短者勝。舊存檔的成績與已解鎖車輛會保留。

## 在本機執行

瀏覽器不允許直接從檔案開啟 ES module，所以要先開一個本機伺服器：

```sh
npm start        # 等同 python3 -m http.server 8080
```

然後打開 <http://localhost:8080>。需要支援 WebGL 2 的瀏覽器；字型從 Google Fonts 載入，離線時會改用系統字型。

## 操作

| 按鍵 | 動作 |
|---|---|
| 方向鍵或 WASD | 駕駛 |
| 空白鍵 | 手煞車甩尾 |
| Shift 或 N | 氮氣 |
| C | 換視角 |
| R | 回到賽道 |
| Esc 或 P | 暫停 |

手把：RT 油門、LT 煞車、A 手煞車、X 氮氣、Y 視角、Start 暫停。

手機：左半邊換線或轉向（左右按鍵，或在設定改成單指滑動），右邊是甩尾和氮氣，油門自動。

設定裡的「駕駛輔助」有三級，手機預設「輕鬆」，鍵盤預設「標準」：

| 等級 | 作用 |
|---|---|
| 輕鬆 | 車自己跟著路走，油門和進彎減速自動，玩家只管換線、甩尾、氮氣 |
| 標準 | 自己打方向，進彎自動減速，快撞護欄時拉回來 |
| 專家 | 完全不介入 |

## 難度、獎牌與解鎖

- 對手分新手、職業、車神三級。在目前最高的一級贏一場，就開放下一級。
- 每條賽道每一級各有金、銀、銅牌。計時挑戰另有圈速獎牌，標準在 `js/career.js` 的 `GOALS`。
- 雲豹、小黃、小發財一開始就能開。藍鵲要跑進前三名，花布要甩尾累積十萬分，黑熊要拿下環島總冠軍。
- 紀錄存在瀏覽器的 localStorage，換瀏覽器或清除資料就會重來。

## 檔案

| 位置 | 內容 |
|---|---|
| `index.html`、`css/style.css` | 頁面與介面樣式 |
| `js/main.js` | 先補載語言，失敗時提示並在復線後重開 |
| `js/app.js` | 啟動、選單、賽事流程、畫質自動調整 |
| `js/career.js`、`podium.js` | 獎牌、解鎖、存檔；頒獎台 |
| `js/perf.js` | 自動畫質：跑不動就降解析度，有餘裕再調回來 |
| `js/game.js`、`js/physics.js`、`js/assist.js` | 比賽規則、鏡頭、駕駛物理、對手 AI、駕駛輔助 |
| `js/stage-taipei.js`、`stage-jiufen.js`、`stage-taroko.js`、`stage-penghu.js`、`taroko-kit.js` | 四條賽道（`taroko-kit.js` 是太魯閣的岩壁、燕子口與樹），格式說明在 `js/stage.js` |
| `js/cars.js`、`car-body.js`、`livery.js`、`carmesh.js` | 車輛、轎車與掀背車身、塗裝、跑車網格 |
| `js/textures.js`、`props.js`、`people.js`、`world.js`、`track.js` | 表面材質、道具、路人、地形、路面 |
| `js/sky.js`、`post.js`、`fx.js` | 天空、後製、特效 |
| `js/ui.js`、`gauge.js`、`audio.js`、`input.js` | 介面、速度表、音效配樂、輸入 |
| `tools/` | 自動測試、車體轉檔工具、整理發布檔案的 `build-site.sh` |
| `.github/workflows/pages.yml` | 自動發布到 GitHub Pages |
| `stage.html`、`dev.html`、`js/stage-test.js` | 開發用的場景檢視頁，遊戲本身用不到 |
| `CONTRACT.md` | 模組之間的介面約定 |

## 測試

```sh
npm install && npx playwright install chromium
npm test             # 四條賽道各跑完一整場
npm run test:tour    # 四站巡迴賽、舊紀錄與積分
npm run test:penghu  # 六車輕鬆輔助、側風與前三站過線時間（Node 22.15 以上）
npm run test:time    # 計時挑戰與幽靈車
npm run test:touch   # 模擬手機多點觸控
npm run test:career  # 獎牌、解鎖與存檔規則
npm run test:podium  # 頒獎台、結算與選單截圖
npm run test:menus   # 各種螢幕大小的選單：不出界、不重疊
npm run test:tuner   # 自動畫質：模擬各種手機的速度
npm run test:assist  # 比較各級駕駛輔助的撞牆次數與名次
```

測試用軟體繪圖執行，只驗證流程和規則，量不出實際的畫面流暢度。

## 發布

公開版由 mini-games 發布。本 repo 更新後，請到 mini-games 執行 `tools/sync-formosa-rush.sh` 同步。

合併到 `main` 後，GitHub Actions 會執行 `tools/build-site.sh`，只把舊網址的轉址頁（`index.html` 和 `404.html`）發布到 GitHub Pages。

第一次使用前，要在 Settings > Pages 把 Source 設成 **GitHub Actions**。也可以到 Actions 頁手動執行「Deploy to GitHub Pages」。

遊戲放在 `/mini-games/games/formosa-rush/` 子路徑下，所以程式裡的資源一律用相對路徑，不要用 `/` 開頭。

## 已知狀況

- 還沒有在實體顯示卡、手機和手把上驗證過，音量平衡也還沒有人實際聽過。

## 出處與授權

- 跑車車體（`js/carmesh.js`）改作自 Eric Chadwick 製作的 [Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept)（© 2024 Darmstadt Graphics Group GmbH，Khronos glTF Sample Assets），依 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 授權使用。已簡化網格、移除標誌與貼圖並重新塗裝。[原始模型](https://sketchfab.com/3d-models/free-concept-car-004-public-domain-cc0-4cba124633eb494eadc3bb0c4660ad7e)由 Unity Fan 以公眾領域釋出。
- [three.js](https://threejs.org) r170，MIT 授權，全文在 `vendor/THREE-LICENSE.txt`。
- 字型 Overpass、Barlow Condensed、思源黑體、思源宋體、霞鶩文楷、WDXL Lubrifont，皆為開放授權，由 Google Fonts 提供。
- 場景、塗裝、音效與配樂都由程式產生。招牌店名與選手皆為虛構，賽道以真實地點為靈感，並非實際路線。

### 遊戲文字

玩家看得到的文字（含招牌、車牌、儀表）放在 `lang/zh-Hant.js`，整句用具名參數。獨立開發的 `i18n.js` 必須與 mini-games 根目錄逐位元相同。用 `npm test` 跑四條賽道，開 `/?lang=qps` 查漏字。提交來源後，在 mini-games 根目錄執行 `tools/sync-formosa-rush.sh <來源資料夾>` 和 `node tools/i18n-check.mjs formosa-rush`，比對直橫畫面。

改字表或底座後，先執行 `node tools/update-fallbacks.mjs <mini-games 資料夾>`，用共用檢查器產生三個 HTML 的繁中備份及 `js/main.js` 的復線提示。會取字的模組須直接匯入 `./locale.js`，讓舊入口混用新版模組時也能先補字。同步後在 mini-games 跑 `node tools/i18n-mix-test.mjs formosa-rush`、`node tools/i18n-mix-test.mjs formosa-rush f547ce3` 和 `node games/formosa-rush/tools/i18n-modules.mjs`。
