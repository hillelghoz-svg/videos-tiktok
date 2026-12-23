// Talkie-walkie : on capte seulement tant que le bouton est tenu.
export class Talk {
  constructor(ctx, send) { this.ctx = ctx; this.send = send; this.next = 0; this.turn = 0; }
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
    this.node.port.onmessage = e => this.held && this.send(e.data);
    this.src.connect(this.node);
    return true;
  }
  stop() {
    this.held = false;
    this.src?.disconnect(); this.node?.disconnect();
    this.stream?.getTracks().forEach(t => t.stop());
    this.src = this.node = this.stream = null;
  }
  play(data) {
    const b = new Uint8Array(data), buf = this.ctx.createBuffer(1, b.length, 16000), f = buf.getChannelData(0);
    for (let i = 0; i < b.length; i++) { const y = b[i] / 127.5 - 1; f[i] = Math.sign(y) * (256 ** Math.abs(y) - 1) / 255; }
    const s = this.ctx.createBufferSource(), now = this.ctx.currentTime;
    s.buffer = buf; s.connect(this.ctx.destination);
    if (this.next < now) this.next = now + .15; // petite réserve contre les à-coups du réseau
    if (this.next > now + 1.5) return; // trop de retard accumulé : on saute
    s.start(this.next); this.next += buf.duration;
  }
}
