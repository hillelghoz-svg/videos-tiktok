// Script classique : sur un navigateur trop ancien, app.js ne démarre pas et ne peut rien dire.
if (!([].at && Object.hasOwn && window.AbortSignal && AbortSignal.timeout && CSS.supports('color', 'color-mix(in srgb,red,blue)') && CSS.supports('selector(:has(a))'))) {
  document.getElementById('err').textContent = window.RallypoteNatif ? 'Il manque une mise à jour : dans le Play Store, cherche « Android System WebView », mets-le à jour, puis rouvre Rallypote.' : 'Ton navigateur est trop ancien pour Rallypote. Mets-le à jour, puis rouvre la page.';
}
