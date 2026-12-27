/* LUMII : le module en 3D (cotes du cahier des charges : 5,50 × 2,00 × 2,20 m).
   Le défilement ouvre le toit et la baie, puis visite les trois zones. */
(() => {
  const section = document.getElementById('module');
  const canvas = document.getElementById('maquette');
  if (!section || !canvas) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ramp = (p, a, b) => { const t = clamp((p - a) / (b - a)); return t * t * (3 - 2 * t); };
  const zones = [...section.querySelectorAll('[data-zone]')];

  const loadScript = src => new Promise((ok, ko) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.head.append(s);
  });

  new IntersectionObserver((e, o) => {
    if (!e[0].isIntersecting) return;
    o.disconnect();
    loadScript('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js').then(start)
      .catch(() => section.classList.add('sans-3d'));
  }, { rootMargin: '120% 0px' }).observe(section);

  function start() {
    const THREE = window.THREE;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
    catch { section.classList.add('sans-3d'); return; }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x08251d, 11, 24);
    const camera = new THREE.PerspectiveCamera(32, 1, .1, 60);
    const root = new THREE.Group(); scene.add(root);

    /* ---------- Matières dessinées ---------- */
    const paint = (w, h, fn, rx = 1, ry = 1) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t;
    };
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const planks = (n, vertical) => (c, w, h) => {
      for (let i = 0; i < n; i++) {
        const L = 58 + rnd() * 12, a = vertical ? [i * w / n, 0, w / n, h] : [0, i * h / n, w, h / n];
        c.fillStyle = `hsl(${25 + rnd() * 6} ${52 + rnd() * 10}% ${L}%)`; c.fillRect(...a);
        c.globalAlpha = .13; c.strokeStyle = '#6b3513';
        for (let k = 0; k < 9; k++) {
          c.beginPath();
          const u = rnd();
          for (let s = 0; s <= 12; s++) {
            const wob = Math.sin(s * .8 + k + i) * .03;
            const X = vertical ? a[0] + (u + wob) * a[2] : s / 12 * w, Y = vertical ? s / 12 * h : a[1] + (u + wob) * a[3];
            s ? c.lineTo(X, Y) : c.moveTo(X, Y);
          }
          c.stroke();
        }
        c.globalAlpha = .55; c.fillStyle = '#3d1c08';
        vertical ? c.fillRect(a[0], 0, 2, h) : c.fillRect(0, a[1], w, 2); c.globalAlpha = 1;
      }
    };
    const woodV = paint(1024, 512, planks(20, true)), woodH = paint(512, 512, planks(9, false));
    const tile = paint(512, 512, (c, w, h) => {
      c.fillStyle = '#b9ab93'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${rnd() > .5 ? '255,245,225' : '80,66,48'},${rnd() * .10})`; c.beginPath(); c.arc(rnd() * w, rnd() * h, rnd() * 9, 0, 7); c.fill(); }
      c.strokeStyle = 'rgba(60,48,34,.45)'; c.lineWidth = 2; c.strokeRect(1, 1, w - 2, h - 2);
    }, 3, 2);

    const std = (o) => new THREE.MeshStandardMaterial(o);
    const M = {
      black: std({ color: 0x15191a, roughness: .55, metalness: .5 }),
      steel: std({ color: 0x33383a, roughness: .38, metalness: .75 }),
      locker: std({ color: 0x4a4641, roughness: .45, metalness: .55 }),
      wall: std({ map: woodV, roughness: .72 }), slat: std({ map: woodH, roughness: .62 }),
      tile: std({ map: tile, roughness: .6 }),
      snow: std({ color: 0xeaf3f8, roughness: .95 }),
      stone: std({ color: 0x5d5a57, roughness: .95, flatShading: true }),
      led: new THREE.MeshBasicMaterial({ color: 0xffc27a }),
      glass: new THREE.MeshStandardMaterial({ color: 0xbfe3ea, transparent: true, opacity: .10, roughness: .05, metalness: .3, depthWrite: false, side: THREE.DoubleSide })
    };
    const L = 5.5, D = 2.0, H = 2.2;
    const box = (w, h, d, m, x, y, z, parent = root) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z);
      b.castShadow = b.receiveShadow = true; parent.add(b); return b;
    };
    const X = v => v - L / 2;           // 0 à 5,5 m, de la cabine vers la douche
    const Z1 = 2.4, Z2 = 4.4;

    /* Coque */
    box(L, .12, D, M.black, 0, .06, 0);
    for (const x of [0, L]) for (const z of [-1, 1]) box(.11, H, .11, M.black, X(x) + (x ? -.055 : .055), H / 2, z * (D / 2 - .055));
    const ridges = new THREE.Group(); root.add(ridges);
    for (let i = 0; i < 26; i++) box(.10, H - .2, .035, M.black, X(.16 + i * .207), H / 2, -D / 2 + (i % 2 ? .02 : -.005), ridges);
    for (const s of [0, 1]) for (let i = 0; i < 9; i++) box(.035, H - .2, .10, M.black, X(s ? L - .02 : .02) + (i % 2 ? .008 : -.008), H / 2, -.82 + i * .205);
    box(L, .1, .1, M.black, 0, H - .05, -D / 2 + .05); box(L, .1, .1, M.black, 0, .1, D / 2 - .05);

    /* Zone 1 : cabine */
    box(Z1 - .1, .03, D - .2, M.slat, X(Z1 / 2 + .05), .14, 0);
    box(Z1 - .08, H - .25, .04, M.wall, X(Z1 / 2 + .04), 1.15, -D / 2 + .09);
    box(.04, H - .25, D - .2, M.wall, X(.09), 1.15, 0);
    box(.05, H - .25, D - .2, M.wall, X(Z1), 1.15, 0);
    const bench = (y, z, depth, x0, w) => {
      for (let i = 0; i < 6; i++) box(w, .035, depth / 6 - .014, M.slat, X(x0 + w / 2), y, z + (i - 2.5) * depth / 6);
      box(w, y - .32 > 0 ? .10 : .05, .03, M.slat, X(x0 + w / 2), y - .10, z + depth / 2 - .03);
    };
    bench(1.0, -.58, .62, .14, Z1 - .2); bench(.56, .02, .55, .62, Z1 - .68);
    for (let i = 0; i < 4; i++) box(Z1 - .2, .06, .03, M.slat, X(Z1 / 2 + .03), 1.24 + i * .13, -D / 2 + .15);
    box(Z1 - .2, .02, .02, M.led, X(Z1 / 2 + .03), 1.79, -D / 2 + .13);
    box(Z1 - .72, .015, .015, M.led, X(1.5), .93, -.28);
    /* poêle */
    box(.42, .62, .42, M.steel, X(.36), .46, .52);
    for (let i = 0; i < 34; i++) {
      const s = new THREE.Mesh(new THREE.DodecahedronGeometry(.045 + rnd() * .04, 0), M.stone);
      s.position.set(X(.36) + (rnd() - .5) * .34, .79 + rnd() * .09, .52 + (rnd() - .5) * .34); s.rotation.set(rnd() * 6, rnd() * 6, 0); s.castShadow = true; root.add(s);
    }
    const coil = box(.30, .02, .01, new THREE.MeshBasicMaterial({ color: 0xff5a1f }), X(.36), .60, .735);

    /* Zone 2 : accueil */
    box(Z2 - Z1, .03, D - .2, M.tile, X((Z1 + Z2) / 2), .14, 0);
    box(Z2 - Z1 - .04, H - .25, .04, M.tile, X((Z1 + Z2) / 2), 1.15, -D / 2 + .09);
    box(.62, 1.62, .55, M.steel, X(Z1 + .42), .96, -.62);
    const screen = paint(256, 512, (c, w, h) => {
      c.fillStyle = '#fff3df'; c.fillRect(0, 0, w, h);
      const cols = ['#ff4f1f', '#2f8fc4', '#0b3b2c', '#e9f3f6', '#f0b184'];
      for (let r = 0; r < 7; r++) {
        c.fillStyle = '#9a8a74'; c.fillRect(0, r * 72 + 64, w, 5);
        for (let i = 0; i < 6; i++) { c.fillStyle = cols[(r * 2 + i) % 5]; const hh = r > 4 ? 26 : 46; c.beginPath(); c.roundRect(14 + i * 40, r * 72 + 64 - hh, 26, hh, 5); c.fill(); }
      }
    });
    const front = new THREE.Mesh(new THREE.PlaneGeometry(.42, 1.2), new THREE.MeshBasicMaterial({ map: screen }));
    front.position.set(X(Z1 + .36), 1.05, -.342); root.add(front);
    box(.09, .16, .01, new THREE.MeshBasicMaterial({ color: 0xff4f1f }), X(Z1 + .665), 1.25, -.34);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) {
      box(.27, .52, .42, M.locker, X(Z1 + .93 + c * .285), .42 + r * .54, -.68);
      box(.04, .04, .012, new THREE.MeshBasicMaterial({ color: (c + r) % 4 ? 0x7be0b0 : 0xff4f1f }), X(Z1 + 1.02 + c * .285), .50 + r * .54, -.464);
    }
    box(Z2 - Z1 - .1, .02, .02, M.led, X((Z1 + Z2) / 2), 1.96, -.3);

    /* Zone 3 : vestiaire et douche */
    box(L - Z2 - .08, .03, D - .2, M.tile, X((Z2 + L) / 2 - .02), .14, 0);
    box(L - Z2 - .1, H - .25, .04, M.tile, X((Z2 + L) / 2 - .03), 1.15, -D / 2 + .09);
    box(.04, H - .25, D - .2, M.tile, X(L - .09), 1.15, 0);
    box(.02, 1.9, .95, M.glass, X(Z2 + .02), 1.1, -.42).castShadow = false;
    box(.03, 1.2, .03, M.steel, X(L - .16), 1.3, -.6);
    box(.26, .02, .22, M.steel, X(L - .28), 1.92, -.6);
    for (let i = 0; i < 4; i++) box(.32, .03, .15, M.slat, X(L - .28), .56, .18 + i * .165);
    box(.03, .42, .62, M.slat, X(L - .14), .35, .43);
    box(L - Z2 - .2, .02, .02, M.led, X((Z2 + L) / 2), 1.96, -.8);

    /* Baie vitrée */
    const glass = new THREE.Group(); root.add(glass);
    for (let i = 0; i < 7; i++) box(.035, H - .2, .05, M.black, X(.06 + i * (L - .12) / 6), 1.1, D / 2 - .04, glass);
    const pane = box(L - .12, H - .25, .02, M.glass, 0, 1.1, D / 2 - .04, glass); pane.castShadow = false;
    box(L - .1, .06, .06, M.black, 0, H - .1, D / 2 - .04, glass);

    /* Toit et neige */
    const roof = new THREE.Group(); root.add(roof);
    box(L, .09, D, M.black, 0, H + .045, 0, roof);
    const cap = new THREE.PlaneGeometry(L + .06, D + .06, 60, 24); cap.rotateX(-Math.PI / 2);
    const cp = cap.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const x = cp.getX(i), z = cp.getZ(i), e = Math.min(1, Math.min(L / 2 + .03 - Math.abs(x), D / 2 + .03 - Math.abs(z)) / .12);
      cp.setY(i, Math.sqrt(Math.max(0, e)) * (.12 + .03 * Math.sin(x * 2.1) * Math.cos(z * 3)) - .01);
    }
    cap.computeVertexNormals();
    const snowCap = new THREE.Mesh(cap, M.snow); snowCap.position.y = H + .09; snowCap.castShadow = true; roof.add(snowCap);

    /* Sol enneigé */
    const ground = new THREE.CircleGeometry(16, 96, 0, Math.PI * 2);
    const plane = new THREE.PlaneGeometry(34, 34, 110, 110); ground.dispose(); plane.rotateX(-Math.PI / 2);
    const gp = plane.attributes.position;
    for (let i = 0; i < gp.count; i++) {
      const x = gp.getX(i), z = gp.getZ(i), r = Math.max(0, Math.hypot(x / 1.6, z) - 1.6);
      gp.setY(i, -.02 + Math.min(1, r / 3) * (.22 * Math.sin(x * .7 + 1) * Math.cos(z * .6) + .10 * Math.sin(x * 1.9 + z * 1.3)));
    }
    plane.computeVertexNormals();
    const floor = new THREE.Mesh(plane, std({ color: 0x9fc4cf, roughness: 1 })); floor.receiveShadow = true; scene.add(floor);

    /* Lumières */
    scene.add(new THREE.HemisphereLight(0x9cd0e0, 0x0c3226, .75));
    const moon = new THREE.DirectionalLight(0xbfe4f5, 1.5); moon.position.set(-5, 8, 6); moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 1024); Object.assign(moon.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 }); moon.shadow.bias = -.0008; moon.shadow.normalBias = .03;
    scene.add(moon);
    const lamp = (c, i, x, y, z, d = 5) => { const l = new THREE.PointLight(c, i, d, 1.7); l.position.set(X(x), y, z); root.add(l); return l; };
    const hot = lamp(0xff8a3c, 7, 1.2, 1.75, -.35), mid = lamp(0xffd9a6, 4.5, 3.4, 1.8, .1), wet = lamp(0xffe3bd, 3, 5.0, 1.8, 0, 3);
    const spill = lamp(0xff8436, 5, 1.4, .9, 1.9, 6), stove = lamp(0xff4f1f, 1.4, .36, .7, 1.0, 1.6);

    /* Flocons */
    const N = 420, fp = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { fp[i * 3] = (rnd() - .5) * 16; fp[i * 3 + 1] = rnd() * 7; fp[i * 3 + 2] = (rnd() - .5) * 12; }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
    const dot = paint(32, 32, (c) => { const g = c.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 32, 32); });
    scene.add(new THREE.Points(fg, new THREE.PointsMaterial({ map: dot, size: .07, transparent: true, depthWrite: false, opacity: .8 })));

    /* ---------- Mouvement ---------- */
    let drag = 0, dragV = 0, grab = null;
    canvas.addEventListener('pointerdown', e => { grab = e.clientX; });
    addEventListener('pointermove', e => { if (grab === null) return; dragV = (e.clientX - grab) * .006; drag += dragV; grab = e.clientX; });
    for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { grab = null; });

    // angle, hauteur, distance, cible x/y
    const shots = [
      { a: -.62, e: .26, r: 9.6, x: 0, y: 1.0 },
      { a: -.16, e: .40, r: 5.0, x: X(1.2), y: 1.05 },
      { a: .02, e: .30, r: 4.6, x: X(3.4), y: 1.05 },
      { a: -.34, e: .34, r: 4.1, x: X(4.95), y: 1.05 },
      { a: .55, e: .34, r: 9.8, x: 0, y: 1.0 }
    ];
    const keys = Object.keys(shots[0]);
    let smooth = null, active = -1, last = performance.now(), t = 0;
    const size = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6)); renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    new ResizeObserver(size).observe(canvas); size();

    function pose(p) {
      const seg = clamp(p, 0, .9999) * 4, i = Math.floor(seg), k = ramp(seg - i, .22, .78);
      const s = {}; for (const n of keys) s[n] = shots[i][n] + (shots[i + 1][n] - shots[i][n]) * k;
      const tall = camera.aspect < 1;
      const far = tall ? clamp(1.16 / camera.aspect, 1, 2.35) : clamp(1.75 / camera.aspect, 1, 1.35);
      scene.fog.near = 11 * Math.max(1, far); scene.fog.far = 24 * Math.max(1, far);
      const open = ramp(p, .06, .22) * (1 - ramp(p, .84, .98));
      roof.position.y = open * 1.55; roof.position.z = -open * .9; roof.rotation.x = -open * .18;
      glass.position.y = -open * 1.0; glass.position.z = open * .55; glass.visible = open < .97;
      glass.children.forEach(m => { m.scale.y = 1 - open * .96; });
      const a = s.a + drag, r = s.r * far;
      camera.position.set(s.x + Math.sin(a) * Math.cos(s.e) * r, s.y + Math.sin(s.e) * r, Math.cos(a) * Math.cos(s.e) * r);
      camera.lookAt(s.x, s.y, 0);
      // laisse la place au texte
      const W = canvas.clientWidth, Hh = canvas.clientHeight;
      if (tall) camera.setViewOffset(W, Hh, 0, Hh * .17, W, Hh); else camera.setViewOffset(W, Hh, -W * .15, 0, W, Hh);
      const z = Math.round(seg) - 1, now = p > .97 ? 3 : z;
      if (now !== active) { active = now; zones.forEach((el, n) => el.classList.toggle('on', n === active + 1)); }
      hot.intensity = 7 + (active === 0 ? 4 : 0); mid.intensity = 4.5 + (active === 1 ? 3 : 0); wet.intensity = 3 + (active === 2 ? 3 : 0);
    }
    const progress = () => { const r = section.getBoundingClientRect(); return clamp(-r.top / Math.max(1, r.height - innerHeight)); };
    function draw(now) {
      const dt = Math.min(.05, (now - last) / 1000); last = now; t += dt;
      const target = progress();
      smooth = smooth === null || reduced ? target : smooth + (target - smooth) * (1 - Math.exp(-dt * 6));
      if (grab === null) { dragV *= .93; drag += dragV; drag *= 1 - dt * .55; }
      if (!reduced) {
        for (let i = 0; i < N; i++) { fp[i * 3 + 1] -= dt * (.35 + (i % 5) * .08); fp[i * 3] += Math.sin(t + i) * dt * .1; if (fp[i * 3 + 1] < 0) fp[i * 3 + 1] = 7; }
        fg.attributes.position.needsUpdate = true;
        stove.intensity = 1.4 + Math.sin(t * 2.3) * .25;
      }
      pose(smooth); renderer.render(scene, camera);
    }
    let vis = false, raf = 0;
    const loop = n => { raf = 0; draw(n); if (vis && !window.LUMII_STILL) raf = requestAnimationFrame(loop); };
    new IntersectionObserver(e => { vis = e[0].isIntersecting; if (vis && !raf && !window.LUMII_STILL) { last = performance.now(); raf = requestAnimationFrame(loop); } }).observe(section);
    section.classList.add('ready');
    window.LUMII_MODULE = p => { scrollTo(0, section.offsetTop + p * (section.offsetHeight - innerHeight)); smooth = p; pose(p); renderer.render(scene, camera); };
  }
})();
