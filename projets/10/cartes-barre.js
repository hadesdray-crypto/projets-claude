// Barre commune à toutes les cartes : on passe de l'une à l'autre sans jamais les chercher.
// Dans les pages à part (plan, environs, vue 3D) : <nav id="cartes-barre" data-ici="…"></nav> ; dans l'appli : window.CartesBarre(ici).
(function () {
  'use strict';
  const dansAppli = !!document.getElementById('ecran');
  let base = ''; // appli d'où l'on vient : campeurs ou personnel
  if (!dansAppli) { let a = 'index.html'; try { if (sessionStorage.getItem('camping10_appli') === 'p') a = 'personnel.html'; } catch (e) { /* rien */ } base = (/\/8\//.test(location.pathname) ? '../10/' : '') + a; }
  const prof = /\/8\//.test(location.pathname) ? '../10/' : '';
  const L = [['toutes', 'Toutes les cartes', base + '#cartes'], ['camping', 'Le camping', prof + 'plan.html'], ['plage', 'Aller à la plage', base + '#cartes/plage'], ['autour', 'Autour, 1 h', prof + 'carte-environs.html'], ['maree', 'Marée et vent', base + '#cartes/maree'], ['3d', 'Vue 3D', prof ? 'index.html' : '../8/index.html']];
  window.CartesBase = base;
  window.CartesBarre = (ici) => `<nav class="cartes-barre" aria-label="Les cartes">${L.map(([k, t, h]) => `<a href="${h}"${k === ici ? ' class="actif" aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`;
  const st = document.createElement('style');
  st.textContent = '.cartes-barre{display:flex;gap:6px;overflow-x:auto;padding:4px 10px 6px;background:#fff;scrollbar-width:none;flex:none;position:relative;z-index:3}.cartes-barre::-webkit-scrollbar{display:none}.cartes-barre a{flex:none;min-height:44px;padding:0 15px;border-radius:999px;background:#e8eff8;color:#17407e;font-weight:700;font-size:.95rem;text-decoration:none;display:inline-flex;align-items:center;white-space:nowrap}.cartes-barre a.actif{background:#f6a21a;color:#1b1b1b}main .cartes-barre{margin:0 -4px 12px;border-radius:14px;padding:6px 8px}';
  document.head.appendChild(st);
  window.CartesCentrer = (z) => { const n = (z || document).querySelector('.cartes-barre'), a = n && n.querySelector('.actif'); if (a) n.scrollLeft = Math.max(0, a.offsetLeft - n.clientWidth / 2 + a.offsetWidth / 2); };
  const z = document.getElementById('cartes-barre');
  if (z) { z.outerHTML = window.CartesBarre(z.dataset.ici); window.CartesCentrer(); }
})();
