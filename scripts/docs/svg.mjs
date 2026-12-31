/** Two diagram types Mermaid lacks: use cases, and activities with swimlanes. Plain SVG, sizes in CSS pixels. */
export const C = { ink: '#0f172a', line: '#475569', soft: '#e2e8f0', blue: '#1d4ed8', fill: '#eff6ff', edge: '#3b82f6', head: '#1e3a8a' };
const FONT = `font-family="Segoe UI, Arial, sans-serif"`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

function lines(text, max) {
  const out = [];
  for (const part of text.split('\n')) {
    let row = '';
    for (const word of part.split(' ')) {
      if (row && (row + ' ' + word).length > max) { out.push(row); row = word; } else row = row ? `${row} ${word}` : word;
    }
    out.push(row);
  }
  return out;
}
function label(x, y, text, { max = 24, size = 14, weight = 400, color = C.ink, anchor = 'middle' } = {}) {
  const rows = lines(text, max);
  const top = y - ((rows.length - 1) * size * 1.22) / 2 + size * 0.35;
  return rows
    .map((r, i) => `<text x="${x}" y="${top + i * size * 1.22}" text-anchor="${anchor}" ${FONT} font-size="${size}" font-weight="${weight}" fill="${color}">${esc(r)}</text>`)
    .join('');
}
const defs = `<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="${C.line}"/></marker>
<marker id="o" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M0,0L10,5L0,10" fill="none" stroke="${C.line}" stroke-width="1.4"/></marker></defs>`;
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#fff"/>${defs}${body}</svg>`;

function actor(x, y, name) {
  const s = `stroke="${C.ink}" stroke-width="2" fill="none"`;
  return `<circle cx="${x}" cy="${y - 34}" r="11" ${s}/><path d="M${x},${y - 23}V${y + 6}M${x - 18},${y - 12}H${x + 18}M${x},${y + 6}L${x - 14},${y + 28}M${x},${y + 6}L${x + 14},${y + 28}" ${s}/>${label(x, y + 46, name, { max: 16, weight: 700 }).replace('<text', '<text paint-order="stroke" stroke="#fff" stroke-width="5"')}`;
}

/** { left: {Actor: [case ids]}, right: {...}, cases: {id: [text, 'l'|'r']}, links: [[from, to, 'include'|'extend']] } */
export function useCases({ title, left, right = {}, cases, links = [] }) {
  const solo = Object.keys(right).length === 0;
  const W = solo ? 860 : 1010, RX = 140, RY = 29, GAP = 74, TOP = 84;
  const colX = { l: 318, r: 692 };
  const cols = { l: Object.keys(cases).filter((k) => cases[k][1] === 'l'), r: Object.keys(cases).filter((k) => cases[k][1] === 'r') };
  const rows = Math.max(cols.l.length, cols.r.length);
  const H = Math.max(TOP + rows * GAP + 10, 90 + Math.max(Object.keys(left).length, Object.keys(right).length) * 150);
  const pos = {};
  for (const side of ['l', 'r']) {
    const step = (H - TOP - 10) / cols[side].length;
    cols[side].forEach((k, i) => { pos[k] = [colX[side], TOP + step * (i + 0.5)]; });
  }
  let under = '', over = '';
  const place = (group, x, sign) => {
    const names = Object.keys(group);
    const wanted = names.map((n) => group[n].reduce((s, k) => s + pos[k][1], 0) / group[n].length);
    for (let i = 0; i < names.length; i++) if (i && wanted[i] - wanted[i - 1] < 130) wanted[i] = wanted[i - 1] + 130;
    const shift = Math.max(0, wanted.at(-1) - (H - 80));
    names.forEach((n, i) => {
      const y = Math.max(70, wanted[i] - shift);
      over += actor(x, y, n);
      for (const k of group[n]) under += `<path d="M${x + sign * 24},${y - 8}L${pos[k][0] - sign * RX},${pos[k][1]}" stroke="${C.line}" stroke-width="1.3" fill="none"/>`;
    });
  };
  if (Object.keys(left).length) place(left, 80, 1);
  if (Object.keys(right).length) place(right, W - 80, -1);
  for (const [a, b, kind] of links) {
    const [x1, y1] = pos[a], [x2, y2] = pos[b];
    const same = x1 === x2, dir = Math.sign(x2 - x1);
    const p = same ? [x1, y1 + Math.sign(y2 - y1) * RY, x2, y2 - Math.sign(y2 - y1) * RY] : [x1 + dir * RX, y1, x2 - dir * RX, y2];
    under += `<path d="M${p[0]},${p[1]}L${p[2]},${p[3]}" stroke="${C.line}" stroke-width="1.3" stroke-dasharray="6 4" fill="none" marker-end="url(#o)"/>`;
    const mx = (p[0] + p[2]) / 2, my = (p[1] + p[3]) / 2;
    over += `<rect x="${mx - 29}" y="${my - 9}" width="58" height="17" fill="#fff"/>${label(mx, my, `«${kind}»`, { size: 12, color: C.line })}`;
  }
  for (const k of Object.keys(cases)) {
    const [x, y] = pos[k];
    over += `<ellipse cx="${x}" cy="${y}" rx="${RX}" ry="${RY}" fill="${C.fill}" stroke="${C.edge}" stroke-width="1.6"/>${label(x, y, cases[k][0], { max: 31, size: 15 })}`;
  }
  const box = `<rect x="158" y="14" width="${(solo ? W - 14 : W - 158) - 158}" height="${H - 26}" rx="10" fill="#fcfdff" stroke="${C.head}" stroke-width="1.8"/>${label((colX.l + colX.r) / 2, 40, title, { max: 70, size: 17, weight: 700, color: C.head })}`;
  return svg(W, H, box + under + over);
}

/**
 * { lanes: [names], steps: {id: [lane, row, text, type?]}, edges: [[from, to, label?, route?]] }
 * type: start | end | choice | action. route: 'down' (default), 'side' (across, then down into the top),
 * 'into' (down first, then into the side), 'into2' (along the lane border, then into the side), 'intoUp' (across, then up), 'back' (up again, through the gutter at the lane's edge).
 */
export function swimlanes({ lanes, steps, edges, rowH = 84 }) {
  const LW = lanes.length > 3 ? 226 : 250, W = LW * lanes.length, HEAD = 40, BW = Math.min(196, LW - 34), BH = 50;
  const rows = Math.max(...Object.values(steps).map((s) => s[1])) + 1;
  const H = HEAD + rows * rowH + 14;
  const at = (id) => { const [l, r] = steps[id]; return [l * LW + LW / 2, HEAD + r * rowH + rowH / 2]; };
  const half = (id) => {
    const t = steps[id][3];
    if (t === 'start' || t === 'end') return [15, 15];
    return t === 'choice' ? [BW / 2, 34] : [BW / 2, BH / 2];
  };
  let body = '';
  lanes.forEach((n, i) => {
    body += `<rect x="${i * LW}" y="0" width="${LW}" height="${H}" fill="${i % 2 ? '#f8fafc' : '#fff'}" stroke="${C.soft}"/><rect x="${i * LW}" y="0" width="${LW}" height="${HEAD}" fill="${C.head}" stroke="#fff"/>${label(i * LW + LW / 2, HEAD / 2, n, { max: 30, size: 15, weight: 700, color: '#fff' })}`;
  });
  let tags = '';
  for (const [a, b, text, route = 'down'] of edges) {
    const [x1, y1] = at(a), [x2, y2] = at(b), [hw1, hh1] = half(a), [hw2, hh2] = half(b);
    const dir = Math.sign(x2 - x1) || 1;
    let d, tx, ty;
    if (route === 'side') { d = `M${x1 + dir * hw1},${y1}H${x2}V${y2 - hh2}`; tx = x1 + dir * (hw1 + 26); ty = y1 - 10; }
    else if (route === 'into') { d = `M${x1},${y1 + hh1}V${y2}H${x2 - dir * hw2}`; tx = x1 + 24; ty = y1 + hh1 + 13; }
    else if (route === 'into2') { const g = x2 + (LW / 2) * dir * -1; d = `M${x1 + dir * hw1},${y1 + 12}H${g}V${y2 - 12}H${x2 - dir * hw2}`; tx = g + 14; ty = y1 + hh1 + 12; }
    else if (route === 'intoUp') { d = `M${x1 + dir * hw1},${y1}H${x2}V${y2 + hh2}`; tx = x1 + dir * (hw1 + 20); ty = y1 - 10; }
    else if (route === 'flat') { d = `M${x1 + dir * hw1},${y1}H${x2 - dir * hw2}`; tx = (x1 + dir * hw1 + x2 - dir * hw2) / 2; ty = y1 - 10; }
    else if (route === 'back') { const g = x1 - LW / 2 + 9; d = `M${x1 - hw1},${y1}H${g}V${y2}H${x2 - hw2}`; tx = g + 22; ty = y1 - 12; }
    else if (x1 === x2 && y2 < y1) d = `M${x1},${y1 - hh1}V${y2 + hh2}`;
    else if (x1 === x2) { d = `M${x1},${y1 + hh1}V${y2 - hh2}`; tx = x1 + 22; ty = y1 + hh1 + 12; }
    else { const m = y2 - hh2 - 14; d = `M${x1},${y1 + hh1}V${m}H${x2}V${y2 - hh2}`; tx = x1 + 22; ty = y1 + hh1 + 10; }
    body += `<path d="${d}" fill="none" stroke="${C.line}" stroke-width="1.6" marker-end="url(#a)"/>`;
    if (text) { const w = text.length * 6.6 + 8; tags += `<rect x="${tx - w / 2}" y="${ty - 8}" width="${w}" height="16" fill="#fff" opacity=".92"/>${label(tx, ty, text, { max: 40, size: 12, weight: 600, color: C.blue })}`; }
  }
  for (const id of Object.keys(steps)) {
    const [x, y] = at(id), [, , text, type] = steps[id];
    if (type === 'start') body += `<circle cx="${x}" cy="${y}" r="13" fill="${C.ink}"/>`;
    else if (type === 'end') body += `<circle cx="${x}" cy="${y}" r="14" fill="#fff" stroke="${C.ink}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="8.5" fill="${C.ink}"/>`;
    else if (type === 'choice') body += `<path d="M${x - BW / 2},${y}L${x},${y - 34}L${x + BW / 2},${y}L${x},${y + 34}z" fill="#fffbeb" stroke="#d97706" stroke-width="1.6"/>${label(x, y, text, { max: Math.floor(BW / 9.6), size: 12.5 })}`;
    else body += `<rect x="${x - BW / 2}" y="${y - BH / 2}" width="${BW}" height="${BH}" rx="9" fill="${C.fill}" stroke="${C.edge}" stroke-width="1.5"/>${label(x, y, text, { max: Math.floor(BW / 6.9), size: 13 })}`;
  }
  return svg(W, H, body + tags);
}

/**
 * Level 1 data flow in rows, so that no line crosses another. People and stores may appear more than once.
 * rows: [{ id, name, people: [[name, data, 'in'|'out'|'both']], stores: [[id, name, data, 'in'|'out'|'both']] }]
 */
export function dataFlow(rows) {
  const W = 960, PH = 34, SH = 32, GAP = 14, PAD = 24;
  const X = { person: 14, pw: 130, proc: 372, prw: 176, store: 716, sw: 230 };
  let y = 12, body = '';
  const arrow = (x1, x2, yy, text, way) => {
    const ends = way === 'both' ? 'marker-start="url(#a)" marker-end="url(#a)"' : way === 'out' ? 'marker-start="url(#a)"' : 'marker-end="url(#a)"';
    return `<path d="M${x1},${yy}H${x2}" stroke="${C.line}" stroke-width="1.6" fill="none" ${ends}/>${label((x1 + x2) / 2, yy - 10, text, { max: 40, size: 13 })}`;
  };
  for (const r of rows) {
    const n = Math.max(r.people.length, r.stores.length), h = Math.max(62, n * PH + (n - 1) * GAP + 10);
    body += `<rect x="${X.proc}" y="${y}" width="${X.prw}" height="${h}" rx="12" fill="${C.fill}" stroke="${C.edge}" stroke-width="1.7"/><path d="M${X.proc},${y + 22}H${X.proc + X.prw}" stroke="${C.edge}"/>${label(X.proc + X.prw / 2, y + 11, r.id, { size: 13, weight: 700, color: C.head })}${label(X.proc + X.prw / 2, y + 22 + (h - 22) / 2, r.name, { max: 22, size: 14.5, weight: 600 })}`;
    const at = (count, i) => y + h / 2 + (i - (count - 1) / 2) * (PH + GAP);
    r.people.forEach(([name, data, way = 'in'], i) => {
      const yy = at(r.people.length, i);
      body += `<rect x="${X.person}" y="${yy - PH / 2}" width="${X.pw}" height="${PH}" fill="#f0fdf4" stroke="#15803d" stroke-width="1.5"/>${label(X.person + X.pw / 2, yy, name, { size: 14 })}${arrow(X.person + X.pw, X.proc, yy, data, way)}`;
    });
    r.stores.forEach(([id, name, data, way = 'in'], i) => {
      const yy = at(r.stores.length, i);
      body += `<path d="M${X.store + X.sw},${yy - SH / 2}H${X.store}V${yy + SH / 2}H${X.store + X.sw}M${X.store + 36},${yy - SH / 2}V${yy + SH / 2}" fill="none" stroke="#d97706" stroke-width="1.6"/>${label(X.store + 18, yy, id, { size: 13, weight: 700 })}${label(X.store + 44, yy, name, { max: 40, size: 14, anchor: 'start' })}${arrow(X.proc + X.prw, X.store, yy, data, way)}`;
    });
    y += h + PAD;
  }
  return svg(W, y - PAD + 12, body);
}

/** Level 0 data flow: one process, people and services on both sides. Each side: [[name, into the system, out of it]] */
export function context(name, left, right) {
  const W = 960, ROW = 104, n = Math.max(left.length, right.length), H = n * ROW + 20, bx = 385, bw = 190;
  let body = `<rect x="${bx}" y="14" width="${bw}" height="${H - 28}" rx="16" fill="${C.fill}" stroke="${C.edge}" stroke-width="2"/>${label(bx + bw / 2, H / 2, `0\n${name}`, { max: 16, size: 19, weight: 700, color: C.head })}`;
  const side = (list, isLeft) => list.forEach(([who, into, out], i) => {
    const y = 10 + (H - 20) * ((i + 0.5) / list.length), x = isLeft ? 14 : W - 164, near = isLeft ? 164 : W - 164, far = isLeft ? bx : bx + bw;
    body += `<rect x="${x}" y="${y - 28}" width="150" height="56" fill="#f0fdf4" stroke="#15803d" stroke-width="1.6"/>${label(x + 75, y, who, { max: 16, size: 15 })}`;
    const line = (yy, a, b, text) => `<path d="M${a},${yy}H${b}" stroke="${C.line}" stroke-width="1.6" marker-end="url(#a)"/>${label((a + b) / 2, yy - 10, text, { max: 40, size: 13.5 })}`;
    if (into) body += line(y - 10, near, far, into);
    if (out) body += line(y + (into ? 19 : 0), far, near, out);
  });
  side(left, true); side(right, false);
  return svg(W, H, body);
}
