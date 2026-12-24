import { unpack } from './salon.js';
// Talkie-walkie : on capte seulement tant que le bouton est tenu, et on entend les autres même en parlant.
export class Talk {
  static mic = null; // micro choisi dans le Menu ; débranché, le téléphone en prend un autre
  constructor(ctx, send) { this.ctx = ctx; this.send = send; this.next = new Map(); this.calm = new Map(); this.turn = 0; }
  async start() {
    this.held = true;
    const turn = ++this.turn, over = () => !this.held || turn !== this.turn; // plusieurs appuis rapides
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(Talk.mic && { deviceId: { ideal: Talk.mic } }) } });
    const cut = () => { stream.getTracks().forEach(t => t.stop()); return false; };
    if (over()) return cut(); // relâché pendant la demande d'autorisation
    this.stream = stream;
    await (this.ctx.mic ??= this.ctx.audioWorklet.addModule('mic.js').catch(e => { this.ctx.mic = null; cut(); throw e; })); // raté : on réessaiera au prochain appui
    if (over()) return cut();
    this.src = this.ctx.createMediaStreamSource(stream);
    this.node = new AudioWorkletNode(this.ctx, 'mic', { numberOfOutputs: 0 });
    this.node.port.onmessage = e => { this.at = performance.now(); this.got = true; if (this.held) this.send(e.data); };
    const low = this.ctx.createBiquadFilter(); low.type = 'highpass'; low.frequency.value = 180; // moins de vent et de moteur chez les autres
    this.src.connect(low).connect(this.node); this.at = performance.now();
    return true;
  }
  // Après un appel, le téléphone peut garder le micro fermé sans rien dire : piste finie, muette, ou plus aucun son depuis 2 s.
  get dead() { return !!this.node && (performance.now() - this.at > 2000 || this.stream.getTracks().some(t => t.readyState !== 'live' || t.muted)); }
  stop() {
    this.held = false;
    this.src?.disconnect(); this.node?.disconnect();
    this.stream?.getTracks().forEach(t => t.stop());
    this.src = this.node = this.stream = null;
  }
  duck(on) { this.vol?.gain.setTargetAtTime(on ? .3 : 1, this.ctx.currentTime, .08); }
  // Salon : rattrape le retard en sautant des paquets au milieu d'un silence. Le premier paquet calme passe toujours,
  // comme celui où la voix monte à la fin : c'est peut-être le début d'un mot.
  late(who, f) {
    let peak = 0, end = 0; const c = this.calm.get(who) ?? { top: 0, was: false };
    for (let i = 0; i < f.length; i += 160) { let e = 0; for (let j = i; j < i + 160 && j < f.length; j++) e += f[j] ** 2; const l = Math.sqrt(e / 160); peak = Math.max(peak, l); if (i >= f.length - 480) end = Math.max(end, l); }
    c.top = Math.max(peak, c.top * .98); this.calm.set(who, c);
    const quiet = peak < c.top * .1 && end < c.top * .05, wait = (this.next.get(who) ?? 0) - this.ctx.currentTime, go = quiet && c.was && wait > .16;
    c.was = quiet; return go;
  }
  // Chaque personne a sa propre file : deux voix se superposent au lieu de se mettre à la suite.
  play(data) {
    const b = new Uint8Array(data), who = b[0], light = who >= 32 || b.length === 804, soft = light ? unpack(b.subarray(1)) : null, n = light ? soft?.length : b.length - 1; if (!n) return;
    const buf = this.ctx.createBuffer(1, n, 16000), f = buf.getChannelData(0);
    if (soft) f.set(soft); else for (let i = 0; i < n; i++) { const y = b[i + 1] / 127.5 - 1; f[i] = Math.sign(y) * (256 ** Math.abs(y) - 1) / 255; }
    if (who >= 32 && this.late(who, f)) return;
    if (!this.out) { // évite la saturation quand plusieurs voix s'additionnent
      this.out = this.ctx.createDynamicsCompressor(); this.out.threshold.value = -12;
      this.vol = this.ctx.createGain(); this.out.connect(this.vol).connect(this.ctx.destination);
    }
    const s = this.ctx.createBufferSource(), now = this.ctx.currentTime;
    let at = this.next.get(who) ?? 0;
    if (at < now) at = now + .15; // petite réserve contre les à-coups du réseau
    if (at > now + .9) return; // trop de retard accumulé : on saute, sinon la conversation se décale
    s.buffer = buf; s.connect(this.out); s.start(at); this.next.set(who, at + buf.duration);
  }
}
