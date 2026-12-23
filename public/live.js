// Vrai groupe : positions GPS du téléphone, envoyées au serveur.
export class Live {
  constructor(on) { this.on = on; this.wait = 1000; }
  create(name) { this.hello = { t: 'create', name }; this.open(); this.locate(); }
  join(code, name, token) { this.hello = { t: 'join', code, name, token }; this.open(); this.locate(); }
  open() {
    const ws = this.ws = new WebSocket(new URL('live', location.href.replace(/^http/, 'ws')));
    ws.onopen = () => ws.send(JSON.stringify(this.hello));
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.t === 'in') {
        this.wait = 1000; this.id = m.id;
        this.hello = { t: 'join', code: m.code, name: this.hello.name, token: m.token };
        try { sessionStorage.setItem('groupe', JSON.stringify(this.hello)); } catch {}
        this.on.link(true);
        if (this.last) this.send(this.last);
      } else if (m.t === 'state') this.on.state({ ...m, me: this.id });
      else if (m.t === 'no') { this.stop(); this.on.refused(m.why); }
    };
    ws.onclose = e => {
      if (this.over) return;
      if (e.code === 4000) { this.stop(); return this.on.refused('elsewhere'); }
      this.on.link(false);
      this.timer = setTimeout(() => this.open(), this.wait);
      this.wait = Math.min(this.wait * 1.7, 15_000);
    };
  }
  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  locate() {
    this.geo = navigator.geolocation.watchPosition(p => {
      const c = p.coords, now = Date.now();
      this.on.gps(true);
      if (now - (this.sent ?? 0) < 900) return;
      this.sent = now;
      this.last = { t: 'pos', lat: c.latitude, lon: c.longitude, speed: c.speed ?? 0, heading: c.heading ?? null };
      if (this.id) this.send(this.last);
    }, e => this.on.gps(false, e.code === 1), { enableHighAccuracy: true, maximumAge: 1000, timeout: 20_000 });
    this.awake();
    this.vis = () => document.visibilityState === 'visible' && this.awake();
    document.addEventListener('visibilitychange', this.vis);
    // À l'arrêt le GPS peut se taire : on répète la dernière position pour rester « en ligne ».
    this.beat = setInterval(() => { if (this.last && this.id && Date.now() - this.sent > 8000 && document.visibilityState === 'visible') { this.sent = Date.now(); this.send(this.last); } }, 4000);
  }
  async awake() { try { this.lock = await navigator.wakeLock?.request('screen'); } catch {} }
  limit(m) { this.send({ t: 'limit', limit: m }); }
  leave() { this.send({ t: 'leave' }); this.stop(); }
  stop() {
    this.over = true;
    clearTimeout(this.timer); clearInterval(this.beat);
    navigator.geolocation.clearWatch(this.geo);
    document.removeEventListener('visibilitychange', this.vis);
    this.lock?.release?.().catch(() => {});
    try { sessionStorage.removeItem('groupe'); } catch {}
    this.ws?.close();
  }
}
