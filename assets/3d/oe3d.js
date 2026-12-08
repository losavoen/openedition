// Open Edition in 3D: the weekend map and the bar, built once and used by the 3D page and the AR export.
// Units are metres, at real table size, so the same model works on screen and in AR Quick Look.
import * as THREE from 'three';
import { SVGLoader } from 'svgloader';

const INK = '#1C1C1A', PAPER = '#F4F1EA';
const FONT = "Aspekta, Helvetica, Arial, sans-serif";

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const mat = (color, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0 }, o));

// ---------- the weekend map ----------
export const DAYS = [
  { key: 'fri', wall: [[0,'15:00','Drop bags','Everyone lands and settles in'],[0,'17:00','Freshen up','A slow start to the night'],[0,'22:30','Dinner at Mangrove','The welcome dinner, downtown']], label: 'Friday', color: '#F3EACB', stops: [[1, '11:00', 'InScope', 'For whoever’s in early'], [7, '15:00', 'Louis Vuitton', 'LVMH The Studio, Design District'], [9, '17:00', 'Faena Beach', 'The mirrored sphere at golden hour'], [5, '19:00', 'The mixer', 'Bronco, Wynwood'], [3, '22:30', 'Mangrove', 'Welcome dinner, Downtown']] },
  { key: 'sat', wall: [[0,'10:00','Libertino Café','Breakfast in Wynwood'],[0,'11:30','Shopping','Around Wynwood'],[0,'13:00','Wynwood Walls',''],[0,'15:00','Faena disco ball',''],[0,'16:30','Art Basel',''],[0,'21:00','Soulection','With Joe Kay'],[0,'Late','Everyday People','']], label: 'Saturday', color: '#A2AEDA', stops: [[5, '10:00', 'Libertino', 'Breakfast in Wynwood'], [4, '11:00', 'Water taxi', 'Venetian Marina, across the bay'], [11, '11:30', 'Untitled', 'Ocean Drive and 12th'], [10, '13:30', 'Art Basel', 'Convention Center, then Soulection']] },
  { key: 'sun', wall: [[0,'11:00','South Beach','A beach day'],[0,'15:00','Prizm Art Fair','Art from the African diaspora'],[0,'18:00','Casa Neos','The day party on the river']], label: 'Sunday', color: '#CFE7E0', stops: [[7, '10:00', 'Church and matcha', 'Design District'], [8, '12:15', 'Flea market', 'Magic City, Little River'], [6, '13:45', 'Wynwood Walls', 'After the flea'], [2, '15:30', 'Casa Neos', 'The day party on the river']] },
  { key: 'mon', wall: [[0,'09:00','Drop our bags','Free until the flights'],[0,'10:00','Big Face Matcha',''],[0,'12:00','Brunch at Miam',''],[0,'14:30','Pérez Art Museum','On the bay'],[0,'19:00','Dinner at Chimba','The last dinner']], label: 'Monday', color: '#F7DDD0', stops: [[13, '14:30', 'Pérez Art Museum', 'The last stop before flights']] }
];
// InScope is stop 12 on the site map; index the stops by their number there
DAYS[0].stops[0][0] = 12;

export async function buildMap(data) {
  const W = 0.72, S = W / 1000; // 1000 map units -> 72 cm
  const D = 640 * S, T = 0.014;
  const root = new THREE.Group(); root.name = 'Weekend';
  const at = (x, y) => new THREE.Vector3((x - 500) * S, 0, (y - 320) * S);

  // the board: a paper slab with a printed edge
  const board = new THREE.Mesh(new THREE.BoxGeometry(W + 0.02, T, D + 0.02), mat('#E9E3D7'));
  board.position.y = T / 2; root.add(board);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat('#EFEAE0'));
  top.rotation.x = -Math.PI / 2; top.position.y = T + 0.0005; root.add(top);

  // water and the beach, from the site map
  const loader = new SVGLoader();
  const shapesFrom = (d) => loader.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`).paths.flatMap(p => SVGLoader.createShapes(p));
  const layer = (d, color, h, op = 1) => {
    const g = new THREE.ExtrudeGeometry(shapesFrom(d), { depth: h, bevelEnabled: false, curveSegments: 24 });
    g.rotateX(Math.PI / 2); g.scale(S, 1, S); g.translate(-500 * S, 0, -320 * S);
    const m = new THREE.Mesh(g, mat(color, { roughness: 0.6, transparent: op < 1, opacity: op })); return m;
  };
  const bay1 = layer('M600 0 C640 160 610 300 650 420 C680 520 650 600 660 640 L760 640 C740 520 760 360 745 200 C735 100 760 40 750 0 Z', '#BFD3D9', 0.002); bay1.position.y = T + 0.0025; root.add(bay1);
  const beach = layer('M760 0 C775 120 760 260 780 380 C795 470 780 560 790 640 L850 640 C840 520 860 380 845 250 C835 140 850 60 840 0 Z', '#F1E6CF', 0.006); beach.position.y = T + 0.0065; root.add(beach);
  const sea = layer('M850 0 L1000 0 L1000 640 L850 640 C860 520 840 380 855 250 C865 140 845 60 850 0 Z', '#A9C2CB', 0.002); sea.position.y = T + 0.0025; root.add(sea);

  // the route, as a thin ink line just above the board
  const trailPts = loader.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${data.trail}"/></svg>`).paths[0].subPaths[0].getPoints(400);
  const curve = new THREE.CatmullRomCurve3(trailPts.map(p => { const v = at(p.x, p.y); v.y = T + 0.0035 + (p.x > 755 && p.x < 848 ? 0.004 : 0); return v; }));
  const route = new THREE.Mesh(new THREE.TubeGeometry(curve, 600, 0.0016, 8, false), mat(INK, { roughness: 0.4 }));
  route.name = 'Route'; root.add(route);

  // pins: a thin stem, a numbered head, and a name flag
  const pins = {};
  for (const s of data.stops) {
    const p = at(s.x, s.y), beachy = s.x > 755 && s.x < 848; const base = T + (beachy ? 0.0125 : 0.0005);
    const g = new THREE.Group(); g.position.set(p.x, base, p.z); g.name = 'Pin' + s.n;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.034, 8), mat(INK)); stem.position.y = 0.017; g.add(stem);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.004, 32), mat('#FFFFFF')); head.position.y = 0.036; g.add(head);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.0088, 40), new THREE.MeshStandardMaterial({ map: canvasTex(128, 128, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 128, 128); c.fillStyle = INK; c.font = `64px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(s.n), 64, 68); }), roughness: 0.8 }));
    face.rotation.x = -Math.PI / 2; face.position.y = 0.0381; g.add(face);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.009, 0.0009, 8, 40), mat(INK)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.038; g.add(ring);
    const name = (s.title || s.name);
    const fw = Math.max(0.05, 0.0052 * name.length + 0.016);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(fw, 0.016), new THREE.MeshStandardMaterial({ map: canvasTex(Math.round(fw * 6000), 96, (c, w, h) => { c.fillStyle = PAPER; c.fillRect(0, 0, w, h); c.fillStyle = INK; c.font = `52px ${FONT}`; c.textBaseline = 'middle'; c.fillText(name, 24, 52); }), roughness: 0.9, side: THREE.DoubleSide }));
    flag.position.set(0.009 + fw / 2 + 0.003, 0.036, 0); g.add(flag);
    root.add(g); pins[s.n] = { group: g, pos: new THREE.Vector3(p.x, base + 0.036, p.z), stop: s };
  }

  // a printed title along the bottom edge
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.03), new THREE.MeshStandardMaterial({ map: canvasTex(1200, 120, (c, w, h) => { c.fillStyle = '#EFEAE0'; c.fillRect(0, 0, w, h); c.fillStyle = INK; c.font = `64px ${FONT}`; c.textBaseline = 'middle'; c.fillText('Open Edition', 0, 62); c.fillStyle = '#6F6B66'; c.font = `40px ${FONT}`; c.fillText('Miami Art Week · Dec 4–7, 2026', 420, 64); }), roughness: 0.9 }));
  label.rotation.x = -Math.PI / 2; label.position.set(-W / 2 + 0.17, T + 0.001, D / 2 - 0.026); root.add(label);
  return { root, pins, size: [W, D] };
}

// ---------- the bar ----------
function lathe(profile, segs = 64) { return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segs); }
const glassMat = () => new THREE.MeshPhysicalMaterial({ color: '#FFFFFF', roughness: 0.06, metalness: 0, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
const liquid = (color, o = 0.92) => new THREE.MeshStandardMaterial({ color, roughness: 0.25, transparent: o < 1, opacity: o });

const GLASSES = {
  wine: { glass: [[0.035, 0], [0.035, 0.002], [0.004, 0.004], [0.003, 0.08], [0.02, 0.09], [0.043, 0.12], [0.044, 0.15], [0.038, 0.185], [0.0375, 0.186]], fill: [[0.0001, 0.09], [0.02, 0.091], [0.042, 0.12], [0.0425, 0.15], [0.0001, 0.15]], top: 0.15, r: 0.042 },
  highball: { glass: [[0.0001, 0], [0.031, 0], [0.033, 0.004], [0.033, 0.14], [0.0325, 0.141]], fill: [[0.0001, 0.006], [0.0305, 0.006], [0.0305, 0.118], [0.0001, 0.118]], top: 0.118, r: 0.0305 },
  coupe: { glass: [[0.032, 0], [0.032, 0.002], [0.004, 0.004], [0.003, 0.09], [0.02, 0.095], [0.045, 0.11], [0.056, 0.13], [0.0555, 0.131]], fill: [[0.0001, 0.096], [0.02, 0.097], [0.043, 0.11], [0.05, 0.122], [0.0001, 0.122]], top: 0.122, r: 0.05 },
  martini: { glass: [[0.032, 0], [0.032, 0.002], [0.004, 0.004], [0.003, 0.08], [0.06, 0.14], [0.0595, 0.141]], fill: [[0.0001, 0.082], [0.05, 0.13], [0.0001, 0.13]], top: 0.13, r: 0.05 },
  rocks: { glass: [[0.0001, 0], [0.038, 0], [0.04, 0.006], [0.04, 0.09], [0.0395, 0.091]], fill: [[0.0001, 0.008], [0.0375, 0.008], [0.0375, 0.07], [0.0001, 0.07]], top: 0.07, r: 0.0375 }
};
const STYLE = {
  'artists-proof': { g: 'wine', liq: '#F08A3C', o: 0.88, ice: 3, garnish: 'orange' },
  'signed-and-numbered': { g: 'highball', liq: '#F6C9BC', o: 0.8, ice: 4, rim: '#FFFFFF', garnish: 'grapefruit' },
  'golden-ratio': { g: 'coupe', liq: '#F4A93A', o: 0.95, rim: '#B8432B' },
  'private-view': { g: 'martini', liq: '#2E1D12', o: 0.97, foam: '#C9A27C', beans: true },
  'unframed': { g: 'rocks', liq: '#B8325A', o: 0.85, ice: 2, garnish: 'mint' }
};

export function buildBar(drinks) {
  const root = new THREE.Group(); root.name = 'Bar';
  const gap = 0.13, x0 = -gap * (drinks.length - 1) / 2;
  const glasses = [];
  drinks.forEach((d, k) => {
    const st = STYLE[d.id] || STYLE['unframed'], G = GLASSES[st.g];
    const g = new THREE.Group(); g.position.x = x0 + k * gap; g.name = d.name;
    g.add(new THREE.Mesh(lathe(G.glass), glassMat()));
    g.add(new THREE.Mesh(lathe(G.fill), liquid(st.liq, st.o)));
    if (st.foam) { const f = new THREE.Mesh(new THREE.CylinderGeometry(G.r - 0.001, G.r - 0.004, 0.004, 48), liquid(st.foam, 1)); f.position.y = G.top; g.add(f); }
    if (st.beans) for (let b = 0; b < 3; b++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 16, 12), mat('#3A2416', { roughness: 0.5 })); s.scale.set(1, 0.55, 0.75); s.position.set(-0.009 + b * 0.009, G.top + 0.0035, (b - 1) * 0.003); g.add(s); }
    if (st.rim) { const r = new THREE.Mesh(new THREE.TorusGeometry(G.glass[G.glass.length - 1][0], 0.0022, 8, 64), mat(st.rim, { roughness: 1 })); r.rotation.x = Math.PI / 2; r.position.y = G.glass[G.glass.length - 1][1] - 0.002; g.add(r); }
    for (let c = 0; c < (st.ice || 0); c++) { const ic = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.018), new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.1, transparent: true, opacity: 0.35 })); ic.position.set(Math.cos(c * 2.1) * G.r * 0.45, G.top - 0.012 - (c % 2) * 0.02, Math.sin(c * 2.1) * G.r * 0.45); ic.rotation.set(c, c * 0.7, 0.3); g.add(ic); }
    if (st.garnish === 'orange' || st.garnish === 'grapefruit') { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.004, 40), mat(st.garnish === 'orange' ? '#F29A2E' : '#F08C7A', { roughness: 0.6 })); w.rotation.z = Math.PI / 2; w.rotation.y = 0.5; w.position.set(G.r * 0.4, G.top - 0.01, 0); g.add(w); }
    if (st.garnish === 'mint') for (let l = 0; l < 4; l++) { const lf = new THREE.Mesh(new THREE.SphereGeometry(0.008, 12, 8), mat('#3E8E4A', { roughness: 0.7 })); lf.scale.set(1, 0.35, 0.6); lf.position.set(Math.cos(l * 1.6) * 0.008, G.top + 0.006 + l * 0.002, Math.sin(l * 1.6) * 0.008); lf.rotation.y = l; g.add(lf); }
    // a folded paper card in front of each glass
    const card = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.05), new THREE.MeshStandardMaterial({ map: canvasTex(800, 400, (c, w, h) => { c.fillStyle = PAPER; c.fillRect(0, 0, w, h); c.fillStyle = '#6F6B66'; c.font = `34px ${FONT}`; c.fillText('NO. ' + d.no, 40, 70); c.fillStyle = INK; c.font = `${d.name.length > 14 ? 62 : 74}px ${FONT}`; c.fillText(d.name, 40, 175); c.fillStyle = '#4A4743'; c.font = `34px ${FONT}`; c.fillText(d.what.length > 34 ? d.what.slice(0, 33) + '…' : d.what, 40, 250); c.fillStyle = '#6F6B66'; c.fillText(d.note, 40, 320); }), roughness: 0.9, side: THREE.DoubleSide }));
    card.position.set(0, 0.022, 0.085); card.rotation.x = -0.32; g.add(card);
    root.add(g); glasses.push({ group: g, drink: d });
  });
  // a thin bar mat under the row
  const matt = new THREE.Mesh(new THREE.BoxGeometry(gap * drinks.length + 0.04, 0.003, 0.26), mat('#2A2826', { roughness: 0.9 })); matt.position.set(0, 0.0015, 0.03); root.add(matt);
  glasses.forEach(o => { o.group.position.y = 0.003; });
  return { root, glasses };
}
