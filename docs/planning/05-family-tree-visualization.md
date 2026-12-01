# 05. 族譜 DAG 與傳統世代樹視覺化方案

## 5.1 資料模型

族譜本質是 **有向無環圖（DAG）**，不是單親樹：

```ts
type TreeNode = { id: string; name: string; studentYear: number; familyId: string; photoUrl: string | null };
type TreeEdge = { id: string; seniorId: string; juniorId: string }; // id = relationships.id
```

- 節點 key = `members.id`，同一人永遠只有一個節點。
- 邊 key = `relationships.id`，兩位學長姐連到同一學弟妹會是兩條獨立的邊，不會合併。
- 沒有任何關係的人員仍為節點（孤立節點）。

## 5.2 排版策略：ELK layered + 屆別強制分層

```mermaid
flowchart LR
  A["public_family_graph(family_id)"] --> B["計算 rank<br/>rank = 該家族 distinct student_year 的排序索引"]
  B --> C["Web Worker: ELK layered<br/>direction=DOWN<br/>interactive layering（初始 y = rank 列）"]
  C --> D["取得 x 座標（交叉最小化結果）"]
  D --> E["y 座標覆寫為 rank × rowHeight<br/>保證同屆同列"]
  E --> F["同列重疊修正<br/>依 x 排序後最小間距推擠"]
  F --> G["React Flow 渲染<br/>自訂 MemberNode + 屆別標籤列"]
```

### 為何不單純用關係推算世代
規格明確要求以 `student_year` 為世代依據（關係可能不完整）。ELK 預設的 longest-path layering 會依邊推層，孤立節點會被擠到第一層。因此：

1. **ELK 參數**
   - `elk.algorithm = layered`、`elk.direction = DOWN`
   - `elk.layered.layering.strategy = INTERACTIVE`，每個節點初始 `y = rank × rowHeight` → ELK 依級別列分層，rank 小的在上方。
   - 實作備註：原規劃的 `elk.partitioning` 在真實資料（大量不相連群組）上 994 人需約 24 秒，改用 interactive layering 後約 1 秒，結果同樣保證同級對齊（見 docs/test-report.md）。
   - `elk.layered.crossingMinimization.strategy = LAYER_SWEEP`
   - `elk.layered.nodePlacement.strategy = BRANDES_KOEPF`（較直的邊）
   - `elk.edgeRouting = ORTHOGONAL` 或 `SPLINES`（視覺測試後決定）
2. **後處理**：以 `rank` 覆寫 y，使同屆完全對齊；ELK 已完成同層的交叉最小化排序，僅對同列重疊做水平推擠。
3. **跨屆邊**（例如 110 → 112，中間空一屆）：ELK 會插入 dummy node 繞線，後處理時保留路由點的 x、重算 y。
4. **左側級別軸**：每一列顯示「112 級」標籤，固定在畫布左緣並隨縮放、上下平移同步（`YearAxis`）。

### 交叉與可讀性
- 同家族通常只有數十到數百人，layered + layer sweep 足以把交叉降到可接受範圍。
- 邊依類型著色：一般 / 高亮上代 / 高亮下代。
- 多位學長姐連到同一人時，入邊在節點上方以多個 handle 分散接入點，避免線完全重疊看起來像一條。

## 5.3 互動功能

| 功能 | 實作 |
| --- | --- |
| 縮放 / 拖曳 / 置中 | React Flow 內建 `Controls`、`fitView`；手機啟用 pinch zoom |
| 搜尋定位 | Command palette（shadcn `Command`）搜尋姓名 → `setCenter(x, y, { zoom })` + 閃爍高亮 |
| 高亮上下直屬 | 點選節點 → 計算 ancestors / descendants（BFS），其餘節點淡化 |
| 家族篩選 | 路由 `/tree/:familyId`，下拉切換 |
| 屆別篩選 | 屆別範圍 slider，過濾節點後重新排版 |
| 焦點模式 | `/tree/:familyId?focus=<memberId>&depth=2` 只顯示該人 ±N 代 |
| 個人頁連結 | 節點點擊顯示側欄卡片，含「查看個人頁」 |
| 從個人頁定位 | Member Profile「在族譜中查看」→ 帶 `focus` 參數 |

## 5.4 效能方案

| 手段 | 說明 |
| --- | --- |
| 依家族載入 | 族譜頁一次只載入一個家族的 graph（單一 RPC） |
| Web Worker | `elkjs/lib/elk-worker` 在 worker 執行，主執行緒不卡 |
| 版面快取 | 以 `(familyId, dataHash, filters)` 為 key 存 memory + `sessionStorage` |
| 焦點模式 | 超過 300 人的家族預設只顯示最近 6 個級別（可「顯示全部」），或只顯示選定人物附近 |
| React Flow 最佳化 | `onlyRenderVisibleElements`、`memo` 化自訂節點、避免每次 render 新建 nodeTypes |
| 縮小時降級 | zoom < 0.4 時節點只畫色塊與姓名，不載入照片 |
| 圖片 | 頭像使用 Supabase image transform 縮圖 + `loading="lazy"` |

實測（Phase 9）：994 人家族排版約 1 秒、首次顯示約 2 秒、互動約 53–57 fps。

## 5.5 必測情境（對應規格十四）

單一直屬、多位直屬、多位學弟妹、多位上代共同連至一人、同屆多人、未知關係、孤立人物、多世代與跨屆連線、大量節點（生成 1,000 節點測試資料）、手機版瀏覽。排版邏輯（rank 計算、y 覆寫、重疊修正、ancestors/descendants）為純函式，以 Vitest 單元測試驗證；畫面以 Playwright 截圖測試。
