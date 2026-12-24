import { unpack } from './salon.js';
// Talkie-walkie : on capte seulement tant que le bouton est tenu, et on entend les autres même en parlant.
export class Talk {
  constructor(ctx, send) { this.ctx = ctx; this.send = send; this.next = new Map(); this.turn = 0; }
  async start() {
    this.held = true;
    const turn = ++this.turn, over = () => !this.held || turn !== this.turn; // plusieurs appuis rapides
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    const cut = () => { stream.getTracks().forEach(t => t.stop()); return false; };
    if (over()) return cut(); // relâché pendant la demande d'autorisation
    this.stream = stream;
    await (this.ctx.mic ??= this.ctx.audioWorklet.addModule('mic.js'));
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
  // Chaque personne a sa propre file : deux voix se superposent au lieu de se mettre à la suite.
  play(data) {
    const b = new Uint8Array(data), who = b[0], light = who >= 32 || b.length === 804, soft = light ? unpack(b.subarray(1)) : null, n = light ? soft?.length : b.length - 1; if (!n) return;
    const buf = this.ctx.createBuffer(1, n, 16000), f = buf.getChannelData(0);
    if (soft) f.set(soft); else for (let i = 0; i < n; i++) { const y = b[i + 1] / 127.5 - 1; f[i] = Math.sign(y) * (256 ** Math.abs(y) - 1) / 255; }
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
