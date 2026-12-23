// Micro -> 16 kHz mono, compressé en µ-law (1 octet par point), par paquets de 0,1 s.
// Ce format simple se lit sur tous les téléphones, contrairement aux formats des enregistreurs.
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.step = sampleRate / 16000; this.pos = 0; this.sum = 0; this.n = 0; this.out = new Uint8Array(1600); this.len = 0; }
  process([[input]]) {
    if (!input) return true;
    for (const v of input) {
      this.sum += v; this.n++; this.pos++;
      if (this.pos < this.step) continue;
      this.pos -= this.step;
      const x = Math.max(-1, Math.min(1, this.sum / this.n));
      this.sum = this.n = 0;
      this.out[this.len++] = Math.round((Math.sign(x) * Math.log1p(255 * Math.abs(x)) / Math.log(256) + 1) * 127.5);
      if (this.len === 1600) { this.port.postMessage(this.out.slice()); this.len = 0; }
    }
    return true;
  }
}
registerProcessor('mic', Mic);
