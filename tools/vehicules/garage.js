// Deux rendus par vue : A, la voiture en peinture noire avec tous ses reflets ; D, la seule lumière reçue par la peinture blanche.
// L'application dessine A puis ajoute D teinté : la couleur change, les reflets restent blancs.
const PACK = '20f9af', M = {
 quartier: { f: PACK, node: 'Hatchback_Body', hue: [55, 32], len: 4.05 }, ricochet: { f: PACK, turn: 107, node: 'Coupe_Body', hue: [226, 34], len: 4.5 },
 patron: { f: PACK, node: 'Sedan_Body', hue: [52, 22], len: 4.75 }, large: { f: PACK, node: 'Wagon_Body', hue: [188, 26], len: 4.75 },
 van: { f: PACK, node: 'minivan_body', hue: [358, 24], gain: 2.4, len: 4.85 }, colosse: { f: PACK, node: 'SUV_Body', dark: 1, len: 4.95 },
 furie: { f: PACK, node: 'Sport_body', hue: [0, 24], len: 4.55 },
 epingle: { f: 'd78bdfc3', paint: /^(body|body_secondary)$/, len: 4.0, az: 270 },
 tonnerre: { f: '641efc88', paint: /^Material$/, len: 4.9, az: 0 }, moto: { f: '38404e', hue: [188, 30], all: 1, len: 2.35, az: 0 }, scoot: { f: '7ca014', tri: 1, len: 1.75, az: 0 },
 eclair: { f: '090898c4', paint: /^carpaint/, len: 4.5, az: 0 }, minuit: { f: '9363e931', paint: /^body_color/, len: 4.55, az: 0 }, meteore: { f: 'f17b9d37', paint: /^body_color/, len: 4.7, az: 0 },
 // Deuxième série. `tex` : matières dont on repeint la teinte `hue` ; `pale` : on repeint les parties claires ; `sat` : couleur à partir de cette saturation ; `hide` : matières retirées.
 puce: { f: PACK, node: 'Compact_Body', hue: [55, 40], len: 3.3 }, trott: { f: '27346d35', tex: /./, hue: [4, 26], two: 1, len: 1.35, az: 90 }, pickup: { f: PACK, node: 'Pickup_Body', hue: [55, 40], len: 5.2 },
 comete: { f: '0b4ca2a1', paint: /^body_color/, len: 4.6, az: 0 }, ombre: { f: '646a3a31', paint: /^body_color/, len: 5.1, az: 180 }, galet: { f: 'af71d64a', paint: /^Material\.?003/, len: 4.1, az: 0 }, fleche: { f: '58f9d30f', paint: /^body_color/, len: 4.9, az: 0 },
 scarabee: { f: '1eee26c0', tex: /Exterior/, hue: [36, 24], len: 4.8, az: 180 }, grandprix: { f: '9d1d8218', tex: /^(Body|Hood)/, hue: [220, 30], gain: 1.5, len: 4.4, az: 180 }, dandy: { f: '780c75b7', tex: /./, hue: [120, 60], sat: .06, len: 4.6, az: 90 },
 cigale: { f: '135b16b4', tex: /PAINT/, hue: [356, 26], gain: 1.6, hide: /SHADOW/, len: 3.7, az: 270 }, golfette: { f: '5c3f4d1c', paint: /^body/, len: 2.9, az: 270 }, mastodonte: { f: '70a16d11', tex: /^Body/, hue: [0, 24], len: 3.9, az: 0 },
 mirage: { f: '703eba5d', tex: /./, hue: [356, 26], gain: 2.2, len: 4.7, az: 270 }, reacteur: { f: '8f8c913b', tex: /GVDE|^material$/, hue: [10, 22], len: 4.9, az: 90 }, sentinelle: { f: '34f1a773', tex: /MatMain/, hue: [155, 35], gain: 2, sat: .1, len: 4.3, az: 0 },
 orbite: { f: 'e93e415d', tex: /Auto/, pale: 1, len: 4.5, az: 90 },
 spectre: { f: '0d0aee26', paint: /PRINCIPAL/, two: 1, len: 2.3, az: 0 }, rafale: { f: '57b48aa4', paint: /^Main/, hide: /^Standard/, two: 1, len: 2.2, az: 0 }, veterane: { f: '4b76c94d', tex: /Pintura/, hue: [356, 28], gain: 2, two: 1, len: 2.2, az: 270 },
};
window.M = M; let cfg, front = 0, sets = [], sunL, hemi, wheels;
function split(mat, c) { // carte de la peinture (blanche) et carte du reste (peinture en noir)
  const im = mat.map.image, k = document.createElement('canvas'), W = k.width = im.width, H = k.height = im.height, x = k.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, W, H), p = d.data, q = new Uint8ClampedArray(p.length);
  for (let i = 0; i < p.length; i += 4) { const R = p[i], G = p[i + 1], B = p[i + 2], X = Math.max(R, G, B), D = X - Math.min(R, G, B); let on = 0, v = 0;
    if (c.dark) { const px = (i / 4) % W / W, py = Math.floor(i / 4 / W) / H; on = X > 7 && X < 60 && !(py < .27 && px < .5 && X > 45) ? 1 : 0; v = on ? 235 : 0; }
    else if (c.pale) { on = X > 90 && D / X < .22 ? 1 : 0; v = on * Math.min(250, X); }
    else if (D >= (c.sat ? 5 : 14) && D / X > (c.sat ?? .16)) { let h = X === R ? ((G - B) / D + 6) % 6 : X === G ? (B - R) / D + 2 : (R - G) / D + 4; h *= 60; if (Math.abs((h - c.hue[0] + 540) % 360 - 180) < c.hue[1]) { on = Math.min(1, D / X * (c.sat ? 6 : 1.6)); v = Math.min(250, 90 + X * (c.gain ?? 1) * .75); } }
    q[i] = q[i + 1] = q[i + 2] = v * on; q[i + 3] = 255; p[i] = R * (1 - on); p[i + 1] = G * (1 - on); p[i + 2] = B * (1 - on); }
  x.putImageData(d, 0, 0); const tex = cv => { const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.flipY = mat.map.flipY; t.wrapS = mat.map.wrapS; t.wrapT = mat.map.wrapT; t.anisotropy = 8; return t; };
  const k2 = document.createElement('canvas'); k2.width = W; k2.height = H; k2.getContext('2d').putImageData(new ImageData(q, W, H), 0, 0); return [tex(k), tex(k2)];
}
window.setup = async n => {
  cfg = M[n]; await load('/glb/' + cfg.f + '.glb'); s.traverse(o => { if (o.isDirectionalLight) sunL = o; }); r.outputColorSpace = T.SRGBColorSpace;
  if (cfg.node) { const [, d] = iso(cfg.node); front = Math.atan2(-d[2], d[0]) + (cfg.turn ?? 0) * Math.PI / 180; } else front = (cfg.az ?? 0) * Math.PI / 180;
  hemi = new T.HemisphereLight(0xffffff, 0x8a8a9a, 0); s.add(hemi); sets = []; const seen = new Map(), black = new T.MeshBasicMaterial({ color: 0 });
  if (cfg.tri) scoot(coat0);
  g.traverse(o => { if (o.isMesh && cfg.hide?.test(o.material.name)) o.visible = false; if (!o.isMesh || !o.visible || o.userData.pair) return; const m = o.material; if (!seen.has(m)) seen.set(m, make(m)); const [a, d] = seen.get(m); sets.push([o, a, d]); });
  function make(m) {
    const paint = cfg.paint ? cfg.paint.test(m.name) : cfg.tex ? !!m.map && cfg.tex.test(m.name) : cfg.all ? !!m.map : /^Body/.test(m.name), coat = map => new T.MeshPhysicalMaterial({ color: map ? 0xffffff : 0x010102, map: map ?? null, roughness: .38, envMap: env0, envMapIntensity: .5, metalness: 0, clearcoat: 1, clearcoatRoughness: .04, side: m.side });
    if (paint && cfg.paint) return [coat(), new T.MeshLambertMaterial({ color: 0xffffff, side: m.side })];
    if (paint) { const [rest, only] = split(m, cfg); return [coat(rest), new T.MeshLambertMaterial({ map: only, side: m.side })]; }
    let a = m.clone(); if (/glass|cover|Material\.003/i.test(m.name) || m.transparent) { const red = m.color.r > m.color.g + .3; a = new T.MeshPhysicalMaterial({ color: red ? 0x5a0008 : 0x07090e, roughness: .34, metalness: 0, envMap: env0, envMapIntensity: .35, side: m.side }); }
    const bl = new T.MeshBasicMaterial({ color: 0, side: m.side }); return [a, bl];
  }
  s.environmentIntensity = 1; const b = visBox(), z = b.getSize(new T.Vector3()); const L = Math.max(z.x, z.z); window.unit = L / cfg.len; return [cfg.len, z.toArray().map(v => +(v / unit).toFixed(2)), sets.length];
};
// px : largeur ; span : mètres vus en largeur ; el : hauteur de la caméra ; sol : place du sol dans l'image (0 en haut, 1 en bas)
// Le scooter n'a pas de matière « peinture » : on trie ses triangles (pneus, selle, poignées, le reste est peint).
const coat0 = () => new T.MeshPhysicalMaterial({ vertexColors: true, roughness: .38, envMap: env0, envMapIntensity: .5, clearcoat: 1, clearcoatRoughness: .04 });
function scoot(coat) {
  const add = []; g.traverse(m => { if (!m.isMesh) return; const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); geo.applyMatrix4(m.matrixWorld); const P = geo.attributes.position, A = new Float32Array(P.count * 3), D = new Float32Array(P.count * 3);
    for (let k = 0; k < P.count; k += 3) { let x = 0, y = 0, z = 0; for (let j = 0; j < 3; j++) { x += P.getX(k + j) / 3; y += P.getY(k + j) / 3; z += P.getZ(k + j) / 3; }
      const fw = Math.hypot(y + 1.9, z - 3.4), rw = Math.hypot(y + 1.95, z + 3); let on = 1, v = .01; if (Math.abs(x - 7) < .42 && (fw > .72 && fw < 1.3 || rw > .72 && rw < 1.3) && y < -1 || SEAT(x, y, z) || Math.abs(x - 7) > 1.35 && y > 1.2 && z > 1) { on = 0; v = .03; }
      for (let j = 0; j < 9; j++) { A[k * 3 + j] = v; D[k * 3 + j] = on; } }
    const ga = geo, gd = geo.clone(); ga.setAttribute('color', new T.BufferAttribute(A, 3)); gd.setAttribute('color', new T.BufferAttribute(D, 3)); m.visible = false;
    const a = new T.Mesh(ga, coat()), d = new T.Mesh(gd, new T.MeshLambertMaterial({ vertexColors: true })); a.userData.pair = 'A'; d.userData.pair = 'D'; add.push(a, d); });
  add.forEach(o => g.add(o)); g.updateMatrixWorld(true); window.pairs = add;
}
window.view = (w, h, span, th, el, sol, pass) => {
  const D = pass === 'D'; for (const [o, a, d] of sets) o.material = D ? d : a; for (const o of cfg.tri ? pairs : []) o.visible = o.userData.pair === (D ? 'D' : 'A'); s.environment = D ? null : env0; hemi.intensity = D ? 2.2 : 0; sunL.intensity = D ? 2.4 : 1.6; r.toneMapping = D ? T.NoToneMapping : T.NeutralToneMapping; r.toneMappingExposure = 1; r.setClearColor(0, 0); r.setSize(w * 2, h * 2);
  const b = visBox(), c = b.getCenter(new T.Vector3()); c.y = b.min.y; const a = front - Math.PI + th * Math.PI / 180, e = el * Math.PI / 180, sp = span * unit, H = sp * h / w, Q = 60 * unit, m = new T.OrthographicCamera(-sp / 2, sp / 2, H * sol, -H * (1 - sol), .01, 300 * unit);
  m.position.set(c.x + Math.sin(a) * Math.cos(e) * Q, c.y + Math.sin(e) * Q, c.z + Math.cos(a) * Math.cos(e) * Q); if (el > 89) m.up.set(-Math.sin(a), 0, -Math.cos(a)); m.lookAt(c);
  sunL.position.set(c.x + Math.sin(a - .9) * 8 * unit, c.y + 12 * unit, c.z + Math.cos(a - .9) * 8 * unit); sunL.target.position.copy(c); if (!sunL.target.parent) s.add(sunL.target); sunL.target.updateMatrixWorld(); r.render(s, m);
  if (!D) return r.domElement.toDataURL(); const k = document.createElement('canvas'); k.width = w * 2; k.height = h * 2; const x = k.getContext('2d'); x.drawImage(r.domElement, 0, 0); const d = x.getImageData(0, 0, k.width, k.height), p = d.data; for (let i = 0; i < p.length; i += 4) { p[i + 3] = Math.max(p[i], p[i + 1], p[i + 2]) * p[i + 3] / 255; p[i] = p[i + 1] = p[i + 2] = 255; } x.putImageData(d, 0, 0); return k.toDataURL();
};
