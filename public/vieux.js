// Script classique : sur un navigateur trop ancien, app.js ne démarre pas et ne peut rien dire.
if (!([].at && Object.hasOwn)) {
  document.getElementById('err').textContent = 'Ton navigateur est trop ancien pour Rallypote. Mets-le à jour, puis rouvre la page.';
}
