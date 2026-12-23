// Talkie-walkie : on capte seulement tant que le bouton est tenu.
export class Talk {
  constructor(ctx, send) { this.ctx = ctx; this.send = send; this.next = 0; }
  async start() {
    this.held = true;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    this.stream = stream;
    if (!this.held) return this.stop(); // relâché pendant la demande d'autorisation
    await (this.ctx.mic ??= this.ctx.audioWorklet.addModule('mic.js'));
    if (!this.held) return this.stop();
    this.src = this.ctx.createMediaStreamSource(stream);
    this.node = new AudioWorkletNode(this.ctx, 'mic', { numberOfOutputs: 0 });
    this.node.port.onmessage = e => this.held && this.send(e.data);
    this.src.connect(this.node);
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
    s.start(this.next); this.next += buf.duration;
  }
}
