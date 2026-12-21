# 选车辅助工具 · 技术文档

- 版本：v1.1（2026-12-21）
- 对应需求：[requirements.md](./requirements.md)
- 线上形态：纯静态站点，通过 deployment 插件部署；GitHub 仓库（`https://github.com/lovesakuratears/car-choose.git`）仅做代码托管，不使用 GitHub Pages

## 1. 技术选型

| 维度 | 选择 | 理由 |
| --- | --- | --- |
| 构建 | 无构建，原生 HTML/CSS/JS | 纯静态、零依赖，任意静态托管即可；`file://` 与 WebView 也能跑 |
| 框架 | 无框架，原生 DOM + 事件委托 | 数据量（270 行 × N 列）可控，避免引入运行时与打包链 |
| 模块 | IIFE + 全局命名空间 `CC`，并兼容 CommonJS 导出 | 传统 `<script>` 在 `file://` 下可用；同一份文件可被 Node 单元测试 `require` |
| 路由 | Hash 路由（`#/import`、`#/compare`、`#/score`） | 静态托管无需服务端 rewrite；APK/WebView 无 history 兼容问题 |
| 状态 | 单一 Store + 订阅重绘 | 车型集合天然联动，避免多页面数据分叉 |
| 持久化 | `localStorage`（版本化 JSON 快照） | 纯本地、刷新保留；同源多标签通过 `storage` 事件同步 |
| 样式 | 原生 CSS 变量 + Grid/Flex | 无 CDN 依赖，可离线；响应式与表格吸附自行实现 |
| 导出 | CSV（UTF-8 BOM）+ `.xls`（HTML 表格） | 无需引入 zip/SheetJS 等依赖，Excel/WPS 均可打开 |

设计取向：**可离线、可托管、可打包**。不使用 ES Module、`fetch` 本地 JSON、Service Worker 等会破坏 `file://`/WebView 场景的能力。

## 2. 目录结构

```
.
├─ index.html                   # 唯一入口（三页 Hash 路由）
├─ assets/
│  ├─ css/app.css               # 设计变量、布局、表格、组件、响应式、打印
│  └─ js/
│     ├─ data/catalog.js        # 24 个分组 / 270 个参数目录（含 ★ 标记）
│     ├─ data/chips.js          # 车载芯片算力库：型号、官方 TOPS、别名、双芯组合、来源
│     ├─ data/seed.js           # 6 台内置车：全部参数 + 关注总表展示文本 + 备注 + 来源
│     ├─ core/rules.js          # 35 项判定元数据 + 57 行关注总表布局（FOCUS_ROWS）
│     ├─ core/scoring.js        # 参数归一化、自动判定、排名、手工校正合并
│     ├─ core/parser.js         # 链接解析、HTML 表格解析、文本解析
│     ├─ core/store.js          # 状态、localStorage、车型/关注项 CRUD
│     ├─ core/export.js         # CSV / Excel 生成与下载
│     └─ ui/app.js              # 路由、三页渲染、事件、弹窗、提示
├─ docs/
│  ├─ requirements.md
│  └─ technical.md
└─ 选车对比.xlsx                 # 原始数据与口径参考
```

脚本加载顺序：`catalog → chips → seed → rules → scoring → parser → store → export → app`。所有模块挂载到 `window.CC`，`app.js` 在 `DOMContentLoaded` 后启动。

## 3. 纯静态解析汽车之家：可行性分析与取舍

### 3.1 为什么不能直接抓取页面

在浏览器里 `fetch('https://car.autohome.com.cn/duibi/chexing/...')` 会失败，原因叠加：

1. **同源策略**：目标站不返回 `Access-Control-Allow-Origin`，响应被浏览器拦截；
2. **页面是 SPA**：对比页 2026 版改用 Vue 渲染，HTML 里既没有 `<table>/<tr>`，也不含任何参数文本，参数由前端调接口后填充；
3. **无后端**：纯静态站点没有可代请求的服务端，无法在服务端补上 CORS 头。

但汽车之家自己的接口是 **JSONP 回调**（`?_callback=xxx`），`<script>` 加载天然跨域、不需要 CORS 头也不需要后端，因此「粘贴链接 → 自动出参数」在纯静态条件下可以实现，走接口而不是走页面 HTML。

### 3.2 方案对比

| 方案 | 纯静态可用 | 稳定性 | 用户成本 | 结论 |
| --- | --- | --- | --- | --- |
| 直接 `fetch` 汽车之家 | 否（CORS/风控） | — | 低 | 不采用 |
| 汽车之家接口 + JSONP | **是** | 中（依赖对方接口） | 低 | **链接解析主路径** |
| 公共 CORS 代理 | 理论可用 | 低（随时失效、限流、隐私风险） | 低 | 不内置 |
| 自建代理（Cloudflare Worker 等） | 可用 | 中（依赖用户自建） | 中 | 作为可选项保留 |
| 复制对比页 HTML 后粘贴 | **是** | 高（离线可解析） | 中 | 兜底路径 |
| 复制参数文本后粘贴 | **是** | 高（格式容错） | 低 | 兜底路径 |

### 3.3 落地方案

页面按以下顺序引导：

1. **粘贴链接**：解析链接类型与列数后，直接调接口拉参数，成功即进入预览。接口按对比页的参数区逐一取回（缺任何一个都会少一批行）：
   `Verify/PD.ashx`（`carids` 令牌 → 数字 specid，令牌形如 `9LiW2T67xplN3T1IctnwHA==`，不能当 ID 用）→
   `car/getspecbyspeclist.ashx`（specid → 品牌/车系/车型名/级别）→
   `Car/v3/Param_ListBySpecIdList.ashx`（参数 7 组 83 行）+
   `Car/v2/Config_ListBySpecIdList.ashx`（配置 15 组 154 行，漏掉就只剩 77 行）+
   `Car/Config_BagBySpecIdListV2.ashx`（选装包）+
   `Koubei/GetSpecScore.ashx`（口碑综合评分）+
   `dealer/LoadDealerPrice.ashx`（经销商参考价，按城市返价）。
   实测 2 台车（specid 76373/79023）与对比页逐组对齐：24 组、233 个参数名（对比页 239 行含 6 个跨组重复名）。
   接口失败时给出明确错误与回退建议（改用粘贴）。
2. **粘贴网页内容（兜底）**：在汽车之家对比页全选复制，粘贴到文本框，用 `DOMParser` 解析表格。
3. **粘贴参数文本（兜底）**：支持 Tab 分隔的多车对比表、多空格分隔、以及「参数名：值」的单车清单。适用于从 Excel、聊天记录、网页复制出的纯文本。
4. **内置初始数据**：首次打开即以 `选车对比.xlsx` 的 6 台车作为默认车型库（含全部参数、关注项默认勾选、33 分制评分结果），不空白、不标注「示例车」；随时可「清空数据」或用「恢复初始数据」回到该状态。

代理约定（可选）：

- 设置项保存代理地址，支持 `{url}` 占位符（如 `https://proxy.example.com/?url={url}`）；无占位符时按 `代理地址 + encodeURIComponent(目标URL)` 拼接。
- 请求超时 15 s，失败不重试，避免反复请求目标站。
- 文档明确提示：代理方可见目标 URL 与返回内容，建议自建并加访问控制；项目不提供公共代理。

### 3.4 解析器实现

**链接解析 `parseCompareUrl` / `fetchCompare`**

- 识别 `car.autohome.com.cn/duibi/chexing/`、`www.autohome.com.cn/spec/<id>/` 两类；
- 解析 query 与 `#hash` 中的 `carids`、`column`、`adids`；`carids` 现为不透明令牌（如 `9LiW2T67xplN3T1IctnwHA==`），仅用于后续换 specid，不能当车型 ID 展示；
- `fetchCompare` 用 JSONP 依次请求 `Verify/PD.ashx`（令牌 → specid）、`getspecbyspeclist.ashx`（车系/车型名）、`Param_ListBySpecIdList.ashx` + `Config_ListBySpecIdList.ashx` + `Config_BagBySpecIdListV2.ashx` + `GetSpecScore.ashx` + `LoadDealerPrice.ashx`（参数/配置/选装包/口碑/经销商价），组装成与粘贴解析一致的 `{ok, cars, meta}`；选装包、口碑、经销商价三个接口失败可降级，不影响主参数。
- 目录未收录的新参数（如「电池能量密度(Wh/kg)」「中控屏幕像素密度」）按接口分组原名保留，不丢弃。
- 非法链接返回 `{ok:false, message}`。

**HTML 解析 `parseHtml`**

1. `DOMParser` 解析为文档，收集所有 `<tr>`；
2. 取出现次数最多的「单元格数（≥2）」作为主列数，车型数 = 主列数 − 1；
3. 主列数行：首格为参数名，其余为各车值；单格且不含数字的行视为分组标题；表头行识别车型名；
4. 若存在合并单元格导致列数不齐，保留可解析部分，并在预览中提示「建议改用文本粘贴」；
5. 名称、值均做空白归一化，`-`/空 保留为空值。

**文本解析 `parseText`**

1. 逐行去空；优先按 `\t` 切分，其次按 2 个以上空格切分；
2. 若 ≥5 行且列数一致（≥2 列），按矩阵处理：首行首格为空/含「参数/配置/项目」时作为表头，其余作为参数行；
3. 否则按「参数名：值 / 参数名 值」单车处理，纯文本行视为分组；
4. 支持 `|` 分隔的表格文本；
5. 列数不一致时取众数列，丢弃无法对齐的行并计数提示。

**参数匹配**

- 归一化：去空格、全角括号转半角、去末尾单位噪声、大小写统一；
- 与 270 项目录做精确匹配，失败再做包含匹配（长度 ≥4），仍未命中的放入「其他参数」分组，保留不丢数据；
- 车型名缺失时生成「车型 1…N」，预览中可改名。

## 4. 数据模型与存储

### 4.1 内存状态

```js
state = {
  v: 2,
  cars: [{
    id, name, trim, brand, level,
    guidePrice, dealerPrice, source, remark,
    params: { '基本参数': { '厂商指导价(元)': '14.78万', ... }, ... },
    focusCells: { 'info-brand': '吉利银河', 'width': '1920mm（...）', 'summary-unmet': '算力不足', ... },
    overrides: { landing: { status: 'pass'|'fail'|'unknown'|'skip'|'auto', note, optionalPrice } }
  }],
  focus: { 'info-brand': true, landing: true, ..., catl: true },   // 57 行关注项开关
  settings: { proxyUrl: '' },
  updatedAt: 0
}
```

- 参数按「分组 → 参数名」二级嵌套，天然兼容不同分组下的重名参数（如两处「CLTC纯电续航里程(km)」）。
- `focusCells` 保存 `选车对比.xlsx`「我的关注」中的展示文本，仅用于让页面与表格逐格一致；导入的新车没有此字段，改用 `infoValue` / 判定结果渲染。
- `overrides.status = 'auto'` 或键不存在时使用自动判定；`pass/fail/unknown/skip` 为手工结果，优先级最高。
- 车型 `id` 由 `seed-*`（内置车）或 `car-<timestamp>-<rand>`（导入）生成。

### 4.2 localStorage

- 键：`car-choose.state.v2`；值：`JSON.stringify(state)`。旧版 `car-choose.state.v1` 会在启动时自动迁移（保留车型与关注项，补全 57 行关注项），迁移后删除旧键。
- 首次启动（无任何本地数据）直接使用内置 6 台车；v2 中 `cars: []` 表示用户主动清空，不会被重新填充。
- 写入：每次变更后 120 ms 防抖写入，`beforeunload` 立即落盘。
- 读取：启动时解析并做形状校验；版本不符或损坏时丢弃并给出提示（不阻塞页面）。
- 同步：监听 `window.storage`，其他标签页修改后本页热更新。
- 容量：6 台内置车约 120 KB，`localStorage` 5 MB 足够；参数为纯文本，不做图片缓存。

### 4.3 车型集合联动

所有页面共用 `CC.store`，删除/新增只改 `state.cars` 一个数组，然后 `notify()`：

```
删除车型 → store.removeCar(id) → state.cars 过滤 → 持久化 → 订阅者重绘
                                      ├─ 对比页表头消失
                                      └─ 评分页列消失、排名重算（评分实时计算，无缓存）
```

关注评分不缓存分数，始终基于当前 `state.cars + state.focus + overrides` 现算，避免集合不同步。

`clearCars()` 置空 `state.cars`；`restoreInitial()` 用 `defaultState()` 重建（6 台内置车 + 57 行关注项全开 + 清空手工校正），仅保留 `settings.proxyUrl`。两者都需二次确认。

## 5. 评分引擎

### 5.1 规则结构与关注总表布局

```js
// 判定规则（RULES，35 项：33 计分 + 无边框车门灰显 + 宁德时代标记）
{
  id: 'tops',
  group: '智驾',
  label: '芯片算力 ≥200 TOPS',
  desc: '严格口径：≥200 TOPS 才计分，未标注记 0',
  scored: true,               // false = 仅展示/标记
  evaluate(car) -> {
    status: 'pass'|'fail'|'unknown'|'skip',
    note: '高通骁龙 8650 → 200 TOPS',
    optionalPrice: 3800       // 可选，选装加价（元）
  }
}

// 关注总表布局（FOCUS_LAYOUT → FOCUS_ROWS，57 行，逐行对齐 xlsx「我的关注」）
// 每行：{ id, type: 'scored'|'info'|'marker'|'skip', group, label, desc, scored, kind? }
// info 行的 id 形如 'info-brand'，kind 决定取哪个参数（brand/level/guidePrice/...）
```

- `FOCUS_GROUPS` 固定 6 组顺序：基础信息 → 三电与续航 → 车身与空间 → 智驾 → 座舱车机 → 舒适配置。
- 信息行（22 行）不参与计分；`type: 'marker'`（宁德时代）与 `type: 'skip'`（无边框车门）也不计分，分别显示黄底标记与灰底。

### 5.2 参数取值

`findValue(car, ['宽度(mm)', '车宽(mm)'])`：按候选参数名在全部组内查找，先精确后包含；数字字段统一用 `parseFloat` 提取首个数值；`-`、空串、`无`、`未标注` 视为缺失。

### 5.3 关键判定与常量

- **落地价**：`dealerPrice + dealerPrice/1.13*0.05 + 0.45 + 0.05`（万元，保留 2 位）。与 xlsx 的 6 台车逐台核对一致（14.89/13.53/13.64/10.92/10.51/9.56）。
- **车宽**：≤1920 mm 计分；1920 mm 注明「超 1.9m 仅 20mm，按可接受」。
- **800V**：优先「高压平台（V）」数值 ≥800；否则在参数值中匹配 `800V`。
- **五连杆**：后悬架文本含「五连杆」。
- **电动感应尾门**：电动后备厢与感应后备厢均为「标配」。
- **充电口后侧**：快/慢充接口位置均为「后侧」；任一在车头侧则不计分。
- **AES**：直接复用 AEB 的判定结果，备注「同主动刹车」。
- **辅助驾驶芯片**：值存在且不是「无/－/未标注」。
- **算力来源**：统一查 `data/chips.js`（型号 → 单颗官方 TOPS + 别名 + 来源），支持 `2×Orin-X / 2颗 英伟达 Drive Orin-X / 双Orin-X` 等写法，按颗数相乘（2×Orin-X = 508 TOPS）。参数导入时会自动把可推导的算力补进「芯片总算力」（注明「推算」）；未收录或官方未公开算力的型号保持未知，不参与计分。

  | 芯片 | 单颗 TOPS | 结果（≥200 口径） |
  | --- | --- | --- |
  | 高通骁龙 8650 | 200（项目口径；高通稠密约 100） | 达标 |
  | 地平线征程 6M | 128 | 不达标 |
  | 地平线征程 3 | 5 | 不达标 |
  | 地平线征程 5 | 128 | 不达标 |
  | 英伟达 Orin-X | 254 | 达标 |
  | 英伟达 Orin-N / Drive Orin | 84 | 不达标 |
  | 华为 MDC 610 | 200 | 达标 |
  | 华为 MDC 810 | 400 | 达标 |
  | 黑芝麻 A1000 | 58 | 不达标 |
  | Mobileye EyeQ5 | 24 | 不达标 |

  完整型号、座舱芯片与逐条来源见 `assets/js/data/chips.js`；「芯片总算力」显式写了 `xxx TOPS` 时仍以显式值为准（如 AION i60 的 200 TOPS）。
- **座舱流畅年限（估算）**：按芯片性能等级、内存/系统版本支持、公开评测与车企常用寿命口径，估算安卓系统流畅状态下的使用年限，不是官方寿命参数。`chips.js` 为每个座舱芯片维护 `years`（如「约 5–7 年」）与 `androidYearsBasis`（依据），评分界面显示「（估算）」并在悬停/校正弹窗给出依据。≥4 年计分：8295/8775/8797/Thor 约 5–8 年、RK3588 约 4–5 年、8195 约 4–5 年、龍鹰 6E 约 5 年；8155 约 3–4 年、820A/入门平台约 2–3 年；未收录或未公布芯片 → 未知，不臆测。
- **扬声器**：解析「6喇叭 11喇叭 (3800元)」这类文本，取最大数量判定是否 ≥8；若标配不足 8 但选装可达，计分并输出 `optionalPrice`，备注「标配 6 喇叭，选装 11 喇叭 +3800 元」。
- **中控尺寸**：取「中控屏幕尺寸」数值 ≥15。
- **城市 NOA**：辅助驾驶路段含「城市」。
- **国产**：厂商命中自主品牌词表计分；命中合资/进口词表不计分；两者都未命中按不计分并提示手工校正（严格口径）。
- **其他**：座椅加热/通风/按摩、热泵、后排出风口、无线充电 ≥50W、高德地图、CarPlay/CarLink、隔音玻璃、后视镜加热、方向盘加热、HUD 均按参数文本关键词判定。

### 5.4 合并与排名

- 每个（车 × 关注项）先取 `override`，否则自动结果；`auto` 视为未手工干预。
- 计分集合 = `focus[id] === true && rule.scored === true`。
- 得分 = 计分集合内 `status === 'pass'` 的数量；分母 = 计分集合大小。
- `pass` 得 1 分，`fail` 与 `unknown`（未标注）都得 0 分并计入「未满足项」，`skip` 不计入。
- 排名：得分降序 → 落地价升序（无价排后）→ 名称升序；同分同价并列名次（1,1,3 式）。

### 5.5 与 xlsx 的一致性验证

`seed.js` 逐车保存「我的关注」展示文本（`focusCells`）与全部参数；自动判定另行计算分数。自测用例会：

1. 用 6 台内置车跑自动判定，断言得分 32/30/28/19/18/16、排名 1–6、车型列顺序与 xlsx 一致；
2. 断言 57 行关注总表的分组与行顺序、22 个信息行的 id 顺序；
3. 断言配色变量：绿 `#C6EFCE`、红 `#FFC7CE`、黄 `#FFEB9C`、灰 `#EDEDED`、标记 `#FFD966`；
4. 验证删除一台后其余车排名重算、评分页与对比页车辆集合相同。

## 6. 导出

- **CSV**：首行 `\uFEFF` + 表头；字段含逗号/引号/换行时双引号包裹并转义；对比页导出全部分组，评分页导出排名 + 57 行「我的关注总表」。
- **Excel**：生成 HTML `<table>`，加 `<meta charset="utf-8">`，MIME 为 `application/vnd.ms-excel`，扩展名 `.xls`；Excel/WPS 可直接打开并保留表格结构。
- 评分导出的明细表第一列为车型（顺序同页面），状态用 `✓ / ✗ / ? / —` 与 `◆`（宁德时代）表示，未标注显示为 `?`。
- 下载：`Blob + URL.createObjectURL + <a download>`；若环境不支持（部分 WebView），降级为弹窗展示内容并提示手动保存。
- 文件名：`选车对比_全部参数_YYYY-MM-DD.csv` / `选车评分_YYYY-MM-DD.xls`。

## 7. 页面与交互实现

- `render()` 按路由分发到 `renderImport / renderCompare / renderScore`；状态变更统一 `store.subscribe(render)`。默认路由为 `#/score`，非法 hash 会被替换。
- 事件使用容器级委托（`data-action`），避免大量监听器；重绘后交互不失效。
- 弹窗：自定义确认框（Promise）替代 `window.confirm`，便于移动端与自动化测试。
- 提示：右下角 Toast，3 s 自动消失。
- 表格：`position: sticky` 固定表头与首列，移动端横向滚动；分组行可折叠（状态存内存）。
- 关注总表：`renderFocusTable` 按 `FOCUS_ROWS` 逐行渲染，顶部 3 行汇总（总分 / 排名 / 未满足项数），中间按 6 个分组插入分组行，底部 3 行（未满足 / 缺失项、备注、数据来源），与 xlsx「我的关注」同构。
- 计分单元格点击循环「自动 → 满足 → 不满足 → 未标注 → 不计分」，并即时持久化；键盘可用（按钮语义）。
- 配色：绿 `--pass-bg #C6EFCE`、红 `--fail-bg #FFC7CE`、黄 `--unknown-bg #FFEB9C`、灰 `--skip-bg #EDEDED`、标记 `--marker-bg #FFD966`；状态同时用 `✓/✗/?/—/◆` 区分，不只依赖颜色。
- 关注项面板显示「已选 x / 计分 y」，全选/清空/恢复默认按钮。
- 页脚展示数据仅本机保存、内置数据来源与版本。

## 8. 部署（deployment 插件，不使用 GitHub Pages）

1. 本地自测通过后提交并推送 `main` 分支到 `https://github.com/lovesakuratears/car-choose.git`（仓库仅作代码托管）；
2. 使用 deployment 插件把仓库根目录作为纯静态站点发布（无需构建命令、无需产物目录）；
3. 插件返回可访问地址，作为线上入口；
4. 全部使用相对路径，无下划线目录，任何静态托管都能直接服务；
5. 后续更新：改动 → 自测 → 提交推送 → 重新部署。

## 9. APK / WebView 预留

- 无 ES Module、无本地 `fetch`、无 CDN：可直接放入 `assets/` 由 WebView 以 `file:///android_asset/...` 加载。
- Hash 路由不依赖服务端，页面间跳转不会 404。
- 所有数据保存在 WebView `localStorage`；后续如需更大容量或跨设备，可替换 Store 的 storage 适配层（文件/原生桥）。
- 导出后续可接原生分享/保存桥：`CC.export` 已把「生成内容」与「触发下载」分离，便于替换出口。
- 建议后续用 Capacitor 包裹：`webDir` 指向仓库根目录即可，无需改页面。

## 10. 测试方案

### 10.1 单元测试（Node）

- 链接解析：对比页 / 车型页 / 非法链接。
- 文本解析：Tab 多车、多空格、单车「参数名：值」、分组标题、列数不齐。
- HTML 解析：标准对比表、缺表头、含分组行。
- 评分：6 台内置车逐项断言（未标注按不达标计）、总分/排名、必要备注（选装 +3800、1920mm、J6M 128T）。
- 关注总表：57 行、6 分组、22 个信息行、字段顺序。
- 存储：首次打开即 6 台车、清空后恢复初始数据、v1 → v2 迁移、增删车型与手工校正持久化。
- 导出：CSV 转义、BOM、表头顺序、57 行明细。

### 10.2 浏览器端自测（Playwright / Chrome DevTools）

1. 首次打开 → 直接进入 `#/score`，断言 6 台车、得分 32/30/28/19/18/16、无「示例车」字样；
2. 关注总表 57 行 + 6 分组 + 3 汇总 + 3 说明；绿/红/黄/灰四色与宁德时代标记均渲染，实测背景色为 `C6EFCE / FFEB9C / EDEDED`；
3. `#/compare` 断言 6 列、270 行、24 分组、表头评分 32/33；
4. 删除 AION i60 → 对比页 5 列，评分页 5 列且排名重算；
5. 取消「HUD」关注 → 总表少一行（56），分母 32；
6. 刷新页面 → 车辆数、关注项保持，`localStorage` 为 `car-choose.state.v2`；
7. 手工校正把 tops 改为满足 → 首车 32/32；单元格点击五态循环；
8. 粘贴格式样例 → 预览表出现，加入后车辆集合两页一致；
9. 清空数据 → 空状态 → 恢复初始数据 → 回到 6 台车与 32/33；
10. 导出 CSV → 内容含表头与 6 台车、无乱码；评分导出含「我的关注总表」；
11. 390px 视口无横向溢出；桌面截图检查整体视觉与配色。

自测脚本与临时产物放在仓库外，仓库只保留可交付代码与文档。

## 11. 风险与后续

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| 汽车之家页面结构变化 | HTML 解析失效 | 文本粘贴兜底；预览显示未识别项，手工校正 |
| 反爬导致复制内容不完整 | 参数缺失较多 | 预览警告参数覆盖度；支持多次导入/同名更新 |
| 浏览器清理站点数据 | 本地数据丢失 | 导出 CSV/Excel 备份；后续可加 JSON 备份 |
| 未标注算力/芯片 | 严格口径记 0，可能低估 | 手工校正面板可改为满足并写备注 |
| `.xls` 为 HTML 表格 | 个别版本提示格式不符 | 提供 CSV 双格式；需要真 xlsx 时再引入 SheetJS |
| 代理泄露访问 | 隐私风险 | 不内置公共代理，仅用户自建地址，文档提示 |
