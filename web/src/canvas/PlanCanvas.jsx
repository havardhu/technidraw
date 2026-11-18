import React from 'react';
import PLAN from '../model/plan-model.js';
import DS from '../ui/workbench.js';
import { PIcon, PLAN_PAL, planVisibility, ptsStr, renderDimension, PlanContent } from '../render/plan-render.jsx';
import { NorthControls } from '../panels/PlanPanels.jsx';
// Live drawing canvas: pan/zoom, snapping, drawing tools, typed lengths, editing handles.
const PC = PLAN;
const PCA = DS;

export function planGridPaths(vt, size, grid) {
  const k = vt.k, STEPS = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000];
  const minor = STEPS.find(s => s >= (grid || 10) && s * k >= 9) || 10000;
  const major = STEPS.find(s => s >= Math.max(100, minor * 4) && s * k >= 40) || 10000;
  const x0 = -vt.x / k, y0 = -vt.y / k, x1 = (size.w - vt.x) / k, y1 = (size.h - vt.y) / k;
  const build = st => { let d = ''; for (let x = Math.floor(x0 / st) * st; x <= x1; x += st) d += `M${x} ${y0}V${y1}`; for (let y = Math.floor(y0 / st) * st; y <= y1; y += st) d += `M${x0} ${y}H${x1}`; return d; };
  return { minor: (x1 - x0) / minor < 400 ? build(minor) : '', major: build(major) };
}

export function itemBBox(it, items) {
  if (it.type === 'roof') { const g = PC.roofGeom(it, items); return g ? PC.bbox(g.E) : (it.pts ? PC.bbox(it.pts) : null); }
  if (it.pts) { const b = PC.bbox(it.pts); if (it.type === 'tree' || it.type === 'lease') { const r = it.type === 'tree' ? it.crown / 2 : it.radius; return [b[0] - r, b[1] - r, b[2] + r, b[3] + r]; } if (it.type === 'tub') { const g = PC.tubGeom(it), all = PC.bbox(g.stove.concat([[g.c[0] - g.R, g.c[1] - g.R], [g.c[0] + g.R, g.c[1] + g.R]])); return all; } if (it.type === 'stove') { const hw = (it.w || 45) / 2 + (it.safety || 0), hd = (it.d || 45) / 2 + (it.safety || 0); return [b[0] - hw, b[1] - hd, b[2] + hw, b[3] + hd]; } return b; }
  const g = PC.openingGeom(it, items); if (!g) return null; const w = it.width; return [g.p[0] - w, g.p[1] - w, g.p[0] + w, g.p[1] + w];
}

export function PlanCanvas({ ortho, northProps, project, view, tool, drawMode, selected, theme, onSelect, onCreate, onLive, onLiveEnd, onTool, onCalibrate, onBgLive, fitTick, focus }) {
  const { items, bg, layers } = project;
  const grid = project.grid || 10, snap = project.snap !== false;
  const pal = PLAN_PAL[theme === 'light' ? 'light' : 'dark'];
  const wrap = React.useRef(null), svgRef = React.useRef(null);
  const [size, setSize] = React.useState({ w: 0, h: 0 });
  const [vt, setVt] = React.useState(null);
  const [cur, setCur] = React.useState(null);
  const [draft, setDraft] = React.useState([]);
  const [typed, setTyped] = React.useState('');
  const [spaceDown, setSpaceDown] = React.useState(false);
  const [editId, setEditId] = React.useState(null);
  const [northOpen, setNorthOpen] = React.useState(false);
  const [measured, setMeasured] = React.useState(null); // finished measurement { pts, closed }, never saved to the plan
  const drag = React.useRef(null);
  const R = React.useRef({}); R.current = { vt, items, draft, typed, tool, drawMode, cur, selected, view, layers, snap, grid, bg, editId, measured, ortho };
  const T = PC.TOOLS[tool] || {};
  const [fillMsg, setFillMsg] = React.useState(null);
  // lines and corners to snap to: in the floor plan the faces of building walls (inside and outside) and both faces
  // of interior walls, so rooms and walls fit against real wall surfaces; elsewhere the shapes' own sides
  const snapGeo = React.useMemo(() => {
    const segs = [], pts = [], addPoly = (poly, id, closed) => { for (let i = 0; i < poly.length - (closed ? 0 : 1); i++) segs.push({ a: poly[i], b: poly[(i + 1) % poly.length], id }); poly.forEach(p => pts.push({ p, id })); };
    items.forEach(it => {
      if (!it.pts || it.pts.length < 2 || planVisibility(it, view, layers) === 'hidden') return;
      const T2 = PC.TYPES[it.type];
      if (it.type === 'building' && view === 'floor') { addPoly(PC.offsetPoly(it.pts, -(it.wall || 0) / 2), it.id, true); addPoly(PC.offsetPoly(it.pts, (it.wall || 0) / 2), it.id, true); }
      else if (it.type === 'wall') addPoly(PC.wallOutline(it.pts, it.thickness || 10), it.id, true);
      else if (it.type === 'roof') { // roof edge and support posts: their corners, sides and centres
        const g = PC.roofGeom(it, items); if (!g) return;
        if (view !== 'floor') for (let i = 0; i < g.E.length; i++) segs.push({ a: g.E[i], b: g.E[(i + 1) % g.E.length], id: it.id });
        PC.roofPosts(it, g).forEach(ps => ps.pts.forEach(c => { const h = ps.size / 2; addPoly([[c[0] - h, c[1] - h], [c[0] + h, c[1] - h], [c[0] + h, c[1] + h], [c[0] - h, c[1] + h]], it.id, true); pts.push({ p: c, id: it.id }); }));
      }
      else if (it.type !== 'dimension' && it.type !== 'label' && it.type !== 'lease' && it.type !== 'tree') { for (let i = 0; i < it.pts.length - (T2.closed ? 0 : 1); i++) segs.push({ a: it.pts[i], b: it.pts[(i + 1) % it.pts.length], id: it.id }); }
    });
    return { segs, pts };
  }, [items, view, layers]);
  R.current.snapGeo = snapGeo;

  React.useEffect(() => { const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height })); ro.observe(wrap.current); return () => ro.disconnect(); }, []);
  const fitTo = React.useCallback(bb => {
    if (!bb) return; const m = 70, w = Math.max(50, bb[2] - bb[0]), h = Math.max(50, bb[3] - bb[1]);
    const k = Math.min(6, Math.max(.02, Math.min((size.w - m * 2) / w, (size.h - m * 2) / h)));
    setVt({ k, x: size.w / 2 - (bb[0] + w / 2) * k, y: size.h / 2 - (bb[1] + h / 2) * k });
  }, [size]);
  const allBBox = () => { const bs = items.map(i => itemBBox(i, items)).filter(Boolean); if (!bs.length) return [0, 0, 2000, 1500]; return [Math.min(...bs.map(b => b[0])), Math.min(...bs.map(b => b[1])), Math.max(...bs.map(b => b[2])), Math.max(...bs.map(b => b[3]))]; };
  React.useEffect(() => { if (size.w > 100) fitTo(allBBox()); }, [fitTick, size.w > 100]);
  React.useEffect(() => { if (!focus) return; const it = items.find(i => i.id === focus.id); if (it) { const b = itemBBox(it, items); const pad = Math.max(b[2] - b[0], b[3] - b[1]) * .6 + 100; fitTo([b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad]); } }, [focus && focus.tick]);
  React.useEffect(() => { setDraft([]); setTyped(''); setEditId(null); setMeasured(null); setFillMsg(null); }, [tool, drawMode, view]);
  React.useEffect(() => { if (editId && !(selected.length === 1 && selected[0] === editId)) setEditId(null); }, [selected, editId]);

  const toWorld = (e, v = R.current.vt) => { const r = svgRef.current.getBoundingClientRect(); return [(e.clientX - r.left - v.x) / v.k, (e.clientY - r.top - v.y) / v.k]; };
  const snapPoint = (w, o = {}) => {
    const s = R.current, thr = 10 / s.vt.k; let best = null;
    if (!o.noVertex) s.items.forEach(it => { if (!it.pts || it.id === o.exclude || planVisibility(it, s.view, s.layers) === 'hidden') return; it.pts.forEach(p => { const d = PC.dist(p, w); if (d < thr && (!best || d < best.d)) best = { p, d }; }); });
    (o.extra || []).forEach(p => { const d = PC.dist(p, w); if (d < thr && (!best || d < best.d)) best = { p, d }; });
    if (!o.noVertex && s.snapGeo) s.snapGeo.pts.forEach(({ p, id }) => { if (id === o.exclude) return; const d = PC.dist(p, w); if (d < thr && (!best || d < best.d)) best = { p, d }; });
    if (best) return { p: [PC.round(best.p[0]), PC.round(best.p[1])], kind: 'vertex' };
    // along a wall face or a side: slide on it, with the position along it rounded to the grid where that lands on the line
    if (!o.noEdge && s.snapGeo) { let e = null;
      s.snapGeo.segs.forEach(sg => { if (sg.id === o.exclude) return; const r = PC.projectOnSeg(w, sg.a, sg.b); if (r.d < thr * .8 && (!e || r.d < e.d)) e = { ...r, sg }; });
      if (e) { let q = e.q; const ax = Math.abs(e.sg.a[0] - e.sg.b[0]) < .01 ? 1 : Math.abs(e.sg.a[1] - e.sg.b[1]) < .01 ? 0 : -1;
        if (ax >= 0 && s.snap && !o.noGrid) { const v = Math.round(q[ax] / s.grid) * s.grid, lo = Math.min(e.sg.a[ax], e.sg.b[ax]), hi = Math.max(e.sg.a[ax], e.sg.b[ax]); if (v >= lo && v <= hi) q = ax === 0 ? [v, q[1]] : [q[0], v]; }
        return { p: [PC.round(q[0]), PC.round(q[1])], kind: 'edge' }; } }
    if (s.snap && !o.noGrid) return { p: [Math.round(w[0] / s.grid) * s.grid, Math.round(w[1] / s.grid) * s.grid], kind: 'grid' };
    return { p: [PC.round(w[0]), PC.round(w[1])], kind: null };
  };
  const angleLock = (anchor, w) => {
    const dx = w[0] - anchor[0], dy = w[1] - anchor[1], L = Math.hypot(dx, dy), st = Math.PI / 12, a = Math.round(Math.atan2(dy, dx) / st) * st;
    const g = R.current.snap ? R.current.grid : 1, Ls = Math.round(L / g) * g;
    return { p: [PC.round(anchor[0] + Math.cos(a) * Ls), PC.round(anchor[1] + Math.sin(a) * Ls)], kind: 'angle' };
  };
  // right-angle drawing: the next point goes straight across or straight up/down from the last one,
  // lines up with existing corners on that axis, and otherwise snaps its length to the grid
  const orthoPoint = (last, w) => {
    const s = R.current, v = snapPoint(w, { extra: s.draft, noGrid: true });
    if (v.kind === 'vertex' && (Math.abs(v.p[0] - last[0]) < .5 || Math.abs(v.p[1] - last[1]) < .5)) return v;
    const ax = Math.abs(w[0] - last[0]) >= Math.abs(w[1] - last[1]) ? 0 : 1, thr = 10 / s.vt.k;
    let c = w[ax], best = null;
    const consider = (p, t = thr * .7) => { const d = Math.abs(p[ax] - c); if (d < t && Math.abs(p[ax] - last[ax]) > .5 && (!best || d < best.d)) best = { v: p[ax], d }; };
    s.draft.forEach(consider);
    s.items.forEach(it => { if (it.pts && planVisibility(it, s.view, s.layers) !== 'hidden') it.pts.forEach(consider); });
    if (s.snapGeo) { const o2 = 1 - ax, ov = last[o2]; s.snapGeo.pts.forEach(({ p }) => consider(p));
      s.snapGeo.segs.forEach(({ a, b }) => { if ((a[o2] - ov) * (b[o2] - ov) > 0 || Math.abs(b[o2] - a[o2]) < 1e-6) return; const t = (ov - a[o2]) / (b[o2] - a[o2]), pt = [0, 0]; pt[ax] = a[ax] + t * (b[ax] - a[ax]); pt[o2] = ov; consider(pt, thr); }); }
    if (best) c = best.v; else if (s.snap) c = last[ax] + Math.round((c - last[ax]) / s.grid) * s.grid; else c = PC.round(c);
    return { p: ax === 0 ? [c, last[1]] : [last[0], c], kind: best ? 'align' : 'ortho' };
  };
  const pointFor = (e, w) => {
    const s = R.current, last = s.draft[s.draft.length - 1];
    if (s.tool === 'calibrate' || s.tool === 'bgmove') return { p: w, kind: null };
    if (e.shiftKey && last) return angleLock(last, w);
    const t = PC.TOOLS[s.tool] || {};
    if (s.ortho && last && (t.kind === 'line' || t.kind === 'measure' || t.kind === 'dim' || (t.kind === 'poly' && s.drawMode === 'poly'))) return orthoPoint(last, w);
    return snapPoint(w, { extra: s.draft });
  };

  const finish = (pts, extra) => { const tl = R.current.tool; setDraft([]); setTyped(''); onCreate(tl, pts, extra); };
  const rectPts = (a, b) => { const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]); return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; };
  const finishDraft = (pts = R.current.draft) => {
    const t = PC.TOOLS[R.current.tool]; const clean = pts.filter((p, i) => !i || PC.dist(p, pts[i - 1]) > .5);
    if (t.kind === 'measure') { setMeasured(clean.length >= 2 ? { pts: clean, closed: false } : null); setDraft([]); setTyped(''); return; }
    if (t.kind === 'poly' && clean.length >= 3) finish(clean); else if (t.kind === 'line' && clean.length >= 2) finish(clean); else { setDraft([]); setTyped(''); }
  };
  const applyTyped = () => {
    const s = R.current, t = PC.TOOLS[s.tool], str = s.typed.trim(); if (!str || !s.draft.length) return false;
    const a = s.draft[s.draft.length - 1]; let c = s.cur ? s.cur.p : [a[0] + 1, a[1]];
    // with right angles on, go in the main direction of the mouse from the last point (not a stale snapped point)
    if (s.ortho && s.cur && s.cur.raw) { const r = s.cur.raw, dx = r[0] - a[0], dy = r[1] - a[1]; c = Math.abs(dx) >= Math.abs(dy) ? [a[0] + (dx < 0 ? -1 : 1), a[1]] : [a[0], a[1] + (dy < 0 ? -1 : 1)]; }
    if (t.kind === 'poly' && s.drawMode === 'rect') {
      const parts = str.split(/[x*×,;\s]+/i).map(PC.num).filter(v => v != null && v > 0); if (!parts.length) return false;
      const w = parts[0], h = parts[1] != null ? parts[1] : parts[0], sx = c[0] >= a[0] ? 1 : -1, sy = c[1] >= a[1] ? 1 : -1;
      finish(rectPts(a, [a[0] + sx * w, a[1] + sy * h])); return true;
    }
    const len = PC.num(str); if (!len || len <= 0) return false;
    let dx = c[0] - a[0], dy = c[1] - a[1], L = Math.hypot(dx, dy); if (L < .01) { dx = 1; dy = 0; L = 1; }
    const p = [PC.round(a[0] + dx / L * len), PC.round(a[1] + dy / L * len)];
    if (t.kind === 'dim') finish([a, p], { offset: 60 }); else { setDraft([...s.draft, p]); setTyped(''); }
    return true;
  };

  // keyboard (capture phase so drawing keys win over app shortcuts)
  React.useEffect(() => {
    const down = e => {
      if (e.target.matches && e.target.matches('input, textarea, select')) return;
      const s = R.current, t = PC.TOOLS[s.tool] || {};
      if (e.code === 'Space') { setSpaceDown(true); e.preventDefault(); return; }
      // arrow keys pan the drawing (Shift: bigger steps)
      const pan = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (pan && !e.ctrlKey && !e.metaKey && !e.altKey) { const st = e.shiftKey ? 320 : 80; setVt(v => v && ({ ...v, x: v.x + pan[0] * st, y: v.y + pan[1] * st })); e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (s.editId && e.key === 'Escape') { setEditId(null); e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (s.draft.length && !e.ctrlKey && !e.metaKey) {
        if (/^[0-9.,x*×]$/i.test(e.key)) { setTyped(v => v + e.key); e.preventDefault(); e.stopImmediatePropagation(); return; }
        if (e.key === 'Backspace') { if (s.typed) setTyped(v => v.slice(0, -1)); else setDraft(d => d.slice(0, -1)); e.preventDefault(); e.stopImmediatePropagation(); return; }
        if (e.key === 'Enter') { if (!applyTyped() && !(t.kind === 'poly' && s.drawMode === 'rect') && t.kind !== 'dim') finishDraft(); e.preventDefault(); e.stopImmediatePropagation(); return; }
        if (e.key === 'Escape') { if (s.typed) setTyped(''); else if (t.kind === 'measure' || t.kind === 'line' || (t.kind === 'poly' && s.drawMode === 'poly')) finishDraft(); else setDraft([]); e.preventDefault(); e.stopImmediatePropagation(); return; }
      }
      if (t.kind === 'measure' && s.measured && !s.draft.length && (e.key === 'Escape' || e.key === 'Delete' || e.key === 'Backspace')) { setMeasured(null); e.preventDefault(); e.stopImmediatePropagation(); return; }
    };
    const up = e => { if (e.code === 'Space') setSpaceDown(false); };
    window.addEventListener('keydown', down, true); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down, true); window.removeEventListener('keyup', up); };
  }, []);

  React.useEffect(() => {
    const el = svgRef.current; if (!el) return;
    const wheel = e => { e.preventDefault(); const v = R.current.vt; if (!v) return; const r = el.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
      const k = Math.min(8, Math.max(.02, v.k * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)))); setVt({ k, x: sx - (sx - v.x) * k / v.k, y: sy - (sy - v.y) * k / v.k }); };
    el.addEventListener('wheel', wheel, { passive: false }); return () => el.removeEventListener('wheel', wheel);
  }, [!!vt]);

  const startDrag = (e, d) => {
    // stop the browser from starting a text selection or native drag, which would cancel this drag midway
    if (e.preventDefault) e.preventDefault(); try { window.getSelection().removeAllRanges(); } catch (er) {}
    drag.current = { ...d, sx: e.clientX, sy: e.clientY, moved: false };
    const move = ev => {
      const g = drag.current; if (!g) return; const v = R.current.vt;
      if (!g.moved && Math.hypot(ev.clientX - g.sx, ev.clientY - g.sy) < 3) return; g.moved = true;
      if (g.mode === 'pan') { setVt({ k: v.k, x: g.vx + ev.clientX - g.sx, y: g.vy + ev.clientY - g.sy }); return; }
      const w = toWorld(ev);
      if (g.mode === 'move') {
        let dx = w[0] - g.w0[0], dy = w[1] - g.w0[1]; if (R.current.snap) { dx = Math.round(dx / R.current.grid) * R.current.grid; dy = Math.round(dy / R.current.grid) * R.current.grid; }
        onLive(list => list.map(i => g.orig[i.id] ? { ...i, pts: g.orig[i.id].map(p => [PC.round(p[0] + dx), PC.round(p[1] + dy)]) } : i));
      } else if (g.mode === 'opening') {
        const list = R.current.items, it = list.find(i => i.id === g.id), h = PC.findHost(w, list, 80 / v.k);
        if (h) onLive(l => l.map(i => i.id === g.id ? { ...i, host: h.host, edge: h.edge, t: PC.clampT(h.t, it.width, h.L) } : i));
      } else if (g.mode === 'vertex') {
        const it0 = R.current.items.find(i => i.id === g.id), open = it0 && !PC.TYPES[it0.type].closed;
        let sp;
        if (ev.shiftKey && g.anchor) sp = angleLock(g.anchor, w);
        else if (R.current.ortho && open && it0.pts.length > 1) { // lines (fences, railings, walls) stay straight: 90° to their neighbours
          const prev = it0.pts[g.idx - 1], next = it0.pts[g.idx + 1];
          if (prev && next) { const v0 = snapPoint(w, { exclude: g.id }), thr = 14 / R.current.vt.k, cs = [[prev[0], next[1]], [next[0], prev[1]]].map(p => ({ p, d: PC.dist(p, w) })).sort((a, b) => a.d - b.d);
            sp = v0.kind === 'vertex' && (Math.abs(v0.p[0] - prev[0]) < .5 || Math.abs(v0.p[1] - prev[1]) < .5) ? v0 : cs[0].d < thr * 3 ? { p: cs[0].p, kind: 'ortho' } : orthoPoint(prev, w); }
          else sp = orthoPoint(prev || next, w);
        } else sp = snapPoint(w, { exclude: g.id });
        onLive(l => l.map(i => i.id === g.id ? { ...i, pts: i.pts.map((p, j) => j === g.idx ? sp.p : p) } : i));
      } else if (g.mode === 'edge' || g.mode === 'overtex') {
        // right-angled shapes: push a wall section, or drag a corner / split point with the walls following
        const s = R.current, gl = v => (s.snap ? Math.round(v / s.grid) * s.grid : PC.round(v));
        let r;
        if (g.mode === 'edge') { const a = g.orig[g.idx], b = g.orig[(g.idx + 1) % g.orig.length], u = PC.unit(a, b), nn = [-u[1], u[0]];
          let off = (w[0] - g.w0[0]) * nn[0] + (w[1] - g.w0[1]) * nn[1], snapped = null; const thr = 10 / v.k;
          // line the pushed side up with a parallel wall face or side nearby
          (s.snapGeo ? s.snapGeo.segs : []).forEach(sg => { if (sg.id === g.id) return; const su = PC.unit(sg.a, sg.b); if (Math.abs(su[0] * u[1] - su[1] * u[0]) > .01) return;
            const d = (sg.a[0] - a[0]) * nn[0] + (sg.a[1] - a[1]) * nn[1]; if (Math.abs(d - off) < thr && (snapped == null || Math.abs(d - off) < Math.abs(snapped - off))) snapped = d; });
          r = PC.pushEdge(g.orig, g.idx, snapped != null ? PC.round(snapped) : gl(off)); }
        else { const tgt = PC.collinearAt(g.orig, g.idx) ? w : snapPoint(w, { exclude: g.id }).p; r = { pts: PC.dragOrthoVertex(g.orig, g.idx, tgt, gl) }; }
        onLive(l => l.map(i => i.id === g.id ? { ...i, pts: r.pts } : r.opMap && g.ops[i.id] ? { ...i, ...r.opMap(g.ops[i.id].edge, g.ops[i.id].t) } : i));
      } else if (g.mode === 'overhang' || g.mode === 'ridge') {
        const d = [w[0] - g.w0[0], w[1] - g.w0[1]], gl = v2 => (R.current.snap ? Math.round(v2 / 10) * 10 : PC.round(v2));
        if (g.mode === 'overhang') { const o = Math.max(0, gl(g.o0 + d[0] * g.no[0] + d[1] * g.no[1]));
          onLive(l => l.map(i => { if (i.id !== g.id) return i; const ov = (i.overhangs || []).slice(); while (ov.length <= g.idx) ov.push(null); ov[g.idx] = o; return { ...i, overhangs: ov }; })); }
        else { const rp = gl(g.r0 + d[g.pi]); onLive(l => l.map(i => (i.id === g.id ? { ...i, ridgePos: rp } : i))); }
      } else if (g.mode === 'resize') {
        const sp = snapPoint(w, { exclude: g.id }).p;
        let sx = g.dx ? (sp[0] - g.ax) / ((g.ox - g.ax) || 1) : 1, sy = g.dy ? (sp[1] - g.ay) / ((g.oy - g.ay) || 1) : 1;
        if (ev.shiftKey && g.dx && g.dy) { const u = Math.abs(sx) > Math.abs(sy) ? sx : sy; sx = sy = u; }
        const cl = v => (Math.abs(v) < .01 ? (v < 0 ? -.01 : .01) : v); sx = cl(sx); sy = cl(sy);
        onLive(l => l.map(i => i.id === g.id ? { ...i, pts: g.orig.map(p => [g.dx ? PC.round(g.ax + (p[0] - g.ax) * sx) : p[0], g.dy ? PC.round(g.ay + (p[1] - g.ay) * sy) : p[1]]) } : i));
      } else if (g.mode === 'crown') {
        const it = R.current.items.find(i => i.id === g.id); let c = 2 * PC.dist(it.pts[0], w); if (R.current.snap) c = Math.round(c / 10) * 10;
        onLive(l => l.map(i => i.id === g.id ? { ...i, crown: Math.max(20, PC.round(c)) } : i));
      } else if (g.mode === 'tubrot') {
        const it = R.current.items.find(i => i.id === g.id), c = it.pts[0]; let a = Math.atan2(w[0] - c[0], -(w[1] - c[1])) * 180 / Math.PI;
        a = ((ev.shiftKey ? a : Math.round(a / 5) * 5) + 360) % 360;
        onLive(l => l.map(i => i.id === g.id ? { ...i, stoveAng: PC.round(a) } : i));
      } else if (g.mode === 'radius') {
        const it = R.current.items.find(i => i.id === g.id); let r = PC.dist(it.pts[0], w); if (R.current.snap) r = Math.round(r / 10) * 10;
        onLive(l => l.map(i => i.id === g.id ? { ...i, radius: Math.max(50, PC.round(r)) } : i));
      } else if (g.mode === 'dimoff') {
        const it = R.current.items.find(i => i.id === g.id), [a, b] = it.pts, L = PC.dist(a, b) || 1, n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
        let off = (w[0] - a[0]) * n[0] + (w[1] - a[1]) * n[1]; if (R.current.snap) off = Math.round(off / 10) * 10;
        onLive(l => l.map(i => i.id === g.id ? { ...i, offset: off } : i));
      } else if (g.mode === 'bg') {
        const b = R.current.bg; onBgLive({ ...b, x: PC.round(g.bx + w[0] - g.w0[0]), y: PC.round(g.by + w[1] - g.w0[1]) });
      }
      setCur({ p: w, kind: null });
    };
    const up = () => { const g = drag.current; drag.current = null; window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      if (g && g.moved && g.mode !== 'pan') onLiveEnd(g.mode === 'bg'); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };

  const onDown = e => {
    if (!vt) return;
    if (e.button === 1 || tool === 'pan' || spaceDown) { e.preventDefault(); startDrag(e, { mode: 'pan', vx: vt.x, vy: vt.y }); return; }
    if (e.button !== 0) return;
    const w = toWorld(e), sp = pointFor(e, w), p = sp.p;
    if (tool === 'select') { if (!(e.shiftKey || e.ctrlKey || e.metaKey)) onSelect([]); return; }
    if (tool === 'bgmove') { if (bg) startDrag(e, { mode: 'bg', w0: w, bx: bg.x, by: bg.y }); return; }
    if (tool === 'calibrate') { if (draft.length) { onCalibrate(draft[0], w); setDraft([]); onTool('select'); } else setDraft([w]); return; }
    const t = PC.TOOLS[tool]; if (!t) return;
    if (t.kind === 'point') { finish([p]); return; }
    if (t.kind === 'opening') { const h = PC.findHost(w, items, 20 / vt.k); if (h) { const d = PC.defaults(t.type); onCreate(tool, null, { host: h.host, edge: h.edge, t: PC.clampT(h.t, d.width, h.L) }); } return; }
    if (t.kind === 'dim') { if (draft.length) finish([draft[0], p], { offset: 60 }); else setDraft([p]); return; }
    if (t.kind === 'poly' && drawMode === 'fill' && tool === 'roof') {
      const b = items.find(i => i.type === 'building' && i.pts && PC.inPoly(w, i.pts));
      if (!b) { setFillMsg(PC.t('Click a building to put a roof on it. For an extra roof wing, use Rectangle or Polygon.', 'Klikk en bygning for å legge tak på den. For en ekstra takfløy, bruk Rektangel eller Polygon.')); return; }
      const ex = items.find(i => i.type === 'roof' && i.bldg === b.id);
      if (ex) { onSelect([ex.id]); setFillMsg(PC.t('This building already has a roof, so it is selected. Draw extra wings with Rectangle or Polygon.', 'Denne bygningen har allerede tak, så det er valgt. Tegn ekstra fløyer med Rektangel eller Polygon.')); return; }
      setFillMsg(null); onCreate(tool, b.pts, { bldg: b.id, name: PC.t('Roof ', 'Tak ') + (b.name || ''), roofType: b.roof || 'gable', pitch: b.roof === 'flat' ? 2 : b.roof === 'mono' ? 10 : 30 }); return; }
    if (t.kind === 'poly' && drawMode === 'fill') { const r = PC.fillRoom(items, w); if (r.error) setFillMsg(r.error); else { setFillMsg(null); onCreate(tool, r.pts, { _keep: true }); } return; }
    if (t.kind === 'poly' && drawMode === 'rect') { if (draft.length) { if (Math.abs(p[0] - draft[0][0]) > .5 && Math.abs(p[1] - draft[0][1]) > .5) finish(rectPts(draft[0], p)); } else setDraft([p]); return; }
    if (t.kind === 'measure') {
      if (draft.length >= 3 && PC.dist(p, draft[0]) < 12 / vt.k) { setMeasured({ pts: draft, closed: true }); setDraft([]); setTyped(''); return; }
      if (!draft.length) setMeasured(null);
    }
    if (t.kind === 'poly' && draft.length >= 3 && PC.dist(p, draft[0]) < 12 / vt.k) { finishDraft(); return; }
    if (draft.length && PC.dist(p, draft[draft.length - 1]) < .5) return;
    setDraft([...draft, p]); setTyped('');
  };
  const onDbl = e => {
    if (tool === 'select') { const el = e.target.closest && e.target.closest('[data-id]'), it = el && items.find(i => i.id === el.getAttribute('data-id'));
      if (it && it.pts && it.pts.length > 1 && it.type !== 'dimension' && planVisibility(it, view, layers) === 'on') { onSelect([it.id]); setEditId(it.id); } return; }
    const t = PC.TOOLS[tool]; if (t && (t.kind === 'measure' || t.kind === 'line' || (t.kind === 'poly' && drawMode === 'poly'))) finishDraft(); };
  const onMove = e => { if (!vt || drag.current) return; const w = toWorld(e); const sp = pointFor(e, w); setCur({ ...sp, raw: w });
    window.dispatchEvent(new CustomEvent('plan-cursor', { detail: sp.p })); };

  const onItemDown = React.useCallback((e, it) => {
    const s = R.current;
    if (s.tool !== 'select' || e.button !== 0 || spaceDown) return;
    e.stopPropagation();
    if (e.shiftKey || e.ctrlKey || e.metaKey) { onSelect(s.selected.includes(it.id) ? s.selected.filter(x => x !== it.id) : [...s.selected, it.id]); return; }
    let sel = s.selected; if (!sel.includes(it.id)) { sel = [it.id]; onSelect(sel); }
    if (PC.TYPES[it.type].opening && sel.length === 1) { startDrag(e, { mode: 'opening', id: it.id }); return; }
    const orig = {}; s.items.forEach(i => { if (sel.includes(i.id) && i.pts) orig[i.id] = i.pts; });
    startDrag(e, { mode: 'move', w0: toWorld(e), orig });
  }, [spaceDown, onSelect]);

  const content = React.useMemo(() => vt && <PlanContent items={items} view={view} layers={layers} pal={pal} k={vt.k} pid="cv" interactive bg={bg} onItemDown={onItemDown}
    cursorFor={it => tool === 'select' ? (selected.includes(it.id) ? 'move' : 'pointer') : undefined} />, [items, view, layers, pal, vt && vt.k, bg, onItemDown, tool, selected, PC.lang]);

  if (!vt) return <div ref={wrap} style={{ position: 'absolute', inset: 0, background: pal.bg }}></div>;
  const k = vt.k, gp = planGridPaths(vt, size, snap ? grid : 50);
  const sel1 = selected.length === 1 ? items.find(i => i.id === selected[0]) : null;
  const ns = 'non-scaling-stroke', hs = 4.5 / k;
  const cp = cur && cur.p;
  const fsPx = px => px / k;

  // selection overlay
  const selOverlay = selected.map(id => items.find(i => i.id === id)).filter(Boolean).filter(it => planVisibility(it, view, layers) === 'on').map(it => {
    if (PC.TYPES[it.type].opening) { const g = PC.openingGeom(it, items); if (!g) return null; const { p, u, n, th } = g, h = it.width / 2, e = th / 2 + 4 / k;
      const c = [[p[0] - u[0] * h - n[0] * e, p[1] - u[1] * h - n[1] * e], [p[0] + u[0] * h - n[0] * e, p[1] + u[1] * h - n[1] * e], [p[0] + u[0] * h + n[0] * e, p[1] + u[1] * h + n[1] * e], [p[0] - u[0] * h + n[0] * e, p[1] - u[1] * h + n[1] * e]];
      return <polygon key={it.id} points={ptsStr(c)} fill="none" stroke={pal.sel} strokeWidth="2" vectorEffect={ns}></polygon>; }
    if (it.type === 'tub') { const g = PC.tubGeom(it); return <g key={it.id}><circle cx={g.c[0]} cy={g.c[1]} r={g.R + 3 / k} fill="none" stroke={pal.sel} strokeWidth="2" vectorEffect={ns}></circle><polygon points={ptsStr(g.stove)} fill="none" stroke={pal.sel} strokeWidth="2" vectorEffect={ns}></polygon></g>; }
    if (it.type === 'tree') return <circle key={it.id} cx={it.pts[0][0]} cy={it.pts[0][1]} r={it.crown / 2} fill="none" stroke={pal.sel} strokeWidth="2" vectorEffect={ns}></circle>;
    if (it.type === 'roof') { const g = PC.roofGeom(it, items); return g && <polygon key={it.id} points={ptsStr(g.E)} fill="none" stroke={pal.sel} strokeWidth="2" vectorEffect={ns}></polygon>; }
    if (it.type === 'stove') { const [x, y] = it.pts[0], w = it.w || 45, d = it.d || 45; return <rect key={it.id} x={x - w / 2 - 3 / k} y={y - d / 2 - 3 / k} width={w + 6 / k} height={d + 6 / k} fill="none" stroke={pal.sel} strokeWidth="2" vectorEffect={ns}></rect>; }
    if (it.type === 'lease') return <circle key={it.id} cx={it.pts[0][0]} cy={it.pts[0][1]} r={it.radius} fill={pal.sel} fillOpacity=".06" stroke={pal.sel} strokeWidth="2" vectorEffect={ns} style={{ pointerEvents: 'none' }}></circle>;
    if (it.type === 'label') return <circle key={it.id} cx={it.pts[0][0]} cy={it.pts[0][1]} r={Math.max(it.size, 11 / k) * 1.1} fill="none" stroke={pal.sel} strokeWidth="1.5" strokeDasharray="3 3" vectorEffect={ns}></circle>;
    if (it.type === 'dimension') return <g key={it.id}>{renderDimension(it.pts[0], it.pts[1], it.offset, { k, print: false }, pal.sel)}</g>;
    const closed = PC.TYPES[it.type].closed;
    return closed ? <polygon key={it.id} points={ptsStr(it.pts)} fill={pal.sel} fillOpacity=".12" stroke={pal.sel} strokeWidth="2" vectorEffect={ns}></polygon>
      : <polyline key={it.id} points={ptsStr(it.pts)} fill="none" stroke={pal.sel} strokeWidth="2" vectorEffect={ns}></polyline>;
  });

  let handles = null, edgeLabels = null;
  if (sel1 && sel1.pts && tool === 'select' && planVisibility(sel1, view, layers) === 'on' && sel1.type !== 'tree' && sel1.type !== 'label' && sel1.type !== 'lease' && sel1.type !== 'stove' && sel1.type !== 'tub' && sel1.type !== 'roof') {
    const closed = PC.TYPES[sel1.type].closed, n = sel1.pts.length, min = closed ? 3 : 2, segs = [];
    for (let i = 0; i < n - (closed ? 0 : 1); i++) segs.push([i, (i + 1) % n]);
    const ctr = PC.centroid(sel1.pts);
    edgeLabels = sel1.type !== 'dimension' && segs.map(([i, j]) => { const a = sel1.pts[i], b = sel1.pts[j], L = PC.dist(a, b); if (L * k < 46) return null;
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], nn = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; let o = 14 / k; if (closed && PC.inPoly([m[0] + nn[0] * o, m[1] + nn[1] * o], sel1.pts)) o = -o;
      let ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang <= -90) ang += 180;
      const x = m[0] + nn[0] * o, y = m[1] + nn[1] * o;
      return <text key={'l' + i} x={x} y={y} fontSize={fsPx(10.5)} fill={pal.sel} textAnchor="middle" dominantBaseline="middle" transform={`rotate(${ang} ${x} ${y})`} stroke={pal.bg} strokeWidth={fsPx(3)} paintOrder="stroke" style={{ fontFamily: 'var(--font-mono)', pointerEvents: 'none' }}>{PC.fmtCm(L)}</text>; });
    const detailed = editId === sel1.id, isDim = sel1.type === 'dimension';
    let resize = null;
    const orthoSel = closed && !detailed && PC.isOrtho(sel1);
    if (orthoSel) {
      const ops = {}; items.forEach(o => { if (o.host === sel1.id) ops[o.id] = { edge: o.edge, t: o.t }; });
      const splitAt = i => { const r = PC.splitSide(sel1.pts, i); onLive(l => l.map(x => x.id === sel1.id ? { ...x, pts: r.pts } : x.host === sel1.id ? { ...x, ...r.opMap(x.edge, x.t) } : x)); onLiveEnd(); };
      const bl = 9 / k, bw = 3.2 / k;
      resize = <>
        {segs.map(([i, j]) => { const a = sel1.pts[i], b = sel1.pts[j], L = PC.dist(a, b); if (L * k < 22) return null;
          const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], h = Math.abs(b[1] - a[1]) < Math.abs(b[0] - a[0]);
          return <rect key={'e' + i} x={m[0] - (h ? bl : bw)} y={m[1] - (h ? bw : bl)} width={(h ? bl : bw) * 2} height={(h ? bw : bl) * 2} rx={bw} fill={pal.preview} stroke={pal.handleStroke} strokeWidth="1" vectorEffect={ns} style={{ cursor: h ? 'ns-resize' : 'ew-resize' }}
            onPointerDown={e => { e.stopPropagation(); startDrag(e, { mode: 'edge', id: sel1.id, idx: i, orig: sel1.pts, w0: toWorld(e), ops }); }}
            onDoubleClick={e => { e.stopPropagation(); splitAt(i); }}><title>{PC.t('Drag to push this wall in or out. Double-click to split it in two.', 'Dra for å skyve veggen inn eller ut. Dobbeltklikk for å dele den i to.')}</title></rect>; })}
        {sel1.pts.map((p, i) => PC.collinearAt(sel1.pts, i)
          ? <circle key={'v' + i} cx={p[0]} cy={p[1]} r={hs * 1.1} fill={pal.handle} stroke={pal.sel} strokeWidth="2" vectorEffect={ns} style={{ cursor: Math.abs(sel1.pts[(i + 1) % n][1] - p[1]) < .5 ? 'ew-resize' : 'ns-resize' }}
              onPointerDown={e => { e.stopPropagation(); startDrag(e, { mode: 'overtex', id: sel1.id, idx: i, orig: sel1.pts, ops: {} }); }}><title>{PC.t('Split point: drag along the wall', 'Delepunkt: dra langs veggen')}</title></circle>
          : <rect key={'v' + i} x={p[0] - hs} y={p[1] - hs} width={hs * 2} height={hs * 2} fill={pal.handle} stroke={pal.handleStroke} strokeWidth="1" vectorEffect={ns} style={{ cursor: 'move' }}
              onPointerDown={e => { e.stopPropagation(); startDrag(e, { mode: 'overtex', id: sel1.id, idx: i, orig: sel1.pts, ops: {} }); }}></rect>)}
      </>;
    } else if (closed && !detailed) {
      const bb = PC.bbox(sel1.pts), hx = [bb[0], (bb[0] + bb[2]) / 2, bb[2]], hy = [bb[1], (bb[1] + bb[3]) / 2, bb[3]], H = [];
      const curs = { '00': 'nwse-resize', '22': 'nwse-resize', '20': 'nesw-resize', '02': 'nesw-resize', '10': 'ns-resize', '12': 'ns-resize', '01': 'ew-resize', '21': 'ew-resize' };
      for (let ix = 0; ix < 3; ix++) for (let iy = 0; iy < 3; iy++) {
        if (ix === 1 && iy === 1) continue;
        if ((ix === 1 && (bb[2] - bb[0]) * k < 40) || (iy === 1 && (bb[3] - bb[1]) * k < 40)) continue;
        H.push(<rect key={'r' + ix + iy} x={hx[ix] - hs} y={hy[iy] - hs} width={hs * 2} height={hs * 2} fill={pal.handle} stroke={pal.handleStroke} strokeWidth="1" vectorEffect={ns} style={{ cursor: curs['' + ix + iy] }}
          onPointerDown={e => { e.stopPropagation(); startDrag(e, { mode: 'resize', id: sel1.id, orig: sel1.pts, dx: ix !== 1, dy: iy !== 1, ax: ix === 0 ? bb[2] : bb[0], ay: iy === 0 ? bb[3] : bb[1], ox: hx[ix], oy: hy[iy] }); }}></rect>);
      }
      resize = <>{!PC.isRect(sel1.pts) && <rect x={bb[0]} y={bb[1]} width={bb[2] - bb[0]} height={bb[3] - bb[1]} fill="none" stroke={pal.sel} strokeOpacity=".7" strokeWidth="1" strokeDasharray="4 3" vectorEffect={ns} style={{ pointerEvents: 'none' }}></rect>}{H}</>;
    }
    handles = resize || <>
      {detailed && !isDim && segs.map(([i, j]) => { const a = sel1.pts[i], b = sel1.pts[j]; if (PC.dist(a, b) * k < 24) return null; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        return <circle key={'m' + i} cx={m[0]} cy={m[1]} r={3.5 / k} fill={pal.preview} stroke={pal.handleStroke} strokeWidth="1" vectorEffect={ns} style={{ cursor: 'copy' }}
          onPointerDown={e => { e.stopPropagation(); const np = [...sel1.pts]; np.splice(i + 1, 0, [PC.round(m[0]), PC.round(m[1])]); onLive(l => l.map(x => x.id === sel1.id ? { ...x, pts: np } : x)); startDrag(e, { mode: 'vertex', id: sel1.id, idx: i + 1 }); drag.current.moved = true; }}></circle>; })}
      {sel1.pts.map((p, i) => <rect key={'v' + i} x={p[0] - hs} y={p[1] - hs} width={hs * 2} height={hs * 2} fill={pal.handle} stroke={detailed ? pal.sel : pal.handleStroke} strokeWidth={detailed ? 1.5 : 1} vectorEffect={ns} style={{ cursor: 'grab' }}
        onPointerDown={e => { e.stopPropagation(); if (e.altKey && detailed) { if (n > min) { onLive(l => l.map(x => x.id === sel1.id ? { ...x, pts: x.pts.filter((_, j) => j !== i) } : x)); onLiveEnd(); } return; }
          startDrag(e, { mode: 'vertex', id: sel1.id, idx: i, anchor: sel1.pts[(i - 1 + n) % n] }); }}></rect>)}
      {isDim && (() => { const [a, b] = sel1.pts, L = PC.dist(a, b) || 1, nn = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L], m = [(a[0] + b[0]) / 2 + nn[0] * sel1.offset, (a[1] + b[1]) / 2 + nn[1] * sel1.offset];
        return <circle cx={m[0]} cy={m[1]} r={4 / k} fill={pal.preview} stroke={pal.handleStroke} strokeWidth="1" vectorEffect={ns} style={{ cursor: 'ns-resize' }} onPointerDown={e => { e.stopPropagation(); startDrag(e, { mode: 'dimoff', id: sel1.id }); }}></circle>; })()}
    </>;
  } else if (sel1 && sel1.type === 'roof' && tool === 'select' && planVisibility(sel1, view, layers) === 'on') {
    // roof: a bar on every eave sets that side's overhang; the round handle moves the ridge
    const g = PC.roofGeom(sel1, items);
    if (g) { const bl = 10 / k, bw = 3.4 / k;
      handles = <>
        {g.L.map((e, i) => { const m = [(e.a[0] + e.b[0]) / 2 + e.no[0] * e.o, (e.a[1] + e.b[1]) / 2 + e.no[1] * e.o], h = Math.abs(e.u[0]) > Math.abs(e.u[1]);
          return <g key={'o' + i}>
            {e.o > 0 && <line x1={(e.a[0] + e.b[0]) / 2} y1={(e.a[1] + e.b[1]) / 2} x2={m[0]} y2={m[1]} stroke={pal.preview} strokeDasharray="3 3" strokeWidth="1" vectorEffect={ns} style={{ pointerEvents: 'none' }}></line>}
            {e.o * k > 30 && <text x={m[0] - e.no[0] * Math.min(e.o / 2, 30 / k) + (h ? 8 / k : 0)} y={m[1] - e.no[1] * Math.min(e.o / 2, 30 / k)} fontSize={fsPx(10.5)} fill={pal.preview} dominantBaseline="middle" stroke={pal.bg} strokeWidth={fsPx(3)} paintOrder="stroke" style={{ fontFamily: 'var(--font-mono)', pointerEvents: 'none' }}>{PC.fmtCm(e.o)}</text>}
            <rect x={m[0] - (h ? bl : bw)} y={m[1] - (h ? bw : bl)} width={(h ? bl : bw) * 2} height={(h ? bw : bl) * 2} rx={bw} fill={pal.preview} stroke={pal.handleStroke} strokeWidth="1" vectorEffect={ns} style={{ cursor: h ? 'ns-resize' : 'ew-resize' }}
              onPointerDown={ev => { ev.stopPropagation(); startDrag(ev, { mode: 'overhang', id: sel1.id, idx: i, o0: e.o, no: e.no, w0: toWorld(ev) }); }}><title>{PC.t('Drag to set how far the roof reaches past this wall', 'Dra for å angi hvor langt taket går ut forbi denne veggen')}</title></rect></g>; })}
        {g.ridge && (() => { const m = [(g.ridge[0][0] + g.ridge[1][0]) / 2, (g.ridge[0][1] + g.ridge[1][1]) / 2];
          return <circle cx={m[0]} cy={m[1]} r={hs * 1.3} fill={pal.handle} stroke={pal.sel} strokeWidth="2" vectorEffect={ns} style={{ cursor: g.pi === 1 ? 'ns-resize' : 'ew-resize' }}
            onPointerDown={ev => { ev.stopPropagation(); startDrag(ev, { mode: 'ridge', id: sel1.id, pi: g.pi, r0: g.rp, w0: toWorld(ev) }); }}><title>{PC.t('Drag to move the ridge', 'Dra for å flytte mønet')}</title></circle>; })()}
      </>; }
  } else if (sel1 && sel1.type === 'tree' && tool === 'select' && planVisibility(sel1, view, layers) === 'on') {
    const [x, y] = sel1.pts[0], r = sel1.crown / 2;
    handles = <rect x={x + r - hs} y={y - hs} width={hs * 2} height={hs * 2} fill={pal.handle} stroke={pal.handleStroke} strokeWidth="1" vectorEffect={ns} style={{ cursor: 'ew-resize' }}
      onPointerDown={e => { e.stopPropagation(); startDrag(e, { mode: 'crown', id: sel1.id }); }}></rect>;
  } else if (sel1 && sel1.type === 'tub' && tool === 'select' && planVisibility(sel1, view, layers) === 'on') {
    const g = PC.tubGeom(sel1);
    handles = <circle cx={g.s[0]} cy={g.s[1]} r={hs * 1.2} fill={pal.handle} stroke={pal.handleStroke} strokeWidth="1" vectorEffect={ns} style={{ cursor: 'grab' }}
      onPointerDown={e => { e.stopPropagation(); startDrag(e, { mode: 'tubrot', id: sel1.id }); }}><title>{PC.t('Drag to turn the stove around the tub', 'Dra for å flytte ovnen rundt stampen')}</title></circle>;
  } else if (sel1 && sel1.type === 'lease' && tool === 'select' && planVisibility(sel1, view, layers) === 'on') {
    const [x, y] = sel1.pts[0], r = sel1.radius;
    handles = <rect x={x + r - hs} y={y - hs} width={hs * 2} height={hs * 2} fill={pal.handle} stroke={pal.handleStroke} strokeWidth="1" vectorEffect={ns} style={{ cursor: 'ew-resize' }}
      onPointerDown={e => { e.stopPropagation(); startDrag(e, { mode: 'radius', id: sel1.id }); }}></rect>;
  }

  // clear space beside interior walls: for the selected wall, the wall being drawn, and around the cursor before you start
  let clearEl = null;
  if (view === 'floor') {
    const cdim = (sd, key) => sd && sd.clear > .5 && <g key={key}>{renderDimension(sd.from, sd.to, 0, { k, print: false }, pal.accent)}</g>;
    if (sel1 && sel1.type === 'wall' && tool === 'select') { const cl = PC.wallClearance(items, sel1); if (cl) clearEl = <g style={{ pointerEvents: 'none' }}>{cl.sides.map((sd, i) => cdim(sd, i))}</g>; }
    else if (tool === 'wall' && cp) {
      if (draft.length) { const last = draft[draft.length - 1]; if (PC.dist(last, cp) > 1) { const cl = PC.wallClearance(items, { id: '_draft', type: 'wall', thickness: 10, pts: [last, cp] }); if (cl) clearEl = <g style={{ pointerEvents: 'none' }} opacity=".85">{cl.sides.map((sd, i) => cdim(sd, i))}</g>; } }
      else { const faces = PC.structFaces(items), h = 5;
        clearEl = <g style={{ pointerEvents: 'none' }} opacity=".75">{[[1, 0], [-1, 0], [0, 1], [0, -1]].map((d, i) => { const t2 = PC.rayHit(cp, d, faces); if (t2 == null || t2 - h < 1) return null;
          return cdim({ clear: t2 - h, from: [cp[0] + d[0] * h, cp[1] + d[1] * h], to: [cp[0] + d[0] * t2, cp[1] + d[1] * t2] }, i); })}</g>; }
    }
  }

  // draft preview
  let preview = null, liveLen = null;
  if (cp && T.kind && tool !== 'select') {
    if (T.kind === 'opening') {
      const h = cur.raw && PC.findHost(cur.raw, items, 20 / k);
      if (h) { const d = PC.defaults(T.type), ghost = { id: '_g', type: T.type, ...d, host: h.host, edge: h.edge, t: PC.clampT(h.t, d.width, h.L) };
        preview = <g opacity=".8" style={{ pointerEvents: 'none' }}><PlanContent items={[...items.filter(i => i.id === h.host), ghost]} view="floor" pal={{ ...pal, ink: pal.preview, accent: pal.preview }} k={k} pid="gh" /></g>; }
    } else if (T.kind === 'poly' && drawMode === 'rect' && draft.length) {
      const a = draft[0]; let b = cp; const parts = typed.split(/[x*×,;\s]+/i).map(PC.num).filter(v => v != null && v > 0);
      if (parts.length) { const sx = cp[0] >= a[0] ? 1 : -1, sy = cp[1] >= a[1] ? 1 : -1; b = [a[0] + sx * parts[0], a[1] + sy * (parts[1] != null ? parts[1] : parts[0])]; }
      const r = rectPts(a, b); preview = <polygon points={ptsStr(r)} fill={pal.preview} fillOpacity=".12" stroke={pal.preview} strokeWidth="1.5" strokeDasharray="5 3" vectorEffect={ns}></polygon>;
      liveLen = PC.fmtCm(Math.abs(b[0] - a[0])) + ' × ' + PC.fmtCm(Math.abs(b[1] - a[1])) + ' cm';
    } else if (draft.length && T.kind !== 'measure') {
      const last = draft[draft.length - 1]; let end = cp; const tl = PC.num(typed);
      if (tl) { const dx = cp[0] - last[0], dy = cp[1] - last[1], L = Math.hypot(dx, dy) || 1; end = [last[0] + dx / L * tl, last[1] + dy / L * tl]; }
      const pts = [...draft, end];
      preview = <>
        {T.kind === 'poly' && pts.length > 2 && <polygon points={ptsStr(pts)} fill={pal.preview} fillOpacity=".1" stroke="none"></polygon>}
        {T.kind === 'dim' ? renderDimension(draft[0], end, 60, { k, print: false }, pal.preview) : <polyline points={ptsStr(pts)} fill="none" stroke={pal.preview} strokeWidth="1.5" strokeDasharray="5 3" vectorEffect={ns}></polyline>}
        {draft.map((p, i) => <rect key={i} x={p[0] - 3 / k} y={p[1] - 3 / k} width={6 / k} height={6 / k} fill={i === 0 && T.kind === 'poly' ? pal.preview : pal.handle} stroke={pal.handleStroke} strokeWidth="1" vectorEffect={ns}></rect>)}
      </>;
      const ang = Math.round(((Math.atan2(end[1] - last[1], end[0] - last[0]) * -180 / Math.PI) + 360) % 360);
      liveLen = PC.fmtCm(PC.dist(last, end)) + ' cm · ' + ang + '°';
    }
  }
  // measuring tape: live while drawing, kept on screen when finished, never added to the plan
  let measureEl = null, measureBox = null;
  if (tool === 'measure') {
    const mt = PC.t;
    let mPts = null, mClosed = false, live = false;
    if (draft.length) {
      live = true; mPts = draft;
      if (cp) { const last = draft[draft.length - 1]; let end = cp; const tl = PC.num(typed);
        if (tl) { const dx = cp[0] - last[0], dy = cp[1] - last[1], L = Math.hypot(dx, dy) || 1; end = [last[0] + dx / L * tl, last[1] + dy / L * tl]; }
        if (draft.length >= 3 && PC.dist(end, draft[0]) < 12 / k) mClosed = true; else mPts = [...draft, end];
        const ang = Math.round(((Math.atan2(end[1] - last[1], end[0] - last[0]) * -180 / Math.PI) + 360) % 360);
        const tot = PC.perimeter(mClosed ? draft : mPts, mClosed);
        liveLen = PC.fmtCm(PC.dist(last, end)) + ' cm · ' + ang + '°' + (mPts.length > 2 || mClosed ? ' · ' + mt('total', 'totalt') + ' ' + PC.fmtM(tot) : ''); }
    } else if (measured) { mPts = measured.pts; mClosed = measured.closed; }
    if (mPts && mPts.length) {
      const col = pal.accent, n = mPts.length, segs = [];
      for (let i = 0; i < n - (mClosed ? 0 : 1); i++) segs.push([mPts[i], mPts[(i + 1) % n]]);
      const total = PC.perimeter(mPts, mClosed), area = mClosed && n >= 3 ? PC.area(mPts) : 0;
      measureEl = <g style={{ pointerEvents: 'none' }}>
        {mClosed && <polygon points={ptsStr(mPts)} fill={col} fillOpacity=".1" stroke="none"></polygon>}
        {segs.map(([a, b], i) => <line key={'s' + i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={col} strokeWidth="2" strokeDasharray="7 4" vectorEffect={ns}></line>)}
        {segs.map(([a, b], i) => { const L = PC.dist(a, b); if (L * k < 44) return null;
          const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], nn = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L], o = 13 / k, x = m[0] + nn[0] * o, y = m[1] + nn[1] * o;
          let ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang <= -90) ang += 180;
          return <text key={'t' + i} x={x} y={y} fontSize={fsPx(11)} fill={col} fontWeight="600" textAnchor="middle" dominantBaseline="middle" transform={`rotate(${ang} ${x} ${y})`} stroke={pal.bg} strokeWidth={fsPx(3)} paintOrder="stroke" style={{ fontFamily: 'var(--font-mono)' }}>{PC.fmtCm(L)}</text>; })}
        {mPts.map((p, i) => <circle key={'p' + i} cx={p[0]} cy={p[1]} r={3.5 / k} fill={i === 0 && live && n >= 3 ? pal.preview : col} stroke={pal.bg} strokeWidth="1" vectorEffect={ns}></circle>)}
        {area > 0 && (() => { const c = PC.centroid(mPts); return <text x={c[0]} y={c[1]} fontSize={fsPx(12)} fill={col} fontWeight="600" textAnchor="middle" dominantBaseline="middle" stroke={pal.bg} strokeWidth={fsPx(3)} paintOrder="stroke" style={{ fontFamily: 'var(--font-mono)' }}>{PC.fmtM2(area)}</text>; })()}
      </g>;
      if (n >= 2) {
        const row = (l, v) => <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}><span style={{ color: 'var(--muted)' }}>{l}</span><span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{v}</span></div>;
        measureBox = <div role="status" aria-live="polite" onPointerDown={e => e.stopPropagation()} style={{ position: 'absolute', left: 12, top: 12, minWidth: 200, padding: '10px 12px', background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 6, boxShadow: '0 6px 18px rgba(0,0,0,.22)', display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12 }}>
          <strong style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}><PIcon name="Measure" size={14} />{live ? mt('Measuring', 'Måler') : mt('Measurement', 'Måling')}</strong>
          {row(segs.length > 1 || mClosed ? mt('Total length', 'Total lengde') : mt('Distance', 'Avstand'), PC.fmtM(total))}
          {segs.length > 1 && row(mt('Segments', 'Strekk'), segs.length)}
          {area > 0 && row(mt('Area', 'Areal'), PC.fmtM2(area))}
          {!live && <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
            {segs.length === 1 && !mClosed && <PCA.Button size="sm" icon="Ruler" onClick={() => { const [a, b] = mPts; setMeasured(null); onCreate('dimension', [a, b], { offset: 60 }); }}>{mt('Keep as dimension', 'Behold som mål')}</PCA.Button>}
            <PCA.Button size="sm" variant="ghost" icon="X" onClick={() => setMeasured(null)}>{mt('Clear', 'Fjern')}</PCA.Button>
          </div>}
        </div>;
      }
    }
  }
  if (tool === 'calibrate' && draft.length && cp) preview = <line x1={draft[0][0]} y1={draft[0][1]} x2={cp[0]} y2={cp[1]} stroke={pal.boundary} strokeWidth="2" vectorEffect={ns}></line>;

  const t = PC.t, nm = PC.lang === 'no' ? (T.no || '').toLowerCase() : (T.en || '').toLowerCase();
  let caption;
  const selClosed = sel1 && PC.TYPES[sel1.type].closed, selShape = sel1 && sel1.pts && sel1.pts.length > 1 && sel1.type !== 'dimension' && sel1.type !== 'roof';
  if (tool === 'select') caption = sel1 && editId === sel1.id ? t('Editing corners. White handles move a corner, green handles add one. Alt-click a corner to remove it. Escape or clicking away finishes.', 'Redigerer hjørner. Hvite håndtak flytter et hjørne, grønne legger til et. Alt-klikk et hjørne for å fjerne det. Escape eller klikk utenfor avslutter.')
    : selShape && selClosed && PC.isOrtho(sel1) ? t('Drag a green wall bar to push that wall in or out. Double-click a bar to split the wall in two, then drag the round split point along the wall or push one half to make a step. Dragging a corner keeps all corners square.', 'Dra en grønn veggstrek for å skyve veggen inn eller ut. Dobbeltklikk en strek for å dele veggen i to, og dra så det runde delepunktet langs veggen eller skyv den ene halvdelen for å lage et trinn. Når du drar et hjørne, forblir alle hjørner rette.')
    : selShape && selClosed ? t('Drag a handle to resize. Shift keeps proportions. Double-click the shape to edit individual corners.', 'Dra et håndtak for å endre størrelse. Shift beholder proporsjonene. Dobbeltklikk formen for å redigere enkelthjørner.')
    : selShape ? t('Drag a white handle to move a point. Double-click the line to add or remove points.', 'Dra et hvitt håndtak for å flytte et punkt. Dobbeltklikk linjen for å legge til eller fjerne punkter.')
    : sel1 && sel1.type === 'tree' ? t('Drag the handle on the crown edge to change its diameter. Drag the tree to move it.', 'Dra håndtaket på kronekanten for å endre diameteren. Dra treet for å flytte det.')
    : sel1 && sel1.type === 'roof' ? t('Drag a green bar to set how far the roof reaches past that wall. Drag the round handle to move the ridge.', 'Dra en grønn strek for å angi hvor langt taket går ut forbi veggen. Dra det runde håndtaket for å flytte mønet.')
    : sel1 && sel1.type === 'lease' ? t('Drag the handle on the circle to change the radius, or set the area in Properties. Drag the centre point or the circle line to move it.', 'Dra håndtaket på sirkelen for å endre radius, eller angi arealet i Egenskaper. Dra midtpunktet eller sirkellinjen for å flytte den.')
    : selected.length ? t('Drag to move the selection. Delete removes it. Ctrl+D duplicates.', 'Dra for å flytte utvalget. Delete fjerner det. Ctrl+D dupliserer.')
    : t('Click to select. Shift-click adds to the selection. Scroll to zoom. Pan with the arrow keys, or drag with Space or the middle mouse button.', 'Klikk for å velge. Shift-klikk legger til. Rull for å zoome. Panorer med piltastene, eller dra med mellomrom eller midtre museknapp.');
  else if (tool === 'pan') caption = t('Drag or use the arrow keys to pan. Scroll to zoom.', 'Dra eller bruk piltastene for å panorere. Rull for å zoome.');
  else if (tool === 'calibrate') caption = draft.length ? t('Click the second point. You enter the real distance next.', 'Klikk det andre punktet. Du skriver inn den faktiske avstanden etterpå.') : t('Click two points on the background image with a known distance between them.', 'Klikk to punkter i bakgrunnsbildet med kjent avstand mellom seg.');
  else if (tool === 'bgmove') caption = t('Drag to move the background image. Escape returns to select.', 'Dra for å flytte bakgrunnsbildet. Escape går tilbake til velg.');
  else if (T.kind === 'opening') caption = t(`Click a building wall or interior wall to place a ${nm}. Drag it along the wall afterwards.`, `Klikk på en yttervegg eller innervegg for å plassere ${PC.lang === 'no' && tool === 'window' ? 'et' : 'en'} ${nm}. Dra den langs veggen etterpå.`);
  else if (T.kind === 'point') caption = tool === 'tub' ? t('Click to place the hot tub (its centre). Then drag the round handle to turn the stove around it; set sizes in Properties.', 'Klikk for å plassere badestampen (midten). Dra så det runde håndtaket for å flytte ovnen rundt; mål settes i Egenskaper.') : tool === 'stove' ? t('Click to place the sauna stove (its centre). Set size, power and safety distance in Properties, and drag it into place.', 'Klikk for å plassere badstuovnen (midten). Angi størrelse, effekt og sikkerhetsavstand i Egenskaper, og dra den på plass.') : tool === 'lease' ? t('Click the ground point of the leased plot. A 1000 m² circle is drawn around it; change the area or radius in Properties.', 'Klikk punktet i terrenget for festetomten. En sirkel på 1000 m² tegnes rundt det; endre areal eller radius i Egenskaper.') : tool === 'tree' ? t('Click to place a tree or shrub. Change kind and crown size in Properties.', 'Klikk for å plassere et tre eller en busk. Endre type og kronediameter i Egenskaper.') : t('Click to place text.', 'Klikk for å plassere tekst.');
  else if (T.kind === 'measure') caption = draft.length ? t('Click the next point, or type a length in cm and press Enter. Click the first point to close and get the area. Double-click or Escape finishes. Shift keeps 15° steps.', 'Klikk neste punkt, eller skriv en lengde i cm og trykk Enter. Klikk første punkt for å lukke og få arealet. Dobbeltklikk eller Escape avslutter. Shift gir 15° trinn.')
    : measured ? t('Click to start a new measurement. Escape clears it. Nothing is added to the plan.', 'Klikk for å starte en ny måling. Escape fjerner den. Ingenting legges til i planen.')
    : t('Click the first point to measure from. Measurements snap to corners and are not saved in the plan.', 'Klikk punktet du vil måle fra. Målingen fester seg til hjørner og lagres ikke i planen.');
  else if (T.kind === 'dim') caption = draft.length ? t('Click the end point, or type a length in cm and press Enter.', 'Klikk sluttpunktet, eller skriv en lengde i cm og trykk Enter.') : t('Click the start point of the measurement.', 'Klikk startpunktet for målet.');
  else if (T.kind === 'poly' && drawMode === 'fill' && tool === 'roof') caption = fillMsg || t('Click a building to put a roof on it (50 cm past the walls). Then set type, pitch, ridge and overhangs in Properties, or drag the green bars.', 'Klikk en bygning for å legge tak på den (50 cm utenfor veggene). Angi så type, takvinkel, møne og utstikk i Egenskaper, eller dra de grønne strekene.');
  else if (T.kind === 'poly' && drawMode === 'fill') caption = fillMsg || t('Click inside a space enclosed by walls, and a room is made that fits it exactly. Use Rectangle or Polygon to draw one by hand.', 'Klikk inne i et område omsluttet av vegger, så lages et rom som passer nøyaktig. Bruk Rektangel eller Polygon for å tegne selv.');
  else if (T.kind === 'poly' && drawMode === 'rect') caption = draft.length ? t('Click the opposite corner, or type width x depth in cm (400x300) and press Enter.', 'Klikk motsatt hjørne, eller skriv bredde x dybde i cm (400x300) og trykk Enter.') : t('Click the first corner of the rectangle.', 'Klikk første hjørne av rektangelet.');
  else if (T.kind === 'poly') caption = draft.length ? t('Click the next corner, or type a length in cm and press Enter. Click the first corner or double-click to close. Shift keeps 15° steps.', 'Klikk neste hjørne, eller skriv en lengde i cm og trykk Enter. Klikk første hjørne eller dobbeltklikk for å lukke. Shift gir 15° trinn.') : t('Click the first corner.', 'Klikk første hjørne.');
  else if (T.kind === 'line') caption = draft.length ? t('Click the next point, or type a length in cm and press Enter. Double-click or Escape finishes. Shift keeps 15° steps.', 'Klikk neste punkt, eller skriv en lengde i cm og trykk Enter. Dobbeltklikk eller Escape avslutter. Shift gir 15° trinn.') : t('Click the start point.', 'Klikk startpunktet.');
  if (tool === 'wall' && view === 'floor') caption += t(' Blue numbers show the clear space to the nearest wall faces, so you can place the wall where the room should end.', ' Blå tall viser fri plass til nærmeste veggflater, så du kan plassere veggen der rommet skal slutte.');
  if (ortho && draft.length && (T.kind === 'line' || T.kind === 'measure' || (T.kind === 'poly' && drawMode === 'poly'))) caption += t(' Right angles are on: points go straight across or up and down, and line up with other corners.', ' Rette vinkler er på: punktene går rett bortover eller opp og ned, og retter seg etter andre hjørner.');

  const cursorCss = spaceDown || tool === 'pan' ? (drag.current && drag.current.mode === 'pan' ? 'grabbing' : 'grab') : tool === 'bgmove' ? 'move' : tool === 'select' ? 'default' : 'crosshair';
  const scr = p => [p[0] * k + vt.x, p[1] * k + vt.y];
  const scaleRatio = Math.round(10 / (k * .2646));
  const ctlBtn = { width: 28, height: 28, display: 'grid', placeItems: 'center', background: 'var(--overlay-control-button)', border: '1px solid var(--overlay-control-border)', color: 'var(--overlay-caption-text)', borderRadius: 3, cursor: 'pointer', padding: 0 };

  return <div ref={wrap} style={{ position: 'absolute', inset: 0, background: pal.bg, overflow: 'hidden', userSelect: 'none', WebkitUserSelect: 'none' }}>
    <svg ref={svgRef} width={size.w} height={size.h} style={{ display: 'block', cursor: cursorCss, touchAction: 'none' }} onPointerDown={onDown} onPointerMove={onMove} onDoubleClick={onDbl} onPointerLeave={() => setCur(null)} onContextMenu={e => e.preventDefault()}>
      <g transform={`translate(${vt.x} ${vt.y}) scale(${k})`}>
        <path d={gp.minor} stroke={pal.grid1} strokeWidth="1" vectorEffect={ns} style={{ pointerEvents: 'none' }}></path>
        <path d={gp.major} stroke={pal.grid2} strokeWidth="1" vectorEffect={ns} style={{ pointerEvents: 'none' }}></path>
        {content}
        <g style={{ pointerEvents: 'none' }}>{selOverlay}{edgeLabels}</g>
        {handles}
        <g style={{ pointerEvents: 'none' }}>{preview}</g>
        {clearEl}
        {measureEl}
        {cp && tool !== 'select' && tool !== 'pan' && <g style={{ pointerEvents: 'none' }}>
          {cur.kind === 'edge' ? <path d={`M${cp[0]} ${cp[1] - 6 / k}L${cp[0] + 6 / k} ${cp[1]}L${cp[0]} ${cp[1] + 6 / k}L${cp[0] - 6 / k} ${cp[1]}Z`} fill="none" stroke={pal.sel} strokeWidth="1.5" vectorEffect={ns}></path>
            : cur.kind === 'vertex' ? <rect x={cp[0] - 6 / k} y={cp[1] - 6 / k} width={12 / k} height={12 / k} fill="none" stroke={pal.sel} strokeWidth="1.5" vectorEffect={ns}></rect>
            : <path d={`M${cp[0] - 8 / k} ${cp[1]}H${cp[0] + 8 / k}M${cp[0]} ${cp[1] - 8 / k}V${cp[1] + 8 / k}`} stroke={pal.ink} strokeOpacity=".7" strokeWidth="1" vectorEffect={ns}></path>}
        </g>}
      </g>
    </svg>
    {cp && (liveLen || typed) && <div style={{ position: 'absolute', left: scr(cp)[0] + 16, top: scr(cp)[1] + 14, pointerEvents: 'none', display: 'flex', flexDirection: 'column', gap: 3 }}>
      {liveLen && <span style={{ font: '500 11px var(--font-mono)', color: 'var(--overlay-caption-text)', background: 'var(--overlay-caption-bg)', border: '1px solid var(--overlay-caption-border)', borderRadius: 3, padding: '2px 6px', whiteSpace: 'nowrap' }}>{liveLen}</span>}
      {typed && <span style={{ font: '500 12px var(--font-mono)', color: 'var(--accent)', background: 'var(--bg)', border: '1px solid var(--accent)', borderRadius: 3, padding: '3px 7px', whiteSpace: 'nowrap' }}>{typed}<span style={{ color: 'var(--muted)' }}> cm ↵</span></span>}
    </div>}
    {measureBox}
    <PCA.MapCaption sub={T.kind && T.kind !== 'point' && T.kind !== 'opening' && tool !== 'select' ? t('Snap', 'Fest') + ': ' + (snap ? t('grid ', 'rutenett ') + grid + ' cm · ' : '') + t('corners', 'hjørner') : null}>{caption}</PCA.MapCaption>
    <div style={{ position: 'absolute', right: 14, bottom: 14, display: 'flex', alignItems: 'center', gap: 6, padding: 4, background: 'var(--overlay-control-bg)', borderRadius: 4 }}>
      <span style={{ font: '500 10px var(--font-mono)', color: 'var(--overlay-caption-text)', padding: '0 6px', minWidth: 54, textAlign: 'center' }} title={t('Approximate screen scale', 'Omtrentlig skjermmålestokk')}>1:{scaleRatio.toLocaleString()}</span>
      <button type="button" style={ctlBtn} aria-label={t('Zoom out', 'Zoom ut')} onClick={() => setVt({ k: k / 1.3, x: size.w / 2 - (size.w / 2 - vt.x) / 1.3, y: size.h / 2 - (size.h / 2 - vt.y) / 1.3 })}><PCA.Icon name="Minus" size={14} /></button>
      <button type="button" style={ctlBtn} aria-label={t('Zoom in', 'Zoom inn')} onClick={() => setVt({ k: k * 1.3, x: size.w / 2 - (size.w / 2 - vt.x) * 1.3, y: size.h / 2 - (size.h / 2 - vt.y) * 1.3 })}><PCA.Icon name="Plus" size={14} /></button>
      <button type="button" style={ctlBtn} aria-label={t('Fit drawing', 'Tilpass tegning')} title={t('Fit drawing', 'Tilpass tegning')} onClick={() => fitTo(allBBox())}><PCA.Icon name="Maximize2" size={14} /></button>
    </div>
    <button type="button" aria-expanded={northOpen} aria-label={t('North arrow: set north or rotate the drawing', 'Nordpil: sett nord eller roter tegningen')} title={t('North arrow. Click to set where north is, or to rotate the drawing.', 'Nordpil. Klikk for å sette hvor nord er, eller rotere tegningen.')}
      onClick={() => setNorthOpen(o => !o)}
      style={{ position: 'absolute', right: 10, top: 8, width: 44, height: 50, display: 'grid', placeItems: 'center', padding: 0, cursor: 'pointer', color: northOpen || (northProps && northProps.north) ? pal.accent : pal.muted, background: northOpen ? 'var(--overlay-control-bg)' : 'transparent', border: '1px solid ' + (northOpen ? 'var(--overlay-control-border)' : 'transparent'), borderRadius: 4 }}>
      <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, transform: `rotate(${(northProps && northProps.north) || 0}deg)` }}>
        <span style={{ font: '600 10px var(--font-ui)', letterSpacing: 1 }}>N</span>
        <svg width="14" height="18" viewBox="0 0 14 18" aria-hidden="true"><path d="M7 0L14 18L7 13L0 18Z" fill="currentColor"></path></svg>
      </span>
    </button>
    {northOpen && northProps && <div role="dialog" aria-label={t('North and orientation', 'Nord og retning')} onPointerDown={e => e.stopPropagation()}
      style={{ position: 'absolute', right: 10, top: 62, width: 250, padding: 12, background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 6, boxShadow: '0 8px 24px rgba(0,0,0,.28)', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <strong style={{ fontWeight: 600 }}>{t('North and orientation', 'Nord og retning')}</strong>
        <PCA.IconButton icon="X" label={t('Close', 'Lukk')} onClick={() => setNorthOpen(false)} />
      </div>
      <NorthControls {...northProps} />
    </div>}
  </div>;
}

