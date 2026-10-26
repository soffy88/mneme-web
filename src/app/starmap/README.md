# 知识星图 · 先修图谱原型（/starmap）

集成-4：C 线前端原型接真实掌握数据，不改生产、不部署、不 push（提交仅留在分支 `feat/word-atlas-starmap-real`，由 `feat/word-atlas-starmap` 分出）。
部署第 2 步（本节）已落地：页面改走后端按登录学生取数，静态导出不再含个人状态。旧静态导出时代的记录见下文（已标注“历史”）。

## 部署第 2 步：按登录学生取数（已落地）

- 后端接口（后端分支 `feat/word-atlas-integrated`，新路由 `services/routers/starmap.py`，走既有 `get_current_user` 鉴权）：
  - `POST /v1/starmap/mastery`，body `{ku_ids: [...]}`（全量星图 1,187 个 KU 一次取数，不受 URL 长度限制）；
    `GET /v1/starmap/mastery?ku_id=...` 覆盖小范围请求；不传范围时返回该生全部 `kc_mastery` 行。
  - 接口不接受任何 student_id 参数：查询条件恒为 `student_id == 当前登录用户 id`，隔离由构造保证，无 IDOR 面。
  - 每 KU 返回 `{ku_id, bkt_p_mastery（可空）, fsrs_stability_days（可空）, status: 掌握/学习中/未学, mastery_basis: bkt/fsrs/both/ null}`；
    阈值单源：BKT `MASTERED = 0.7`（`services/learner_model.py`）、FSRS `MASTERED_STABILITY_DAYS = 21`（`services/wordatlas_fsrs.py`）。
    BKT 为掌握裁决源，FSRS 为复测排期口径，两值分开返回；`mastery_basis == "fsrs"` 表示仅 FSRS 侧达标，解读仍以 BKT 为准。
- 前端（本页 `page.tsx`）：加载时 POST 全量 KU id 取数渲染；`starmap-data.json` 已清除全部节点 `mastery` 字段、
  只保留图结构骨架（节点 id/名称/年级/学段/学科/教材 + 边），其 `meta` 已改写为骨架声明。
- 诚实降级：未登录或接口失败时页面只显示「暂无个人掌握数据」，节点画为中性灰骨架，绝不回退到任何静态掌握数据；
  401 不清 token、不跳转登录（与其它页的 401 处理不同，此处以横幅为准）。
- 旧静态导出（1,187 节点中 2 条生产库只读掌握记录）已从 JSON 中清除，不再作为任何学生的个人数据来源。

## 灵感来源与署名

- 灵感：Word Atlas（designfuchen/word-atlas）的 WebGL 词汇星图——掌握的词点亮成星、
  学习中的发光、未学的为星尘，话题成旋臂，点星开词卡。
- 署名：Word Atlas contributors — CC BY 4.0。
- 本原型只借“点亮”隐喻与交互形态，**未复制 word-atlas 的 WebGL 着色器代码**；
  渲染为 Canvas 2D 自研实现（`page.tsx` 内联绘制，无 WebGL）。

## 数据来源（实测复核，前台直读）

| 项 | 值 | 来源 |
|---|---|---|
| 已批边 | 1,290 条 | `mneme_test.prereq_edge WHERE review_status='approved'`（`source='ai_generated'`；P1 存量 `existing` 草稿 1,551 条不在原型范围，已排除；另有 `ai_generated` 草稿 2 条，已排除） |
| 涉边 KU | 1,187 个 | 上述 1,290 条边的两端去重（目标 944 个，先修 537 个，并集 1,187 个） |
| 规范 KU | 2,402 条 | 生产库 `mneme`（只读 `SELECT`）`knowledge_units JOIN textbooks`，取已批边出现的 23 本数学教材的全部 KU；其中涉边 1,187 个全部命中生产库，缺失 0 个 |
| 测试库 KU | 0 条 | `mneme_test.knowledge_units` 为空，故 KU 名称/年级不取测试库，改取生产库（上行） |
| 边强度 | hard 1,205 / soft 85 | 同已批边导出 |
| 测试库掌握 | 涉边 KU 0 条 | `mneme_test.kc_mastery` 共 21 行、仅 2 个 KP（`GDMATH-SET-01` 20 行、`lu-vocabulary-hello` 1 行），均不在 1,187 涉边 KU 内，故测试库对星图掌握的覆盖为 0 |
| 生产库掌握（只读补） | 涉边 KU 2 条 | 生产库 `mneme.kc_mastery` 只读 `SELECT`：涉边 KU 仅 2 行、2 个 KU、各 1 行（见下文 2 条明细）；其余 1,185 个 KU 在两库均无行。本文件不含 student_id，不暴露任何学生身份 |

- 导出文件：`starmap-data.json`（约 393 KB，紧凑 JSON；节点只含涉边 KU，不含全部 2,402 条）。
- 年级/学段：KU 本身无年级列，年级取自其教材 `textbooks.grade`（如 `RENJIAO-G1-MATH-S` → G1）；
  学段划分：G1–G6 小学（482 个）、G7–G9 初中（368 个）、G10–G12 高中（337 个）。
- 只读承诺：生产库 `mneme` 与测试库 `mneme_test` 均只做 `SELECT` / `COPY TO STDOUT`，
  未写生产库，未改动任何现有表。

## 布局规则

- 同心年级环：G1 在内圈，G12 在外圈，环半径随年级线性外扩。
- 旋臂扭角：每升一年级，环内起始角叠加 0.42 弧度，整体呈旋涡星系（对应 Word Atlas 的旋臂意象）。
- 环内排序：先按 `textbook_id`、再按 KU id 排序后均匀铺角；另加 id 哈希微抖动，避免完全重合。
- 边线：默认不画全部 1,290 条边（会糊成一团）；只在点选节点时画出该节点的先修连线（金色）
  与后继连线（蓝色），并圈出本体。
- 背景：径向深空渐变 + 220 粒固定哈希星尘（装饰，非数据）。

## 状态映射（真实口径——部署第 2 步起由后端判定，前端只映射）

判定在后端 `services/routers/starmap.py`（`starmap_status`）完成，前端只把后端 `status` 文案映射为渲染键，不再本地算阈值。边图结构（入度/出度）不决定状态。

| 状态 | 规则 | 数量 |
|---|---|---|
| 已掌握 · 亮星 | BKT `p_mastery >= 0.7`，或 FSRS `fsrs_card_json.stability >= 21` 天（二者并集） | 0 |
| 学习中 · 发光 | 有 `kc_mastery` 行，但两项阈值均未达标 | 2 |
| 未学 · 星尘 | 无 `kc_mastery` 行（测试库与生产库只读查询均无此 KU 行） | 1,185 |

### 阈值来源（仓内既有口径，未自创）

- BKT 掌握裁决：`mneme` 主仓 `services/learner_model.py` 单源常量 `MASTERED = 0.7`（文件头明言“不得再私自定阈值”；同文件 `GATE = 0.6` 是前置放行/薄弱线，不是掌握裁决，本页不用 0.6 判已掌握；`_NASCENT = 0.05` 的“未开始”细分在本静态导出中未再分层——只要有行即算学习中，见“已知缺口”）。
- FSRS 稳定度 21 天：`services/learning_engine.py`（`classify_vocab`：`stability >= 21` → MASTERED）与 `services/progress_engine.py` 同款判断，`services/vocab_memory.py` 的 `_MID_INTERVAL_DAYS = 21.0` 为同一量级来源。注意：该 21 天口径原生于 vocab 线，本页借用为数学 KU 的 FSRS 侧阈值，已在卡片与此处标明出处。

### BKT 与 FSRS 的关系（必读）

- **BKT 是掌握裁决源，FSRS 稳定度是复测排期口径。** BKT `p_mastery` 回答“掌握了没有”（由作答证据推断）；FSRS `stability` 回答“下次何时复测”（复习间隔已拉到多长）。
- 星图“已掌握”以 **BKT 为准解读**：卡片内分开标注 BKT p 值与 FSRS 稳定度天数；若出现 FSRS ≥ 21 天但 BKT < 0.7 的 KU，星按并集点亮（不丢失 vocab 线既有信号），但卡片与解读仍以 BKT 为准——即“复测间隔已拉长，不等于 BKT 掌握裁决已通过”，须以 BKT 为准决定是否算真正掌握。反之 BKT ≥ 0.7 但 FSRS 未满 21 天，同样点亮，卡片标注“FSRS 尚在短间隔复测期”。
- 本次导出中两项阈值均无人达标（已掌握 0），故上述不一致情形尚未在真实数据中出现；并集规则已写入代码，数据到位即生效。
- `mastery_confirmed`（隔离裁决题的独立裁决状态，见 `learner_model.get_mastery`）本次 2 行均为 false，不参与星图判定；若未来要以裁决题为准，须另定规则，不得悄悄混入 p 值。

### 学习中的 2 条明细（历史：静态导出时代的生产库只读 SELECT，已从 JSON 清除，不再供页面使用）

| KU | 年级 | BKT p | 作答 | FSRS 稳定度 | FSRS state |
|---|---|---|---|---|---|
| 10的加、减法（`RENJIAO-G1-MATH-S-ku-10的加-减法`） | G1 | 0.2254 | 1 次 | 0.212 天 | 1（Learning） |
| 诱导公式四（π-α）（`renjiao-math-g10-a-ku-诱导公式四-π-α`） | G10 | 0.2278 | 4 次 | 0.0154 天 | 1（Learning） |

### 已知缺口（不得把占位说成真实，也不得把缺口说成覆盖）

- **覆盖缺口是本次接线的最大事实**：1,187 个 KU 中仅 2 个有掌握记录，1,185 个显示为未学是“无记录”，不等于学生从未接触、也不等于学生不会——只是两库中查不到该 KU 的 `kc_mastery` 行。截图上星空大面积是星尘，是数据现状，不是学生水平。
- **非单学生天空（部署第 2 步已解决）**：静态导出时代未按登录学生取数；现页面状态一律来自后端按登录学生接口，
  静态 JSON 已清除全部 `mastery` 字段，不再存在跨学生并集冒充个人星图的路径。
- **粒度缺口**：未区分 BKT 进行中细分（`completion` / `retrieval`，即 0.05–0.6 / 0.6–0.7 两档）、未用 `mastery_confirmed`、未用 FSRS `due` 是否逾期作区分；学习中 2 星目前只有“有记录未达标”一档。
- 颜色不变：已掌握金色亮星（带十字星芒）、学习中蓝色光晕环、未学灰蓝小星尘点；本次已掌握为 0，故亮星在图上不出场，这是正确的空结果，不是渲染故障。

## 与现有先修页的接线点（第 1、2 项已于部署第 2 步落地）

1. **数据源（已落地）**：现有页 `/placement/prereq` 走后端诊断会话；本页图结构走静态 `starmap-data.json`（仅骨架），
   个人状态走后端 `POST /v1/starmap/mastery`（按登录学生）。布局与交互代码不动。
2. **掌握状态（已落地）**：后端 `services/routers/starmap.py` 按登录学生返回每 KU 的
   `bkt_p_mastery` / `fsrs_stability_days` / `status` / `mastery_basis`（阈值沿用 BKT 0.7 与 FSRS 21 天，未另创），
   前端把静态 `mastery` 字段换成了该接口返回值；静态导出中的个人状态字段已清除，不得长期以跨学生并集冒充个人星图。
3. **跳转**：KU 卡内已放“去现有先修诊断页”链接；接线后可改为带 `?target=<ku_id>` 的
   诊断直达（现有页已支持 `?target=` 参数）。
4. **不改动项**：本原型未改动 `/placement`、`/placement/prereq`、任何 `api-client` 与后端；
   新路由为独立的 `/starmap`，删原型只需删 `src/app/starmap/` 目录。

## 降级

- 列表视图：顶部按钮可切换；列表按年级分组，点名称同样打开 KU 卡。
- Canvas 不可用（`getContext('2d')` 返回 null）时自动切到列表视图并提示。

## 构建与验证

- 构建命令：`npm run build`（Next 16，见仓内 `package.json`）。
- 构建结果与提交号见交付汇报（以实测为准）。
- 截图：旧占位版见本目录 `starmap-shot.png`（保留不动）。真实口径版见本目录 `starmap-real-shot.png`
  （同法实截，本地生产构建；另存留档于 `~/workspace/starmap-work/starmap-real-shot.png`）；截图仅留档，不参与页面渲染。
