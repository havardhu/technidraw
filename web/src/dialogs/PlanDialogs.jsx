import React from 'react';
import PLAN from '../model/plan-model.js';
import DS from '../ui/workbench.js';
import { PLAN_PAL, planVisibility, PlanContent } from '../render/plan-render.jsx';
import { itemBBox } from '../canvas/PlanCanvas.jsx';
// Dialogs: print/PDF with scale, new project, calibration.
const PD = PLAN;
const PDA = DS;
const dt = (en, no) => PD.t(en, no);

export const PAPERS = { A4: [297, 210], A3: [420, 297] };
export const SCALES = [20, 50, 100, 150, 200, 250, 500, 1000];

// the property line and leased plots can be left out, so the sheet fits the buildings instead
export const printLayers = job => (job.boundary === false ? { ...(job.layers || {}), boundary: false } : job.layers);
export function printGeometry(job, items) {
  const [a, b] = PAPERS[job.paper], [pw, ph] = job.orient === 'landscape' ? [a, b] : [b, a];
  const W = pw - 20, H = ph - 20 - 24;
  const vis = items.filter(i => planVisibility(i, job.view, printLayers(job)) !== 'hidden');
  const bs = vis.map(i => itemBBox(i, items)).filter(Boolean);
  const bb = bs.length ? [Math.min(...bs.map(x => x[0])), Math.min(...bs.map(x => x[1])), Math.max(...bs.map(x => x[2])), Math.max(...bs.map(x => x[3]))] : [0, 0, 1000, 1000];
  const need = s => [(bb[2] - bb[0]) * 10 / s, (bb[3] - bb[1]) * 10 / s];
  const fits = s => { const [nw, nh] = need(s); return nw <= W && nh <= H; };
  return { pw, ph, W, H, bb, need, fits, best: SCALES.find(fits) };
}

export function PrintSheet({ job, project }) {
  const g = printGeometry(job, project.items), s = job.scale;
  const cw = g.W * s / 10, ch = g.H * s / 10, cx = (g.bb[0] + g.bb[2]) / 2, cy = (g.bb[1] + g.bb[3]) / 2;
  const kPrint = (g.W / cw) * 3.7795; // px per cm on paper
  const barM = [1, 2, 5, 10, 20, 50, 100].filter(m => m * 1000 / s <= 60).pop() || 1, barMm = barM * 1000 / s;
  const cell = { padding: '1.6mm 2.4mm', borderLeft: '0.25mm solid #111', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '0.8mm', minWidth: 0 };
  const lab = { fontSize: '1.9mm', letterSpacing: '.2mm', textTransform: 'uppercase', color: '#555' };
  const val = { fontSize: '3mm', fontWeight: 600, color: '#111', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' };
  return <div className="print-sheet" style={{ width: g.pw + 'mm', height: g.ph + 'mm', padding: '10mm', boxSizing: 'border-box', background: '#fff', color: '#111', fontFamily: '"Segoe UI", "Open Sans", sans-serif', pageBreakAfter: 'always' }}>
    <div style={{ width: '100%', height: '100%', border: '0.35mm solid #111', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }}>
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        <svg width={g.W + 'mm'} height={(g.H - 0.7) + 'mm'} viewBox={`${cx - cw / 2} ${cy - ch / 2} ${cw} ${ch}`} style={{ display: 'block' }}>
          <PlanContent items={project.items} view={job.view} layers={printLayers(job)} pal={PLAN_PAL.print} k={kPrint} pid={'pr' + (job.preview ? 'v' : '')} print bg={job.bg ? project.bg : null} highlight={job.highlight || 'both'} lengths={job.lengths !== false ? .17 * s : 0} />
        </svg>
        <div style={{ position: 'absolute', right: '5mm', top: '4mm', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5mm', transform: `rotate(${project.north || 0}deg)` }}>
          <span style={{ fontSize: '3mm', fontWeight: 600 }}>N</span>
          <svg width="5mm" height="7mm" viewBox="0 0 14 18"><path d="M7 0L14 18L7 13L0 18Z" fill="#111"></path></svg>
        </div>
      </div>
      <div style={{ height: '24mm', borderTop: '0.35mm solid #111', display: 'grid', gridTemplateColumns: '1.6fr 1.1fr .8fr .9fr 1.2fr', flexShrink: 0 }}>
        <div style={{ ...cell, borderLeft: 0 }}><span style={lab}>{dt('Project', 'Prosjekt')}</span><span style={{ ...val, fontSize: '3.6mm' }}>{job.title}</span><span style={{ fontSize: '2.4mm', color: '#333' }}>{job.address}</span></div>
        <div style={cell}><span style={lab}>{dt('Drawing', 'Tegning')}</span><span style={val}>{job.view === 'site' ? dt('Site plan', 'Situasjonsplan') : job.view === 'roof' ? dt('Roof plan', 'Takplan') : dt('Floor plan', 'Plantegning')}</span><span style={{ fontSize: '2.2mm', color: '#555' }}>{dt('Dimensions in cm', 'Mål i cm')}{job.highlight === 'planned' ? dt(' · planned in colour', ' · planlagt i farge') : job.highlight === 'existing' ? dt(' · existing in colour', ' · eksisterende i farge') : ''}</span></div>
        <div style={cell}><span style={lab}>{dt('Scale', 'Målestokk')}</span><span style={val}>1:{s} · {job.paper}</span>
          <svg width={barMm + 6 + 'mm'} height="4.5mm" viewBox={`0 0 ${barMm + 6} 4.5`} style={{ overflow: 'visible' }}>
            {[0, 1, 2, 3, 4].map(i => <rect key={i} x={i * barMm / 5} y="0.3" width={barMm / 5} height="1.4" fill={i % 2 ? '#fff' : '#111'} stroke="#111" strokeWidth=".15"></rect>)}
            <text x="0" y="4.3" fontSize="1.9" fill="#111">0</text><text x={barMm} y="4.3" fontSize="1.9" fill="#111" textAnchor="middle">{barM} m</text>
          </svg></div>
        <div style={cell}><span style={lab}>{dt('Date', 'Dato')}</span><span style={val}>{new Date().toLocaleDateString(PD.lang === 'no' ? 'nb-NO' : 'en-GB')}</span></div>
        <div style={cell}><span style={lab}>{dt('Drawn by', 'Tegnet av')}</span><span style={val}>{job.author || '—'}</span><span style={{ fontSize: '2.1mm', color: '#555' }}>Tomteplan</span></div>
      </div>
    </div>
  </div>;
}

export function PrintDialog({ project, view, onCancel, onPrint }) {
  const [job, setJob] = React.useState(() => { const j = { paper: 'A4', orient: 'landscape', scale: 100, view, title: project.name, address: project.address || '', author: project.author || '', layers: project.layers, bg: false, highlight: 'both', lengths: true }; const g0 = printGeometry(j, project.items); if (!g0.fits(100) && g0.best) j.scale = g0.best; return j; });
  const set = p => setJob(j => ({ ...j, ...p }));
  const g = printGeometry(job, project.items), [nw, nh] = g.need(job.scale), ok = g.fits(job.scale);
  const previewW = 398, sc = previewW / (g.pw * 3.7795);
  return <PDA.Modal title={dt('Print or save as PDF', 'Skriv ut eller lagre som PDF')} eyebrow={dt('Export', 'Eksport')} width={460} onClose={onCancel} onSubmit={e => { e.preventDefault(); onPrint(job); }}>
    <div style={{ width: previewW, height: g.ph * 3.7795 * sc, border: '1px solid var(--border)', overflow: 'hidden', background: '#fff', flexShrink: 0 }}>
      <div style={{ transform: `scale(${sc})`, transformOrigin: '0 0' }}><PrintSheet job={{ ...job, preview: true }} project={project} /></div>
    </div>
    <PDA.FieldPair>
      <PDA.Field label={dt('Drawing', 'Tegning')}><PDA.Select value={job.view} onChange={e => set({ view: e.target.value })} options={[{ value: 'site', label: dt('Site plan', 'Situasjonsplan') }, { value: 'floor', label: dt('Floor plan', 'Plantegning') }, { value: 'roof', label: dt('Roof plan', 'Takplan') }]} /></PDA.Field>
      <PDA.Field label={dt('Scale', 'Målestokk')}><PDA.Select value={String(job.scale)} onChange={e => set({ scale: +e.target.value })} options={SCALES.map(s => ({ value: String(s), label: '1:' + s }))} /></PDA.Field>
    </PDA.FieldPair>
    <PDA.FieldPair>
      <PDA.Field label={dt('Paper', 'Papir')}><PDA.Select value={job.paper} onChange={e => set({ paper: e.target.value })} options={['A4', 'A3']} /></PDA.Field>
      <PDA.Field label={dt('Orientation', 'Retning')}><PDA.Select value={job.orient} onChange={e => set({ orient: e.target.value })} options={[{ value: 'landscape', label: dt('Landscape', 'Liggende') }, { value: 'portrait', label: dt('Portrait', 'Stående') }]} /></PDA.Field>
    </PDA.FieldPair>
    {!ok ? <PDA.Notification tone="error">{dt(`At 1:${job.scale} the drawing needs ${Math.round(nw)} × ${Math.round(nh)} mm and the sheet has ${g.W} × ${g.H} mm. Parts outside the frame are cut off.`, `I 1:${job.scale} trenger tegningen ${Math.round(nw)} × ${Math.round(nh)} mm, og arket har ${g.W} × ${g.H} mm. Deler utenfor rammen blir kuttet.`)}
      {g.best && <> <a href="#" onClick={e => { e.preventDefault(); set({ scale: g.best }); }}>{dt('Use 1:', 'Bruk 1:') + g.best}</a></>}</PDA.Notification>
      : <PDA.Hint>{dt(`Drawing uses ${Math.round(nw)} × ${Math.round(nh)} mm of ${g.W} × ${g.H} mm.`, `Tegningen bruker ${Math.round(nw)} × ${Math.round(nh)} mm av ${g.W} × ${g.H} mm.`)}</PDA.Hint>}
    <PDA.FieldPair>
      <PDA.Field label={dt('Highlight', 'Fremhev')}><PDA.Select value={job.highlight} onChange={e => set({ highlight: e.target.value })} options={[{ value: 'both', label: dt('Both (all in colour)', 'Begge (alt i farge)') }, { value: 'planned', label: dt('Planned (new)', 'Planlagt (ny)') }, { value: 'existing', label: dt('Existing', 'Eksisterende') }]} /></PDA.Field>
      <PDA.Field label={dt('Side lengths', 'Sidelengder')}><PDA.Select value={job.lengths ? 'on' : 'off'} onChange={e => set({ lengths: e.target.value === 'on' })} options={[{ value: 'on', label: dt('Show in cm', 'Vis i cm') }, { value: 'off', label: dt('Hide', 'Skjul') }]} /></PDA.Field>
    </PDA.FieldPair>
    {job.highlight !== 'both' && <PDA.Hint>{dt('Everything that is not highlighted is drawn in grey. Planned means new buildings and decks (with their doors and windows); everything else counts as existing.', 'Alt som ikke er fremhevet, tegnes i grått. Planlagt betyr nye bygninger og plattinger (med dører og vinduer); alt annet regnes som eksisterende.')}</PDA.Hint>}
    <PDA.Field label={dt('Project title', 'Prosjekttittel')}><PDA.TextInput value={job.title} onChange={e => set({ title: e.target.value })} /></PDA.Field>
    <PDA.FieldPair>
      <PDA.Field label={dt('Address', 'Adresse')}><PDA.TextInput value={job.address} onChange={e => set({ address: e.target.value })} /></PDA.Field>
      <PDA.Field label={dt('Drawn by', 'Tegnet av')}><PDA.TextInput value={job.author} onChange={e => set({ author: e.target.value })} /></PDA.Field>
    </PDA.FieldPair>
    {project.items.some(i => i.type === 'boundary' || i.type === 'lease') && <PDA.Checkbox label={dt('Include property line and leased plot', 'Ta med tomtegrense og festetomt')} checked={job.boundary !== false}
      onChange={c => { const nj = { ...job, boundary: c }, g2 = printGeometry(nj, project.items); set({ boundary: c, scale: g2.best || job.scale }); }} />}
    {project.bg && <PDA.Checkbox label={dt('Include background image', 'Ta med bakgrunnsbilde')} checked={job.bg} onChange={c => set({ bg: c })} />}
    <PDA.Hint>{dt('In the print dialog choose Save as PDF, and set scale to 100% (Actual size) so 1:' + job.scale + ' stays accurate on paper.', 'I utskriftsvinduet velger du Lagre som PDF og setter skalering til 100 % (faktisk størrelse) så 1:' + job.scale + ' stemmer på papiret.')}</PDA.Hint>
    <PDA.ButtonRow><PDA.Button onClick={onCancel}>{dt('Cancel', 'Avbryt')}</PDA.Button><PDA.Button type="submit" variant="primary" icon="FileText">{dt('Print', 'Skriv ut')}</PDA.Button></PDA.ButtonRow>
  </PDA.Modal>;
}

export function NewProjectDialog({ onCancel, onCreate }) {
  const [name, setName] = React.useState(dt('New plan', 'Ny plan')), [address, setAddress] = React.useState('');
  return <PDA.Modal title={dt('New project', 'Nytt prosjekt')} onClose={onCancel} onSubmit={e => { e.preventDefault(); if (name.trim()) onCreate(name.trim(), address.trim()); }}>
    <PDA.Field label={dt('Project name', 'Prosjektnavn')}><PDA.TextInput autoFocus value={name} onChange={e => setName(e.target.value)} /></PDA.Field>
    <PDA.Field label={dt('Address', 'Adresse')}><PDA.TextInput value={address} placeholder={dt('Street, postcode and town', 'Gate, postnummer og sted')} onChange={e => setAddress(e.target.value)} /></PDA.Field>
    <PDA.Hint>{dt('The current plan is replaced. Undo restores it, or save it first to keep a file.', 'Gjeldende plan erstattes. Angre henter den tilbake, eller lagre den først for å beholde en fil.')}</PDA.Hint>
    <PDA.ButtonRow><PDA.Button onClick={onCancel}>{dt('Cancel', 'Avbryt')}</PDA.Button><PDA.Button type="submit" variant="primary" disabled={!name.trim()}>{dt('Create project', 'Opprett prosjekt')}</PDA.Button></PDA.ButtonRow>
  </PDA.Modal>;
}

export function CalibrateDialog({ measured, onCancel, onApply }) {
  const [v, setV] = React.useState(String(Math.round(measured)));
  const real = PD.num(v);
  return <PDA.Modal title={dt('Calibrate background scale', 'Kalibrer bakgrunnens målestokk')} onClose={onCancel} onSubmit={e => { e.preventDefault(); if (real > 0) onApply(real); }}>
    <PDA.Hint>{dt('The two points are ', 'De to punktene er ') + PD.fmtCm(measured) + dt(' cm apart in the drawing now.', ' cm fra hverandre i tegningen nå.')}</PDA.Hint>
    <PDA.Field label={dt('Real distance (cm)', 'Faktisk avstand (cm)')}><PDA.TextInput mono autoFocus value={v} onChange={e => setV(e.target.value)} invalid={!(real > 0)} /></PDA.Field>
    <PDA.Hint>{dt('The image is resized around the first point. Drawn objects stay unchanged.', 'Bildet skaleres rundt det første punktet. Tegnede objekter endres ikke.')}</PDA.Hint>
    <PDA.ButtonRow><PDA.Button onClick={onCancel}>{dt('Cancel', 'Avbryt')}</PDA.Button><PDA.Button type="submit" variant="primary" disabled={!(real > 0)}>{dt('Apply scale', 'Bruk målestokk')}</PDA.Button></PDA.ButtonRow>
  </PDA.Modal>;
}
