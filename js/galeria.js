/*
  Galería: un pasillo de costado. El personaje camina, se acerca a los cuadros,
  y al interactuar la cámara se acerca. El último cuadro es la escena de las
  hamacas: al interactuar, la cámara entra en el cuadro y empieza la historia.
*/
(() => {
  const G = window.GALERIA;
  const H = 720;                 // alto del mundo
  const PIES = 676;              // donde pisa el personaje
  const CUADRO_Y = 300;          // centro vertical de los cuadros
  const PRIMERO = 1150, PASO = 660;
  const FINAL_X = PRIMERO + (G.obras.length - 1) * PASO + 960;
  const ANCHO = FINAL_X + 1150;
  const PORTAL_X = ANCHO - 160;    // la puerta al principio, contra el final del museo
  const VEL = 330;               // velocidad al caminar (unidades por segundo)
  const CERCA = 150;             // distancia para poder mirar un cuadro
  const touch = matchMedia('(pointer: coarse)').matches;
  const SILENCIO = new URLSearchParams(location.search).has('silencio');   // ?silencio = todo mudo (para probar)
  const ESCALA_PJ = 0.5;         // tamaño del personaje: unidades por píxel de sus imágenes
  let oscuridadPedida = false;
  function pedirOscuridad() {    // la capa de noche se redibuja cuando cambian los cuadros
    if (oscuridadPedida) return;
    oscuridadPedida = true;
    setTimeout(() => { oscuridadPedida = false; dibujarOscuridad(); }, 60);
  }

  const vista = document.getElementById('vista');
  const mundo = document.getElementById('mundo');
  mundo.style.width = ANCHO + 'px';

  const el = (tag, cls, parent = mundo, attrs = {}) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    Object.assign(e, attrs);
    parent.appendChild(e);
    return e;
  };

  // ---------- arquitectura ----------
  el('div', 'pared'); el('div', 'techo'); el('div', 'riel'); el('div', 'zocalo');
  // piso a cuadros en perspectiva: las líneas van hacia el centro de la pantalla,
  // así que se redibuja cuando se mueve la cámara
  const PISO_Y = 612, PISO_H = H - PISO_Y;
  const piso = el('canvas', 'piso');
  const pctx = piso.getContext('2d');
  const HORIZONTE = 330, PARED_Z = 1000, BALDOSA = 110;
  let pisoCam = null;
  function dibujarPiso() {
    const ancho = vw / s, dpr = Math.min(devicePixelRatio || 1, 2);
    const key = camX.toFixed(2) + '|' + ancho + '|' + s;
    if (key === pisoCam) return;
    pisoCam = key;
    const pw = Math.ceil(ancho * s * dpr), ph = Math.ceil(PISO_H * s * dpr);
    if (piso.width !== pw || piso.height !== ph) { piso.width = pw; piso.height = ph; }
    piso.style.left = camX + 'px'; piso.style.width = ancho + 'px';
    pctx.setTransform(s * dpr, 0, 0, s * dpr, 0, 0);
    const cx = camX + ancho / 2;
    const yDe = z => HORIZONTE + (PISO_Y - HORIZONTE) * PARED_Z / z - PISO_Y;
    const xDe = (u, z) => cx + (u - cx) * PARED_Z / z - camX;
    const i0 = Math.floor((camX - ancho) / BALDOSA), i1 = Math.ceil((camX + 2 * ancho) / BALDOSA);
    for (let k = 0; ; k++) {
      const za = PARED_Z - k * BALDOSA, zb = za - BALDOSA;
      const ya = yDe(za);
      if (ya > PISO_H || zb <= 0) break;
      const yb = yDe(zb);
      for (let i = i0; i < i1; i++) {
        const u = i * BALDOSA;
        pctx.fillStyle = (i + k) % 2 ? '#f8e2c8' : '#e9683c';
        pctx.beginPath();
        pctx.moveTo(xDe(u, za), ya); pctx.lineTo(xDe(u + BALDOSA, za), ya);
        pctx.lineTo(xDe(u + BALDOSA, zb), yb); pctx.lineTo(xDe(u, zb), yb);
        pctx.closePath(); pctx.fill();
      }
    }
    const g = pctx.createLinearGradient(0, 0, 0, 26);          // sombrita donde el piso toca la pared
    g.addColorStop(0, 'rgba(70,35,15,.22)'); g.addColorStop(1, 'rgba(70,35,15,0)');
    pctx.fillStyle = g; pctx.fillRect(0, 0, ancho, 26);
  }

  // cartel de bienvenida pintado en la pared
  const cartel = el('div', 'cartel');
  cartel.style.left = '260px';
  cartel.innerHTML = `<h2></h2><p></p><p class="flecha">${touch ? 'tocá donde quieras ir →' : 'caminá con ← →'}</p>`;
  cartel.querySelector('h2').textContent = G.titulo;
  cartel.querySelector('p').textContent = G.subtitulo;

  // ---------- música ambiente ----------
  // una lista que suena de fondo mientras caminás; el reproductor de abajo a la
  // izquierda la pausa y salta. Adentro de las hamacas se calla (esa escena tiene la suya).
  // sube o baja el volumen de a poco. Con un timer y no con requestAnimationFrame,
  // que se frena si la pestaña no está a la vista y dejaría el fundido a medias.
  function fundir(audio, hasta, ms, alTerminar) {
    clearInterval(audio._fundido);                               // un fundido nuevo cancela al anterior
    const desde = audio.volume, t0 = performance.now();
    const paso = () => {
      const f = Math.min(1, (performance.now() - t0) / ms);
      audio.volume = desde + (hasta - desde) * f;
      if (f >= 1) { clearInterval(audio._fundido); if (alTerminar) alTerminar(); }
    };
    audio._fundido = setInterval(paso, 30);
    paso();
  }
  const LISTA = (G.musica || []).filter(t => t && t.archivo);
  const VOLUMEN = 0.7;
  const ambiente = new Audio();
  ambiente.preload = 'none';
  ambiente.muted = SILENCIO;
  let pista = 0, quiere = false, suspendida = false;
  const fallidas = new Set();
  const repro = document.getElementById('reproductor');
  const reproTema = repro.querySelector('.repro-tema');
  const reproPlay = repro.querySelector('.repro-play');
  const hayMusica = () => LISTA.length > 0 && fallidas.size < LISTA.length;
  const debeSonar = () => quiere && !suspendida && hayMusica();
  function pintarRepro() {
    const suena = !ambiente.paused;
    repro.classList.toggle('sonando', suena);
    repro.classList.toggle('vacio', !hayMusica());
    reproPlay.setAttribute('aria-label', suena ? 'Pausar la música' : 'Poner la música');
    reproTema.textContent = hayMusica() ? (LISTA[pista].tema || 'sin nombre') : 'faltan las canciones';
  }
  function cargar(i) {
    pista = (i + LISTA.length) % LISTA.length;
    ambiente.src = LISTA[pista].archivo;
    pintarRepro();
  }
  function actualizarMusica(callarEn = 600) {       // suena o se calla según lo que corresponde
    if (debeSonar()) {
      if (!ambiente.src) cargar(pista);
      if (ambiente.paused) { ambiente.volume = 0; ambiente.play().catch(() => {}); }
      fundir(ambiente, VOLUMEN, 1200);
    } else if (!ambiente.paused) {
      fundir(ambiente, 0, callarEn, () => { if (!debeSonar()) ambiente.pause(); });
    }
    pintarRepro();
  }
  function saltar(d) {
    if (!hayMusica()) return pintarRepro();
    let i = pista;
    do { i = (i + d + LISTA.length) % LISTA.length; } while (fallidas.has(i));
    cargar(i);
    if (debeSonar()) { ambiente.volume = 0; ambiente.play().catch(() => {}); fundir(ambiente, VOLUMEN, 700); }
  }
  ambiente.addEventListener('ended', () => saltar(1));
  // la canción de las hamacas: entra a la lista recién cuando la escuchás adentro,
  // justo después de la que venía sonando (así al terminar siguen las otras)
  const CANCION_HAMACAS = G.final && G.final.cancion;
  const sonandoHamacas = () => LISTA[pista] === CANCION_HAMACAS && !ambiente.paused;
  function ponerCancionHamacas() {
    if (sonandoHamacas()) { ambiente.loop = true; suspendida = false; fundir(ambiente, 0.9, 1500); return; }   // ya sonaba: sigue
    let i = LISTA.indexOf(CANCION_HAMACAS);
    if (i < 0) {
      i = ambiente.src ? pista + 1 : 0;
      LISTA.splice(i, 0, CANCION_HAMACAS);
      const corridas = [...fallidas].map(f => f >= i ? f + 1 : f);
      fallidas.clear(); corridas.forEach(f => fallidas.add(f));
    }
    clearInterval(ambiente._fundido);
    ambiente.pause();
    cargar(i);
    ambiente.loop = true;                          // adentro se repite; al salir sigue la lista
    quiere = true; suspendida = false;
    ambiente.volume = 0;
    ambiente.play().catch(() => {});
    fundir(ambiente, 0.9, 2500);
  }
  ambiente.addEventListener('error', () => {      // si una canción no está, pasa a la siguiente
    if (!ambiente.src) return;
    fallidas.add(pista);
    if (hayMusica()) saltar(1); else { ambiente.removeAttribute('src'); pintarRepro(); }
  });
  ambiente.addEventListener('play', pintarRepro);
  ambiente.addEventListener('pause', pintarRepro);
  // con el mouse, el botón no se queda con el foco (si no, enter/espacio lo volverían a tocar)
  const tocar = (sel, fn) => repro.querySelector(sel).addEventListener('click', e => { if (e.detail) e.currentTarget.blur(); fn(); });
  tocar('.repro-play', () => { quiere = ambiente.paused; actualizarMusica(); });
  tocar('.repro-ant', () => saltar(-1));
  tocar('.repro-sig', () => saltar(1));
  pintarRepro();

  // ---------- cuadros ----------
  const cuadros = [];
  // cada cuadro tiene una lámpara arriba; de noche prende y proyecta luz
  function lampara(c) {
    c.lampara = el('div', 'lampara');
    c.haz = el('div', 'haz');
    c.haz.innerHTML = '<span></span>';
    const d = (cuadros.length * 0.16 + 0.5).toFixed(2) + 's';
    c.lampara.style.setProperty('--d', d);
    c.haz.style.setProperty('--d', d);
  }
  // lámpara de cuadro en SVG: campana de bronce con tapas redondas, brazo y base
  // contra el marco. Se arma con el ancho justo para que las puntas no se estiren.
  const LAMPARA_ALTO = 36;
  function svgLampara(W, n) {
    const id = 'lp' + n, m = W / 2;
    return `<svg width="${W}" height="${LAMPARA_ALTO}" viewBox="0 0 ${W} ${LAMPARA_ALTO}" aria-hidden="true">
      <defs>
        <linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#f6e2a4"/><stop offset=".38" stop-color="#d1aa55"/>
          <stop offset=".75" stop-color="#94702c"/><stop offset="1" stop-color="#5f4519"/>
        </linearGradient>
        <linearGradient id="${id}t" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#c9a24f"/><stop offset="1" stop-color="#5a4117"/>
        </linearGradient>
        <linearGradient id="${id}a" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#7a5a22"/><stop offset=".45" stop-color="#e2c27a"/><stop offset="1" stop-color="#6e501d"/>
        </linearGradient>
      </defs>
      <rect x="${m - 2.2}" y="14" width="4.4" height="17" fill="url(#${id}a)"/>
      <circle cx="${m}" cy="17.5" r="3.6" fill="url(#${id}t)"/>
      <rect x="${m - 10}" y="29" width="20" height="7" rx="2" fill="url(#${id}t)"/>
      <rect x="3" y="1" width="${W - 6}" height="14" rx="7" fill="url(#${id}b)"/>
      <ellipse cx="7" cy="8" rx="4.2" ry="7" fill="url(#${id}t)"/>
      <ellipse cx="${W - 7}" cy="8" rx="4.2" ry="7" fill="url(#${id}t)"/>
      <rect x="12" y="3.2" width="${W - 24}" height="1.8" rx=".9" fill="#fff7dc" opacity=".75"/>
      <rect x="10" y="13" width="${W - 20}" height="3" rx="1.5" fill="#3d2c10"/>
      <rect class="foco" x="11" y="13.4" width="${W - 22}" height="2.2" rx="1.1" fill="#fff3d4"/>
    </svg>`;
  }
  function ajustarPlaca(c) {
    const w = c.el.offsetWidth, h = c.el.offsetHeight, arriba = CUADRO_Y - h / 2;
    c.w = w; c.h = h;
    c.placa.style.left = (c.x + w / 2 + 44) + 'px';
    c.placa.style.top = Math.round(CUADRO_Y - c.placa.offsetHeight / 2) + 'px';
    if (c.lampara) {
      const lw = Math.round(w * 0.55);
      Object.assign(c.lampara.style, { left: c.x + 'px', top: (arriba - LAMPARA_ALTO) + 'px', width: lw + 'px' });
      if (c.lampara.dataset.w !== String(lw)) { c.lampara.dataset.w = lw; c.lampara.innerHTML = svgLampara(lw, cuadros.indexOf(c) + 1 || cuadros.length + 1); }
      Object.assign(c.haz.style, { left: c.x + 'px', top: (arriba - 22) + 'px', width: Math.round(w * 1.55) + 'px', height: Math.round(h + 150) + 'px' });
    }
    pedirOscuridad();
  }
  G.obras.forEach((o, i) => {
    const x = PRIMERO + i * PASO;
    const obra = el('div', 'obra');
    obra.style.left = x + 'px';
    const pasp = el('div', 'paspartu', el('div', 'marco', obra));
    const c = { i, x, o, el: obra };
    lampara(c);
    const nombre = (o.tipo === 'video' ? 'video ' : 'foto ') + (G.obras.slice(0, i + 1).filter(p => p.tipo === o.tipo).length);
    const prueba = () => {
      const p = el('div', 'media prueba', pasp);
      p.innerHTML = `<strong></strong><span></span>`;
      p.querySelector('strong').textContent = nombre;
      p.querySelector('span').textContent = 'falta ' + o.archivo;
      ajustarPlaca(c);
    };
    const encajar = (w, h) => {
      const k = Math.min(260 / w, 240 / h);
      media.style.width = Math.round(w * k) + 'px';
      media.style.height = Math.round(h * k) + 'px';
      ajustarPlaca(c);
    };
    let media;
    if (o.tipo === 'video') {
      // quieto en su primer cuadro (poster) hasta que te acercás a mirarlo
      media = el('video', 'media', pasp, { muted: true, loop: true, playsInline: true, preload: 'metadata' });
      media.setAttribute('muted', '');
      media.poster = o.poster || o.archivo.replace(/\.mp4$/, '.jpg');
      c.video = media;
      media.addEventListener('loadedmetadata', () => encajar(media.videoWidth, media.videoHeight));
      media.addEventListener('error', () => { media.remove(); prueba(); });
      media.src = o.archivo;
    } else {
      media = el('img', 'media', pasp, { alt: o.titulo || '', decoding: 'async' });
      media.addEventListener('load', () => encajar(media.naturalWidth, media.naturalHeight));
      media.addEventListener('error', () => { media.remove(); prueba(); });
      media.src = o.archivo;
    }
    const placa = el('div', 'placa');
    placa.innerHTML = `<h3></h3><p class="texto"></p>`;
    placa.querySelector('h3').textContent = o.titulo || '';
    placa.querySelector('.texto').textContent = o.texto || '';
    placa.addEventListener('click', e => e.stopPropagation());
    c.placa = placa;
    ajustarPlaca(c);
    cuadros.push(c);
  });

  // el cuadro final: la escena de las hamacas viva adentro del marco
  const obraFinal = el('div', 'obra obra-final');
  obraFinal.style.left = FINAL_X + 'px';
  const pasoFinal = el('div', 'paspartu', el('div', 'marco', obraFinal));
  const previa = el('iframe', '', pasoFinal, { title: 'Verano', loading: 'eager', tabIndex: -1 });
  previa.src = 'hamacas/?embed';
  const placaFinal = el('div', 'placa');
  placaFinal.innerHTML = `<h3></h3><p class="texto"></p>`;
  placaFinal.querySelector('h3').textContent = G.final.titulo;
  placaFinal.querySelector('.texto').textContent = G.final.texto || '';
  const botonEntrar = el('button', 'musica entrar-btn', placaFinal, { type: 'button' });
  // una tecla enter dibujada (la de forma de L)
  const TECLA_ENTER = `<svg class="tecla-enter" viewBox="0 0 46 46" aria-hidden="true">
    <path d="M5 5h36a3 3 0 0 1 3 3v33a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3V26a3 3 0 0 0-3-3H5a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3z" fill="#bfb3a3"/>
    <path d="M5 2h36a3 3 0 0 1 3 3v31a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3V23a3 3 0 0 0-3-3H5a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3z" fill="#fbf8f2" stroke="#2a211b" stroke-width="1.6"/>
    <path d="M34 11v12H22m4-4.5L21.5 23l4.5 4.5" fill="none" stroke="#2a211b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
  botonEntrar.innerHTML = touch ? '<span>tocá acá</span>' : `<span>tocá enter</span>${TECLA_ENTER}`;
  botonEntrar.setAttribute('aria-label', 'Entrar al cuadro');
  placaFinal.addEventListener('click', e => e.stopPropagation());
  const final = { i: -1, x: FINAL_X, o: G.final, el: obraFinal, final: true, placa: placaFinal };
  lampara(final);
  ajustarPlaca(final);
  cuadros.push(final);
  botonEntrar.addEventListener('click', e => { e.stopPropagation(); irA(final, true); });

  // ---------- portal: una puerta violeta al final del museo, te lleva al principio ----------
  // canvas que cubre la puerta y la luz que tira sobre el piso
  const PUERTA_W = 150, PUERTA_H = 300, MARCO = 12;
  const PORTAL_W = 340, PORTAL_TOP = 290, PORTAL_H = H - PORTAL_TOP;
  const portal = el('canvas', 'portal');
  portal.width = PORTAL_W * 2; portal.height = PORTAL_H * 2;
  Object.assign(portal.style, { left: (PORTAL_X - PORTAL_W / 2) + 'px', top: PORTAL_TOP + 'px', width: PORTAL_W + 'px', height: PORTAL_H + 'px' });
  const portalCartel = el('div', 'portal-cartel');
  portalCartel.textContent = 'volver al principio';
  portalCartel.style.left = PORTAL_X + 'px';
  portalCartel.style.top = (PISO_Y - PUERTA_H - MARCO - 34) + 'px';
  const portalCtx = portal.getContext('2d');
  // la puerta en coordenadas del canvas
  const PX0 = PORTAL_W / 2 - PUERTA_W / 2, PY0 = PISO_Y - PORTAL_TOP - PUERTA_H, PX1 = PX0 + PUERTA_W, PY1 = PY0 + PUERTA_H;
  const PCX = PORTAL_W / 2, PCY = PY0 + PUERTA_H * 0.55;
  const COLORES = ['215,200,255', '170,145,255', '255,200,240', '160,225,255'];
  const chispa = (() => {                       // una partícula con brillo, dibujada una vez
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 32, 32);
    return c;
  })();
  const tintes = COLORES.map(col => {           // la chispa en cada color
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d'); x.drawImage(chispa, 0, 0);
    x.globalCompositeOperation = 'source-in'; x.fillStyle = `rgb(${col})`; x.fillRect(0, 0, 32, 32);
    x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.6; x.drawImage(chispa, 8, 8, 16, 16);
    return c;
  });
  const azar = (a, b) => a + Math.random() * (b - a);
  // adentro: giran en espiral hacia el centro de la puerta
  function nuevaAdentro(p = {}, empezando) {
    p.a = azar(0, Math.PI * 2); p.r = empezando ? azar(0.2, 1.4) : azar(1.1, 1.5);
    p.v = azar(0.6, 1.6) * (Math.random() < 0.85 ? 1 : -1);
    p.tam = azar(3, 8); p.t = tintes[Math.floor(Math.random() * tintes.length)];
    p.vida = 0; p.max = azar(1.6, 4);
    return p;
  }
  // afuera: chispas que se escapan por los bordes de la puerta y suben
  function nuevaAfuera(p = {}) {
    const lado = Math.random();
    p.x = lado < 0.35 ? PX0 + azar(-4, 4) : lado < 0.7 ? PX1 + azar(-4, 4) : azar(PX0, PX1);
    p.y = lado < 0.7 ? azar(PY0 + 20, PY1) : PY0 + azar(-4, 4);
    p.vx = (p.x < PCX ? -1 : 1) * azar(4, 18); p.vy = -azar(10, 32);
    p.tam = azar(2.5, 6); p.t = tintes[Math.floor(Math.random() * tintes.length)];
    p.vida = 0; p.max = azar(1.2, 2.8);
    return p;
  }
  const adentro = Array.from({ length: 150 }, () => nuevaAdentro({}, true));
  const afuera = Array.from({ length: 36 }, () => Object.assign(nuevaAfuera(), { vida: azar(0, 2) }));
  let portalGiro = 0, portalAntes = 0, rafaga = 0;
  function dibujarPortal(now) {
    const dt = Math.min(0.05, (now - (portalAntes || now)) / 1000); portalAntes = now;
    portalGiro += dt;
    rafaga = Math.max(0, rafaga - dt * 1.2);
    const x = portalCtx;
    x.setTransform(2, 0, 0, 2, 0, 0);
    x.globalCompositeOperation = 'source-over';
    x.globalAlpha = 1;
    x.clearRect(0, 0, PORTAL_W, PORTAL_H);
    const pulso = 0.85 + Math.sin(portalGiro * 2.4) * 0.08 + rafaga * 0.3;
    // la luz que sale por la puerta y cae sobre el piso
    let g = x.createLinearGradient(0, PY1, 0, PORTAL_H);
    g.addColorStop(0, `rgba(150,120,255,${0.5 * pulso})`); g.addColorStop(1, 'rgba(150,120,255,0)');
    x.fillStyle = g;
    x.beginPath(); x.moveTo(PX0, PY1); x.lineTo(PX1, PY1); x.lineTo(PORTAL_W - 8, PORTAL_H); x.lineTo(8, PORTAL_H); x.fill();
    // halo alrededor de la puerta
    x.save();
    x.shadowColor = `rgba(140,105,255,${0.9 * pulso})`; x.shadowBlur = 34;
    x.fillStyle = '#2a1648';
    x.fillRect(PX0 - MARCO, PY0 - MARCO, PUERTA_W + MARCO * 2, PUERTA_H + MARCO);
    x.restore();
    // marco
    g = x.createLinearGradient(PX0 - MARCO, 0, PX1 + MARCO, 0);
    g.addColorStop(0, '#24123f'); g.addColorStop(0.5, '#4a2a80'); g.addColorStop(1, '#1d0f34');
    x.fillStyle = g;
    x.fillRect(PX0 - MARCO, PY0 - MARCO, PUERTA_W + MARCO * 2, PUERTA_H + MARCO);
    x.fillStyle = 'rgba(200,180,255,0.35)';
    x.fillRect(PX0 - MARCO, PY0 - MARCO, PUERTA_W + MARCO * 2, 2);
    // adentro de la puerta
    x.save();
    x.beginPath(); x.rect(PX0, PY0, PUERTA_W, PUERTA_H); x.clip();
    g = x.createRadialGradient(PCX, PCY, 0, PCX, PCY, PUERTA_H * 0.62);
    g.addColorStop(0, '#fbf8ff'); g.addColorStop(0.22, '#c8b4ff'); g.addColorStop(0.55, '#7a55ec'); g.addColorStop(1, '#2b1562');
    x.fillStyle = g; x.fillRect(PX0, PY0, PUERTA_W, PUERTA_H);
    x.globalCompositeOperation = 'lighter';
    x.translate(PCX, PCY);
    for (let i = 0; i < 4; i++) {                     // remolino
      x.save();
      x.rotate(portalGiro * (0.8 + i * 0.3) * (i % 2 ? -1 : 1) + i * 1.7);
      x.scale(1, 1.9);
      x.strokeStyle = `rgba(235,225,255,${(0.2 - i * 0.035) * pulso})`; x.lineWidth = 7 - i * 1.4;
      x.beginPath(); x.arc(0, 0, 22 + i * 15, 0, Math.PI * 1.15); x.stroke();
      x.restore();
    }
    x.setTransform(2, 0, 0, 2, 0, 0);
    for (const p of adentro) {
      p.vida += dt; p.a += p.v * dt * (1 + rafaga * 3); p.r -= dt * (0.15 + rafaga * 0.8);
      if (p.r < 0.1 || p.vida > p.max) nuevaAdentro(p);
      const alfa = Math.sin(Math.PI * Math.min(1, p.vida / p.max)) * Math.min(1, p.r * 1.6);
      if (alfa <= 0) continue;
      x.globalAlpha = alfa;
      const px = PCX + Math.cos(p.a) * PUERTA_W * 0.5 * p.r, py = PCY + Math.sin(p.a) * PUERTA_H * 0.5 * p.r;
      x.drawImage(p.t, px - p.tam / 2, py - p.tam / 2, p.tam, p.tam);
    }
    x.restore();
    // chispas que se escapan
    x.globalCompositeOperation = 'lighter';
    for (const p of afuera) {
      p.vida += dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.vida > p.max) nuevaAfuera(p);
      x.globalAlpha = Math.sin(Math.PI * Math.min(1, p.vida / p.max)) * 0.9;
      x.drawImage(p.t, p.x - p.tam / 2, p.y - p.tam / 2, p.tam, p.tam);
    }
    x.globalAlpha = 1;
  }
  // entrar al portal: un destello y aparecen al principio del museo
  const destello = el('div', '', document.body, { id: 'destello' });
  function viajar() {
    estado = 'viajando';
    pj.destino = null; pj.alLlegar = null; teclas.izq = teclas.der = false;
    rafaga = 1;
    burbuja.classList.remove('ver');
    destello.classList.add('ver');
    setTimeout(() => {
      pj.x = 560; pj.dir = 1; ella.x = pj.x - SEPARA; ella.dir = 1;
      camX = camDestino(); aplicarCam();
      destello.classList.remove('ver');
      estado = 'pasear';
    }, 750);
  }

  if (document.fonts) document.fonts.ready.then(() => cuadros.forEach(ajustarPlaca));

  // ---------- decoración entre cuadros ----------
  const PLANTA = `<svg viewBox="0 0 110 210" aria-hidden="true">
    <path d="M55 120 C30 90 8 96 6 70 C26 66 44 84 55 112Z" fill="#4f7a3a"/>
    <path d="M55 118 C70 80 96 86 104 58 C82 54 64 78 55 110Z" fill="#5f8c45"/>
    <path d="M55 124 C46 74 54 40 62 14 C76 44 68 86 58 122Z" fill="#6c9a4f"/>
    <path d="M55 128 C34 112 20 124 12 108 C30 100 46 110 55 124Z" fill="#41682f"/>
    <path d="M28 128 h54 l-7 72 h-40z" fill="#b8673f"/>
    <path d="M24 124 h62 v12 h-62z" fill="#c97a4f"/>
    <ellipse cx="55" cy="202" rx="34" ry="5" fill="rgba(50,30,15,.25)"/></svg>`;
  const BANCO = `<svg viewBox="0 0 220 64" aria-hidden="true">
    <ellipse cx="110" cy="60" rx="104" ry="5" fill="rgba(50,30,15,.22)"/>
    <rect x="18" y="22" width="12" height="38" fill="#3b2a1f"/><rect x="190" y="22" width="12" height="38" fill="#3b2a1f"/>
    <rect x="4" y="10" width="212" height="14" rx="3" fill="#7a5233"/><rect x="4" y="10" width="212" height="4" rx="2" fill="#93683f"/></svg>`;
  cuadros.slice(0, -1).forEach((c, k) => {
    const mid = c.x + (k === cuadros.length - 2 ? 480 : PASO / 2);
    const d = el('div', k % 3 === 1 ? 'banco' : 'planta');
    d.innerHTML = k % 3 === 1 ? BANCO : PLANTA;
    d.style.left = mid + 'px';
  });

  // ---------- personajes ----------
  // cada uno por partes (cuerpo + piernas), con la cadera centrada en cada imagen,
  // así se alinean solos. 'solape' es cuánto baja el cuerpo sobre las piernas.
  const PARTES = { cuerpo: 'cuerpo', espalda: 'cuerpo-espalda', piernasQuieta: 'piernas-quieta', piernasPaso: 'piernas-paso', piernasCruce: 'piernas-cruce' };
  // cada parte es su propia <img>, cargada una sola vez; caminar sólo cambia cuál se ve
  // (cambiar el src en cada paso obliga al navegador a volver a buscarla y puede quedar vacía)
  function crearPersonaje(def, z, adelante) {
    const p = { x: 560, dir: 1, ciclo: 0, def, imgs: {}, visible: {} };
    const esc = ESCALA_PJ * (def.escala || 1);
    p.el = el('div', 'pj');
    p.el.style.zIndex = z;
    p.el.style.top = (PIES + adelante) + 'px';
    p.el.innerHTML = '<div class="pj-sombra"></div><div class="pj-giro"><div class="pj-arriba"></div><div class="pj-abajo"></div></div>';
    p.giro = p.el.querySelector('.pj-giro');
    p.arriba = p.el.querySelector('.pj-arriba');
    const abajo = p.el.querySelector('.pj-abajo');
    p.arriba.style.marginBottom = -(def.solape * esc) + 'px';
    for (const [k, archivo] of Object.entries(PARTES)) {
      const im = document.createElement('img');
      im.alt = '';
      im.decoding = 'sync';
      im.onload = () => { im.style.width = im.naturalWidth * esc + 'px'; };
      im.src = `${def.carpeta}/${archivo}.png`;
      (k === 'cuerpo' || k === 'espalda' ? p.arriba : abajo).appendChild(im);
      p.imgs[k] = im;
    }
    return p;
  }
  function ponerParte(p, lugar, k) {
    const antes = p.visible[lugar];
    if (antes === k) return;
    if (antes) p.imgs[antes].classList.remove('ver');
    p.imgs[k].classList.add('ver');
    p.visible[lugar] = k;
  }
  // camina: sólo se turnan las piernas, el cuerpo queda quieto; mirando un cuadro, de espaldas
  function animar(p, mov, mirando, dt) {
    let piernas = 'piernasQuieta';
    if (mov) {
      p.ciclo += dt * 9;
      const f = Math.floor(p.ciclo) % 4;
      piernas = f % 2 === 0 ? 'piernasPaso' : 'piernasCruce';
    } else p.ciclo = 0;
    ponerParte(p, 'arriba', mirando && !mov ? 'espalda' : 'cuerpo');
    ponerParte(p, 'abajo', piernas);
    p.giro.style.transform = `translateX(-50%) scaleX(${p.dir})`;
    p.el.style.left = p.x + 'px';
  }
  const [defEl, defElla] = G.personajes;
  const ella = crearPersonaje(defElla, 6, 10);   // ella va al lado, un poco más cerca de la cámara
  const SEPARA = 74;                              // cuánto atrás camina ella

  // ---------- noche: la sala se oscurece salvo donde iluminan las lámparas ----------
  const OSC_RES = 0.5;
  const oscuridad = el('canvas', 'oscuridad');
  oscuridad.width = Math.ceil(ANCHO * OSC_RES); oscuridad.height = Math.ceil(H * OSC_RES);
  oscuridad.style.width = ANCHO + 'px';
  function dibujarOscuridad() {
    const o = oscuridad.getContext('2d');
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.globalCompositeOperation = 'source-over';
    o.clearRect(0, 0, oscuridad.width, oscuridad.height);
    o.fillStyle = 'rgba(9, 10, 24, 0.82)';
    o.fillRect(0, 0, oscuridad.width, oscuridad.height);
    o.globalCompositeOperation = 'destination-out';
    o.scale(OSC_RES, OSC_RES);
    if ('filter' in o) o.filter = 'blur(6px)';         // bordes sin escalones
    const hueco = (x, y, rx, ry, a) => {
      o.save(); o.translate(x, y); o.scale(rx, ry);
      const g = o.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.6, `rgba(0,0,0,${a * 0.85})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      o.fillStyle = g; o.beginPath(); o.arc(0, 0, 1, 0, Math.PI * 2); o.fill(); o.restore();
    };
    // luz de cuadro: un baño corto que sale de la lámpara, cubre el cuadro y se apaga
    // apenas debajo (no llega al piso). Varias pasadas apiladas = bordes suaves.
    const bano = (x, arriba, abajo, ancho0, ancho1) => {
      for (let i = 0; i < 5; i++) {
        const ext = i * 16;
        const g = o.createLinearGradient(0, arriba, 0, abajo);
        g.addColorStop(0, 'rgba(0,0,0,0.34)');
        g.addColorStop(0.6, 'rgba(0,0,0,0.26)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        o.fillStyle = g;
        o.beginPath();
        o.moveTo(x - ancho0 / 2 - ext * 0.25, arriba); o.lineTo(x + ancho0 / 2 + ext * 0.25, arriba);
        o.lineTo(x + ancho1 / 2 + ext, abajo); o.lineTo(x - ancho1 / 2 - ext, abajo);
        o.fill();
      }
    };
    for (const c of cuadros) {
      if (!c.w) continue;
      bano(c.x, CUADRO_Y - c.h / 2 - 18, CUADRO_Y + c.h / 2 + 70, c.w * 0.55, c.w * 1.15);
      hueco(c.x, CUADRO_Y - c.h * 0.1, c.w * 0.55, c.h * 0.48, 0.5);  // lo más fuerte, arriba del cuadro
      hueco(c.x, 656, c.w * 0.75, 30, 0.22);                           // un charquito de luz en el piso
      const pl = c.placa;                                              // la placa, con su luz suave propia
      hueco(pl.offsetLeft + pl.offsetWidth / 2, pl.offsetTop + pl.offsetHeight / 2, pl.offsetWidth * 0.78, pl.offsetHeight * 0.85, 0.62);
    }
    hueco(560, 300, 420, 220, 0.45);                                    // el cartel de la entrada
    hueco(PORTAL_X, PISO_Y - PUERTA_H / 2, PUERTA_W * 1.1, PUERTA_H * 0.75, 0.35);   // la puerta ilumina la pared
    hueco(PORTAL_X, 660, 150, 40, 0.35);                                             // y el piso
    // la puerta misma brilla entera (queda detrás de los personajes, que pasan por delante)
    o.fillStyle = '#000';
    o.fillRect(PORTAL_X - PUERTA_W / 2 - MARCO, PISO_Y - PUERTA_H - MARCO, PUERTA_W + MARCO * 2, PUERTA_H + MARCO);
  }
  const burbuja = el('div', '', mundo, { id: 'burbuja' });

  const pj = Object.assign(crearPersonaje(defEl, 5, 0), { destino: null, alLlegar: null, mirando: false });
  ella.x = pj.x - SEPARA;

  // ---------- cámara ----------
  let s = 1, offY = 0, vw = 0, vh = 0, camX = 0;
  let estado = 'intro';          // intro | pasear | cerca | adentro
  let actual = null;
  function medir() {
    vw = innerWidth; vh = innerHeight;
    s = Math.min(vh / H, vw / 760);
    offY = (vh - H * s) / 2;
    document.getElementById('girar').hidden = !(touch && vh > vw);
  }
  function camDestino() {
    const ancho = vw / s;
    return Math.max(0, Math.min(ANCHO - ancho, pj.x - ancho * 0.42));
  }
  function aplicarCam() {
    mundo.style.transform = `translate(${-camX * s}px, ${offY}px) scale(${s})`;
    dibujarPiso();
  }
  addEventListener('resize', () => {
    medir();
    if (estado === 'cerca' || estado === 'adentro') enfocar(actual, false);
    else { camX = camDestino(); aplicarCam(); }
  });
  medir(); camX = camDestino(); aplicarCam();

  // ---------- acercarse a un cuadro ----------
  // de cerca se ve el cuadro con su placa de la pared (con la lámpara arriba)
  function enfocar(c, animar = true) {
    const w = c.el.offsetWidth, h = c.el.offsetHeight;
    let k, bx, by, cx, cy;
    if (c.final && estado === 'adentro') {
      const f = c.el.querySelector('iframe');
      k = s * Math.max(vw / (f.offsetWidth * s), vh / (f.offsetHeight * s)) * 1.01;
      bx = c.x; by = CUADRO_Y; cx = vw / 2; cy = vh / 2;
    } else {
      const pl = c.placa;
      const izq = c.x - w / 2, der = pl.offsetLeft + pl.offsetWidth;
      const arr = Math.min(CUADRO_Y - h / 2 - 34, pl.offsetTop), aba = Math.max(CUADRO_Y + h / 2, pl.offsetTop + pl.offsetHeight);
      const barra = 64, boton = 70;            // lo que ocupan la barra de arriba y el botón de volver
      const libreW = vw * 0.9, libreH = vh - barra - boton;
      k = Math.min(libreW / (der - izq), libreH / (aba - arr));
      bx = (izq + der) / 2; by = (arr + aba) / 2;
      cx = vw / 2; cy = barra + libreH / 2;
    }
    mundo.style.transition = animar ? `transform ${c.final && estado === 'adentro' ? 2.1 : 1.1}s cubic-bezier(.65,0,.35,1)` : 'none';
    mundo.style.transform = `translate(${cx - bx * k}px, ${cy - by * k}px) scale(${k})`;
  }
  function mirar(c) {
    if (estado !== 'pasear') return;
    actual = c;
    pj.mirando = true; pj.destino = null;
    if (c.final) return entrar(c);
    estado = 'cerca';
    enfocar(c);
    if (c.video) { c.video.currentTime = 0; c.video.play().catch(() => {}); }
    clearTimeout(timerNitido);
    timerNitido = setTimeout(() => { if (estado === 'cerca') mundo.classList.add('nitido'); }, 1150);
    document.body.classList.add('cerca');
    ayuda.classList.add('chau');
    mostrarVolver(touch ? 'volver a la galería' : 'volver a la galería <kbd>esc</kbd>', 0);
  }
  function alejarse() {
    if (estado !== 'cerca') return;
    if (actual && actual.video) { const v = actual.video; v.pause(); setTimeout(() => { if (v.paused) v.currentTime = 0; }, 1100); }
    document.body.classList.remove('cerca');
    ocultarVolver();
    volverAPasear();
  }
  let timerNitido = 0;
  function volverAPasear() {
    clearTimeout(timerNitido);
    mundo.classList.remove('nitido');
    estado = 'volviendo';
    camX = camDestino();
    mundo.style.transition = 'transform 1.1s cubic-bezier(.65,0,.35,1)';
    aplicarCam();
    setTimeout(() => { mundo.style.transition = 'none'; estado = 'pasear'; pj.mirando = false; }, 1100);
  }
  // botón de volver: de cerca va abajo; adentro de las hamacas aparece después de un rato
  const volver = document.getElementById('volver');
  let timerVolver = 0;
  function mostrarVolver(html, demora) {
    clearTimeout(timerVolver);
    timerVolver = setTimeout(() => {
      volver.innerHTML = html;
      volver.hidden = false;
      requestAnimationFrame(() => volver.classList.add('ver'));
    }, demora);
  }
  function ocultarVolver() {
    clearTimeout(timerVolver);
    volver.classList.remove('ver');
    setTimeout(() => { if (!volver.classList.contains('ver')) volver.hidden = true; }, 800);
  }

  // ---------- entrar al cuadro de las hamacas ----------
  // la historia de las hamacas sigue andando: una vez que empieza, el cuadro y la
  // pantalla completa la retoman desde el mismo momento (no vuelve a empezar)
  let inmersion = null, historiaDesde = null, discoPuesto = false;
  const momento = () => (performance.now() - historiaDesde) / 1000;
  function entrar(c) {
    estado = 'adentro';
    if (sonandoHamacas()) ponerCancionHamacas();  // ya suena la de adentro: que siga
    else {
      suspendida = true; actualizarMusica(1600);  // la del salón se va apagando de a poco
      // si el disco ya estaba puesto, su canción entra cuando termina de apagarse la otra
      if (discoPuesto) setTimeout(() => { if (estado === 'adentro') ponerCancionHamacas(); }, 1700);
    }
    burbuja.classList.remove('ver');
    enfocar(c);
    inmersion = document.createElement('iframe');
    inmersion.id = 'inmersion';
    inmersion.title = 'Verano';
    const cargada = new Promise(r => inmersion.addEventListener('load', r, { once: true }));
    inmersion.src = 'hamacas/?embed';
    document.body.appendChild(inmersion);
    const zoom = new Promise(r => setTimeout(r, 2100));
    const esta = inmersion;                 // si salís antes de que cargue, este ya no es el de ahora
    Promise.all([cargada, zoom]).then(() => {
      if (estado !== 'adentro' || inmersion !== esta) return;
      esta.classList.add('ver');
      setTimeout(() => {
        if (estado !== 'adentro' || inmersion !== esta) return;
        if (historiaDesde === null) {
          historiaDesde = performance.now();
          esta.contentWindow.postMessage({ hamacas: 'empezar' }, '*');
        } else esta.contentWindow.postMessage({ hamacas: 'seguirDesde', st: momento() }, '*');
        previa.contentWindow.postMessage({ hamacas: 'pausa' }, '*');
        esta.focus();
      }, 700);
      mostrarVolver('volver a la galería', 6000);
    });
  }
  function salir() {
    if (estado !== 'adentro') return;
    ocultarVolver();
    // el cuadro sigue la historia desde donde la dejaste
    if (historiaDesde !== null) previa.contentWindow.postMessage({ hamacas: 'seguirDesde', st: momento() }, '*');
    previa.contentWindow.postMessage({ hamacas: 'sigue' }, '*');
    ambiente.loop = false;                          // si sonaba la de adentro, sigue; al terminar, las otras
    if (suspendida) { suspendida = false; setTimeout(actualizarMusica, 900); }   // saliste antes de que sonara
    const f = inmersion; inmersion = null;
    f.classList.remove('ver');
    setTimeout(() => f.remove(), 900);
    setTimeout(volverAPasear, 300);
  }
  volver.addEventListener('click', e => { e.stopPropagation(); if (estado === 'cerca') alejarse(); else salir(); });
  addEventListener('message', e => {
    if (!e.data || e.data.hamacas !== 'musica') return;
    discoPuesto = true;                              // (también si cayó en el cuadro, de afuera)
    if (estado === 'adentro' && CANCION_HAMACAS) ponerCancionHamacas();
  });

  // ---------- caminar ----------
  const teclas = { izq: false, der: false };
  function cercano() {
    let mejor = null, d = CERCA;
    for (const c of cuadros) { const dd = Math.abs(c.x - pj.x); if (dd < d) { d = dd; mejor = c; } }
    return mejor;
  }
  function irA(c, mirarAlLlegar) {
    if (estado !== 'pasear') return;
    pj.destino = Math.max(200, Math.min(ANCHO - 200, c.x - 20));
    pj.alLlegar = mirarAlLlegar ? () => mirar(c) : null;
  }
  function interactuar() {
    if (estado === 'cerca') return alejarse();
    if (estado !== 'pasear') return;
    const c = cercano();
    if (c) mirar(c);
  }

  addEventListener('keydown', e => {
    if (estado === 'intro') { if (e.key === 'Enter' || e.key === ' ') empezar(); return; }
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { teclas.izq = true; pj.destino = null; }
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { teclas.der = true; pj.destino = null; }
    else if (e.key === 'Enter' || e.key === 'e' || e.key === 'E' || e.key === ' ') { e.preventDefault(); interactuar(); }
    else if (e.key === 'Escape') { if (estado === 'cerca') alejarse(); else if (estado === 'adentro') salir(); }
  });
  addEventListener('keyup', e => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') teclas.izq = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') teclas.der = false;
  });
  vista.addEventListener('click', e => {
    if (estado === 'cerca') return alejarse();
    if (estado !== 'pasear') return;
    const obra = e.target.closest('.obra');
    if (obra) { const c = cuadros.find(c => c.el === obra); if (Math.abs(c.x - pj.x) < CERCA) mirar(c); else irA(c, true); return; }
    if (e.target === burbuja) { const c = cercano(); if (c) mirar(c); return; }
    const wx = camX + e.clientX / s;
    pj.destino = Math.max(200, Math.min(ANCHO - 200, wx));
    pj.alLlegar = null;
  });

  // ---------- luna: apaga las luces y prende las lámparas ----------
  const luna = document.getElementById('luna');
  luna.addEventListener('click', e => {
    e.stopPropagation();
    const noche = document.body.classList.toggle('noche');
    if (noche) nocheDesde = performance.now(); else nocheHasta = performance.now();
    luna.setAttribute('aria-pressed', noche);
    luna.setAttribute('aria-label', noche ? 'Prender las luces' : 'Apagar las luces');
  });

  // ---------- rayos de luz de las lámparas ----------
  // un canvas WebGL sobre la sala (js/rayos.js). Cada lámpara prende con su
  // demora y un parpadeo, igual que el foco en CSS. Sin WebGL2 queda el haz de CSS.
  const lienzoRayos = el('canvas', 'rayos', vista);
  const rayos = window.Rayos ? window.Rayos(lienzoRayos) : null;
  if (!rayos) document.body.classList.add('sin-rayos');
  let nocheDesde = -1, nocheHasta = -1;
  const PARPADEO = [[0, 0], [0.14, 1], [0.25, 0.2], [0.38, 1], [0.49, 0.5], [0.7, 1]];
  function encendido(t) {                         // t: segundos desde que le toca prender
    if (t < 0) return 0;
    let v = 0;
    for (const [k, val] of PARPADEO) if (t >= k) v = val;
    return v;
  }
  function dibujarRayos(now) {
    if (!rayos) return;
    const noche = document.body.classList.contains('noche');
    const apagando = !noche && nocheHasta > 0 && now - nocheHasta < 600;
    if (!noche && !apagando) { rayos.dibujar([], 0); return; }
    const m = new DOMMatrix(getComputedStyle(mundo).transform);   // sigue también al zoom animado
    const k = m.a, lista = [];
    const salida = apagando ? 1 - (now - nocheHasta) / 600 : 1;
    for (const c of cuadros) {
      if (!c.w) continue;
      const sx = c.x * k + m.e;
      if (sx < -c.w * k * 2 || sx > vw + c.w * k * 2) continue;
      const d = parseFloat(c.lampara.style.getPropertyValue('--d'));
      const fuerza = (noche ? encendido((now - nocheDesde) / 1000 - d) : 1) * salida;
      if (fuerza <= 0) continue;
      const arriba = CUADRO_Y - c.h / 2 - 22;
      const abajo = CUADRO_Y + c.h / 2 + 70;   // el haz se apaga apenas debajo del cuadro
      lista.push({ x: sx, y: (arriba - 40) * k + m.f, corte: (arriba + 6) * k + m.f, alcance: (abajo - arriba + 40) * k, abre: 0.13, fuerza: fuerza * 0.8 });
    }
    rayos.dibujar(lista, now / 1000 * 0.45);
  }

  // ---------- intro ----------
  const intro = document.getElementById('intro');
  intro.querySelector('.intro-titulo').textContent = G.titulo;
  intro.querySelector('.intro-sub').textContent = G.subtitulo;
  if (touch) document.getElementById('entrar').textContent = 'subí el volumen y tocá acá';
  const ayuda = document.getElementById('ayuda');
  function empezar() {
    if (estado !== 'intro') return;
    estado = 'pasear';
    intro.classList.add('chau');
    setTimeout(() => intro.remove(), 1000);
    quiere = true; actualizarMusica();            // con este toque el navegador ya deja sonar la música
    repro.hidden = false;
    ayuda.textContent = touch ? 'tocá donde quieras ir · tocá un cuadro para mirarlo' : '← → para caminar · enter para mirar un cuadro';
    ayuda.hidden = false;
    setTimeout(() => ayuda.classList.add('chau'), 7000);
  }
  intro.addEventListener('click', empezar);

  // ---------- loop ----------
  let ultimo = performance.now(), previaPausada = false, chequeo = 0;
  function loop(now) {
    const dt = Math.min(0.05, (now - ultimo) / 1000); ultimo = now;
    let mov = 0;
    if (estado === 'pasear') {
      if (teclas.izq !== teclas.der) mov = teclas.der ? 1 : -1;
      else if (pj.destino !== null) {
        const d = pj.destino - pj.x;
        if (Math.abs(d) < 6) { pj.destino = null; const f = pj.alLlegar; pj.alLlegar = null; if (f) f(); }
        else mov = Math.sign(d);
      }
      if (mov) { pj.x = Math.max(200, Math.min(ANCHO - 200, pj.x + mov * VEL * dt)); pj.dir = mov; }
      if (pj.x >= PORTAL_X - 40) viajar();
      camX += (camDestino() - camX) * Math.min(1, dt * 4);
      aplicarCam();
    }

    animar(pj, mov, pj.mirando, dt);
    // ella lo sigue, un pasito atrás
    const dd = pj.x - pj.dir * SEPARA - ella.x;
    let movElla = 0;
    if (Math.abs(dd) > 3) {
      movElla = Math.sign(dd);
      ella.x += movElla * Math.min(Math.abs(dd), VEL * (Math.abs(dd) > 50 ? 1.3 : 1) * dt);
      ella.dir = movElla;
    } else ella.dir = pj.dir;
    animar(ella, movElla, pj.mirando, dt);
    if (mov) ayuda.classList.add('chau');

    // burbuja "mirar" sobre la cabeza cuando está cerca de un cuadro
    const c = estado === 'pasear' && !mov ? cercano() : null;
    burbuja.classList.toggle('ver', !!c);
    if (c) {
      burbuja.textContent = c.final ? (touch ? 'tocá para entrar' : 'enter para entrar') : (touch ? 'tocá para mirar' : 'enter para mirar');
      burbuja.style.left = pj.x + 'px';
      burbuja.style.top = (PIES - 276) + 'px';
    }

    // la escena de las hamacas sólo se dibuja cuando está cerca
    if (now - chequeo > 500 && estado !== 'adentro') {
      chequeo = now;
      const lejos = Math.abs(camX + vw / s / 2 - FINAL_X) > vw / s + 600;
      if (lejos !== previaPausada && previa.contentWindow) {
        previaPausada = lejos;
        previa.contentWindow.postMessage({ hamacas: lejos ? 'pausa' : 'sigue' }, '*');
      }
    }
    dibujarRayos(now);
    if (Math.abs(camX + vw / s / 2 - PORTAL_X) < vw / s) dibujarPortal(now); else portalAntes = 0;
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // para probar desde la consola: galeria.ir(3) lleva al cuadro 3
  window.galeria = { alPortal: () => { pj.x = PORTAL_X - 70; ella.x = pj.x - SEPARA; camX = camDestino(); aplicarCam(); }, ir: n => { pj.x = cuadros[n].x - 20; ella.x = pj.x - SEPARA; camX = camDestino(); aplicarCam(); }, cuadros, mirar, ambiente, get estado() { return estado; } };
})();
