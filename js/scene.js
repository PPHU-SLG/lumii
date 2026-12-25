/* LUMN : la scène d'ouverture.
   Une seule surface WebGL qui enchaîne cinq photos au fil du défilement :
   alpage, module de jour, crépuscule, nuit, puis l'intérieur de la cabine. */
(() => {
  const section = document.getElementById('accueil');
  const canvas = document.getElementById('scene');
  if (!section || !canvas) return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ramp = (p, a, b) => { const t = clamp((p - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;

  /* ---------- Légendes et température, même sans WebGL ---------- */
  const captions = [...section.querySelectorAll('[data-from]')].map(el => ({
    el, from: +el.dataset.from, to: +el.dataset.to
  }));
  const deg = document.getElementById('degres');
  const temperature = p => Math.round(
    p < .74 ? lerp(-4, -12, ramp(p, .3, .7)) : lerp(-12, 90, ramp(p, .75, .93)));
  let shown = null;

  function layout(p) {
    for (const c of captions) {
      const fade = .025;
      const a = c.from <= 0 ? 1 : ramp(p, c.from, c.from + fade);
      const b = c.to >= 1 ? 1 : 1 - ramp(p, c.to - fade, c.to);
      const o = a * b;
      c.el.style.opacity = o;
      c.el.style.visibility = o < .01 ? 'hidden' : 'visible';
      c.el.style.transform = `translateY(${(1 - a) * 28 - (1 - b) * 28}px)`;
    }
    deg.parentElement.style.opacity = ramp(p, .27, .32);
    const t = temperature(p);
    if (t !== shown) {
      shown = t;
      deg.textContent = String(t).replace('-', '−') + '°';
      const heat = clamp((t + 12) / 102);
      deg.style.fontVariationSettings = `"wdth" ${Math.round(lerp(50, 135, heat))}`;
      deg.parentElement.style.setProperty('--heat', heat);
    }
  }

  const progress = () => {
    const r = section.getBoundingClientRect();
    return clamp(-r.top / Math.max(1, r.height - innerHeight));
  };

  /* ---------- WebGL ---------- */
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });

  const VERT = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;v.y=1.-v.y;gl_Position=vec4(a,0.,1.);}';
  const FRAG = `
precision highp float;
varying vec2 v;
uniform sampler2D uA,uB,uSky,uWord,uMelt;
uniform vec4 rA,rB,rW;      // cadre visible : x, y, largeur, hauteur
uniform float uMix,uMode,uSkyOn,uTime,uAspect,uFrost,uSnow,uHeat,uNight,uGust,uShade;

float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*noise(p);p=p*2.03+7.1;a*=.5;}return s;}

float flakes(vec2 p,float scale,float speed,float seed){
  p.x+=sin(uTime*.35+p.y*2.+seed)*.06+uGust*.25;
  p=p*scale+vec2(uTime*speed*.35,-uTime*speed);
  vec2 id=floor(p),f=fract(p)-.5;
  float h=hash(id+seed);
  vec2 o=(vec2(h,fract(h*17.3))-.5)*.62;
  float r=mix(.05,.15,fract(h*31.7));
  return smoothstep(r,r*.25,length(f-o))*step(.42,fract(h*7.7));
}

void main(){
  vec2 uv=v;
  vec2 sc=vec2(v.x*uAspect,v.y);

  // Givre : cristaux sur les bords, que le pointeur fait fondre
  float edge=smoothstep(.28,.86,length((v-.5)*vec2(1.08,1.2)));
  float ice=fbm(sc*7.)+.5*abs(fbm(sc*22.)-.5);
  float melt=texture2D(uMelt,v).r;
  float frost=uFrost*smoothstep(.36,.78,edge*.95+ice*.32-melt*1.1);
  uv+=(vec2(fbm(sc*26.),fbm(sc*26.+9.))-.5)*.010*frost;

  // Air chaud
  float shimmer=uHeat*.0011;
  uv.x+=sin(v.y*70.-uTime*3.2+noise(sc*9.-vec2(0.,uTime*.6))*7.)*shimmer*smoothstep(0.,.5,v.y);
  uv.y+=cos(v.x*31.+uTime*1.7)*shimmer*.6;

  vec2 pa=rA.xy+uv*rA.zw, pb=rB.xy+uv*rB.zw;
  vec3 a=texture2D(uA,clamp(pa,.001,.999)).rgb;
  vec3 b=texture2D(uB,clamp(pb,.001,.999)).rgb;

  // Le mot se lève derrière les sommets
  if(uSkyOn>0.){
    float sky=pa.y<.003?1.:texture2D(uSky,clamp(pa,.001,.999)).r;
    vec2 pw=(pa-rW.xy)/rW.zw;
    float w=(pw.x>0.&&pw.x<1.&&pw.y>0.&&pw.y<1.)?texture2D(uWord,pw).r:0.;
    vec3 ember=mix(vec3(1.,.45,.2),vec3(1.,.25,.09),clamp(pw.y,0.,1.));
    a=mix(a,ember,w*sky*uSkyOn);
  }

  // Fondus : dissolution en neige, ou ombre qui monte depuis la vallée
  float n=fbm(sc*5.);
  float m;
  if(uMode<.5) m=smoothstep(0.,1.,clamp(uMix*1.7-.35-(n-.5)*.9,0.,1.));
  else m=smoothstep(-.16,.16,uMix*1.5-.25-(1.-v.y)-(n-.5)*.28);
  vec2 in2=smoothstep(vec2(0.),vec2(.06),pb)*smoothstep(vec2(0.),vec2(.06),1.-pb);
  if(uSkyOn>0.) m*=mix(in2.x*in2.y,1.,smoothstep(.8,1.,uMix));
  vec3 c=mix(a,b,m);

  // La nuit refroidit tout, sauf ce que la cabine éclaire
  float warm=smoothstep(.02,.32,c.r-c.b);
  c*=mix(vec3(1.),mix(vec3(.60,.70,.86),vec3(1.10,1.04,1.),warm),uNight);
  if(uMode>.5) c+=vec3(1.,.42,.2)*.13*m*(1.-m)*4.*(1.-uMix);

  // Neige sur trois profondeurs
  float s=flakes(sc,9.,.75,1.)*.85+flakes(sc,17.,.95,5.)*.6+flakes(sc,31.,1.1,9.)*.42;
  c=mix(c,vec3(.95,.98,1.),clamp(s*uSnow,0.,.9));

  c=mix(c,vec3(.89,.95,.98),frost*.62);
  c+=vec3(1.,.3,.1)*uHeat*.06*(1.-v.y);
  c*=1.-.22*smoothstep(.45,1.,length(v-.5))*(1.-uFrost*.6);
  c*=1.-uShade*(.62*smoothstep(.52,1.,v.y)+.25*smoothstep(.55,0.,v.x)*smoothstep(.35,.8,v.y));
  c+=(hash(v*917.+fract(uTime))-.5)*.028;
  gl_FragColor=vec4(c,1.);
}`;

  const fail = () => { document.documentElement.classList.add('no-gl'); };
  if (!gl) {
    fail();
    const tick = () => layout(progress());
    addEventListener('scroll', tick, { passive: true }); tick();
    return;
  }

  const shader = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'a');
  gl.vertexAttribPointer(gl.getAttribLocation(prog, 'a'), 2, gl.FLOAT, false, 0, 0);
  const U = {};
  for (const n of ['uA', 'uB', 'uSky', 'uWord', 'uMelt', 'rA', 'rB', 'rW', 'uMix', 'uMode', 'uSkyOn', 'uTime', 'uAspect', 'uFrost', 'uSnow', 'uHeat', 'uNight', 'uGust', 'uShade'])
    U[n] = gl.getUniformLocation(prog, n);
  ['uA', 'uB', 'uSky', 'uWord', 'uMelt'].forEach((n, i) => gl.uniform1i(U[n], i));

  const texture = (src) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 60, 90, 255]));
    return t;
  };
  const load = async url => {
    try {
      const r = await fetch(url); if (!r.ok) throw 0;
      return await createImageBitmap(await r.blob());
    } catch {
      const im = new Image(); im.src = url; await im.decode(); return im;
    }
  };

  /* Le mot-symbole LUMN, avec son N retourné */
  const word = document.createElement('canvas'); word.width = 1536; word.height = 448;
  function drawWord() {
    const c = word.getContext('2d');
    c.fillStyle = '#000'; c.fillRect(0, 0, word.width, word.height);
    c.fillStyle = '#fff'; c.textBaseline = 'alphabetic'; c.textAlign = 'center';
    c.font = '800 430px Anybody, "Arial Black", sans-serif';
    const L = ['L', 'U', 'M', 'N'], gap = 34;
    const box = L.map(l => { const m = c.measureText(l); return { l: m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight, h: m.actualBoundingBoxAscent }; });
    const total = box.reduce((s, b) => s + b.l + b.r, 0) + gap * 3;
    const cap = Math.max(...box.map(b => b.h));
    const sx = word.width / total, sy = (word.height - 6) / cap;
    let x = 0;
    L.forEach((l, i) => {
      const w = box[i].l + box[i].r;
      c.save(); c.scale(sx, sy); c.translate(x + w / 2, cap + 2);
      if (l === 'N') c.scale(-1, 1);
      c.fillText(l, (box[i].l - box[i].r) / 2, 0); c.restore();
      x += w + gap;
    });
  }

  /* Traînée de fonte du givre */
  const melt = document.createElement('canvas'); melt.width = 192; melt.height = 108;
  const mc = melt.getContext('2d'); mc.fillStyle = '#000'; mc.fillRect(0, 0, 192, 108);
  let pointer = null;
  section.addEventListener('pointermove', e => {
    const x = e.clientX / innerWidth * 192, y = e.clientY / innerHeight * 108;
    const g = mc.createRadialGradient(x, y, 0, x, y, 20);
    g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    mc.fillStyle = g; mc.fillRect(0, 0, 192, 108); pointer = performance.now();
  }, { passive: true });

  const T = {}; let ready = false, sky, wordT, meltT;

  /* ---------- Cadrages ----------
     Le module occupe les mêmes pixels de jour, au crépuscule et de nuit.
     Dans la photo d'alpage il est 3,01 fois plus petit : on cale les deux caméras. */
  const RATIO = 1407 / 768, K = 3.01;
  function frame(p) {
    const va = canvas.width / canvas.height, tall = va < 1;
    const base = va > RATIO ? { w: 1, h: RATIO / va } : { w: va / RATIO, h: 1 };
    const rush = ramp(p, .13, .30), into = ramp(p, .74, .88);

    // caméra dans le repère de la photo « jour »
    let z = Math.exp(lerp(Math.log(1 / K), 0, rush));
    const startX = .5045, startY = tall ? .035 : -.40;
    let cx = lerp(startX, tall ? .70 : .5, rush), cy = lerp(startY, .5, rush);
    if (tall) { cx = lerp(cx, .30, ramp(p, .40, .70)); }
    z *= 1 + .10 * ramp(p, .30, .74) * (tall ? 0 : 1);
    cx = lerp(cx, .285, into); cy = lerp(cy, .53, into); z *= Math.exp(into * 1.25);
    const w = base.w / z, h = base.h / z;
    if (rush >= 1) { cx = clamp(cx, w / 2, 1 - w / 2); cy = clamp(cy, h / 2, 1 - h / 2); }
    const day = [cx - w / 2, cy - h / 2, w, h];

    const acx = .505 + (cx - .5045) / K, acy = .663 + (cy - .526) / K;
    const alp = [acx - w / K / 2, acy - h / K / 2, w / K, h / K];

    const zi = lerp(1, 1.12, ramp(p, .76, 1)), iw = base.w / zi, ih = base.h / zi;
    const icx = clamp(lerp(.40, tall ? .56 : .5, ramp(p, .78, 1)), iw / 2, 1 - iw / 2);
    const cab = [icx - iw / 2, .5 - ih / 2, iw, ih];
    return { alp, day, cab, tall, base };
  }

  const DUSK = [.40, .52], NIGHT = [.58, .70];
  let time = 0, last = 0, smooth = null, gust = 0, intro = reduced ? 1 : 0;

  function draw(now) {
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; time += dt;
    const target = progress();
    if (smooth === null || reduced) smooth = target;
    const before = smooth;
    smooth += (target - smooth) * (1 - Math.exp(-dt * 7));
    if (Math.abs(target - smooth) < .0002) smooth = target;
    gust = lerp(gust, clamp((smooth - before) * 40, -1, 1), .08);
    const p = smooth;
    layout(p);
    if (!ready) return;
    if (intro < 1) intro = Math.min(1, intro + dt / 2.1);

    const f = frame(p);
    let A, B, ra, rb, mix, mode = 0;
    if (p < .34) { A = T.alp; B = T.jour; ra = f.alp; rb = f.day; mix = clamp((p - .205) / .105); }
    else if (p < .55) { A = T.jour; B = T.soir; ra = rb = f.day; mix = clamp((p - DUSK[0]) / (DUSK[1] - DUSK[0])); mode = 1; }
    else if (p < .73) { A = T.soir; B = T.nuit; ra = rb = f.day; mix = clamp((p - NIGHT[0]) / (NIGHT[1] - NIGHT[0])); mode = 1; }
    else { A = T.nuit; B = T.cab; ra = f.day; rb = f.cab; mix = clamp((p - .80) / .08); }

    const bind = (i, t) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); };
    bind(0, A); bind(1, B); bind(2, sky); bind(3, wordT); bind(4, meltT);
    if (pointer !== null) {
      mc.fillStyle = 'rgba(0,0,0,.012)'; mc.fillRect(0, 0, 192, 108);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, melt);
      if (now - pointer > 9000) pointer = null;
    }
    gl.uniform4fv(U.rA, ra); gl.uniform4fv(U.rB, rb);
    // Le mot : largeur calée sur l'écran, base cachée par la crête
    const rise = 1 - Math.pow(1 - intro, 3);
    const ww = f.tall ? .232 : .47, wh = f.tall ? .125 : .25;
    const top = lerp(.30, f.tall ? .078 : -.055, rise);
    gl.uniform4f(U.rW, .505 - ww / 2, top, ww, wh);
    gl.uniform1f(U.uMix, mix); gl.uniform1f(U.uMode, mode);
    gl.uniform1f(U.uSkyOn, p < .34 ? 1 : 0);
    gl.uniform1f(U.uTime, reduced ? 3 : time);
    gl.uniform1f(U.uAspect, canvas.width / canvas.height);
    gl.uniform1f(U.uFrost, 1 - ramp(p, .02, .15));
    gl.uniform1f(U.uSnow, lerp(.75, 1, ramp(p, .3, .6)) * (1 - ramp(p, .79, .86)));
    gl.uniform1f(U.uHeat, ramp(p, .82, .95));
    gl.uniform1f(U.uNight, ramp(p, .58, .70) * (1 - ramp(p, .80, .86)));
    gl.uniform1f(U.uShade, ramp(p, .29, .34));
    gl.uniform1f(U.uGust, gust);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function resize() {
    const d = Math.min(devicePixelRatio || 1, innerWidth > 1100 ? 1.25 : 1.5);
    const w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d);
    if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
  }
  new ResizeObserver(resize).observe(canvas); resize();

  let visible = true, raf = 0;
  const loop = now => { raf = 0; draw(now); if (visible && !window.LUMN_STILL) raf = requestAnimationFrame(loop); };
  const wake = () => { if (!raf && visible && !window.LUMN_STILL) raf = requestAnimationFrame(loop); };
  new IntersectionObserver(e => { visible = e[0].isIntersecting; wake(); }).observe(section);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); visible = false; fail(); });

  (async () => {
    try {
      await Promise.race([document.fonts.load('800 100px Anybody', 'LUMN'), new Promise(r => setTimeout(r, 2500))]).catch(() => {});
      drawWord();
      const [alp, ciel, jour] = await Promise.all(['alpage', 'alpage-ciel', 'jour'].map(n => load(`img/${n}.webp`)));
      T.alp = texture(alp); sky = texture(ciel); T.jour = texture(jour);
      wordT = texture(word); meltT = texture(melt);
      T.soir = T.nuit = T.cab = T.jour;
      ready = true; section.classList.add('ready'); wake();
      const [soir, nuit, cab] = await Promise.all(['crepuscule', 'nuit', 'cabine'].map(n => load(`img/${n}.webp`)));
      T.soir = texture(soir); T.nuit = texture(nuit); T.cab = texture(cab);
      window.LUMN_READY = true;
    } catch (err) { console.error(err); fail(); }
  })();

  // Pour les essais : dessine une image précise sans boucle
  window.LUMN_FRAME = (p, t = 6) => { intro = 1; time = t; smooth = null; scrollTo(0, section.offsetTop + p * (section.offsetHeight - innerHeight)); last = performance.now(); draw(last); };
})();
