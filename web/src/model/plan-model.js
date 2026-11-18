// Tomteplan — model, geometry, i18n. World units: centimetres. Y grows downward (north up).
const P = {};
  P.lang = 'en';
  P.t = (en, no) => (P.lang === 'no' ? no : en);
  P.uid = () => 'i' + Math.random().toString(36).slice(2, 9);

  // ---- geometry
  P.dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  P.signedArea = pts => { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
  P.area = pts => Math.abs(P.signedArea(pts));
  P.perimeter = (pts, closed) => { let s = 0; for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) s += P.dist(pts[i], pts[(i + 1) % pts.length]); return s; };
  P.centroid = pts => {
    if (pts.length < 3) return pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length], f = p[0] * q[1] - q[0] * p[1]; a += f; cx += (p[0] + q[0]) * f; cy += (p[1] + q[1]) * f; }
    if (Math.abs(a) < 1e-6) return pts[0];
    return [cx / (3 * a), cy / (3 * a)];
  };
  P.bbox = pts => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; pts.forEach(p => { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }); return [x0, y0, x1, y1]; };
  P.inPoly = (p, pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  P.projectOnSeg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1; let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2; t = Math.max(0, Math.min(1, t)); const q = [a[0] + dx * t, a[1] + dy * t]; return { t, q, d: P.dist(p, q) }; };
  P.isRect = pts => pts.length === 4 && pts.every((p, i) => { const q = pts[(i + 1) % 4]; return Math.abs(p[0] - q[0]) < .01 || Math.abs(p[1] - q[1]) < .01; });
  P.rotate = (pts, deg, c) => { const r = deg * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r); return pts.map(p => { const x = p[0] - c[0], y = p[1] - c[1]; return [+(c[0] + x * cs - y * sn).toFixed(2), +(c[1] + x * sn + y * cs).toFixed(2)]; }); };
  P.round = v => Math.round(v * 10) / 10;

  // ---- orientation. project.north = degrees clockwise from "up" that true north points to.
  P.normDeg = d => { let a = ((d % 360) + 360) % 360; if (a > 180) a -= 360; return Math.round(a * 1e4) / 1e4; };
  // after a rotation, edges within 0.05 cm of horizontal/vertical become exact so rectangles stay rectangles
  P.squareUp = pts => { const o = pts.map(p => [p[0], p[1]]); const fix = (a, b) => { if (Math.abs(a[0] - b[0]) < .05) b[0] = a[0]; if (Math.abs(a[1] - b[1]) < .05) b[1] = a[1]; };
    for (let i = 1; i < o.length; i++) fix(o[i - 1], o[i]); if (o.length > 2) { const a = o[o.length - 1], b = o[0]; if (Math.abs(a[0] - b[0]) < .05) a[0] = b[0]; if (Math.abs(a[1] - b[1]) < .05) a[1] = b[1]; } return o; };
  P.rotateProject = (p, d, c) => {
    if (!c) { const all = p.items.filter(i => i.pts).flatMap(i => i.pts); if (all.length) { const b = P.bbox(all); c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; } else c = [0, 0]; }
    const items = p.items.map(i => {
      if (!i.pts) return i;
      const n = { ...i, pts: P.squareUp(P.rotate(i.pts, d, c)) };
      if (i.type === 'surface' && i.material === 'deck') n.angle = Math.round((((i.angle || 0) + d) % 180 + 180) % 180 * 100) / 100;
      return n;
    });
    let bg = p.bg;
    if (bg) { const nc = P.rotate([[bg.x + bg.w / 2, bg.y + bg.h / 2]], d, c)[0]; bg = { ...bg, x: P.round(nc[0] - bg.w / 2), y: P.round(nc[1] - bg.h / 2), rot: P.normDeg((bg.rot || 0) + d) }; }
    return { ...p, items, bg, north: P.normDeg((p.north || 0) + d) };
  };
  // rotation that turns the item's longest edge to the nearest horizontal/vertical (null when it has no edge)
  P.alignDelta = it => {
    if (!it || !it.pts || it.pts.length < 2) return null;
    const closed = P.TYPES[it.type].closed, n = it.pts.length; let best = null, bl = 0;
    for (let i = 0; i < n - (closed ? 0 : 1); i++) { const a = it.pts[i], b = it.pts[(i + 1) % n], L = P.dist(a, b); if (L > bl) { bl = L; best = [a, b]; } }
    if (!best) return null;
    const ang = Math.atan2(best[1][1] - best[0][1], best[1][0] - best[0][0]) * 180 / Math.PI;
    return Math.round(-(ang - 90 * Math.round(ang / 90)) * 1e4) / 1e4;
  };
  P.northText = north => { const n = P.normDeg(north || 0); if (!n) return P.t('north is up', 'nord er opp'); const a = P.fmtCm(Math.abs(n)) + '°';
    return n > 0 ? P.t(`north points ${a} clockwise from up`, `nord peker ${a} med klokka fra opp`) : P.t(`north points ${a} counter-clockwise from up`, `nord peker ${a} mot klokka fra opp`); };

  P.northTextEn = north => { const l = P.lang; P.lang = 'en'; const s = P.northText(north); P.lang = l; return s; };

  // ---- right-angled shapes, described as a walk: each side has a direction (R, D, L, U) and a length.
  // One horizontal and one vertical side are "auto": they stretch so the shape always closes.
  P.DIRS = { R: [1, 0], D: [0, 1], L: [-1, 0], U: [0, -1] };
  P.isH = d => d === 'R' || d === 'L';
  P.sideInfo = it => {
    const n = it.pts.length, out = [];
    for (let i = 0; i < n; i++) {
      const a = it.pts[i], b = it.pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx) * 180 / Math.PI, k = Math.round(ang / 90), dev = Math.abs(ang - k * 90);
      out.push({ dir: ['R', 'D', 'L', 'U'][((k % 4) + 4) % 4], len, dev });
    }
    return out;
  };
  P.isOrtho = it => !!(it.pts && it.pts.length >= 4 && P.TYPES[it.type].closed && P.sideInfo(it).every(s => s.dev < .2 && s.len > .4));
  P.nearOrtho = it => !!(it.pts && it.pts.length >= 4 && P.TYPES[it.type].closed && P.sideInfo(it).every(s => s.dev < 20));
  P.pickAuto = (dirs, autoH, autoV) => {
    const last = f => { for (let i = dirs.length - 1; i >= 0; i--) if (f(dirs[i])) return i; return -1; };
    if (!(autoH >= 0 && autoH < dirs.length && P.isH(dirs[autoH]))) autoH = last(P.isH);
    if (!(autoV >= 0 && autoV < dirs.length && !P.isH(dirs[autoV]))) autoV = last(d => !P.isH(d));
    return { autoH, autoV };
  };
  // returns { pts, sides } or { error }
  P.solveWalk = (start, sides, autoH, autoV) => {
    if (autoH < 0 || autoV < 0) return { error: P.t('The shape needs at least one horizontal and one vertical side.', 'Formen trenger minst én vannrett og én loddrett side.') };
    let sx = 0, sy = 0;
    sides.forEach((s, i) => { if (i === autoH || i === autoV) return; sx += P.DIRS[s.dir][0] * s.len; sy += P.DIRS[s.dir][1] * s.len; });
    const lh = -sx / P.DIRS[sides[autoH].dir][0], lv = -sy / P.DIRS[sides[autoV].dir][1];
    if (lh < .5) return { error: P.t(`Side ${autoH + 1} (auto) would be ${P.fmtCm(lh)} cm. Change another length, or make a different side auto.`, `Side ${autoH + 1} (auto) ville blitt ${P.fmtCm(lh)} cm. Endre en annen lengde, eller gjør en annen side auto.`) };
    if (lv < .5) return { error: P.t(`Side ${autoV + 1} (auto) would be ${P.fmtCm(lv)} cm. Change another length, or make a different side auto.`, `Side ${autoV + 1} (auto) ville blitt ${P.fmtCm(lv)} cm. Endre en annen lengde, eller gjør en annen side auto.`) };
    const full = sides.map((s, i) => ({ dir: s.dir, len: i === autoH ? lh : i === autoV ? lv : s.len }));
    const pts = [[start[0], start[1]]];
    for (let i = 0; i < full.length - 1; i++) { const p = pts[i], d = P.DIRS[full[i].dir]; pts.push([P.round(p[0] + d[0] * full[i].len), P.round(p[1] + d[1] * full[i].len)]); }
    return { pts, sides: full };
  };
  // which side should give way when side k gets a typed length: a side on the same axis,
  // preferring inner sides (not on the outline's outer edge), then the nearest, then the shortest
  P.giveWayList = (it, k, h) => {
    const info = P.sideInfo(it), n = info.length, bb = P.bbox(it.pts);
    if (h == null) h = P.isH(info[k].dir);
    const span = h ? bb[2] - bb[0] : bb[3] - bb[1];
    const edge = j => { const p = it.pts[j]; return h ? (Math.abs(p[1] - bb[1]) < .5 || Math.abs(p[1] - bb[3]) < .5) : (Math.abs(p[0] - bb[0]) < .5 || Math.abs(p[0] - bb[2]) < .5); };
    const c = [];
    for (let j = 0; j < n; j++) {
      if (j === k || P.isH(info[j].dir) !== h) continue;
      // 0 = inner wall, 1 = part of an outer wall, 2 = a full outer wall (the overall size: changed last)
      const e = edge(j) ? (Math.abs(info[j].len - span) < .5 ? 2 : 1) : 0;
      c.push({ j, e, d: k == null || k < 0 ? 0 : Math.min(Math.abs(j - k), n - Math.abs(j - k)), l: info[j].len });
    }
    // changing an overall outer wall: the opposite outer wall follows first, so steps and notches keep their size
    const kFull = k != null && k >= 0 && P.isH(info[k].dir) === h && edge(k) && Math.abs(info[k].len - span) < .5;
    const rank = e => (kFull ? [1, 0, 2][e] : e);
    c.sort((a, b) => rank(a.e) - rank(b.e) || a.d - b.d || a.l - b.l);
    return c.map(x => x.j);
  };
  P.giveWay = (it, k) => { const l = P.giveWayList(it, k); return l.length ? l[0] : -1; };
  // square up a nearly right-angled shape: keep corner 1, the side directions (to the nearest 90°) and lengths
  P.makeOrtho = it => {
    const info = P.sideInfo(it), dirs = info.map(s => s.dir), { autoH, autoV } = P.pickAuto(dirs, it.autoH, it.autoV);
    const r = P.solveWalk(it.pts[0], info.map(s => ({ dir: s.dir, len: P.round(s.len) })), autoH, autoV);
    return r.error ? r : { pts: r.pts, autoH, autoV };
  };
  // cut a step into the corner at the end of side i: that corner is replaced by two smaller right-angled corners
  P.stepCorner = (it, i) => {
    const info = P.sideInfo(it), n = info.length, j = (i + 1) % n, A = info[i], B = info[j], a = P.DIRS[A.dir], b = P.DIRS[B.dir], C = it.pts[j];
    const r10 = v => Math.max(10, Math.round(v / 10) * 10), x = Math.min(r10(A.len / 3), A.len / 2), y = Math.min(r10(B.len / 3), B.len / 2);
    const q = [[C[0] - a[0] * x, C[1] - a[1] * x], [C[0] - a[0] * x + b[0] * y, C[1] - a[1] * x + b[1] * y], [C[0] + b[0] * y, C[1] + b[1] * y]].map(p => [P.round(p[0]), P.round(p[1])]);
    const pts = [...it.pts.slice(0, j), ...q, ...it.pts.slice(j + 1)];
    const map = k => (k == null || k < 0 ? -1 : j === 0 ? k + 2 : k > i ? k + 2 : k);
    const dirs = P.sideInfo({ ...it, pts }).map(s => s.dir), { autoH, autoV } = P.pickAuto(dirs, map(it.autoH), map(it.autoV));
    return { pts, autoH, autoV };
  };

  // ---- breaking and pushing walls
  P.unit = (a, b) => { const L = P.dist(a, b) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };
  P.collinearAt = (pts, k) => { const n = pts.length, p = pts[(k - 1 + n) % n], c = pts[k], q = pts[(k + 1) % n], u = P.unit(p, c), v = P.unit(c, q); return Math.abs(u[0] * v[1] - u[1] * v[0]) < .002 && u[0] * v[0] + u[1] * v[1] > 0; };
  // split side i at `at` cm from its start (default: middle, rounded to 10 cm). opMap moves doors/windows onto the right half.
  P.splitSide = (pts, i, at) => {
    const n = pts.length, j = (i + 1) % n, a = pts[i], b = pts[j], L = P.dist(a, b), u = P.unit(a, b);
    if (at == null) at = Math.round(L / 2 / 10) * 10 || L / 2;
    at = Math.max(1, Math.min(L - 1, at));
    const m = [P.round(a[0] + u[0] * at), P.round(a[1] + u[1] * at)], out = [...pts.slice(0, i + 1), m, ...pts.slice(i + 1)];
    const opMap = (e, t) => { if (e < i) return { edge: e }; if (e > i) return { edge: e + 1 }; const s = t * L; return s <= at ? { edge: i, t: s / at } : { edge: i + 1, t: (s - at) / (L - at) }; };
    return { pts: out, opMap };
  };
  // move side i sideways by `off` cm along its normal. A square corner just stretches the side next to it;
  // where the wall continues straight on (a split point) a new short wall is inserted, making a step.
  P.pushEdge = (pts, i, off) => {
    const n = pts.length, j = (i + 1) % n, a = pts[i], b = pts[j], u = P.unit(a, b), nn = [-u[1], u[0]];
    if (!off) return { pts, opMap: e => ({ edge: e }) };
    const mv = p => [P.round(p[0] + nn[0] * off), P.round(p[1] + nn[1] * off)];
    const perp = (p, q) => { const v = P.unit(p, q); return Math.abs(v[0] * u[0] + v[1] * u[1]) < .035; };
    const perpA = perp(pts[(i - 1 + n) % n], a), perpB = perp(b, pts[(j + 1) % n]);
    const out = [], start = new Array(n);
    for (let k = 0; k < n; k++) {
      if (k === i) { if (perpA) { start[k] = out.length; out.push(mv(a)); } else { out.push(a); start[k] = out.length; out.push(mv(a)); } }
      else if (k === j) { if (perpB) { start[k] = out.length; out.push(mv(b)); } else { out.push(mv(b)); start[k] = out.length; out.push(b); } }
      else { start[k] = out.length; out.push(pts[k]); }
    }
    return { pts: out, opMap: e => ({ edge: start[e] }) };
  };
  // drag a corner of a right-angled shape: a split point slides along its wall; a real corner moves and
  // the walls on both sides follow, so every corner stays square
  P.dragOrthoVertex = (pts, k, w, snapLen) => {
    const n = pts.length, out = pts.map(p => [p[0], p[1]]), c = pts[k];
    if (P.collinearAt(pts, k)) {
      const p = pts[(k - 1 + n) % n], q = pts[(k + 1) % n], u = P.unit(p, q), L = P.dist(p, q);
      let s = (w[0] - p[0]) * u[0] + (w[1] - p[1]) * u[1]; if (snapLen) s = snapLen(s); s = Math.max(1, Math.min(L - 1, s));
      out[k] = [P.round(p[0] + u[0] * s), P.round(p[1] + u[1] * s)]; return out;
    }
    out[k] = [P.round(w[0]), P.round(w[1])];
    [-1, 1].forEach(dir => {
      let idx = k, prev = c;
      const nb = pts[(k + dir + n) % n], horiz = Math.abs(nb[1] - c[1]) < .5;
      // walk along the straight run of the wall that meets this corner and move it with the corner
      for (let s = 0; s < n - 1; s++) {
        idx = (idx + dir + n) % n; if (idx === k) break;
        const p = pts[idx]; if (horiz ? Math.abs(p[1] - c[1]) > .5 : Math.abs(p[0] - c[0]) > .5) break;
        if (horiz) out[idx][1] = out[k][1]; else out[idx][0] = out[k][0];
        prev = p;
      }
    });
    return out;
  };

  // ---- wall faces and filling rooms
  const lineX = (p, u, q, v) => { const d = u[0] * v[1] - u[1] * v[0]; if (Math.abs(d) < 1e-9) return null; const t = ((q[0] - p[0]) * v[1] - (q[1] - p[1]) * v[0]) / d; return [p[0] + u[0] * t, p[1] + u[1] * t]; };
  // offset a closed polygon: d > 0 moves every side outward, d < 0 inward (mitred corners)
  P.offsetPoly = (pts, d) => {
    const n = pts.length; if (n < 3 || !d) return pts.map(p => [p[0], p[1]]);
    const cw = P.signedArea(pts) > 0, s = cw ? -d : d; // left normal points inward for clockwise (screen) shapes
    const L = pts.map((a, i) => { const b = pts[(i + 1) % n], u = P.unit(a, b), nn = [-u[1], u[0]]; return { p: [a[0] + nn[0] * s, a[1] + nn[1] * s], u }; });
    return pts.map((a, i) => { const A = L[(i - 1 + n) % n], B = L[i]; return lineX(A.p, A.u, B.p, B.u) || B.p; });
  };
  // the two side faces of a thick polyline wall (square ends, like the drawing)
  P.wallOutline = (pts, t) => {
    const h = t / 2, n = pts.length; if (n < 2) return [];
    const side = sg => pts.map((a, i) => {
      const segs = []; if (i > 0) segs.push([pts[i - 1], a]); if (i < n - 1) segs.push([a, pts[i + 1]]);
      const off = ([p, q]) => { const u = P.unit(p, q), nn = [-u[1] * h * sg, u[0] * h * sg]; return { p: [p[0] + nn[0], p[1] + nn[1]], u }; };
      if (segs.length === 2) { const A = off(segs[0]), B = off(segs[1]); const x = lineX(A.p, A.u, B.p, B.u); if (x) return x; }
      const u = P.unit(segs[0][0], segs[0][1]), ext = i === 0 ? -h : i === n - 1 ? h : 0;
      return [a[0] - u[1] * h * sg + u[0] * ext, a[1] + u[0] * h * sg + u[1] * ext];
    });
    return [...side(1), ...side(-1).reverse()];
  };
  // fill the space around point p inside a building, bounded by its walls and interior walls; returns { pts } or { error }
  P.fillRoom = (items, p) => {
    const b = items.find(i => i.type === 'building' && i.pts && i.pts.length > 2 && P.inPoly(p, P.offsetPoly(i.pts, -(i.wall || 0) / 2)));
    if (!b) return { error: P.t('Click inside a building, between its walls.', 'Klikk inne i en bygning, mellom veggene.') };
    const inner = P.offsetPoly(b.pts, -(b.wall || 0) / 2), bb = P.bbox(inner);
    let r = 1; while (((bb[2] - bb[0]) / r) * ((bb[3] - bb[1]) / r) > 2.5e6) r *= 2;
    const W = Math.ceil((bb[2] - bb[0]) / r) + 1, H = Math.ceil((bb[3] - bb[1]) / r) + 1, g = new Uint8Array(W * H);
    const rast = (poly, val) => {
      for (let j = 0; j < H; j++) {
        const y = bb[1] + (j + .5) * r, xs = [];
        for (let k = 0; k < poly.length; k++) { const a = poly[k], c = poly[(k + 1) % poly.length]; if ((a[1] <= y && c[1] > y) || (c[1] <= y && a[1] > y)) xs.push(a[0] + (y - a[1]) * (c[0] - a[0]) / (c[1] - a[1])); }
        xs.sort((m, n) => m - n);
        for (let k = 0; k + 1 < xs.length; k += 2) { const i0 = Math.max(0, Math.ceil((xs[k] - bb[0]) / r - .5)), i1 = Math.min(W - 1, Math.floor((xs[k + 1] - bb[0]) / r - .5)); for (let i = i0; i <= i1; i++) g[j * W + i] = val; }
      }
    };
    rast(inner, 1);
    items.forEach(w => { if (w.type !== 'wall' || !w.pts || w.pts.length < 2) return; const h = (w.thickness || 10) / 2;
      for (let k = 0; k < w.pts.length - 1; k++) { const a = w.pts[k], c = w.pts[k + 1], u = P.unit(a, c), nn = [-u[1] * h, u[0] * h], A = [a[0] - u[0] * h, a[1] - u[1] * h], C = [c[0] + u[0] * h, c[1] + u[1] * h];
        rast([[A[0] + nn[0], A[1] + nn[1]], [C[0] + nn[0], C[1] + nn[1]], [C[0] - nn[0], C[1] - nn[1]], [A[0] - nn[0], A[1] - nn[1]]], 0); } });
    const si = Math.floor((p[0] - bb[0]) / r), sj = Math.floor((p[1] - bb[1]) / r);
    if (si < 0 || sj < 0 || si >= W || sj >= H || g[sj * W + si] !== 1) return { error: P.t('That spot is on a wall. Click in the open floor of a room.', 'Det punktet ligger på en vegg. Klikk på det åpne gulvet i et rom.') };
    const q = new Int32Array(W * H); let qh = 0, qt = 0; q[qt++] = sj * W + si; g[sj * W + si] = 2;
    while (qh < qt) { const c = q[qh++], i = c % W, j = (c - i) / W;
      if (i > 0 && g[c - 1] === 1) { g[c - 1] = 2; q[qt++] = c - 1; } if (i < W - 1 && g[c + 1] === 1) { g[c + 1] = 2; q[qt++] = c + 1; }
      if (j > 0 && g[c - W] === 1) { g[c - W] = 2; q[qt++] = c - W; } if (j < H - 1 && g[c + W] === 1) { g[c + W] = 2; q[qt++] = c + W; } }
    // trace the outline of the filled cells (clockwise on screen)
    const F = (i, j) => i >= 0 && j >= 0 && i < W && j < H && g[j * W + i] === 2, K = (i, j) => j * (W + 1) + i, next = new Map();
    const add = (a, c) => { const k = K(a[0], a[1]); if (!next.has(k)) next.set(k, []); next.get(k).push(c); };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { if (g[j * W + i] !== 2) continue;
      if (!F(i, j - 1)) add([i, j], [i + 1, j]); if (!F(i + 1, j)) add([i + 1, j], [i + 1, j + 1]);
      if (!F(i, j + 1)) add([i + 1, j + 1], [i, j + 1]); if (!F(i - 1, j)) add([i, j + 1], [i, j]); }
    let best = null, bestA = 0;
    for (const [k0, list] of next) {
      while (list.length) {
        const loop = []; let cur = [k0 % (W + 1), Math.floor(k0 / (W + 1))], guard = 0;
        do { loop.push(cur); const l = next.get(K(cur[0], cur[1])); if (!l || !l.length) break; cur = l.shift(); } while ((cur[0] !== loop[0][0] || cur[1] !== loop[0][1]) && ++guard < 1e6);
        const a = Math.abs(P.signedArea(loop)); if (a > bestA) { bestA = a; best = loop; }
      }
    }
    if (!best || best.length < 3) return { error: P.t('Could not find a closed space there.', 'Fant ikke et lukket rom der.') };
    let pts = best.map(([i, j]) => [bb[0] + i * r, bb[1] + j * r]);
    // drop points on straight runs, then smooth staircases from slanted walls
    const thin = (eps) => { let changed = true; while (changed && pts.length > 3) { changed = false;
      for (let k = 0; k < pts.length && pts.length > 3; k++) { const a = pts[(k - 1 + pts.length) % pts.length], c = pts[(k + 1) % pts.length], m = pts[k], L = P.dist(a, c) || 1;
        const d = Math.abs((c[0] - a[0]) * (a[1] - m[1]) - (a[0] - m[0]) * (c[1] - a[1])) / L; if (d < eps) { pts.splice(k, 1); changed = true; k--; } } } };
    thin(.01); thin(r * 1.6);
    return { pts: pts.map(p2 => [P.round(p2[0]), P.round(p2[1])]) };
  };

  // ---- clear space beside interior walls
  // wall surfaces that bound rooms: inside and outside faces of building walls, both faces of interior walls
  P.structFaces = (items, excludeId) => {
    const segs = [], poly = (pts, id) => { for (let i = 0; i < pts.length; i++) segs.push({ a: pts[i], b: pts[(i + 1) % pts.length], id }); };
    items.forEach(it => {
      if (it.id === excludeId || !it.pts || it.pts.length < 2) return;
      if (it.type === 'building' && it.pts.length > 2) { poly(P.offsetPoly(it.pts, -(it.wall || 0) / 2), it.id); poly(P.offsetPoly(it.pts, (it.wall || 0) / 2), it.id); }
      else if (it.type === 'wall') poly(P.wallOutline(it.pts, it.thickness || 10), it.id);
    });
    return segs;
  };
  // distance from point o along direction d to the first face (or null)
  P.rayHit = (o, d, segs) => {
    let best = null;
    segs.forEach(({ a, b }) => { const e = [b[0] - a[0], b[1] - a[1]], den = d[0] * e[1] - d[1] * e[0]; if (Math.abs(den) < 1e-9) return;
      const w = [a[0] - o[0], a[1] - o[1]], t = (w[0] * e[1] - w[1] * e[0]) / den, s = (w[0] * d[1] - w[1] * d[0]) / den;
      if (t > .01 && s >= -1e-6 && s <= 1 + 1e-6 && (best == null || t < best)) best = t; });
    return best;
  };
  // clear space on both sides of a straight interior wall, measured from its faces at its middle
  P.wallClearance = (items, wall) => {
    if (!wall.pts || wall.pts.length !== 2) return null;
    const [a, b] = wall.pts, u = P.unit(a, b), nn = [-u[1], u[0]], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], h = (wall.thickness || 10) / 2, segs = P.structFaces(items, wall.id);
    const side = s => { const d = [nn[0] * s, nn[1] * s], t = P.rayHit(m, d, segs); return t == null ? null : { clear: t - h, from: [m[0] + d[0] * h, m[1] + d[1] * h], to: [m[0] + d[0] * t, m[1] + d[1] * t], dir: d }; };
    return { nn, sides: [side(1), side(-1)] };
  };
  P.sideName = d => Math.abs(d[0]) > Math.abs(d[1]) ? (d[0] < 0 ? P.t('left', 'venstre') : P.t('right', 'høyre')) : (d[1] < 0 ? P.t('above', 'over') : P.t('below', 'under'));

  // ---- roofs: a roof section covers a base outline (a building's walls, or a drawn wing) and reaches past
  // each side by its own overhang. Gable/hip roofs have a ridge along x or y at a chosen position.
  P.roofBase = (it, items) => { const b = it.bldg && items.find(x => x.id === it.bldg && x.type === 'building'); return b ? b.pts : it.pts; };
  P.roofOverhang = (it, i) => (it.overhangs && it.overhangs[i] != null ? it.overhangs[i] : it.overhang != null ? it.overhang : 50);
  P.roofEaves = (base, it) => {
    const n = base.length, sg = P.signedArea(base) > 0 ? -1 : 1, out = [];
    const L = base.map((a, i) => { const b = base[(i + 1) % n], u = P.unit(a, b), no = [-u[1] * sg, u[0] * sg], o = P.roofOverhang(it, i); return { p: [a[0] + no[0] * o, a[1] + no[1] * o], u, no, o, a, b }; });
    for (let i = 0; i < n; i++) { const A = L[(i - 1 + n) % n], B = L[i], x = lineX(A.p, A.u, B.p, B.u), a = base[i];
      if (x && Math.abs(A.u[0] * B.u[1] - A.u[1] * B.u[0]) > 1e-6) out.push(x); else { out.push([a[0] + A.no[0] * A.o, a[1] + A.no[1] * A.o]); out.push([a[0] + B.no[0] * B.o, a[1] + B.no[1] * B.o]); } }
    return { pts: out, L };
  };
  P.FALL = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
  // foundations: how the building meets the ground, and how high its floor is above the ground (cm)
  P.FOUNDATIONS = { '': ['Not set', 'Ikke satt'], slab: ['Concrete slab on the ground', 'Betongplate på mark'], wall: ['Concrete foundation wall', 'Grunnmur / ringmur i betong'], posts: ['Posts / pillars', 'Pilarer / stolper'] };
  P.POST_MATERIALS = { concrete: ['Concrete pillars', 'Betongpilarer', 'round concrete pillars'], wood: ['Wooden posts', 'Trestolper', 'wooden posts'], steel: ['Steel posts', 'Stålstolper', 'steel posts'] };
  P.foundH = b => (b && b.foundation ? Math.max(0, b.foundH != null ? b.foundH : (b.foundation === 'slab' ? 20 : b.foundation === 'wall' ? 40 : 60)) : 0);
  // pillar positions: a grid under the footprint at most postSpacing apart, kept just inside the walls
  P.foundPosts = b => {
    if (!b || b.foundation !== 'posts' || !b.pts || b.pts.length < 3) return [];
    const sp = Math.max(60, b.postSpacing || 200), s = b.postSize || 20, inner = P.offsetPoly(b.pts, -(Math.max(s, b.wall || 0) / 2)), bb = P.bbox(inner);
    const axis = (lo, hi) => { const n = Math.max(1, Math.ceil((hi - lo) / sp)); return Array.from({ length: n + 1 }, (_, i) => lo + (hi - lo) * i / n); };
    const out = []; inner.forEach(p => out.push([P.round(p[0]), P.round(p[1])]));
    axis(bb[0], bb[2]).forEach(x => axis(bb[1], bb[3]).forEach(y => { const p = [P.round(x), P.round(y)]; if ((P.inPoly(p, inner) || inner.some(q => P.dist(q, p) < 1)) && !out.some(q => P.dist(q, p) < sp * .45)) out.push(p); }));
    return out;
  };
  P.foundText = b => {
    const h = P.foundH(b), hs = P.fmtCm(h) + ' cm';
    if (b.foundation === 'slab') return `on a concrete slab on the ground, floor about ${hs} above the ground, with a low grey concrete edge visible below the cladding`;
    if (b.foundation === 'wall') return `on a grey concrete foundation wall about ${hs} high above the ground`;
    if (b.foundation === 'posts') { const m = (P.POST_MATERIALS[b.postMat] || P.POST_MATERIALS.concrete)[2], n = P.foundPosts(b).length;
      return `raised on ${n} ${m} (${P.fmtCm(b.postSize || 20)} cm, at most ${P.fmtCm(b.postSpacing || 200)} cm apart), floor about ${hs} above the ground, ` + (b.skirt ? 'with the gap under the building closed by vertical boards in the wall colour' : 'open underneath so the pillars and the beams on them are visible'); }
    return '';
  };
  // support posts under the eaves: roof.posts[i] = number of posts along eave side i (2 = one at each outer corner)
  P.roofPosts = (it, g) => {
    const out = [], n = g.L.length, s = it.postSize || 12, ins = s / 2 + (it.postInset != null ? it.postInset : 10);
    (it.posts || []).forEach((cnt, i) => {
      if (!cnt || cnt < 1) return; const B = g.L[i];
      // sideways the outer posts line up with the walls (their outer faces flush with the wall corners); outwards they stand just inside the roof edge
      const p0 = B.p, L = P.dist(B.a, B.b), u = B.u, inn = [-B.no[0] * ins, -B.no[1] * ins], e = s / 2, span = Math.max(0, L - 2 * e), list = [];
      for (let k = 0; k < cnt; k++) { const d = cnt === 1 ? L / 2 : e + span * k / (cnt - 1); list.push([P.round(p0[0] + u[0] * d + inn[0]), P.round(p0[1] + u[1] * d + inn[1])]); }
      out.push({ side: i, pts: list, size: s, no: B.no, u });
    });
    return out;
  };
  P.roofGeom = (it, items) => {
    const base = P.roofBase(it, items); if (!base || base.length < 3) return null;
    const { pts: E, L } = P.roofEaves(base, it), BB = P.bbox(base), EB = P.bbox(E);
    const axis = it.ridgeAxis === 'x' || it.ridgeAxis === 'y' ? it.ridgeAxis : (BB[2] - BB[0] >= BB[3] - BB[1] ? 'x' : 'y');
    const pi = axis === 'x' ? 1 : 0, qi = 1 - pi, lo = BB[pi], hi = BB[pi + 2], rp = it.ridgePos != null ? it.ridgePos : (lo + hi) / 2;
    const elo = EB[pi], ehi = EB[pi + 2], mk = (q, pc) => (pi === 1 ? [q, pc] : [pc, q]);
    const xs = []; E.forEach((a, k) => { const b = E[(k + 1) % E.length]; if ((a[pi] - rp) * (b[pi] - rp) <= 0 && a[pi] !== b[pi]) { const t = (rp - a[pi]) / (b[pi] - a[pi]); xs.push(a[qi] + t * (b[qi] - a[qi])); } });
    let s0 = xs.length ? Math.min(...xs) : EB[qi], s1 = xs.length ? Math.max(...xs) : EB[qi + 2];
    const type = it.roofType || 'gable', tp = Math.tan((it.pitch || 0) * Math.PI / 180);
    let ridge = null, hips = [], rise = 0, run = Math.max(rp - lo, hi - rp), fall = null;
    if (type === 'gable') { ridge = [mk(s0, rp), mk(s1, rp)]; rise = tp * run; }
    else if (type === 'hip') { const inset = ((rp - elo) + (ehi - rp)) / 2; let h0 = s0 + inset, h1 = s1 - inset; if (h0 > h1) h0 = h1 = (s0 + s1) / 2;
      ridge = [mk(h0, rp), mk(h1, rp)]; hips = [[ridge[0], mk(EB[qi], elo)], [ridge[0], mk(EB[qi], ehi)], [ridge[1], mk(EB[qi + 2], elo)], [ridge[1], mk(EB[qi + 2], ehi)]]; rise = tp * run; }
    else if (type === 'mono') { fall = P.FALL[it.fall] || P.FALL.S; run = fall[0] ? BB[2] - BB[0] : BB[3] - BB[1]; rise = tp * run; }
    const planArea = P.area(E), area = type === 'flat' ? planArea : planArea / Math.cos((it.pitch || 0) * Math.PI / 180);
    return { base, E, L, BB, EB, axis, pi, qi, rp, lo, hi, elo, ehi, ridge, hips, rise, run, fall, type, planArea, area };
  };
  // heights: walls from the building (or the wing's own wall height), the roof's build-up (rafters + covering) on top
  P.roofHeights = (it, items, g) => {
    g = g || P.roofGeom(it, items); if (!g) return null;
    // walls: the attached building, else the building under this roof section, else the section's own wall height
    let b = it.bldg && items.find(x => x.id === it.bldg);
    if (!b && it.pts && it.pts.length > 2) { const c = P.centroid(it.pts); b = items.find(x => x.type === 'building' && x.pts && x.pts.length > 2 && P.inPoly(c, x.pts)); }
    const H = b ? (b.height || 250) : (it.wallHeight || 250);
    const pr = (g.type === 'flat' ? 0 : it.pitch || 0) * Math.PI / 180, tp = Math.tan(pr), thick = (it.rafter || 0) + (it.cover || 0), tv = thick / Math.cos(pr);
    const top = H + (g.type === 'flat' ? 0 : g.rise) + tv;
    // underside of the roof at the outer edge of each eave (null on gable ends, where the edge slopes)
    const eaves = g.L.map(e => {
      if (g.type === 'flat') return H;
      if (g.type === 'gable') return Math.abs(e.no[g.pi]) > .9 ? H - tp * e.o : null;
      if (g.type === 'hip') return H - tp * e.o;
      const d = e.no[0] * g.fall[0] + e.no[1] * g.fall[1]; return d > .9 ? H - tp * e.o : d < -.9 ? H + g.rise + tp * e.o : null;
    });
    const low = eaves.filter(v => v != null);
    return { H, thick, tv, top, eaves, lowEave: low.length ? Math.min(...low) : null, fromBuilding: !!b };
  };
  P.edgeSide = no => Math.abs(no[0]) > Math.abs(no[1]) ? (no[0] < 0 ? P.t('left', 'venstre') : P.t('right', 'høyre')) : (no[1] < 0 ? P.t('top', 'topp') : P.t('bottom', 'bunn'));

  // ---- prompt for an outside image model (ChatGPT etc.)
  P.parseLatLng = s => {
    if (!s) return null; s = String(s);
    const m = s.match(/@(-?\d{1,3}\.\d+),\s*(-?\d{1,3}\.\d+)/) || s.match(/[?&](?:q|query|ll)=(-?\d{1,3}\.\d+),\s*(-?\d{1,3}\.\d+)/) || s.match(/(-?\d{1,3}[.,]\d+)\s*[,;\s]\s*(-?\d{1,3}[.,]\d+)/);
    if (!m) return null; const lat = parseFloat(m[1].replace(',', '.')), lng = parseFloat(m[2].replace(',', '.'));
    return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 } : null;
  };
  P.COLOR_NAMES = { 'falu red': '#8E2B22', 'dark red': '#6B1F1A', 'tar black': '#22201E', 'black': '#1F2328', 'white': '#F4F2EC', 'off-white': '#E9E3D3', 'light grey': '#C9CBC8', 'grey': '#8A8D8F',
    'dark grey': '#4B4F54', 'ochre yellow': '#C7922F', 'grey-green': '#6E7F6A', 'dark green': '#2F4A35', 'light blue': '#A9C3D6', 'dark blue': '#2C3E57', 'natural wood': '#C8B48E',
    'weathered grey wood': '#9C9182', 'brown': '#6A4B34', 'terracotta': '#B4583F', 'slate grey': '#58616F', 'sand': '#D8C8A8', 'grass green': '#5F8F4E', 'dark brown': '#4A3B36', 'dark umber brown': '#3D302B', 'charcoal': '#34363A', 'warm grey': '#7D756E', 'moss green': '#4F5A3A', 'forest green': '#26392C', 'beige': '#CDBB9A', 'navy blue': '#1F2A3D', 'rust red': '#7A3324', 'dove grey': '#A8A6A0' };
  P.colorName = hex => { const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return ''; const c = rgb(hex); let best = '', bd = 1e9;
    Object.keys(P.COLOR_NAMES).forEach(n => { const d = rgb(P.COLOR_NAMES[n]).reduce((s, v, i) => s + (v - c[i]) ** 2, 0); if (d < bd) { bd = d; best = n; } }); return best; };
  P.COVER_COLOR = { shingle: '#3F444C', tile: '#B4583F', turf: '#5F8F4E', steel: '#2E3338', felt: '#2F3237', slate: '#4A525E' };
  P.CLADDING = { vertical: ['vertical board-on-board cladding (stående kledning)', 'Stående kledning', 'Vertical boards'], horizontal: ['horizontal weatherboard cladding (liggende kledning)', 'Liggende kledning', 'Horizontal boards'], log: ['notched log walls (laftet tømmer)', 'Laftet tømmer', 'Log (notched)'], panel: ['smooth panel cladding', 'Glatte plater', 'Smooth panels'] };
  P.CLADDING_NAMES = Object.fromEntries(Object.keys(P.CLADDING).map(k => [k, [P.CLADDING[k][2], P.CLADDING[k][1]]]));
  // wall cladding belongs to each building; older projects kept one value in the render palette, which stays the fallback
  P.cladOf = (b, pal) => (P.CLADDING[b && b.cladding] ? b.cladding : P.CLADDING[pal && pal.cladding] ? pal.cladding : 'vertical');
  P.PALETTE_DEFAULT = { wall: '#8E2B22', accent: '#F4F2EC', roof: '', cladding: 'vertical', notes: '' };
  // edit a photo of today (image 1): keep it as it is and add only the planned parts, at a stated scale.
  // Images: 1 the photo, then the 3D model (if used), the plan, and any other photos.
  // guide: image 2 is the photo with the planned parts drawn in from a camera lined up with it (then the plan is image 3)
  P.photoEditPrompt = (project, ai, others = [], guide = false) => {
    const items = project.items, north = project.north || 0, use3d = !guide && ai.use3d !== false, i3d = 2, iPlan = guide || use3d ? 3 : 2, iOther = iPlan + 1;
    const pal = { ...P.PALETTE_DEFAULT, ...(project.palette || {}) }, m1 = x => (Math.round(x * 10) / 10).toFixed(1);
    const isNew = i => P.isPlanned(i, items), news = items.filter(isNew), newIds = new Set(news.map(i => i.id));
    const subset = items.filter(i => newIds.has(i.id) || (i.host && newIds.has(i.host)) || (i.bldg && newIds.has(i.bldg)));
    const l = P.lang; P.lang = 'en'; const what = subset.length ? P.describe(subset, north, project.palette) : ''; P.lang = l;
    const isB = i => i.type === 'building' && i.pts && i.pts.length > 2, dims = i => { const bb = P.bbox(i.pts); return [(bb[2] - bb[0]) / 100, (bb[3] - bb[1]) / 100]; };
    const segD = (p, a, c) => { const dx = c[0] - a[0], dy = c[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
    const gap = (A, B) => { if (A.some(p => P.inPoly(p, B)) || B.some(p => P.inPoly(p, A))) return 0; let d = 1e12; for (const [X, Y] of [[A, B], [B, A]]) X.forEach(p => Y.forEach((q, k) => { d = Math.min(d, segD(p, q, Y[(k + 1) % Y.length])); })); return d / 100; };
    const old = items.filter(i => isB(i) && !isNew(i)).sort((a, b) => P.area(b.pts) - P.area(a.pts)), ref = old[0];
    const scale = [];
    old.forEach(b => { const [w, d] = dims(b); scale.push(`- "${b.name}" (already in the photo): about ${m1(Math.max(w, d))} × ${m1(Math.min(w, d))} m, walls ${m1(b.height / 100)} m high${P.foundH(b) > 0 ? `, floor ${m1(P.foundH(b) / 100)} m above the ground` : ''}.`); });
    news.filter(i => i.pts && i.pts.length > 2 && (isB(i) || i.type === 'surface' || i.type === 'tub')).forEach(n => {
      const [w, d] = dims(n), nm = `"${n.name || P.typeName(n.type)}"`, kind = isB(n) ? 'new building' : n.type === 'tub' ? 'new hot tub' : n.material === 'deck' ? 'new deck' : 'new outdoor area';
      let s = `- ${nm} (${kind}): ${m1(Math.max(w, d))} × ${m1(Math.min(w, d))} m` + (isB(n) ? `, walls ${m1(n.height / 100)} m high` : n.elevation ? `, ${m1(n.elevation / 100)} m above the ground` : '') + '.';
      if (ref) { const [rw, rd] = dims(ref), c1 = P.centroid(ref.pts), c2 = P.centroid(n.pts), g = gap(ref.pts, n.pts);
        if (isB(n)) s += ` Its long side is ${Math.round(Math.max(w, d) / Math.max(rw, rd) * 100)} % of the long side of "${ref.name}", and its footprint about ${Math.round(P.area(n.pts) / P.area(ref.pts) * 100)} % of it.`;
        s += g < .05 ? ` It touches "${ref.name}" on its ${P.compassOf([c2[0] - c1[0], c2[1] - c1[1]], north)} side.` : ` It stands ${m1(g)} m from "${ref.name}", on its ${P.compassOf([c2[0] - c1[0], c2[1] - c1[1]], north)} side.`; }
      scale.push(s); });
    const fac = P.facades(items, north).filter(f => isNew(f.b));
    const out = [];
    if (guide) out.push('EDIT THIS PHOTO (most important)\nImage 1 is a photo of the property with the planned new parts already drawn into it as simple flat-coloured blocks, from a 3D model of the exact measurements seen from the photo’s own viewpoint. Turn image 1 into a finished, realistic photo: replace each block with the real, finished thing in exactly the same place, at exactly the same size and in the same perspective. Do not move, enlarge, shrink or leave out any block, and do not add anything else. Everything in image 1 that is not a block is the real photo: keep it exactly as it is, with the same framing, camera, light, existing buildings, trees, rocks and terrain. Do not zoom, crop or re-frame.');
    else out.push('EDIT THIS PHOTO (most important)\nImage 1 is a photo of the property as it is today. Return this same photo with only the planned changes added. Keep everything that is in the photo exactly as it is: the framing, camera position, lens, horizon, light and colours, and every existing building, deck, tree, rock and the terrain, at the same place and the same size in the frame. Do not zoom in or out, crop, re-frame, move the camera or redraw the existing scene. The result must line up with image 1 when laid on top of it.');
    out.push('WHAT TO ADD (planned, not in the photo yet)\n' + (what ? what.split('\n').filter(s => s.trim() && !/^In the plan, north/.test(s.trim())).map(s => '- ' + s.trim()).join('\n') : '- Nothing is marked as planned; return the photo unchanged.'));
    if (guide) out.push('THE CLEAN PHOTO, THE PLAN AND THE SIZES\nImage 2 is the same photo without the blocks: use it for what is really there. Where a tree, rock or existing building in image 2 stands in front of a block, keep it in front of the new part.\n' +
      `Image ${iPlan} is the top-down plan (dimensions in centimetres; ${P.northTextEn(north)}) for the shapes and the doors and windows.\n` + scale.join('\n'));
    else out.push('SIZE AND PLACE (follow exactly)\n' + (use3d ? `Image ${i3d} is a simple 3D model built from the exact measurements, and image ${iPlan} is the top-down plan` : `Image ${iPlan} is the top-down plan`) +
      ` (dimensions in centimetres; ${P.northTextEn(north)}). ${use3d ? 'They are' : 'It is'} seen from other angles: use ${use3d ? 'them' : 'it'} only for where the new parts go and how big they are, never for the camera angle.\n` +
      scale.join('\n') + (ref ? `\nUse the existing buildings in the photo as the measuring stick: the new parts must look exactly this big next to them, not bigger.` : ''));
    if (fac.length) out.push('DOORS AND WINDOWS ON THE NEW BUILDINGS (follow exactly)\n' + fac.map(f => f.any ? `- "${f.b.name}":\n` + f.walls.map(w => `  - ${w.faces}-facing wall (${P.fmtCm(w.len)} cm): ${P.opText(w.ops)}.`).join('\n') : `- "${f.b.name}": place plausible doors and windows in the style of the existing buildings.`).join('\n'));
    out.push('COLOURS AND MATERIALS\n' + (ai.photoColors !== false ? '- Give the new parts the same colours, cladding, roofing and trim as the existing buildings in the photo, new but matching, in the same light.' :
      `- Walls of the new buildings: ${P.colorName(pal.wall)} (${pal.wall.toUpperCase()}). Accent for windows, doors and trim: ${P.colorName(pal.accent)} (${pal.accent.toUpperCase()}).`) + (pal.notes ? '\n- ' + pal.notes : '') + '\n- The result is a real photo: match the photo’s light, shadows, grain and colour.');
    if (others.length) out.push(`OTHER PHOTOS\nImage${others.length > 1 ? 's' : ''} ${iOther}${others.length > 1 ? '–' + (iOther + others.length - 1) : ''} ${others.length > 1 ? 'are other photos' : 'is another photo'} of the property today, from other angles. Use ${others.length > 1 ? 'them' : 'it'} only to understand the existing buildings and the site.`);
    if (ai.highlight === 'planned' && news.length) out.push('COLOUR ONLY THE NEW PARTS\nAfter adding the new parts, turn everything that already existed into black and white (greyscale), keeping its detail and light. Only the new parts stay in colour.');
    if (ai.prompt) out.push('ALSO\n' + ai.prompt);
    return out.join('\n\n');
  };
  // a follow-up on a picture already made: the same brief, with the earlier picture sent last and the change on top
  // photos: what was sent; in photo mode the first one is the photo being edited (image 1)
  P.improvePrompt = (project, ai, photos, n, change, photoMode) => {
    const use3d = ai.use3d !== false;
    const ref = photoMode === 'guide' ? 'the blocks drawn into image 1 about where and how big the new parts are' : photoMode ? (use3d ? 'the 3D model (image 2) or the plan (image 3) about the new parts' : 'the plan (image 2) about the new parts') : use3d ? 'the 3D model (image 1) or the plan (image 2)' : 'the plan (image 1)', ref2 = photoMode === 'guide' ? 'those' : use3d ? 'the 3D model and the plan' : 'the plan';
    return `CHANGE REQUEST (most important)\nImage ${n}, the last image, is a picture you already made from the material described below. Make a new version of image ${n} with only this change:\n"${change.replace(/"/g, "'")}"\n\n` +
      `Keep everything else in image ${n} as it is: the camera angle, the style, the light, the colours, and every building, door, window, deck, fence and tree, unless the change says otherwise. Where image ${n} disagrees with ${ref}, follow ${ref2}.\n\n` +
      `The original instructions follow for reference. They describe the same property and the same images, except image ${n}, which they do not mention.\n\n` + (photoMode ? P.photoEditPrompt(project, ai, photos.slice(1), photoMode === 'guide') + (photoMode === 'guide' ? '\nEverything that already existed must stay exactly as it is in image 2.' : '\nEverything that already existed must stay exactly as it is in image 1.') : P.renderPrompt(project, ai, photos));
  };
  P.renderPrompt = (project, ai, photos = []) => {
    const items = project.items, loc = project.location || {}, pal = { ...P.PALETTE_DEFAULT, ...(project.palette || {}) }, ll = loc.lat != null && loc.lng != null;
    const dirKey = P.CAM_DIRS[ai.dir] != null ? ai.dir : 'SW', dirName = P.CAM_DIR_NAMES[dirKey][0], camAz = P.CAM_DIRS[dirKey];
    const cam = ai.camera === 'interior' ? 'interior view' : (ai.camera === 'aerial' || !ai.camera ? 'bird’s-eye view' : 'eye-level view') + ' from the ' + dirName + ', looking towards the ' + P.CAM_DIR_NAMES[Object.keys(P.CAM_DIRS).find(k => P.CAM_DIRS[k] === (camAz + 180) % 360)][0];
    const style = ['photo', 'model', 'sketch'].includes(ai.style) ? ai.style : 'photo';
    // what to do with the 3D model image, in the chosen style (the opening line names the style; this must agree with it)
    const finish = { photo: 'Only turn it into a realistic photo: real materials and textures, light and shadows, terrain, vegetation and surroundings.',
      model: 'Only turn it into a photo of a clean white architectural scale model on a simple base: matte white card or plaster for the buildings, decks and ground, simple abstract model trees, soft daylight with gentle shadows. No real materials or textures' + (ai.highlight === 'planned' && P.hasPlanned(items) ? ', and colour only where described below.' : ' and no colours.'),
      sketch: 'Only redraw it as a loose architectural hand sketch: confident pencil or ink lines with light watercolour washes, suggesting materials, terrain, vegetation and surroundings rather than rendering them in detail. It must look hand-drawn, not like a photo.' }[style];
    const sty = { photo: 'photorealistic architectural visualisation', model: 'photo of a clean white architectural scale model', sketch: 'loose architectural hand sketch' }[ai.style] || 'photorealistic architectural visualisation';
    const lt = { summer: 'summer afternoon light', autumn: 'autumn colours', winter: 'winter with snow', evening: 'warm evening light' }[ai.light] || 'daylight';
    const roofs = items.filter(i => i.type === 'roof'), cov = roofs[0] ? roofs[0].covering || 'shingle' : null;
    const roofHex = pal.roof || (cov ? P.COVER_COLOR[cov] : ''), cn = h => (h ? P.colorName(h) + ' (' + h.toUpperCase() + ')' : '');
    const l = P.lang; P.lang = 'en'; const scene = P.describe(items, project.north, project.palette); P.lang = l;
    const out = [];
    const photoCols = photos.length > 0 && ai.photoColors !== false, real = ai.surround === 'real';
    const use3d = ai.use3d !== false, ph0 = use3d ? 3 : 2, phN = ph0 + photos.length - 1, phRange = photos.length > 1 ? `${ph0}–${phN}` : `${ph0}`;
    const phLine = photos.length ? `\n${photos.length > 1 ? `${ph0}–${phN}. Photos` : `${ph0}. A photo`} of the property as it looks today.` : '';
    const nWords = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen'];
    if (use3d) out.push(`Make a ${sty} of a property in Norway, ${lt}.\n\nI attach ${nWords[2 + photos.length] || 2 + photos.length} images:\n1. A simple 3D model rendered straight from the exact measurements${ai.viewPhoto ? ' (seen from a different angle than the picture I want)' : `, from the camera position I want (${cam})`}.\n2. The top-down plan with all measurements.${phLine}\n\n${ai.viewPhoto ? `Use image 1 for the exact shapes, but take the camera angle from image ${ai.viewPhoto}.` : 'Use image 1 as the base and keep its camera angle.'} Keep every building, wall, roof shape, roof overhang, door, window, terrace and tree exactly where and how it is in image 1, with the same sizes and proportions. Do not add, remove or move doors or windows, and do not change roof shapes. ${finish} The details below describe the same model in words.`);
    else out.push(`Create a ${sty} of the property described below in Norway, ${ai.viewPhoto ? 'seen from the viewpoint of image ' + ai.viewPhoto : cam}, ${lt}. Use the attached top-down plan image (image 1) for the exact layout and proportions.` + (photos.length ? ` Image${photos.length > 1 ? 's' : ''} ${phRange} ${photos.length > 1 ? 'are photos' : 'is a photo'} of the property as it looks today.` : ''));
    if (photos.length) out.push('PHOTOS OF THE PROPERTY TODAY\n' + `Image${photos.length > 1 ? 's' : ''} ${phRange} show${photos.length > 1 ? '' : 's'} the real property. Use ${photos.length > 1 ? 'them' : 'it'} for how things really look: wall cladding, colours and wear, roof covering, window and door styles, trim, foundation${real ? ', terrain and rock, vegetation and trees, and the view' : ', and the ground right around the buildings'}. ` +
      `The photos only show what exists today: buildings, decks and changes marked as planned are not in them, so add those as described. If a photo and the ${use3d ? '3D model or ' : ''}plan disagree about shapes, sizes, ${ai.viewPhoto ? '' : 'camera angle '}or where doors and windows are, follow the ${use3d ? '3D model and ' : ''}plan.` + (photoCols ? ' Take the colours and materials from the photos.' : ' Where the colours listed below differ from the photos, use the listed colours.') +
      (photos.some(p => p.note || p.map) ? '\n' + photos.map((p, i) => p.map ? `- Image ${ph0 + i} is a MAP or satellite view of the area, not a photo: north is up and the property is ${p.note ? p.note : 'at the centre'}. Use it only to know where water, hills, roads and open areas lie relative to the buildings${real ? '' : ' (keep them out of the picture, as said under SURROUNDINGS)'}; do not copy its look.` : p.note ? `- Image ${ph0 + i}: ${p.note}` : '').filter(Boolean).join('\n') : ''));
    if ((ll && real) || project.address) out.push('LOCATION\n' + [ll ? `The building stands at latitude ${loc.lat}, longitude ${loc.lng} (Google Maps: https://www.google.com/maps/search/?api=1&query=${loc.lat},${loc.lng}).` : '', project.address ? `Address: ${project.address}.` : '',
      ll && real ? 'Look up this place (map, satellite view and terrain) and use the real surroundings as closely as you can: the slope of the ground and which way it faces, rock, vegetation and trees, water and the view. If you cannot look it up, use typical terrain for that part of Norway and say so.' : ''].filter(Boolean).join('\n'));
    const lms = (project.landmarks || []).filter(l => l && l.what);
    if (real && lms.length) out.push('SURROUNDINGS (from the owner, who knows the place: follow exactly)\n' + lms.map(l => '- ' + P.landmarkText(l, ai.camera === 'interior' ? null : camAz)).join('\n') +
      '\nDo not add any lakes, sea, rivers, mountains or views other than these, and keep each one in its stated direction. Everywhere else show ordinary Norwegian forest and natural ground.');
    else if (real) out.push('SURROUNDINGS\nOnly show lakes, sea, rivers or mountains if you are sure where they are relative to the buildings. If you are not sure, leave them out and show ordinary Norwegian forest and natural ground instead.');
    if (ai.highlight === 'planned' && P.hasPlanned(items)) {
      const nm = i => `"${i.name || P.typeName(i.type)}"`, isNew = i => P.isPlanned(i, items);
      const kinds = i => (i.type === 'tub' ? 'hot tub' : i.type === 'surface' ? (i.material === 'deck' ? 'deck' : 'outdoor area') : i.type === 'roof' ? 'roof' : 'building');
      const main = items.filter(i => (i.type === 'building' || i.type === 'surface') && i.pts && i.pts.length > 2 || i.type === 'tub' && i.pts);
      const nw = main.filter(isNew).map(i => `the ${kinds(i)} ${nm(i)}`), old = main.filter(i => !isNew(i)).map(i => `the ${kinds(i)} ${nm(i)}`);
      out.push('COLOUR ONLY THE NEW PARTS\nThis picture is for showing planned changes. Render the NEW, planned parts in full, natural colour: ' + nw.join(', ') + ', with their roofs, doors and windows. ' +
        'Render everything that already exists in black and white (greyscale): ' + (old.length ? old.join(', ') + ', ' : '') + 'all trees and plants, the ground and the background. ' + (style === 'photo' ? 'The grey parts must still be photorealistic, with the same detail, light and shadows; only the colour is removed. ' : style === 'sketch' ? 'The grey parts are drawn in the same sketch style, in pencil or ink only, with no colour washes. ' : 'Everything that exists stays plain white model material; only the new parts get colour. ') + '' +
        'The new parts must be the only coloured things in the picture.' + (use3d ? ' Image 1 already shows this: the coloured parts are new, the grey parts exist today.' : ''));
    }
    if (!real) out.push('SURROUNDINGS (keep neutral)\nShow only the property itself and the ground close to it: plain natural ground (grass, some heather and a little rock), the trees listed below, and beyond that a calm, soft, slightly hazy background of ordinary mixed forest. Do NOT add lakes, sea, rivers, mountains, mountain tops, snow, valleys, sweeping views or other buildings. Do not add rocks, boulders or extra trees close to the buildings beyond what is listed. Keep the horizon low-key and unremarkable.');
    out.push('PLAN AND ORIENTATION\n' + `In the plan image, ${P.northTextEn(project.north)}. All dimensions are in centimetres.` + (roofs.length ? ' The thin dashed line around a building is the outer edge of its roof (the eaves).' : ''));
    out.push('WHAT IS ON THE SITE\n' + scene.split('\n').map(s => '- ' + s.trim()).join('\n'));
    // doors and windows per wall, and what the camera can see: image models otherwise invent openings on visible walls
    const fac = P.facades(items, project.north);
    if (fac.length) {
      out.push('DOORS AND WINDOWS (follow exactly)\n' + fac.map(f => f.any
        ? `- "${f.b.name}":\n` + f.walls.map(w => `  - ${w.faces}-facing wall (${P.fmtCm(w.len)} cm): ${P.opText(w.ops)}.`).join('\n')
        : `- "${f.b.name}": doors and windows are not drawn in the plan yet; place plausible ones in the style of the building.`).join('\n'));
      if (ai.camera !== 'interior' && !ai.viewPhoto) {
        const vis = f => f.walls.filter(w => Math.cos((w.az - camAz) * Math.PI / 180) > .17), hid = f => f.walls.filter(w => Math.cos((w.az - camAz) * Math.PI / 180) <= .17);
        out.push(`WHAT THE CAMERA SEES\nThe camera is to the ${dirName} of the buildings.\n` + fac.map(f => {
          const v = vis(f), h = hid(f).filter(w => w.ops.length);
          return `- "${f.b.name}": the visible walls are ` + v.map(w => `the ${w.faces}-facing wall of ${P.fmtCm(w.len)} cm (${f.any ? P.opText(w.ops) : 'openings not drawn'})`).join(', ') + '.' +
            (f.any && h.length ? ` The ${h.map(w => w.faces + '-facing').join(' and ')} wall${h.length > 1 ? 's face' : ' faces'} away from the camera, so ${h.length > 1 ? 'their' : 'its'} doors and windows must NOT appear in the image.` : '');
        }).join('\n'));
      }
    }
    if (style === 'model') out.push('MATERIALS\nThis is a white scale model: show every building, deck, fence and the ground in plain white or off-white model material, with no wall colours, cladding texture or roof colour. Windows can be light grey or clear.' + (ai.highlight === 'planned' && P.hasPlanned(items) ? ' The exception is the new parts, as described above.' : ''));
    else if (photoCols) out.push('EXTERIOR COLOURS AND MATERIALS\n' + ['- Existing buildings: keep the colours, cladding, roof covering, trim and materials seen in the photos.', '- Anything planned (not in the photos): use the same colours and materials as the existing buildings so it matches.', pal.notes ? '- ' + pal.notes : ''].filter(Boolean).join('\n'));
    else out.push('EXTERIOR COLOURS AND MATERIALS\n' + [(() => { const cl = [...new Set(items.filter(i => i.type === 'building').map(b => P.cladOf(b, pal)))]; return cl.length === 1 ? `- Walls: ${cn(pal.wall)}, ${P.CLADDING[cl[0]][0]}.` : `- Walls: ${cn(pal.wall)}. The wall cladding of each building is given in its description above.`; })(), `- Accent colour for window frames, doors, corner boards, fascia and trim: ${cn(pal.accent)}.`,
      cov || roofHex ? `- Roof: ${cov ? P.COVERINGS[cov][0].toLowerCase() : 'roofing'}${roofHex ? ' in ' + cn(roofHex) : ''}.` : '', pal.notes ? '- ' + pal.notes : ''].filter(Boolean).join('\n'));
    if (ai.prompt) out.push('ALSO\n' + ai.prompt);
    if (ai.json !== false) out.push('EXACT MODEL DATA\nThe JSON below has the exact geometry: every wall with its length, compass direction and the doors and windows on it (position along the wall, width, height, sill), the roof ridge, eaves and overhangs, and all outdoor areas. Use it to get the details right; where it and the picture disagree, follow the JSON.\n```json\n' + JSON.stringify(P.modelJSON(project)) + '\n```');
    out.push('KEEP TO THE PLAN\nKeep the building footprints, sizes, wall heights, roof shapes, pitches and overhangs as described. Do not add buildings, storeys, dormers, doors or windows that are not in the plan, do not move doors or windows to another wall, and keep the terrace and other outdoor areas where the plan shows them.');
    return out.join('\n\n');
  };

  // ---- full model as structured data (for image models and other tools)
  P.azimuthOf = (no, north) => { const a = Math.atan2(no[0], -no[1]) * 180 / Math.PI - (north || 0); return ((a % 360) + 360) % 360; };
  P.CAM_DIRS = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 };
  // landscape features around the property, entered by the owner (direction + distance), so the image model does not have to guess
  P.LANDMARKS = { lake: ['Lake', 'Vann', 'a lake'], tarn: ['Small lake / tarn', 'Tjern', 'a small forest tarn'], sea: ['Sea / fjord', 'Sjø / fjord', 'the sea (a fjord)'], river: ['River / stream', 'Elv / bekk', 'a river'],
    bog: ['Bog / marsh', 'Myr', 'an open bog'], hill: ['Hill / ridge', 'Ås / høydedrag', 'a forested hill'], mountain: ['Mountain', 'Fjell', 'a mountain'], view: ['Open view', 'Utsikt', 'an open view out over the landscape'],
    slope_up: ['Ground rises', 'Terrenget stiger', 'the ground rising'], slope_down: ['Ground falls away', 'Terrenget faller', 'the ground falling away'],
    cabins: ['Neighbour cabins', 'Nabohytter', 'neighbouring cabins'], road: ['Road / track', 'Vei', 'a gravel road'], field: ['Field / meadow', 'Jorde / eng', 'an open field'], forest: ['Dense forest', 'Tett skog', 'dense forest'] };
  P.landmarkText = (lm, camAz) => {
    const what = (P.LANDMARKS[lm.what] || P.LANDMARKS.lake)[2], az = P.CAM_DIRS[lm.dir] != null ? P.CAM_DIRS[lm.dir] : 0, dn = P.CAM_DIR_NAMES[lm.dir] ? P.CAM_DIR_NAMES[lm.dir][0] : 'north';
    const d = +lm.dist > 0 ? (lm.dist >= 1000 ? `about ${(lm.dist / 1000).toFixed(lm.dist % 1000 ? 1 : 0)} km` : `about ${Math.round(lm.dist)} m`) : '';
    const close = /slope/.test(lm.what) ? `${what} towards the ${dn}` : `${what} ${d ? d + ' to the' : 'to the'} ${dn}`;
    let where = '';
    if (camAz != null) { const look = (camAz + 180) % 360, rel = ((az - look + 540) % 360) - 180, side = rel > 0 ? 'right' : 'left', a = Math.abs(rel);
      where = a <= 30 ? 'it lies straight ahead, beyond the buildings, in the background of the picture' : a <= 75 ? `it lies in the background on the ${side} side of the picture` : a <= 115 ? `it lies off to the ${side}, at most at the ${side} edge of the picture` : 'it is behind the camera, so it must NOT be visible'; }
    return close + (lm.note ? ` (${lm.note})` : '') + (where ? ': ' + where : '') + '.';
  };
  P.CAM_DIR_NAMES = { N: ['north', 'nord'], NE: ['north-east', 'nordøst'], E: ['east', 'øst'], SE: ['south-east', 'sørøst'], S: ['south', 'sør'], SW: ['south-west', 'sørvest'], W: ['west', 'vest'], NW: ['north-west', 'nordvest'] };
  // every outer wall of every building: which way it faces and what openings it has
  P.facades = (items, north) => items.filter(i => i.type === 'building' && i.pts && i.pts.length > 2).map(b => {
    const sg = P.signedArea(b.pts) > 0 ? -1 : 1, n = b.pts.length;
    const walls = b.pts.map((a, k) => { const c = b.pts[(k + 1) % n], u = P.unit(a, c), no = [-u[1] * sg, u[0] * sg];
      return { k, len: P.dist(a, c), az: P.azimuthOf(no, north), faces: P.compassOf(no, north), ops: items.filter(o => o.host === b.id && o.edge === k) }; });
    return { b, walls, any: walls.some(w => w.ops.length) };
  });
  // window bars (sprosser): vertical and horizontal glazing bars; older windows wider than 80 cm had one vertical bar
  P.winBars = o => ({ v: o.vBars != null ? o.vBars : (o.width > 80 ? 1 : 0), h: o.hBars != null ? o.hBars : 0 });
  P.paneText = o => { const b = P.winBars(o); if (!b.v && !b.h) return ', one undivided pane'; const parts = [b.v ? b.v + ' vertical' : '', b.h ? b.h + ' horizontal' : ''].filter(Boolean).join(' and ');
    return `, divided into ${b.v + 1} × ${b.h + 1} panes by ${parts} glazing bar${b.v + b.h > 1 ? 's' : ''}`; };
  P.opText = ops => { if (!ops.length) return 'blank wall: no doors and no windows'; const d = ops.filter(o => o.type === 'door'), w = ops.filter(o => o.type === 'window');
    const part = (list, nm) => list.length ? list.length + ' ' + nm + (list.length > 1 ? 's' : '') + ' (' + list.map(o => o.width + ' cm wide' + (o.type === 'window' ? ', sill ' + o.sill + ' cm' + P.paneText(o) : o.base ? ', raised ' + o.base + ' cm above the ground' : '')).join('; ') + ')' : '';
    return [part(d, 'door'), part(w, 'window')].filter(Boolean).join(' and '); };
  P.compassOf = (no, north) => { const a = Math.atan2(no[0], -no[1]) * 180 / Math.PI - (north || 0); return ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][((Math.round(a / 45) % 8) + 8) % 8]; };
  P.modelJSON = project => {
    const items = project.items, north = project.north || 0, r1 = v => Math.round(v * 10) / 10;
    const all = items.filter(i => i.pts && i.type !== 'dimension' && i.type !== 'label').flatMap(i => i.pts), bb = all.length ? P.bbox(all) : [0, 0, 0, 0];
    const ox = Math.floor(bb[0] / 10) * 10, oy = Math.floor(bb[1] / 10) * 10, pt = p => [r1(p[0] - ox), r1(p[1] - oy)], poly = ps => ps.map(pt);
    const pal = { ...P.PALETTE_DEFAULT, ...(project.palette || {}) }, col = h => (h ? { hex: h.toUpperCase(), name: P.colorName(h) } : null);
    const outward = (ps) => { const sg = P.signedArea(ps) > 0 ? -1 : 1; return (a, b) => { const u = P.unit(a, b); return [-u[1] * sg, u[0] * sg]; }; };
    const openingsOn = (h, k) => items.filter(o => o.host === h.id && o.edge === k).map(o => { const g = P.openingGeom(o, items), L = g ? g.L : 0;
      return { type: o.type, width_cm: o.width, height_cm: o.height || (o.type === 'door' ? 210 : 120), ...(o.type === 'window' ? { sill_height_cm: o.sill, panes_across: P.winBars(o).v + 1, panes_down: P.winBars(o).h + 1 } : { bottom_above_ground_cm: o.base || 0, hinge: o.hinge, opens: o.swing === 'out' ? 'outward' : 'inward' }),
        centre_from_wall_start_cm: r1(L * o.t), centre: g ? pt(g.p) : null }; });
    const buildings = items.filter(i => i.type === 'building').map(b => { const ow = outward(b.pts), n = b.pts.length;
      return { name: b.name, status: b.status === 'planned' ? 'planned (new)' : 'existing', wall_cladding: P.CLADDING[P.cladOf(b, pal)][0], ...(b.foundation ? { foundation: { type: P.FOUNDATIONS[b.foundation][0].toLowerCase(), floor_above_ground_cm: P.foundH(b), ...(b.foundation === 'posts' ? { posts: (P.POST_MATERIALS[b.postMat] || P.POST_MATERIALS.concrete)[0].toLowerCase(), post_size_cm: b.postSize || 20, max_spacing_cm: b.postSpacing || 200, count: P.foundPosts(b).length, underside: b.skirt ? 'closed with boards' : 'open' } : {}) } } : {}), outer_wall_height_cm: b.height, wall_thickness_cm: b.wall, storeys: b.storeys, footprint_area_m2: r1(P.area(b.pts) / 1e4),
        footprint_outline: poly(b.pts), footprint_note: 'Corners along the middle of the outer walls, in order.',
        doors_and_windows: items.some(o => o.host === b.id) ? 'exactly as listed per wall; walls with an empty openings list are blank' : 'not drawn yet; place plausible ones',
        walls: b.pts.map((a, k) => { const c = b.pts[(k + 1) % n]; return { wall: k + 1, from: pt(a), to: pt(c), length_cm: r1(P.dist(a, c)), faces: P.compassOf(ow(a, c), north), openings: openingsOn(b, k) }; }) }; });
    const roofs = items.filter(i => i.type === 'roof').map(r => { const g = P.roofGeom(r, items); if (!g) return null; const hh = P.roofHeights(r, items, g), b = r.bldg && items.find(x => x.id === r.bldg);
      return { name: r.name, on_building: b ? b.name : null, type: P.ROOFS[g.type][0].toLowerCase(), covering: P.COVERINGS[r.covering || 'shingle'][0].toLowerCase(), pitch_deg: g.type === 'flat' ? 0 : r.pitch,
        ridge: g.ridge ? { from: pt(g.ridge[0]), to: pt(g.ridge[1]), runs: g.axis === 'x' ? 'along x (left–right in the plan)' : 'along y (up–down in the plan)' } : null,
        ...(g.type === 'mono' ? { slopes_down_towards: P.compassOf(g.fall, north) } : {}),
        top_of_roof_above_floor_cm: r1(hh.top), wall_height_under_roof_cm: hh.H, roof_thickness_cm: hh.thick,
        support_posts: P.roofPosts(r, g).flatMap(ps => ps.pts.map(p => ({ position: pt(p), size_cm: ps.size, under_eave_facing: P.compassOf(ps.no, north) }))),
        eaves_outline: poly(g.E), overhangs: g.L.map((e, k) => ({ wall: k + 1, faces: P.compassOf(e.no, north), overhang_cm: e.o, eave_underside_above_floor_cm: hh.eaves[k] != null ? r1(hh.eaves[k]) : null })) }; }).filter(Boolean);
    const surf = items.filter(i => i.type === 'surface').map(s => ({ name: s.name, material: P.MATERIALS[s.material][0].toLowerCase(), status: s.material === 'deck' && s.status === 'planned' ? 'planned (new)' : 'existing', outline: poly(s.pts), area_m2: r1(P.area(s.pts) / 1e4), ...(s.material === 'deck' ? { height_above_ground_cm: s.elevation || 0, board_direction_deg: s.angle || 0 } : {}) }));
    const fences = items.filter(i => i.type === 'fence').map(f => ({ name: f.name, kind: (P.FENCE_KINDS[f.kind] || P.FENCE_KINDS.fence)[0].toLowerCase(), height_cm: f.height, ...(f.kind === 'railing' ? { style: (P.RAIL_STYLES[f.style] || P.RAIL_STYLES.balusters)[0].toLowerCase(), colour: P.railColor(f, { ...P.PALETTE_DEFAULT, ...(project.palette || {}) }), stands_on_deck: (P.railDeck(f, items) || {}).name || null, base_above_ground_cm: P.railBase(f, items) } : {}), line: poly(f.pts), length_cm: r1(P.perimeter(f.pts, false)) }));
    const trees = items.filter(i => i.type === 'tree').map(t => ({ name: t.name, kind: (P.TREE_KINDS[t.kind] || P.TREE_KINDS.deciduous)[0].toLowerCase(), species: P.treeSpecies(t) ? P.treeSpecies(t)[0] : t.species || null, position: pt(t.pts[0]), crown_diameter_cm: t.crown, height_cm: t.height }));
    const bd = items.find(i => i.type === 'boundary'), lease = items.filter(i => i.type === 'lease');
    const interior = { rooms: items.filter(i => i.type === 'room').map(r => ({ name: r.name, outline: poly(r.pts), area_m2: r1(P.area(r.pts) / 1e4) })),
      interior_walls: items.filter(i => i.type === 'wall').map(w => ({ name: w.name, line: poly(w.pts), thickness_cm: w.thickness, height_cm: w.height, openings: openingsOn(w, 0) })),
      sauna_benches: items.filter(i => i.type === 'bench').map(b => ({ name: b.name, outline: poly(b.pts), height_cm: b.height })),
      sauna_stoves: items.filter(i => i.type === 'stove').map(s => ({ name: s.name, centre: pt(s.pts[0]), width_cm: s.w, depth_cm: s.d, power_kw: P.num(s.power), safety_distance_cm: s.safety || 0 })) };
    const out = {
      about: 'Tomteplan model of a property in Norway. Units are centimetres. Plan coordinates: x grows to the right, y grows downwards (towards the bottom of the plan image); the origin is just above and left of the drawing.',
      north: { points: north ? P.northTextEn(north) : 'north is up in the plan (towards smaller y)', degrees_clockwise_from_up: north },
      location: project.location && project.location.lat != null ? { latitude: project.location.lat, longitude: project.location.lng, google_maps: `https://www.google.com/maps/search/?api=1&query=${project.location.lat},${project.location.lng}`, address: project.address || null } : (project.address ? { address: project.address } : null),
      exterior_palette: { walls: col(pal.wall), accent_window_frames_doors_trim: col(pal.accent), roof: col(pal.roof || (roofs[0] ? P.COVER_COLOR[items.find(i => i.type === 'roof').covering || 'shingle'] : '')), notes: pal.notes || null },
      buildings, roofs,
      outdoor: { surfaces: surf, fences, trees, hot_tubs: items.filter(i => i.type === 'tub' && i.pts).map(x => { const g = P.tubGeom(x); return { name: x.name, status: x.status || 'existing', centre: pt(x.pts[0]), diameter_cm: x.diameter, height_cm: x.height, base_above_ground_cm: x.elevation || 0, material: (P.TUB_MATERIALS[x.material] || P.TUB_MATERIALS.wood)[0], external_stove: { centre: pt(g.s), side_of_tub: P.compassOf(g.dir, north), gap_cm: x.gap, width_cm: x.stoveW, depth_cm: x.stoveD, height_cm: x.stoveH, chimney_top_above_ground_cm: x.chimney } }; }), property_line: bd ? { name: bd.name, property_id: bd.propertyId || null, outline: poly(bd.pts), area_m2: r1(P.area(bd.pts) / 1e4) } : null,
        leased_plots: lease.map(l => ({ name: l.name, property_id: l.propertyId || null, centre: pt(l.pts[0]), radius_cm: l.radius, area_m2: r1(P.circleArea(l.radius) / 1e4) })) },
      interior,
    };
    if (!interior.rooms.length && !interior.interior_walls.length && !interior.sauna_benches.length && !interior.sauna_stoves.length) delete out.interior;
    return out;
  };

  // ---- 3D scene built from the plan: polygons in world coordinates (cm), X east, Y north, Z up
  const hexRgb = h => (/^#[0-9a-f]{6}$/i.test(h || '') ? [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) : [128, 128, 128]);
  P.SURF3D = { deck: '#B98A5A', slabs: '#A9A49B', cobble: '#9C968D', lawn: '#7FA35A', gravel: '#C2BAA8', bed: '#6B4E36', asphalt: '#55585C' };
  // the underside of a roof at plan point p (null for points it does not cover)
  P.roofUnderside = (r, items, g, hh) => {
    const tp = Math.tan(((g.type === 'flat' ? 0 : r.pitch) || 0) * Math.PI / 180), H = hh.H, top = H + (g.type === 'flat' ? 0 : g.rise);
    if (g.type === 'gable') return p => top - tp * Math.abs(p[g.pi] - g.rp);
    if (g.type === 'hip') { const q0 = Math.min(g.ridge[0][g.qi], g.ridge[1][g.qi]), q1 = Math.max(g.ridge[0][g.qi], g.ridge[1][g.qi]);
      return p => top - tp * Math.max(Math.abs(p[g.pi] - g.rp), q0 - p[g.qi], p[g.qi] - q1, 0); }
    if (g.type === 'mono') { const f = g.fall, hiX = f[0] > 0 ? g.BB[0] : g.BB[2], hiY = f[1] > 0 ? g.BB[1] : g.BB[3];
      return p => top - tp * (f[0] ? (p[0] - hiX) * f[0] : (p[1] - hiY) * f[1]); }
    return () => H;
  };
  const clipHalf = (poly, ax, v, keepLess) => { const out = [], ins = p => (keepLess ? p[ax] <= v + 1e-6 : p[ax] >= v - 1e-6);
    poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], ia = ins(a), ib = ins(b); if (ia) out.push(a);
      if (ia !== ib) { const t = (v - a[ax]) / (b[ax] - a[ax]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } });
    return out; };
  // opts.only = a building id: just that building, its roof(s) and its doors and windows
  // planned (new) or existing: buildings and decks carry their own status; a roof follows the building under it, openings their wall
  P.isPlanned = (it, items) => {
    if (!it) return false;
    if (it.host) return P.isPlanned(items.find(x => x.id === it.host), items);
    if (it.type === 'fence' && it.kind === 'railing') { if (it.status) return it.status === 'planned'; const d = P.railDeck(it, items); return !!d && d.status === 'planned'; }
    if (it.type === 'roof') { if (it.status) return it.status === 'planned'; const g = P.roofGeom(it, items); const b = items.find(x => x.id === it.bldg) || (g && items.find(x => x.type === 'building' && x.pts && x.pts.length > 2 && P.inPoly(P.centroid(x.pts), g.E))); return !!b && b.status === 'planned'; }
    return (it.type === 'building' || it.type === 'surface' || it.type === 'tub') && it.status === 'planned';
  };
  P.hasPlanned = items => items.some(i => (i.type === 'building' || i.type === 'surface' || i.type === 'tub') && i.status === 'planned');
  P.scene3d = (project, opts = {}) => {
    const only = opts.only && project.items.find(i => i.id === opts.only && i.type === 'building');
    const items = only ? (() => {
      const all = project.items, eaves = all.filter(r => r.type === 'roof').map(r => ({ r, g: P.roofGeom(r, all) })).filter(x => x.g);
      const roofs = eaves.filter(({ r, g }) => r.bldg === only.id || P.inPoly(P.centroid(only.pts), g.E)), reach = [only.pts, ...roofs.map(x => x.g.E)];
      const near = s => s.pts && s.pts.some(p => reach.some(poly => P.inPoly(p, P.offsetPoly(poly, 30)))) || reach.some(poly => poly.some(p => s.pts && s.pts.length > 2 && P.inPoly(p, s.pts)));
      return [only, ...roofs.map(x => x.r), ...all.filter(o => o.host === only.id)];
    })() : project.items, polys = [], pal = { ...P.PALETTE_DEFAULT, ...(project.palette || {}) };
    const W = (p, z) => [p[0], -p[1], z], W0 = W; // plan (x right, y down) -> world (x east-ish, y north-ish, z up)
    // opts.highlight: everything that exists today is drawn in grey, so the planned parts stand out in colour
    let grey = !!opts.highlight, isNew = false;
    const toGrey = c => { const l = .3 * c[0] + .59 * c[1] + .11 * c[2]; return [0, 0, 0].map(() => l * .7 + 58); };
    const add = (v, col, edge = true) => { if (v.length < 3) return; const c = typeof col === 'string' ? hexRgb(col) : col; polys.push({ v, c: grey ? toGrey(c) : c, e: edge, pl: isNew }); };
    const planned = it => P.isPlanned(it, items);
    const wallC = pal.wall, accC = pal.accent, glass = '#2B3742';
    const roofOf = b => items.find(r => r.type === 'roof' && r.bldg === b.id);
    const all = items.filter(i => i.pts && i.type !== 'dimension' && i.type !== 'label' && i.type !== 'lease').flatMap(i => i.pts), bb = all.length ? P.bbox(all) : [0, 0, 1000, 1000], m = 40000;
    add([W([bb[0] - m, bb[1] - m], -2), W([bb[2] + m, bb[1] - m], -2), W([bb[2] + m, bb[3] + m], -2), W([bb[0] - m, bb[3] + m], -2)].reverse(), only ? '#C9CFC0' : '#6F8F4E', false); polys[polys.length - 1].ground = true;
    // outdoor surfaces
    items.filter(i => i.type === 'surface' && i.pts && i.pts.length > 2).forEach(s => {
      isNew = planned(s); grey = !!opts.highlight && !isNew;
      const deck = s.material === 'deck', z = deck ? (s.elevation || 0) + 6 : s.material === 'lawn' ? .5 : 1.5, col = P.SURF3D[s.material] || '#999999';
      add(s.pts.map(p => W(p, z)).reverse(), col, deck);
      if (deck && z > 4) s.pts.forEach((a, k) => { const b = s.pts[(k + 1) % s.pts.length]; add([W(a, -1), W(b, -1), W(b, z), W(a, z)], hexRgb(col).map(v => v * .72), true); });
    });
    const roofData = items.filter(i => i.type === 'roof').map(r => { const g = P.roofGeom(r, items); if (!g) return null; const hh = P.roofHeights(r, items, g);
      return { r, g, E: P.offsetPoly(g.E, 3), uf: P.roofUnderside(r, items, g, hh) }; }).filter(Boolean);
    // buildings: walls rise to meet the roof underside; doors and windows sit on the outside face
    items.filter(i => i.type === 'building' && i.pts && i.pts.length > 2).forEach(b => {
      isNew = planned(b); grey = !!opts.highlight && !isNew;
      // foundation below the floor, then everything of the building is lifted by its height
      const fh = P.foundH(b), W = (p, z) => W0(p, z + fh);
      if (fh > 0) { const ring = (poly, za, zb, col) => poly.forEach((a, k) => { const c = poly[(k + 1) % poly.length]; add(P.signedArea(poly) > 0 ? [W0(c, za), W0(a, za), W0(a, zb), W0(c, zb)] : [W0(a, za), W0(c, za), W0(c, zb), W0(a, zb)], col); });
        if (b.foundation === 'posts') {
          if (b.skirt) ring(b.pts, 0, fh, hexRgb(wallC).map(v => v * .85));
          else { const s = (b.postSize || 20) / 2, pc = b.postMat === 'wood' ? '#6E5440' : b.postMat === 'steel' ? '#55595E' : '#A3A39E';
            P.foundPosts(b).forEach(p => { const n8 = b.postMat === 'concrete' || !b.postMat ? 8 : 4, rp = Array.from({ length: n8 }, (_, i) => { const a = (i + .5) / n8 * Math.PI * 2; return [p[0] + Math.cos(a) * s * (n8 === 4 ? Math.SQRT2 : 1), p[1] + Math.sin(a) * s * (n8 === 4 ? Math.SQRT2 : 1)]; }); ring(rp, 0, fh - 18, pc); });
            ring(P.offsetPoly(b.pts, -2), Math.max(0, fh - 18), fh, '#5E4A3A'); }
        } else ring(P.offsetPoly(b.pts, -1.5), 0, fh, '#9C9C97');
      }
      const H = b.height || 250, sg = P.signedArea(b.pts) > 0 ? -1 : 1, n = b.pts.length;
      // walls rise to the underside of whichever roof is above them (attached to this building or drawn as a separate section)
      const covers = roofData.filter(rd => b.pts.some(p => P.inPoly(p, rd.E)) || P.inPoly(P.centroid(b.pts), rd.E));
      const topAt = p => { let best = null; covers.forEach(rd => { if (P.inPoly(p, rd.E)) { const z = rd.uf(p); if (best == null || z > best) best = z; } }); return best == null ? H : best; };
      const g = covers.length ? covers[0].g : null;
      b.pts.forEach((a, k) => {
        const c = b.pts[(k + 1) % n], L = P.dist(a, c), u = P.unit(a, c), no = [-u[1] * sg, u[0] * sg], ts = [0, 1];
        if (g) { for (let s = 20; s < L; s += 20) ts.push(s / L); covers.forEach(({ g: gg }) => { if (!gg.ridge) return; const dv = c[gg.pi] - a[gg.pi]; if (Math.abs(dv) > 1e-6) { const t = (gg.rp - a[gg.pi]) / dv; if (t > 0 && t < 1) ts.push(t); } }); }
        ts.sort((x, y) => x - y);
        const tu = ts.filter((t, i) => i === 0 || t - ts[i - 1] > 1e-4); // drop duplicates (a ridge can land exactly on a sample point)
        const raw = tu.map(t => { const p = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]; return [t, Math.max(10, topAt(p))]; });
        // keep only the corners of the wall's top line, judged against the points actually kept
        const top = [raw[0]];
        for (let i = 1; i < raw.length - 1; i++) { const p = top[top.length - 1], q = raw[i], nx = raw[i + 1];
          if (Math.abs((q[1] - p[1]) * (nx[0] - p[0]) - (nx[1] - p[1]) * (q[0] - p[0])) * L > .5) top.push(q); }
        top.push(raw[raw.length - 1]);
        const P3 = (t, z) => W([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t], z);
        add([P3(0, 0), P3(1, 0), ...top.slice().reverse().map(([t, z]) => P3(t, z))], wallC);
        // corner boards in the accent colour
        [0, 1].forEach(t => { const p = t ? c : a, z = Math.max(10, topAt(p)), dir = t ? -1 : 1, w = 12, o = 1.2;
          const q0 = [p[0] + no[0] * o, p[1] + no[1] * o], q1 = [q0[0] + u[0] * w * dir, q0[1] + u[1] * w * dir]; add(t ? [W(q1, 0), W(q0, 0), W(q0, z), W(q1, z)] : [W(q0, 0), W(q1, 0), W(q1, z), W(q0, z)], accC, false); });
        items.filter(o => o.host === b.id && o.edge === k).forEach(o => {
          const cpos = o.t * L, w = o.width || 90, h = o.height || (o.type === 'door' ? 210 : 120), z0 = o.type === 'door' ? (o.base || 0) : (o.sill || 90), z1 = z0 + h;
          const rect = (s0, s1, za, zb, off, col) => { const p0 = [a[0] + u[0] * s0 + no[0] * off, a[1] + u[1] * s0 + no[1] * off], p1 = [a[0] + u[0] * s1 + no[0] * off, a[1] + u[1] * s1 + no[1] * off]; add([W(p0, za), W(p1, za), W(p1, zb), W(p0, zb)], col); };
          rect(cpos - w / 2, cpos + w / 2, z0, z1, 2, accC);
          if (o.type === 'window') { rect(cpos - w / 2 + 7, cpos + w / 2 - 7, z0 + 7, z1 - 7, 3, glass); const bars = P.winBars(o), gw = w - 14, gh = h - 14;
            for (let i = 1; i <= bars.v; i++) { const x = cpos - w / 2 + 7 + gw * i / (bars.v + 1); rect(x - 2, x + 2, z0 + 7, z1 - 7, 3.5, accC); }
            for (let i = 1; i <= bars.h; i++) { const z = z0 + 7 + gh * i / (bars.h + 1); rect(cpos - w / 2 + 7, cpos + w / 2 - 7, z - 2, z + 2, 3.6, accC); } }
          else rect(cpos - w / 2 + 6, cpos + w / 2 - 6, z0 + 6, z1 - 6, 2.8, hexRgb(accC).map(v => v * .9));
        });
      });
      if (!covers.length) add(b.pts.map(p => W(p, H)).reverse(), '#3F444C');
    });
    // roofs: top faces, undersides and fascia boards
    items.filter(i => i.type === 'roof').forEach(r => {
      const g = P.roofGeom(r, items); if (!g) return; isNew = planned(r); grey = !!opts.highlight && !isNew;
      const rb = items.find(x => x.id === r.bldg) || items.find(x => x.type === 'building' && x.pts && x.pts.length > 2 && r.pts && r.pts.length > 2 && P.inPoly(P.centroid(r.pts), x.pts)), fh = P.foundH(rb), W = (p, z) => W0(p, z + fh); const hh = P.roofHeights(r, items, g), uf = P.roofUnderside(r, items, g, hh), tv = hh.tv, col = pal.roof || P.COVER_COLOR[r.covering || 'shingle'];
      const mk = (q, p2) => (g.pi === 1 ? [q, p2] : [p2, q]);
      let faces;
      if (g.type === 'gable') faces = [clipHalf(g.E, g.pi, g.rp, true), clipHalf(g.E, g.pi, g.rp, false)].filter(f => f.length >= 3);
      else if (g.type === 'hip') { const [r0, r1] = g.ridge[0][g.qi] <= g.ridge[1][g.qi] ? g.ridge : [g.ridge[1], g.ridge[0]], q0 = g.EB[g.qi], q1 = g.EB[g.qi + 2];
        faces = [[mk(q0, g.elo), mk(q1, g.elo), r1, r0], [mk(q1, g.ehi), mk(q0, g.ehi), r0, r1], [mk(q0, g.ehi), mk(q0, g.elo), r0], [mk(q1, g.elo), mk(q1, g.ehi), r1]]; }
      else faces = [g.E];
      const seam = (a, b) => g.type === 'gable' && Math.abs(a[g.pi] - g.rp) < .01 && Math.abs(b[g.pi] - g.rp) < .01;
      faces.forEach(f => {
        const cw = P.signedArea(f) > 0, up = cw ? f.slice().reverse() : f.slice();
        add(up.map(p => W(p, uf(p) + tv)), col);
        add(up.slice().reverse().map(p => W(p, uf(p))), hexRgb(accC).map(v => v * .8), false);
        f.forEach((a, k) => { const b = f[(k + 1) % f.length]; if (seam(a, b) || g.type === 'hip' && (P.dist(a, g.ridge[0]) < .01 || P.dist(a, g.ridge[1]) < .01 || P.dist(b, g.ridge[0]) < .01 || P.dist(b, g.ridge[1]) < .01)) return;
          const quad = [W(a, uf(a) - 4), W(b, uf(b) - 4), W(b, uf(b) + tv), W(a, uf(a) + tv)]; add(cw ? quad.reverse() : quad, accC, false); });
      });
      // support posts, with a beam on top following the roof underside
      P.roofPosts(r, g).forEach(ps => {
        const h = ps.size / 2, postC = wallC, bh = 16;
        ps.pts.forEach(p => { const sq = [[p[0] - h, p[1] - h], [p[0] + h, p[1] - h], [p[0] + h, p[1] + h], [p[0] - h, p[1] + h]], zt = uf(p);
          sq.forEach((a, k) => { const b = sq[(k + 1) % 4]; add([W0(a, 0), W0(b, 0), W(b, zt), W(a, zt)].reverse(), postC); }); });
        if (ps.pts.length > 1) { const a = ps.pts[0], b = ps.pts[ps.pts.length - 1], L = P.dist(a, b), ts = [0, 1];
          if (g.type === 'gable') { const dv = b[g.pi] - a[g.pi]; if (Math.abs(dv) > 1e-6) { const t0 = (g.rp - a[g.pi]) / dv; if (t0 > 0 && t0 < 1) ts.push(t0); } }
          if (g.type === 'hip') for (let s2 = 1; s2 < 20; s2++) ts.push(s2 / 20);
          ts.sort((x, y) => x - y); const at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], nn = [ps.no[0] * h, ps.no[1] * h];
          [-1, 1].forEach(sd => { const off = p => [p[0] + nn[0] * sd, p[1] + nn[1] * sd];
            for (let k = 0; k < ts.length - 1; k++) { const p0 = at(ts[k]), p1 = at(ts[k + 1]); add([W(off(p0), uf(p0) - bh), W(off(p1), uf(p1) - bh), W(off(p1), uf(p1)), W(off(p0), uf(p0))][sd > 0 ? 'slice' : 'reverse'](), postC); } });
          for (let k = 0; k < ts.length - 1; k++) { const p0 = at(ts[k]), p1 = at(ts[k + 1]); add([W([p0[0] - nn[0], p0[1] - nn[1]], uf(p0) - bh), W([p1[0] - nn[0], p1[1] - nn[1]], uf(p1) - bh), W([p1[0] + nn[0], p1[1] + nn[1]], uf(p1) - bh), W([p0[0] + nn[0], p0[1] + nn[1]], uf(p0) - bh)], postC); }
        }
      });
    });
    // fences and hedges
    // hot tubs: stave cylinder with hoops and water, a black stove box and chimney beside it
    items.filter(i => i.type === 'tub' && i.pts).forEach(x => {
      isNew = planned(x); grey = !!opts.highlight && !isNew;
      const g = P.tubGeom(x), z0 = x.elevation || 0, h = x.height || 110, n = 28, wood = x.material === 'fibreglass' ? '#D8D4CC' : '#9A6B43';
      const rp = (r, a) => [g.c[0] + Math.cos(a) * r, g.c[1] + Math.sin(a) * r];
      for (let i = 0; i < n; i++) { const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2, p0 = rp(g.R, a0), p1 = rp(g.R, a1);
        add([W(p0, z0), W(p1, z0), W(p1, z0 + h), W(p0, z0 + h)].reverse(), wood, false);
        if (x.material !== 'fibreglass') [.22, .78].forEach(f => { const q0 = rp(g.R + 1.2, a0), q1 = rp(g.R + 1.2, a1); add([W(q0, z0 + h * f - 3), W(q1, z0 + h * f - 3), W(q1, z0 + h * f + 3), W(q0, z0 + h * f + 3)].reverse(), '#2E2E2E', false); });
        const i0 = rp(g.R - 5, a0), i1 = rp(g.R - 5, a1); add([W(p0, z0 + h), W(p1, z0 + h), W(i1, z0 + h), W(i0, z0 + h)].reverse(), hexRgb(wood).map(v => v * 1.08), false); }
      add(Array.from({ length: n }, (_, i) => W(rp(g.R - 5, i / n * Math.PI * 2), z0 + h - 18)).reverse(), '#3E6E8A', false);
      const box = (pts, za, zb, col) => { add(pts.map(p => W(p, zb)).reverse(), col); pts.forEach((p, k) => { const q = pts[(k + 1) % pts.length]; add([W(p, za), W(q, za), W(q, zb), W(p, zb)].reverse(), col); }); };
      const sh = x.stoveH || 85; box(g.stove, Math.max(0, z0 - 2), Math.max(0, z0 - 2) + sh, '#2B2B2B');
      g.pipes.forEach(([a, b]) => { const u = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(...u) || 1, nn = [-u[1] / L * 5, u[0] / L * 5], zc = z0 + h * .35; box([[a[0] - nn[0], a[1] - nn[1]], [b[0] - nn[0], b[1] - nn[1]], [b[0] + nn[0], b[1] + nn[1]], [a[0] + nn[0], a[1] + nn[1]]], zc - 5, zc + 5, '#3A3A3A'); });
      const cr = 7, ch = Array.from({ length: 8 }, (_, i) => [g.chim[0] + Math.cos(i / 8 * Math.PI * 2) * cr, g.chim[1] + Math.sin(i / 8 * Math.PI * 2) * cr]); box(ch, Math.max(0, z0 - 2) + sh, Math.max(sh + 40, x.chimney || 220), '#353535');
    });
    grey = !!opts.highlight; isNew = false;
    items.filter(i => i.type === 'fence' && i.pts).forEach(f => { const h = f.height || 120;
      for (let k = 0; k < f.pts.length - 1; k++) { const a = f.pts[k], b = f.pts[k + 1];
        if (f.kind === 'hedge' || f.kind === 'retaining') { const u = P.unit(a, b), w = f.kind === 'hedge' ? 35 : 12, nn = [-u[1] * w, u[0] * w], c = f.kind === 'hedge' ? '#3F6B35' : '#8A8D8F', A = [a[0] + nn[0], a[1] + nn[1]], B = [b[0] + nn[0], b[1] + nn[1]], C = [b[0] - nn[0], b[1] - nn[1]], D = [a[0] - nn[0], a[1] - nn[1]];
          add([W(A, 0), W(B, 0), W(B, h), W(A, h)], c); add([W(C, 0), W(D, 0), W(D, h), W(C, h)], c); add([W(A, h), W(B, h), W(C, h), W(D, h)].reverse(), c); }
        else if (f.kind === 'railing') {
          const z0 = P.railBase(f, items), c = P.railColor(f, pal), L = P.dist(a, b), u = P.unit(a, b), nn = [-u[1], u[0]], st = f.style || 'balusters';
          const at = d => [a[0] + u[0] * d, a[1] + u[1] * d], box = (p0, p1, w, za, zb, col) => { const o = [nn[0] * w / 2, nn[1] * w / 2], A = [p0[0] + o[0], p0[1] + o[1]], B = [p1[0] + o[0], p1[1] + o[1]], C = [p1[0] - o[0], p1[1] - o[1]], D = [p0[0] - o[0], p0[1] - o[1]];
            add([W(A, za), W(B, za), W(B, zb), W(A, zb)], col); add([W(C, za), W(D, za), W(D, zb), W(C, zb)], col); add([W(A, zb), W(B, zb), W(C, zb), W(D, zb)].reverse(), col); add([W(B, za), W(C, za), W(C, zb), W(B, zb)], col); add([W(D, za), W(A, za), W(A, zb), W(D, zb)], col); };
          const nPost = Math.max(1, Math.round(L / 150)); for (let j = 0; j <= nPost; j++) { if (k > 0 && j === 0) continue; const d = Math.min(L - 4.5, Math.max(4.5, L * j / nPost)); box(at(d - 4.5), at(d + 4.5), 9, z0, z0 + h, c); }
          box(a, b, 12, z0 + h - 5, z0 + h, c);
          if (st === 'glass') add([W(at(5), z0 + 8), W(at(L - 5), z0 + 8), W(at(L - 5), z0 + h - 8), W(at(5), z0 + h - 8)], '#9FB8BF', false);
          else if (st === 'boards') [.25, .5, .75].forEach(fz => box(a, b, 2.5, z0 + h * fz - 6, z0 + h * fz + 6, c));
          else { box(a, b, 4, z0 + 8, z0 + 13, c); for (let d = 10; d < L - 6; d += 12) { const p0 = at(d - 2.5), p1 = at(d + 2.5); add([W(p0, z0 + 8), W(p1, z0 + 8), W(p1, z0 + h - 5), W(p0, z0 + h - 5)], c, false); } }
        }
        else { add([W(a, 0), W(b, 0), W(b, h), W(a, h)], '#D8CFBF'); add([W(b, 0), W(a, 0), W(a, h), W(b, h)], '#D8CFBF'); } } });
    // trees
    items.filter(i => i.type === 'tree' && i.pts).forEach(t => {
      const [x, y] = t.pts[0], r = (t.crown || 300) / 2, h = Math.max(t.height || 500, 60), seg = 10, sp = P.treeSpecies(t);
      const shape = sp ? sp[3] : t.kind === 'conifer' ? 'cone' : t.kind === 'shrub' ? 'bush' : 'round';
      const leaf = sp ? sp[6] : t.kind === 'conifer' ? '#2F5132' : t.kind === 'shrub' ? '#5B7F3F' : '#5E8C3A', bark = sp ? sp[7] : '#5A4634';
      const ring = (rad, z, n = seg) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return W([x + Math.cos(a) * rad, y + Math.sin(a) * rad], z); });
      const trunk = (top, tr) => { if (top <= 0) return; const r0 = ring(tr, 0, 6), r1 = ring(tr, top, 6); for (let i = 0; i < 6; i++) add([r0[i], r0[(i + 1) % 6], r1[(i + 1) % 6], r1[i]].reverse(), bark, false); };
      const blob = (cz, rx, rz, col) => { const rows = 6, pt = (i, j) => { const ph = j / rows * Math.PI, th2 = i / seg * Math.PI * 2, w = 1 + .08 * Math.sin(th2 * 3 + j); return W([x + Math.cos(th2) * Math.sin(ph) * rx * w, y + Math.sin(th2) * Math.sin(ph) * rx * w], cz + Math.cos(ph) * rz); };
        for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) add([pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j)].reverse().filter((p, k, arr) => k === 0 || Math.hypot(p[0] - arr[k - 1][0], p[1] - arr[k - 1][1], p[2] - arr[k - 1][2]) > .01), col, false); };
      const cone = (z0, rad, top, col) => { const base = ring(rad, z0), tip = W([x, y], top); for (let i = 0; i < seg; i++) add([base[i], base[(i + 1) % seg], tip].reverse(), col, false); add(base, col, false); };
      const tr = Math.max(6, Math.min(r * .09, h * .025));
      if (shape === 'pine') { // tall bare trunk, flat-topped crown in the upper third
        const cb = h * .62, crz = (h - cb) / 2; trunk(h * .9, tr); blob(cb + crz, r, crz, leaf); blob(cb + crz * .6, r * .7, crz * .55, leaf);
      } else if (shape === 'cone') { trunk(h * .15, tr); cone(h * .06, r, h, leaf); }
      else if (shape === 'column') cone(0, r, h, leaf);
      else if (shape === 'oval') { const cb = h * .28, rz = (h - cb) / 2; trunk(h * .7, tr); blob(cb + rz, Math.min(r, rz * .9), rz, leaf); }
      else if (shape === 'bush' || t.kind === 'shrub') blob(Math.min(r, h / 2) * .95, r, h / 2, leaf);
      else { const rz = Math.min(r * .9, h * .45); trunk(h - rz, tr); blob(h - rz, r, rz, leaf); }
    });
    // frame the buildings, their roofs and the outdoor surfaces next to them
    const fr = items.filter(i => i.pts && (i.type === 'building' || i.type === 'surface')).flatMap(i => i.pts).concat(items.filter(i => i.type === 'roof').flatMap(r => { const g = P.roofGeom(r, items); return g ? g.E : []; }));
    const cb = fr.length ? P.bbox(fr) : bb;
    return { polys, center: [(cb[0] + cb[2]) / 2, -(cb[1] + cb[3]) / 2, 120], size: Math.max(Math.hypot(cb[2] - cb[0], cb[3] - cb[1]), 600) };
  };
  // triangulate a planar 3D polygon (ear clipping in its dominant plane); returns index triples
  P.triangulate = v => {
    const n = v.length; if (n < 3) return []; if (n === 3) return [[0, 1, 2]];
    let nx = 0, ny = 0, nz = 0; for (let i = 0; i < n; i++) { const a = v[i], b = v[(i + 1) % n]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), [i0, i1, s] = az >= ax && az >= ay ? [0, 1, Math.sign(nz)] : ax >= ay ? [1, 2, Math.sign(nx)] : [2, 0, Math.sign(ny)];
    const p = v.map(q => [q[i0], q[i1]]), idx = p.map((_, i) => i), out = [], cross = (a, b, c) => (p[b][0] - p[a][0]) * (p[c][1] - p[a][1]) - (p[b][1] - p[a][1]) * (p[c][0] - p[a][0]);
    const inTri = (q, a, b, c) => { const d1 = cross(a, b, q), d2 = cross(b, c, q), d3 = cross(c, a, q); return s > 0 ? d1 >= -1e-9 && d2 >= -1e-9 && d3 >= -1e-9 : d1 <= 1e-9 && d2 <= 1e-9 && d3 <= 1e-9; };
    let guard = 0;
    while (idx.length > 3 && guard++ < 10000) {
      let found = false;
      for (let k = 0; k < idx.length; k++) { const a = idx[(k - 1 + idx.length) % idx.length], b = idx[k], c = idx[(k + 1) % idx.length], cr = cross(a, b, c);
        if (cr * s <= 1e-9) continue; if (idx.some(q => q !== a && q !== b && q !== c && inTri(q, a, b, c))) continue;
        out.push([a, b, c]); idx.splice(k, 1); found = true; break; }
      if (!found) { out.push([idx[0], idx[1], idx[2]]); idx.splice(1, 1); }
    }
    if (idx.length === 3) out.push([idx[0], idx[1], idx[2]]);
    return out;
  };

  // ---- formatting (cm in, human out)
  P.fmtCm = v => { const r = Math.round(v * 10) / 10, s = Number.isInteger(r) ? String(r) : r.toFixed(1); return P.lang === 'no' ? s.replace('.', ',') : s; };
  P.fmtM2 = cm2 => (cm2 / 10000).toLocaleString(P.lang === 'no' ? 'nb-NO' : 'en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' m²';
  P.fmtM = cm => (cm / 100).toLocaleString(P.lang === 'no' ? 'nb-NO' : 'en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' m';
  P.num = s => { const v = parseFloat(String(s).replace(',', '.')); return isFinite(v) ? v : null; };

  // ---- types
  P.TYPES = {
    building: { en: 'Building', no: 'Bygning', icon: 'House', closed: true, group: 'buildings' },
    wall: { en: 'Wall', no: 'Vegg', icon: 'BrickWall', closed: false, group: 'walls', floorOnly: true },
    door: { en: 'Door', no: 'Dør', icon: 'DoorOpen', group: 'openings', floorOnly: true, opening: true },
    window: { en: 'Window', no: 'Vindu', icon: 'Columns2', group: 'openings', floorOnly: true, opening: true },
    room: { en: 'Room', no: 'Rom', icon: 'Square', closed: true, group: 'rooms', floorOnly: true },
    surface: { en: 'Surface', no: 'Flate', icon: 'Grid2X2', closed: true, group: 'surfaces', outdoor: true },
    fence: { en: 'Fence', no: 'Gjerde', icon: 'Fence', closed: false, group: 'fences', outdoor: true },
    tree: { en: 'Tree', no: 'Tre', icon: 'TreeDeciduous', group: 'plants', outdoor: true },
    tub: { en: 'Wood-fired hot tub', no: 'Badestamp', icon: 'Tub', group: 'outdoor', outdoor: true },
    boundary: { en: 'Property line', no: 'Tomtegrense', icon: 'Scan', closed: true, group: 'boundary', outdoor: true },
    lease: { en: 'Leased plot', no: 'Festetomt', icon: 'CircleDot', group: 'boundary', outdoor: true },
    bench: { en: 'Sauna bench', no: 'Badstuebenk', icon: 'Bench', closed: true, group: 'fixtures', floorOnly: true },
    stove: { en: 'Sauna stove', no: 'Badstuovn', icon: 'Flame', group: 'fixtures', floorOnly: true },
    roof: { en: 'Roof', no: 'Tak', icon: 'Roof', group: 'roofs', roof: true },
    dimension: { en: 'Dimension', no: 'Mål', icon: 'Ruler', group: 'notes' },
    label: { en: 'Text', no: 'Tekst', icon: 'Type', group: 'notes' },
  };
  P.GROUPS = [
    ['boundary', 'Property lines & leased plots', 'Tomtegrenser og festetomter', 'Scan'], ['buildings', 'Buildings', 'Bygninger', 'House'], ['rooms', 'Rooms', 'Rom', 'Square'], ['walls', 'Interior walls', 'Innervegger', 'BrickWall'],
    ['openings', 'Doors & windows', 'Dører og vinduer', 'DoorOpen'], ['surfaces', 'Surfaces', 'Flater', 'Grid2X2'], ['fences', 'Fences & hedges', 'Gjerder og hekker', 'Fence'],
    ['plants', 'Trees & shrubs', 'Trær og busker', 'TreeDeciduous'], ['outdoor', 'Hot tubs', 'Badestamper', 'Tub'], ['fixtures', 'Sauna & fixtures', 'Badstue og innredning', 'Flame'], ['roofs', 'Roofs', 'Tak', 'Roof'], ['notes', 'Dimensions & text', 'Mål og tekst', 'Ruler'],
  ];
  P.MATERIALS = {
    deck: ['Deck (wood)', 'Platting (tre)'], slabs: ['Stone slabs', 'Heller / steinplatting'], cobble: ['Paving stones', 'Belegningsstein'],
    lawn: ['Lawn', 'Plen'], gravel: ['Gravel', 'Grus'], bed: ['Planting bed', 'Bed'], asphalt: ['Asphalt', 'Asfalt'],
  };
  P.FENCE_KINDS = { fence: ['Fence', 'Gjerde'], railing: ['Railing', 'Rekkverk'], hedge: ['Hedge', 'Hekk'], retaining: ['Retaining wall', 'Støttemur'] };
  P.RAIL_STYLES = { balusters: ['Vertical balusters', 'Stående spiler', 'vertical wooden balusters'], boards: ['Horizontal boards', 'Liggende bord', 'three horizontal boards'], glass: ['Glass panels', 'Glass', 'glass panels between the posts'] };
  // a railing stands on the deck it runs along (within 20 cm of the deck), else on the ground
  P.railDeck = (f, items) => {
    const segD = (p, a, b) => { const L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L2)) : 0; return P.dist(p, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); };
    const near = (p, d) => P.inPoly(p, d.pts) || d.pts.some((a, k) => segD(p, a, d.pts[(k + 1) % d.pts.length]) < 20);
    const mids = f.pts.slice(1).map((b, k) => [(f.pts[k][0] + b[0]) / 2, (f.pts[k][1] + b[1]) / 2]);
    return items.filter(d => d.type === 'surface' && d.material === 'deck' && d.pts && d.pts.length > 2).find(d => mids.length && mids.every(m => near(m, d))) || null;
  };
  P.railBase = (f, items) => { const d = P.railDeck(f, items); return d ? (d.elevation || 0) + 6 : 0; };
  P.railColor = (f, pal) => (f.color === 'accent' ? pal.accent : f.color === 'custom' && f.hex ? f.hex : pal.wall);
  P.TREE_KINDS = { deciduous: ['Deciduous tree', 'Løvtre'], conifer: ['Conifer', 'Bartre'], shrub: ['Shrub', 'Busk'] };
  // common Norwegian trees: [en, no, kind, 3D shape, crown cm, height cm, leaf colour, trunk colour, words for the prompt]
  P.TREE_SPECIES = {
    pine: ['Scots pine', 'Furu', 'conifer', 'pine', 600, 1500, '#3E5A33', '#9A6340', 'a Scots pine with a tall straight orange-brown trunk, bare of branches low down, and a rounded, flat-topped crown high up'],
    spruce: ['Norway spruce', 'Gran', 'conifer', 'cone', 450, 1800, '#2A4A2E', '#5A4634', 'a Norway spruce, dark green, cone-shaped with drooping branches down to the ground'],
    juniper: ['Juniper', 'Einer', 'conifer', 'column', 120, 250, '#3B5A3A', '#5A4634', 'a juniper bush, narrow and column-shaped'],
    birch: ['Birch', 'Bjørk', 'deciduous', 'oval', 500, 1200, '#6E9A40', '#E8E4D8', 'a birch with a white trunk and a light, airy oval crown'],
    rowan: ['Rowan', 'Rogn', 'deciduous', 'round', 400, 700, '#5E8C3A', '#6A5A48', 'a rowan with a rounded crown'],
    aspen: ['Aspen', 'Osp', 'deciduous', 'oval', 450, 1500, '#6C9640', '#B8B7A6', 'an aspen with a grey-green trunk and a narrow, tall crown'],
    alder: ['Alder', 'Or', 'deciduous', 'oval', 500, 1000, '#4F7A34', '#5E5548', 'a grey alder with an oval crown'],
    willow: ['Goat willow', 'Selje', 'deciduous', 'round', 500, 600, '#6B8E46', '#6A5A48', 'a goat willow, bushy with a wide rounded crown'],
    oak: ['Oak', 'Eik', 'deciduous', 'round', 900, 1500, '#4E7A30', '#5A4634', 'an oak with a wide, spreading crown'],
    maple: ['Maple', 'Lønn', 'deciduous', 'round', 800, 1400, '#5A8A34', '#5A4A3A', 'a Norway maple with a dense, rounded crown'],
    apple: ['Apple tree', 'Epletre', 'deciduous', 'round', 400, 450, '#5E8C3A', '#5A4634', 'an apple tree with a low, wide crown'],
    lilac: ['Lilac', 'Syrin', 'shrub', 'round', 250, 300, '#5B7F3F', '#5A4634', 'a lilac bush'],
  };
  P.treeSpecies = t => (t && P.TREE_SPECIES[t.sp]) || null;
  P.treeLabel = t => { const s = P.treeSpecies(t); return s ? P.lbl(s) : (t.species || P.lbl(P.TREE_KINDS[t.kind] || P.TREE_KINDS.deciduous)); };
  P.treeWords = t => { const s = P.treeSpecies(t); return s ? s[8] : t.species ? 'a ' + t.species + ' (' + (P.TREE_KINDS[t.kind] || P.TREE_KINDS.deciduous)[0].toLowerCase() + ')' : 'a ' + (P.TREE_KINDS[t.kind] || P.TREE_KINDS.deciduous)[0].toLowerCase(); };
  // roof coverings: [en, no, typical build-up above the rafters in cm, usual pitch range in degrees]
  P.COVERINGS = {
    shingle: ['Asphalt shingles', 'Shingel', 8, [15, 60]], tile: ['Roof tiles', 'Takstein', 11, [22, 60]], turf: ['Turf (sod)', 'Torv', 22, [15, 27]],
    steel: ['Steel sheets', 'Stålplater', 7, [10, 60]], felt: ['Roofing felt', 'Takpapp', 5, [0, 60]], slate: ['Slate', 'Skifer', 10, [22, 60]],
  };
  P.ROOFS = { gable: ['Gable', 'Saltak'], hip: ['Hip', 'Valmtak'], mono: ['Mono-pitch', 'Pulttak'], flat: ['Flat', 'Flatt tak'] };
  P.lbl = pair => (P.lang === 'no' ? pair[1] : pair[0]);
  P.typeName = type => P.lang === 'no' ? P.TYPES[type].no : P.TYPES[type].en;

  // tools: id -> { type, preset, kind: point|line|poly|opening|dim }
  P.TOOLS = {
    select: { en: 'Select', no: 'Velg', icon: 'MousePointer2', key: 'v' },
    pan: { en: 'Pan', no: 'Panorer', icon: 'Hand', key: 'h' },
    building: { en: 'Building', no: 'Bygning', icon: 'House', key: 'b', type: 'building', kind: 'poly' },
    wall: { en: 'Wall', no: 'Vegg', icon: 'BrickWall', key: 'w', type: 'wall', kind: 'line' },
    door: { en: 'Door', no: 'Dør', icon: 'DoorOpen', key: 'd', type: 'door', kind: 'opening' },
    window: { en: 'Window', no: 'Vindu', icon: 'Columns2', key: 'n', type: 'window', kind: 'opening' },
    room: { en: 'Room', no: 'Rom', icon: 'Square', key: 'r', type: 'room', kind: 'poly' },
    bench: { en: 'Sauna bench', no: 'Badstuebenk', icon: 'Bench', key: 'j', type: 'bench', kind: 'poly' },
    stove: { en: 'Sauna stove', no: 'Badstuovn', icon: 'Flame', key: 'q', type: 'stove', kind: 'point' },
    roof: { en: 'Roof', no: 'Tak', icon: 'Roof', key: 'y', type: 'roof', kind: 'poly' },
    paving: { en: 'Paving', no: 'Belegg', icon: 'Grid2X2', key: 'p', type: 'surface', kind: 'poly', preset: { material: 'cobble' } },
    deck: { en: 'Deck', no: 'Platting', icon: 'Rows2', key: 'k', type: 'surface', kind: 'poly', preset: { material: 'deck' } },
    ground: { en: 'Lawn & beds', no: 'Plen og bed', icon: 'Sprout', key: 'g', type: 'surface', kind: 'poly', preset: { material: 'lawn' } },
    fence: { en: 'Fence & hedge', no: 'Gjerde og hekk', icon: 'Fence', key: 'f', type: 'fence', kind: 'line' },
    tree: { en: 'Tree & shrub', no: 'Tre og busk', icon: 'TreeDeciduous', key: 't', type: 'tree', kind: 'point' },
    tub: { en: 'Hot tub', no: 'Badestamp', icon: 'Tub', key: 'a', type: 'tub', kind: 'point' },
    boundary: { en: 'Property line', no: 'Tomtegrense', icon: 'Scan', key: 'e', type: 'boundary', kind: 'poly' },
    lease: { en: 'Leased plot', no: 'Festetomt', icon: 'CircleDot', key: 'o', type: 'lease', kind: 'point' },
    dimension: { en: 'Dimension', no: 'Mål', icon: 'Ruler', key: 'm', type: 'dimension', kind: 'dim' },
    measure: { en: 'Measure', no: 'Mål opp', icon: 'Measure', key: 'u', kind: 'measure' },
    label: { en: 'Text', no: 'Tekst', icon: 'Type', key: 'l', type: 'label', kind: 'point' },
  };
  P.VIEW_TOOLS = {
    roof: [['select', 'pan'], ['roof'], ['measure', 'dimension', 'label']],
    site: [['select', 'pan'], ['building', 'paving', 'deck', 'ground', 'fence', 'tree', 'tub', 'boundary', 'lease'], ['measure', 'dimension', 'label']],
    floor: [['select', 'pan'], ['building', 'wall', 'door', 'window', 'room'], ['bench', 'stove'], ['measure', 'dimension', 'label']],
  };

  // leased plot (festetomt): a ground point with a circle around it. Radius in cm, area in m².
  P.LEASE_AREA = 1000;
  // wood-fired hot tub (badestamp): round tub at pts[0] with an external stove beside it. stoveAng: degrees clockwise from up in the plan
  P.TUB_MATERIALS = { wood: ['Wood staves', 'Trestaver', 'a round wooden tub of vertical staves held by dark steel hoops'], composite: ['Wood outside, plastic inside', 'Tre utvendig, plast innvendig', 'a round tub clad in wood with a smooth plastic liner'], fibreglass: ['Fibreglass', 'Glassfiber', 'a round fibreglass tub'] };
  P.tubGeom = it => {
    const c = it.pts[0], R = (it.diameter || 180) / 2, a = (it.stoveAng != null ? it.stoveAng : 90) * Math.PI / 180, dir = [Math.sin(a), -Math.cos(a)], per = [-dir[1], dir[0]];
    const gap = it.gap != null ? it.gap : 25, sw = it.stoveW || 45, sd = it.stoveD || 55, d0 = R + gap, s = [c[0] + dir[0] * (d0 + sd / 2), c[1] + dir[1] * (d0 + sd / 2)];
    const at = (al, ac) => [c[0] + dir[0] * al + per[0] * ac, c[1] + dir[1] * al + per[1] * ac];
    const stove = [at(d0, -sw / 2), at(d0 + sd, -sw / 2), at(d0 + sd, sw / 2), at(d0, sw / 2)];
    const pipes = [-11, 11].map(o => [at(Math.sqrt(Math.max(0, R * R - o * o)), o), at(d0, o)]);
    return { c, R, dir, per, s, stove, pipes, chim: at(d0 + sd * .72, 0), at, d0, sw, sd };
  };
  P.radiusForArea = m2 => P.round(Math.sqrt(m2 * 1e4 / Math.PI));
  P.circleArea = r => Math.PI * r * r;
  P.itemArea = it => (it.type === 'lease' ? P.circleArea(it.radius) : P.area(it.pts));
  P.siteArea = items => { const bd = items.find(i => i.type === 'boundary') || items.find(i => i.type === 'lease'); return bd ? P.itemArea(bd) : 0; };

  P.defaults = (type, preset) => {
    const d = {
      building: { wall: 30, status: 'existing', height: 250, storeys: 1, roof: 'gable' }, // height = outer wall height (to the top of the wall)
      wall: { thickness: 10, height: 240 },
      door: { width: 90, height: 210, base: 0, hinge: 'left', swing: 'in' },
      window: { width: 120, height: 120, sill: 90 },
      room: {},
      surface: { material: 'cobble', angle: 0, elevation: 0 },
      fence: { kind: 'fence', height: 120 },
      tree: { kind: 'deciduous', sp: '', crown: 400, height: 600, species: '' },
      boundary: { propertyId: '' },
      bench: { height: 90 },
      stove: { w: 45, d: 45, safety: 0, power: '' },
      tub: { status: 'existing', diameter: 180, height: 110, elevation: 0, material: 'wood', stoveAng: 90, gap: 25, stoveW: 45, stoveD: 55, stoveH: 85, chimney: 220 },
      roof: { roofType: 'gable', pitch: 30, overhang: 50, overhangs: [], ridgeAxis: 'auto', ridgePos: null, fall: 'S', rafter: 20, cover: 8, wallHeight: 250, covering: 'shingle' },
      lease: { radius: P.radiusForArea(P.LEASE_AREA), propertyId: '' },
      dimension: { offset: 60 },
      label: { text: P.t('Text', 'Tekst'), size: 40 },
    }[type] || {};
    return Object.assign({}, d, preset || {});
  };
  P.defaultName = (type, item, items) => {
    if (type === 'surface') return P.lbl(P.MATERIALS[item.material]);
    if (type === 'fence') return P.lbl(P.FENCE_KINDS[item.kind]);
    if (type === 'tree') return P.treeLabel(item);
    if (type === 'tub') return P.t('Hot tub', 'Badestamp');
    if (type === 'dimension' || type === 'label' || type === 'door' || type === 'window') return '';
    const n = items.filter(i => i.type === type).length + 1;
    return P.typeName(type) + ' ' + n;
  };
  P.itemLabel = (it, items) => {
    if (it.type === 'label') return it.text || P.typeName('label');
    if (it.type === 'dimension') return P.typeName('dimension') + ' ' + P.fmtCm(P.dist(it.pts[0], it.pts[1])) + ' cm';
    if (P.TYPES[it.type].opening) { const h = items.find(x => x.id === it.host); return P.typeName(it.type) + ' ' + it.width + ' cm' + (h ? ' · ' + (h.name || P.typeName(h.type)) : ''); }
    const name = it.name || P.typeName(it.type);
    if (P.TYPES[it.type].closed && it.pts.length > 2) return name + ' · ' + P.fmtM2(P.area(it.pts));
    if (it.type === 'tree') return name + ' · ' + P.fmtM(it.height || 0);
    if (it.type === 'tub') return name + ' · Ø' + P.fmtCm(it.diameter || 180) + ' cm';
    if (it.type === 'stove') return name + (it.power ? ' · ' + it.power + ' kW' : '') + ' · ' + P.fmtCm(it.w) + '×' + P.fmtCm(it.d);
    if (it.type === 'lease') return name + ' · ' + P.fmtM2(P.circleArea(it.radius));
    if (it.type === 'fence' || it.type === 'wall') return name + ' · ' + P.fmtM(P.perimeter(it.pts, false));
    return name;
  };

  // ---- openings: geometry along host edge
  P.hostThickness = h => (h.type === 'building' ? h.wall : h.type === 'wall' ? h.thickness : 10);
  P.edges = h => { const n = h.pts.length, closed = h.type === 'building', out = []; for (let i = 0; i < n - (closed ? 0 : 1); i++) out.push([h.pts[i], h.pts[(i + 1) % n]]); return out; };
  P.openingGeom = (op, items) => {
    const h = items.find(x => x.id === op.host); if (!h) return null;
    const e = P.edges(h)[op.edge]; if (!e) return null;
    const [a, b] = e, L = P.dist(a, b) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    let n = [-u[1], u[0]];
    if (h.type === 'building') { const m = [a[0] + (b[0] - a[0]) * op.t, a[1] + (b[1] - a[1]) * op.t]; if (!P.inPoly([m[0] + n[0] * 5, m[1] + n[1] * 5], h.pts)) n = [-n[0], -n[1]]; }
    const p = [a[0] + (b[0] - a[0]) * op.t, a[1] + (b[1] - a[1]) * op.t];
    return { p, u, n, th: P.hostThickness(h), L, host: h };
  };
  P.findHost = (w, items, maxD, exclude) => {
    let best = null;
    items.forEach(h => {
      if (h.type !== 'building' && h.type !== 'wall') return;
      P.edges(h).forEach(([a, b], i) => { const r = P.projectOnSeg(w, a, b); const lim = maxD + P.hostThickness(h) / 2; if (r.d < lim && (!best || r.d < best.d)) best = { host: h.id, edge: i, t: r.t, d: r.d, L: P.dist(a, b) }; });
    });
    return best;
  };
  P.clampT = (t, width, L) => { const m = Math.min(.5, (width / 2 + 5) / L); return Math.max(m, Math.min(1 - m, t)); };

  // ---- scene description for the AI render prompt
  P.describe = (items, north, projectPal) => {
    const lines = [], t = P.t;
    const bld = items.filter(i => i.type === 'building');
    bld.forEach(b => {
      const bb = P.bbox(b.pts); const w = (bb[2] - bb[0]) / 100, d = (bb[3] - bb[1]) / 100;
      lines.push(t(`${b.status === 'planned' ? 'Planned annex' : 'Existing building'} "${b.name}": footprint ${(P.area(b.pts) / 1e4).toFixed(1)} m² (about ${w.toFixed(1)} × ${d.toFixed(1)} m), ${b.storeys} storey(s), ${(P.ROOFS[b.roof] || P.ROOFS.gable)[0].toLowerCase()} roof, outer walls ${(b.height / 100).toFixed(1)} m high${(() => { const r = items.find(x => x.type === 'roof' && x.bldg === b.id), g = r && P.roofGeom(r, items); return g && g.type === 'mono' ? ' on the low side and ' + ((b.height + g.rise) / 100).toFixed(1) + ' m on the high side (the ' + P.compassOf([-g.fall[0], -g.fall[1]], north) + ' side)' : ''; })()}${b.foundation ? ', ' + P.foundText(b) : ''}, walls of ${P.CLADDING[P.cladOf(b, projectPal)][0]}.`,
        `${b.status === 'planned' ? 'Planlagt tilbygg' : 'Eksisterende bygning'} «${b.name}»: fotavtrykk ${(P.area(b.pts) / 1e4).toFixed(1)} m² (ca. ${w.toFixed(1)} × ${d.toFixed(1)} m), ${b.storeys} etasje(r), ${(P.ROOFS[b.roof] || P.ROOFS.gable)[1].toLowerCase()}, ${P.CLADDING[P.cladOf(b, projectPal)][1].toLowerCase()}, høyde ${(b.height / 100).toFixed(1)} m.`));
      const ops = items.filter(o => o.host === b.id);
      const nd = ops.filter(o => o.type === 'door').length, nw = ops.filter(o => o.type === 'window').length;
      if (nd || nw) lines.push(t(`  ${nd} exterior door(s), ${nw} window(s).`, `  ${nd} ytterdør(er), ${nw} vindu(er).`));
    });
    const surf = {}; items.filter(i => i.type === 'surface' && !(i.material === 'deck' && i.status === 'planned')).forEach(s => { surf[s.material] = (surf[s.material] || 0) + P.area(s.pts); });
    items.filter(i => i.type === 'surface' && i.material === 'deck' && i.status === 'planned').forEach(d => lines.push(t(`Planned new deck${d.name ? ' "' + d.name + '"' : ''}: ${(P.area(d.pts) / 1e4).toFixed(1)} m²${d.elevation ? ', ' + d.elevation + ' cm above ground' : ''}.`, `Planlagt ny platting${d.name ? ' «' + d.name + '»' : ''}: ${(P.area(d.pts) / 1e4).toFixed(1)} m²${d.elevation ? ', ' + d.elevation + ' cm over terreng' : ''}.`)));
    Object.keys(surf).forEach(m => lines.push(`${P.lbl(P.MATERIALS[m])}: ${(surf[m] / 1e4).toFixed(1)} m².`));
    items.filter(i => i.type === 'fence' && i.kind === 'railing' && i.pts && i.pts.length > 1).forEach(f => { const d = P.railDeck(f, items), pal2 = { ...P.PALETTE_DEFAULT, ...(projectPal || {}) }, col = P.railColor(f, pal2);
      const sides = []; if (d) { const c = P.centroid(d.pts); f.pts.slice(1).forEach((b, k) => { const a = f.pts[k], u = P.unit(a, b); let no = [-u[1], u[0]]; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if ((c[0] - m[0]) * no[0] + (c[1] - m[1]) * no[1] > 0) no = [-no[0], -no[1]]; const s = P.compassOf(no, north); if (!sides.includes(s)) sides.push(s); }); }
      lines.push(t(`Railing${f.name && f.name !== P.lbl(P.FENCE_KINDS.railing) ? ' "' + f.name + '"' : ''}: ${P.fmtCm(f.height || 100)} cm high, posts with a flat handrail and ${(P.RAIL_STYLES[f.style] || P.RAIL_STYLES.balusters)[2]}, painted ${P.colorName(col)} (${col.toUpperCase()})${f.color === 'accent' ? ', the accent colour' : f.color === 'custom' ? '' : ', the same as the walls'}, ${(P.perimeter(f.pts, false) / 100).toFixed(1)} m long${d ? `, standing on the edge of the deck "${d.name || 'deck'}"${sides.length ? ' along its ' + sides.join(' and ') + ' side' + (sides.length > 1 ? 's' : '') : ''}` : ''}.`,
        `Rekkverk${f.name ? ' «' + f.name + '»' : ''}: ${P.fmtCm(f.height || 100)} cm høyt, ${(P.RAIL_STYLES[f.style] || P.RAIL_STYLES.balusters)[1].toLowerCase()}, ${(P.perimeter(f.pts, false) / 100).toFixed(1)} m${d ? ' på plattingen «' + (d.name || '') + '»' : ''}.`)); });
    const fences = {}; items.filter(i => i.type === 'fence' && i.kind !== 'railing').forEach(f => { fences[f.kind] = (fences[f.kind] || 0) + P.perimeter(f.pts, false); });
    Object.keys(fences).forEach(k => lines.push(`${P.lbl(P.FENCE_KINDS[k])}: ${(fences[k] / 100).toFixed(1)} m.`));
    items.filter(i => i.type === 'tree').forEach(x => lines.push(t(`Tree "${x.name || P.treeLabel(x)}": ${P.treeWords(x)}, about ${((x.height || 0) / 100).toFixed(1)} m tall with a crown ${((x.crown || 0) / 100).toFixed(1)} m across${x.pts ? '' : ''}.`,
      `Tre «${x.name || P.treeLabel(x)}»: ${P.treeLabel(x).toLowerCase()}, ca. ${((x.height || 0) / 100).toFixed(1)} m høyt med krone ${((x.crown || 0) / 100).toFixed(1)} m bred.`)));
    items.filter(i => i.type === 'tub' && i.pts).forEach(x => { const g = P.tubGeom(x), side = P.compassOf(g.dir, north);
      lines.push(t(`${x.status === 'planned' ? 'Planned' : 'Existing'} wood-fired hot tub "${x.name || 'Hot tub'}": ${(P.TUB_MATERIALS[x.material] || P.TUB_MATERIALS.wood)[2]}, ${P.fmtCm(x.diameter || 180)} cm across and ${P.fmtCm(x.height || 110)} cm high${x.elevation ? `, standing ${P.fmtCm(x.elevation)} cm above the ground (on the deck)` : ''}. An external wood-burning stove (a black steel box about ${P.fmtCm(x.stoveW || 45)} × ${P.fmtCm(x.stoveD || 55)} cm, ${P.fmtCm(x.stoveH || 85)} cm high) stands ${P.fmtCm(x.gap != null ? x.gap : 25)} cm from the tub on its ${side} side, joined to the tub by two short pipes, with a black chimney pipe rising to about ${((x.chimney || 220) / 100).toFixed(1)} m above the ground.`,
        `${x.status === 'planned' ? 'Planlagt' : 'Eksisterende'} vedfyrt badestamp «${x.name || 'Badestamp'}»: ${P.fmtCm(x.diameter || 180)} cm i diameter, ${P.fmtCm(x.height || 110)} cm høy, med utvendig vedovn på ${side}-siden og pipe ca. ${((x.chimney || 220) / 100).toFixed(1)} m høy.`)); });
    const benches = items.filter(i => i.type === 'bench'), stoves = items.filter(i => i.type === 'stove');
    if (benches.length || stoves.length) lines.push(t(`Sauna inside: ${benches.length} bench(es)${benches.length ? ' (heights ' + benches.map(b => b.height + ' cm').join(', ') + ')' : ''}${stoves.length ? ', ' + stoves.length + ' sauna stove(s)' + (stoves[0].power ? ' of ' + stoves[0].power + ' kW' : '') : ''}.`,
      `Badstue inne: ${benches.length} benk(er)${benches.length ? ' (høyder ' + benches.map(b => b.height + ' cm').join(', ') + ')' : ''}${stoves.length ? ', ' + stoves.length + ' badstuovn(er)' + (stoves[0].power ? ' på ' + stoves[0].power + ' kW' : '') : ''}.`));
    // compass direction a wall faces, taking the north arrow into account
    const compass = no => { const a = Math.atan2(no[0], -no[1]) * 180 / Math.PI - (north || 0); const names = P.lang === 'no' ? ['nord', 'nordøst', 'øst', 'sørøst', 'sør', 'sørvest', 'vest', 'nordvest'] : ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']; return names[((Math.round(a / 45) % 8) + 8) % 8]; };
    items.filter(i => i.type === 'roof').forEach(r => { const g = P.roofGeom(r, items); if (!g) return; const ovs = g.L.map((_, k) => P.roofOverhang(r, k)), mx = Math.max(...ovs);
      const kmax = ovs.indexOf(mx), under = items.filter(s => s.type === 'surface' && s.pts && s.pts.length > 2).find(s => { const c = P.centroid(s.pts); return P.inPoly(c, g.E) && !P.inPoly(c, g.base); });
      const bigSide = mx > Math.min(...ovs) ? t(` on the ${compass(g.L[kmax].no)} side${under ? ', covering the ' + (under.name || P.lbl(P.MATERIALS[under.material])).toLowerCase() : ''}`, ` på ${compass(g.L[kmax].no)}siden${under ? ' over ' + (under.name || P.lbl(P.MATERIALS[under.material])).toLowerCase() : ''}`) : '';
      const hh = P.roofHeights(r, items, g), posts = P.roofPosts(r, g);
      const postTxt = posts.map(ps => t(`${ps.pts.length} wooden support post${ps.pts.length > 1 ? 's' : ''} (${P.fmtCm(ps.size)}×${P.fmtCm(ps.size)} cm, painted like the walls) under the ${compass(ps.no)} eave${ps.pts.length === 2 ? ', one at each outer corner, in line with the side walls' : ps.pts.length > 2 ? ', one at each outer corner in line with the side walls and the rest evenly between' : ', in the middle'}, with a beam on top under the roof edge`, `${ps.pts.length} bærestolpe(r) under takfoten mot ${compass(ps.no)}`)).join('; ');
      lines.push(t(`${r.name ? `Roof "${r.name}"` : `Roof${(() => { const rb = items.find(x => x.id === r.bldg); return rb ? ` of "${rb.name}"` : ""; })()}`} on ${(hh.H / 100).toFixed(2)} m walls, top of roof ${(hh.top / 100).toFixed(2)} m above floor level: ${P.ROOFS[g.type][0].toLowerCase()} covered with ${P.COVERINGS[r.covering || 'shingle'][0].toLowerCase()}${g.type !== 'flat' ? ', ' + r.pitch + '° pitch' : ''}${g.ridge ? ', ridge running ' + (g.axis === 'x' ? 'east–west' : 'north–south') : ''}, eaves ${Math.min(...ovs)} cm past the walls${mx > Math.min(...ovs) ? ' (' + mx + ' cm' + bigSide + ')' : ''}${postTxt ? '; the roof is held up by ' + postTxt : ''}.`,
        `Tak «${r.name}» på ${(hh.H / 100).toFixed(2)} m høye vegger, toppen av taket ${(hh.top / 100).toFixed(2)} m over gulvnivå: ${P.ROOFS[g.type][1].toLowerCase()} tekket med ${P.COVERINGS[r.covering || 'shingle'][1].toLowerCase()}${g.type !== 'flat' ? ', ' + r.pitch + '° takvinkel' : ''}${g.ridge ? ', møne ' + (g.axis === 'x' ? 'øst–vest' : 'nord–sør') : ''}, takutstikk ${Math.min(...ovs)} cm${mx > Math.min(...ovs) ? ' (' + mx + ' cm' + bigSide + ')' : ''}.`)); });
    const bd = items.find(i => i.type === 'boundary');
    if (bd) lines.push(t(`Property area ${(P.area(bd.pts) / 1e4).toFixed(0)} m².`, `Tomteareal ${(P.area(bd.pts) / 1e4).toFixed(0)} m².`));
    lines.push(t('In the plan, ', 'I planen: ') + P.northText(north) + '.');
    items.filter(i => i.type === 'lease').forEach(l => lines.push(t(`Leased plot (festetomt) "${l.name}": circle with radius ${(l.radius / 100).toFixed(1)} m around a ground point, ${(P.circleArea(l.radius) / 1e4).toFixed(0)} m².`, `Festetomt «${l.name}»: sirkel med radius ${(l.radius / 100).toFixed(1)} m rundt et punkt i terrenget, ${(P.circleArea(l.radius) / 1e4).toFixed(0)} m².`)));
    return lines.join('\n');
  };

  // ---- sample project
  P.sample = () => {
    const I = [];
    const add = o => { const it = Object.assign({ id: P.uid() }, P.defaults(o.type, o), o); I.push(it); return it; };
    add({ type: 'boundary', name: 'Tomt', propertyId: 'Gnr 12 / Bnr 45', pts: [[0, 0], [2900, 120], [2820, 2200], [-80, 2150]] });
    add({ type: 'surface', name: 'Plen', material: 'lawn', pts: [[80, 90], [2800, 205], [2780, 640], [70, 640]] });
    add({ type: 'surface', name: 'Plen', material: 'lawn', pts: [[1950, 1500], [2760, 1500], [2735, 2110], [1950, 2110]] });
    add({ type: 'surface', name: 'Innkjørsel', material: 'cobble', pts: [[250, 1050], [800, 1050], [800, 2140], [250, 2140]] });
    add({ type: 'surface', name: 'Platting', material: 'deck', angle: 0, elevation: 30, pts: [[1000, 1500], [1800, 1500], [1800, 1850], [1000, 1850]] });
    add({ type: 'surface', name: 'Bed', material: 'bed', pts: [[2350, 900], [2700, 900], [2700, 1400], [2350, 1400]] });
    add({ type: 'surface', name: 'Grus', material: 'gravel', pts: [[800, 1850], [1800, 1850], [1800, 1950], [800, 1950]] });
    const house = add({ type: 'building', name: 'Bolig', status: 'existing', wall: 30, height: 270, storeys: 1, roof: 'gable', pts: [[900, 700], [1900, 700], [1900, 1500], [900, 1500]] });
    const annex = add({ type: 'building', name: 'Tilbygg', status: 'planned', wall: 25, height: 300, storeys: 1, roof: 'mono', pts: [[1900, 900], [2300, 900], [2300, 1350], [1900, 1350]] });
    const w1 = add({ type: 'wall', name: 'Vegg 1', thickness: 10, pts: [[1400, 715], [1400, 1485]] });
    add({ type: 'wall', name: 'Vegg 2', thickness: 10, pts: [[915, 1100], [1395, 1100]] });
    add({ type: 'room', name: 'Stue / kjøkken', pts: [[1405, 715], [1885, 715], [1885, 1485], [1405, 1485]] });
    add({ type: 'room', name: 'Soverom', pts: [[915, 715], [1395, 715], [1395, 1095], [915, 1095]] });
    add({ type: 'room', name: 'Bad', pts: [[915, 1105], [1395, 1105], [1395, 1485], [915, 1485]] });
    add({ type: 'room', name: 'Kontor', pts: [[1912, 912], [2288, 912], [2288, 1338], [1912, 1338]] });
    add({ type: 'door', host: house.id, edge: 0, t: .62, width: 100, hinge: 'right', swing: 'in' });
    add({ type: 'door', host: house.id, edge: 2, t: .3, width: 90, hinge: 'left', swing: 'out' });
    add({ type: 'door', host: house.id, edge: 1, t: .4, width: 90, hinge: 'left', swing: 'in' });
    add({ type: 'door', host: w1.id, edge: 0, t: .22, width: 80, hinge: 'left', swing: 'in' });
    add({ type: 'door', host: w1.id, edge: 0, t: .76, width: 80, hinge: 'right', swing: 'out' });
    add({ type: 'window', host: house.id, edge: 0, t: .25, width: 120 });
    add({ type: 'window', host: house.id, edge: 0, t: .86, width: 120 });
    add({ type: 'window', host: house.id, edge: 3, t: .75, width: 100 });
    add({ type: 'window', host: house.id, edge: 2, t: .75, width: 60 });
    add({ type: 'window', host: house.id, edge: 2, t: .1, width: 150 });
    add({ type: 'window', host: annex.id, edge: 1, t: .5, width: 180 });
    add({ type: 'window', host: annex.id, edge: 0, t: .5, width: 120 });
    add({ type: 'fence', name: 'Gjerde', kind: 'fence', height: 120, pts: [[-70, 2110], [230, 2115]] });
    add({ type: 'fence', name: 'Gjerde', kind: 'fence', height: 120, pts: [[820, 2125], [2790, 2160]] });
    add({ type: 'fence', name: 'Hekk', kind: 'hedge', height: 180, pts: [[2850, 260], [2790, 2080]] });
    add({ type: 'tree', name: 'Bjørk', kind: 'deciduous', crown: 600, height: 1200, pts: [[420, 360]] });
    add({ type: 'tree', name: 'Gran', kind: 'conifer', crown: 420, height: 1400, pts: [[2520, 420]] });
    add({ type: 'tree', name: 'Epletre', kind: 'deciduous', crown: 320, height: 450, pts: [[560, 860]] });
    add({ type: 'tree', name: 'Busk', kind: 'shrub', crown: 160, height: 150, pts: [[2580, 1720]] });
    add({ type: 'tree', name: 'Busk', kind: 'shrub', crown: 180, height: 150, pts: [[2220, 1900]] });
    add({ type: 'dimension', pts: [[900, 700], [1900, 700]], offset: -90 });
    add({ type: 'dimension', pts: [[1900, 900], [2300, 900]], offset: -70 });
    add({ type: 'dimension', pts: [[2300, 900], [2300, 1350]], offset: 70 });
    add({ type: 'label', text: 'Vei', size: 50, pts: [[1400, 2290]] });
    return { name: 'Tilbygg Granveien 12', address: 'Granveien 12, 1440 Drøbak', author: '', items: I, bg: null, grid: 10, snap: true, layers: {} };
  };

  P.STORE = 'tomteplan.project.v2';
  P.load = () => { try { const s = localStorage.getItem(P.STORE); if (s) return JSON.parse(s); } catch (e) {} return null; };
  P.save = p => { try { localStorage.setItem(P.STORE, JSON.stringify(p)); return true; } catch (e) { return false; } };

export default P;
