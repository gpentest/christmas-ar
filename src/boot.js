// Script classique, indépendant des modules : il peut afficher un message même si three.js ou MediaPipe ne se chargent pas.
(function () {
  const $ = id => document.getElementById(id);
  window.showMessage = function (title, text, actions) {
    const d = $('message'); $('msg-title').textContent = title; $('msg-text').textContent = text; const box = $('msg-actions'); box.textContent = '';
    (actions || [{ label: 'Recharger la page', primary: true, run: () => location.reload() }]).forEach(a => { const b = document.createElement('button'); b.className = 'btn' + (a.primary ? ' primary' : ''); b.textContent = a.label; b.onclick = () => { d.close(); a.run && a.run(); }; box.append(b); });
    if (!d.open) d.showModal();
  };
  window.appStarted = false;
  const fail = () => { if (!window.appStarted) window.showMessage('Chargement impossible', "L'application n'a pas pu démarrer. Vérifiez que le serveur local tourne toujours et que la page est ouverte en http://localhost:8000, puis rechargez."); };
  addEventListener('error', e => { if (e.target && e.target.tagName === 'SCRIPT') fail(); }, true);
  setTimeout(fail, 45000);
})();
