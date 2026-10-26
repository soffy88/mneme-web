# 知识星图 · 先修图谱原型（/starmap）

集成-4：C 线前端原型接真实掌握数据，不改生产、不部署、不 push（提交仅留在分支 `feat/word-atlas-starmap-real`，由 `feat/word-atlas-starmap` 分出）。
本页仍是静态导出原型（未接后端接口、未按登录学生取数），但状态映射已不再是占位：见下文“状态映射（真实口径）”。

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

## 状态映射（真实口径——集成-4 已替换占位）

唯一计算点：`page.tsx` 的 `realState()`，输入为节点自带的 `mastery`（`starmap-data.json`，由 `kc_mastery` 行导出；无行则为 `null`）。边图结构（入度/出度）不再决定状态。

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

### 学习中的 2 条明细（全部来自生产库只读 SELECT，测试库无此 KU 记录）

| KU | 年级 | BKT p | 作答 | FSRS 稳定度 | FSRS state |
|---|---|---|---|---|---|
| 10的加、减法（`RENJIAO-G1-MATH-S-ku-10的加-减法`） | G1 | 0.2254 | 1 次 | 0.212 天 | 1（Learning） |
| 诱导公式四（π-α）（`renjiao-math-g10-a-ku-诱导公式四-π-α`） | G10 | 0.2278 | 4 次 | 0.0154 天 | 1（Learning） |

### 已知缺口（不得把占位说成真实，也不得把缺口说成覆盖）

- **覆盖缺口是本次接线的最大事实**：1,187 个 KU 中仅 2 个有掌握记录，1,185 个显示为未学是“无记录”，不等于学生从未接触、也不等于学生不会——只是两库中查不到该 KU 的 `kc_mastery` 行。截图上星空大面积是星尘，是数据现状，不是学生水平。
- **非单学生天空**：本静态导出未按登录学生取数。所幸 2 个涉边 KU 各只有 1 行，未发生跨学生聚合冲突；但严格说，这 2 颗发光星来自生产库只读查询到的记录，不是“当前登录学生的天空”。生产可用前必须由后端按登录学生返回（见接线点），不得把跨学生并集当作个人星图上线。
- **粒度缺口**：未区分 BKT 进行中细分（`completion` / `retrieval`，即 0.05–0.6 / 0.6–0.7 两档）、未用 `mastery_confirmed`、未用 FSRS `due` 是否逾期作区分；学习中 2 星目前只有“有记录未达标”一档。
- 颜色不变：已掌握金色亮星（带十字星芒）、学习中蓝色光晕环、未学灰蓝小星尘点；本次已掌握为 0，故亮星在图上不出场，这是正确的空结果，不是渲染故障。

## 与现有先修页的接线点（下一步，不在本原型内改动）

1. **数据源**：现有页 `/placement/prereq` 走后端诊断会话（`api-client` 的先修诊断接口）；
   本原型走静态 `starmap-data.json`（已批边 + KU + 年级 + 每 KU `mastery`）。接线时应由后端新增一个只读接口（如
   `GET /v1/prereq/starmap`）返回“已批边 + KU + 年级 + 登录学生掌握”四件套，前端把本页的静态 import
   换成该接口，布局与交互代码不动。
2. **掌握状态**：原型内已完成替换（`page.tsx` 的 `realState()` 为唯一计算点，阈值见上文）。
   剩余工作在后端：新增只读接口（如 `GET /v1/prereq/starmap`）按**登录学生**返回每 KU 的
   `p_mastery` / `fsrs_stability` / `n_attempts`（阈值沿用 BKT 0.7 与 FSRS 21 天，不得另创），
   前端把静态 `mastery` 字段换成该接口返回值，`realState()` 逻辑不动；静态导出届时下线，不得长期以跨学生并集冒充个人星图。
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
