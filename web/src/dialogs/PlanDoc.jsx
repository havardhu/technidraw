import React from 'react';
import PLAN from '../model/plan-model.js';
import DS from '../ui/workbench.js';
import { plan3dData, plan3dSides, plan3dDataUrl, plan3dCamFromAi } from '../render/Plan3D.jsx';
import { SCALES, printGeometry, PrintSheet } from '../dialogs/PlanDialogs.jsx';
import { photoStore, shrinkPhoto, imageScope } from '../imaging/files';
// Document wizard: a multi-page PDF of plan sheets, 3D views, elevations, renders, photos and text.
// The document is stored in the project (project.doc); images live in this browser (photoStore).
const PDC = PLAN;
const PDCA = DS;
const ct = (en, no) => PDC.t(en, no);

export const DOC_PAPERS = { A4: [297, 210], A3: [420, 297] };
export const DOC_TYPES = {
  cover: ['Cover page', 'Forside', 'File'],
  plan: ['Plan drawing', 'Plantegning', 'Map'],
  view3d: ['3D view', '3D-visning', 'Package'],
  facades: ['Elevations', 'Fasader', 'Columns2'],
  image: ['Render or photo', 'Bilde eller foto', 'Sparkles'],
  text: ['Text page', 'Tekstside', 'Type'],
};
export const docId = () => 'pg' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
export const docBuildings = project => project.items.filter(i => i.type === 'building' && i.pts && i.pts.length > 2);
export const docPageTitle = (pg, project) => {
  if (pg.title) return pg.title;
  if (pg.type === 'plan') return pg.view === 'roof' ? ct('Roof plan', 'Takplan') : pg.view === 'floor' ? ct('Floor plan', 'Plantegning') : ct('Site plan', 'Situasjonsplan');
  if (pg.type === 'view3d') return ct('3D view from the ', '3D-visning fra ') + PDC.lbl(PDC.CAM_DIR_NAMES[pg.dir] || PDC.CAM_DIR_NAMES.SW);
  if (pg.type === 'facades') { const b = project.items.find(i => i.id === pg.building); return ct('Elevations', 'Fasader') + (b ? ' – ' + b.name : ''); }
  if (pg.type === 'cover') return project.name || 'Tomteplan';
  return PDC.lbl(DOC_TYPES[pg.type]);
};
export function docNewPage(type, project) {
  const b = docBuildings(project), planned = b.find(x => x.status === 'planned') || b[0];
  const base = { id: docId(), type, title: '', caption: '' };
  if (type === 'cover') return { ...base, subtitle: ct('Plans and illustrations', 'Tegninger og illustrasjoner'), image: null, toc: true };
  if (type === 'plan') return { ...base, view: 'site', scale: 'auto', highlight: PDC.hasPlanned(project.items) ? 'planned' : 'both', lengths: true, boundary: false };
  if (type === 'view3d') return { ...base, dir: 'SW', camera: 'aerial', highlight: false };
  if (type === 'facades') return { ...base, building: planned ? planned.id : null, highlight: false };
  if (type === 'image') return { ...base, image: null };
  if (type === 'text') return { ...base, title: ct('Description', 'Beskrivelse'), body: '' };
  return base;
}
export function docDefault(project) {
  const pages = [docNewPage('cover', project), docNewPage('plan', project), docNewPage('view3d', project)];
  const b = docBuildings(project).find(x => x.status === 'planned'); if (b) pages.push(docNewPage('facades', project));
  return { paper: 'A4', orient: 'landscape', author: project.author || '', pages };
}

// ---- page rendering (used by the preview and the print)
export const docSheet = (doc, extra) => { const [a, b] = DOC_PAPERS[doc.paper || 'A4'], [pw, ph] = doc.orient === 'portrait' ? [b, a] : [a, b]; return { pw, ph, ...extra }; };
export function DocFrame({ doc, project, pg, n, total, children }) {
  const { pw, ph } = docSheet(doc), cell = { padding: '1.4mm 2.4mm', borderLeft: '0.25mm solid #111', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '0.6mm', minWidth: 0 };
  const lab = { fontSize: '1.8mm', letterSpacing: '.2mm', textTransform: 'uppercase', color: '#555' }, val = { fontSize: '2.9mm', fontWeight: 600, color: '#111', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' };
  return <div className="print-sheet" style={{ width: pw + 'mm', height: ph + 'mm', padding: '10mm', boxSizing: 'border-box', background: '#fff', color: '#111', fontFamily: '"Segoe UI", "Open Sans", sans-serif', pageBreakAfter: 'always', overflow: 'hidden' }}>
    <div style={{ width: '100%', height: '100%', border: '0.35mm solid #111', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }}>
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden', minHeight: 0 }}>{children}</div>
      <div style={{ height: '15mm', borderTop: '0.35mm solid #111', display: 'grid', gridTemplateColumns: '1.6fr 1.6fr .9fr .7fr', flexShrink: 0 }}>
        <div style={{ ...cell, borderLeft: 0 }}><span style={lab}>{ct('Project', 'Prosjekt')}</span><span style={val}>{project.name}{project.address ? ' · ' + project.address : ''}</span></div>
        <div style={cell}><span style={lab}>{ct('Page', 'Side')}</span><span style={val}>{docPageTitle(pg, project)}</span></div>
        <div style={cell}><span style={lab}>{ct('Date', 'Dato')}</span><span style={val}>{new Date().toLocaleDateString(PDC.lang === 'no' ? 'nb-NO' : 'en-GB')}</span></div>
        <div style={cell}><span style={lab}>{ct('Sheet', 'Ark')}</span><span style={val}>{n} / {total}</span></div>
      </div>
    </div>
  </div>;
}
export const docImgBox = (src, caption, alt) => <div style={{ position: 'absolute', inset: '5mm', display: 'flex', flexDirection: 'column', gap: '2.5mm' }}>
  <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    {src ? <img src={src} alt={alt || ''} style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} /> : <div style={{ color: '#999', fontSize: '4mm' }}>{ct('No image chosen', 'Ikke valgt bilde')}</div>}
  </div>
  {caption && <div style={{ fontSize: '3.2mm', lineHeight: 1.45, color: '#222', flexShrink: 0 }}>{caption}</div>}
</div>;

export function DocPage({ doc, project, pg, n, total, images, preview }) {
  const north = project.north || 0, { pw, ph } = docSheet(doc), boxW = pw - 30, boxH = ph - 20 - 15 - 10; // inner picture area in mm
  const pxW = Math.round(boxW * 6), pxH = Math.round(boxH * 6);
  const img3d = React.useMemo(() => {
    if (pg.type !== 'view3d') return null;
    const data = plan3dData(project, undefined, !!pg.highlight && PDC.hasPlanned(project.items)), cam = plan3dCamFromAi({ dir: pg.dir, camera: pg.camera }, data.scene.size);
    // narrow (portrait) pages need the camera further back to keep the model in frame; then the page's zoom
    const aspect = boxW / boxH; cam.dist = cam.dist * Math.max(1, 1.55 / aspect) / ((pg.zoom || 100) / 100);
    return plan3dDataUrl(data, cam, north, preview ? Math.round(pxW / 3) : pxW, preview ? Math.round(pxH / 3) : pxH);
  }, [pg.type, pg.dir, pg.camera, pg.highlight, pg.zoom, project.items, project.palette, north, pxW, pxH, preview]);
  const fac = React.useMemo(() => {
    if (pg.type !== 'facades') return null;
    const b = project.items.find(i => i.id === pg.building && i.type === 'building'); if (!b) return [];
    const data = plan3dData(project, b.id, !!pg.highlight), sides = plan3dSides(b, north).slice(0, 4), cols = 2, w = Math.round(pxW / cols / (preview ? 3 : 1)), h = Math.round(pxH / 2 / (preview ? 3 : 1));
    // every elevation at the same scale: fit the building's widest extent and its height
    const ext = (() => { const ps = data.tris.filter(t => !t.ground).flatMap(t => t.v); if (!ps.length) return [1000, 500]; const xs = ps.map(p => p[0]), ys = ps.map(p => p[1]), zs = ps.map(p => p[2]); return [Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)), Math.max(...zs) - Math.min(0, ...zs)]; })();
    return sides.map(s => ({ name: s.name, url: plan3dDataUrl(data, { az: s.az, el: 0.01, dist: data.scene.size * 4 + 2000, ortho: true }, north, w, h, 'image/jpeg', ext) }));
  }, [pg.type, pg.building, pg.highlight, project.items, project.palette, north, pxW, pxH, preview]);

  if (pg.type === 'plan') {
    const job0 = { paper: doc.paper || 'A4', orient: doc.orient || 'landscape', view: pg.view || 'site', title: project.name, address: project.address || '', author: doc.author || project.author || '', layers: project.layers || {}, bg: false, highlight: pg.highlight || 'both', lengths: pg.lengths !== false, boundary: pg.boundary, preview };
    const g = printGeometry({ ...job0, scale: 100 }, project.items), scale = pg.scale === 'auto' || !pg.scale ? (g.best || 1000) : +pg.scale;
    return <PrintSheet job={{ ...job0, scale }} project={project} />;
  }
  let body = null;
  if (pg.type === 'cover') {
    const src = pg.image && images[pg.image];
    body = <div style={{ position: 'absolute', inset: '9mm', display: 'flex', gap: '8mm' }}>
      <div style={{ flex: src ? '0 0 42%' : 1, display: 'flex', flexDirection: 'column', gap: '3mm', minWidth: 0 }}>
        <div style={{ fontSize: '2.6mm', letterSpacing: '.4mm', textTransform: 'uppercase', color: '#666' }}>{project.address || ''}</div>
        <div style={{ fontSize: '11mm', fontWeight: 700, lineHeight: 1.05 }}>{pg.title || project.name}</div>
        {pg.subtitle && <div style={{ fontSize: '5mm', color: '#333', lineHeight: 1.25 }}>{pg.subtitle}</div>}
        {pg.caption && <div style={{ fontSize: '3.3mm', color: '#333', lineHeight: 1.5, whiteSpace: 'pre-wrap', marginTop: '3mm' }}>{pg.caption}</div>}
        {pg.toc !== false && <div style={{ marginTop: 'auto', fontSize: '3.1mm', lineHeight: 1.7 }}>
          <div style={{ fontSize: '2.2mm', letterSpacing: '.3mm', textTransform: 'uppercase', color: '#666', marginBottom: '1mm' }}>{ct('Contents', 'Innhold')}</div>
          {doc.pages.map((p, i) => i === 0 ? null : <div key={p.id} style={{ display: 'flex', gap: '2mm' }}><span style={{ width: '6mm', color: '#666' }}>{i + 1}</span><span>{docPageTitle(p, project)}</span></div>)}
        </div>}
        {doc.author && <div style={{ fontSize: '2.9mm', color: '#555', marginTop: pg.toc !== false ? '2mm' : 'auto' }}>{ct('Prepared by ', 'Utarbeidet av ')}{doc.author}</div>}
      </div>
      {src && <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center' }}><img src={src} alt="" style={{ width: '100%', maxHeight: '100%', objectFit: 'cover', display: 'block' }} /></div>}
    </div>;
  } else if (pg.type === 'view3d') body = docImgBox(img3d, pg.caption, docPageTitle(pg, project));
  else if (pg.type === 'image') body = docImgBox(pg.image && images[pg.image], pg.caption, pg.caption);
  else if (pg.type === 'facades') body = <div style={{ position: 'absolute', inset: '5mm', display: 'flex', flexDirection: 'column', gap: '2mm' }}>
    {!fac || !fac.length ? <div style={{ color: '#999', fontSize: '4mm', margin: 'auto' }}>{ct('Choose a building', 'Velg en bygning')}</div>
      : <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', gap: '3mm' }}>
        {fac.map(f => <figure key={f.name} style={{ margin: 0, display: 'flex', flexDirection: 'column', minHeight: 0, border: '0.2mm solid #ccc' }}>
          <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}><img src={f.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} /></div>
          <figcaption style={{ fontSize: '2.8mm', fontWeight: 600, padding: '1mm 2mm', borderTop: '0.2mm solid #ccc' }}>{ct('Facing ', 'Mot ') + f.name}</figcaption>
        </figure>)}
      </div>}
    {pg.caption && <div style={{ fontSize: '3.2mm', lineHeight: 1.45 }}>{pg.caption}</div>}
  </div>;
  else if (pg.type === 'text') body = <div style={{ position: 'absolute', inset: '10mm 14mm', overflow: 'hidden' }}>
    <div style={{ fontSize: '7mm', fontWeight: 700, marginBottom: '4mm' }}>{pg.title}</div>
    <div style={{ fontSize: '3.6mm', lineHeight: 1.6, whiteSpace: 'pre-wrap', columnCount: doc.orient === 'portrait' ? 1 : 2, columnGap: '10mm' }}>{pg.body}</div>
  </div>;
  return <DocFrame doc={doc} project={project} pg={pg} n={n} total={total}>{body}</DocFrame>;
}

export function DocPrint({ job, project }) {
  const doc = job.doc;
  return <>{doc.pages.map((pg, i) => <DocPage key={pg.id} doc={doc} project={project} pg={pg} n={i + 1} total={doc.pages.length} images={job.images || {}} />)}</>;
}

// ---- the wizard
export function DocWizard({ project, onCancel, onSave, onPrint }) {
  const [doc, setDoc] = React.useState(() => (project.doc && project.doc.pages ? project.doc : docDefault(project)));
  const [sel, setSel] = React.useState(() => (doc.pages[0] || {}).id), [lib, setLib] = React.useState([]), [adding, setAdding] = React.useState(false);
  const photoKey = imageScope(project), upRef = React.useRef(null);
  React.useEffect(() => { let live = true; photoStore.list(photoKey).then(l => { if (live) setLib(l); }); return () => { live = false; }; }, [photoKey]);
  const images = React.useMemo(() => Object.fromEntries(lib.map(p => [p.id, p.url])), [lib]);
  const set = p => setDoc(d => ({ ...d, ...p })), pages = doc.pages, idx = Math.max(0, pages.findIndex(p => p.id === sel)), pg = pages[idx];
  const setPg = patch => setDoc(d => ({ ...d, pages: d.pages.map(p => (p.id === pg.id ? { ...p, ...patch } : p)) }));
  const add = type => { const np = docNewPage(type, project);
    if (type === 'view3d') { const last = doc.pages.slice(0, idx + 1).reverse().find(p => p.type === 'view3d') || doc.pages.find(p => p.type === 'view3d'); if (last) { np.zoom = last.zoom; np.camera = last.camera; np.highlight = last.highlight; } } /* new 3D views start like the last one */ if (type === 'image') { const r = lib.find(p => p.kind === 'render') || lib[0]; if (r) np.image = r.id; } setDoc(d => { const ps = d.pages.slice(); ps.splice(idx + 1, 0, np); return { ...d, pages: ps }; }); setSel(np.id); setAdding(false); };
  const move = dir => setDoc(d => { const ps = d.pages.slice(), j = idx + dir; if (j < 0 || j >= ps.length) return d; [ps[idx], ps[j]] = [ps[j], ps[idx]]; return { ...d, pages: ps }; });
  const del = () => setDoc(d => { const ps = d.pages.filter(p => p.id !== pg.id); setSel((ps[Math.min(idx, ps.length - 1)] || {}).id); return { ...d, pages: ps }; });
  const upload = async files => { for (const f of [...files]) { try { const p = { id: 'dc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), project: photoKey, kind: 'doc', name: f.name, note: '', at: Date.now(), url: await shrinkPhoto(f, 2400) }; await photoStore.put(p); setLib(l => [...l, p]); if (pg && (pg.type === 'image' || pg.type === 'cover')) setPg({ image: p.id }); } catch (e) {} } };
  const midRef = React.useRef(null), [midW, setMidW] = React.useState(480);
  React.useEffect(() => { const el = midRef.current; if (!el || !window.ResizeObserver) return; const ro = new ResizeObserver(([e]) => setMidW(Math.max(240, Math.floor(e.contentRect.width)))); ro.observe(el); return () => ro.disconnect(); }, []);
  const { pw, ph } = docSheet(doc), maxH = 470, prevW = Math.min(midW, Math.floor(maxH * pw / ph)), sc = prevW / (pw * 3.7795);
  const field = (label, el) => <PDCA.Field label={label}>{el}</PDCA.Field>;
  const txt = (label, k, ph2, rows) => field(label, rows ? <textarea value={pg[k] || ''} rows={rows} placeholder={ph2} onChange={e => setPg({ [k]: e.target.value })} style={{ font: 'inherit', fontSize: 12, lineHeight: 1.5, color: 'var(--text)', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 3, padding: '6px 8px', resize: 'vertical', outline: 'none' }} />
    : <PDCA.TextInput value={pg[k] || ''} placeholder={ph2} onChange={e => setPg({ [k]: e.target.value })} />);
  const sel2 = (label, k, opts) => field(label, <PDCA.Select aria-label={label} value={String(pg[k] == null ? '' : pg[k])} onChange={e => setPg({ [k]: e.target.value === 'true' ? true : e.target.value === 'false' ? false : e.target.value })} options={opts.map(([v, l]) => ({ value: String(v), label: l }))} />);
  const picker = <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
    <PDCA.Eyebrow>{ct('Image', 'Bilde')}</PDCA.Eyebrow>
    {lib.length ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 5, maxHeight: 190, overflow: 'auto' }}>
      {lib.slice().reverse().map(p => <button key={p.id} type="button" aria-pressed={pg.image === p.id} title={p.note || p.name || (p.kind === 'render' ? ct('Render', 'Bilde') : '')} onClick={() => setPg({ image: pg.image === p.id && pg.type === 'cover' ? null : p.id })}
        style={{ padding: 0, borderRadius: 3, cursor: 'pointer', overflow: 'hidden', position: 'relative', border: '2px solid ' + (pg.image === p.id ? 'var(--accent)' : 'transparent'), background: 'none' }}>
        <img src={p.url} alt="" style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', display: 'block' }} />
        <span style={{ position: 'absolute', left: 2, bottom: 2, font: '600 9px var(--font-ui)', padding: '0 4px', borderRadius: 2, background: 'rgba(0,0,0,.6)', color: '#fff' }}>{p.kind === 'render' ? ct('Render', 'Bilde') : p.kind === 'doc' ? ct('Upload', 'Opplastet') : ct('Photo', 'Foto')}</span>
      </button>)}
    </div> : <PDCA.Hint>{ct('No images yet. Renders and photos from the 3D render tab show up here, or upload one.', 'Ingen bilder ennå. Bilder og foto fra 3D-visning-fanen vises her, eller last opp et.')}</PDCA.Hint>}
    <PDCA.Button size="sm" icon="Upload" onClick={() => upRef.current && upRef.current.click()}>{ct('Upload image', 'Last opp bilde')}</PDCA.Button>
    <input ref={upRef} type="file" accept="image/*" multiple hidden onChange={e => { upload(e.target.files); e.target.value = ''; }} />
  </div>;
  const dirOpts = Object.keys(PDC.CAM_DIRS).map(k => [k, PDC.lbl(PDC.CAM_DIR_NAMES[k])]);
  let settings = null;
  if (pg) {
    if (pg.type === 'cover') settings = <>{txt(ct('Title', 'Tittel'), 'title', project.name)}{txt(ct('Subtitle', 'Undertittel'), 'subtitle')}{txt(ct('Intro text', 'Innledning'), 'caption', ct('What the document shows…', 'Hva dokumentet viser…'), 3)}
      <PDCA.Checkbox label={ct('List the contents', 'Vis innholdsliste')} checked={pg.toc !== false} onChange={c => setPg({ toc: c })} />{picker}</>;
    else if (pg.type === 'plan') settings = <>
      <PDCA.FieldPair>{sel2(ct('Drawing', 'Tegning'), 'view', [['site', ct('Site plan', 'Situasjonsplan')], ['floor', ct('Floor plan', 'Plantegning')], ['roof', ct('Roof plan', 'Takplan')]])}
        {sel2(ct('Scale', 'Målestokk'), 'scale', [['auto', ct('Fit the page', 'Tilpass siden')], ...SCALES.map(s => [s, '1:' + s])])}</PDCA.FieldPair>
      <PDCA.FieldPair>{sel2(ct('Highlight', 'Fremhev'), 'highlight', [['both', ct('All in colour', 'Alt i farger')], ['planned', ct('New (planned)', 'Nytt (planlagt)')], ['existing', ct('Existing', 'Eksisterende')]])}
        {sel2(ct('Side lengths', 'Sidelengder'), 'lengths', [[true, ct('Show', 'Vis')], [false, ct('Hide', 'Skjul')]])}</PDCA.FieldPair>
      {project.items.some(i => i.type === 'boundary' || i.type === 'lease') && <PDCA.Checkbox label={ct('Include property line and leased plot', 'Ta med tomtegrense og festetomt')} checked={pg.boundary !== false} onChange={c => setPg({ boundary: c })} />}
      {txt(ct('Page title (optional)', 'Sidetittel (valgfritt)'), 'title')}</>;
    else if (pg.type === 'view3d') settings = <>
      <PDCA.FieldPair>{sel2(ct('Seen from the', 'Sett fra'), 'dir', dirOpts)}{sel2(ct('Camera', 'Kamera'), 'camera', [['aerial', ct('Bird’s-eye', 'Fugleperspektiv')], ['eye', ct('Eye level', 'Øyehøyde')]])}</PDCA.FieldPair>
      <PDCA.Field label={ct('Zoom', 'Zoom') + ' (' + (pg.zoom || 100) + ' %)'}><div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr auto', gap: 6, alignItems: 'center' }}>
        <PDCA.IconButton icon="Minus" label={ct('Zoom out', 'Zoom ut')} onClick={() => setPg({ zoom: Math.max(40, Math.round(((pg.zoom || 100) / 1.15) / 5) * 5) })} />
        <input type="range" min="40" max="400" step="5" value={pg.zoom || 100} aria-label={ct('Zoom', 'Zoom')} onChange={e => setPg({ zoom: +e.target.value })} style={{ width: '100%', accentColor: 'var(--accent)' }} />
        <PDCA.IconButton icon="Plus" label={ct('Zoom in', 'Zoom inn')} onClick={() => setPg({ zoom: Math.min(400, Math.round(((pg.zoom || 100) * 1.15) / 5) * 5) })} />
      </div></PDCA.Field>
      {PDC.hasPlanned(project.items) && <PDCA.Checkbox label={ct('Only the new parts in colour', 'Bare det nye i farger')} checked={!!pg.highlight} onChange={c => setPg({ highlight: c })} />}
      {txt(ct('Page title (optional)', 'Sidetittel (valgfritt)'), 'title')}{txt(ct('Caption', 'Bildetekst'), 'caption', '', 2)}</>;
    else if (pg.type === 'facades') settings = <>
      {sel2(ct('Building', 'Bygning'), 'building', docBuildings(project).map(b => [b.id, b.name || PDC.typeName('building')]))}
      {txt(ct('Page title (optional)', 'Sidetittel (valgfritt)'), 'title')}{txt(ct('Caption', 'Bildetekst'), 'caption', '', 2)}
      <PDCA.Hint>{ct('Straight-on views of each side, without perspective, named by the way each side faces.', 'Rette fasadeoppriss uten perspektiv, navngitt etter hvilken vei siden vender.')}</PDCA.Hint></>;
    else if (pg.type === 'image') settings = <>{picker}{txt(ct('Page title', 'Sidetittel'), 'title', ct('Render or photo', 'Bilde eller foto'))}{txt(ct('Caption', 'Bildetekst'), 'caption', ct('Illustration of the new sauna seen from the deck…', 'Illustrasjon av ny badstue sett fra terrassen…'), 2)}</>;
    else if (pg.type === 'text') settings = <>{txt(ct('Heading', 'Overskrift'), 'title')}{txt(ct('Text', 'Tekst'), 'body', ct('Describe the project, materials, distances to the property line…', 'Beskriv prosjektet, materialer, avstander til tomtegrensen…'), 10)}</>;
  }
  return <PDCA.Modal title={ct('Document / PDF', 'Dokument / PDF')} eyebrow={ct('Several pages in one PDF', 'Flere sider i én PDF')} width={1010} onClose={onCancel} onSubmit={e => { e.preventDefault(); onPrint(doc, images); }}>
    <div style={{ display: 'grid', gridTemplateColumns: '200px minmax(0, 1fr) 250px', gap: 16, alignItems: 'start' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <PDCA.FieldPair>
          <PDCA.Field label={ct('Paper', 'Papir')}><PDCA.Select value={doc.paper} onChange={e => set({ paper: e.target.value })} options={['A4', 'A3']} /></PDCA.Field>
          <PDCA.Field label={ct('Orientation', 'Retning')}><PDCA.Select value={doc.orient} onChange={e => set({ orient: e.target.value })} options={[{ value: 'landscape', label: ct('Landscape', 'Liggende') }, { value: 'portrait', label: ct('Portrait', 'Stående') }]} /></PDCA.Field>
        </PDCA.FieldPair>
        <PDCA.Field label={ct('Prepared by', 'Utarbeidet av')}><PDCA.TextInput value={doc.author || ''} onChange={e => set({ author: e.target.value })} /></PDCA.Field>
        <PDCA.Eyebrow>{ct('Pages', 'Sider')}</PDCA.Eyebrow>
        <div role="listbox" aria-label={ct('Pages', 'Sider')} style={{ display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 300, overflow: 'auto' }}>
          {pages.map((p, i) => <button key={p.id} type="button" role="option" aria-selected={p.id === pg.id} onClick={() => setSel(p.id)}
            style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '5px 7px', border: '1px solid ' + (p.id === pg.id ? 'var(--accent)' : 'transparent'), borderRadius: 3, background: p.id === pg.id ? 'var(--accent-soft)' : 'transparent', color: 'var(--text)', cursor: 'pointer', font: 'inherit', fontSize: 12, textAlign: 'left' }}>
            <span style={{ width: 16, color: 'var(--text-muted)', fontSize: 11 }}>{i + 1}</span><PDCA.Icon name={DOC_TYPES[p.type][2]} size={13} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{docPageTitle(p, project)}</span></button>)}
        </div>
        {pg && <div style={{ display: 'flex', gap: 4 }}>
          <PDCA.IconButton icon="ArrowUp" label={ct('Move page up', 'Flytt siden opp')} disabled={idx === 0} onClick={() => move(-1)} />
          <PDCA.IconButton icon="ArrowDown" label={ct('Move page down', 'Flytt siden ned')} disabled={idx === pages.length - 1} onClick={() => move(1)} />
          <PDCA.IconButton icon="Trash2" label={ct('Remove page', 'Fjern siden')} onClick={del} />
        </div>}
        {!adding ? <PDCA.Button size="sm" icon="Plus" onClick={() => setAdding(true)}>{ct('Add page', 'Legg til side')}</PDCA.Button>
          : <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>{Object.keys(DOC_TYPES).map(k => <PDCA.Button key={k} size="sm" icon={DOC_TYPES[k][2]} onClick={() => add(k)}>{PDC.lbl(DOC_TYPES[k])}</PDCA.Button>)}
            <PDCA.Button size="sm" variant="ghost" onClick={() => setAdding(false)}>{ct('Cancel', 'Avbryt')}</PDCA.Button></div>}
      </div>
      <div ref={midRef} style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'center', minWidth: 0 }}>
        {pg ? <div style={{ width: prevW, height: ph * 3.7795 * sc, border: '1px solid var(--border)', overflow: 'hidden', background: '#fff' }}>
          <div style={{ transform: `scale(${sc})`, transformOrigin: '0 0' }}><DocPage doc={doc} project={project} pg={pg} n={idx + 1} total={pages.length} images={images} preview /></div>
        </div> : <PDCA.Hint>{ct('Add a page to start.', 'Legg til en side for å begynne.')}</PDCA.Hint>}
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{pg ? ct(`Page ${idx + 1} of ${pages.length}`, `Side ${idx + 1} av ${pages.length}`) : ''}</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 9, maxHeight: 520, overflow: 'auto', paddingRight: 2 }}>
        {pg && <PDCA.Eyebrow>{PDC.lbl(DOC_TYPES[pg.type])}</PDCA.Eyebrow>}
        {settings}
      </div>
    </div>
    <PDCA.Hint>{ct('In the print window choose “Save as PDF” and scale 100% so plan scales stay exact. The document is saved with the project; images stay in this browser.', 'I utskriftsvinduet velger du «Lagre som PDF» og skala 100 % så målestokkene stemmer. Dokumentet lagres med prosjektet; bildene blir i denne nettleseren.')}</PDCA.Hint>
    <PDCA.ButtonRow>
      <PDCA.Button onClick={() => onSave(doc)}>{ct('Save and close', 'Lagre og lukk')}</PDCA.Button>
      <PDCA.Button type="submit" variant="primary" icon="FileText" disabled={!pages.length}>{ct('Print / save PDF', 'Skriv ut / lagre PDF')}</PDCA.Button>
    </PDCA.ButtonRow>
  </PDCA.Modal>;
}

