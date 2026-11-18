import React from 'react';
import PLAN from '../model/plan-model.js';
import DS from '../ui/workbench.js';
import { PIcon, PLAN_PAL, planVisibility, PlanContent } from '../render/plan-render.jsx';
import { itemBBox } from '../canvas/PlanCanvas.jsx';
import { usePlan3D, Plan3DCanvas, plan3dCamFromAi, Building3D, plan3dBlob, plan3dGuideBlob, plan3dProject, plan3dSolveCamera } from '../render/Plan3D.jsx';
import { urlBlob, planSaveFile, PHOTO_MAX, photoStore, shrinkPhoto, imageScope, serverProject } from '../imaging/files';
import { renderImage, renderProviders, renderErrorText } from '../imaging/renderClient';
import { keyVault } from '../keys/keyVault';
// Explorer, layers, properties and AI render panels.
const PP = PLAN;
const PA = DS;
const tt = (en, no) => PP.t(en, no);

export const planRowBase = { display: 'flex', alignItems: 'center', width: '100%', height: 30, minHeight: 30, border: 0, borderRadius: 0, gap: 7, fontFamily: 'inherit', fontSize: 12, cursor: 'pointer', textAlign: 'left' };
export function PlanTreeGroup({ icon, label, count, expanded, onToggle }) {
  const [h, setH] = React.useState(false);
  return <button type="button" aria-expanded={expanded} onClick={onToggle} onMouseEnter={() => setH(true)} onMouseLeave={() => setH(false)} style={{ ...planRowBase, padding: '0 12px', color: 'var(--text)', background: h ? 'var(--surface-3)' : 'transparent' }}>
    <span style={{ color: 'var(--muted)', display: 'flex' }}><PA.Icon name={expanded ? 'ChevronDown' : 'ChevronRight'} size={13} /></span>
    <span style={{ color: 'var(--muted)', display: 'flex' }}><PIcon name={icon} size={14} /></span>
    <strong style={{ fontWeight: 600 }}>{label}</strong><PA.Badge style={{ marginLeft: 'auto' }}>{count}</PA.Badge>
  </button>;
}
export function PlanTreeItem({ icon, label, selected, dim, onClick, onDoubleClick, tag }) {
  const [h, setH] = React.useState(false);
  return <button type="button" aria-pressed={selected} title={label} onClick={onClick} onDoubleClick={onDoubleClick} onMouseEnter={() => setH(true)} onMouseLeave={() => setH(false)}
    style={{ ...planRowBase, padding: '0 12px 0 38px', color: selected ? 'var(--text)' : 'var(--muted)', background: selected ? 'var(--accent-soft)' : h ? 'var(--surface-3)' : 'transparent', opacity: dim ? .6 : 1 }}>
    <span style={{ color: 'var(--accent)', display: 'flex' }}><PIcon name={icon} size={13} /></span>
    <span style={{ overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', flex: 1 }}>{label}</span>
    {tag && <span style={{ fontSize: 9, letterSpacing: 1.2, textTransform: 'uppercase', color: 'var(--accent)', flexShrink: 0 }}>{tag}</span>}
  </button>;
}

export function PlanExplorer({ project, selected, view, onSelect, onFocus }) {
  const [q, setQ] = React.useState(''), [closed, setClosed] = React.useState(new Set());
  const items = project.items;
  return <>
    <PA.ProjectHeading name={project.name} count={items.length} />
    <PA.SearchBox placeholder={tt('Search objects...', 'Søk i objekter...')} label={tt('Search objects', 'Søk i objekter')} value={q} onChange={setQ} style={{ margin: '0 10px 10px' }} />
    <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', minHeight: 110 }}>
      {!items.length && <PA.EmptyState icon="Pencil" title={tt('Your plan starts here', 'Planen din starter her')}>{tt('Draw the property line and existing buildings first, then add the annex and outdoor areas.', 'Tegn tomtegrensen og eksisterende bygninger først, og legg så til tilbygg og uteområder.')}</PA.EmptyState>}
      {PP.GROUPS.map(([g, en, no, icon]) => {
        const list = items.filter(i => PP.TYPES[i.type].group === g).map(i => ({ i, label: PP.itemLabel(i, items) })).filter(x => x.label.toLowerCase().includes(q.toLowerCase()));
        if (!list.length) return null;
        const open = !closed.has(g);
        return <React.Fragment key={g}>
          <PlanTreeGroup icon={icon} label={PP.lang === 'no' ? no : en} count={list.length} expanded={open} onToggle={() => setClosed(s => { const n = new Set(s); n.has(g) ? n.delete(g) : n.add(g); return n; })} />
          {open && list.map(({ i, label }) => <PlanTreeItem key={i.id} icon={PP.TYPES[i.type].icon} label={label} selected={selected.includes(i.id)} dim={planVisibility(i, view, project.layers) !== 'on'}
            tag={(i.type === 'building' || i.type === 'tub' || (i.type === 'surface' && i.material === 'deck')) && i.status === 'planned' ? tt('New', 'Ny') : null}
            onClick={e => onSelect(i.id, e.ctrlKey || e.metaKey || e.shiftKey)} onDoubleClick={() => onFocus(i.id)} />)}
        </React.Fragment>;
      })}
    </div>
  </>;
}

export function NorthControls({ north, onSetNorth, onNorth, alignDelta }) {
  const btn = (d, f) => <PA.Button size="sm" onClick={() => f(d)}>{(d > 0 ? '+' : '−') + Math.abs(d) + '°'}</PA.Button>;
  const sub = { font: '600 11px var(--font-ui)', color: 'var(--text-muted)', marginTop: 4 };
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
    <div style={sub}>{tt('Compass (the drawing stays put)', 'Kompass (tegningen står stille)')}</div>
    <NumField label={tt('North, clockwise from up', 'Nord, med klokka fra opp')} unit="°" value={north} onCommit={v => onSetNorth(v)} />
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>{[-15, -1, 1, 15].map(d => <React.Fragment key={d}>{btn(d, x => onSetNorth(north + x))}</React.Fragment>)}</div>
    <PA.Hint>{tt('Use this when you find out where north really is. Only the north arrow moves, so wall directions, sun and render views update but nothing you drew changes.', 'Bruk dette når du finner ut hvor nord egentlig er. Bare nordpilen flyttes, så veggretninger, sol og visninger oppdateres, men ingenting du har tegnet endres.')}</PA.Hint>
    <div style={sub}>{tt('Rotate the drawing (the compass turns with it)', 'Roter tegningen (kompasset følger med)')}</div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>{[-15, -1, 1, 15].map(d => <React.Fragment key={d}>{btn(d, onNorth)}</React.Fragment>)}</div>
    <PA.Button size="sm" icon="Ruler" disabled={alignDelta == null || alignDelta === 0} onClick={() => onNorth(alignDelta)}>{tt('Square up to selected shape', 'Rett opp etter valgt form')}</PA.Button>
    <PA.Button size="sm" icon="Undo2" disabled={!north} onClick={() => onNorth(-north)}>{tt('Turn drawing so north is up', 'Snu tegningen så nord er opp')}</PA.Button>
    <PA.Hint>{alignDelta == null ? tt('Select a building or line to square the drawing up to its longest side. ', 'Velg en bygning eller linje for å rette opp tegningen etter den lengste siden. ') : ''}{tt('This turns everything together, so rectangles, 90° corners and Shift steps follow your building and true directions stay the same. Undo reverses it.', 'Dette dreier alt sammen, så rektangler, 90° hjørner og Shift-trinn følger bygningen, og de virkelige retningene er de samme. Angre setter det tilbake.')}</PA.Hint>
  </div>;
}

export function PlanLayers({ northProps, project, view, onView, onLayers, onProject, onImportBg, onBg, onTool, tool }) {
  const L = project.layers || {}, bg = project.bg;
  return <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 16 }}>
    <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <PA.SectionHeading flush>{tt('View', 'Visning')}</PA.SectionHeading>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        <PA.Button size="sm" active={view === 'site'} icon={<PIcon name="TreeDeciduous" size={14} />} onClick={() => onView('site')}>{tt('Site plan', 'Situasjonsplan')}</PA.Button>
        <PA.Button size="sm" active={view === 'floor'} icon={<PIcon name="DoorOpen" size={14} />} onClick={() => onView('floor')}>{tt('Floor plan', 'Plantegning')}</PA.Button>
        <PA.Button size="sm" active={view === 'roof'} icon={<PIcon name="Roof" size={14} />} onClick={() => onView('roof')}>{tt('Roof plan', 'Takplan')}</PA.Button>
      </div>
      <PA.Hint>{view === 'roof' ? tt('Roofs on their own layer. Buildings and the site show faded underneath; the dashed line is the wall line.', 'Tak på eget lag. Bygninger og tomt vises svakt under; den stiplede linjen er vegglinjen.') : view === 'site' ? tt('Buildings show as footprints. Rooms, interior walls, doors and windows are hidden.', 'Bygninger vises som fotavtrykk. Rom, innervegger, dører og vinduer er skjult.') : tt('Walls show their real thickness. Outdoor objects are dimmed and cannot be selected.', 'Vegger vises med faktisk tykkelse. Uteobjekter er dempet og kan ikke velges.')}</PA.Hint>
    </section>
    <section style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
      <PA.SectionHeading flush>{tt('Layers', 'Lag')}</PA.SectionHeading>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '9px 12px' }}>
        {PP.GROUPS.map(([g, en, no]) => <PA.Checkbox key={g} label={PP.lang === 'no' ? no : en} checked={L[g] !== false} onChange={c => onLayers({ ...L, [g]: c })} />)}
      </div>
    </section>
    <section style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
      <PA.SectionHeading flush>{tt('Grid and snapping', 'Rutenett og festing')}</PA.SectionHeading>
      <PA.Checkbox label={tt('Snap to grid', 'Fest til rutenett')} checked={project.snap !== false} onChange={c => onProject({ snap: c })} />
      <PA.Field label={tt('Grid size (cm)', 'Rutestørrelse (cm)')} size="sm"><PA.Select size="sm" value={String(project.grid || 10)} onChange={e => onProject({ grid: +e.target.value })} options={['1', '5', '10', '25', '50', '100']} /></PA.Field>
      <PA.Hint>{tt('Corners always snap to existing corners nearby. Hold Shift while drawing for 15° steps.', 'Hjørner fester seg alltid til nærliggende hjørner. Hold Shift mens du tegner for 15° trinn.')}</PA.Hint>
    </section>
    {northProps && <section style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
      <PA.SectionHeading flush>{tt('North and orientation', 'Nord og retning')}</PA.SectionHeading>
      <NorthControls {...northProps} />
    </section>}
    <section style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
      <PA.SectionHeading flush>{tt('Background image', 'Bakgrunnsbilde')}</PA.SectionHeading>
      {!bg ? <>
        <PA.Button size="sm" icon="Upload" onClick={onImportBg}>{tt('Import image or map', 'Importer bilde eller kart')}</PA.Button>
        <PA.Hint>{tt('PNG or JPG of a site map, survey or sketch. Calibrate the scale after importing so lengths match.', 'PNG eller JPG av et kart, en oppmåling eller en skisse. Kalibrer målestokken etter import så lengdene stemmer.')}</PA.Hint>
      </> : <>
        <PA.Checkbox label={tt('Show background', 'Vis bakgrunn')} checked={bg.visible !== false} onChange={c => onBg({ ...bg, visible: c })} />
        <PA.Field label={tt('Opacity', 'Synlighet') + ' · ' + Math.round(bg.opacity * 100) + '%'} size="sm"><input type="range" min="0.1" max="1" step="0.05" value={bg.opacity} onChange={e => onBg({ ...bg, opacity: +e.target.value })} style={{ width: '100%', accentColor: 'var(--accent)' }} /></PA.Field>
        <PA.Hint>{tt('Width', 'Bredde')}: {PP.fmtM(bg.w)} · {tt('position', 'posisjon')} {PP.fmtCm(bg.x)}, {PP.fmtCm(bg.y)} cm</PA.Hint>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          <PA.Button size="sm" icon="Ruler" active={tool === 'calibrate'} onClick={() => onTool(tool === 'calibrate' ? 'select' : 'calibrate')}>{tt('Calibrate scale', 'Kalibrer')}</PA.Button>
          <PA.Button size="sm" icon="Move" active={tool === 'bgmove'} onClick={() => onTool(tool === 'bgmove' ? 'select' : 'bgmove')}>{tt('Move image', 'Flytt bilde')}</PA.Button>
          <PA.Button size="sm" icon="Upload" onClick={onImportBg}>{tt('Replace', 'Erstatt')}</PA.Button>
          <PA.Button size="sm" variant="danger" icon="Trash2" onClick={() => onBg(null)}>{tt('Remove', 'Fjern')}</PA.Button>
        </div>
        <PA.Hint>{tt('Calibrate: click two points with a known distance, such as the ends of a wall on a survey, then type the real length.', 'Kalibrer: klikk to punkter med kjent avstand, for eksempel endene av en vegg på en oppmåling, og skriv inn faktisk lengde.')}</PA.Hint>
      </>}
    </section>
  </div>;
}

// ---- properties
export const fmtN = v => (v == null ? '' : String(Math.round(v * 10) / 10));
export function NumInput({ value, onCommit, min, label, disabled, placeholder }) {
  const [txt, setTxt] = React.useState(fmtN(value));
  React.useEffect(() => setTxt(fmtN(value)), [value]);
  const commit = () => { const v = PP.num(txt); if (v == null || (min != null && v < min)) { setTxt(fmtN(value)); return; } if (value == null || Math.abs(v - value) > 1e-6) onCommit(v); };
  return <PA.TextInput mono aria-label={label} value={txt} disabled={disabled} placeholder={placeholder} onChange={e => setTxt(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') { commit(); e.currentTarget.blur(); } if (e.key === 'Escape') { setTxt(fmtN(value)); e.currentTarget.blur(); } }} />;
}
export const NumField = ({ label, unit = 'cm', ...p }) => <PA.Field label={label + (unit ? ` (${unit})` : '')}><NumInput label={label} {...p} /></PA.Field>;
export function TextField({ label, value, onCommit, placeholder }) {
  const [txt, setTxt] = React.useState(value || ''); React.useEffect(() => setTxt(value || ''), [value]);
  return <PA.Field label={label}><PA.TextInput aria-label={label} value={txt} placeholder={placeholder} onChange={e => setTxt(e.target.value)} onBlur={() => txt !== (value || '') && onCommit(txt)} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} /></PA.Field>;
}
export const SelField = ({ label, value, map, onCommit }) => <PA.Field label={label}><PA.Select aria-label={label} value={value} onChange={e => onCommit(e.target.value)} options={Object.keys(map).map(k => ({ value: k, label: PP.lbl(map[k]) }))} /></PA.Field>;
export function Stats({ rows }) {
  return <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '5px 12px', border: '1px solid var(--border)', borderRadius: 4, padding: '9px 12px', fontSize: 11 }}>
    {rows.filter(Boolean).map(([k, v], i) => <React.Fragment key={i}><span style={{ color: 'var(--muted)' }}>{k}</span><span style={{ fontFamily: 'var(--font-mono)', textAlign: 'right', color: 'var(--text)' }}>{v}</span></React.Fragment>)}
  </div>;
}

// Changing a side moves one end of it along the side's own direction, keeping right-angled corners square:
// the end whose other side meets it at an angle moves alone; at a square corner the next wall shifts parallel.
// The closing side (last corner back to corner 1) moves its start by default, so corner 1 stays put.
export function setSegLen(pts, i, len, closed) {
  const n = pts.length, j = (i + 1) % n, a = pts[i], b = pts[j], L = PP.dist(a, b) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], dl = len - L;
  const mv = (p, s) => [PP.round(p[0] + u[0] * dl * s), PP.round(p[1] + u[1] * dl * s)];
  if (!closed) return pts.map((p, k) => (k > i ? mv(p, 1) : p));
  if (n < 3) return pts.map((p, k) => (k === j ? mv(p, 1) : p));
  const square = (c, other, side) => { const v = [other[0] - c[0], other[1] - c[1]], w = [side[0] - c[0], side[1] - c[1]], lv = Math.hypot(...v) || 1, lw = Math.hypot(...w) || 1; return Math.abs((v[0] * w[0] + v[1] * w[1]) / (lv * lw)) < .035; };
  const ia = (i - 1 + n) % n, jb = (j + 1) % n;
  const sqA = square(a, pts[ia], b), sqB = square(b, pts[jb], a);
  let end = j === 0 ? 'a' : 'b';
  if (sqA && !sqB) end = 'b'; else if (sqB && !sqA) end = 'a';
  const out = pts.map(p => [p[0], p[1]]);
  if (end === 'b') { out[j] = mv(b, 1); if (sqB && n > 3) out[jb] = mv(pts[jb], 1); }
  else { out[i] = mv(a, -1); if (sqA && n > 3) out[ia] = mv(pts[ia], -1); }
  return out;
}
export function setRectSize(pts, w, h) {
  const bb = PP.bbox(pts);
  return pts.map(p => [w != null && Math.abs(p[0] - bb[2]) < .01 ? PP.round(bb[0] + w) : p[0], h != null && Math.abs(p[1] - bb[3]) < .01 ? PP.round(bb[1] + h) : p[1]]);
}

// Right-angled shapes: each side is a direction + a length, walked round from corner 1.
// One horizontal and one vertical side are "auto" and stretch so the shape always closes square.
export const ORTHO_ARROWS = [['L', '←', ['Left', 'Venstre']], ['U', '↑', ['Up', 'Opp']], ['R', '→', ['Right', 'Høyre']], ['D', '↓', ['Down', 'Ned']]];
export function OrthoEditor({ it, onUpdate }) {
  const [err, setErr] = React.useState(null), [note, setNote] = React.useState(null);
  React.useEffect(() => { setErr(null); setNote(null); }, [it.id]);
  const info = PP.sideInfo(it), n = info.length, dirs = info.map(s => s.dir);
  const base = () => info.map(s => ({ dir: s.dir, len: PP.round(s.len) }));
  const nm = j => (j + 1) + '–' + ((j + 1) % n + 1);
  // try the sides that may give way in order (inner walls first, the overall outer walls last) until the shape closes
  const solve = (sides, hList, vList, touched) => {
    const anyH = sides.findIndex(s => PP.isH(s.dir)), anyV = sides.findIndex(s => !PP.isH(s.dir));
    const hs = hList.length ? hList : [anyH], vs = vList.length ? vList : [anyV];
    for (const h of hs) for (const v of vs) {
      if (h < 0 || v < 0 || !PP.isH(sides[h].dir) || PP.isH(sides[v].dir)) continue;
      const r = PP.solveWalk(it.pts[0], sides, h, v); if (r.error) continue;
      const changed = [h, v].filter(j => !touched.includes(j) && Math.abs(r.sides[j].len - info[j].len) > .05);
      setErr(null); setNote(changed.length ? changed.map(j => tt('Side ', 'Side ') + nm(j) + ': ' + PP.fmtCm(info[j].len) + ' → ' + PP.fmtCm(r.sides[j].len)).join(' · ') : null);
      onUpdate({ pts: r.pts }); return true;
    }
    setNote(null); setErr(tt('That length does not fit: no other side can give way without turning inside out. Check the number, or split a wall to add a part that can adjust.', 'Den lengden passer ikke: ingen annen side kan gi etter uten at formen vrenges. Sjekk tallet, eller del en vegg så en del kan tilpasses.')); return false;
  };
  // a wall that has been split in two: the other part of the same wall takes up the difference.
  // otherwise the nearest inner wall running the same way gives way, so the overall size stays.
  const setLen = (i, v) => {
    const s = base(), nb = PP.collinearAt(it.pts, (i + 1) % n) ? (i + 1) % n : PP.collinearAt(it.pts, i) ? (i - 1 + n) % n : -1;
    if (nb >= 0) { const rest = s[nb].len - (v - s[i].len);
      if (rest < .5) { setNote(null); setErr(tt(`The other part of this wall (side ${nm(nb)}) is only ${PP.fmtCm(s[nb].len)} cm, so this part can be at most ${PP.fmtCm(s[i].len + s[nb].len - 1)} cm.`, `Den andre delen av veggen (side ${nm(nb)}) er bare ${PP.fmtCm(s[nb].len)} cm, så denne delen kan være høyst ${PP.fmtCm(s[i].len + s[nb].len - 1)} cm.`)); return; }
      s[i].len = v; s[nb].len = rest; solve(s, [], [], [i, nb]); setNote(tt('Side ', 'Side ') + nm(nb) + ': ' + PP.fmtCm(info[nb].len) + ' → ' + PP.fmtCm(rest)); return; }
    s[i].len = v;
    const h = PP.isH(s[i].dir), list = PP.giveWayList(it, i);
    solve(s, h ? list : [], h ? [] : list, [i]);
  };
  const setDir = (i, d) => { const s = base(); s[i].dir = d; solve(s, PP.giveWayList(it, i, true), PP.giveWayList(it, i, false), [i]); };
  const split = i => { const r = PP.splitSide(it.pts, i); setErr(null); setNote(null); onUpdate({ pts: r.pts, opMap: r.opMap }); };
  const step = i => { const j = (i + 1) % n, r = PP.stepCorner(it, i), edgeMap = info.map((_, k) => (j === 0 ? k + 2 : k > i ? k + 2 : k)); setErr(null); onUpdate({ ...r, edgeMap }); };
  const bb = PP.bbox(it.pts);
  const chip = (on, extra) => ({ height: 26, minWidth: 22, padding: '0 5px', border: '1px solid ' + (on ? 'var(--accent)' : 'var(--border)'), background: on ? 'var(--accent-soft)' : 'transparent', color: on ? 'var(--accent)' : 'var(--muted)', borderRadius: 3, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, lineHeight: 1, ...extra });
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
      <PA.Eyebrow>{tt('Sides (cm)', 'Sider (cm)')}</PA.Eyebrow>
      <span style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--muted)' }}>{tt('Overall', 'Totalt')} {PP.fmtCm(bb[2] - bb[0])} × {PP.fmtCm(bb[3] - bb[1])}</span>
    </div>
    {info.map((s, i) => {
      const joined = PP.collinearAt(it.pts, (i + 1) % n);
      return <div key={i} style={{ display: 'grid', gridTemplateColumns: '30px auto 1fr auto auto', gap: 4, alignItems: 'center', ...(joined ? { borderBottom: '1px dashed var(--border)', paddingBottom: 3 } : {}) }}>
        <span style={{ color: 'var(--muted)', fontSize: 10, fontFamily: 'var(--font-mono)' }}>{i + 1}–{(i + 1) % n + 1}</span>
        <div role="group" aria-label={tt('Direction of side ', 'Retning for side ') + (i + 1)} style={{ display: 'flex', gap: 2 }}>
          {ORTHO_ARROWS.map(([d, ch, nm]) => <button key={d} type="button" aria-pressed={s.dir === d} aria-label={PP.lbl(nm)} title={PP.lbl(nm)} onClick={() => s.dir !== d && setDir(i, d)} style={chip(s.dir === d)}>{ch}</button>)}
        </div>
        <NumInput label={tt('Side ', 'Side ') + (i + 1)} min={1} value={s.len} onCommit={v => setLen(i, v)} />
        <PA.IconButton icon="Plus" label={tt('Split side ', 'Del side ') + (i + 1) + tt(' in two', ' i to')} onClick={() => split(i)} />
        <PA.IconButton icon="Scissors" label={tt('Cut a step into corner ', 'Lag et trinn i hjørne ') + ((i + 1) % n + 1)} onClick={() => step(i)} />
      </div>; })}
    {err && <PA.Notification tone="error" onDismiss={() => setErr(null)}>{err}</PA.Notification>}
    {note && !err && <div role="status" style={{ fontSize: 11, color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}>{tt('Adjusted to fit: ', 'Tilpasset: ')}{note}</div>}
    <PA.Hint>{tt('Type the length of any side. To keep the shape closed and square, one other side running the same way adjusts, and the line under the list says which. Inner walls adjust first; the full outer walls (the overall size) only as a last resort. + splits a wall in two; typing one part then only changes the other part of that wall. In the drawing, drag a split point along its wall, or drag a green wall bar to push that part in or out. The scissors cut a step into the corner after that side.', 'Skriv lengden på hvilken som helst side. For at formen skal forbli lukket og rettvinklet, tilpasses én annen side som går samme vei, og linjen under listen viser hvilken. Innervegger tilpasses først; de hele yttervegger (totalmålene) bare som siste utvei. + deler en vegg i to; skriver du lengden på den ene delen, endres bare den andre delen av samme vegg. I tegningen kan du dra et delepunkt langs veggen, eller dra en grønn veggstrek for å skyve den delen inn eller ut. Saksen lager et trinn i hjørnet etter den siden.')}</PA.Hint>
  </div>;
}

export function SegmentEditor({ it, onUpdate }) {
  const closed = PP.TYPES[it.type].closed, n = it.pts.length, segs = [];
  for (let i = 0; i < n - (closed ? 0 : 1); i++) segs.push(i);
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
    <PA.Eyebrow>{tt('Side lengths (cm)', 'Sidelengder (cm)')}</PA.Eyebrow>
    {segs.map(i => <div key={i} style={{ display: 'grid', gridTemplateColumns: '38px 1fr', gap: 6, alignItems: 'center' }}>
      <span style={{ color: 'var(--muted)', fontSize: 10, fontFamily: 'var(--font-mono)' }}>{i + 1}–{(i + 1) % n + 1}</span>
      <NumInput label={tt('Side', 'Side') + ' ' + (i + 1)} min={1} value={PP.dist(it.pts[i], it.pts[(i + 1) % n])} onCommit={v => onUpdate({ pts: setSegLen(it.pts, i, v, closed) })} />
    </div>)}
    <PA.Hint>{closed ? tt('Changing a side moves one of its corners along that side. Square corners stay square: a slanted neighbour gives way, or the next wall shifts in parallel. Corner 1 stays put.', 'Endring av en side flytter ett av hjørnene langs siden. Rette hjørner forblir rette: en skrå naboside gir etter, eller neste vegg flyttes parallelt. Hjørne 1 blir stående.') : tt('Changing a segment moves the points after it.', 'Endring av et segment flytter punktene etter det.')}</PA.Hint>
  </div>;
}

export function ItemProperties({ it, items, project, onUpdateEach, onUpdate, onDelete, onDuplicate, onRotate, onZoom }) {
  const T = PP.TYPES[it.type], closed = T.closed, U = p => onUpdate(it.id, p);
  const rect = it.pts && closed && PP.isRect(it.pts), bb = it.pts && PP.bbox(it.pts);
  const fields = [];
  const nameField = <TextField key="name" label={tt('Name', 'Navn')} value={it.name} onCommit={v => U({ name: v })} />;
  switch (it.type) {
    case 'building':
      fields.push(nameField,
        <SelField key="st" label={tt('Status', 'Status')} value={it.status} map={{ existing: ['Existing', 'Eksisterende'], planned: ['Planned (new)', 'Planlagt (ny)'] }} onCommit={v => U({ status: v })} />,
        <SelField key="cl" label={tt('Walls are', 'Veggene er')} value={PP.cladOf(it, project.palette)} map={PP.CLADDING_NAMES} onCommit={v => U({ cladding: v })} />,
        <PA.FieldPair key="fd"><SelField label={tt('Foundation', 'Fundament')} value={it.foundation || ''} map={PP.FOUNDATIONS} onCommit={v => U({ foundation: v || undefined, ...(v && it.foundH == null ? { foundH: v === 'slab' ? 20 : v === 'wall' ? 40 : 60 } : {}) })} />
          <NumField label={tt('Floor above ground', 'Gulv over bakken')} min={0} value={PP.foundH(it)} onCommit={v => U({ foundH: v, ...(it.foundation ? {} : { foundation: 'posts' }) })} /></PA.FieldPair>,
        ...(it.foundation === 'posts' ? [
          <PA.FieldPair key="fp-m"><SelField label={tt('Posts', 'Stolper')} value={it.postMat || 'concrete'} map={PP.POST_MATERIALS} onCommit={v => U({ postMat: v })} />
            <SelField label={tt('Underneath', 'Under huset')} value={it.skirt ? 'closed' : 'open'} map={{ open: ['Open', 'Åpent'], closed: ['Closed with boards', 'Kledd inn (forblending)'] }} onCommit={v => U({ skirt: v === 'closed' })} /></PA.FieldPair>,
          <PA.FieldPair key="fp-s"><NumField label={tt('Post size', 'Stolpedimensjon')} min={5} value={it.postSize || 20} onCommit={v => U({ postSize: v })} /><NumField label={tt('Max spacing', 'Maks avstand')} min={60} value={it.postSpacing || 200} onCommit={v => U({ postSpacing: v })} /></PA.FieldPair>,
          <PA.Hint key="fp-h">{tt(`${PP.foundPosts(it).length} posts: one in each corner and a grid at most ${PP.fmtCm(it.postSpacing || 200)} cm apart under the floor.`, `${PP.foundPosts(it).length} stolper: én i hvert hjørne og et rutenett med maks ${PP.fmtCm(it.postSpacing || 200)} cm avstand under gulvet.`)}</PA.Hint>] : []),
        it.foundation && PP.foundH(it) > 0 && <PA.Hint key="fp-d">{tt('The whole building, its doors and its roof sit this much above the ground. Decks are measured from the ground, so set a deck’s height to match the floor if it meets a door.', 'Hele bygningen, dørene og taket står så høyt over bakken. Plattinger måles fra bakken, så sett plattingens høyde lik gulvet der den møter en dør.')}</PA.Hint>,
        <PA.FieldPair key="fp1"><NumField label={tt('Wall thickness', 'Veggtykkelse')} min={1} value={it.wall} onCommit={v => U({ wall: v })} /><NumField label={(() => { const r = items.find(x => x.type === 'roof' && x.bldg === it.id), g = r && PP.roofGeom(r, items); return g && g.type === 'mono' ? tt('Wall height, low side', 'Vegghøyde, lav side') : tt('Wall height', 'Vegghøyde'); })()} min={1} value={it.height} onCommit={v => U({ height: v })} /></PA.FieldPair>);
      { const rf = items.find(r => r.type === 'roof' && r.bldg === it.id), rg = rf && PP.roofGeom(rf, items), rh = rg && PP.roofHeights(rf, items, rg);
        fields.push(<PA.FieldPair key="fp2"><NumField label={tt('Storeys', 'Etasjer')} unit="" min={1} value={it.storeys} onCommit={v => U({ storeys: Math.round(v) })} />
          {rf ? <PA.Field label={tt('Roof', 'Tak')}><PA.TextInput disabled value={PP.lbl(PP.ROOFS[rg.type]) + (rg.type !== 'flat' ? ' ' + rf.pitch + '°' : '')} onChange={() => {}} /></PA.Field>
            : <SelField label={tt('Roof', 'Tak')} value={it.roof} map={PP.ROOFS} onCommit={v => U({ roof: v })} />}</PA.FieldPair>,
          <Stats key="s" rows={[[tt('Footprint (BYA)', 'Bebygd areal (BYA)'), PP.fmtM2(PP.area(it.pts))], [tt('Perimeter', 'Omkrets'), PP.fmtM(PP.perimeter(it.pts, true))], [tt('Openings', 'Åpninger'), items.filter(o => o.host === it.id).length],
            rg && rg.type === 'mono' && [tt('Wall height, high side', 'Vegghøyde, høy side'), PP.fmtM(rh.H + rg.rise)], rh && [tt('Top of roof', 'Toppen av taket'), PP.fmtM(rh.top)], rh && rh.lowEave != null && [tt('Lowest eave (underside)', 'Laveste takfot (underkant)'), PP.fmtM(rh.lowEave)]]} />,
          project && <Building3D key="b3d" project={project} building={it} />,
          <PA.Hint key="wh">{rf ? tt('Wall height is from the floor to the top of the outer walls. The roof sits on top; edit it in Roof plan.', 'Vegghøyde er fra gulv til toppen av ytterveggene. Taket ligger oppå; rediger det i Takplan.') : tt('Wall height is from the floor to the top of the outer walls. Add a roof in Roof plan to get the full height.', 'Vegghøyde er fra gulv til toppen av ytterveggene. Legg til tak i Takplan for å få full høyde.')}</PA.Hint>); }
      break;
    case 'wall':
      fields.push(nameField, <PA.FieldPair key="fp"><NumField label={tt('Thickness', 'Tykkelse')} min={1} value={it.thickness} onCommit={v => U({ thickness: v })} /><NumField label={tt('Height', 'Høyde')} min={1} value={it.height} onCommit={v => U({ height: v })} /></PA.FieldPair>,
        <Stats key="s" rows={[[tt('Length', 'Lengde'), PP.fmtM(PP.perimeter(it.pts, false))]]} />);
      { // clear space on each side: type a number to slide the wall sideways
        const cl = PP.wallClearance(items, it);
        if (cl && cl.sides.some(Boolean)) fields.push(<PA.FieldPair key="cl">{cl.sides.map((sd, k) => sd ? <NumField key={k} label={tt('Space ', 'Plass ') + PP.sideName(sd.dir)} min={1} value={sd.clear}
            onCommit={v => { const d = sd.clear - v; U({ pts: it.pts.map(p => [PP.round(p[0] + sd.dir[0] * d), PP.round(p[1] + sd.dir[1] * d)]) }); }} /> : <span key={k}></span>)}</PA.FieldPair>,
          <PA.Hint key="clh">{tt('Clear space from this wall\'s face to the next wall face, measured at the middle of the wall. Type a number to slide the wall; the other side gets what is left. Then use Room › Fill space to make the rooms.', 'Fri plass fra denne veggens flate til neste veggflate, målt midt på veggen. Skriv et tall for å skyve veggen; den andre siden får resten. Bruk så Rom › Fyll rom for å lage rommene.')}</PA.Hint>);
        else if (it.pts.length === 2) fields.push(<PA.Hint key="clh">{tt('Place the wall inside a building to see and set the clear space on each side.', 'Plasser veggen inne i en bygning for å se og angi fri plass på hver side.')}</PA.Hint>);
      }
      break;
    case 'door': case 'window': {
      const g = PP.openingGeom(it, items), fromStart = g ? g.L * it.t - it.width / 2 : 0;
      fields.push(<PA.FieldPair key="fp"><NumField label={tt('Width', 'Bredde')} min={20} value={it.width} onCommit={v => U({ width: v, t: g ? PP.clampT(it.t, v, g.L) : it.t })} />
        {g && <NumField label={tt('From corner', 'Fra hjørne')} min={0} value={fromStart} onCommit={v => U({ t: PP.clampT((v + it.width / 2) / g.L, it.width, g.L) })} />}</PA.FieldPair>);
      if (it.type === 'door') fields.push(<PA.FieldPair key="oh"><NumField label={tt('Height', 'Høyde')} min={10} value={it.height || 210} onCommit={v => U({ height: v })} />
        <NumField label={tt('Raised (bottom above ground)', 'Hevet (underkant over bakken)')} min={0} value={it.base || 0} onCommit={v => U({ base: v })} /></PA.FieldPair>,
        <PA.Hint key="ohh">{tt('Raise the door to line it up with a raised deck or floor, e.g. the same as the deck\'s height above ground.', 'Hev døren så den flukter med en hevet platting eller et gulv, for eksempel samme som plattingens høyde over bakken.')}</PA.Hint>);
      else fields.push(<NumField key="oh" label={tt('Height', 'Høyde')} min={10} value={it.height || 120} onCommit={v => U({ height: v })} />);
      if (it.type === 'door') fields.push(<PA.FieldPair key="fp2"><SelField label={tt('Hinge', 'Hengsler')} value={it.hinge} map={{ left: ['Left', 'Venstre'], right: ['Right', 'Høyre'] }} onCommit={v => U({ hinge: v })} />
        <SelField label={tt('Opens', 'Åpner')} value={it.swing} map={{ in: ['Inward', 'Innover'], out: ['Outward', 'Utover'] }} onCommit={v => U({ swing: v })} /></PA.FieldPair>);
      else { const bars = PP.winBars(it), W2 = 64, H2 = Math.max(24, Math.min(90, W2 * (it.height || 120) / (it.width || 120)));
        fields.push(<NumField key="sill" label={tt('Sill height', 'Brystningshøyde')} min={0} value={it.sill} onCommit={v => U({ sill: v })} />,
          <div key="bars" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8, alignItems: 'end' }}>
            <PA.Field label={tt('Vertical bars', 'Loddrette sprosser')}><NumInput label={tt('Vertical bars', 'Loddrette sprosser')} min={0} value={bars.v} onCommit={v => U({ vBars: Math.max(0, Math.min(10, Math.round(v || 0))) })} /></PA.Field>
            <PA.Field label={tt('Horizontal bars', 'Vannrette sprosser')}><NumInput label={tt('Horizontal bars', 'Vannrette sprosser')} min={0} value={bars.h} onCommit={v => U({ hBars: Math.max(0, Math.min(10, Math.round(v || 0))) })} /></PA.Field>
            <svg width={W2} height={H2} viewBox={`0 0 ${W2} ${H2}`} aria-label={tt(`${bars.v + 1} × ${bars.h + 1} panes`, `${bars.v + 1} × ${bars.h + 1} ruter`)} style={{ display: 'block' }}>
              <rect x="1" y="1" width={W2 - 2} height={H2 - 2} fill="#2B3742" stroke="currentColor" strokeWidth="3"></rect>
              {Array.from({ length: bars.v }, (_, i) => <line key={'v' + i} x1={1 + (W2 - 2) * (i + 1) / (bars.v + 1)} y1="1" x2={1 + (W2 - 2) * (i + 1) / (bars.v + 1)} y2={H2 - 1} stroke="currentColor" strokeWidth="2"></line>)}
              {Array.from({ length: bars.h }, (_, i) => <line key={'h' + i} x1="1" y1={1 + (H2 - 2) * (i + 1) / (bars.h + 1)} x2={W2 - 1} y2={1 + (H2 - 2) * (i + 1) / (bars.h + 1)} stroke="currentColor" strokeWidth="2"></line>)}
            </svg>
          </div>,
          <div key="bp" style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{[[0, 0, tt('Plain', 'Uten')], [1, 0, '2'], [1, 1, '4'], [2, 1, '6'], [1, 2, '6 ↕'], [2, 2, '9']].map(([v, h, l]) => <PA.Button key={l} size="sm" active={bars.v === v && bars.h === h} onClick={() => U({ vBars: v, hBars: h })}>{l}</PA.Button>)}</div>); }
      fields.push(<PA.Hint key="h">{g ? tt('In ', 'I ') + (g.host.name || PP.typeName(g.host.type)) + tt(', side ', ', side ') + (it.edge + 1) + ' (' + PP.fmtCm(g.L) + ' cm). ' + tt('Drag it in the drawing to move it along or onto another wall.', 'Dra den i tegningen for å flytte den langs veggen eller til en annen vegg.') : tt('The wall this opening belonged to was removed.', 'Veggen denne åpningen tilhørte er fjernet.')}</PA.Hint>);
      break;
    }
    case 'room':
      fields.push(nameField, <Stats key="s" rows={[[tt('Floor area', 'Gulvareal'), PP.fmtM2(PP.area(it.pts))], [tt('Perimeter', 'Omkrets'), PP.fmtM(PP.perimeter(it.pts, true))]]} />);
      break;
    case 'surface':
      fields.push(nameField, <SelField key="m" label={tt('Material', 'Materiale')} value={it.material} map={PP.MATERIALS} onCommit={v => U({ material: v })} />);
      if (it.material === 'deck') fields.push(<SelField key="st" label={tt('Status', 'Status')} value={it.status || 'existing'} map={{ existing: ['Existing', 'Eksisterende'], planned: ['Planned (new)', 'Planlagt (ny)'] }} onCommit={v => U({ status: v })} />);
      if (it.material === 'deck') fields.push(<PA.FieldPair key="fp"><NumField label={tt('Board direction', 'Bordretning')} unit="°" value={it.angle || 0} onCommit={v => U({ angle: v })} /><NumField label={tt('Height above ground', 'Høyde over terreng')} min={0} value={it.elevation || 0} onCommit={v => U({ elevation: v })} /></PA.FieldPair>);
      fields.push(<Stats key="s" rows={[[tt('Area', 'Areal'), PP.fmtM2(PP.area(it.pts))], [tt('Edge length', 'Kantlengde'), PP.fmtM(PP.perimeter(it.pts, true))]]} />);
      break;
    case 'fence':
      fields.push(nameField, <PA.FieldPair key="fp"><SelField label={tt('Kind', 'Type')} value={it.kind} map={PP.FENCE_KINDS} onCommit={v => U({ kind: v, ...(v === 'railing' && (it.height || 120) === 120 ? { height: 100 } : {}), ...(!it.name || Object.values(PP.FENCE_KINDS).some(k => k.includes(it.name)) ? { name: PP.lbl(PP.FENCE_KINDS[v]) } : {}) })} /><NumField label={tt('Height', 'Høyde')} min={1} value={it.height} onCommit={v => U({ height: v })} /></PA.FieldPair>,
        ...(it.kind === 'railing' ? (() => { const pal = { ...PP.PALETTE_DEFAULT, ...((project && project.palette) || {}) }, d = PP.railDeck(it, items); return [
          <PA.FieldPair key="rs"><SelField label={tt('Style', 'Utforming')} value={it.style || 'balusters'} map={PP.RAIL_STYLES} onCommit={v => U({ style: v })} />
            <SelField label={tt('Colour', 'Farge')} value={it.color || 'wall'} map={{ wall: ['Wall colour', 'Veggfarge'], accent: ['Accent colour', 'Detaljfarge'], custom: ['Own colour', 'Egen farge'] }} onCommit={v => U({ color: v, ...(v === 'custom' && !it.hex ? { hex: pal.wall } : {}) })} /></PA.FieldPair>,
          it.color === 'custom' && <ColorField key="hx" label={tt('Railing colour', 'Rekkverksfarge')} value={it.hex || pal.wall} onChange={v => U({ hex: v })} />,
          <PA.Hint key="rh">{(d ? tt(`Stands on the deck “${d.name || ''}” (${PP.fmtCm(PP.railBase(it, items))} cm up) and follows its status. `, `Står på plattingen «${d.name || ''}» (${PP.fmtCm(PP.railBase(it, items))} cm opp) og følger dens status. `) : tt('Draw it along the edge of a deck and it stands on the deck. ', 'Tegn det langs kanten av en platting, så står det på plattingen. ')) + tt('Wall and accent colours come from the palette in 3D render. Railings are usually at least 100 cm high where the drop is more than 50 cm (TEK17).', 'Vegg- og detaljfarge hentes fra paletten under 3D-visning. Rekkverk er vanligvis minst 100 cm høyt der fallhøyden er over 50 cm (TEK17).')}</PA.Hint>].filter(Boolean); })() : []),
        (() => { const off = it.pts.slice(1).some((b, k) => { const a = it.pts[k]; return Math.abs(a[0] - b[0]) > .05 && Math.abs(a[1] - b[1]) > .05; }); return off ? <PA.Button key="sq" size="sm" icon="Ruler" onClick={() => {
          const pts = it.pts.map(p => [p[0], p[1]]); for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k]; if (Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1])) b[1] = a[1]; else b[0] = a[0]; }
          U({ pts }); }}>{tt('Straighten (90° corners)', 'Rett opp (90° hjørner)')}</PA.Button> : null; })(),
        <Stats key="s" rows={[[tt('Length', 'Lengde'), PP.fmtM(PP.perimeter(it.pts, false))], it.kind === 'fence' && [tt('Posts (c/c 200 cm)', 'Stolper (c/c 200 cm)'), it.pts.slice(1).reduce((s, p, i) => s + Math.max(1, Math.round(PP.dist(it.pts[i], p) / 200)), 1)]]} />);
      break;
    case 'roof': {
      const g = PP.roofGeom(it, items);
      if (!g) { fields.push(nameField); break; }
      const pitched = g.type !== 'flat', ridged = g.type === 'gable' || g.type === 'hip', tp = Math.tan((it.pitch || 0) * Math.PI / 180);
      const lowName = g.pi === 1 ? tt('top', 'topp') : tt('left', 'venstre');
      fields.push(nameField,
        <PA.FieldPair key="tp"><SelField label={tt('Roof type', 'Taktype')} value={g.type} map={PP.ROOFS} onCommit={v => U({ roofType: v, pitch: v === 'flat' ? 2 : v === 'mono' && it.pitch > 20 ? 10 : it.pitch })} />
          {pitched && <NumField label={tt('Pitch', 'Takvinkel')} unit="°" min={0} value={it.pitch} onCommit={v => U({ pitch: Math.min(75, v) })} />}</PA.FieldPair>);
      { const cvKey = it.covering || 'shingle', cv = PP.COVERINGS[cvKey] || PP.COVERINGS.shingle, [pmin, pmax] = cv[3], pv = g.type === 'flat' ? 0 : it.pitch || 0;
        fields.push(<SelField key="cov" label={tt('Roof covering', 'Taktekking')} value={cvKey} map={PP.COVERINGS} onCommit={v => U({ covering: v, cover: PP.COVERINGS[v][2] })} />);
        if (pv < pmin || pv > pmax) fields.push(<PA.Notification key="covw" tone="error">{tt(`${cv[0]} is usually laid at ${pmin}–${pmax}°; this roof is ${PP.fmtCm(pv)}°. Check the product's requirements.`, `${cv[1]} legges vanligvis med ${pmin}–${pmax}° takvinkel; dette taket har ${PP.fmtCm(pv)}°. Sjekk kravene for produktet.`)}</PA.Notification>); }
      if (pitched && g.type !== 'mono') fields.push(<NumField key="rise" label={g.type === 'mono' ? tt('High side above low side', 'Høy side over lav side') : tt('Ridge above top of walls', 'Møne over toppen av veggene')} min={0} value={PP.round(g.rise)}
        onCommit={v => g.run > 0 && U({ pitch: PP.round(Math.atan(v / g.run) * 180 / Math.PI) })} />);
      { const hh = PP.roofHeights(it, items, g), bld = it.bldg && items.find(x => x.id === it.bldg);
        const setH = v => (bld ? onUpdate(bld.id, { height: v }) : U({ wallHeight: v }));
        // mono-pitch (shed) roof: type the low and the high wall height; the pitch follows
        if (g.type === 'mono') fields.push(<PA.FieldPair key="mh"><NumField label={tt('Low wall height', 'Lav vegg, høyde')} min={1} value={hh.H} onCommit={v => { const hi = hh.H + g.rise, pitch = g.run > 0 && hi > v ? PP.round(Math.atan((hi - v) / g.run) * 1800 / Math.PI) / 10 : it.pitch; if (bld && onUpdateEach) onUpdateEach({ [bld.id]: { height: v }, [it.id]: { pitch } }); else U({ wallHeight: v, pitch }); }} />
            <NumField label={tt('High wall height', 'Høy vegg, høyde')} min={1} value={PP.round(hh.H + g.rise)} onCommit={v => g.run > 0 && v > hh.H && U({ pitch: PP.round(Math.atan((v - hh.H) / g.run) * 1800 / Math.PI) / 10 })} /></PA.FieldPair>,
          <PA.Hint key="mhh">{tt(`The roof slopes down over ${PP.fmtCm(g.run)} cm from the high wall to the low wall. Change either height and the pitch follows (now ${PP.fmtCm(it.pitch)}°). Pick which side is low with “Slopes down towards”.`, `Taket faller over ${PP.fmtCm(g.run)} cm fra høy til lav vegg. Endrer du en av høydene, følger takvinkelen (nå ${PP.fmtCm(it.pitch)}°). Velg hvilken side som er lav med «Faller mot».`)}</PA.Hint>);
        fields.push(<PA.FieldPair key="wh">{g.type === 'mono' ? <PA.Field label={tt('Roof thickness', 'Taktykkelse') + ' (cm)'}><PA.TextInput mono disabled value={String(PP.round(hh.thick))} onChange={() => {}} /></PA.Field> : <NumField label={tt('Wall height', 'Vegghøyde')} min={1} value={hh.H} onCommit={setH} />}
            <PA.Field label={tt('Top of roof', 'Toppen av taket') + ' (cm)'}><PA.TextInput mono disabled value={String(PP.round(hh.top))} onChange={() => {}} /></PA.Field></PA.FieldPair>,
          <PA.FieldPair key="th"><NumField label={tt('Rafters (bjelker)', 'Sperrer / bjelker')} min={0} value={it.rafter != null ? it.rafter : 0} onCommit={v => U({ rafter: v })} />
            <NumField label={tt('Covering build-up', 'Tekking, oppbygging')} min={0} value={it.cover != null ? it.cover : 0} onCommit={v => U({ cover: v })} /></PA.FieldPair>,
          <PA.Hint key="thh">{tt(`Total roof thickness ${PP.fmtCm(hh.thick)} cm: rafter depth plus everything on top (battens, boards, felt, shingles). Choosing a covering fills in a typical build-up; adjust it to your roof. Top of roof = wall height + ridge rise + thickness.${bld ? ' Wall height is shared with the building.' : ''}`, `Total takykkelse ${PP.fmtCm(hh.thick)} cm: sperrehøyde pluss alt oppå (lekter, bord, papp, shingel). Valg av taktekking fyller inn en vanlig oppbygging; juster den etter ditt tak. Toppen av taket = vegghøyde + mønehøyde + tykkelse.${bld ? ' Vegghøyden deles med bygningen.' : ''}`)}</PA.Hint>); }
      if (ridged) fields.push(<PA.FieldPair key="rd"><SelField label={tt('Ridge runs', 'Mønet går')} value={g.axis} map={{ x: ['Left–right', 'Venstre–høyre'], y: ['Up–down', 'Opp–ned'] }} onCommit={v => U({ ridgeAxis: v, ridgePos: null })} />
          <NumField label={tt('Ridge from ', 'Møne fra ') + lowName + tt(' wall', '-vegg')} min={0} value={PP.round(g.rp - g.lo)} onCommit={v => U({ ridgePos: PP.round(g.lo + v) })} /></PA.FieldPair>,
        <PA.Button key="rc" size="sm" disabled={it.ridgePos == null} onClick={() => U({ ridgePos: null })}>{tt('Centre the ridge over the walls', 'Midtstill mønet over veggene')}</PA.Button>);
      if (g.type === 'mono') fields.push(<SelField key="fall" label={tt('Slopes down towards', 'Faller mot')} value={it.fall || 'S'} map={{ N: ['Top (north)', 'Topp (nord)'], E: ['Right (east)', 'Høyre (øst)'], S: ['Bottom (south)', 'Bunn (sør)'], W: ['Left (west)', 'Venstre (vest)'] }} onCommit={v => U({ fall: v })} />);
      fields.push(<NumField key="ov" label={tt('Overhang, all sides', 'Takutstikk, alle sider')} min={0} value={it.overhang != null ? it.overhang : 50} onCommit={v => U({ overhang: v })} />,
        <div key="ovs" style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 64px 46px auto', gap: 5 }}><PA.Eyebrow>{tt('Overhang per side (cm)', 'Utstikk per side (cm)')}</PA.Eyebrow><span></span><PA.Eyebrow>{tt('Posts', 'Stolper')}</PA.Eyebrow></div>
          {g.L.map((e, i) => { const own = it.overhangs && it.overhangs[i] != null, heights = PP.roofHeights(it, items, g);
            return <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 64px 46px auto', gap: 5, alignItems: 'center' }}>
              <span style={{ fontSize: 11, color: 'var(--muted)', lineHeight: 1.35 }}>{tt('Side ', 'Side ') + (i + 1) + '–' + ((i + 1) % g.L.length + 1) + ' · ' + PP.edgeSide(e.no) + ' · ' + PP.fmtCm(PP.dist(e.a, e.b))}
                {heights.eaves[i] != null && <><br /><span style={{ color: heights.eaves[i] < 200 ? 'var(--warning)' : 'var(--muted)' }}>{tt('eave underside ', 'takfot underkant ') + PP.fmtCm(heights.eaves[i])}</span></>}</span>
              <NumInput label={tt('Overhang side ', 'Utstikk side ') + (i + 1)} min={0} value={e.o} onCommit={v => { const ov = (it.overhangs || []).slice(); while (ov.length <= i) ov.push(null); ov[i] = v; U({ overhangs: ov }); }} />
              <NumInput label={tt('Support posts under side ', 'Stolper under side ') + (i + 1)} min={0} value={(it.posts || [])[i] || 0} onCommit={v => { const ps = (it.posts || []).slice(); while (ps.length <= i) ps.push(0); ps[i] = Math.max(0, Math.min(12, Math.round(v || 0))); U({ posts: ps }); }} />
              <PA.IconButton icon="X" label={tt('Use the default overhang on side ', 'Bruk standard utstikk på side ') + (i + 1)} disabled={!own} onClick={() => { const ov = (it.overhangs || []).slice(); ov[i] = null; U({ overhangs: ov }); }} />
            </div>; })}
        </div>,
        ...((it.posts || []).some(v => v > 0) ? [<PA.FieldPair key="psz"><NumField label={tt('Post size', 'Stolpedimensjon')} min={5} value={it.postSize || 12} onCommit={v => U({ postSize: v })} /><NumField label={tt('Post inset from roof edge', 'Stolpe inn fra takkant')} min={0} value={it.postInset != null ? it.postInset : 10} onCommit={v => U({ postInset: v })} /></PA.FieldPair>] : []),
        <PA.Hint key="ph">{tt('Posts: how many support posts stand under that side of the roof. 2 puts one at each end, in line with the walls; more are spread evenly between, with a beam on top.', 'Stolper: hvor mange bærestolper som står under den siden av taket. 2 gir én i hver ende, i flukt med veggene; flere fordeles jevnt mellom, med en bjelke oppå.')}</PA.Hint>,
        <Stats key="s" rows={[[tt('Top of roof above floor', 'Toppen av taket over gulv'), PP.fmtM(PP.roofHeights(it, items, g).top)], PP.roofHeights(it, items, g).lowEave != null && [tt('Lowest eave (underside)', 'Laveste takfot (underkant)'), PP.fmtM(PP.roofHeights(it, items, g).lowEave)], [tt('Roof area (sloped)', 'Takflate (skrå)'), PP.fmtM2(g.area)], [tt('Area seen from above', 'Areal sett ovenfra'), PP.fmtM2(g.planArea)], [tt('Eaves length', 'Lengde takfot'), PP.fmtM(PP.perimeter(g.E, true))]]} />,
        <PA.Hint key="h">{it.bldg ? tt('This roof follows its building: change the walls and the roof follows. For a T- or L-shaped house, add a roof wing with Roof › Rectangle and give it its own ridge.', 'Dette taket følger bygningen: endrer du veggene, følger taket med. For et T- eller L-formet hus, legg til en takfløy med Tak › Rektangel og gi den eget møne.') : tt('A roof wing drawn by hand. Its outline is the wall line; the overhangs are added outside it.', 'En takfløy tegnet for hånd. Omrisset er vegglinjen; utstikkene legges utenfor.')}</PA.Hint>);
      break;
    }
    case 'bench':
      fields.push(nameField, <NumField key="h" label={tt('Bench height', 'Benkehøyde')} min={1} value={it.height} onCommit={v => U({ height: v })} />,
        <Stats key="s" rows={[[tt('Seat area', 'Sitteflate'), PP.fmtM2(PP.area(it.pts))]]} />,
        <PA.Hint key="hh">{tt('Typical heights: lower bench 40–50 cm, upper bench 90–110 cm. Draw each level as its own bench.', 'Vanlige høyder: nedre benk 40–50 cm, øvre benk 90–110 cm. Tegn hvert nivå som egen benk.')}</PA.Hint>);
      break;
    case 'tub': {
      const north = (project && project.north) || 0, ang = it.stoveAng != null ? it.stoveAng : 90, compAz = ((ang - north) % 360 + 360) % 360;
      const near = Object.keys(PP.CAM_DIRS).reduce((b, k2) => (Math.abs(((PP.CAM_DIRS[k2] - compAz + 540) % 360) - 180) < Math.abs(((PP.CAM_DIRS[b] - compAz + 540) % 360) - 180) ? k2 : b), 'N');
      const exact = Math.abs(((PP.CAM_DIRS[near] - compAz + 540) % 360) - 180) < .5;
      fields.push(nameField, <SelField key="st" label={tt('Status', 'Status')} value={it.status || 'existing'} map={{ existing: ['Existing', 'Eksisterende'], planned: ['Planned (new)', 'Planlagt (ny)'] }} onCommit={v => U({ status: v })} />,
        <PA.FieldPair key="dh"><NumField label={tt('Diameter', 'Diameter')} min={60} value={it.diameter} onCommit={v => U({ diameter: v })} /><NumField label={tt('Height', 'Høyde')} min={30} value={it.height} onCommit={v => U({ height: v })} /></PA.FieldPair>,
        <SelField key="m" label={tt('Tub', 'Stamp')} value={it.material || 'wood'} map={PP.TUB_MATERIALS} onCommit={v => U({ material: v })} />,
        <PA.Field key="dir" label={tt('Stove on the side facing', 'Ovnen står mot')}><PA.Select aria-label={tt('Stove on the side facing', 'Ovnen står mot')} value={exact ? near : '_'} onChange={e => e.target.value !== '_' && U({ stoveAng: PP.round(((PP.CAM_DIRS[e.target.value] + north) % 360 + 360) % 360) })}
          options={[...(exact ? [] : [{ value: '_', label: Math.round(compAz) + '° (' + PP.lbl(PP.CAM_DIR_NAMES[near]) + ')' }]), ...Object.keys(PP.CAM_DIRS).map(k2 => ({ value: k2, label: PP.lbl(PP.CAM_DIR_NAMES[k2]) }))]} /></PA.Field>,
        <PA.FieldPair key="g"><NumField label={tt('Gap to stove', 'Avstand til ovn')} min={0} value={it.gap != null ? it.gap : 25} onCommit={v => U({ gap: v })} /><NumField label={tt('Chimney top', 'Pipetopp')} min={50} value={it.chimney || 220} onCommit={v => U({ chimney: v })} /></PA.FieldPair>,
        <PA.FieldPair key="sw"><NumField label={tt('Stove width', 'Ovnsbredde')} min={10} value={it.stoveW || 45} onCommit={v => U({ stoveW: v })} /><NumField label={tt('Stove depth', 'Ovnsdybde')} min={10} value={it.stoveD || 55} onCommit={v => U({ stoveD: v })} /></PA.FieldPair>,
        <PA.FieldPair key="sh"><NumField label={tt('Stove height', 'Ovnshøyde')} min={10} value={it.stoveH || 85} onCommit={v => U({ stoveH: v })} /><NumField label={tt('Height above ground', 'Høyde over bakken')} min={0} value={it.elevation || 0} onCommit={v => U({ elevation: v })} /></PA.FieldPair>,
        <PA.Hint key="h">{tt('Drag the round handle on the stove to turn it around the tub. Set “Height above ground” if the tub stands on a deck. The chimney top is measured from the ground.', 'Dra det runde håndtaket på ovnen for å flytte den rundt stampen. Sett «Høyde over bakken» hvis stampen står på en platting. Pipetoppen måles fra bakken.')}</PA.Hint>);
      break;
    }
    case 'stove':
      fields.push(nameField, <PA.FieldPair key="wd"><NumField label={tt('Width', 'Bredde')} min={5} value={it.w} onCommit={v => U({ w: v })} /><NumField label={tt('Depth', 'Dybde')} min={5} value={it.d} onCommit={v => U({ d: v })} /></PA.FieldPair>,
        <PA.FieldPair key="ps"><NumField label={tt('Power', 'Effekt')} unit="kW" min={0} value={PP.num(it.power) || 0} onCommit={v => U({ power: v ? String(v) : '' })} /><NumField label={tt('Safety distance', 'Sikkerhetsavstand')} min={0} value={it.safety || 0} onCommit={v => U({ safety: v })} /></PA.FieldPair>,
        <PA.Hint key="sh">{tt('The dashed outline shows the safety distance. Use the minimum distances to walls, ceiling and benches from the stove\'s manual. Rotate 90° swaps width and depth.', 'Den stiplede rammen viser sikkerhetsavstanden. Bruk minsteavstandene til vegg, tak og benker fra ovnens bruksanvisning. Roter 90° bytter bredde og dybde.')}</PA.Hint>);
      break;
    case 'tree':
      { const setSp = v => { // a new tree type brings its usual size and name, unless you already changed them
          const old = PP.treeSpecies(it), oldDef = old ? [old[4], old[5]] : [400, 600], nw = PP.TREE_SPECIES[v], patch = { sp: v };
          if (nw) { patch.kind = nw[2]; if (it.crown === oldDef[0]) patch.crown = nw[4]; if (it.height === oldDef[1]) patch.height = nw[5]; }
          if (!it.name || it.name === PP.treeLabel(it) || Object.values(PP.TREE_KINDS).some(k => k.includes(it.name))) patch.name = nw ? PP.lbl(nw) : PP.lbl(PP.TREE_KINDS[it.kind] || PP.TREE_KINDS.deciduous);
          U(patch); };
        fields.push(nameField,
          <PA.Field key="sp" label={tt('Tree type', 'Treslag')}><PA.Select aria-label={tt('Tree type', 'Treslag')} value={PP.TREE_SPECIES[it.sp] ? it.sp : ''} onChange={e => setSp(e.target.value)}
            options={[{ value: '', label: tt('Other / not set', 'Annet / ikke satt') }, ...Object.keys(PP.TREE_SPECIES).map(k => ({ value: k, label: PP.lbl(PP.TREE_SPECIES[k]) }))]} /></PA.Field>,
          <PA.FieldPair key="fp"><NumField label={tt('Height', 'Høyde')} min={10} value={it.height} onCommit={v => U({ height: v })} /><NumField label={tt('Crown diameter', 'Kronediameter')} min={20} value={it.crown} onCommit={v => U({ crown: v })} /></PA.FieldPair>);
        if (!PP.TREE_SPECIES[it.sp]) fields.push(<SelField key="k" label={tt('Kind', 'Type')} value={it.kind} map={PP.TREE_KINDS} onCommit={v => U({ kind: v })} />,
          <TextField key="spt" label={tt('Species', 'Art')} value={it.species} placeholder={tt('Larch, cherry, hazel...', 'Lerk, kirsebær, hassel...')} onCommit={v => U({ species: v })} />); }
      break;
    case 'boundary':
      fields.push(nameField, <TextField key="pid" label={tt('Property ID', 'Gnr / bnr')} value={it.propertyId} placeholder="Gnr 12 / Bnr 45" onCommit={v => U({ propertyId: v })} />,
        <Stats key="s" rows={[[tt('Property area', 'Tomteareal'), PP.fmtM2(PP.area(it.pts))], [tt('Perimeter', 'Omkrets'), PP.fmtM(PP.perimeter(it.pts, true))]]} />);
      break;
    case 'lease': {
      const r = it.radius, [cx, cy] = it.pts[0];
      fields.push(nameField, <TextField key="pid" label={tt('Property ID', 'Gnr / bnr / fnr')} value={it.propertyId} placeholder="Gnr 12 / Bnr 45 / Fnr 3" onCommit={v => U({ propertyId: v })} />,
        <PA.FieldPair key="fp"><NumField label={tt('Area', 'Areal')} unit="m²" min={1} value={PP.round(PP.circleArea(r) / 1e4)} onCommit={v => U({ radius: PP.radiusForArea(v) })} />
          <NumField label={tt('Radius', 'Radius')} min={50} value={r} onCommit={v => U({ radius: v })} /></PA.FieldPair>,
        <PA.FieldPair key="fp2"><NumField label={tt('Point east (x)', 'Punkt øst (x)')} value={cx} onCommit={v => U({ pts: [[v, cy]] })} /><NumField label={tt('Point south (y)', 'Punkt sør (y)')} value={cy} onCommit={v => U({ pts: [[cx, v]] })} /></PA.FieldPair>,
        <Stats key="s" rows={[[tt('Plot area', 'Tomteareal'), PP.fmtM2(PP.circleArea(r))], [tt('Diameter', 'Diameter'), PP.fmtM(2 * r)], [tt('Circumference', 'Omkrets'), PP.fmtM(2 * Math.PI * r)]]} />,
        <PA.Hint key="h">{tt('A leased plot (festetomt) is often defined as a point in the ground with a circle around it. Changing the area recalculates the radius.', 'En festetomt er ofte definert som et punkt i terrenget med en sirkel rundt. Endrer du arealet, regnes radien ut på nytt.')}</PA.Hint>);
      break;
    }
    case 'dimension': {
      const [a, b] = it.pts, L = PP.dist(a, b);
      fields.push(<PA.FieldPair key="fp"><NumField label={tt('Length', 'Lengde')} min={1} value={L} onCommit={v => U({ pts: [a, [PP.round(a[0] + (b[0] - a[0]) / L * v), PP.round(a[1] + (b[1] - a[1]) / L * v)]] })} />
        <NumField label={tt('Offset', 'Avstand')} value={it.offset} onCommit={v => U({ offset: v })} /></PA.FieldPair>,
        <PA.Hint key="h">{tt('Changing the length moves the end point. Drag the green handle to move the measurement line.', 'Endring av lengden flytter sluttpunktet. Dra det grønne håndtaket for å flytte mållinjen.')}</PA.Hint>);
      break;
    }
    case 'label':
      fields.push(<TextField key="t" label={tt('Text', 'Tekst')} value={it.text} onCommit={v => U({ text: v })} />, <NumField key="s" label={tt('Text height', 'Teksthøyde')} min={5} value={it.size} onCommit={v => U({ size: v })} />);
      break;
  }
  return <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
    <PA.SectionHeading flush trailing={<PA.Badge tone={it.status === 'planned' && (it.type === 'building' || it.type === 'tub' || it.material === 'deck') ? 'accent' : 'default'}>{PP.typeName(it.type)}</PA.Badge>}>{tt('Properties', 'Egenskaper')}</PA.SectionHeading>
    {fields}
    {it.type === 'roof' ? null : it.pts && PP.isOrtho(it) ? <OrthoEditor it={it} onUpdate={U} /> : <>
      {it.pts && PP.nearOrtho(it) && <PA.Button size="sm" icon="Grid2X2" onClick={() => { const r = PP.makeOrtho(it); if (!r.error) U(r); }}>{tt('Make right-angled', 'Gjør rettvinklet')}</PA.Button>}
      {it.pts && it.pts.length > 1 && it.type !== 'dimension' && <SegmentEditor it={it} onUpdate={U} />}
    </>}
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
      <PA.Button size="sm" icon="Scan" onClick={() => onZoom(it.id)}>{tt('Zoom to', 'Zoom til')}</PA.Button>
      <PA.Button size="sm" icon="Copy" onClick={onDuplicate}>{tt('Duplicate', 'Dupliser')}</PA.Button>
      {it.pts && it.type !== 'tree' && it.type !== 'lease' && it.type !== 'roof' && <PA.Button size="sm" icon="RotateCw" onClick={onRotate}>{tt('Rotate 90°', 'Roter 90°')}</PA.Button>}
      <PA.Button size="sm" variant="danger" icon="Trash2" onClick={onDelete}>{tt('Delete', 'Slett')}</PA.Button>
    </div>
    {it.type === 'building' && <PA.Hint>{tt('Deleting a building also removes its doors and windows.', 'Sletting av en bygning fjerner også dørene og vinduene.')}</PA.Hint>}
  </div>;
}

export function SiteSummary({ items }) {
  const sum = f => items.filter(f).reduce((s, i) => s + PP.area(i.pts), 0);
  const bd = items.find(i => i.type === 'boundary') || items.find(i => i.type === 'lease'), tomt = PP.siteArea(items), bya = sum(i => i.type === 'building'), planned = sum(i => i.type === 'building' && i.status === 'planned');
  const mat = m => sum(i => i.type === 'surface' && i.material === m);
  const pdeck = sum(i => i.type === 'surface' && i.material === 'deck' && i.status === 'planned');
  return <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
    <PA.SectionHeading flush>{tt('Site summary', 'Oppsummering')}</PA.SectionHeading>
    <Stats rows={[bd && [tt('Property area', 'Tomteareal'), PP.fmtM2(tomt)], [tt('Built footprint (BYA)', 'Bebygd areal (BYA)'), PP.fmtM2(bya)], bd && ['%-BYA', (bya / tomt * 100).toFixed(1).replace('.', PP.lang === 'no' ? ',' : '.') + ' %'],
      planned > 0 && [tt('Planned (new)', 'Planlagt (ny)'), PP.fmtM2(planned)], (mat('deck') - pdeck) > 0 && [PP.lbl(PP.MATERIALS.deck), PP.fmtM2(mat('deck') - pdeck)], pdeck > 0 && [tt('Deck, planned (new)', 'Platting, planlagt (ny)'), PP.fmtM2(pdeck)], (mat('cobble') + mat('slabs')) > 0 && [tt('Paving', 'Belegg'), PP.fmtM2(mat('cobble') + mat('slabs'))], mat('lawn') > 0 && [PP.lbl(PP.MATERIALS.lawn), PP.fmtM2(mat('lawn'))]]} />
    <PA.Hint>{tt('BYA here is the drawn footprint of all buildings. Check your municipal plan for what counts toward BYA, such as decks above 50 cm.', 'BYA her er tegnet fotavtrykk for alle bygninger. Sjekk kommuneplanen for hva som teller med i BYA, for eksempel terrasser over 50 cm.')}</PA.Hint>
    <PA.Hint>{tt('Select an object in the drawing or the explorer to edit it.', 'Velg et objekt i tegningen eller utforskeren for å redigere det.')}</PA.Hint>
  </div>;
}

// ---- 3D render: builds a prompt (plus a plan image) to paste into an image model such as ChatGPT
export const PALETTE_PRESETS = [
  ['Falu red & white', 'Rød og hvit', '#8E2B22', '#F4F2EC'], ['Tar black & natural wood', 'Tjæresort og tre', '#22201E', '#C8B48E'], ['White & black', 'Hvit og sort', '#F2F0EA', '#1F2328'],
  ['Ochre & white', 'Oker og hvit', '#C7922F', '#F4F2EC'], ['Grey-green & white', 'Grågrønn og hvit', '#6E7F6A', '#EDEBE4'], ['Weathered wood & black', 'Grånet tre og sort', '#9C9182', '#2B2A28'],
];
export function ColorField({ label, value, onChange, auto }) {
  const id = React.useId ? React.useId() : 'c' + label;
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
    <label htmlFor={id} style={{ fontSize: 11, color: 'var(--muted)' }}>{label}</label>
    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
      <input id={id} type="color" value={value || auto || '#888888'} onChange={e => onChange(e.target.value)} style={{ width: 34, height: 28, padding: 0, border: '1px solid var(--border)', borderRadius: 3, background: 'none', cursor: 'pointer' }} />
      <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: value ? 'var(--text)' : 'var(--muted)', lineHeight: 1.3 }}>{value ? PP.colorName(value) : tt('auto: ', 'auto: ') + PP.colorName(auto)}<br />{(value || auto || '').toUpperCase()}</span>
    </div>
  </div>;
}
// ---- before/after: a photo of today under a render, with a divider to drag
export function CompareSlider({ before, after, onSave }) {
  const [pos, setPos] = React.useState(50), [ratio, setRatio] = React.useState(1.5), box = React.useRef(null), drag = React.useRef(false);
  const at = e => { const r = box.current.getBoundingClientRect(); setPos(Math.max(0, Math.min(100, Math.round((e.clientX - r.left) / r.width * 1000) / 10))); };
  const tag = { position: 'absolute', top: 8, font: '600 11px var(--font-ui)', padding: '2px 7px', borderRadius: 3, background: 'rgba(0,0,0,.6)', color: '#fff', pointerEvents: 'none' };
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
    <div ref={box} onPointerDown={e => { drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); at(e); }} onPointerMove={e => { if (drag.current) at(e); }} onPointerUp={() => { drag.current = false; }}
      style={{ position: 'relative', width: '100%', aspectRatio: String(ratio), overflow: 'hidden', borderRadius: 4, border: '1px solid var(--border)', userSelect: 'none', touchAction: 'none', cursor: 'ew-resize', background: '#000' }}>
      <img src={before} alt={tt('Today (photo)', 'I dag (bilde)')} draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
      <img src={after} alt={tt('Planned (render)', 'Planlagt (bilde)')} draggable={false} onLoad={e => { const i = e.currentTarget; if (i.naturalWidth) setRatio(i.naturalWidth / i.naturalHeight); }}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', clipPath: `inset(0 0 0 ${pos}%)` }} />
      <div aria-hidden="true" style={{ position: 'absolute', top: 0, bottom: 0, left: pos + '%', width: 2, marginLeft: -1, background: '#fff', boxShadow: '0 0 6px rgba(0,0,0,.6)', pointerEvents: 'none' }}>
        <div style={{ position: 'absolute', top: '50%', left: 1, width: 30, height: 30, margin: '-15px 0 0 -15px', borderRadius: '50%', background: '#fff', boxShadow: '0 1px 6px rgba(0,0,0,.5)', display: 'grid', placeItems: 'center', color: '#222', font: '700 13px var(--font-ui)' }}>‹ ›</div>
      </div>
      <span style={{ ...tag, left: 8 }}>{tt('Today', 'I dag')}</span>
      <span style={{ ...tag, right: 8 }}>{tt('Planned', 'Planlagt')}</span>
    </div>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <input type="range" min={0} max={100} step={0.5} value={pos} onChange={e => setPos(+e.target.value)} aria-label={tt('Divider: left shows today, right shows the plan', 'Skillelinje: venstre viser i dag, høyre viser planen')} style={{ flex: 1 }} />
      {onSave && <PA.Button size="sm" variant="ghost" icon="Download" onClick={() => onSave(pos)}>{tt('Save comparison', 'Lagre sammenligning')}</PA.Button>}
    </div>
  </div>;
}

// ---- lining the 3D model up with a photo: click known corners of the existing buildings in the photo, and the camera is worked out
// points you can recognise in a photo: wall corners at the bottom and top, and the ends of the roof ridge (world: x, -y, z)
function alignPoints(project) {
  const items = project.items, north = project.north || 0, out = [];
  const bs = items.filter(i => i.type === 'building' && i.pts && i.pts.length > 2 && !PP.isPlanned(i, items)).sort((a, b) => PP.area(b.pts) - PP.area(a.pts)).slice(0, 2);
  bs.forEach(b => {
    const bb0 = PP.bbox(b.pts), focus = [(bb0[0] + bb0[2]) / 2, -(bb0[1] + bb0[3]) / 2, Math.max(bb0[2] - bb0[0], bb0[3] - bb0[1])];
    const fh = PP.foundH(b), c = PP.centroid(b.pts), r = items.find(x => x.type === 'roof' && x.bldg === b.id), g = r && PP.roofGeom(r, items), mono = g && g.type === 'mono';
    b.pts.forEach((pt, k) => { const where = PP.compassOf([pt[0] - c[0], pt[1] - c[1]], north);
      out.push({ key: b.id + ':b' + k, label: tt(`“${b.name}”: ${where} corner, bottom of the wall`, `«${b.name}»: hjørnet mot ${where}, nederst på veggen`), p: [pt[0], -pt[1], fh], focus });
      if (!mono) out.push({ key: b.id + ':t' + k, label: tt(`“${b.name}”: ${where} corner, top of the wall (under the roof)`, `«${b.name}»: hjørnet mot ${where}, øverst på veggen (under taket)`), p: [pt[0], -pt[1], fh + b.height], focus }); });
    if (g && g.ridge) { const top = PP.roofHeights(r, items, g).top; g.ridge.forEach((pt, k) => out.push({ key: b.id + ':r' + k, label: tt(`“${b.name}”: ${PP.compassOf([pt[0] - c[0], pt[1] - c[1]], north)} end of the roof ridge`, `«${b.name}»: mønet, enden mot ${PP.compassOf([pt[0] - c[0], pt[1] - c[1]], north)}`), p: [pt[0], -pt[1], fh + top], focus })); }
  });
  return out;
}
export function PhotoAligner({ photo, data, project, cam, onCam, width, startCam, onExit, onRender, canRender, busy }) {
  const north = project.north || 0, cands = React.useMemo(() => alignPoints(project), [project.items, project.north]);
  const [ratio, setRatio] = React.useState(1.5), [op, setOp] = React.useState(.6), [skip, setSkip] = React.useState([]), [fit, setFit] = React.useState(null);
  const [picks, setPicks] = React.useState(() => (cam && cam.picks) || {}), [mode, setMode] = React.useState(() => (cam && cam.picks && Object.keys(cam.picks).length >= 4 ? 'check' : 'points'));
  const cur = cands.find(c => !picks[c.key] && !skip.includes(c.key)), n = Object.keys(picks).length;
  const h = Math.min(Math.round(width / ratio), 520), w = Math.round(h * ratio);
  const solveWith = pk => { const pairs = cands.filter(c => pk[c.key]).map(c => ({ p: c.p, q: pk[c.key] }));
    if (pairs.length < 4) { setFit(null); onCam({ ...cam, picks: pk }); return; }
    const r = plan3dSolveCamera(data.scene, north, pairs, ratio, cam && cam.picks ? cam : null); if (r) { setFit(r); onCam({ ...r.cam, picks: pk }); } };
  const click = e => { if (mode !== 'points' || !cur) return; const b = e.currentTarget.getBoundingClientRect(), pk = { ...picks, [cur.key]: [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height] }; setPicks(pk); solveWith(pk); };
  const undo = () => { const ks = Object.keys(picks); if (!ks.length) return; const pk = { ...picks }; delete pk[ks[ks.length - 1]]; setPicks(pk); solveWith(pk); };
  // the small picture that shows which corner to click: aimed at that building, and it can be turned
  const aimAt = (c, az, el) => c && c.focus ? { az, el, dist: c.focus[2] * 2.4 + 400, fov: 34, tx: c.focus[0] - data.scene.center[0], ty: c.focus[1] - data.scene.center[1], tz: -60 } : startCam;
  const [thumb, setThumb] = React.useState(() => aimAt(cur || cands[0], startCam.az, 32)), focusKey = cur && cur.focus ? cur.focus.join(',') : '';
  React.useEffect(() => { if (cur) setThumb(t => aimAt(cur, t.az, t.el)); }, [focusKey]);
  const solvedOnce = React.useRef(false);
  React.useEffect(() => { if (n >= 4 && !solvedOnce.current && cam) { solvedOnce.current = true; setThumb(t => aimAt(cur || cands[0], cam.az, Math.max(15, Math.min(60, cam.el)))); } }, [n >= 4]);
  const liveErr = n >= 4 && cam ? (() => { const e = cands.filter(c => picks[c.key]).map(c => { const s = plan3dProject(data.scene, cam, north, ratio, 1, c.p), q = picks[c.key]; return s ? Math.hypot(s[0] - q[0] * ratio, s[1] - q[1]) : 1; }); return Math.sqrt(e.reduce((a, v) => a + v * v, 0) / e.length); })() : null;
  const solved = n >= 4, TW = 280, TH = 180, dot = cur && plan3dProject(data.scene, thumb, north, TW, TH, cur.p);
  const seg = on => ({ padding: '4px 10px', font: 'inherit', fontSize: 12, cursor: 'pointer', color: on ? 'var(--text)' : 'var(--text-muted)', background: on ? 'var(--accent-soft)' : 'transparent', border: '1px solid ' + (on ? 'var(--accent)' : 'var(--border)') });
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
    <div role="group" aria-label={tt('How to line up', 'Hvordan tilpasse')} style={{ display: 'flex', alignItems: 'center', gap: 0 }}>
      <button type="button" aria-pressed={mode === 'points'} onClick={() => setMode('points')} style={{ ...seg(mode === 'points'), borderRadius: '4px 0 0 4px' }}>{tt('1. Click corners', '1. Klikk hjørner')}</button>
      <button type="button" aria-pressed={mode === 'check'} disabled={!solved} onClick={() => setMode('check')} style={{ ...seg(mode === 'check'), borderRadius: '0 4px 4px 0', marginLeft: -1, opacity: solved ? 1 : .5 }}>{tt('2. Check and fine-tune', '2. Kontroller og finjuster')}</button>
      <span style={{ flex: 1 }}></span>
      <span role="status" style={{ fontSize: 12, color: 'var(--text-muted)' }}>{n < 4 ? tt(`${n} of at least 4 corners`, `${n} av minst 4 hjørner`) : tt(`Lined up and saved · ${n} corners · about ${Math.max(1, Math.round(liveErr * h))} px off`, `Tilpasset og lagret · ${n} hjørner · ca. ${Math.max(1, Math.round(liveErr * h))} px avvik`) + (n < 6 ? tt(' · 1–2 more corners make it more reliable', ' · 1–2 hjørner til gjør det sikrere') : '')}</span>
    </div>
    {mode === 'points' && <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
      {cur ? <>
        <div style={{ position: 'relative', width: TW, height: TH, flexShrink: 0, border: '1px solid var(--border)', borderRadius: 4, overflow: 'hidden', lineHeight: 0 }} title={tt('Drag to turn', 'Dra for å snu')}>
          <Plan3DCanvas data={data} cam={thumb} north={north} width={TW} height={TH} onCam={setThumb} interactive />
          {dot && <span aria-hidden="true" style={{ position: 'absolute', pointerEvents: 'none', left: dot[0] - 7, top: dot[1] - 7, width: 14, height: 14, borderRadius: '50%', border: '3px solid #ff3b30', boxShadow: '0 0 0 2px #fff' }}></span>}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minWidth: 220 }}>
          <div style={{ fontSize: 13, fontWeight: 600 }}>{tt('Click this point in the photo:', 'Klikk på dette punktet i bildet:')}</div>
          <div style={{ fontSize: 12 }}>{cur.label}</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <PA.Button size="sm" onClick={() => setSkip(s => [...s, cur.key])}>{tt('Not visible: skip', 'Ikke synlig: hopp over')}</PA.Button>
            <PA.Button size="sm" variant="ghost" disabled={!n} onClick={undo}>{tt('Undo last', 'Angre siste')}</PA.Button>
            <PA.Button size="sm" variant="ghost" disabled={!n && !skip.length} onClick={() => { setPicks({}); setSkip([]); setFit(null); }}>{tt('Start over', 'Begynn på nytt')}</PA.Button>
          </div>
        </div></>
        : <div style={{ fontSize: 12, flex: 1 }}>{tt('No more corners to click.', 'Ingen flere hjørner å klikke.')} <a href="#" onClick={e => { e.preventDefault(); setSkip([]); }}>{tt('Show the skipped ones again', 'Vis de overhoppede igjen')}</a></div>}
      {solved && <PA.Button size="sm" variant="primary" onClick={() => setMode('check')}>{tt('Check the result', 'Kontroller resultatet')}</PA.Button>}
    </div>}
    <div onClick={click} style={{ position: 'relative', width: w, height: h, alignSelf: 'center', border: '1px solid var(--border)', borderRadius: 4, overflow: 'hidden', lineHeight: 0, background: '#000', cursor: mode === 'points' && cur ? 'crosshair' : 'default' }}>
      <img src={photo.url} alt={tt('Photo to line up with', 'Bildet som skal tilpasses')} draggable={false} onLoad={e => { const i = e.currentTarget; if (i.naturalWidth) setRatio(i.naturalWidth / i.naturalHeight); }} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'fill' }} />
      {solved && <div style={{ position: 'absolute', inset: 0, opacity: mode === 'check' ? op : .35, pointerEvents: mode === 'check' ? 'auto' : 'none' }}><Plan3DCanvas data={data} cam={cam} north={north} width={w} height={h} onCam={c => onCam({ ...c, picks })} interactive={mode === 'check'} transparent /></div>}
      {cands.filter(c => picks[c.key]).map((c, i) => { const q = picks[c.key], s = solved && plan3dProject(data.scene, cam, north, w, h, c.p); return <React.Fragment key={c.key}>
        {s && <span aria-hidden="true" style={{ position: 'absolute', left: s[0] - 6, top: s[1] - 6, width: 12, height: 12, borderRadius: '50%', border: '2px solid #34c759', pointerEvents: 'none' }}></span>}
        <span aria-hidden="true" style={{ position: 'absolute', left: q[0] * w - 9, top: q[1] * h - 9, width: 18, height: 18, borderRadius: '50%', background: '#ff3b30', color: '#fff', font: '700 10px/18px var(--font-ui)', textAlign: 'center', boxShadow: '0 0 0 2px #fff', pointerEvents: 'none' }}>{Object.keys(picks).indexOf(c.key) + 1}</span>
      </React.Fragment>; })}
    </div>
    {mode === 'check' && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center' }}>
      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-muted)' }}>{tt('Model', 'Modell')}<input type="range" min={.15} max={1} step={.05} value={op} onChange={e => setOp(+e.target.value)} aria-label={tt('How visible the model is', 'Hvor synlig modellen er')} /></label>
      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-muted)' }}>{tt('Lens (wide ↔ zoom)', 'Objektiv (vid ↔ zoom)')}<input type="range" min={20} max={100} step={1} value={120 - (cam.fov || 50)} onChange={e => onCam({ ...cam, fov: 120 - +e.target.value })} aria-label={tt('Lens', 'Objektiv')} /><span style={{ fontFamily: 'var(--font-mono)', minWidth: 30 }}>{Math.round(cam.fov || 50)}°</span></label>
    </div>}
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <PA.Hint>{mode === 'points' ? tt('Each red dot is where you clicked; the green rings show where the model puts that corner once there are 4 or more. More corners, spread over the whole building and including some at the top of the walls, give a better fit. Skip corners hidden by trees.', 'Hver røde prikk er der du klikket; de grønne ringene viser hvor modellen legger hjørnet når det er 4 eller flere. Flere hjørner, spredt over hele bygningen og noen øverst på veggene, gir bedre treff. Hopp over hjørner som er skjult av trær.')
        : tt('The model is drawn see-through on the photo. If it is slightly off, drag to turn it, Shift+drag (or right-drag) to move it, and scroll to move closer. It is saved with the project.', 'Modellen er tegnet gjennomsiktig over bildet. Er den litt feil, dra for å snu, Shift+dra (eller høyreklikk og dra) for å flytte, og rull for å gå nærmere. Det lagres med prosjektet.')}</PA.Hint>
      <span style={{ flex: 1 }}></span>
      <PA.Button size="sm" variant="ghost" onClick={onExit}>{tt('Back to the free 3D view', 'Tilbake til fri 3D-visning')}</PA.Button>
      {canRender && <PA.Button size="sm" variant="primary" icon="Sparkles" disabled={!solved || busy} onClick={onRender}>{tt('Add the plan to this photo', 'Legg planen inn i dette bildet')}</PA.Button>}
    </div>
  </div>;
}

export const RENDER_TABS = [['model', '3D model', '3D-modell', 'Shapes'], ['scene', 'Scene', 'Motiv', 'Compass'], ['colours', 'Colours', 'Farger', 'Sun'], ['images', 'Images', 'Bilder', 'Layers'], ['render', 'Render', 'Lag bilde', 'Sparkles'], ['prompt', 'Prompt', 'Beskrivelse', 'FileText']];
export function RenderDialog({ project, ai, onAi, onProject, onNote, onSettings, aiCfg, onAiCfg, keysTick, imagesTick, hidden, onClose, onBusy }) {
  const [tab, setTabRaw] = React.useState(() => { try { const v = localStorage.getItem('tomteplan.renderTab'); return RENDER_TABS.some(r => r[0] === v) ? v : 'model'; } catch (e) { return 'model'; } });
  const setTab = v => { setTabRaw(v); try { localStorage.setItem('tomteplan.renderTab', v); } catch (e) {} };
  const hiddenRef = React.useRef(hidden); hiddenRef.current = hidden;
  const loc = project.location || {}, pal = { ...PP.PALETTE_DEFAULT, ...(project.palette || {}) };
  const [locTxt, setLocTxt] = React.useState(loc.lat != null ? loc.lat + ', ' + loc.lng : '');
  React.useEffect(() => { setLocTxt(loc.lat != null ? loc.lat + ', ' + loc.lng : ''); }, [loc.lat, loc.lng]);
  const parsed = PP.parseLatLng(locTxt), setPal = p => onProject({ palette: { ...pal, ...p } });
  const photoKey = imageScope(project), [photos, setPhotos] = React.useState([]), [dropOn, setDropOn] = React.useState(false), fileRef = React.useRef(null);
  React.useEffect(() => { let live = true; photoStore.list(photoKey).then(l => { if (!live) return; setPhotos(l.filter(p => !p.kind)); setResults(l.filter(p => p.kind === 'render').reverse().map(p => ({ ...p, at: new Date(p.at) }))); }); return () => { live = false; }; }, [photoKey, imagesTick]);
  const addPhotos = async files => {
    const list = [...files].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name)), room = PHOTO_MAX - photos.length, added = [];
    if (!list.length) return;
    let bad = 0;
    for (const f of list.slice(0, Math.max(0, room))) { try { const p = { id: 'ph' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), project: photoKey, name: f.name, note: '', at: Date.now() + added.length, url: await shrinkPhoto(f) }; added.push(p); photoStore.put(p); } catch (e) { bad++; } }
    if (added.length) setPhotos(ps => [...ps, ...added]);
    if (bad) onNote(tt(`${bad} photo${bad > 1 ? 's' : ''} could not be read. iPhone HEIC photos may need converting to JPG first (or set the camera to “Most compatible”).`, `${bad} bilde${bad > 1 ? 'r' : ''} kunne ikke leses. HEIC-bilder fra iPhone må kanskje gjøres om til JPG først (eller sett kameraet til «Mest kompatibel»).`), true);
    if (list.length > room) onNote(tt(`Up to ${PHOTO_MAX} photos. The rest were left out.`, `Opptil ${PHOTO_MAX} bilder. Resten ble utelatt.`), true);
  };
  const setPhoto = (id, patch) => setPhotos(ps => ps.map(p => { if (p.id !== id) return p; const n = { ...p, ...patch }; photoStore.put(n); return n; }));
  const delPhoto = id => { photoStore.del(id); setPhotos(ps => ps.filter(p => p.id !== id)); };
  const prompt = React.useMemo(() => PP.renderPrompt(project, ai, photos), [project, ai, photos, PP.lang]);
  const svgRef = React.useRef(null), taRef = React.useRef(null);
  const bb = React.useMemo(() => { const bs = project.items.map(i => itemBBox(i, project.items)).filter(Boolean); if (!bs.length) return [0, 0, 1000, 750]; return [Math.min(...bs.map(b => b[0])), Math.min(...bs.map(b => b[1])), Math.max(...bs.map(b => b[2])), Math.max(...bs.map(b => b[3]))]; }, [project.items]);
  const vw = bb[2] - bb[0] + 200, vh = bb[3] - bb[1] + 200;
  const cov = (project.items.find(i => i.type === 'roof') || {}).covering, roofAuto = cov ? PP.COVER_COLOR[cov] : '#3F444C';
  const CAMS = { aerial: ['Bird’s-eye', 'Fugleperspektiv'], eye: ['Eye level', 'I øyehøyde'], interior: ['Interior', 'Interiør'] };
  const STY = { photo: ['Photorealistic', 'Fotorealistisk'], model: ['White architectural model', 'Hvit arkitektmodell'], sketch: ['Hand sketch', 'Håndskisse'] };
  const LIGHT = { summer: ['Summer afternoon', 'Sommerettermiddag'], autumn: ['Autumn', 'Høst'], winter: ['Winter with snow', 'Vinter med snø'], evening: ['Evening light', 'Kveldslys'] };
  const copy = () => {
    const done = () => onNote(tt('Prompt copied. Paste it into ChatGPT together with the plan image.', 'Beskrivelsen er kopiert. Lim den inn i ChatGPT sammen med planbildet.'));
    const fallback = () => { try { taRef.current.focus(); taRef.current.select(); if (document.execCommand('copy')) done(); else throw 0; } catch (e) { onNote(tt('Copying is blocked here. The prompt text is selected: press Ctrl+C (Cmd+C on Mac).', 'Kopiering er blokkert her. Teksten er merket: trykk Ctrl+C (Cmd+C på Mac).'), true); } };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(prompt).then(done, fallback); else fallback();
  };
  const sec = { display: 'flex', flexDirection: 'column', gap: 8 };
  const anyPlanned = PP.hasPlanned(project.items), hl = ai.highlight === 'planned' && anyPlanned;
  const d3 = usePlan3D(project, undefined, hl), [cam3, setCam3] = React.useState(() => plan3dCamFromAi(ai, d3.scene.size));
  // the angle in the 3D model tab is the one the prompt and the render use
  const nearestDir = az => Object.keys(PP.CAM_DIRS).reduce((b, k) => (Math.abs(((PP.CAM_DIRS[k] - az + 540) % 360) - 180) < Math.abs(((PP.CAM_DIRS[b] - az + 540) % 360) - 180) ? k : b), 'N');
  const camFirst = React.useRef(true);
  React.useEffect(() => { if (camFirst.current) { camFirst.current = false; return; }
    const h = setTimeout(() => onAi({ az: Math.round(cam3.az), el: Math.round(cam3.el), dist: Math.round(cam3.dist), dir: nearestDir(cam3.az), camera: cam3.el < 15 ? 'eye' : 'aerial' }), 250); return () => clearTimeout(h); }, [cam3.az, cam3.el, cam3.dist]);
  const modelBox = React.useRef(null), [modelW, setModelW] = React.useState(980);
  React.useEffect(() => { const el = modelBox.current; if (!el || typeof ResizeObserver === 'undefined') return; const ro = new ResizeObserver(() => setModelW(Math.max(320, Math.floor(el.clientWidth)))); ro.observe(el); return () => ro.disconnect(); }, [tab, hidden]);
  // ---- lining the 3D model up with a photo: the camera is kept per photo in the project
  // a photo counts as lined up once 4 or more corners were clicked (or it was lined up by hand before corners existed)
  const aligns = Object.fromEntries(Object.entries(project.photoAlign || {}).filter(([, a]) => a && (!a.picks || Object.keys(a.picks).length >= 4))), [alignId, setAlignId] = React.useState(null), [alignCam, setAlignCam] = React.useState(null), [alignRatio, setAlignRatio] = React.useState(1.5), [alignOp, setAlignOp] = React.useState(.6);
  const alignPhoto = alignId ? photos.find(x => x.id === alignId) : null;
  const startAlign = id => { setAlignId(id); setAlignCam(id ? ((project.photoAlign || {})[id] || { az: cam3.az, el: cam3.el, dist: cam3.dist, fov: 50 }) : null); if (id) setTab('model'); };
  // saving the camera: after a short pause, and at once when Done is clicked, a picture is made or the dialog closes
  const projRef = React.useRef(project); projRef.current = project;
  const pendingAlign = React.useRef(null);
  const flushAlign = () => { const pa = pendingAlign.current; if (!pa) return; pendingAlign.current = null; onProject({ photoAlign: { ...(projRef.current.photoAlign || {}), [pa.id]: pa.cam } }); };
  React.useEffect(() => { if (!alignId || !alignCam) return;
    const r = v => Math.round((v || 0) * 10) / 10, c = { az: r(alignCam.az), el: r(alignCam.el), dist: Math.round(alignCam.dist), fov: r(alignCam.fov || 50), tx: Math.round(alignCam.tx || 0), ty: Math.round(alignCam.ty || 0), tz: Math.round(alignCam.tz || 0), ...(alignCam.picks ? { picks: alignCam.picks } : {}) };
    if (JSON.stringify(c) === JSON.stringify((projRef.current.photoAlign || {})[alignId])) return;
    pendingAlign.current = { id: alignId, cam: c }; const h = setTimeout(flushAlign, 500); return () => clearTimeout(h); }, [alignCam]);
  React.useEffect(() => () => flushAlign(), []);
  const validAlign = a => !!a && (!a.picks || Object.keys(a.picks).length >= 4);
  const alignOf = id => { const pa = pendingAlign.current; const a = pa && pa.id === id ? pa.cam : (project.photoAlign || {})[id]; return validAlign(a) ? a : null; };
  // the images for a picture made on top of a photo: the photo, then the guide (lined up) or the 3D model, the plan, other photos
  // lined up: 1 the photo with the new parts drawn in (the picture the model edits), 2 the clean photo, 3 the plan, then other photos.
  // not lined up: 1 the photo, 2 the 3D model, 3 the plan, then other photos.
  const photoInputs = async (view, others, cam) => {
    const al = alignOf(view.id), pb = await urlBlob(view.url), imgs = [];
    let sentUrl = null;
    if (al) { const gb = await plan3dGuideBlob(d3, al, project.north || 0, pb); imgs.push(gb, pb); sentUrl = URL.createObjectURL(gb); }
    else { imgs.push(pb); if (ai.use3d !== false) imgs.push(await plan3dBlob(d3, cam || cam3, project.north || 0)); }
    imgs.push(await planBlob()); for (const ph of others) imgs.push(await urlBlob(ph.url));
    return { imgs, mode: al ? 'guide' : true, sentUrl };
  };
  const save3d = () => plan3dBlob(d3, cam3, project.north || 0).then(b => { const n = fileBase + ' - 3D ' + nearestDir(cam3.az) + '.png'; saveBlob(b, n); onNote(tt('3D image saved to your downloads as ', '3D-bildet er lagret i nedlastinger som ') + n + '.'); });
  const fileBase = (project.name || 'plan').replace(/[^\wæøåÆØÅ .-]+/g, '');
  const saveBlob = (b, name) => planSaveFile(b, name);
  const planBlob = () => new Promise((res, rej) => {
    const svg = svgRef.current; if (!svg) return rej(new Error('no plan'));
    const W = 2000, H = Math.round(W * vh / vw), clone = svg.cloneNode(true);
    clone.setAttribute('width', W); clone.setAttribute('height', H); clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); clone.style.maxHeight = 'none';
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' })), img = new Image();
    img.onload = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(img, 0, 0, W, H); URL.revokeObjectURL(url);
      c.toBlob(b => (b ? res(b) : rej(new Error('png'))), 'image/png'); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('svg')); };
    img.src = url;
  });
  const downloadImage = () => planBlob().then(b => { saveBlob(b, fileBase + ' - plan.png'); onNote(tt('Plan image saved to your downloads as ', 'Planbildet er lagret i nedlastinger som ') + fileBase + ' - plan.png.'); },
    () => onNote(tt('Could not make the plan image in this browser. Use Print / PDF instead.', 'Klarte ikke å lage planbildet i denne nettleseren. Bruk Skriv ut / PDF i stedet.'), true));
  // ---- render through the API: providers and models come from the API, the key from the browser's key vault
  const cfg = aiCfg || {}, [job, setJob] = React.useState(null), [results, setResults] = React.useState([]), [big, setBig] = React.useState(null), [, tick] = React.useState(0);
  const [providers, setProviders] = React.useState(null), [provErr, setProvErr] = React.useState(false), [keys, setKeys] = React.useState([]);
  const loadProviders = refresh => { setProvErr(false); renderProviders(refresh).then(setProviders, () => { setProviders(null); setProvErr(true); }); };
  React.useEffect(() => { loadProviders(false); }, []);
  React.useEffect(() => { let live = true; keyVault.list().then(l => { if (live) setKeys(l); }); return () => { live = false; }; }, [keysTick]);
  const prov = providers && (providers.find(p => p.id === cfg.provider) || providers[0]), model = prov && (prov.models.find(m => m.id === cfg.model) || prov.models.find(m => m.id === prov.defaultModel) || prov.models[0]);
  const keyInfo = prov && keys.find(k => k.provider === prov.id), quality = model && model.qualities.includes(cfg.quality) ? cfg.quality : 'auto';
  React.useEffect(() => { if (!job) return; const h = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(h); }, [job]);
  const inputs = async () => { const imgs = []; if (ai.use3d !== false) imgs.push(await plan3dBlob(d3, cam3, project.north || 0)); imgs.push(await planBlob());
    for (const p of photos) imgs.push(await urlBlob(p.url)); return imgs; };
  // the photo a render was made to match goes first among the photos, so it is always sent and has a fixed number
  const photosFor = (view, extra = 0) => { const use3d = ai.use3d !== false, room = model ? Math.max(0, model.maxReferenceImages - (use3d ? 2 : 1) - extra) : photos.length;
    const list = view ? [view, ...photos.filter(x => x.id !== view.id)] : photos; return { sent: list.slice(0, room), k: view ? (use3d ? 3 : 2) : 0 }; };
  // for a photo: the size the model offers that is closest to the photo's shape, so the two frames match
  const sizeFor = async view => { const land = model.sizes.includes('1536x1024') ? '1536x1024' : model.sizes[0]; if (!view) return land;
    const img = await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = view.url; });
    if (!img || !img.naturalWidth) return land; const want = Math.log(img.naturalWidth / img.naturalHeight);
    return model.sizes.map(s => { const [w, h] = s.split('x').map(Number); return { s, d: w && h ? Math.abs(Math.log(w / h) - want) : 9 }; }).sort((a, b) => a.d - b.d)[0].s; };
  const render = async view => {
    if (!prov || !model) return;
    if (!keyInfo) { onSettings(prov.id); return; }
    view = view && view.url ? view : null;
    const ctl = new AbortController(), t0 = Date.now(); setJob({ start: t0, ctl, err: null }); setTab('render');
    try {
      const { sent } = photosFor(view), use3d = ai.use3d !== false;
      // photo mode: the photo goes first, as the picture to edit
      let imgs = [], mode = false, sentUrl = null;
      if (view) ({ imgs, mode, sentUrl } = await photoInputs(view, sent.slice(1)));
      else { if (use3d) imgs.push(await plan3dBlob(d3, cam3, project.north || 0)); imgs.push(await planBlob()); for (const ph of sent) imgs.push(await urlBlob(ph.url)); }
      const dir = view || ai.camera === 'interior' ? '' : ai.dir || 'SW';
      const made = await renderImage({ provider: prov.id, model: model.id, quality, size: await sizeFor(view), prompt: view ? PP.photoEditPrompt(project, ai, sent.slice(1), mode === 'guide') : PP.renderPrompt(project, ai, sent), images: imgs, direction: dir,
        projectId: serverProject(), localScope: photoKey, signal: ctl.signal });
      const out = made.map(m => ({ ...m, cam: { az: cam3.az, el: cam3.el, dist: cam3.dist }, ...(view ? { pair: view.id } : {}), ...(sentUrl ? { sentUrl } : {}) }));
      out.filter(m => !m.saved).forEach(({ sentUrl: _s, ...m }) => photoStore.put(m));
      const shown = out.map(m => ({ ...m, at: new Date(m.at) }));
      setResults(r => [...shown, ...r]); setFocus(shown[0] || null); if (view) setCmp(view.id); setJob(null); setTab('render');
      if (hiddenRef.current) onNote(tt('The render is ready. Open 3D render to see it.', 'Bildet er klart. Åpne 3D-visning for å se det.'));
    } catch (e) { setJob(j => (j && j.ctl === ctl ? (e.code === 'cancelled' ? null : { ...j, err: e }) : j)); }
  };
  // ---- improving a picture: send it back with the same material and say what to change
  const [focus, setFocus] = React.useState(null), [ask, setAsk] = React.useState(''), [cmp, setCmp] = React.useState(null);
  const cmpPhoto = cmp ? photos.find(x => x.id === cmp) : null;
  React.useEffect(() => { if (focus) setCmp(focus.pair && photos.some(x => x.id === focus.pair) ? focus.pair : null); }, [focus && focus.id]);
  const saveCompare = async (photo, r, pos) => {
    try {
      const load = async u => { const url = URL.createObjectURL(await urlBlob(u)); const i = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; }); return { i, url }; };
      const [a, b] = [await load(photo.url), await load(r.url)], W = b.i.naturalWidth, H = b.i.naturalHeight, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
      const cover = img => { const s = Math.max(W / img.naturalWidth, H / img.naturalHeight), w = img.naturalWidth * s, h = img.naturalHeight * s; g.drawImage(img, (W - w) / 2, (H - h) / 2, w, h); };
      cover(a.i); const x = Math.round(W * pos / 100); g.save(); g.beginPath(); g.rect(x, 0, W - x, H); g.clip(); cover(b.i); g.restore();
      g.fillStyle = '#fff'; g.fillRect(x - 2, 0, 4, H);
      const fs = Math.round(H / 28); g.font = `600 ${fs}px Arial, sans-serif`; const lab = (t, lx, al) => { g.textAlign = al; const w = g.measureText(t).width; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(al === 'left' ? lx - fs * .4 : lx - w - fs * .4, fs * .5, w + fs * .8, fs * 1.5); g.fillStyle = '#fff'; g.fillText(t, lx, fs * 1.6); };
      lab(tt('Today', 'I dag'), fs, 'left'); lab(tt('Planned', 'Planlagt'), W - fs, 'right');
      URL.revokeObjectURL(a.url); URL.revokeObjectURL(b.url);
      const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', .92)); const n = fileBase + ' - today and planned.jpg'; saveBlob(blob, n);
      onNote(tt('Comparison saved to your downloads as ', 'Sammenligningen er lagret i nedlastinger som ') + n + '.');
    } catch (e) { onNote(tt('Could not make the comparison image in this browser.', 'Klarte ikke å lage sammenligningsbildet i denne nettleseren.'), true); }
  };
  const focusR = focus ? results.find(r => r === focus || (r.id && r.id === focus.id)) || null : null;
  const chainOf = r => { const out = [r], seen = new Set([r.id]); let c = r; while (c && c.parent && !seen.has(c.parent)) { seen.add(c.parent); c = results.find(x => x.id === c.parent); if (c) out.unshift(c); } return out; };
  const improve = async (r, text) => {
    text = text.trim(); if (!prov || !model || !text || !r) return;
    if (!keyInfo) { onSettings(prov.id); return; }
    const ctl = new AbortController(), t0 = Date.now(); setJob({ start: t0, ctl, err: null, from: r });
    try {
      const use3d = ai.use3d !== false, view = r.pair ? photos.find(x => x.id === r.pair) : null, { sent } = photosFor(view, 1), cam = r.cam || cam3;
      let imgs = [], mode = false, sentUrl = null;
      if (view) ({ imgs, mode, sentUrl } = await photoInputs(view, sent.slice(1), cam));
      else { if (use3d) imgs.push(await plan3dBlob(d3, cam, project.north || 0)); imgs.push(await planBlob()); for (const ph of sent) imgs.push(await urlBlob(ph.url)); }
      imgs.push(await urlBlob(r.url));
      const made = await renderImage({ provider: prov.id, model: model.id, quality, prompt: PP.improvePrompt(project, ai, sent, imgs.length, text, mode), size: view ? await sizeFor(view) : (model.sizes.includes('1536x1024') ? '1536x1024' : model.sizes[0]),
        images: imgs, direction: r.dir || '', projectId: serverProject(), localScope: photoKey, signal: ctl.signal });
      const out = made.map(m => ({ ...m, note: text, parent: r.id, cam, ...(r.pair ? { pair: r.pair } : {}), ...(sentUrl ? { sentUrl } : {}) }));
      out.forEach(({ sentUrl: _s, ...m }) => photoStore.put(m));
      const shown = out.map(m => ({ ...m, at: new Date(m.at) }));
      setResults(rs => [...shown, ...rs]); setFocus(shown[0] || null); setAsk(''); setJob(null); setTab('render');
      if (hiddenRef.current) onNote(tt('The new version is ready. Open 3D render to see it.', 'Den nye versjonen er klar. Åpne 3D-visning for å se den.'));
    } catch (e) { setJob(j => (j && j.ctl === ctl ? (e.code === 'cancelled' ? null : { ...j, err: e }) : j)); }
  };
  const IMPROVE_HINTS = [['Remove everything that is not in the 3D model.', 'Fjern alt som ikke er i 3D-modellen.'], ['Match the shapes in the 3D model exactly.', 'Følg formene i 3D-modellen nøyaktig.'], ['Keep the camera angle of the 3D model exactly.', 'Behold kameravinkelen fra 3D-modellen nøyaktig.']];
  const saveResult = r => urlBlob(r.url).then(b => saveBlob(b, `${fileBase} - render${r.dir ? ' ' + r.dir : ''} ${r.at.toTimeString().slice(0, 8).replace(/:/g, '')}.png`));
  React.useEffect(() => { onBusy && onBusy(!!job && !job.err); }, [job]);
  const downloadJSON = () => { const blob = new Blob([JSON.stringify(PP.modelJSON(project), null, 2)], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = (project.name || 'plan').replace(/[^\wæøåÆØÅ .-]+/g, '') + ' - model.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    onNote(tt('Model data saved to your downloads as ', 'Modelldata er lagret i nedlastinger som ') + a.download + tt('. You can attach it instead of pasting it.', '. Du kan legge den ved i stedet for å lime den inn.')); };
  const col2 = { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 24, alignItems: 'start' };
  const close = () => { if (!big) onClose(); };
  const planSvg = <svg ref={svgRef} viewBox={`${bb[0] - 100} ${bb[1] - 100} ${vw} ${vh}`} style={{ width: '100%', height: 'auto', display: 'block', maxHeight: 270 }}>
  <rect x={bb[0] - 100} y={bb[1] - 100} width={vw} height={vh} fill="#fff"></rect>
  <PlanContent items={project.items} view="site" layers={project.layers || {}} pal={PLAN_PAL.print} k={2000 / vw} pid="aiimg" print lengths={vw / 90} showOpenings />
  {(() => { const s = vw * .035, x = bb[2] + 100 - s * 1.6, y = bb[1] - 100 + s * 1.8; return <g transform={`rotate(${project.north || 0} ${x} ${y})`}>
    <path d={`M${x} ${y - s}L${x + s * .5} ${y + s * .9}L${x} ${y + s * .55}L${x - s * .5} ${y + s * .9}Z`} fill="#111"></path>
    <text x={x} y={y - s * 1.25} fontSize={s * .8} fontWeight="700" textAnchor="middle" fill="#111" style={{ fontFamily: 'Arial, sans-serif' }}>N</text></g>; })()}
</svg>;
  if (hidden) return null;
  return <PA.Modal title={tt('3D render', '3D-visning')} eyebrow={project.name || ''} width={1080} gap={0} onClose={big ? undefined : close} onSubmit={e => e.preventDefault()}>
    <div style={{ margin: '14px -22px 0' }}><PA.SidebarTabs tabs={RENDER_TABS.map(([id, en, no, icon]) => ({ id, label: PP.lang === 'no' ? no : en, icon }))} value={tab} onChange={setTab} /></div>
    {tab !== 'images' && <div aria-hidden="true" style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}>{planSvg}</div>}
    <div role="tabpanel" style={{ height: 'min(640px, calc(100vh - 170px))', overflow: 'auto', margin: '0 -22px -22px', padding: '18px 22px 22px' }}>
      {tab === 'model' && <div ref={modelBox} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {photos.length > 0 && <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>{tt('Line up with a photo', 'Tilpass til et bilde')}
            <select value={alignId || ''} onChange={e => startAlign(e.target.value || null)} aria-label={tt('Line up the 3D model with a photo', 'Tilpass 3D-modellen til et bilde')}
              style={{ font: 'inherit', fontSize: 12, color: 'var(--text)', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 3, padding: '3px 6px' }}>
              <option value="">{tt('— no, just the 3D model —', '— nei, bare 3D-modellen —')}</option>
              {photos.map((ph, i) => <option key={ph.id} value={ph.id}>{tt('Image ', 'Bilde ') + ((ai.use3d !== false ? 3 : 2) + i) + (ph.note ? ': ' + ph.note : '') + (aligns[ph.id] ? tt(' (lined up)', ' (tilpasset)') : '')}</option>)}
            </select></label>
        </div>}
        {alignPhoto && alignCam ? <PhotoAligner key={alignPhoto.id} photo={alignPhoto} data={d3} project={project} cam={alignCam} onCam={setAlignCam} width={modelW - 2} startCam={{ az: cam3.az, el: cam3.el, dist: cam3.dist, fov: 50 }} onExit={() => { flushAlign(); setAlignId(null); }} onRender={() => { flushAlign(); render(alignPhoto); }} canRender={!!(prov && keyInfo)} busy={!!job && !job.err} /> : <>
        <div style={{ border: '1px solid var(--border)', borderRadius: 4, overflow: 'hidden', lineHeight: 0 }}>
          <Plan3DCanvas data={d3} cam={cam3} north={project.north || 0} width={modelW - 2} height={Math.round(Math.min((modelW - 2) * .52, 440))} onCam={setCam3} interactive />
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
          <span style={{ fontSize: 11, color: 'var(--muted)', marginRight: 4 }}>{tt('Seen from', 'Sett fra')}</span>
          {Object.keys(PP.CAM_DIRS).map(k => <PA.Button key={k} size="sm" active={nearestDir(cam3.az) === k && Math.abs(((PP.CAM_DIRS[k] - cam3.az + 540) % 360) - 180) < 3} onClick={() => setCam3(c => ({ ...c, az: PP.CAM_DIRS[k] }))}>{k}</PA.Button>)}
          <span style={{ width: 8 }}></span>
          <PA.Button size="sm" active={cam3.el >= 15} onClick={() => setCam3(c => ({ ...c, el: 34, dist: d3.scene.size * 1.3 + 300 }))}>{tt('Bird’s-eye', 'Fugleperspektiv')}</PA.Button>
          <PA.Button size="sm" active={cam3.el < 15} onClick={() => setCam3(c => ({ ...c, el: 8, dist: d3.scene.size * 1.55 + 300 }))}>{tt('Eye level', 'Øyehøyde')}</PA.Button>
          <span style={{ flex: 1 }}></span>
          <PA.Button size="sm" icon="Download" onClick={save3d}>{tt('Download 3D image (PNG)', 'Last ned 3D-bilde (PNG)')}</PA.Button>
        </div>
        <PA.Checkbox label={tt('Send this 3D image with the render (recommended)', 'Send dette 3D-bildet med (anbefalt)')} checked={ai.use3d !== false} onChange={c => onAi({ use3d: c })} />
        {Object.keys(aligns).length > 0 && <PA.Hint>{tt('Photos you have lined up keep their own camera: pick one above to see it again. This free view is only used for renders that are not made on a photo.', 'Bilder du har tilpasset beholder sitt eget kamera: velg et over for å se det igjen. Denne frie visningen brukes bare til bilder som ikke lages oppå et foto.')}</PA.Hint>}
        <PA.Hint>{tt('Drag to turn the model, scroll to zoom. Directions follow the north arrow. The render and the prompt use exactly this angle, and image models get shapes, doors and windows right far more often when they only have to make this picture look real.', 'Dra for å snu modellen, rull for å zoome. Retningene følger nordpilen. Bildet og beskrivelsen bruker nøyaktig denne vinkelen, og bildemodeller får former, dører og vinduer riktig mye oftere når de bare skal gjøre dette bildet realistisk.')}</PA.Hint>
        </>}
      </div>}
      {tab === 'scene' && <div style={col2}>
        <section style={sec}>
        <PA.SectionHeading flush>{tt('Style', 'Stil')}</PA.SectionHeading>
        <PA.FieldPair>
          <PA.Field label={tt('Style', 'Stil')}><PA.Select value={ai.style} onChange={e => onAi({ style: e.target.value })} options={Object.keys(STY).map(k => ({ value: k, label: PP.lbl(STY[k]) }))} /></PA.Field>
          <PA.Field label={tt('Light and season', 'Lys og sesong')}><PA.Select value={ai.light} onChange={e => onAi({ light: e.target.value })} options={Object.keys(LIGHT).map(k => ({ value: k, label: PP.lbl(LIGHT[k]) }))} /></PA.Field>
        </PA.FieldPair>
        {anyPlanned && <PA.Field label={tt('Colour', 'Farge')}><PA.Select value={hl ? 'planned' : 'all'} onChange={e => onAi({ highlight: e.target.value })}
          options={[{ value: 'all', label: tt('Everything in colour', 'Alt i farger') }, { value: 'planned', label: tt('Only the new parts in colour, existing in grey', 'Bare det nye i farger, det eksisterende i grått') }]} /></PA.Field>}
        <PA.Field label={tt('Surroundings', 'Omgivelser')}><PA.Select value={ai.surround === 'real' ? 'real' : 'neutral'} onChange={e => onAi({ surround: e.target.value })}
          options={[{ value: 'neutral', label: tt('Neutral (just the site, plain forest behind)', 'Nøytrale (bare tomta, vanlig skog bak)') }, { value: 'real', label: tt('Real (from the location and photos)', 'Virkelige (fra plassering og bilder)') }]} /></PA.Field>
        <PA.Field label={tt('Anything else', 'Noe mer')}><textarea value={ai.prompt} onChange={e => onAi({ prompt: e.target.value })} rows={2} placeholder={tt('Smoke from the chimney, a rowing boat by the shore...', 'Røyk fra pipa, en robåt i fjæra...')}
          style={{ font: 'inherit', fontSize: 12, lineHeight: 1.5, color: 'var(--text)', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 3, padding: '6px 8px', resize: 'vertical', outline: 'none' }} /></PA.Field>
        </section>
        <section style={sec}>
        <PA.SectionHeading flush>{tt('Location', 'Plassering')}</PA.SectionHeading>
        <PA.Field label={tt('Coordinates or Google Maps link', 'Koordinater eller Google Maps-lenke')}><PA.TextInput mono value={locTxt} placeholder="59.6612, 10.6254"
          onChange={e => setLocTxt(e.target.value)} onBlur={() => { const p = PP.parseLatLng(locTxt); if (p) onProject({ location: p }); else if (!locTxt.trim()) onProject({ location: null }); }}
          onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} invalid={!!locTxt.trim() && !parsed} /></PA.Field>
        <PA.Hint>{locTxt.trim() && !parsed ? tt('Could not read that. Use latitude, longitude like 59.6612, 10.6254, or paste a Google Maps link.', 'Klarte ikke å lese det. Bruk breddegrad, lengdegrad som 59.6612, 10.6254, eller lim inn en Google Maps-lenke.')
          : loc.lat != null ? <>{ai.surround === 'real' ? tt('The prompt asks the model to look up the real terrain here. ', 'Beskrivelsen ber modellen slå opp det virkelige terrenget her. ') : tt('Used only when Surroundings is set to Real. ', 'Brukes bare når Omgivelser er satt til Virkelige. ')}<a href={`https://www.google.com/maps/search/?api=1&query=${loc.lat},${loc.lng}`} target="_blank" rel="noopener noreferrer">{tt('Check on Google Maps', 'Sjekk i Google Maps')}</a></>
          : tt('In Google Maps, right-click the cabin and click the coordinates to copy them, then paste here.', 'I Google Maps høyreklikker du på hytta og klikker på koordinatene for å kopiere dem, og limer dem inn her.')}</PA.Hint>
        </section>
      </div>}
      {tab === 'colours' && <div style={{ maxWidth: 560 }}>
        <section style={sec}>
        <PA.SectionHeading flush>{tt('Colours and materials', 'Farger og materialer')}</PA.SectionHeading>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {PALETTE_PRESETS.map(([en, no, w, a]) => { const on = pal.wall.toLowerCase() === w.toLowerCase() && pal.accent.toLowerCase() === a.toLowerCase();
            return <button key={en} type="button" aria-pressed={on} title={PP.lang === 'no' ? no : en} onClick={() => setPal({ wall: w, accent: a })}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 7px 3px 4px', borderRadius: 3, cursor: 'pointer', fontFamily: 'inherit', fontSize: 10.5, color: 'var(--text)', background: on ? 'var(--accent-soft)' : 'transparent', border: '1px solid ' + (on ? 'var(--accent)' : 'var(--border)') }}>
              <span aria-hidden="true" style={{ width: 16, height: 16, borderRadius: 2, background: `linear-gradient(135deg, ${w} 0 60%, ${a} 60% 100%)`, border: '1px solid rgba(0,0,0,.3)' }}></span>{PP.lang === 'no' ? no : en}</button>; })}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
          <ColorField label={tt('Walls', 'Vegger')} value={pal.wall} onChange={v => setPal({ wall: v })} />
          <ColorField label={tt('Accent (windows, doors, trim)', 'Detaljer (vinduer, dører, list)')} value={pal.accent} onChange={v => setPal({ accent: v })} />
          <ColorField label={tt('Roof', 'Tak')} value={pal.roof} auto={roofAuto} onChange={v => setPal({ roof: v })} />
        </div>
        {pal.roof && <PA.Button size="sm" variant="ghost" onClick={() => setPal({ roof: '' })}>{tt('Roof colour from the covering', 'Takfarge fra taktekkingen')}</PA.Button>}
        <TextField label={tt('Other details', 'Andre detaljer')} value={pal.notes} placeholder={tt('White window crosses, stone foundation, chimney in black steel...', 'Hvite vinduskrysser, natursteinsmur, pipe i sort stål...')} onCommit={v => setPal({ notes: v })} />
        <PA.Hint>{tt('Wall cladding (vertical boards, log and so on) is set on each building under Properties.', 'Kledning (stående, laftet og så videre) settes på hver bygning under Egenskaper.')}</PA.Hint>
        </section>
      </div>}
      {tab === 'images' && <div style={col2}>
        <div>
          <section style={sec}>
          <PA.SectionHeading flush>{tt('Plan image', 'Planbilde')}</PA.SectionHeading>
          <div style={{ border: '1px solid var(--border)', borderRadius: 4, background: '#fff', padding: 6 }}>
            {planSvg}
          </div>
          <PA.Button size="sm" icon="Download" onClick={downloadImage}>{tt('Download plan image (PNG)', 'Last ned planbilde (PNG)')}</PA.Button>
          </section>
        </div>
        <section style={sec}>
        <PA.SectionHeading flush>{tt('Photos of the property', 'Bilder av eiendommen')}</PA.SectionHeading>
        <div onDragOver={e => { e.preventDefault(); setDropOn(true); }} onDragLeave={() => setDropOn(false)} onDrop={e => { e.preventDefault(); setDropOn(false); addPhotos(e.dataTransfer.files); }}
          style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: photos.length ? 0 : 0, borderRadius: 4, outline: dropOn ? '2px dashed var(--accent)' : 'none', outlineOffset: 3 }}>
          {photos.length > 0 && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 8 }}>
            {photos.map((p, i) => <div key={p.id} style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
              <div style={{ position: 'relative' }}>
                <img src={p.url} alt={p.note || p.name} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', display: 'block', borderRadius: 3, border: '1px solid var(--border)' }} />
                <span style={{ position: 'absolute', left: 4, top: 4, font: '600 10px var(--font-ui)', padding: '1px 5px', borderRadius: 2, background: 'rgba(0,0,0,.6)', color: '#fff' }}>{tt('Image ', 'Bilde ') + ((ai.use3d !== false ? 3 : 2) + i)}</span>
                <button type="button" aria-label={tt('Remove photo', 'Fjern bildet')} title={tt('Remove photo', 'Fjern bildet')} onClick={() => delPhoto(p.id)}
                  style={{ position: 'absolute', right: 4, top: 4, width: 22, height: 22, display: 'grid', placeItems: 'center', padding: 0, border: 'none', borderRadius: 3, background: 'rgba(0,0,0,.6)', color: '#fff', cursor: 'pointer' }}><PA.Icon name="X" size={12} /></button>
              </div>
              <input value={p.note} onChange={e => setPhoto(p.id, { note: e.target.value })} placeholder={tt('What it shows (optional)', 'Hva det viser (valgfritt)')} aria-label={tt('Note for image ', 'Merknad til bilde ') + ((ai.use3d !== false ? 3 : 2) + i)}
                style={{ font: 'inherit', fontSize: 11, color: 'var(--text)', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 3, padding: '4px 6px', outline: 'none', minWidth: 0 }} />
              <PA.Button size="sm" variant="ghost" icon="Crosshair" onClick={() => startAlign(p.id)}>{aligns[p.id] ? tt('Lined up ✓ (adjust)', 'Tilpasset ✓ (juster)') : tt('Line up the 3D model', 'Tilpass 3D-modellen')}</PA.Button>
              {prov && keyInfo && <PA.Button size="sm" variant="ghost" icon="Sparkles" disabled={!!job && !job.err} onClick={() => render(p)}>{tt('Add the plan to this photo', 'Legg planen inn i dette bildet')}</PA.Button>}
            </div>)}
          </div>}
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={e => { addPhotos(e.target.files); e.target.value = ''; }} />
          <PA.Button size="sm" icon="Upload" disabled={photos.length >= PHOTO_MAX} onClick={() => fileRef.current && fileRef.current.click()}>{photos.length ? tt('Add more photos', 'Legg til flere bilder') : tt('Add photos', 'Legg til bilder')}</PA.Button>
        </div>
        {photos.length > 0 && <PA.Checkbox label={tt('Use the colours and materials from the photos', 'Bruk fargene og materialene fra bildene')} checked={ai.photoColors !== false} onChange={c => onAi({ photoColors: c })} />}
        <PA.Hint>{photos.length ? tt('The photos are sent along with the 3D model and plan, so the render gets the real cladding, roof, terrain and surroundings. Shapes, doors and windows still follow your plan. A note like “from the south-west” or “view from the deck” helps. Photos stay in this browser.', 'Bildene sendes med 3D-modellen og planen, så bildet får riktig kledning, tak, terreng og omgivelser. Former, dører og vinduer følger fortsatt planen. En merknad som «fra sørvest» eller «utsikt fra terrassen» hjelper. Bildene blir i denne nettleseren.')
          : tt('Add photos of the cabin and the site as it is today (or drop them here). The render uses them for the real materials, colours, terrain and surroundings.', 'Legg til bilder av hytta og tomta slik den er i dag (eller slipp dem her). Bildet bruker dem til riktige materialer, farger, terreng og omgivelser.')}</PA.Hint>
        </section>
      </div>}
      {tab === 'render' && <div style={{ display: 'grid', gridTemplateColumns: prov && keyInfo && focusR ? 'minmax(0, 1fr)' : '320px minmax(0, 1fr)', gap: 24, alignItems: 'start' }}>
        <section style={prov && keyInfo && focusR ? { display: 'none' } : sec}>
        <PA.SectionHeading flush>{tt('3. Render', '3. Lag bilde')}</PA.SectionHeading>
        {!prov ? <>
          <PA.Hint>{provErr ? tt('Rendering goes through the Tomteplan API, which is not answering. Start it (double-click start-api.cmd in the project folder) and try again. Everything else works without it.', 'Bilder lages gjennom Tomteplan-API-et, som ikke svarer. Start det (dobbeltklikk start-api.cmd i prosjektmappen) og prøv igjen. Alt annet virker uten.')
            : tt('Looking for the Tomteplan API…', 'Leter etter Tomteplan-API-et…')}</PA.Hint>
          {provErr && <PA.Button size="sm" icon="RefreshCw" onClick={() => loadProviders(true)}>{tt('Try again', 'Prøv igjen')}</PA.Button>}
        </> : !keyInfo ? <>
          {providers.length > 1 && <PA.Field label={tt('Image service', 'Bildetjeneste')}><PA.Select value={prov.id} onChange={e => onAiCfg({ provider: e.target.value, model: '' })} options={providers.map(p => ({ value: p.id, label: p.name }))} /></PA.Field>}
          <PA.Hint>{tt(`Add your own ${prov.name} API key and Tomteplan sends the 3D model image, the plan image and the prompt for you, and shows the picture here.`, `Legg inn din egen ${prov.name}-nøkkel, så sender Tomteplan 3D-modellbildet, planbildet og beskrivelsen for deg og viser bildet her.`)}</PA.Hint>
          <PA.Button variant="primary" icon="Key" onClick={() => onSettings(prov.id)}>{tt(`Add ${prov.name} API key`, `Legg inn ${prov.name}-nøkkel`)}</PA.Button>
        </> : <>
          {providers.length > 1 && <PA.Field label={tt('Image service', 'Bildetjeneste')}><PA.Select value={prov.id} onChange={e => onAiCfg({ provider: e.target.value, model: '' })} options={providers.map(p => ({ value: p.id, label: p.name }))} /></PA.Field>}
          <PA.FieldPair>
            <PA.Field label={tt('Model', 'Modell')}><PA.Select value={model.id} onChange={e => onAiCfg({ provider: prov.id, model: e.target.value })} options={prov.models.map(m => ({ value: m.id, label: m.name }))} /></PA.Field>
            <PA.Field label={tt('Quality', 'Kvalitet')}><PA.Select value={quality} onChange={e => onAiCfg({ quality: e.target.value })}
              options={model.qualities.map(q => ({ value: q, label: ({ auto: tt('Auto', 'Auto'), low: tt('Low (fast, cheap)', 'Lav (rask, billig)'), medium: tt('Medium', 'Middels'), high: tt('High', 'Høy') })[q] || q }))} /></PA.Field>
          </PA.FieldPair>
          {model.costHint && <PA.Hint>{model.costHint}</PA.Hint>}
          {photos.length + (ai.use3d !== false ? 2 : 1) > model.maxReferenceImages && <PA.Hint>{tt(`This model takes ${model.maxReferenceImages} images per render, so only the first photos are sent.`, `Denne modellen tar ${model.maxReferenceImages} bilder per forespørsel, så bare de første fotoene sendes.`)}</PA.Hint>}
          {job && !job.err ? <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 6, alignItems: 'center' }}>
            <div role="status" style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tt('Rendering… ', 'Lager bildet… ') + Math.round((Date.now() - job.start) / 1000) + ' s' + tt(' (usually 30–120 s)', ' (vanligvis 30–120 s)')}</div>
            <PA.Button size="sm" onClick={() => { job.ctl.abort(); setJob(null); }}>{tt('Cancel', 'Avbryt')}</PA.Button>
          </div>
            : <PA.Button variant="primary" icon="Sparkles" onClick={() => render()}>{results.length ? tt('Render again', 'Lag nytt bilde') : tt('Render image', 'Lag bilde')}</PA.Button>}
          {job && job.err && !job.from && <div role="alert" style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--text-danger)' }}>{renderErrorText(job.err, tt)}</div>}
          <PA.Hint>{tt(`Each render is billed to your ${prov.name} account. Your key (ending ${keyInfo.last4}) is kept encrypted in this browser. It is sent with each render and never stored on the server. `, `Hvert bilde faktureres ${prov.name}-kontoen din. Nøkkelen (slutter på ${keyInfo.last4}) ligger kryptert i denne nettleseren. Den sendes med hver forespørsel og lagres aldri på serveren. `)}
            <a href="#" onClick={e => { e.preventDefault(); onSettings(prov.id); }}>{tt('Change key', 'Endre nøkkel')}</a></PA.Hint>
        </>}
        {big && <PA.Modal title={tt('Render', 'Bilde')} eyebrow={(big.model || '') + (big.dir ? ' · ' + big.dir : '')} width={980} onClose={() => setBig(null)} onSubmit={e => { e.preventDefault(); setBig(null); }}>
          <img src={big.url} alt={tt('Render', 'Bilde')} style={{ width: '100%', display: 'block', borderRadius: 4 }} />
          <PA.ButtonRow><PA.Button icon="Download" onClick={() => saveResult(big)}>{tt('Save image', 'Lagre bildet')}</PA.Button><PA.Button type="submit" variant="primary">{tt('Close', 'Lukk')}</PA.Button></PA.ButtonRow>
        </PA.Modal>}
        </section>
        <section style={sec}>
          {!(prov && keyInfo && focusR) && <PA.SectionHeading flush>{tt('Pictures', 'Bilder')}</PA.SectionHeading>}
          {prov && keyInfo && results.length > 0 && !focusR && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 10 }}>
            {results.map((r, i) => <figure key={r.url.slice(-40) + i} style={{ margin: 0 }}>
              <button type="button" onClick={() => setFocus(r)} aria-label={tt('Open render to improve it', 'Åpne bildet for å forbedre det')} style={{ padding: 0, border: '1px solid var(--border)', borderRadius: 4, background: 'none', cursor: 'zoom-in', display: 'block', width: '100%' }}>
                <img src={r.url} alt={tt('Render', 'Bilde') + (r.dir ? ' ' + r.dir : '')} style={{ width: '100%', display: 'block', borderRadius: 3 }} /></button>
              <figcaption style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10.5, color: 'var(--text-muted)', marginTop: 3 }}>
                <span>{r.at.toTimeString().slice(0, 5)} · {r.model || tt('render', 'bilde')}{r.dir ? ' · ' + r.dir : ''} · {r.secs} s</span>
                <span style={{ display: 'flex', gap: 2 }}><PA.Button size="sm" variant="ghost" icon="MessageSquare" onClick={() => setFocus(r)}>{tt('Improve', 'Forbedre')}</PA.Button><PA.Button size="sm" variant="ghost" icon="Download" onClick={() => saveResult(r)}>{tt('Save', 'Lagre')}</PA.Button><PA.IconButton icon="Trash2" label={tt('Delete render', 'Slett bildet')} onClick={() => { if (r.id) photoStore.del(r.id); setResults(rs => rs.filter(x => x !== r)); }} /></span></figcaption>
              {r.note && <div style={{ fontSize: 11, color: 'var(--text)', marginTop: 2, lineHeight: 1.4 }}>{tt('Change: ', 'Endring: ')}“{r.note}”</div>}
            </figure>)}
            <PA.Hint>{serverProject() ? tt('Renders are saved with the project and can be added to a document (Document).', 'Bildene lagres med prosjektet og kan legges i et dokument (Dokument).') : tt('Renders are kept in this browser and can be added to a document (Document). Save the project to the server to keep them with it.', 'Bildene tas vare på i denne nettleseren og kan legges i et dokument (Dokument). Lagre prosjektet på serveren for å ta dem med.')}</PA.Hint>
          </div>}
          {prov && keyInfo && focusR && <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <PA.Button size="sm" variant="ghost" icon="ArrowLeft" onClick={() => setFocus(null)}>{tt('All pictures', 'Alle bilder')}</PA.Button>
              <span style={{ flex: 1 }}></span>
              {photos.length > 0 && <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-muted)' }}>{tt('Compare with', 'Sammenlign med')}
                <select value={cmp || ''} onChange={e => setCmp(e.target.value || null)} aria-label={tt('Compare with a photo', 'Sammenlign med et bilde')}
                  style={{ font: 'inherit', fontSize: 12, color: 'var(--text)', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 3, padding: '3px 6px' }}>
                  <option value="">{tt('— nothing —', '— ingenting —')}</option>
                  {photos.map((ph, i) => <option key={ph.id} value={ph.id}>{tt('Image ', 'Bilde ') + ((ai.use3d !== false ? 3 : 2) + i) + (ph.note ? ': ' + ph.note : '')}</option>)}
                </select></label>}
              <PA.Button size="sm" variant="ghost" icon="Maximize2" onClick={() => setBig(focusR)}>{tt('Full size', 'Full størrelse')}</PA.Button>
              <PA.Button size="sm" variant="ghost" icon="Download" onClick={() => saveResult(focusR)}>{tt('Save', 'Lagre')}</PA.Button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.55fr) minmax(280px, 1fr)', gap: 20, alignItems: 'start' }}>
            {cmpPhoto ? <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <CompareSlider before={cmpPhoto.url} after={focusR.url} onSave={pos => saveCompare(cmpPhoto, focusR, pos)} />
              {focusR.pair !== cmpPhoto.id && <PA.Hint>{tt('This render was not made from the photo’s angle, so they will not line up. ', 'Dette bildet er ikke laget fra fotoets vinkel, så de vil ikke passe over hverandre. ')}
                <a href="#" onClick={e => { e.preventDefault(); if (!job) render(cmpPhoto); }}>{tt('Add the plan to this photo instead', 'Legg planen inn i dette bildet i stedet')}</a></PA.Hint>}
            </div>
            : <button type="button" onClick={() => setBig(focusR)} aria-label={tt('Show full size', 'Vis i full størrelse')} style={{ padding: 0, border: '1px solid var(--border)', borderRadius: 4, background: 'none', cursor: 'zoom-in', display: 'block' }}>
              <img src={focusR.url} alt={tt('Render', 'Bilde')} style={{ width: '100%', display: 'block', borderRadius: 3 }} /></button>}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
            {focusR.sentUrl && <button type="button" onClick={() => setBig({ url: focusR.sentUrl, at: new Date(), model: tt('What was sent', 'Det som ble sendt') })} style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 8, padding: 4, paddingRight: 10, borderRadius: 6, cursor: 'zoom-in', font: 'inherit', fontSize: 11, color: 'var(--text-muted)', background: 'transparent', border: '1px dashed var(--border)' }}>
              <img src={focusR.sentUrl} alt="" style={{ width: 64, height: 42, objectFit: 'cover', borderRadius: 3, display: 'block' }} />
              <span>{tt('Sent to the image model: your photo with the new parts drawn in', 'Sendt til bildemodellen: bildet ditt med de nye delene tegnet inn')}</span></button>}
            <div role="log" aria-label={tt('Changes to this picture', 'Endringer i dette bildet')} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {chainOf(focusR).map((r, i, all) => <React.Fragment key={(r.id || '') + i}>
                {r.note && <div style={{ alignSelf: 'flex-end', maxWidth: '85%', padding: '7px 10px', borderRadius: '10px 10px 2px 10px', background: 'var(--accent-soft)', border: '1px solid var(--accent)', fontSize: 12, lineHeight: 1.45, color: 'var(--text)', whiteSpace: 'pre-wrap' }}>{r.note}</div>}
                <button type="button" onClick={() => setFocus(r)} aria-current={r === focusR ? 'true' : undefined} style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 8, padding: 4, paddingRight: 10, borderRadius: 6, cursor: 'pointer', font: 'inherit', fontSize: 11, color: 'var(--text-muted)', background: r === focusR ? 'var(--surface-2, transparent)' : 'transparent', border: '1px solid ' + (r === focusR ? 'var(--accent)' : 'var(--border)') }}>
                  <img src={r.url} alt="" style={{ width: 64, height: 42, objectFit: 'cover', borderRadius: 3, display: 'block' }} />
                  <span>{i === 0 ? tt('First render', 'Første bilde') + (r.pair ? tt(', added to a photo', ', lagt inn i et bilde') : '') : tt('Version ', 'Versjon ') + (i + 1)} · {r.at.toTimeString().slice(0, 5)}{r === focusR ? tt(' · shown', ' · vises') : ''}</span>
                </button>
              </React.Fragment>)}
              {job && !job.err && job.from && <div role="status" style={{ alignSelf: 'flex-start', fontSize: 12, color: 'var(--text-muted)' }}>{tt('Making the new version… ', 'Lager den nye versjonen… ') + Math.round((Date.now() - job.start) / 1000) + ' s'}</div>}
              {job && job.err && job.from && <div role="alert" style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--text-danger)' }}>{renderErrorText(job.err, tt)}</div>}
            </div>
            <PA.Field label={tt('What should change in this picture?', 'Hva skal endres i dette bildet?')}><textarea value={ask} rows={3} onChange={e => setAsk(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (!job) improve(focusR, ask); } }}
              placeholder={tt('For example: The orange area between the shed and the cabin is a deck on the ground, not a wall.', 'For eksempel: Det oransje feltet mellom boden og hytta er en platting på bakken, ikke en vegg.')}
              style={{ font: 'inherit', fontSize: 12, lineHeight: 1.5, color: 'var(--text)', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 3, padding: '6px 8px', resize: 'vertical', outline: 'none' }} /></PA.Field>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {IMPROVE_HINTS.map(([en, no]) => <PA.Button key={en} size="sm" variant="ghost" onClick={() => setAsk(a => (a.trim() ? a.trim() + ' ' : '') + (PP.lang === 'no' ? no : en))}>{PP.lang === 'no' ? no : en}</PA.Button>)}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {job && !job.err ? <PA.Button size="sm" onClick={() => { job.ctl.abort(); setJob(null); }}>{tt('Cancel', 'Avbryt')}</PA.Button>
                : <PA.Button variant="primary" icon="Send" disabled={!ask.trim()} onClick={() => improve(focusR, ask)}>{tt('Make new version', 'Lag ny versjon')}</PA.Button>}
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{tt('Ctrl+Enter sends', 'Ctrl+Enter sender')}</span>
            </div>
            <PA.Hint>{tt('The picture is sent back together with the 3D model, the plan and your photos, and the model is asked to change only what you write. Each new version is a new render on your account.', 'Bildet sendes tilbake sammen med 3D-modellen, planen og bildene dine, og modellen blir bedt om å endre bare det du skriver. Hver nye versjon er et nytt bilde på kontoen din.')}{' ' + model.name + ' · ' + quality + '.'}</PA.Hint>
            </div>
            </div>
          </div>}
          {!(prov && keyInfo && results.length) && <PA.Hint>{tt('Rendered pictures show up here.', 'Ferdige bilder vises her.')}</PA.Hint>}
        </section>
      </div>}
      {tab === 'prompt' && <div style={{ maxWidth: 820 }}>
        <section style={sec}>
        <PA.SectionHeading flush>{tt('Prompt (to use in ChatGPT instead)', 'Beskrivelse (til bruk i ChatGPT i stedet)')}</PA.SectionHeading>
        <textarea ref={taRef} readOnly value={prompt} rows={22} aria-label={tt('Prompt for the image model', 'Beskrivelse til bildemodellen')}
          style={{ font: '400 10.5px/1.55 var(--font-mono)', color: 'var(--text)', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 3, padding: '8px 9px', resize: 'vertical', outline: 'none' }} />
        <PA.Checkbox label={tt('Include exact model data (JSON) in the prompt', 'Ta med nøyaktige modelldata (JSON) i beskrivelsen')} checked={ai.json !== false} onChange={c => onAi({ json: c })} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 6 }}>
          <PA.Button variant="primary" icon="Copy" onClick={copy}>{tt('Copy prompt', 'Kopier beskrivelsen')}</PA.Button>
          <PA.Button icon="FileJson" onClick={downloadJSON}>{tt('JSON file', 'JSON-fil')}</PA.Button>
        </div>
        <PA.Hint>{tt('In ChatGPT (or another image model): attach the 3D model image and the plan image, paste the prompt, and send. The exact model data is included at the end of the prompt; you can also attach it as a JSON file. The prompt is in English, which image models follow best.', 'I ChatGPT (eller en annen bildemodell): legg ved 3D-modellbildet og planbildet, lim inn beskrivelsen og send. Beskrivelsen er på engelsk, som bildemodeller følger best.')}</PA.Hint>
        </section>
      </div>}
    </div>
  </PA.Modal>;
}

// ---- editing several objects of the same type at once
export const MULTI_FIELDS = {
  door: [['width', 'Width', 'Bredde'], ['height', 'Height', 'Høyde'], ['base', 'Raised (bottom above ground)', 'Hevet (underkant over bakken)'], ['hinge', 'Hinge', 'Hengsler', { left: ['Left', 'Venstre'], right: ['Right', 'Høyre'] }], ['swing', 'Opens', 'Åpner', { in: ['Inward', 'Innover'], out: ['Outward', 'Utover'] }]],
  window: [['width', 'Width', 'Bredde'], ['height', 'Height', 'Høyde'], ['sill', 'Sill height', 'Brystningshøyde'], ['vBars', 'Vertical bars', 'Loddrette sprosser', null, ''], ['hBars', 'Horizontal bars', 'Vannrette sprosser', null, '']],
  building: [['status', 'Status', 'Status', { existing: ['Existing', 'Eksisterende'], planned: ['Planned (new)', 'Planlagt (ny)'] }], ['cladding', 'Walls are', 'Veggene er', 'CLADDING_NAMES'], ['height', 'Wall height', 'Vegghøyde'], ['wall', 'Wall thickness', 'Veggtykkelse'], ['storeys', 'Storeys', 'Etasjer', null, '']],
  wall: [['thickness', 'Thickness', 'Tykkelse'], ['height', 'Height', 'Høyde']],
  surface: [['material', 'Material', 'Materiale', 'MATERIALS'], ['status', 'Status (decks)', 'Status (plattinger)', { existing: ['Existing', 'Eksisterende'], planned: ['Planned (new)', 'Planlagt (ny)'] }], ['elevation', 'Height above ground', 'Høyde over terreng']],
  tree: [['kind', 'Kind', 'Type', 'TREE_KINDS'], ['crown', 'Crown diameter', 'Kronediameter'], ['height', 'Height', 'Høyde']],
  fence: [['kind', 'Kind', 'Type', 'FENCE_KINDS'], ['height', 'Height', 'Høyde']],
  bench: [['height', 'Bench height', 'Benkehøyde']],
  stove: [['w', 'Width', 'Bredde'], ['d', 'Depth', 'Dybde'], ['safety', 'Safety distance', 'Sikkerhetsavstand']],
  roof: [['roofType', 'Roof type', 'Taktype', 'ROOFS'], ['covering', 'Roof covering', 'Taktekking', 'COVERINGS'], ['pitch', 'Pitch', 'Takvinkel', null, '°'], ['overhang', 'Overhang, all sides', 'Takutstikk, alle sider'], ['rafter', 'Rafters (bjelker)', 'Sperrer / bjelker'], ['cover', 'Covering build-up', 'Tekking, oppbygging']],
  label: [['size', 'Text height', 'Teksthøyde']],
  dimension: [['offset', 'Offset', 'Avstand']],
};
export function MultiProperties({ sel, onUpdateMany }) {
  const type = sel[0].type, fields = MULTI_FIELDS[type] || [], ids = sel.map(i => i.id);
  const common = key => { const v = sel.map(i => i[key]); return v.every(x => x === v[0]) ? v[0] : null; };
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
    {fields.map(([key, en, no, map, unit = 'cm']) => {
      const label = PP.lang === 'no' ? no : en, v = common(key), m = typeof map === 'string' ? PP[map] : map;
      if (m) return <PA.Field key={key} label={label}><PA.Select aria-label={label} value={v == null ? '' : v} onChange={e => e.target.value && onUpdateMany(ids, { [key]: e.target.value })}
        options={[...(v == null ? [{ value: '', label: tt('— mixed —', '— ulike —') }] : []), ...Object.keys(m).map(k => ({ value: k, label: PP.lbl(m[k]) }))]} /></PA.Field>;
      return <PA.Field key={key} label={label + (unit ? ` (${unit})` : '')}><NumInput label={label} value={v} placeholder={v == null ? tt('mixed', 'ulike') : ''} min={0} onCommit={x => onUpdateMany(ids, { [key]: x })} /></PA.Field>;
    })}
    <PA.Hint>{tt('Changes apply to all ' + sel.length + ' selected. Fields marked mixed have different values now; typing a value sets it on all of them.', 'Endringer gjelder alle ' + sel.length + ' valgte. Felt merket ulike har forskjellige verdier nå; skriver du en verdi, settes den på alle.')}</PA.Hint>
  </div>;
}

export function PropertiesDock({ project, selected, view, onUpdate, onUpdateMany, onUpdateEach, onDelete, onDuplicate, onRotate, onZoom, onClear }) {
  const sel = project.items.filter(i => selected.includes(i.id)), one = sel.length === 1 ? sel[0] : null;
  return <aside style={{ width: 320, maxWidth: '32vw', flexShrink: 0, display: 'flex', flexDirection: 'column', minHeight: 0, background: 'var(--surface)', borderLeft: '1px solid var(--border)' }}>
    <PA.SidebarTabs tabs={[{ id: 'props', label: tt('Properties', 'Egenskaper'), icon: 'SlidersHorizontal' }]} value="props" onChange={() => {}} />
    <div style={{ flex: 1, overflow: 'auto', minHeight: 0 }}>
      {one ? <ItemProperties key={one.id} it={one} items={project.items} project={project} onUpdateEach={onUpdateEach} onUpdate={onUpdate} onDelete={onDelete} onDuplicate={onDuplicate} onRotate={onRotate} onZoom={onZoom} />
        : sel.length > 1 ? <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <PA.SectionHeading flush trailing={sel.every(i => i.type === sel[0].type) ? <PA.Badge>{PP.typeName(sel[0].type)}</PA.Badge> : null}>{sel.length + ' ' + tt('objects selected', 'objekter valgt')}</PA.SectionHeading>
          {sel.every(i => i.type === sel[0].type) && MULTI_FIELDS[sel[0].type] ? <MultiProperties sel={sel} onUpdateMany={onUpdateMany} />
            : <PA.Hint>{tt('Select objects of the same type (for example only windows) to edit their size and other properties together.', 'Velg objekter av samme type (for eksempel bare vinduer) for å redigere størrelse og andre egenskaper samlet.')}</PA.Hint>}
          <PA.Hint>{tt('Drag any selected object to move them together.', 'Dra et av de valgte objektene for å flytte dem samlet.')}</PA.Hint>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <PA.Button size="sm" icon="Copy" onClick={onDuplicate}>{tt('Duplicate', 'Dupliser')}</PA.Button>
            <PA.Button size="sm" icon="RotateCw" onClick={onRotate}>{tt('Rotate 90°', 'Roter 90°')}</PA.Button>
            <PA.Button size="sm" variant="danger" icon="Trash2" onClick={onDelete}>{tt('Delete', 'Slett')}</PA.Button>
            <PA.Button size="sm" onClick={onClear}>{tt('Clear selection', 'Fjern valg')}</PA.Button>
          </div>
        </div> : <SiteSummary items={project.items} />}
    </div>
  </aside>;
}

