import React from 'react';
import PLAN from '../model/plan-model.js';
import DS from '../ui/workbench.js';
// 3D model view: a small software renderer (z-buffer, sun shading, outlines) for the scene built from the plan.
// No external 3D library: the scene is a few hundred polygons, so a plain canvas rasteriser is quick enough.
const P3 = PLAN;

// camera: compass direction the camera stands in (deg, using the plan's north arrow), elevation (deg), distance (cm)
export function plan3dCamera(scene, cam, north) {
  const s = (cam.az + (north || 0)) * Math.PI / 180, el = cam.el * Math.PI / 180;
  const dir = [Math.sin(s) * Math.cos(el), Math.cos(s) * Math.cos(el), Math.sin(el)]; // world: x east-ish, y north-ish (plan up), z up
  const t = [scene.center[0] + (cam.tx || 0), scene.center[1] + (cam.ty || 0), scene.center[2] + (cam.tz || 0)], pos = [t[0] + dir[0] * cam.dist, t[1] + dir[1] * cam.dist, t[2] + dir[2] * cam.dist];
  const f = [-dir[0], -dir[1], -dir[2]], up = [0, 0, 1];
  const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nz = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
  const r = nz(cr(f, up)), u = cr(r, f);
  return { pos, f, r, u };
}

export function renderPlan3D(canvas, tris, cam, opts) {
  const W = canvas.width, H = canvas.height, ctx = canvas.getContext('2d');
  const img = ctx.createImageData(W, H), px = img.data, zb = new Float32Array(W * H);
  // sky (left out when the model is drawn over a photo)
  const greySky = !!opts.greySky; if (!opts.transparent) for (let y = 0; y < H; y++) { const t = y / H, r = greySky ? 214 - 34 * t : 196 - 40 * t, g = 214 - 34 * t, b = greySky ? 214 - 34 * t : 232 - 26 * t; for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255; } }
  const { pos, f, r, u } = cam, foc = (H / 2) / Math.tan((opts.fov || 34) * Math.PI / 360), near = 20;
  const view = p => { const d = [p[0] - pos[0], p[1] - pos[1], p[2] - pos[2]]; return [d[0] * r[0] + d[1] * r[1] + d[2] * r[2], d[0] * u[0] + d[1] * u[1] + d[2] * u[2], d[0] * f[0] + d[1] * f[1] + d[2] * f[2]]; };
  let proj = v => [W / 2 + v[0] / v[2] * foc, H / 2 - v[1] / v[2] * foc, 1 / v[2]];
  if (opts.ortho) { // straight-on drawing: fit everything except the ground into the frame
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    tris.forEach(t => { if (t.ground) return; t.v.forEach(p => { const v = view(p); x0 = Math.min(x0, v[0]); x1 = Math.max(x1, v[0]); y0 = Math.min(y0, v[1]); y1 = Math.max(y1, v[1]); }); });
    if (!isFinite(x0)) { x0 = y0 = -500; x1 = y1 = 500; }
    const sc = opts.orthoSpan ? Math.min(W * .9 / opts.orthoSpan[0], H * .85 / opts.orthoSpan[1]) : Math.min(W * .86 / Math.max(1, x1 - x0), H * .8 / Math.max(1, y1 - y0)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    proj = v => [W / 2 + (v[0] - cx) * sc, H / 2 - (v[1] - cy) * sc, 1e6 - v[2]]; // depth must be linear on screen without perspective
    // side views look at the ground edge-on: paint the ground below the ground line
    if (opts.groundAt && Math.abs(f[2]) < .3) { const yg = Math.max(0, Math.round(proj(view(opts.groundAt))[1])); for (let y = yg; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; px[i] = 201; px[i + 1] = 207; px[i + 2] = 192; } }
  }
  const clipNear = vs => { const out = []; for (let i = 0; i < vs.length; i++) { const a = vs[i], b = vs[(i + 1) % vs.length], ia = a[2] >= near, ib = b[2] >= near; if (ia) out.push(a);
    if (ia !== ib) { const t = (near - a[2]) / (b[2] - a[2]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, near]); } } return out; };
  const sun = opts.sun, sky = .38;
  const fill = (A, B, C, col) => {
    const minX = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), maxX = Math.min(W - 1, Math.ceil(Math.max(A[0], B[0], C[0])));
    const minY = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), maxY = Math.min(H - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
    const area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (Math.abs(area) < 1e-9) return;
    for (let y = minY; y <= maxY; y++) { const py = y + .5;
      for (let x = minX; x <= maxX; x++) { const pxx = x + .5;
        const w0 = ((B[0] - pxx) * (C[1] - py) - (B[1] - py) * (C[0] - pxx)) / area, w1 = ((C[0] - pxx) * (A[1] - py) - (C[1] - py) * (A[0] - pxx)) / area, w2 = 1 - w0 - w1;
        if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
        const z = w0 * A[2] + w1 * B[2] + w2 * C[2], k = y * W + x; if (z <= zb[k]) continue; zb[k] = z;
        const i = k * 4; if (!col) { px[i + 3] = 0; continue; } px[i] = col[0]; px[i + 1] = col[1]; px[i + 2] = col[2]; px[i + 3] = 255; } }
  };
  const lines = [];
  tris.forEach(t => {
    if (opts.transparent && t.ground) return;
    const n = t.n, lam = Math.max(0, n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2]), hemi = .5 + .5 * n[2];
    const k = .52 * (.8 + .2 * hemi) + .58 * lam, col = t.c.map(v => Math.min(255, v * k));
    const vv = clipNear(t.v.map(view)); if (vv.length < 3) return;
    // back faces of closed shapes are still drawn (walls are single-sided planes), darker so they read as shade
    // onlyPlanned: what exists today still hides what is behind it, but is not painted
    const ps = vv.map(proj), c2 = opts.onlyPlanned && !t.pl ? null : col; for (let i = 1; i < ps.length - 1; i++) fill(ps[0], ps[i], ps[i + 1], c2);
  });
  // outlines, tested against the depth buffer
  const line = (a, b, col, wpx) => { const va = view(a), vb = view(b); let A = va, B = vb; if (A[2] < near && B[2] < near) return;
    if (A[2] < near) { const t = (near - A[2]) / (B[2] - A[2]); A = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, near]; }
    if (B[2] < near) { const t = (near - B[2]) / (A[2] - B[2]); B = [B[0] + (A[0] - B[0]) * t, B[1] + (A[1] - B[1]) * t, near]; }
    const pa = proj(A), pb = proj(B), steps = Math.ceil(Math.max(Math.abs(pb[0] - pa[0]), Math.abs(pb[1] - pa[1]))) + 1; if (steps > 6000) return;
    for (let s = 0; s <= steps; s++) { const t = s / steps, x = pa[0] + (pb[0] - pa[0]) * t, y = pa[1] + (pb[1] - pa[1]) * t, z = pa[2] + (pb[2] - pa[2]) * t;
      for (let oy = 0; oy < wpx; oy++) for (let ox = 0; ox < wpx; ox++) { const xi = Math.floor(x) + ox, yi = Math.floor(y) + oy; if (xi < 0 || yi < 0 || xi >= W || yi >= H) continue; const k = yi * W + xi;
        if (z < zb[k] - (opts.ortho ? 3 : zb[k] * .003)) continue; const i = k * 4; if (opts.transparent && !px[i + 3]) { px[i] = col[0]; px[i + 1] = col[1]; px[i + 2] = col[2]; px[i + 3] = 255; continue; } px[i] = px[i] * .45 + col[0] * .55; px[i + 1] = px[i + 1] * .45 + col[1] * .55; px[i + 2] = px[i + 2] * .45 + col[2] * .55; } } };
  opts.edges.forEach(e => { if (opts.onlyPlanned && !e.pl) return; if (opts.transparent && e.g) return; line(e[0], e[1], opts.edgeCol || [30, 30, 32], opts.lineW || 1); });
  ctx.putImageData(img, 0, 0);
}

export function plan3dData(project, only, highlight) {
    const sc = P3.scene3d(project, { only, highlight }), tris = [], edges = [];
    sc.polys.forEach(p => {
      const v = p.v; let nx = 0, ny = 0, nz = 0; for (let i = 0; i < v.length; i++) { const a = v[i], b = v[(i + 1) % v.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
      const l = Math.hypot(nx, ny, nz) || 1, n = [nx / l, ny / l, nz / l];
      P3.triangulate(v).forEach(([a, b, c]) => tris.push({ v: [v[a], v[b], v[c]], c: p.c, n, ground: !!p.ground, pl: !!p.pl }));
      if (p.e) for (let i = 0; i < v.length; i++) { const e = [v[i], v[(i + 1) % v.length]]; e.pl = !!p.pl; e.g = !!p.ground; edges.push(e); }
    });
    return { scene: sc, tris, edges, highlight: !!highlight };
}
export function usePlan3D(project, only, highlight) {
  return React.useMemo(() => plan3dData(project, only, highlight), [project.items, project.palette, project.north, only, !!highlight]);
}
// straight-on elevation cameras for one building: one per distinct wall direction, plus the top view
export function plan3dSides(building, north) {
  const f = P3.facades([building], north)[0], out = []; if (!f) return out;
  f.walls.forEach(w => { const az = Math.round(w.az); if (!out.some(o => Math.abs(((o.az - az + 540) % 360) - 180) < 8)) out.push({ az, name: w.faces }); });
  return out.sort((a, b) => a.az - b.az);
}
// render the model to a data URL (for document pages)
export function plan3dDataUrl(data, cam, north, W, H, fmt = 'image/jpeg', orthoSpan) {
  const off = document.createElement('canvas'); off.width = W * 2; off.height = H * 2;
  renderPlan3D(off, data.tris, plan3dCamera(data.scene, cam, north), { greySky: data.highlight, sun: PLAN3D_SUN(north), edges: data.edges, lineW: 2, fov: 34, ortho: cam.ortho, orthoSpan, groundAt: [data.scene.center[0], data.scene.center[1], 0] });
  const out = document.createElement('canvas'); out.width = W; out.height = H; const g = out.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(off, 0, 0, W, H);
  return out.toDataURL(fmt, .92);
}

export const PLAN3D_SUN = north => { const s = (205 + (north || 0)) * Math.PI / 180, el = 42 * Math.PI / 180; return [Math.sin(s) * Math.cos(el), Math.cos(s) * Math.cos(el), Math.sin(el)]; };

// draw the model into a canvas of the given CSS size; supersampled when idle for smooth edges
export function Plan3DCanvas({ data, cam, north, width, height, onCam, interactive, canvasRef, transparent }) {
  const ref = React.useRef(null), drag = React.useRef(null), [busy, setBusy] = React.useState(false);
  React.useEffect(() => { if (canvasRef) canvasRef.current = ref.current; });
  React.useEffect(() => {
    const cv = ref.current; if (!cv) return; const ss = busy ? 1 : 2;
    const off = document.createElement('canvas'); off.width = Math.round(width * ss); off.height = Math.round(height * ss);
    renderPlan3D(off, data.tris, plan3dCamera(data.scene, cam, north), { greySky: data.highlight, sun: PLAN3D_SUN(north), edges: data.edges, lineW: ss, ortho: cam.ortho, fov: cam.fov, transparent, groundAt: [data.scene.center[0], data.scene.center[1], 0] });
    cv.width = width * 2; cv.height = height * 2; const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(off, 0, 0, cv.width, cv.height);
  }, [data, cam.az, cam.el, cam.dist, cam.ortho, cam.fov, cam.tx, cam.ty, cam.tz, transparent, north, width, height, busy]);
  // drag turns the model; Shift+drag, right-drag or middle-drag moves it sideways and up/down
  const down = e => { if (!interactive) return; drag.current = { x: e.clientX, y: e.clientY, c: { ...cam }, pan: e.shiftKey || e.button === 1 || e.button === 2 }; setBusy(true); e.currentTarget.setPointerCapture(e.pointerId); };
  const move = e => { const d = drag.current; if (!d) return;
    if (d.pan) { const k = plan3dCamera(data.scene, d.c, north), s = d.c.dist / ((height / 2) / Math.tan((d.c.fov || 34) * Math.PI / 360)), dx = (e.clientX - d.x) * s, dy = (e.clientY - d.y) * s;
      onCam({ ...d.c, tx: (d.c.tx || 0) - k.r[0] * dx + k.u[0] * dy, ty: (d.c.ty || 0) - k.r[1] * dx + k.u[1] * dy, tz: (d.c.tz || 0) - k.r[2] * dx + k.u[2] * dy }); return; }
    onCam({ ...d.c, az: (d.c.az - (e.clientX - d.x) * .4 + 360) % 360, el: Math.max(2, Math.min(85, d.c.el + (e.clientY - d.y) * .3)) }); };
  const up = () => { if (drag.current) { drag.current = null; setBusy(false); } };
  const wheel = e => { if (!interactive) return; e.preventDefault(); onCam({ ...cam, dist: Math.max(300, Math.min(20000, cam.dist * (e.deltaY > 0 ? 1.12 : 1 / 1.12))) }); };
  React.useEffect(() => { const cv = ref.current; if (!cv || !interactive) return; cv.addEventListener('wheel', wheel, { passive: false }); return () => cv.removeEventListener('wheel', wheel); });
  return <canvas ref={ref} role="img" aria-label={P3.t('3D model of the plan', '3D-modell av planen')} onContextMenu={e => { if (interactive) e.preventDefault(); }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
    style={{ width, height, display: 'block', borderRadius: 4, cursor: interactive ? (drag.current ? 'grabbing' : 'grab') : 'default', touchAction: 'none' }}></canvas>;
}

// camera presets shared with the prompt: direction from the "Seen from" setting, height from the camera type
export function plan3dCamFromAi(ai, size) {
  const az = ai.az != null ? ai.az : P3.CAM_DIRS[ai.dir] != null ? P3.CAM_DIRS[ai.dir] : 225, eye = ai.camera === 'eye' || ai.camera === 'street' || ai.camera === 'garden';
  return { az, el: ai.el != null ? ai.el : eye ? 8 : 34, dist: ai.dist != null ? ai.dist : size * (eye ? 1.55 : 1.3) + 300 };
}

export function Plan3DViewer({ project, ai, onAi, onClose, onNote }) {
  const data = usePlan3D(project, undefined, ai.highlight === 'planned' && P3.hasPlanned(project.items)), north = project.north || 0, [cam, setCam] = React.useState(() => plan3dCamFromAi(ai, data.scene.size));
  const big = React.useRef(null), A = DS, t = P3.t;
  const nearestDir = az => Object.keys(P3.CAM_DIRS).reduce((b, k) => (Math.abs(((P3.CAM_DIRS[k] - az + 540) % 360) - 180) < Math.abs(((P3.CAM_DIRS[b] - az + 540) % 360) - 180) ? k : b), 'N');
  const save = () => plan3dBlob(data, cam, north).then(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = (project.name || 'plan').replace(/[^\wæøåÆØÅ .-]+/g, '') + ' - 3D ' + nearestDir(cam.az) + '.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    onNote(t('3D image saved to your downloads as ', '3D-bildet er lagret i nedlastinger som ') + a.download + '.'); });
  const useAngle = () => { onAi({ dir: nearestDir(cam.az), el: Math.round(cam.el), dist: Math.round(cam.dist), camera: cam.el < 15 ? 'eye' : 'aerial' }); onNote(t('The prompt now uses this camera angle.', 'Beskrivelsen bruker nå denne kameravinkelen.')); };
  return <A.Modal title={t('3D model', '3D-modell')} eyebrow={t('From your plan', 'Fra planen din')} width={940} onClose={onClose} onSubmit={e => { e.preventDefault(); onClose(); }}>
    <Plan3DCanvas data={data} cam={cam} north={north} width={892} height={520} onCam={setCam} interactive canvasRef={big} />
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
      <span style={{ fontSize: 11, color: 'var(--muted)', marginRight: 4 }}>{t('Seen from', 'Sett fra')}</span>
      {Object.keys(P3.CAM_DIRS).map(k => <A.Button key={k} size="sm" active={nearestDir(cam.az) === k && Math.abs(((P3.CAM_DIRS[k] - cam.az + 540) % 360) - 180) < 3} onClick={() => setCam(c => ({ ...c, az: P3.CAM_DIRS[k] }))}>{k}</A.Button>)}
      <span style={{ width: 8 }}></span>
      <A.Button size="sm" onClick={() => setCam(c => ({ ...c, el: 34, dist: data.scene.size * 1.3 + 300 }))}>{t('Bird’s-eye', 'Fugleperspektiv')}</A.Button>
      <A.Button size="sm" onClick={() => setCam(c => ({ ...c, el: 8, dist: data.scene.size * 1.55 + 300 }))}>{t('Eye level', 'Øyehøyde')}</A.Button>
    </div>
    <A.Hint>{t('Drag to turn the model, scroll to zoom. Directions follow the north arrow. This is a simple model straight from your measurements: use it as image 1 for the photorealistic render so the shapes, doors and windows stay right.', 'Dra for å snu modellen, rull for å zoome. Retningene følger nordpilen. Dette er en enkel modell rett fra målene dine: bruk den som bilde 1 i den fotorealistiske visningen, så former, dører og vinduer blir riktige.')}</A.Hint>
    <A.ButtonRow>
      <A.Button onClick={useAngle}>{t('Use this angle in the prompt', 'Bruk denne vinkelen i beskrivelsen')}</A.Button>
      <A.Button icon="Download" onClick={save}>{t('Download 3D image (PNG)', 'Last ned 3D-bilde (PNG)')}</A.Button>
      <A.Button type="submit" variant="primary">{t('Done', 'Ferdig')}</A.Button>
    </A.ButtonRow>
  </A.Modal>;
}

// live 3D view of one building in its Properties: top view or a straight-on view of each side
export function Building3D({ project, building }) {
  const A = DS, t = P3.t, north = project.north || 0, data = usePlan3D(project, building.id);
  const sides = React.useMemo(() => { const f = P3.facades([building], north)[0], out = []; if (!f) return out;
    f.walls.forEach(w => { const az = Math.round(w.az); if (!out.some(o => Math.abs(((o.az - az + 540) % 360) - 180) < 8)) out.push({ az, name: w.faces }); }); return out.sort((a, b) => a.az - b.az); }, [building.pts, north]);
  const [view, setView] = React.useState('top'), [big, setBig] = React.useState(false);
  const cur = view === 'top' ? null : sides.find(s => String(s.az) === view) || sides[0];
  const cam = !cur ? { az: (180 - north + 360) % 360, el: 89.5, dist: data.scene.size * 4 + 2000, ortho: true } : { az: cur.az, el: 0.01, dist: data.scene.size * 4 + 2000, ortho: true };
  const short = n => n.split('-').map(w => w[0].toUpperCase()).join('');
  const buttons = <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
    <A.Button size="sm" active={view === 'top'} onClick={() => setView('top')}>{t('Top', 'Ovenfra')}</A.Button>
    {sides.map(s => <A.Button key={s.az} size="sm" active={cur === s} title={t('Straight-on view of the ' + s.name + '-facing side', 'Rett forfra mot siden som vender mot ' + s.name)} onClick={() => setView(String(s.az))}>{short(s.name)}</A.Button>)}
  </div>;
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
    <A.Eyebrow>{t('3D view', '3D-visning')}</A.Eyebrow>
    <button type="button" onClick={() => setBig(true)} aria-label={t('Open the 3D view larger', 'Åpne 3D-visningen større')} style={{ padding: 0, border: '1px solid var(--border)', borderRadius: 4, background: 'none', cursor: 'zoom-in', display: 'block' }}>
      <Plan3DCanvas data={data} cam={cam} north={north} width={294} height={200} onCam={() => {}} />
    </button>
    {buttons}
    <A.Hint>{cur ? t(`Seen straight on from the ${cur.name}, at eye level, without perspective. Only this building and its roof.`, `Sett rett forfra fra ${cur.name}, i øyehøyde, uten perspektiv. Bare denne bygningen og taket.`) : t('Seen from straight above. Only this building and its roof.', 'Sett rett ovenfra. Bare denne bygningen og taket.')}</A.Hint>
    {big && <A.Modal title={building.name || t('Building', 'Bygning')} eyebrow={t('3D view', '3D-visning')} width={940} onClose={() => setBig(false)} onSubmit={e => { e.preventDefault(); setBig(false); }}>
      <Plan3DCanvas data={data} cam={cam} north={north} width={892} height={540} onCam={() => {}} />
      {buttons}
      <A.ButtonRow><A.Button type="submit" variant="primary">{t('Done', 'Ferdig')}</A.Button></A.ButtonRow>
    </A.Modal>}
  </div>;
}

// the 3D model as a PNG (same framing as the downloaded image), used as image 1 for the photorealistic render
export function plan3dBlob(data, cam, north, W = 1536, H = 1024) {
  const off = document.createElement('canvas'); off.width = W * 2; off.height = H * 2;
  renderPlan3D(off, data.tris, plan3dCamera(data.scene, cam, north), { greySky: data.highlight, sun: PLAN3D_SUN(north), edges: data.edges, lineW: 2, fov: 34 });
  const out = document.createElement('canvas'); out.width = W; out.height = H; const g = out.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(off, 0, 0, W, H);
  return new Promise((res, rej) => out.toBlob(b => (b ? res(b) : rej(new Error('canvas'))), 'image/png'));
}

// the photo with the planned parts drawn on it from a camera lined up with the photo (what exists today hides them but is not drawn)
export async function plan3dGuideBlob(data, cam, north, photoBlob, maxW = 1536) {
  const url = URL.createObjectURL(photoBlob);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const W = Math.min(maxW, img.naturalWidth), H = Math.round(W * img.naturalHeight / img.naturalWidth);
    const off = document.createElement('canvas'); off.width = W; off.height = H;
    renderPlan3D(off, data.tris, plan3dCamera(data.scene, cam, north), { sun: PLAN3D_SUN(north), edges: data.edges, lineW: 2, fov: cam.fov, transparent: true, onlyPlanned: true });
    const out = document.createElement('canvas'); out.width = W; out.height = H; const g = out.getContext('2d');
    g.drawImage(img, 0, 0, W, H); g.globalAlpha = .9; g.drawImage(off, 0, 0); g.globalAlpha = 1;
    return await new Promise((res, rej) => out.toBlob(b => (b ? res(b) : rej(new Error('canvas'))), 'image/jpeg', .92));
  } finally { URL.revokeObjectURL(url); }
}

// where a world point lands in a W×H picture for this camera (null when behind the camera)
export function plan3dProject(scene, cam, north, W, H, p) {
  const k = plan3dCamera(scene, cam, north), d = [p[0] - k.pos[0], p[1] - k.pos[1], p[2] - k.pos[2]];
  const vx = d[0] * k.r[0] + d[1] * k.r[1] + d[2] * k.r[2], vy = d[0] * k.u[0] + d[1] * k.u[1] + d[2] * k.u[2], vz = d[0] * k.f[0] + d[1] * k.f[1] + d[2] * k.f[2];
  if (vz < 20) return null; const foc = (H / 2) / Math.tan((cam.fov || 34) * Math.PI / 360);
  return [W / 2 + vx / vz * foc, H / 2 - vy / vz * foc];
}

// find the camera (direction, height, distance, position and lens) that puts known model points where they were clicked in a photo.
// pairs: [{ p: world point, q: [u, v] as fractions of the photo's width and height }], aspect = width / height.
// Levenberg-Marquardt from many starting directions; returns { cam, err } with err as a fraction of the photo height.
export function plan3dSolveCamera(scene, north, pairs, aspect, seed) {
  if (pairs.length < 4) return null;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const toCam = x => ({ az: ((x[0] % 360) + 360) % 360, el: clamp(x[1], 1, 89), dist: Math.exp(x[2]), tx: x[3], ty: x[4], tz: x[5], fov: clamp(x[6], 12, 110) });
  const res = x => { const c = toCam(x), r = [];
    for (const pr of pairs) { const s = plan3dProject(scene, c, north, aspect, 1, pr.p); if (!s) r.push(3, 3); else r.push(s[0] - pr.q[0] * aspect, s[1] - pr.q[1]); }
    r.push((c.fov - 55) * .0002, c.tz * .00001); return r; };
  const cost = r => r.reduce((s, v) => s + v * v, 0), eps = [.3, .3, .005, 5, 5, 5, .3], n = 7;
  const solve = (A, b) => { const m = A.map((row, i) => [...row, b[i]]);
    for (let c = 0; c < n; c++) { let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[piv][c])) piv = r; [m[c], m[piv]] = [m[piv], m[c]]; if (Math.abs(m[c][c]) < 1e-12) return null;
      for (let r = 0; r < n; r++) if (r !== c) { const f = m[r][c] / m[c][c]; for (let k = c; k <= n; k++) m[r][k] -= f * m[c][k]; } }
    return m.map((row, i) => row[n] / row[i]); };
  const lm = x0 => { let x = [...x0], r = res(x), c = cost(r), lam = 1e-2;
    for (let it = 0; it < 120; it++) {
      const J = []; for (let j = 0; j < n; j++) { const xp = [...x]; xp[j] += eps[j]; const rp = res(xp); J.push(rp.map((v, i) => (v - r[i]) / eps[j])); }
      const A = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, k) => J[i].reduce((s, v, t) => s + v * J[k][t], 0))), g = J.map(col => col.reduce((s, v, t) => s + v * r[t], 0));
      let ok = false;
      for (let tries = 0; tries < 6 && !ok; tries++) { const Ad = A.map((row, i) => row.map((v, k) => (i === k ? v * (1 + lam) + 1e-9 : v))), d = solve(Ad, g.map(v => -v)); if (!d) { lam *= 10; continue; }
        const xn = x.map((v, i) => v + d[i]), rn = res(xn), cn = cost(rn); if (cn < c) { x = xn; r = rn; ok = cn > c * .99999 ? 'flat' : true; c = cn; lam = Math.max(1e-7, lam / 3); } else lam *= 4; }
      if (!ok || ok === 'flat') break; }
    return { x, c }; };
  let best = null; const size = scene.size || 2000;
  const starts = []; for (let az = 0; az < 360; az += 30) for (const el of [12, 30, 55]) for (const dm of [1.1, 2.2]) starts.push([az, el, Math.log(size * dm + 300), 0, 0, 0, 55]);
  if (seed) starts.unshift([seed.az, seed.el, Math.log(seed.dist), seed.tx || 0, seed.ty || 0, seed.tz || 0, seed.fov || 55]);
  for (const s of starts) { const o = lm(s); if (!best || o.c < best.c) best = o; }
  const cam = toCam(best.x), errs = pairs.map(pr => { const s = plan3dProject(scene, cam, north, aspect, 1, pr.p); return s ? Math.hypot(s[0] - pr.q[0] * aspect, s[1] - pr.q[1]) : 1; });
  return { cam, err: Math.sqrt(errs.reduce((s, v) => s + v * v, 0) / errs.length), errs };
}
