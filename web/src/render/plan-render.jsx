import React from 'react';
import PLAN from '../model/plan-model.js';
import DS from '../ui/workbench.js';
// Shared plan renderer: used by the live canvas and the print sheet.
const PR = PLAN;

export const PLAN_ICONS = {
  House: [['path', { d: 'M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8' }], ['path', { d: 'M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' }]],
  BrickWall: [['rect', { width: 18, height: 18, x: 3, y: 3, rx: 2 }], ['path', { d: 'M12 9v6' }], ['path', { d: 'M16 15v6' }], ['path', { d: 'M16 3v6' }], ['path', { d: 'M3 15h18' }], ['path', { d: 'M3 9h18' }], ['path', { d: 'M8 15v6' }], ['path', { d: 'M8 3v6' }]],
  DoorOpen: [['path', { d: 'M13 4h3a2 2 0 0 1 2 2v14' }], ['path', { d: 'M2 20h3' }], ['path', { d: 'M13 20h9' }], ['path', { d: 'M10 12v.01' }], ['path', { d: 'M13 4.562v16.157a1 1 0 0 1-1.242.97L5 20V5.562a2 2 0 0 1 1.515-1.94l4-1A2 2 0 0 1 13 4.561Z' }]],
  Fence: [['path', { d: 'M4 3 2 5v15c0 .6.4 1 1 1h2c.6 0 1-.4 1-1V5Z' }], ['path', { d: 'M6 8h4' }], ['path', { d: 'M6 18h4' }], ['path', { d: 'm12 3-2 2v15c0 .6.4 1 1 1h2c.6 0 1-.4 1-1V5Z' }], ['path', { d: 'M14 8h4' }], ['path', { d: 'M14 18h4' }], ['path', { d: 'm20 3-2 2v15c0 .6.4 1 1 1h2c.6 0 1-.4 1-1V5Z' }]],
  TreeDeciduous: [['path', { d: 'M8 19a4 4 0 0 1-2.24-7.32A3.5 3.5 0 0 1 9 6.03V6a3 3 0 1 1 6 0v.04a3.5 3.5 0 0 1 3.24 5.65A4 4 0 0 1 16 19Z' }], ['path', { d: 'M12 19v3' }]],
  Measure: [['path', { d: 'M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z' }], ['path', { d: 'm14.5 12.5 2-2' }], ['path', { d: 'm11.5 9.5 2-2' }], ['path', { d: 'm8.5 6.5 2-2' }], ['path', { d: 'm17.5 15.5 2-2' }]],
  Bench: [['path', { d: 'M3 9h18v4H3z' }], ['path', { d: 'M5 13v6' }], ['path', { d: 'M19 13v6' }], ['path', { d: 'M7 9v4' }], ['path', { d: 'M12 9v4' }], ['path', { d: 'M17 9v4' }]],
  Flame: [['path', { d: 'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z' }]],
  Roof: [['path', { d: 'M2 13 12 4l10 9' }], ['path', { d: 'M5 11v9h14v-9' }]],
  Tub: [['ellipse', { cx: 9, cy: 9, rx: 7, ry: 2.5 }], ['path', { d: 'M2 9v8c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V9' }], ['path', { d: 'M18 12h4v8h-4z' }], ['path', { d: 'M20 12V4' }], ['path', { d: 'M16 15h2' }]],
  CircleDot: [['circle', { cx: 12, cy: 12, r: 10 }], ['circle', { cx: 12, cy: 12, r: 1 }]],
  Sprout: [['path', { d: 'M7 20h10' }], ['path', { d: 'M10 20c5.5-2.5.8-6.4 3-10' }], ['path', { d: 'M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z' }], ['path', { d: 'M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z' }]],
};
export function PIcon({ name, size = 16, style }) {
  const nodes = PLAN_ICONS[name];
  if (!nodes) return <DS.Icon name={name} size={size} style={style} />;
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, display: 'block', ...style }}>
    {nodes.map(([tag, a], i) => React.createElement(tag, { key: i, ...a }))}
  </svg>;
}

export const PLAN_PAL = {
  dark: { bg: '#222a35', grid1: 'rgba(152,165,182,.07)', grid2: 'rgba(152,165,182,.17)', ink: '#e1e7ef', muted: '#98a5b6', accent: '#72b6eb', sel: '#f3c66c', boundary: '#ffc96b', bld: '#3d4757', roomFill: 'rgba(225,231,239,.035)', tree: '#7fd9c5', hedge: '#86d39f', fence: '#edb7ea', retaining: '#a6adb8', handle: '#eff5ff', handleStroke: '#242b35', preview: '#9ce9b4', hot: '#f4a261',
    mat: { deck: '#d8b27c', slabs: '#a9b8c9', cobble: '#b9b0d0', lawn: '#8fd6a0', gravel: '#cfc5b0', bed: '#c0916c', asphalt: '#7a8492' } },
  light: { bg: '#f7f8fa', grid1: 'rgba(39,53,72,.05)', grid2: 'rgba(39,53,72,.12)', ink: '#273548', muted: '#5f6f83', accent: '#2367a4', sel: '#c98300', boundary: '#c57a00', bld: '#d6dce5', roomFill: 'rgba(39,53,72,.025)', tree: '#2c8f7b', hedge: '#4c9a66', fence: '#a8519f', retaining: '#7b8492', handle: '#ffffff', handleStroke: '#273548', preview: '#2f9a55', hot: '#c2551d',
    mat: { deck: '#b98848', slabs: '#7f92a8', cobble: '#8b80a8', lawn: '#62b175', gravel: '#a5987d', bed: '#94673f', asphalt: '#5b6470' } },
};
PLAN_PAL.print = { ...PLAN_PAL.light, bg: '#ffffff', ink: '#111418', muted: '#4a5360', accent: '#1f4f80', bld: '#dfe3e8', roomFill: 'none' };

// roof coverings in the roof plan: a base colour and a repeating pattern in cm, rows running along the ridge
export const ROOF_COVER = {
  shingle: { c: '#6f7682', w: 34, h: 34, d: 'M0 0H34M0 17H34M0 0V17M17 17V34' },
  tile: { c: '#b4583f', w: 30, h: 22, d: 'M0 0A7.5 7.5 0 0 0 15 0A7.5 7.5 0 0 0 30 0M0 11H30' },
  turf: { c: '#5f8f4e', w: 26, h: 26, d: 'M4 10l2.5-6 2.5 6M17 22l2.5-6 2.5 6' },
  steel: { c: '#7f8c9a', w: 20, h: 40, d: 'M0 0V40', across: true },
  felt: { c: '#4d535c', w: 100, h: 100, d: 'M0 0H100' },
  slate: { c: '#58616f', w: 30, h: 30, d: 'M15 0L30 15L15 30L0 15Z' },
};
export const PLAN_ORDER = ['surface', 'lease', 'boundary', 'building', 'room', 'bench', 'stove', 'wall', 'door', 'window', 'fence', 'tub', 'tree', 'roof', 'dimension', 'label'];

export function planVisibility(it, view, layers) {
  const T = PR.TYPES[it.type];
  if (layers && layers[T.group] === false) return 'hidden';
  if (T.roof) return view === 'roof' ? 'on' : view === 'site' ? 'dim' : 'hidden';
  if (view === 'roof') return T.floorOnly ? 'hidden' : 'dim';
  if (view === 'site' && T.floorOnly) return 'hidden';
  if (view === 'floor' && T.outdoor) return 'dim';
  return 'on';
}

export const ptsStr = pts => pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');

export function PlanDefs({ pid, pal, items, k, print }) {
  const pw = print ? 1.4 : Math.min(3, 1 / k);
  const m = pal.mat;
  return <defs>
    <pattern id={pid + '-slabs'} width="40" height="40" patternUnits="userSpaceOnUse"><path d="M0 0H40M0 0V40" stroke={m.slabs} strokeWidth={pw} strokeOpacity=".55" fill="none"></path></pattern>
    <pattern id={pid + '-cobble'} width="20" height="20" patternUnits="userSpaceOnUse"><path d="M0 0H20M0 10H20M0 0V10M10 10V20" stroke={m.cobble} strokeWidth={pw} strokeOpacity=".5" fill="none"></path></pattern>
    <pattern id={pid + '-gravel'} width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="3" cy="4" r="1.4" fill={m.gravel} fillOpacity=".6"></circle><circle cx="10" cy="10" r="1.1" fill={m.gravel} fillOpacity=".6"></circle></pattern>
    <pattern id={pid + '-bed'} width="25" height="25" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V25" stroke={m.bed} strokeWidth={pw} strokeOpacity=".45"></path></pattern>
    <filter id={pid + '-gray'} colorInterpolationFilters="sRGB"><feColorMatrix type="saturate" values="0"></feColorMatrix><feComponentTransfer><feFuncR type="linear" slope=".55" intercept=".42"></feFuncR><feFuncG type="linear" slope=".55" intercept=".42"></feFuncG><feFuncB type="linear" slope=".55" intercept=".42"></feFuncB></feComponentTransfer></filter>
    <pattern id={pid + '-hatch'} width="30" height="30" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V30" stroke={pal.accent} strokeWidth={pw * 1.2} strokeOpacity=".6"></path></pattern>
    {items.filter(i => i.type === 'bench' && i.pts && i.pts.length > 1).map(i => { let best = 0, ang = 0; i.pts.forEach((a, j) => { const b = i.pts[(j + 1) % i.pts.length], L = PR.dist(a, b); if (L > best) { best = L; ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; } });
      return <pattern key={'b' + i.id} id={pid + '-bench-' + i.id} width="10" height="10" patternUnits="userSpaceOnUse" patternTransform={'rotate(' + ang + ')'}><path d="M0 0H10" stroke={m.deck} strokeWidth={pw * 1.3} strokeOpacity=".9"></path></pattern>; })}
    {items.filter(i => i.type === 'roof').map(i => { const cv = ROOF_COVER[i.covering || 'shingle'] || ROOF_COVER.shingle, g = PR.roofGeom(i, items); if (!g) return null;
      // rows run along the ridge (mono: across the fall); steel ribs run down the slope
      let rot = g.type === 'mono' ? (g.fall[0] ? 90 : 0) : g.axis === 'y' ? 90 : 0; if (cv.across) rot += 90;
      return <pattern key={'r' + i.id} id={pid + '-roof-' + i.id} width={cv.w} height={cv.h} patternUnits="userSpaceOnUse" patternTransform={'rotate(' + rot + ')'}><path d={cv.d} stroke="#000" strokeOpacity=".35" strokeWidth={pw * 1.2} fill="none"></path></pattern>; })}
    {items.filter(i => i.type === 'surface' && i.material === 'deck').map(i => <pattern key={i.id} id={pid + '-deck-' + i.id} width="15" height="15" patternUnits="userSpaceOnUse" patternTransform={'rotate(' + (i.angle || 0) + ')'}><path d="M0 0H15" stroke={m.deck} strokeWidth={pw} strokeOpacity=".6"></path></pattern>)}
  </defs>;
}

export function PlanText({ x, y, size, fill, children, weight, rotate, anchor = 'middle', opacity }) {
  return <text x={x} y={y} fontSize={size} fill={fill} fontWeight={weight || 400} textAnchor={anchor} dominantBaseline="middle" fillOpacity={opacity} transform={rotate ? `rotate(${rotate} ${x} ${y})` : undefined}
    style={{ fontFamily: 'var(--font-ui), "Segoe UI", "Open Sans", sans-serif', pointerEvents: 'none', userSelect: 'none' }}>{children}</text>;
}

export function renderPlanItem(it, ctx) {
  const { pal, k, print, view, pid, items } = ctx;
  const fs = w => (print ? w : Math.max(w, 10.5 / k));
  const ns = 'non-scaling-stroke';
  const T = PR.TYPES[it.type];
  switch (it.type) {
    case 'surface': {
      const c = pal.mat[it.material] || pal.muted, ctr = PR.centroid(it.pts), bb = PR.bbox(it.pts);
      const pat = ctx.detail && ({ deck: 'deck-' + it.id, slabs: 'slabs', cobble: 'cobble', gravel: 'gravel', bed: 'bed' })[it.material];
      const showLbl = print || (bb[2] - bb[0]) * k > 70, planned = it.material === 'deck' && it.status === 'planned';
      return <>
        <polygon points={ptsStr(it.pts)} fill={c} fillOpacity={print ? .16 : .2} stroke={planned ? pal.accent : c} strokeOpacity={planned ? 1 : .85} strokeWidth={planned ? 1.75 : 1.25} strokeDasharray={planned ? '8 4' : undefined} vectorEffect={ns}></polygon>
        {pat && <polygon points={ptsStr(it.pts)} fill={`url(#${pid}-${pat})`} stroke="none"></polygon>}
        {planned && <polygon points={ptsStr(it.pts)} fill={`url(#${pid}-hatch)`} stroke="none" opacity=".7"></polygon>}
        {showLbl && <><PlanText x={ctr[0]} y={ctr[1] - fs(14)} size={fs(22)} fill={pal.ink} weight={600} opacity={.85}>{(it.name || PR.lbl(PR.MATERIALS[it.material])) + (planned ? PR.t(' (planned)', ' (planlagt)') : '')}</PlanText>
          <PlanText x={ctr[0]} y={ctr[1] + fs(14)} size={fs(19)} fill={pal.muted}>{PR.fmtM2(PR.area(it.pts))}</PlanText></>}
      </>;
    }
    case 'boundary': {
      const a = it.pts[0], b = it.pts[1] || a, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ctr = PR.centroid(it.pts);
      const d = PR.dist(m, ctr) || 1, lp = [m[0] + (ctr[0] - m[0]) / d * fs(40), m[1] + (ctr[1] - m[1]) / d * fs(40)];
      return <>
        <polygon points={ptsStr(it.pts)} fill="none" stroke={pal.boundary} strokeWidth="2" strokeDasharray="10 4 2 4" vectorEffect={ns}></polygon>
        {it.pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={print ? 8 : 3.5 / k} fill={pal.boundary}></circle>)}
        <PlanText x={lp[0]} y={lp[1]} size={fs(20)} fill={pal.boundary} weight={600}>{[it.name || PR.typeName('boundary'), PR.fmtM2(PR.area(it.pts)), it.propertyId].filter(Boolean).join(' · ')}</PlanText>
      </>;
    }
    case 'lease': {
      const [x, y] = it.pts[0], r = it.radius, m = print ? 14 : Math.max(14, 6 / k), lbl = [it.name || PR.typeName('lease'), PR.fmtM2(PR.circleArea(r)), it.propertyId].filter(Boolean).join(' · ');
      return <>
        <circle cx={x} cy={y} r={r} fill="none" stroke={pal.boundary} strokeWidth="2" strokeDasharray="10 4 2 4" vectorEffect={ns}></circle>
        <circle cx={x} cy={y} r={r} fill="none" stroke="transparent" strokeWidth={print ? 0 : 14 / k}></circle>
        <path d={`M${x} ${y}H${x + r}`} stroke={pal.boundary} strokeOpacity=".55" strokeWidth="1" strokeDasharray="4 3" vectorEffect={ns}></path>
        <PlanText x={x + r / 2} y={y - fs(14)} size={fs(18)} fill={pal.boundary}>{'r ' + PR.fmtM(r)}</PlanText>
        <path d={`M${x - m} ${y}H${x + m}M${x} ${y - m}V${y + m}`} stroke={pal.boundary} strokeWidth="1.5" vectorEffect={ns}></path>
        <circle cx={x} cy={y} r={print ? 6 : 3.5 / k} fill={pal.boundary}></circle>
        <circle cx={x} cy={y} r={m * 1.4} fill="transparent"></circle>
        <PlanText x={x} y={y - r + fs(30)} size={fs(20)} fill={pal.boundary} weight={600}>{lbl}</PlanText>
      </>;
    }
    case 'building': {
      const ctr = PR.centroid(it.pts), planned = it.status === 'planned', col = planned ? pal.accent : pal.ink;
      if (view !== 'floor') return <>
        <polygon points={ptsStr(it.pts)} fill={planned ? pal.accent : pal.bld} fillOpacity={planned ? .14 : 1} stroke={col} strokeWidth="1.75" strokeLinejoin="miter" vectorEffect={ns}></polygon>
        {planned && <polygon points={ptsStr(it.pts)} fill={`url(#${pid}-hatch)`}></polygon>}
        {view === 'site' && <><PlanText x={ctr[0]} y={ctr[1] - fs(16)} size={fs(28)} fill={pal.ink} weight={600}>{it.name}</PlanText>
        <PlanText x={ctr[0]} y={ctr[1] + fs(18)} size={fs(20)} fill={pal.muted}>{'BYA ' + PR.fmtM2(PR.area(it.pts))}</PlanText></>}
      </>;
      return <>
        <polygon points={ptsStr(it.pts)} fill={pal.roomFill} stroke="none"></polygon>
        <polygon points={ptsStr(it.pts)} fill="none" stroke={col} strokeOpacity={planned ? .9 : .95} strokeWidth={it.wall} strokeLinejoin="miter"></polygon>
        {planned && ctx.detail && <polygon points={ptsStr(it.pts)} fill="none" stroke={pal.bg} strokeWidth={Math.max(1, it.wall - (print ? 4 : 3 / k * 2))} strokeLinejoin="miter" strokeOpacity=".55"></polygon>}
      </>;
    }
    case 'room': {
      const ctr = PR.centroid(it.pts);
      return <>
        <polygon points={ptsStr(it.pts)} fill={pal.ink} fillOpacity=".001" stroke={pal.muted} strokeOpacity=".35" strokeWidth="1" strokeDasharray="3 3" vectorEffect={ns}></polygon>
        <PlanText x={ctr[0]} y={ctr[1] - fs(14)} size={fs(24)} fill={pal.ink} weight={600}>{it.name}</PlanText>
        <PlanText x={ctr[0]} y={ctr[1] + fs(15)} size={fs(20)} fill={pal.muted}>{PR.fmtM2(PR.area(it.pts))}</PlanText>
      </>;
    }
    case 'bench': {
      const ctr = PR.centroid(it.pts), bb = PR.bbox(it.pts), small = Math.min(bb[2] - bb[0], bb[3] - bb[1]);
      return <>
        <polygon points={ptsStr(it.pts)} fill={pal.mat.deck} fillOpacity={print ? .18 : .22} stroke={pal.mat.deck} strokeWidth="1.5" vectorEffect={ns}></polygon>
        <polygon points={ptsStr(it.pts)} fill={`url(#${pid}-bench-${it.id})`} stroke="none"></polygon>
        {(print || small * k > 26) && <PlanText x={ctr[0]} y={ctr[1]} size={Math.min(fs(16), small * .4)} fill={pal.ink} weight={600}>{(it.name || PR.typeName('bench')) + (it.height ? ' · h' + PR.fmtCm(it.height) : '')}</PlanText>}
      </>;
    }
    case 'stove': {
      const [x, y] = it.pts[0], w = it.w || 45, d = it.d || 45, s = it.safety || 0, c = pal.hot;
      return <>
        {s > 0 && <rect x={x - w / 2 - s} y={y - d / 2 - s} width={w + 2 * s} height={d + 2 * s} fill="none" stroke={c} strokeWidth="1" strokeDasharray="5 3" strokeOpacity=".8" vectorEffect={ns}></rect>}
        <rect x={x - w / 2} y={y - d / 2} width={w} height={d} rx={Math.min(w, d) * .08} fill={pal.ink} fillOpacity={print ? .12 : .18} stroke={c} strokeWidth="1.75" vectorEffect={ns}></rect>
        <circle cx={x} cy={y} r={Math.min(w, d) * .3} fill="none" stroke={c} strokeWidth="1.25" vectorEffect={ns}></circle>
        <path d={`M${x - Math.min(w, d) * .15} ${y}H${x + Math.min(w, d) * .15}M${x} ${y - Math.min(w, d) * .15}V${y + Math.min(w, d) * .15}`} stroke={c} strokeWidth="1" vectorEffect={ns}></path>
        {(print || Math.max(w, d) * k > 22) && <PlanText x={x} y={y + d / 2 + fs(12)} size={fs(14)} fill={c} weight={600}>{PR.t('Stove', 'Ovn') + (it.power ? ' ' + it.power + ' kW' : '')}</PlanText>}
      </>;
    }
    case 'roof': {
      const g = PR.roofGeom(it, items); if (!g) return null;
      const posts = PR.roofPosts(it, g).flatMap(ps => ps.pts.map((p, j) => <rect key={ps.side + '-' + j} x={p[0] - ps.size / 2} y={p[1] - ps.size / 2} width={ps.size} height={ps.size} fill={pal.ink} stroke={pal.ink} strokeWidth="1" vectorEffect={ns}></rect>));
      if (view !== 'roof') return <><polygon points={ptsStr(g.E)} fill="none" stroke={pal.muted} strokeWidth="1" strokeDasharray="6 4" vectorEffect={ns}></polygon>{posts}</>;
      const c = PR.centroid(g.E), col = pal.ink, ar = (a, b, key, lbl) => { const L = PR.dist(a, b); if (L < 1) return null; const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], hs = Math.min(L * .3, fs(14)), nn = [-u[1], u[0]];
        return <g key={key}><path d={`M${a[0]} ${a[1]}L${b[0]} ${b[1]}M${b[0] - u[0] * hs + nn[0] * hs * .5} ${b[1] - u[1] * hs + nn[1] * hs * .5}L${b[0]} ${b[1]}L${b[0] - u[0] * hs - nn[0] * hs * .5} ${b[1] - u[1] * hs - nn[1] * hs * .5}`} fill="none" stroke={col} strokeOpacity=".75" strokeWidth="1.25" vectorEffect={ns}></path>
          {lbl && <PlanText x={(a[0] + b[0]) / 2 + nn[0] * fs(13)} y={(a[1] + b[1]) / 2 + nn[1] * fs(13)} size={fs(15)} fill={col} weight={500}>{lbl}</PlanText>}</g>; };
      const mk = (q, p2) => (g.pi === 1 ? [q, p2] : [p2, q]), deg = PR.fmtCm(it.pitch || 0) + '°';
      let deco = null;
      if (g.type === 'gable' || g.type === 'hip') { const qm = (g.ridge[0][g.qi] + g.ridge[1][g.qi]) / 2, f1 = g.rp + (g.elo - g.rp) * .7, f2 = g.rp + (g.ehi - g.rp) * .7;
        deco = <>{g.hips.map((h, k) => <line key={'h' + k} x1={h[0][0]} y1={h[0][1]} x2={h[1][0]} y2={h[1][1]} stroke={col} strokeOpacity=".8" strokeWidth="1.25" vectorEffect={ns}></line>)}
          <line x1={g.ridge[0][0]} y1={g.ridge[0][1]} x2={g.ridge[1][0]} y2={g.ridge[1][1]} stroke={col} strokeWidth="2.5" vectorEffect={ns}></line>
          {ar(mk(qm, g.rp + (g.elo - g.rp) * .15), mk(qm, f1), 'a1', deg)}{ar(mk(qm, g.rp + (g.ehi - g.rp) * .15), mk(qm, f2), 'a2', deg)}</>; }
      else if (g.type === 'mono') { const f = g.fall, ext = f[0] ? (g.EB[2] - g.EB[0]) : (g.EB[3] - g.EB[1]), a = [c[0] - f[0] * ext * .3, c[1] - f[1] * ext * .3], b = [c[0] + f[0] * ext * .3, c[1] + f[1] * ext * .3];
        const hiEdge = f[0] ? (f[0] > 0 ? g.EB[0] : g.EB[2]) : (f[1] > 0 ? g.EB[1] : g.EB[3]);
        deco = <>{f[0] ? <line x1={hiEdge} y1={g.EB[1]} x2={hiEdge} y2={g.EB[3]} stroke={col} strokeWidth="3" vectorEffect={ns}></line> : <line x1={g.EB[0]} y1={hiEdge} x2={g.EB[2]} y2={hiEdge} stroke={col} strokeWidth="3" vectorEffect={ns}></line>}{ar(a, b, 'm', deg)}</>; }
      const hh = PR.roofHeights(it, items, g), tl = [PR.lbl(PR.ROOFS[g.type] || PR.ROOFS.gable), PR.lbl(PR.COVERINGS[it.covering || 'shingle'] || PR.COVERINGS.shingle), g.type !== 'flat' ? deg : null, hh ? PR.t('top ', 'topp ') + PR.fmtM(hh.top) : null].filter(Boolean).join(' · ');
      const lp = g.ridge ? [ (g.ridge[0][0] + g.ridge[1][0]) / 2 + (g.pi === 0 ? fs(16) : 0), (g.ridge[0][1] + g.ridge[1][1]) / 2 - (g.pi === 1 ? fs(16) : 0)] : c;
      return <>
        <polygon points={ptsStr(g.base)} fill="none" stroke={pal.muted} strokeOpacity=".7" strokeWidth="1" strokeDasharray="4 3" vectorEffect={ns}></polygon>
        <polygon points={ptsStr(g.E)} fill={(ROOF_COVER[it.covering || 'shingle'] || ROOF_COVER.shingle).c} fillOpacity={print ? .3 : .5} stroke={col} strokeWidth="1.75" strokeLinejoin="miter" vectorEffect={ns}></polygon>
        {ctx.detail && <polygon points={ptsStr(g.E)} fill={`url(#${pid}-roof-${it.id})`} stroke="none"></polygon>}
        {deco}
        <g opacity=".55">{posts}</g>
        <PlanText x={lp[0]} y={lp[1]} size={fs(17)} fill={col} weight={600} rotate={g.pi === 0 ? 90 : 0}>{(it.name ? it.name + ' · ' : '') + tl}</PlanText>
      </>;
    }
    case 'wall':
      return <polyline points={ptsStr(it.pts)} fill="none" stroke={pal.ink} strokeOpacity=".9" strokeWidth={it.thickness} strokeLinejoin="miter" strokeLinecap="square"></polyline>;
    case 'door':
    case 'window': {
      const g = PR.openingGeom(it, items); if (!g) return null;
      const { p, u, n, th } = g, w = it.width, h = w / 2, e = th / 2 + .6;
      const add = (a, v, s) => [a[0] + v[0] * s, a[1] + v[1] * s];
      const c1 = add(add(p, u, -h), n, -e), c2 = add(add(p, u, h), n, -e), c3 = add(add(p, u, h), n, e), c4 = add(add(p, u, -h), n, e);
      const hostCol = g.host.type === 'building' && g.host.status === 'planned' ? pal.accent : pal.ink;
      if (it.type === 'window') {
        const a = add(p, u, -h), b = add(p, u, h);
        return <>
          <polygon points={ptsStr([c1, c2, c3, c4])} fill={pal.bg} stroke={hostCol} strokeWidth="1" vectorEffect={ns}></polygon>
          <line x1={add(a, n, -th / 6)[0]} y1={add(a, n, -th / 6)[1]} x2={add(b, n, -th / 6)[0]} y2={add(b, n, -th / 6)[1]} stroke={hostCol} strokeWidth="1" vectorEffect={ns}></line>
          <line x1={add(a, n, th / 6)[0]} y1={add(a, n, th / 6)[1]} x2={add(b, n, th / 6)[0]} y2={add(b, n, th / 6)[1]} stroke={hostCol} strokeWidth="1" vectorEffect={ns}></line>
        </>;
      }
      const s = it.swing === 'out' ? -1 : 1, sn = [n[0] * s, n[1] * s];
      const hs = it.hinge === 'right' ? 1 : -1;
      const H = add(add(p, u, h * hs), sn, th / 2), J = add(add(p, u, -h * hs), sn, th / 2), L = add(H, sn, w);
      const a1 = [L[0] - H[0], L[1] - H[1]], a2 = [J[0] - H[0], J[1] - H[1]], sweep = a1[0] * a2[1] - a1[1] * a2[0] > 0 ? 1 : 0;
      return <>
        <polygon points={ptsStr([c1, c2, c3, c4])} fill={pal.bg} stroke="none"></polygon>
        <path d={`M${H[0]} ${H[1]}L${L[0]} ${L[1]}`} stroke={hostCol} strokeWidth="1.5" vectorEffect={ns}></path>
        <path d={`M${L[0]} ${L[1]}A${w} ${w} 0 0 ${sweep} ${J[0]} ${J[1]}`} fill="none" stroke={hostCol} strokeOpacity=".55" strokeWidth="1" strokeDasharray="4 3" vectorEffect={ns}></path>
        <polygon points={ptsStr([c1, c2, c3, c4])} fill="transparent" stroke="none"></polygon>
      </>;
    }
    case 'fence': {
      if (it.kind === 'hedge') return <>
        <polyline points={ptsStr(it.pts)} fill="none" stroke={pal.hedge} strokeOpacity=".32" strokeWidth="70" strokeLinecap="round" strokeLinejoin="round"></polyline>
        <polyline points={ptsStr(it.pts)} fill="none" stroke={pal.hedge} strokeWidth="1.25" strokeDasharray="2 5" vectorEffect={ns}></polyline>
      </>;
      if (it.kind === 'retaining') return <polyline points={ptsStr(it.pts)} fill="none" stroke={pal.retaining} strokeWidth="25" strokeLinecap="butt" strokeLinejoin="miter"></polyline>;
      const posts = [], rail = it.kind === 'railing';
      for (let i = 0; i < it.pts.length - 1; i++) { const a = it.pts[i], b = it.pts[i + 1], L = PR.dist(a, b), nP = Math.max(1, Math.round(L / (rail ? 150 : 200))); for (let j = 0; j <= nP; j++) { if (i > 0 && j === 0) continue; posts.push([a[0] + (b[0] - a[0]) * j / nP, a[1] + (b[1] - a[1]) * j / nP]); } }
      const ps = print ? 9 : Math.max(9, 3.5 / k);
      return <>
        {rail && <polyline points={ptsStr(it.pts)} fill="none" stroke={pal.fence} strokeOpacity=".5" strokeWidth="12" strokeLinejoin="miter"></polyline>}
        <polyline points={ptsStr(it.pts)} fill="none" stroke={pal.fence} strokeWidth="2" vectorEffect={ns}></polyline>
        <polyline points={ptsStr(it.pts)} fill="none" stroke="transparent" strokeWidth={14 / k}></polyline>
        {posts.map((q, i) => <rect key={i} x={q[0] - ps / 2} y={q[1] - ps / 2} width={ps} height={ps} fill={pal.fence}></rect>)}
      </>;
    }
    case 'tub': {
      const g = PR.tubGeom(it), [x, y] = g.c, c = pal.ink, hot = pal.hot;
      return <>
        <circle cx={x} cy={y} r={g.R} fill={print ? '#fff' : pal.bg || 'transparent'} fillOpacity={print ? 1 : .001} stroke={c} strokeWidth="1.75" vectorEffect={ns}></circle>
        <circle cx={x} cy={y} r={Math.max(4, g.R - 6)} fill="#5B9BD5" fillOpacity={print ? .22 : .28} stroke={c} strokeWidth="1" vectorEffect={ns}></circle>
        <circle cx={x} cy={y} r={g.R * .62} fill="none" stroke={c} strokeOpacity=".45" strokeWidth="1" strokeDasharray="4 3" vectorEffect={ns}></circle>
        {g.pipes.map(([a, b], i) => <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={c} strokeWidth="2" vectorEffect={ns}></line>)}
        <polygon points={ptsStr(g.stove)} fill={c} fillOpacity={print ? .25 : .35} stroke={hot} strokeWidth="1.5" vectorEffect={ns}></polygon>
        <circle cx={g.chim[0]} cy={g.chim[1]} r={8} fill={hot} stroke={c} strokeWidth="1" vectorEffect={ns}></circle>
        {(print || g.R * k > 18) && <PlanText x={x} y={y + fs(5)} size={fs(13)} fill={c} weight={600}>{PR.t('Hot tub', 'Stamp')}</PlanText>}
      </>;
    }
    case 'tree': {
      const [x, y] = it.pts[0], r = it.crown / 2, c = pal.tree;
      return <>
        <circle cx={x} cy={y} r={r} fill={c} fillOpacity={it.kind === 'shrub' ? .14 : .17} stroke={c} strokeWidth="1.25" strokeDasharray={it.kind === 'shrub' ? '2 3' : undefined} vectorEffect={ns}></circle>
        {it.kind === 'conifer' && <path d={`M${x - r * .7} ${y}H${x + r * .7}M${x} ${y - r * .7}V${y + r * .7}M${x - r * .5} ${y - r * .5}L${x + r * .5} ${y + r * .5}M${x + r * .5} ${y - r * .5}L${x - r * .5} ${y + r * .5}`} stroke={c} strokeOpacity=".6" strokeWidth="1" vectorEffect={ns}></path>}
        {it.kind !== 'shrub' && <circle cx={x} cy={y} r={Math.max(10, r * .07)} fill={c}></circle>}
      </>;
    }
    case 'dimension': return renderDimension(it.pts[0], it.pts[1], it.offset || 0, ctx, pal.muted);
    case 'label':
      return <>
        <PlanText x={it.pts[0][0]} y={it.pts[0][1]} size={print ? it.size : Math.max(it.size, 11 / k)} fill={pal.ink} weight={500}>{it.text}</PlanText>
        <circle cx={it.pts[0][0]} cy={it.pts[0][1]} r={Math.max(it.size, 11 / k) * .9} fill="transparent"></circle>
      </>;
  }
  return null;
}

export function renderDimension(a, b, off, ctx, col) {
  const { k, print } = ctx, fs = w => (print ? w : Math.max(w, 10.5 / k));
  const L = PR.dist(a, b); if (L < .5) return null;
  const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-u[1], u[0]], sg = off < 0 ? -1 : 1;
  const A = [a[0] + n[0] * off, a[1] + n[1] * off], B = [b[0] + n[0] * off, b[1] + n[1] * off];
  const ext = print ? 10 : 6 / k, tk = print ? 10 : 5 / k;
  let ang = Math.atan2(u[1], u[0]) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang <= -90) ang += 180;
  const mid = [(A[0] + B[0]) / 2 + n[0] * sg * fs(16), (A[1] + B[1]) / 2 + n[1] * sg * fs(16)];
  const tick = P => `M${P[0] - (u[0] + n[0]) * tk} ${P[1] - (u[1] + n[1]) * tk}L${P[0] + (u[0] + n[0]) * tk} ${P[1] + (u[1] + n[1]) * tk}`;
  return <>
    <path d={`M${a[0] + n[0] * sg * 4} ${a[1] + n[1] * sg * 4}L${A[0] + n[0] * sg * ext} ${A[1] + n[1] * sg * ext}M${b[0] + n[0] * sg * 4} ${b[1] + n[1] * sg * 4}L${B[0] + n[0] * sg * ext} ${B[1] + n[1] * sg * ext}`} stroke={col} strokeOpacity=".7" strokeWidth="1" vectorEffect="non-scaling-stroke"></path>
    <path d={`M${A[0]} ${A[1]}L${B[0]} ${B[1]}` + tick(A) + tick(B)} stroke={col} strokeWidth="1" vectorEffect="non-scaling-stroke" fill="none"></path>
    <path d={`M${A[0]} ${A[1]}L${B[0]} ${B[1]}`} stroke="transparent" strokeWidth={12 / k}></path>
    <PlanText x={mid[0]} y={mid[1]} size={fs(20)} fill={col} rotate={ang} weight={500}>{PR.fmtCm(L)}</PlanText>
  </>;
}

// planned = new buildings and decks, plus doors and windows in a new building; everything else counts as existing
export function planIsPlanned(it, items) {
  if (it.host) { const h = items.find(x => x.id === it.host); return !!h && planIsPlanned(h, items); }
  return (it.type === 'building' || it.type === 'tub' || (it.type === 'surface' && it.material === 'deck')) && it.status === 'planned';
}
export const PLAN_LENGTH_TYPES = { building: 1, boundary: 1, room: 1, wall: 1, surface: 1, bench: 1 };
// side lengths in cm written along each side, outside the shape
export function renderSideLengths(it, size, col, view) {
  if (!PLAN_LENGTH_TYPES[it.type] || !it.pts || it.pts.length < 2) return null;
  if (it.type === 'surface' && it.material !== 'deck') return null;
  if ((it.type === 'room' || it.type === 'wall' || it.type === 'bench') && view !== 'floor') return null;
  const closed = PR.TYPES[it.type].closed, n = it.pts.length, out = [];
  const off = size * .9 + (it.type === 'building' && view === 'floor' ? it.wall / 2 : 0);
  for (let i = 0; i < n - (closed ? 0 : 1); i++) {
    const a = it.pts[i], b = it.pts[(i + 1) % n], L = PR.dist(a, b); if (L < size * 2.2) continue;
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], nn = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
    let o = off; if (closed && PR.inPoly([m[0] + nn[0] * 2, m[1] + nn[1] * 2], it.pts)) o = -o;
    if (it.type === 'room') o = -o; // rooms: write inside, next to the wall
    let ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang <= -90) ang += 180;
    out.push(<PlanText key={i} x={m[0] + nn[0] * o} y={m[1] + nn[1] * o} size={size} fill={col} rotate={ang} weight={500}>{PR.fmtCm(L)}</PlanText>);
  }
  return out;
}

export function PlanContent({ items, view, layers, pal, k, print, pid, onItemDown, interactive, bg, cursorFor, highlight, lengths, showOpenings }) {
  const ctx = { pal, k, print, view, pid, items, detail: print || k > .12 };
  const sorted = [...items].sort((a, b) => PLAN_ORDER.indexOf(a.type) - PLAN_ORDER.indexOf(b.type));
  const dimmed = it => highlight && highlight !== 'both' && (planIsPlanned(it, items) ? highlight !== 'planned' : highlight !== 'existing');
  return <>
    <PlanDefs pid={pid} pal={pal} items={items} k={k} print={print} />
    {bg && bg.visible !== false && <image href={bg.src} x={bg.x} y={bg.y} width={bg.w} height={bg.h} opacity={bg.opacity} preserveAspectRatio="none" transform={bg.rot ? `rotate(${bg.rot} ${bg.x + bg.w / 2} ${bg.y + bg.h / 2})` : undefined} style={{ pointerEvents: 'none' }}></image>}
    {sorted.map(it => {
      let vis = planVisibility(it, view, layers); if (showOpenings && PR.TYPES[it.type].opening && layers[PR.TYPES[it.type].group] !== false) vis = 'on'; if (vis === 'hidden') return null;
      const live = interactive && vis === 'on';
      const gray = dimmed(it);
      return <g key={it.id} data-id={it.id} opacity={vis === 'dim' ? .32 : 1} filter={gray ? `url(#${pid}-gray)` : undefined} style={{ pointerEvents: live ? 'auto' : 'none', cursor: live && cursorFor ? cursorFor(it) : undefined }}
        onPointerDown={live && onItemDown ? e => onItemDown(e, it) : undefined}>{renderPlanItem(it, ctx)}</g>;
    })}
    {lengths && sorted.map(it => { if (planVisibility(it, view, layers) !== 'on') return null; const l = renderSideLengths(it, lengths, planIsPlanned(it, items) && !dimmed(it) ? pal.accent : pal.ink, view);
      return l && <g key={'len' + it.id} filter={dimmed(it) ? `url(#${pid}-gray)` : undefined}>{l}</g>; })}
  </>;
}

