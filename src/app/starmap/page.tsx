'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import raw from './starmap-data.json';

// ---------------------------------------------------------------------------
// Word Atlas 优点吸收之星图可视化 · Mneme 先修图谱原型（C 线，前端原型）
// 灵感来源：Word Atlas（designfuchen/word-atlas）的“掌握的词点亮成星”隐喻。
// 署名：Word Atlas contributors — CC BY 4.0。
// 本页为 Canvas 2D 自研实现，未复制 word-atlas 的 WebGL 着色器代码。
// 数据：mneme_test.prereq_edge 已批准边 1,290 条 + 生产库只读 KU（见 README）。
// 状态为真实映射（见 README）：BKT p_mastery>=0.7 或 FSRS 稳定度>=21 天为已掌握；
// 有 kc_mastery 行但未达标为学习中；无行为未学。BKT 为掌握裁决源，FSRS 为复测排期口径，
// 卡片内分开标注两个原始值；二者不一致时解读以 BKT 为准。
// 本页不改动 /placement、/placement/prereq 任何逻辑，不请求后端接口。
// ---------------------------------------------------------------------------

type Stage = 'primary' | 'junior' | 'senior';
type StateKey = 'mastered' | 'learning' | 'unlearned';
type Mastery = {
  p_mastery: number; n_attempts: number; fsrs_stability: number;
  fsrs_state: number; source: string;
};
type Node = {
  id: string; name: string; grade: string; stage: Stage;
  subject: string; textbook_id: string; mastery: Mastery | null;
};
type Edge = { from: string; to: string; strength: string };

const DATA = raw as unknown as { nodes: Node[]; edges: Edge[] };
const NODES = DATA.nodes;
const EDGES = DATA.edges;

const STATE_META: Record<StateKey, { label: string; color: string; dim: string }> = {
  mastered: { label: '已掌握', color: '#ffd970', dim: 'rgba(255,217,112,0.25)' },
  learning: { label: '学习中', color: '#5cc8ff', dim: 'rgba(92,200,255,0.25)' },
  unlearned: { label: '未学 · 星尘', color: '#7d8aa5', dim: 'rgba(125,138,165,0.20)' },
};
const STAGE_META: Record<Stage, { label: string }> = {
  primary: { label: '小学' },
  junior: { label: '初中' },
  senior: { label: '高中' },
};

function gradeNum(g: string): number {
  const m = /^G(\d+)$/.exec(g);
  return m ? parseInt(m[1], 10) : 0;
}
function gradeLabel(g: string): string {
  const n = gradeNum(g);
  if (n >= 10) return `高${n - 9}`;
  if (n >= 7) return `初${n - 6}`;
  if (n >= 1) return `${n}年级`;
  return g;
}
// 真实状态（接线点唯一替换处，见 README）：只由 kc_mastery 行决定，与边图结构无关。
// 已掌握：BKT p_mastery >= 0.7（services/learner_model.py MASTERED 单源）
//   或 FSRS fsrs_card_json.stability >= 21 天（vocab 线既有口径）；并集点亮，
//   但卡片内分开标注两个原始值，二者不一致时解读以 BKT 为准（FSRS 只说明复测间隔已拉长）。
// 学习中：有 kc_mastery 行，但两项阈值均未达标。未学：无 kc_mastery 行。
// 本静态导出不含 student_id；每涉边 KU 至多 1 行，故未做跨学生聚合（生产端点必须按登录学生取数）。
const PREREQS = new Map<string, string[]>();
const DEPENDENTS = new Map<string, string[]>();
for (const e of EDGES) {
  (PREREQS.get(e.to) ?? PREREQS.set(e.to, []).get(e.to)!).push(e.from);
  (DEPENDENTS.get(e.from) ?? DEPENDENTS.set(e.from, []).get(e.from)!).push(e.to);
}
function realState(n: Node): StateKey {
  const m = n.mastery;
  if (!m) return 'unlearned';
  if (m.p_mastery >= 0.7 || m.fsrs_stability >= 21) return 'mastered';
  return 'learning';
}
const BY_ID = new Map(NODES.map((n) => [n.id, n]));
const STATE_OF = new Map(NODES.map((n) => [n.id, realState(n)]));

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967295;
}

type Pos = { x: number; y: number; node: Node };

export default function StarmapPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const posRef = useRef<Pos[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [stageFilter, setStageFilter] = useState<'all' | Stage>('all');
  const [stateFilter, setStateFilter] = useState<'all' | StateKey>('all');
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'canvas' | 'list'>('canvas');
  const [canvasOk, setCanvasOk] = useState(true);
  const [size, setSize] = useState({ w: 900, h: 640 });

  const filtered = useMemo(() => {
    const q = query.trim();
    return NODES.filter((n) => {
      if (stageFilter !== 'all' && n.stage !== stageFilter) return false;
      if (stateFilter !== 'all' && STATE_OF.get(n.id) !== stateFilter) return false;
      if (q && !n.name.includes(q) && !n.id.includes(q)) return false;
      return true;
    });
  }, [stageFilter, stateFilter, query]);
  const filteredIds = useMemo(() => new Set(filtered.map((n) => n.id)), [filtered]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) { setCanvasOk(false); setView('list'); return; }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const { w, h } = size;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    // 深空底
    const bg = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) / 2);
    bg.addColorStop(0, '#0b1026');
    bg.addColorStop(1, '#04060f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // 背景星尘
    for (let i = 0; i < 220; i++) {
      const x = hashStr(`bgx${i}`) * w;
      const y = hashStr(`bgy${i}`) * h;
      ctx.fillStyle = `rgba(255,255,255,${0.12 + hashStr(`bga${i}`) * 0.25})`;
      ctx.fillRect(x, y, 1, 1);
    }
    const cx = w / 2;
    const cy = h / 2;
    const maxR = Math.min(w, h) / 2 - 34;
    // 年级环：G1 在内圈，G12 在外圈；每级叠加旋臂扭角，形成旋涡星系。
    const byGrade = new Map<number, Node[]>();
    for (const n of NODES) {
      const g = gradeNum(n.grade);
      if (!byGrade.has(g)) byGrade.set(g, []);
      byGrade.get(g)!.push(n);
    }
    for (const arr of byGrade.values()) {
      arr.sort((a, b) => (a.textbook_id === b.textbook_id ? (a.id < b.id ? -1 : 1) : (a.textbook_id < b.textbook_id ? -1 : 1)));
    }
    const pos: Pos[] = [];
    ctx.font = '11px sans-serif';
    for (let g = 1; g <= 12; g++) {
      const arr = byGrade.get(g) ?? [];
      const ringR = maxR * (0.16 + (0.84 * (g - 1)) / 11);
      ctx.strokeStyle = 'rgba(148,163,184,0.18)';
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(148,163,184,0.85)';
      ctx.fillText(gradeLabel(`G${g}`), cx + 4, cy - ringR + 13);
      const twist = (g - 1) * 0.42;
      arr.forEach((n, i) => {
        const frac = arr.length ? i / arr.length : 0;
        const ang = twist + frac * Math.PI * 2 + (hashStr(n.id) - 0.5) * 0.05;
        const r = ringR + (hashStr(n.id + 'r') - 0.5) * 14;
        pos.push({ x: cx + Math.cos(ang) * r, y: cy + Math.sin(ang) * r, node: n });
      });
    }
    posRef.current = pos;
    // 节点：被过滤掉的变暗；未学画小星尘点，学习中画光晕环，已掌握画亮星。
    for (const p of pos) {
      const st = STATE_OF.get(p.node.id)!;
      const meta = STATE_META[st];
      const dimmed = !filteredIds.has(p.node.id);
      ctx.globalAlpha = dimmed ? 0.15 : 1;
      if (st === 'unlearned') {
        ctx.fillStyle = meta.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (st === 'learning') {
        ctx.strokeStyle = meta.dim;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = meta.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = meta.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p.x - 6, p.y); ctx.lineTo(p.x + 6, p.y);
        ctx.moveTo(p.x, p.y - 6); ctx.lineTo(p.x, p.y + 6);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    // 选中节点：连线画出先修（金）与后继（蓝），并圈出本体。
    if (selectedId) {
      const self = pos.find((p) => p.node.id === selectedId);
      if (self) {
        const lineTo = (ids: string[], color: string) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = 1;
          for (const id of ids) {
            const t = pos.find((p) => p.node.id === id);
            if (!t) continue;
            ctx.beginPath();
            ctx.moveTo(self.x, self.y);
            ctx.lineTo(t.x, t.y);
            ctx.stroke();
          }
        };
        lineTo(PREREQS.get(selectedId) ?? [], 'rgba(255,217,112,0.8)');
        lineTo(DEPENDENTS.get(selectedId) ?? [], 'rgba(92,200,255,0.7)');
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(self.x, self.y, 10, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }, [size, filteredIds, selectedId]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) setSize({ w: Math.round(rect.width), h: 640 });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => { if (view === 'canvas') draw(); }, [draw, view]);

  function onCanvasClick(e: { clientX: number; clientY: number }) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    let best: Pos | null = null;
    let bestD = 16;
    for (const p of posRef.current) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (best) setSelectedId(best.node.id);
  }

  const selected = selectedId ? BY_ID.get(selectedId) ?? null : null;
  const selPrereqs = selectedId ? (PREREQS.get(selectedId) ?? []) : [];
  const selDeps = selectedId ? (DEPENDENTS.get(selectedId) ?? []) : [];
  const counts = useMemo(() => {
    const c: Record<StateKey, number> = { mastered: 0, learning: 0, unlearned: 0 };
    for (const n of NODES) c[STATE_OF.get(n.id)!] += 1;
    return c;
  }, []);
  const listByGrade = useMemo(() => {
    const m = new Map<number, Node[]>();
    for (const n of filtered) {
      const g = gradeNum(n.grade);
      if (!m.has(g)) m.set(g, []);
      m.get(g)!.push(n);
    }
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [filtered]);

  return (
    <main style={{ maxWidth: 1080, margin: '0 auto', padding: 20, fontFamily: 'sans-serif', color: '#e2e8f0', background: '#04060f', minHeight: '100vh' }}>
      <h1 style={{ fontSize: 24, margin: '0 0 4px' }}>知识星图 · 先修图谱原型</h1>
      <p style={{ fontSize: 13, color: '#94a3b8', margin: '0 0 12px' }}>
        内圈 G1 → 外圈 G12，每级叠加旋臂扭角；点一颗星，打开它的 KU 卡。
        灵感来源：Word Atlas（designfuchen/word-atlas），署名 Word Atlas contributors — CC BY 4.0；
        本页为 Canvas 2D 自研实现，未复制其 WebGL 着色器代码。
      </p>
      <p style={{ fontSize: 13, background: '#1e293b', border: '1px solid #334155', borderRadius: 8, padding: '10px 12px', margin: '0 0 12px' }}>
        真实掌握口径：已掌握 = BKT p_mastery ≥ 0.7 或 FSRS 稳定度 ≥ 21 天；学习中 = 有 kc_mastery 记录但未达标；
        未学 = 无 kc_mastery 记录。BKT 为掌握裁决源，FSRS 为复测排期口径，卡片内分开标注；二者不一致时以 BKT 为准。
        数据缺口：测试库涉边 KU 掌握记录为 0 条，生产库只读补 2 条，故 1,185 个 KU 显示为未学（无记录不等于从未接触）。
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12, fontSize: 13 }}>
        <span>节点 {NODES.length} · 已批边 {EDGES.length}</span>
        {(Object.keys(STATE_META) as StateKey[]).map((k) => (
          <span key={k} style={{ color: STATE_META[k].color }}>● {STATE_META[k].label} {counts[k]}</span>
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        <label style={{ fontSize: 13 }}>学段
          <select value={stageFilter} onChange={(e) => setStageFilter(e.target.value as 'all' | Stage)} style={{ marginLeft: 6 }}>
            <option value="all">全部</option>
            <option value="primary">小学</option>
            <option value="junior">初中</option>
            <option value="senior">高中</option>
          </select>
        </label>
        <label style={{ fontSize: 13 }}>状态
          <select value={stateFilter} onChange={(e) => setStateFilter(e.target.value as 'all' | StateKey)} style={{ marginLeft: 6 }}>
            <option value="all">全部</option>
            <option value="mastered">已掌握</option>
            <option value="learning">学习中</option>
            <option value="unlearned">未学</option>
          </select>
        </label>
        <label style={{ fontSize: 13 }}>搜索
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="KU 名称或 id" style={{ marginLeft: 6 }} />
        </label>
        <button onClick={() => setView(view === 'canvas' ? 'list' : 'canvas')}>
          {view === 'canvas' ? '切换到列表视图' : '切换回星图'}
        </button>
        <span style={{ fontSize: 13, color: '#94a3b8' }}>当前筛选命中 {filtered.length} 个 KU</span>
      </div>

      {view === 'canvas' ? (
        <div ref={wrapRef} style={{ width: '100%' }}>
          {canvasOk ? (
            <canvas
              ref={canvasRef}
              width={size.w}
              height={size.h}
              onClick={onCanvasClick}
              style={{ width: '100%', height: 640, display: 'block', borderRadius: 12, border: '1px solid #1e293b', cursor: 'pointer' }}
            />
          ) : (
            <p>Canvas 不可用，已降级为列表视图。</p>
          )}
        </div>
      ) : (
        <section aria-label="KU 列表视图（Canvas 降级可读）">
          {listByGrade.map(([g, arr]) => (
            <div key={g} style={{ marginBottom: 16 }}>
              <h2 style={{ fontSize: 16 }}>{gradeLabel(`G${g}`)}（{arr.length}）</h2>
              <ul style={{ columns: 2, fontSize: 13, lineHeight: 1.9 }}>
                {arr.map((n) => (
                  <li key={n.id}>
                    <button
                      onClick={() => { setSelectedId(n.id); }}
                      style={{ background: 'none', border: 'none', color: STATE_META[STATE_OF.get(n.id)!].color, cursor: 'pointer', padding: 0, fontSize: 13, textAlign: 'left' }}
                    >
                      ● {n.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {listByGrade.length === 0 && <p>当前筛选无结果。</p>}
        </section>
      )}

      {selected && (
        <section style={{ marginTop: 16, border: '1px solid #334155', borderRadius: 12, padding: 16, background: '#0f172a' }}>
          <h2 style={{ fontSize: 18, margin: '0 0 8px' }}>{selected.name}</h2>
          <p style={{ fontSize: 13, color: '#94a3b8', margin: '0 0 8px' }}>
            {gradeLabel(selected.grade)} · {STAGE_META[selected.stage].label} · {selected.subject} · 教材 {selected.textbook_id}
            {' '}· <span style={{ color: STATE_META[STATE_OF.get(selected.id)!].color }}>{STATE_META[STATE_OF.get(selected.id)!].label}</span>
          </p>
          <p style={{ fontSize: 13, margin: '0 0 8px' }}>
            {selected.mastery ? (
              <>真实掌握：BKT p = {selected.mastery.p_mastery.toFixed(3)}（掌握阈值 0.7）· FSRS 稳定度 {selected.mastery.fsrs_stability} 天（阈值 21 天）· 作答 {selected.mastery.n_attempts} 次 · 来源：生产库只读 SELECT（测试库无此 KU 记录）</>
            ) : (
              <>真实掌握：无 kc_mastery 记录（测试库与生产库只读查询均无此 KU 行），故显示为未学；无记录不等于从未接触，仅表示尚无作答 / 复习记录。</>
            )}
          </p>
          <p style={{ fontSize: 12, color: '#64748b', margin: '0 0 8px' }}>KU id：{selected.id}</p>
          <h3 style={{ fontSize: 14 }}>先修（{selPrereqs.length}）</h3>
          {selPrereqs.length === 0 ? <p style={{ fontSize: 13 }}>无已批先修（学习起点）。</p> : (
            <ul style={{ fontSize: 13 }}>
              {selPrereqs.map((id) => (
                <li key={id}>
                  <button onClick={() => setSelectedId(id)} style={{ background: 'none', border: 'none', color: '#ffd970', cursor: 'pointer', padding: 0, fontSize: 13 }}>
                    {BY_ID.get(id)?.name ?? id}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <h3 style={{ fontSize: 14 }}>后继依赖它（{selDeps.length}）</h3>
          {selDeps.length === 0 ? <p style={{ fontSize: 13 }}>暂无已批后继。</p> : (
            <ul style={{ fontSize: 13 }}>
              {selDeps.map((id) => (
                <li key={id}>
                  <button onClick={() => setSelectedId(id)} style={{ background: 'none', border: 'none', color: '#5cc8ff', cursor: 'pointer', padding: 0, fontSize: 13 }}>
                    {BY_ID.get(id)?.name ?? id}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p style={{ fontSize: 13 }}><a href="/placement/prereq" style={{ color: '#5cc8ff' }}>→ 去现有先修诊断页（本原型不改动该页）</a></p>
        </section>
      )}
      <footer style={{ fontSize: 12, color: '#64748b', marginTop: 16 }}>
        原型数据：starmap-data.json（已批边 1,290 条；涉边 KU 1,187 个；23 本教材规范 KU 共 2,402 条，导出时只含涉边 KU）。
        灵感与署名：Word Atlas contributors — CC BY 4.0。真实掌握口径（BKT 0.7 / FSRS 21 天）与数据缺口见本目录 README.md。
      </footer>
    </main>
  );
}
