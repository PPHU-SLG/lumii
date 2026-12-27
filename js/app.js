/* LUMII : navigation, calculs de prix, réservation de démonstration et petites animations. */
(() => {
  const $ = id => document.getElementById(id);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }
  };

  /* ---------- Données ---------- */
  const PRICE = 7.5, PRIVATE = { 1: 50, 2: 95, 3: 135 }, CAPACITY = 9;
  const SEASON = [new Date(2026, 11, 1), new Date(2027, 3, 20)];
  const STATIONS = [
    { id: 'val-thorens', name: 'Val Thorens', dep: 'Savoie', alt: 2300, lat: 45.2999, lon: 6.5806 },
    { id: 'tignes', name: 'Tignes', dep: 'Savoie', alt: 2100, lat: 45.4667, lon: 6.9053 },
    { id: 'alpe-dhuez', name: "Alpe d'Huez", dep: 'Isère', alt: 1860, lat: 45.0909, lon: 6.07 },
    { id: 'les-deux-alpes', name: 'Les Deux Alpes', dep: 'Isère', alt: 1650, lat: 45.0092, lon: 6.1226 },
    { id: 'chamonix', name: 'Chamonix', dep: 'Haute-Savoie', alt: 1035, lat: 45.9237, lon: 6.8694 }
  ];
  const euro = v => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace('.', ',')) + ' €';
  const people = n => n > 1 ? `${n} personnes` : '1 personne';
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const parse = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
  const longDate = s => { const d = parse(s); return isNaN(d) ? String(s) : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); };
  const clock = m => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;

  /* ---------- Pages et adresses ---------- */
  const PAGES = ['reservation', 'mes-reservations'];
  const mains = { site: $('site'), reservation: $('reservation'), 'mes-reservations': $('mes-reservations') };
  let page = 'site';
  function route(first) {
    const h = location.hash.slice(1), next = PAGES.includes(h) ? h : 'site';
    const show = () => {
      for (const k in mains) mains[k].hidden = k !== next;
      page = next;
      $$('nav a').forEach(a => a.getAttribute('href') === '#' + h ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
      if (next === 'reservation') drawBook();
      if (next === 'mes-reservations') drawList();
      const target = next === 'site' && h ? $(h) : null;
      if (target) { if (target.tagName === 'DETAILS') target.open = true; target.scrollIntoView(); }
      else if (!first || next !== 'site') scrollTo(0, 0);
      layoutAll();
    };
    document.body.classList.remove('open'); burger.setAttribute('aria-expanded', 'false');
    if (next !== page && !first && !reduced && document.startViewTransition) document.startViewTransition(show); else show();
  }
  const burger = document.querySelector('.burger');
  burger.onclick = () => burger.setAttribute('aria-expanded', document.body.classList.toggle('open'));
  addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('open')) { burger.click(); burger.focus(); } });
  addEventListener('click', e => {
    document.documentElement.style.setProperty('--mx', e.clientX + 'px'); document.documentElement.style.setProperty('--my', e.clientY + 'px');
    const a = e.target.closest('a[href^="#"]'); if (!a) return;
    if (a.dataset.preset) { const [n, k, m] = a.dataset.preset.split(','); Object.assign(S, { n: +n, k: +k, mode: m, slot: null }); }
    if (a.getAttribute('href') === location.hash) { e.preventDefault(); route(); }
  }, true);
  addEventListener('hashchange', () => route());

  /* ---------- Prix ---------- */
  const price = (n, k, mode) => mode === 'prive' ? PRIVATE[k] : n * k * PRICE;
  const DUR = [[1, '20 min'], [2, '40 min'], [3, '1 heure']];
  const chips = (el, items, value, pick) => {
    el.innerHTML = items.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${v === value}">${l}</button>`).join('');
    $$('button', el).forEach((b, i) => b.onclick = () => { pick(items[i][0]); $$('button', el)[i]?.focus({ preventScroll: true }); });
  };
  const T = { n: 2, k: 1 };
  $('benches').innerHTML = [[5, 0], [4, 5]].map(([c, o]) => `<div class="bench">${Array.from({ length: c }, (_, i) =>
    `<button type="button" class="seat" data-n="${o + i + 1}" aria-label="${people(o + i + 1)}"><svg viewBox="0 0 64 84"><g><circle cx="32" cy="18" r="13"/><path d="M8 84V58c0-15 10-22 24-22s24 7 24 22v26z"/></g></svg></button>`).join('')}</div>`).join('');
  $$('.seat').forEach(b => b.onclick = () => { const n = +b.dataset.n; T.n = n === T.n && n > 1 ? n - 1 : n; drawPrices(); });
  let billShown = 0, billRaf = 0;
  function drawPrices() {
    const { n, k } = T, a = price(n, k), b = PRIVATE[k], priv = b <= a, total = Math.min(a, b);
    $$('.seat').forEach(s => s.setAttribute('aria-pressed', +s.dataset.n <= n));
    chips($('t-duree'), DUR, k, v => { T.k = v; drawPrices(); });
    $('bill-who').textContent = `${people(n)}, ${DUR[k - 1][1]}`;
    $('bill-why').textContent = priv
      ? `La cabine entière pour vous revient moins cher que ${n} places (${euro(a)}). Soit ${euro(Math.round(b / n * 100) / 100)} chacun.`
      : `${euro(k * PRICE)} par personne, cabine partagée. Pour l'avoir à vous seuls : ${euro(b)}.`;
    cancelAnimationFrame(billRaf);
    const from = billShown, t0 = performance.now();
    const step = t => {
      const q = reduced ? 1 : clamp((t - t0) / 450), v = from + (total - from) * (1 - (1 - q) ** 3);
      billShown = q === 1 ? total : v; $('bill-total').textContent = euro(q === 1 ? total : Math.round(v));
      if (q < 1) billRaf = requestAnimationFrame(step);
    };
    step(t0);
    $('bill-go').onclick = () => Object.assign(S, { n, k, mode: priv ? 'prive' : 'partage', slot: null });
  }

  /* ---------- Réservation ---------- */
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const firstDay = () => {
    const d = today(), now = new Date();
    if (now.getHours() * 60 + now.getMinutes() >= 19 * 60 + 40) d.setDate(d.getDate() + 1); // dernier créneau passé
    return new Date(Math.max(d, SEASON[0]));
  };
  const S = { n: 2, k: 1, mode: 'partage', station: STATIONS[0].id, date: iso(firstDay()), slot: null, name: '', ok: false, editing: null };
  // Réservations faites sous l'ancien nom : on les reprend une fois
  const before = store.get('lumn_bookings', null);
  if (Array.isArray(before)) {
    const moved = before.map(b => b && b.id ? { ...b, id: String(b.id).replace(/^LUMN-/, 'LUMII-') } : b);
    if (store.set('lumii_bookings', [...store.get('lumii_bookings', []), ...moved])) try { localStorage.removeItem('lumn_bookings'); } catch { }
  }
  const bookings = () => store.get('lumii_bookings', []).filter(b => b && b.date && b.time);
  const minutes = t => { const m = String(t).match(/(\d+)\D+(\d+)/); return m ? +m[1] * 60 + +m[2] : 0; };
  const sizeOf = b => +(b.size ?? b.people ?? b.party ?? 1) || 1;

  // Remplissage simulé, stable pour un même créneau
  function taken(m) {
    let h = 2166136261; for (const c of `${S.station}|${S.date}|${m}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    h ^= h >>> 13; h = Math.imul(h, 1274126177) >>> 0;
    const peak = m >= 16 * 60 ? 7 : 5, base = (h >>> 8) % 3 ? h % peak : 0;
    const mine = bookings().filter(b => b.id !== S.editing && b.station === S.station && b.date === S.date)
      .filter(b => { const s = minutes(b.time); return m >= s && m < s + (b.slots || 1) * 20; })
      .reduce((s, b) => s + (b.mode === 'prive' ? CAPACITY : sizeOf(b)), 0);
    return Math.min(CAPACITY, base + mine);
  }
  function free(m) {
    if (m + S.k * 20 > 20 * 60) return null;
    const now = new Date(); if (S.date === iso(now) && m <= now.getHours() * 60 + now.getMinutes()) return null;
    let left = CAPACITY; for (let i = 0; i < S.k; i++) left = Math.min(left, CAPACITY - taken(m + i * 20));
    return left;
  }
  const fits = m => { const f = free(m); return f !== null && (S.mode === 'prive' ? f === CAPACITY : f >= S.n); };

  $('station').innerHTML = STATIONS.map(s => `<option value="${s.id}">${s.name}, ${s.dep}</option>`).join('');
  $('station').onchange = e => { S.station = e.target.value; S.slot = null; drawBook(); };
  $('less').onclick = () => { S.n = Math.max(1, S.n - 1); drawBook(); };
  $('more').onclick = () => { S.n = Math.min(CAPACITY, S.n + 1); drawBook(); };
  $('prenom').oninput = e => { S.name = e.target.value; };
  $('sante-ok').onchange = e => { S.ok = e.target.checked; };

  function drawBook() {
    $('book').hidden = false; $('ticket').hidden = true;
    $('book-title').textContent = S.editing ? 'Changer de créneau' : 'Réserver un créneau';
    $('submit').textContent = S.editing ? 'Valider le changement' : 'Confirmer'; $('cancel-edit').hidden = !S.editing;
    $('count').textContent = S.n; $('less').disabled = S.n < 2; $('more').disabled = S.n >= CAPACITY;
    $('station').value = S.station; $('prenom').value = S.name; $('sante-ok').checked = S.ok; $('error').textContent = '';
    chips($('b-duree'), DUR, S.k, v => { S.k = v; drawBook(); });
    chips($('b-mode'), [['partage', `Cabine partagée, ${euro(price(S.n, S.k))}`], ['prive', `Pour vous seuls, ${euro(PRIVATE[S.k])}`]], S.mode, v => { S.mode = v; drawBook(); });

    const days = [], d = firstDay();
    for (let i = 0; i < 14 && d <= SEASON[1]; i++) { days.push(new Date(d)); d.setDate(d.getDate() + 1); }
    if (!days.length) { $('days').innerHTML = ''; $('slots').innerHTML = ''; $('slot-note').textContent = 'La saison est terminée.'; S.slot = null; $('submit').disabled = true; return recap(); }
    if (!days.some(x => iso(x) === S.date)) S.date = iso(days[0]);
    const keep = $('days').scrollLeft;
    $('days').innerHTML = days.map(x => `<button type="button" data-d="${iso(x)}" aria-pressed="${iso(x) === S.date}" aria-label="${longDate(iso(x))}">${x.toLocaleDateString('fr-FR', { weekday: 'short' })}<b>${x.getDate()}</b>${x.toLocaleDateString('fr-FR', { month: 'short' })}</button>`).join('');
    $('days').scrollLeft = keep;
    $$('#days button').forEach(b => b.onclick = () => { S.date = b.dataset.d; S.slot = null; drawBook(); document.querySelector(`#days [data-d="${S.date}"]`)?.focus({ preventScroll: true }); });

    if (S.slot !== null && !fits(S.slot)) S.slot = null;
    let html = '', open = 0;
    for (let h = 8; h < 20; h++) {
      const row = [0, 20, 40].map(q => {
        const m = h * 60 + q, f = free(m), ok = fits(m); if (ok) open++;
        const say = f === null ? 'indisponible' : S.mode === 'prive' ? (ok ? 'libre' : 'déjà pris') : f === 0 ? 'complet' : f > 1 ? `${f} places` : '1 place';
        return { gone: f === null, html: `<button type="button" class="slot" data-m="${m}" ${ok ? '' : 'disabled'} aria-pressed="${S.slot === m}" style="--f:${f === null ? 0 : 1 - f / CAPACITY}">${clock(m)}<small>${say}</small></button>` };
      });
      if (row.every(r => r.gone)) continue;
      html += `<div class="hour"><span>${h} h</span>${row.map(r => r.html).join('')}</div>`;
    }
    $('slots').innerHTML = html;
    $('slot-note').textContent = open ? 'Plus la case est rouge, plus la cabine est remplie.' : 'Plus de créneau pour ce choix ce jour-là. Essayez un autre jour ou une durée plus courte.';
    $$('.slot').forEach(b => b.onclick = () => { S.slot = +b.dataset.m; $$('.slot').forEach(x => x.setAttribute('aria-pressed', x === b)); $('error').textContent = ''; recap(); });
    $('submit').disabled = false; recap();
  }
  function recap() {
    const st = STATIONS.find(s => s.id === S.station);
    $('recap').innerHTML = `<dl><div><dt>Station</dt><dd>${st.name}</dd></div><div><dt>Jour</dt><dd>${longDate(S.date)}</dd></div>
      <div><dt>Heure</dt><dd>${S.slot === null ? 'À choisir' : `${clock(S.slot)} à ${clock(S.slot + S.k * 20)}`}</dd></div>
      <div><dt>Formule</dt><dd>${people(S.n)}, ${S.mode === 'prive' ? 'cabine pour vous seuls' : 'cabine partagée'}</dd></div></dl><strong>${euro(price(S.n, S.k, S.mode))}</strong>`;
  }
  $('book').onsubmit = e => {
    e.preventDefault();
    const bad = (msg, el) => { $('error').textContent = msg; el?.focus(); };
    if (S.slot === null) return bad('Choisissez une heure.', document.querySelector('.slot:not([disabled])'));
    if (!fits(S.slot)) { drawBook(); return bad("Ce créneau vient de passer, choisissez-en un autre."); }
    if (!S.name.trim()) return bad('Indiquez votre prénom.', $('prenom'));
    if (!S.ok) return bad('Cochez la case des consignes de santé.', $('sante-ok'));
    const all = store.get('lumii_bookings', []), old = all.findIndex(b => b.id === S.editing);
    const b = { ...(old >= 0 ? all[old] : {}), id: old >= 0 ? all[old].id : 'LUMII-' + Array.from(crypto.getRandomValues(new Uint8Array(5)), x => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x % 32]).join(''),
      date: S.date, time: `${String(Math.floor(S.slot / 60)).padStart(2, '0')}:${String(S.slot % 60).padStart(2, '0')}`, size: S.n, slots: S.k, mode: S.mode, station: S.station, name: S.name.trim(), price: price(S.n, S.k, S.mode) };
    if (old >= 0) all[old] = b; else all.push(b);
    const saved = store.set('lumii_bookings', all), edited = S.editing;
    Object.assign(S, { slot: null, ok: false, editing: null });
    $('book').hidden = true; $('ticket').hidden = false;
    $('book-title').textContent = edited ? "C'est changé." : `À bientôt, ${b.name}.`;
    $('ticket').innerHTML = pass(b, true) + (saved ? '' : '<p class="note">Votre navigateur bloque la sauvegarde : notez votre code.</p>') + '<div class="row"><a class="btn dark" href="#mes-reservations">Mes réservations</a><button class="link" type="button" id="again">Réserver un autre créneau</button></div>';
    $('again').onclick = drawBook; qr(); scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  };
  $('cancel-edit').onclick = () => { S.editing = null; S.slot = null; location.hash = 'mes-reservations'; };

  const pass = (b, pop) => {
    const st = STATIONS.find(s => s.id === b.station), m = minutes(b.time), k = b.slots || 1;
    return `<article class="pass${pop ? ' pop' : ''}" data-id="${esc(b.id)}"><div class="info"><h2>${clock(m)}</h2><p>${esc(longDate(b.date))}, ${k * 20} minutes${st ? `<br>${st.name}` : ''}</p><p>${people(sizeOf(b))}, ${b.mode === 'prive' ? 'cabine pour vous seuls' : 'cabine partagée'}${b.price ? `, ${euro(+b.price)}` : ''}</p>${pop ? '' : '<p class="acts"><button class="link" type="button" data-act="edit">Changer</button><button class="link" type="button" data-act="drop">Annuler</button></p>'}</div>
      <div class="code"><div class="qr" data-qr="${esc([b.id, b.date, b.time, sizeOf(b)].join('|'))}"></div><span>${esc(b.id)}</span><small>Code de démonstration</small></div></article>`;
  };
  function qr() {
    if (!window.QRCode) return;
    $$('.qr:empty').forEach(el => { try { new QRCode(el, { text: el.dataset.qr, width: 150, height: 150, colorDark: '#08251d', correctLevel: QRCode.CorrectLevel.M }); el.removeAttribute('title'); } catch { } });
  }
  function drawList() {
    const all = bookings().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    $('list').innerHTML = all.length ? all.map(b => pass(b)).join('') : '<div class="empty"><p>Rien de prévu pour l\'instant.</p><a class="btn" href="#reservation">Réserver un créneau</a></div>';
    qr();
  }
  $('list').onclick = e => {
    const btn = e.target.closest('[data-act]'); if (!btn) return;
    const id = btn.closest('.pass').dataset.id, b = bookings().find(x => x.id === id); if (!b) return drawList();
    const acts = btn.dataset.act;
    if (acts === 'edit') {
      Object.assign(S, { editing: id, n: clamp(sizeOf(b), 1, 9), k: b.slots || 1, mode: b.mode || 'partage', station: b.station || STATIONS[0].id, date: b.date, slot: null, name: b.name || '' });
      location.hash = 'reservation';
    } else if (acts === 'drop') {
      btn.parentElement.innerHTML = 'Annuler ce créneau ? <button class="link" type="button" data-act="sure">Oui, annuler</button><button class="link" type="button" data-act="keep">Le garder</button>';
      $('list').querySelector('[data-act=keep]')?.focus();
    } else if (acts === 'sure') { store.set('lumii_bookings', store.get('lumii_bookings', []).filter(x => x.id !== id)); drawList(); }
    else drawList();
  };
  $('wipe').onclick = () => {
    if ($('wipe').dataset.sure) {
      try { Object.keys(localStorage).filter(k => /^lum(n|ii)_/.test(k)).forEach(k => localStorage.removeItem(k)); } catch { }
      $('wipe').textContent = 'Effacer mes données de ce navigateur'; delete $('wipe').dataset.sure; $('wipe-say').textContent = "C'est fait.";
    } else { $('wipe').dataset.sure = 1; $('wipe').textContent = 'Confirmer : tout effacer'; }
  };

  /* ---------- Distributeur ---------- */
  const DRAW = {
    eau: '<svg viewBox="0 0 62 88"><path d="M24 4h14v10l8 14v50q0 6-6 6H22q-6 0-6-6V28l8-14z" fill="#8fd0e4"/><path d="M16 40h30v22H16z" fill="#fff"/><path d="M22 2h18v9H22z" fill="#0f382c"/></svg>',
    boisson: '<svg viewBox="0 0 62 88"><path d="M14 20q0-5 5-6h24q5 1 5 6v58q0 6-6 6H20q-6 0-6-6z" fill="#ff4f1f"/><path d="M14 58 48 32v14L14 72z" fill="#fff4e4"/><path d="M19 9h24v5H19z" fill="#9fb0ad"/></svg>',
    bambou: '<svg viewBox="0 0 62 88"><path d="M6 30h50l4 48H37l-6-24-6 24H2z" fill="#0f382c"/><path d="M6 30h50l.8 9H5.200z" fill="#8fbf7f"/><path d="M31 39v14" stroke="#8fbf7f" stroke-width="2"/></svg>'
  };
  const SAY = { eau: "De l'eau. Buvez avant, buvez après.", boisson: 'Une boisson fraîche pour la terrasse.', bambou: 'Une tenue en bambou, douce et respirante.' };
  $('shelves').innerHTML = ['eau', 'eau', 'boisson', 'boisson', 'boisson', 'eau', 'boisson', 'eau', 'bambou', 'bambou', 'bambou', 'bambou'].map(k => `<button type="button" class="item" data-k="${k}" aria-label="${{ eau: 'Eau', boisson: 'Boisson', bambou: 'Tenue en bambou' }[k]}">${DRAW[k]}</button>`).join('');
  $$('.item').forEach(b => b.onclick = () => {
    if (b.classList.contains('fall')) return;
    b.classList.add('fall'); $('vend-say').textContent = SAY[b.dataset.k];
    setTimeout(() => { $('tray').insertAdjacentHTML('beforeend', DRAW[b.dataset.k]); while ($('tray').children.length > 6) $('tray').firstChild.remove(); }, reduced ? 0 : 620);
    setTimeout(() => b.classList.remove('fall'), reduced ? 0 : 1500);
  });

  /* ---------- Stations ---------- */
  $('range').innerHTML = STATIONS.map((s, i) => {
    const j = i * 7 % 5;
    return `<div class="peak" data-id="${s.id}" style="--i:${i};--h:${Math.round((s.alt - 400) / 2050 * 100 * .92)}"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="rock" d="M0 100 ${14 + j} 66 ${24 + j} 58 ${38 - j} 26 50 0 ${60 + j} 22 ${70 - j} 34 ${84 + j} 70 100 100z"/><path class="cap-snow" d="M50 0 ${60 + j} 22 65 28 58 27 53 36 47 25 41 33 ${38 - j} 26z"/></svg><em>${s.alt.toLocaleString('fr-FR')} m</em><div><b>${s.name}</b>${s.dep}</div></div>`;
  }).join('');
  $('locate').onclick = () => {
    const say = t => $('locate-say').textContent = t;
    if (!navigator.geolocation) return say("La localisation n'est pas disponible ici.");
    say('Recherche…');
    navigator.geolocation.getCurrentPosition(p => {
      const R = Math.PI / 180, km = s => { const a = Math.sin((s.lat - p.coords.latitude) * R / 2) ** 2 + Math.cos(s.lat * R) * Math.cos(p.coords.latitude * R) * Math.sin((s.lon - p.coords.longitude) * R / 2) ** 2; return 12742 * Math.asin(Math.sqrt(a)); };
      const best = [...STATIONS].sort((a, b) => km(a) - km(b))[0];
      $$('.peak').forEach(x => x.classList.toggle('near', x.dataset.id === best.id));
      say(`${best.name}, à ${Math.round(km(best))} km à vol d'oiseau.`);
    }, () => say("Nous n'avons pas pu vous localiser."), { timeout: 9000 });
  };

  /* ---------- Mouvement au défilement ---------- */
  const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('seen'); seen.unobserve(e.target); } }), { threshold: .25 });
  const swells = $$('.swell');
  // réserve la hauteur finale pour que rien ne bouge pendant la dilatation
  const reserve = () => swells.forEach(h => { if (h.classList.contains('seen') || !h.offsetParent) return; h.style.transition = 'none'; h.style.minHeight = ''; h.style.fontVariationSettings = '"wdth" 100'; const y = h.offsetHeight; h.style.fontVariationSettings = ''; h.style.minHeight = y + 'px'; h.offsetHeight; h.style.transition = ''; });
  [...swells, $('range')].forEach(x => seen.observe(x));

  const slope = document.querySelector('.slope'), [track, done] = $$('.slope path'), skier = document.querySelector('.skier');
  let len = 0;
  function piste() {
    if (!slope.offsetParent) return;
    const o = slope.getBoundingClientRect(), wide = innerWidth > 820;
    const pts = $$('li', slope).map(li => { const r = li.getBoundingClientRect(); return wide ? [r.left - o.left + 14, r.bottom - o.top - 12] : [22 + (parseFloat(getComputedStyle(li).paddingLeft) || 0), r.top - o.top + 14]; });
    const end = wide ? [o.width + 90, pts[4][1] + 90] : [22, o.height + 20];
    const all = [wide ? [-90, pts[0][1] - 60] : [22, -40], ...pts, end];
    let d = `M${all[0]}`;
    for (let i = 1; i < all.length; i++) { const [a, b] = [all[i - 1], all[i]], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; d += wide ? ` C${mx} ${a[1]} ${mx} ${b[1]} ${b}` : ` C${a[0]} ${my} ${b[0]} ${my} ${b}`; }
    track.setAttribute('d', d); done.setAttribute('d', d); len = done.getTotalLength(); done.style.strokeDasharray = len;
  }
  const grows = $$('.grow'), photo = document.querySelector('.photo img'), word = document.querySelector('.bigword span');
  function onScroll() {
    $('top').classList.toggle('solid', page !== 'site' || scrollY > ($('accueil').offsetHeight - innerHeight * .2));
    document.body.classList.toggle('moved', scrollY > 40);
    const vh = innerHeight, pos = el => { const r = el.getBoundingClientRect(); return clamp((vh - r.top) / (vh + r.height)); };
    if (page === 'site') {
      if (!reduced) {
        for (const g of grows) { const r = g.getBoundingClientRect(), q = clamp((vh - r.top) / (vh * .75)); g.firstElementChild.style.fontVariationSettings = `"wdth" ${Math.round(50 + 100 * q * q * (3 - 2 * q))}`; }
        photo.style.transform = `translateY(${(pos(photo.parentElement) - .5) * 14}%)`;
      }
      if (len) {
        const r = slope.getBoundingClientRect(), q = reduced ? 1 : clamp((vh * .72 - r.top) / (r.height * .95)), pt = done.getPointAtLength(len * q);
        done.style.strokeDashoffset = len * (1 - q); skier.setAttribute('transform', `translate(${pt.x} ${pt.y})`);
      }
    }
    if (!reduced) word.style.setProperty('--w', Math.round(50 + 46 * clamp((vh - word.parentElement.getBoundingClientRect().top) / word.parentElement.offsetHeight)));
  }
  // Chaque ligne géante est mise à l'échelle pour remplir la largeur une fois dilatée
  function fitGrow() {
    for (const g of grows) { const b = g.firstElementChild; if (!b.offsetParent) return;
      const old = b.style.fontVariationSettings; b.style.width = 'max-content'; b.style.fontVariationSettings = '"wdth" 150'; b.style.fontSize = '100px';
      const w = b.offsetWidth; b.style.width = b.style.fontSize = ''; b.style.fontVariationSettings = old; b.style.setProperty('--s', (99 / w).toFixed(4)); }
  }
  function layoutAll() { fitGrow(); reserve(); piste(); onScroll(); }
  let queued = false;
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; onScroll(); }); } }, { passive: true });
  addEventListener('resize', layoutAll);
  document.fonts?.ready.then(layoutAll);
  addEventListener('load', () => { layoutAll(); if (page === 'mes-reservations') qr(); });

  /* ---------- Départ ---------- */
  const start = data => { if (data && data.S) { Object.assign(S, data.S); Object.assign(T, data.T); } drawPrices(); route(true); };
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => ({ S: { ...S }, T: { ...T } }));
  if (hot?.ready) hot.ready(start); else start(hot?.data);
})();
