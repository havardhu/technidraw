import React from 'react';
import ReactDOM from 'react-dom';
import PLAN from './model/plan-model.js';
import DS from './ui/workbench.js';
import { PIcon, planVisibility } from './render/plan-render.jsx';
import { itemBBox, PlanCanvas } from './canvas/PlanCanvas.jsx';
import { PlanExplorer, PlanLayers, RenderDialog, PropertiesDock } from './panels/PlanPanels.jsx';
import { PrintSheet, PrintDialog, NewProjectDialog, CalibrateDialog } from './dialogs/PlanDialogs.jsx';
import { KeysDialog } from './dialogs/KeysDialog.jsx';
import { ProjectsDialog } from './dialogs/ProjectsDialog.jsx';
import { api } from './api/client';
import { keyVault } from './keys/keyVault';
import { imageScope, moveLocalImagesToServer, setServerProject } from './imaging/files';
import { isConflict, linkOf, loadLink, saveToServer, storeLink } from './storage/projects';
import { DocPrint, DocWizard } from './dialogs/PlanDoc.jsx';
const PX = PLAN;
const AX = DS;
const ax = (en, no) => PX.t(en, no);

export function CursorBadge() {
  const [p, setP] = React.useState(null);
  React.useEffect(() => { const h = e => setP(e.detail); window.addEventListener('plan-cursor', h); return () => window.removeEventListener('plan-cursor', h); }, []);
  return <span style={{ font: '400 10px var(--font-mono)', color: 'var(--muted)', whiteSpace: 'nowrap', padding: '0 4px' }}>{p ? `X ${PX.fmtCm(p[0])}  Y ${PX.fmtCm(p[1])} cm` : 'X –  Y – cm'}</span>;
}

function initialProject() { const s = PX.load(); if (s && Array.isArray(s.items)) return s; return PX.sample(); }

export function PlanApp() {
  const [project, setProject] = React.useState(initialProject);
  const [hist, setHist] = React.useState({ undo: [], redo: [] });
  const [view, setView] = React.useState(() => localStorage.getItem('tomteplan.view') || 'site');
  const [tool, setToolRaw] = React.useState('select');
  const [drawMode, setDrawMode] = React.useState('rect');
  const [ortho, setOrtho] = React.useState(() => { try { return localStorage.getItem('tomteplan.ortho') !== '0'; } catch (e) { return true; } });
  React.useEffect(() => { try { localStorage.setItem('tomteplan.ortho', ortho ? '1' : '0'); } catch (e) {} }, [ortho]);
  const [selected, setSelected] = React.useState([]);
  const [leftTab, setLeftTab] = React.useState('explorer');
  const [renderOpen, setRenderOpen] = React.useState(false), [renderBusy, setRenderBusy] = React.useState(false);
  const [theme, setTheme] = React.useState(() => localStorage.getItem('tomteplan.theme') || 'dark');
  const [lang, setLang] = React.useState(() => localStorage.getItem('tomteplan.lang') || 'en');
  const [message, setMessage] = React.useState(null);
  const [dialog, setDialog] = React.useState(null);
  const [fitTick, setFitTick] = React.useState(0);
  const [focus, setFocus] = React.useState(null);
  const [dirty, setDirty] = React.useState(false);
  const [sidebarW, setSidebarW] = React.useState(290);
  const [ai, setAiState] = React.useState({ camera: 'aerial', dir: 'SW', style: 'photo', light: 'summer', prompt: '', snapshot: true, describe: true });
  // which image service, model and quality to render with (never the key: that lives in the key vault)
  const [aiCfg, setAiCfg] = React.useState(() => { try { return { provider: '', model: '', quality: 'auto', ...(JSON.parse(localStorage.getItem('tomteplan.render')) || {}) }; } catch (e) { return { provider: '', model: '', quality: 'auto' }; } });
  const saveAiCfg = s => { setAiCfg(s); try { localStorage.setItem('tomteplan.render', JSON.stringify(s)); } catch (e) {} };
  const [keysTick, setKeysTick] = React.useState(0), [imagesTick, setImagesTick] = React.useState(0);
  // an OpenAI key saved by the earlier single-page version sat in plain browser storage: move it into the vault
  React.useEffect(() => { try { const old = JSON.parse(localStorage.getItem('tomteplan.openai') || 'null'); if (old) { localStorage.removeItem('tomteplan.openai'); if (old.key) keyVault.set('openai', old.key).then(() => setKeysTick(t => t + 1)); } } catch (e) {} }, []);
  // the server copy this project is linked to, if any
  const [link, setLinkState] = React.useState(loadLink), [syncState, setSyncState] = React.useState('idle');
  const linkRef = React.useRef(link), lastSaved = React.useRef(null); linkRef.current = link;
  const setLink = l => { linkRef.current = l; setLinkState(l); storeLink(l); };
  setServerProject(link ? link.id : null);
  const [printJob, setPrintJob] = React.useState(null);
  const [winW, setWinW] = React.useState(window.innerWidth);
  const live = React.useRef(null), pRef = React.useRef(project); pRef.current = project;
  const fileRef = React.useRef(null), bgRef = React.useRef(null);
  PX.lang = lang;

  const note = text => setMessage({ text, error: false }), err = text => setMessage({ text, error: true });
  React.useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('tomteplan.theme', theme); }, [theme]);
  React.useEffect(() => { localStorage.setItem('tomteplan.lang', lang); document.documentElement.lang = lang === 'no' ? 'nb' : 'en'; }, [lang]);
  React.useEffect(() => { localStorage.setItem('tomteplan.view', view); }, [view]);
  React.useEffect(() => { const r = () => setWinW(window.innerWidth); window.addEventListener('resize', r); return () => window.removeEventListener('resize', r); }, []);
  const saveWarned = React.useRef(false);
  React.useEffect(() => { const h = setTimeout(() => { if (!PX.save(project) && !saveWarned.current) { saveWarned.current = true; err(ax('Autosave paused: the background image is too large for browser storage. Save the project file to keep your work.', 'Autolagring satt på pause: bakgrunnsbildet er for stort for nettleserlagring. Lagre prosjektfilen for å ta vare på arbeidet.')); } }, 400); return () => clearTimeout(h); }, [project]);

  // a linked project saves itself to the server a moment after each change
  React.useEffect(() => {
    if (!link || syncState === 'conflict') return;
    const body = JSON.stringify(project); if (body === lastSaved.current) return;
    const h = setTimeout(async () => {
      const l = linkRef.current; if (!l) return;
      try { setSyncState('saving'); const saved = await saveToServer(project, l); lastSaved.current = body; if (linkRef.current && linkRef.current.id === saved.id) setLink(linkOf(saved)); setSyncState('saved'); }
      catch (e) { if (isConflict(e)) { setSyncState('conflict'); err(ax('This project was changed somewhere else. Open Projects to choose which version to keep.', 'Prosjektet er endret et annet sted. Åpne Prosjekter for å velge hvilken versjon du vil beholde.')); }
        else if (e && e.status === 404) { setLink(null); setSyncState('idle'); err(ax('The server copy of this project is gone, so it is kept in this browser only.', 'Serverkopien av prosjektet er borte, så det ligger bare i denne nettleseren.')); }
        else setSyncState('offline'); }
    }, 1500);
    return () => clearTimeout(h);
  }, [project, link && link.id, syncState === 'conflict']);
  const loadFromServer = dto => { const doc = { grid: 10, snap: true, layers: {}, ...dto.document, name: dto.name }; lastSaved.current = JSON.stringify(doc);
    setHist({ undo: [], redo: [] }); setProject(doc); setSelected([]); setLink(linkOf(dto)); setSyncState('saved'); setDirty(false); setFitTick(t => t + 1); setImagesTick(t => t + 1); };
  const openFromServer = async id => { try { const dto = await api.getProject(id); loadFromServer(dto); setDialog(null); note(ax(`Opened “${dto.name}” from the server.`, `Åpnet «${dto.name}» fra serveren.`)); }
    catch (e) { err(ax('Could not open the project: ', 'Kunne ikke åpne prosjektet: ') + e.message); } };
  const saveNewToServer = async () => { try { const p = pRef.current, localScope = p.name || 'Tomteplan', dto = await saveToServer(p, null); lastSaved.current = JSON.stringify(p);
      const moved = await moveLocalImagesToServer(localScope, dto.id); setLink(linkOf(dto)); setSyncState('saved'); setImagesTick(t => t + 1);
      note(ax(`Saved on the server${moved ? ` with ${moved} image${moved > 1 ? 's' : ''}` : ''}. Changes now save automatically.`, `Lagret på serveren${moved ? ` med ${moved} bilde${moved > 1 ? 'r' : ''}` : ''}. Endringer lagres nå automatisk.`)); }
    catch (e) { err(ax('Could not save to the server: ', 'Kunne ikke lagre på serveren: ') + e.message); } };
  const restoreVersion = async version => { try { const dto = await api.getVersion(linkRef.current.id, version); commit({ grid: 10, snap: true, layers: {}, ...dto.document }); setSelected([]);
      note(ax(`Version ${version} is back. It is saved as the newest version; undo returns to what you had.`, `Versjon ${version} er hentet tilbake. Den lagres som nyeste versjon; angre gir deg det du hadde.`)); }
    catch (e) { err(ax('Could not bring that version back: ', 'Kunne ikke hente versjonen: ') + e.message); } };
  const unlink = () => { setLink(null); setSyncState('idle'); lastSaved.current = null; setImagesTick(t => t + 1); };

  const commit = next => { setHist(h => ({ undo: [...h.undo.slice(-59), pRef.current], redo: [] })); setProject(next); setDirty(true); };
  const undo = redo => setHist(h => {
    const from = redo ? h.redo : h.undo; if (!from.length) return h;
    const prev = from[from.length - 1]; setProject(prev); setDirty(true);
    setSelected(s => s.filter(id => prev.items.some(i => i.id === id)));
    return redo ? { undo: [...h.undo, pRef.current], redo: h.redo.slice(0, -1) } : { undo: h.undo.slice(0, -1), redo: [...h.redo, pRef.current] };
  });
  const setItems = items => commit({ ...pRef.current, items });
  // edgeMap (old side index -> new) keeps doors and windows on the right wall when corners are inserted
  // one change applied to many objects (one undo step); doors and windows stay within their wall when they get wider
  // different changes to several objects in one step, e.g. a shed's wall height and its roof pitch
  const updateEach = byId => setItems(pRef.current.items.map(i => (byId[i.id] ? { ...i, ...byId[i.id] } : i)));
  const updateMany = (ids, patch) => { const items = pRef.current.items, set = new Set(ids);
    setItems(items.map(i => { if (!set.has(i.id)) return i; const n = { ...i, ...patch };
      if (patch.width != null && PX.TYPES[i.type].opening) { const g = PX.openingGeom(i, items); if (g) n.t = PX.clampT(i.t, patch.width, g.L); }
      if (patch.roofType === 'flat') n.pitch = 2; if (patch.covering) n.cover = PX.COVERINGS[patch.covering][2]; return n; })); };
  const update = (id, { edgeMap, opMap, ...patch }) => setItems(pRef.current.items.map(i => (i.id === id ? { ...i, ...patch } : opMap && i.host === id ? { ...i, ...opMap(i.edge, i.t) } : edgeMap && i.host === id && edgeMap[i.edge] != null ? { ...i, edge: edgeMap[i.edge] } : i)));
  const onLive = React.useCallback(fn => { if (!live.current) live.current = pRef.current; setProject(p => ({ ...p, items: fn(p.items) })); }, []);
  const onBgLive = React.useCallback(bg => { if (!live.current) live.current = pRef.current; setProject(p => ({ ...p, bg })); }, []);
  const onLiveEnd = React.useCallback(() => { if (!live.current) return; const before = live.current; live.current = null; setHist(h => ({ undo: [...h.undo.slice(-59), before], redo: [] })); setDirty(true); }, []);
  const setTool = t => { setToolRaw(t); };
  // rooms start in Fill space mode; other shapes never use it
  React.useEffect(() => { if (tool === 'room' || tool === 'roof') setDrawMode(m => (m === 'rect' ? 'fill' : m)); else setDrawMode(m => (m === 'fill' ? 'rect' : m)); }, [tool]);
  const onSelect = React.useCallback(ids => setSelected(ids), []);

  // Drawing toolbar fits its space without a scrollbar: 0 = icons + labels, 1 = tool labels hidden, 2 = icons only.
  const mainRef = React.useRef(null);
  const [compact, setCompact] = React.useState(0);
  React.useLayoutEffect(() => { setCompact(0); }, [view, lang, tool, drawMode]);
  React.useLayoutEffect(() => {
    const tb = mainRef.current && mainRef.current.querySelector('[role="toolbar"]');
    if (tb && compact < 2 && tb.scrollWidth > tb.clientWidth + 1) setCompact(c => Math.min(2, c + 1));
  });
  React.useEffect(() => {
    const el = mainRef.current; if (!el || !window.ResizeObserver) return;
    let w = el.clientWidth;
    const ro = new ResizeObserver(() => { const nw = el.clientWidth; if (nw !== w) { w = nw; setCompact(0); } });
    ro.observe(el); return () => ro.disconnect();
  }, []);

  const toolsForView = PX.VIEW_TOOLS[view];
  React.useEffect(() => { if (!['calibrate', 'bgmove'].includes(tool) && !toolsForView.flat().includes(tool)) setToolRaw('select'); setSelected(s => s.filter(id => { const it = pRef.current.items.find(i => i.id === id); return it && planVisibility(it, view, pRef.current.layers) === 'on'; })); }, [view]);

  const onCreate = (toolId, pts, extra) => {
    const T = PX.TOOLS[toolId], items = pRef.current.items;
    const { _keep, ...ex } = extra || {}; // _keep: stay in the tool (filling several rooms in a row)
    const it = { id: PX.uid(), type: T.type, ...PX.defaults(T.type, T.preset), ...ex };
    if (pts) it.pts = pts.map(p => [PX.round(p[0]), PX.round(p[1])]);
    if (!ex.name) it.name = PX.defaultName(T.type, it, items);
    if (T.type === 'building' && items.some(i => i.type === 'building')) it.status = 'planned';
    setItems([...items, it]); setSelected([it.id]);
    if (!_keep && !['tree', 'door', 'window'].includes(toolId)) setToolRaw('select');
  };
  // North arrow: rotating it turns the whole drawing (and background) so the building lines up with the grid.
  const selCenter = () => { const sel = pRef.current.items.filter(i => selected.includes(i.id) && i.pts); if (!sel.length) return null; const b = PX.bbox(sel.flatMap(i => i.pts)); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };
  const rotateNorth = delta => { if (!delta || !isFinite(delta)) return; commit(PX.rotateProject(pRef.current, delta, selCenter())); };
  const alignDelta = selected.length === 1 ? PX.alignDelta(project.items.find(i => i.id === selected[0])) : null;
  const setNorth = v => { if (!isFinite(v)) return; const n = PX.normDeg(v); if (n !== PX.normDeg(pRef.current.north || 0)) commit({ ...pRef.current, north: n }); };
  const northProps = { north: project.north || 0, onNorth: rotateNorth, onSetNorth: setNorth, alignDelta };
  const removeIds = ids => { const all = new Set(ids); pRef.current.items.forEach(i => { if (i.host && all.has(i.host)) all.add(i.id); }); return pRef.current.items.filter(i => !all.has(i.id)); };
  const deleteSel = () => { if (!selected.length) return; const n = selected.length; setItems(removeIds(selected)); setSelected([]); note(ax(`Deleted ${n} object(s). Undo restores them.`, `Slettet ${n} objekt(er). Angre henter dem tilbake.`)); };
  const duplicateSel = () => {
    const items = pRef.current.items, map = {}, add = [], off = 100;
    items.filter(i => selected.includes(i.id)).forEach(i => { const id = PX.uid(); map[i.id] = id; if (i.pts) add.push({ ...i, id, pts: i.pts.map(p => [p[0] + off, p[1] + off]) }); else add.push({ ...i, id, t: Math.min(.85, i.t + .15) }); });
    items.filter(i => i.host && map[i.host] && !selected.includes(i.id)).forEach(i => add.push({ ...i, id: PX.uid(), host: map[i.host] }));
    if (!add.length) return; setItems([...items, ...add]); setSelected(Object.values(map));
  };
  const rotateSel = () => {
    const items = pRef.current.items, sel = items.filter(i => selected.includes(i.id) && i.pts); if (!sel.length) return;
    const bb = PX.bbox(sel.flatMap(i => i.pts)), c = [(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2];
    setItems(items.map(i => (selected.includes(i.id) && i.pts ? { ...i, pts: PX.rotate(i.pts, 90, c), angle: i.material === 'deck' ? ((i.angle || 0) + 90) % 180 : i.angle, ...(i.type === 'stove' ? { w: i.d, d: i.w } : {}), ...(i.type === 'tub' ? { stoveAng: ((i.stoveAng != null ? i.stoveAng : 90) + 90) % 360 } : {}) } : i)));
  };
  const selectFromTree = (id, add) => {
    const it = project.items.find(i => i.id === id); if (!it) return;
    const T = PX.TYPES[it.type];
    if (T.roof) setView('roof'); else if (view === 'roof') setView(T.floorOnly ? 'floor' : 'site'); else if (T.floorOnly && view !== 'floor') setView('floor'); else if (T.outdoor && view === 'floor') setView('site');
    setSelected(add ? (selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id]) : [id]); setToolRaw('select');
  };

  const saveFile = () => {
    const blob = new Blob([JSON.stringify(project, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (project.name || 'plan').replace(/[^\wæøåÆØÅ .-]+/g, '') + '.tomteplan.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    setDirty(false); note(ax('Project saved to your downloads as ', 'Prosjektet er lagret i nedlastinger som ') + a.download + '.');
  };
  const openFile = f => { const r = new FileReader(); r.onload = () => { try { const p = JSON.parse(r.result); if (!Array.isArray(p.items)) throw 0; unlink(); commit({ grid: 10, snap: true, layers: {}, ...p }); setSelected([]); setDirty(false); setFitTick(t => t + 1); note(ax(`Opened ${f.name}. ${p.items.length} objects loaded. Undo returns to the previous plan.`, `Åpnet ${f.name}. ${p.items.length} objekter lastet. Angre går tilbake til forrige plan.`)); } catch (e) { err(ax(`${f.name} is not a Tomteplan project file. Nothing was changed.`, `${f.name} er ikke en Tomteplan-prosjektfil. Ingenting ble endret.`)); } }; r.readAsText(f); };
  const importBg = f => { const r = new FileReader(); r.onload = () => { const img = new Image(); img.onload = () => {
    const items = pRef.current.items, bs = items.map(i => itemBBox(i, items)).filter(Boolean), bb = bs.length ? [Math.min(...bs.map(b => b[0])), Math.min(...bs.map(b => b[1])), Math.max(...bs.map(b => b[2]))] : [0, 0, 3000];
    const w = Math.max(1000, bb[2] - bb[0]), h = w * img.naturalHeight / img.naturalWidth;
    commit({ ...pRef.current, bg: { src: r.result, x: bb[0], y: bb[1], w, h, opacity: .5, visible: true } }); setLeftTab('layers');
    note(ax('Background imported. Calibrate the scale so lengths in the image match the drawing.', 'Bakgrunn importert. Kalibrer målestokken så lengdene i bildet stemmer med tegningen.')); }; img.src = r.result; }; r.readAsDataURL(f); };

  React.useEffect(() => {
    const k = e => {
      if (e.target.matches && e.target.matches('input, select, textarea')) return;
      if (dialog || renderOpen) return;
      const mod = e.ctrlKey || e.metaKey, key = e.key.toLowerCase();
      if (mod && key === 'z') { e.preventDefault(); undo(e.shiftKey); return; }
      if (mod && key === 'y') { e.preventDefault(); undo(true); return; }
      if (mod && key === 's') { e.preventDefault(); saveFile(); return; }
      if (mod && key === 'd') { e.preventDefault(); duplicateSel(); return; }
      if (mod && key === 'p') { e.preventDefault(); setDialog('print'); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') { if (selected.length) { e.preventDefault(); deleteSel(); } return; }
      if (e.key === 'Escape') { if (tool !== 'select') setToolRaw('select'); else setSelected([]); return; }
      if (mod || e.altKey) return;
      const id = toolsForView.flat().find(t => PX.TOOLS[t].key === key); if (id) setToolRaw(id);
      if (key === 'r' && e.shiftKey) setDrawMode(m => (tool === 'room' || tool === 'roof' ? (m === 'fill' ? 'rect' : m === 'rect' ? 'poly' : 'fill') : (m === 'rect' ? 'poly' : 'rect')));
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });

  React.useEffect(() => {
    if (!printJob) return;
    const [a, b] = { A4: [297, 210], A3: [420, 297] }[printJob.paper], dims = printJob.orient === 'landscape' ? [a, b] : [b, a];
    const st = document.createElement('style'); st.id = 'plan-page'; st.textContent = `@page{size:${dims[0]}mm ${dims[1]}mm;margin:0}`; document.head.appendChild(st);
    const done = () => { setPrintJob(null); };
    window.addEventListener('afterprint', done);
    const t = setTimeout(() => window.print(), printJob.doc ? 1200 : 350);
    return () => { clearTimeout(t); window.removeEventListener('afterprint', done); st.remove(); };
  }, [printJob]);

  const composePrompt = () => {
    const cam = { aerial: 'bird’s-eye view from the south-west', street: 'eye-level view from the street', garden: 'eye-level view of the garden from the deck', interior: 'interior view of the selected room' }[ai.camera];
    const sty = { photo: 'photorealistic architectural visualisation', model: 'clean white architectural scale model', sketch: 'loose architectural hand sketch' }[ai.style];
    const lt = { summer: 'summer afternoon light', autumn: 'autumn colours', winter: 'winter with snow', evening: 'warm evening light' }[ai.light];
    return [`Render a ${sty}, ${cam}, ${lt}, of a residential property in Norway based on the attached top-down plan (${PX.northTextEn(project.north)}, dimensions in cm).`, ai.prompt, ai.describe ? 'Scene:\n' + PX.describe(project.items, project.north) : ''].filter(Boolean).join('\n\n');
  };

  const narrow = winW < 1280, T = PX.TOOLS[tool] || {};
  const counts = t => project.items.filter(i => i.type === t).length;
  const toolBtn = id => { const d = PX.TOOLS[id]; return <AX.ToolButton key={id} icon={<PIcon name={d.icon} size={16} />} label={PX.lang === 'no' ? d.no : d.en} showLabel={compact < 1} active={tool === id} title={(PX.lang === 'no' ? d.no : d.en) + ' (' + d.key.toUpperCase() + ')'} onClick={() => setToolRaw(id)} />; };

  return <div style={{ height: '100%', minWidth: 900, display: 'flex', flexDirection: 'column', fontSize: 12, background: 'var(--bg)', color: 'var(--text)' }}>
    <AX.Titlebar icon={<PIcon name="House" size={17} style={{ color: 'var(--accent)' }} />} title="Tomteplan" context={project.name} dirty={dirty} tag={narrow ? undefined : ax('Site and floor planner', 'Tomte- og planløsning')}
      trailing={<div style={{ display: 'flex', gap: 4 }}>
        <AX.IconButton icon="Key" label={ax('API keys for rendering', 'API-nøkler for bilder')} onClick={() => setDialog({ kind: 'keys' })} />
        <AX.IconButton icon={theme === 'dark' ? 'Sun' : 'Moon'} label={ax('Switch theme', 'Bytt tema')} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />
      </div>} />
    <AX.CommandBar label={ax('Project commands', 'Prosjektkommandoer')}>
      <AX.Button variant="ghost" icon="FilePlus2" onClick={() => setDialog('new')}>{ax('New project', 'Nytt prosjekt')}</AX.Button>
      <AX.Button variant="ghost" icon="FolderOpen" onClick={() => fileRef.current.click()}>{ax('Open', 'Åpne')}</AX.Button>
      <AX.Button variant="ghost" icon="Save" onClick={saveFile}>{ax('Save', 'Lagre')}</AX.Button>
      <AX.Button variant="ghost" icon={link ? 'Cloud' : 'CloudOff'} onClick={() => setDialog('projects')}>{ax('Projects', 'Prosjekter')}</AX.Button>
      <AX.Separator />
      <AX.Button variant="ghost" icon="Upload" onClick={() => bgRef.current.click()}>{ax('Import background', 'Importer bakgrunn')}</AX.Button>
      <AX.Button variant="ghost" icon="Sparkles" onClick={() => setRenderOpen(true)}>{renderBusy ? ax('Rendering…', 'Lager bilde…') : ax('3D render', '3D-visning')}</AX.Button>
      <AX.Button variant="ghost" icon="Layers" onClick={() => setDialog('doc')}>{ax('Document', 'Dokument')}</AX.Button>
      <AX.Button variant="primary" icon="FileText" onClick={() => setDialog('print')}>{ax('Print / PDF', 'Skriv ut / PDF')}</AX.Button>
      <AX.Spacer />
      <AX.Select size="sm" aria-label={ax('Language', 'Språk')} value={lang} onChange={e => setLang(e.target.value)} options={[{ value: 'en', label: 'English' }, { value: 'no', label: 'Norsk' }]} style={{ width: 96 }} />
      <AX.IconButton icon="Undo2" label={ax('Undo', 'Angre')} disabled={!hist.undo.length} onClick={() => undo(false)} />
      <AX.IconButton icon="Redo2" label={ax('Redo', 'Gjør om')} disabled={!hist.redo.length} onClick={() => undo(true)} />
    </AX.CommandBar>
    {message && <AX.Notification tone={message.error ? 'error' : 'info'} onDismiss={() => setMessage(null)}>{message.text}</AX.Notification>}
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      <aside style={{ width: sidebarW, display: 'flex', flexDirection: 'column', background: 'var(--surface)', flexShrink: 0, minHeight: 0, overflow: 'hidden' }}>
        <AX.SidebarTabs tabs={[{ id: 'explorer', label: ax('Explorer', 'Utforsker'), icon: 'ListTree' }, { id: 'layers', label: ax('View and layers', 'Visning og lag'), icon: 'Layers' }]} value={leftTab} onChange={setLeftTab} />
        {leftTab === 'explorer' ? <PlanExplorer project={project} selected={selected} view={view} onSelect={selectFromTree} onFocus={id => { selectFromTree(id); setFocus({ id, tick: Date.now() }); }} />
          : <PlanLayers northProps={northProps} project={project} view={view} onView={setView} tool={tool} onTool={setToolRaw} onLayers={layers => commit({ ...project, layers })} onProject={p => commit({ ...project, ...p })} onImportBg={() => bgRef.current.click()} onBg={bg => commit({ ...project, bg })} />}
      </aside>
      <AX.Splitter value={sidebarW} min={240} max={480} onChange={setSidebarW} label={ax('Resize explorer', 'Endre bredde på utforsker')} />
      <main ref={mainRef} style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        <AX.Toolbar label={ax('Drawing tools', 'Tegneverktøy')} style={{ overflowX: 'hidden', overflowY: 'hidden' }}>
          <AX.ToolButton icon={<PIcon name="TreeDeciduous" size={16} />} label={ax('Site plan', 'Situasjonsplan')} showLabel={compact < 2} active={view === 'site'} title={ax('Outside view: property, buildings and garden', 'Utendørs: tomt, bygninger og hage')} onClick={() => setView('site')} />
          <AX.ToolButton icon={<PIcon name="Roof" size={16} />} label={ax('Roof plan', 'Takplan')} showLabel={compact < 2} active={view === 'roof'} title={ax('Roofs: type, pitch, ridge and overhangs', 'Tak: type, takvinkel, møne og utstikk')} onClick={() => setView('roof')} />
          <AX.ToolButton icon={<PIcon name="DoorOpen" size={16} />} label={ax('Floor plan', 'Plantegning')} showLabel={compact < 2} active={view === 'floor'} title={ax('Inside view: walls, rooms, doors and windows', 'Innendørs: vegger, rom, dører og vinduer')} onClick={() => setView('floor')} />
          {toolsForView.map((grp, gi) => <React.Fragment key={gi}><AX.Separator />{grp.map(toolBtn)}</React.Fragment>)}
          {T.kind === 'poly' && <><AX.Separator />
            <AX.ToolButton icon="Square" label={ax('Rectangle', 'Rektangel')} showLabel={compact < 1} active={drawMode === 'rect'} title={ax('Rectangle (Shift+R toggles)', 'Rektangel (Shift+R bytter)')} onClick={() => setDrawMode('rect')} />
            {(tool === 'room' || tool === 'roof') && <AX.ToolButton icon="SquareDashedMousePointer" label={tool === 'roof' ? ax('From building', 'Fra bygning') : ax('Fill space', 'Fyll rom')} showLabel={compact < 1} active={drawMode === 'fill'} title={ax('Click inside walls to make a room that fits (Shift+R cycles)', 'Klikk innenfor veggene for å lage et rom som passer (Shift+R bytter)')} onClick={() => setDrawMode('fill')} />}
            <AX.ToolButton icon="Pentagon" label={ax('Polygon', 'Polygon')} showLabel={compact < 1} active={drawMode === 'poly'} title={ax('Free shape (Shift+R toggles)', 'Fri form (Shift+R bytter)')} onClick={() => setDrawMode('poly')} /></>}
          <AX.Separator /><span style={{ display: 'inline-flex', gap: 10, flexShrink: 0, whiteSpace: 'nowrap' }}><AX.Checkbox label={ax('Snap', 'Fest')} checked={project.snap !== false} onChange={c => commit({ ...project, snap: c })} /><AX.Checkbox label={compact < 2 ? ax('Right angles', 'Rette vinkler') : '90°'} checked={ortho} onChange={setOrtho} /></span>
          <AX.Spacer />{compact < 1 && <CursorBadge />}
        </AX.Toolbar>
        <div style={{ flex: 1, position: 'relative', minHeight: 200 }}>
          <PlanCanvas ortho={ortho} northProps={northProps} project={project} view={view} tool={tool} drawMode={drawMode} selected={selected} theme={theme} onSelect={onSelect} onCreate={onCreate} onLive={onLive} onLiveEnd={onLiveEnd}
            onTool={setToolRaw} onBgLive={onBgLive} fitTick={fitTick} focus={focus} onCalibrate={(a, b) => setDialog({ kind: 'calibrate', a, b })} />
        </div>
      </main>
      <PropertiesDock project={project} selected={selected} view={view} onUpdate={update} onUpdateMany={updateMany} onUpdateEach={updateEach} onDelete={deleteSel} onDuplicate={duplicateSel} onRotate={rotateSel}
        onZoom={id => setFocus({ id, tick: Date.now() })} onClear={() => setSelected([])} />
    </div>
    <AX.StatusBar>
      <AX.StatusItem><AX.StatusDot status="ready" />{ax('Autosaved in this browser', 'Autolagret i nettleseren')}</AX.StatusItem>
      <AX.StatusItem>{counts('building')} {ax('buildings', 'bygninger')} · {counts('room')} {ax('rooms', 'rom')} · {counts('surface')} {ax('surfaces', 'flater')} · {counts('tree')} {ax('trees', 'trær')}</AX.StatusItem>
      <AX.StatusItem grow />
      <AX.StatusItem>{view === 'site' ? ax('Site plan', 'Situasjonsplan') : view === 'roof' ? ax('Roof plan', 'Takplan') : ax('Floor plan', 'Plantegning')} · {ax('Units: cm', 'Enhet: cm')}{project.snap !== false ? ' · ' + ax('Grid ', 'Rutenett ') + (project.grid || 10) + ' cm' : ''}</AX.StatusItem>
      <AX.StatusItem>{!link ? ax('This browser only', 'Bare denne nettleseren') : syncState === 'conflict' ? ax('Server: newer version elsewhere', 'Server: nyere versjon et annet sted') : syncState === 'offline' ? ax('Server not answering', 'Serveren svarer ikke') : syncState === 'saving' ? ax('Saving to server…', 'Lagrer på serveren…') : ax('Saved on server', 'Lagret på serveren')}</AX.StatusItem>
      <AX.StatusItem>{dirty ? ax('Not saved to file', 'Ikke lagret til fil') : ax('Saved to file', 'Lagret til fil')}</AX.StatusItem>
    </AX.StatusBar>
    <input ref={fileRef} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={e => { const f = e.target.files[0]; if (f) openFile(f); e.target.value = ''; }} />
    <input ref={bgRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={e => { const f = e.target.files[0]; if (f) importBg(f); e.target.value = ''; }} />
    {(renderOpen || renderBusy) && <RenderDialog hidden={!renderOpen} onClose={() => setRenderOpen(false)} onBusy={setRenderBusy} project={project} ai={ai} aiCfg={aiCfg} keysTick={keysTick} imagesTick={imagesTick} onAiCfg={p => saveAiCfg({ ...aiCfg, ...p })} onAi={p => setAiState(s => ({ ...s, ...p }))} onSettings={provider => setDialog({ kind: 'keys', provider })}
          onProject={p => commit({ ...pRef.current, ...p })} onNote={(t, isErr) => (isErr ? err(t) : note(t))} />}
    {dialog === 'new' && <NewProjectDialog onCancel={() => setDialog(null)} onCreate={(name, address) => { unlink(); commit({ name, address, author: '', items: [], bg: null, grid: 10, snap: true, layers: {} }); setSelected([]); setDialog(null); setView('site'); setFitTick(t => t + 1); note(ax('Project created. Start with the property line, then draw the existing buildings.', 'Prosjektet er opprettet. Start med tomtegrensen, og tegn så eksisterende bygninger.')); }} />}
    {dialog === 'print' && <PrintDialog project={project} view={view} onCancel={() => setDialog(null)} onPrint={job => { setDialog(null); setPrintJob(job); if (job.author !== project.author || job.address !== project.address) setProject(p => ({ ...p, author: job.author, address: job.address })); }} />}
    {dialog && dialog.kind === 'keys' && <KeysDialog provider={dialog.provider} onClose={changed => { setDialog(null); if (changed) setKeysTick(t => t + 1); }} />}
    {dialog === 'projects' && <ProjectsDialog project={project} link={link} syncState={syncState} onClose={() => setDialog(null)} onSaveNew={saveNewToServer} onOpen={openFromServer} onUnlink={unlink} onRestore={restoreVersion}
      onDeleted={id => { if (linkRef.current && linkRef.current.id === id) unlink(); }} />}
    {dialog && dialog.kind === 'calibrate' && <CalibrateDialog measured={PX.dist(dialog.a, dialog.b)} onCancel={() => setDialog(null)} onApply={real => {
      const s = real / PX.dist(dialog.a, dialog.b), a = dialog.a, bg = project.bg;
      commit({ ...project, bg: { ...bg, x: PX.round(a[0] + (bg.x - a[0]) * s), y: PX.round(a[1] + (bg.y - a[1]) * s), w: bg.w * s, h: bg.h * s } }); setDialog(null);
      note(ax('Background scaled. Lengths in the image now match the drawing. Undo restores the previous size.', 'Bakgrunnen er skalert. Lengder i bildet stemmer nå med tegningen. Angre gir forrige størrelse.')); }} />}
    {dialog === 'doc' && <DocWizard project={project} onCancel={() => setDialog(null)} onSave={doc => { commit({ ...pRef.current, doc }); setDialog(null); note(ax('Document saved with the project.', 'Dokumentet er lagret med prosjektet.')); }}
      onPrint={(doc, images) => { commit({ ...pRef.current, doc }); setDialog(null); setPrintJob({ doc, images, paper: doc.paper || 'A4', orient: doc.orient || 'landscape' }); }} />}
    {printJob && ReactDOM.createPortal(printJob.doc ? <DocPrint job={printJob} project={project} /> : <PrintSheet job={printJob} project={project} />, document.getElementById('print-root'))}
  </div>;
}
