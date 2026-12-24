// QR code dessiné sur le téléphone : rien ne part sur internet.
export async function qr(text, label) {
  const { default: make } = await import('./vendor/qrcode.mjs'), q = make(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
  return `<svg viewBox="0 0 ${n + 8} ${n + 8}" role="img" aria-label="${label}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n + 8}v${n + 8}H0z"/><path fill="#0c0a12" d="${d}"/></svg>`;
}
