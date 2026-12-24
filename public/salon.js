// Salon vocal : micro ouvert, sans bouton à tenir. Le son ne part que lorsqu'on parle, à 4 bits par point (IMA ADPCM) :
// moitié moins de données que le talkie, et chaque paquet se lit seul, même si le précédent s'est perdu.
const STEP = Int16Array.from({ length: 89 }, (_, i) => Math.min(32767, Math.floor(7 * 1.1 ** i)));
const MOVE = [-1, -1, -1, -1, 2, 4, 6, 8];
const mulaw = Float32Array.from({ length: 256 }, (_, b) => { const y = b / 127.5 - 1; return Math.sign(y) * (256 ** Math.abs(y) - 1) / 255; });
export const open = b => Float32Array.from(b, v => mulaw[v]);
export const shut = f => Uint8Array.from(f, x => Math.round((Math.sign(x) * Math.log1p(255 * Math.abs(x)) / Math.log(256) + 1) * 127.5)); // l'inverse, pour les anciennes pages
const lim = v => Math.max(-32768, Math.min(32767, v));
function next(s, code) {
  const step = STEP[s.i]; let d = step >> 3; if (code & 4) d += step; if (code & 2) d += step >> 1; if (code & 1) d += step >> 2;
  s.v = lim(s.v + (code & 8 ? -d : d)); s.i = Math.max(0, Math.min(88, s.i + MOVE[code & 7]));
}
export function pack(f, start = 0) {
  const out = new Uint8Array(3 + Math.ceil(f.length / 2)), s = { v: lim(Math.round(f[0] * 32767)), i: start };
  new DataView(out.buffer).setInt16(0, s.v); out[2] = s.i;
  f.forEach((x, n) => {
    let d = Math.round(x * 32767) - s.v, code = 0, step = STEP[s.i]; if (d < 0) { code = 8; d = -d; }
    for (const bit of [4, 2, 1]) { if (d >= step) { code |= bit; d -= step; } step >>= 1; }
    next(s, code); out[3 + (n >> 1)] |= n & 1 ? code : code << 4;
  });
  return { bytes: out, i: s.i };
}
export function unpack(b) {
  if (b.length < 4 || b[2] > 88) return null;
  const s = { v: new DataView(b.buffer, b.byteOffset).getInt16(0), i: b[2] }, f = new Float32Array((b.length - 3) * 2);
  for (let n = 0; n < f.length; n++) { const x = b[3 + (n >> 1)]; next(s, n & 1 ? x & 15 : x >> 4); f[n] = s.v / 32768; }
  return f;
}
// Laisse passer la voix et retient le bruit de fond. Le niveau se mesure au-dessus de 300 Hz (vent, moteur et basses sont en dessous)
// et se compare au moment le plus calme des 3 dernières secondes : une voix a des creux, la route et la radio presque pas.
// Paquets de 0,1 s ; on garde les deux d'avant (début du mot) et 0,6 s après (fin de phrase).
const LOW = 1 - Math.exp(-2 * Math.PI * 300 / 16000);
export class Gate {
  constructor() { this.last = []; this.left = 0; this.back = []; this.i = this.a = this.b = 0; }
  // heard : un ami parle dans le haut-parleur, on exige une voix plus nette pour ne pas renvoyer son écho.
  // gps : l'application parle ; une porte fermée le reste, mais celui qui parlait déjà n'est pas coupé.
  push(f, heard = false, gps = false) {
    let e = 0; for (const x of f) { this.a += LOW * (x - this.a); const y = x - this.a; this.b += LOW * (y - this.b); e += (y - this.b) ** 2; }
    const level = Math.sqrt(e / f.length), was = this.left > 0, near = heard || gps; this.last = [...this.last, level].slice(-30);
    if (level > Math.max(near ? .015 : .006, Math.min(...this.last) * (near ? 5.2 : 3.4)) && (was || !gps)) this.left = 7; else if (this.left) this.left--;
    if (!this.left) { this.back = gps ? [] : [...this.back, f].slice(-2); return []; }
    const list = was ? [f] : [...this.back, f]; this.back = [];
    return list.map(x => { const p = pack(x, this.i); this.i = p.i; return p.bytes; });
  }
}
