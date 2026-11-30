/* Peek Hole — script unico, nessuna libreria. Tutto gira con requestAnimationFrame solo quando serve. */
(() => {
  const d = document, root = d.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---- Barra di avanzamento, nav, hook, scorrimento orizzontale: un solo listener ---- */
  const bar = d.querySelector('.progress');
  const nav = d.querySelector('.nav');
  const hook = d.querySelector('.hook');
  const scene = hook && hook.querySelector('.hook__stage');
  const jobs = d.querySelector('.jobs');
  const track = jobs && jobs.querySelector('.jobs__track');
  let jobsSpan = 0, ticking = false;

  const sizeJobs = () => {
    if (!jobs) return;
    const horizontal = !reduce && innerWidth > 760;
    if (!horizontal) { jobs.style.height = ''; track.style.transform = ''; jobsSpan = 0; return; }
    jobsSpan = Math.max(0, track.scrollWidth - innerWidth);
    jobs.style.height = (innerHeight + jobsSpan) + 'px';
  };

  const frame = () => {
    ticking = false;
    const y = scrollY, max = root.scrollHeight - innerHeight;
    if (bar) bar.style.setProperty('--read', max > 0 ? (y / max).toFixed(4) : 0);
    if (nav) nav.classList.toggle('is-solid', y > (hook ? innerHeight * 1.2 : 20));

    if (hook && !reduce) {
      const r = hook.getBoundingClientRect();
      const p = clamp(-r.top / (hook.offsetHeight - innerHeight), 0, 1);
      // il buco cresce lentamente all'inizio e poi si apre del tutto
      const e = p * p * (3 - 2 * p);
      const vmin = Math.min(innerWidth, innerHeight);
      const hole = 0.22 * vmin + e * Math.max(innerWidth, innerHeight) * 9;
      scene.style.setProperty('--hole', hole.toFixed(1) + 'px');
      scene.style.setProperty('--p', p.toFixed(3));
      scene.style.setProperty('--copy', clamp((p - 0.55) / 0.3, 0, 1).toFixed(3));
      const psst = scene.querySelector('.hook__psst'), hint = scene.querySelector('.hook__hint');
      if (psst) psst.style.opacity = clamp(1 - p * 4, 0, 1);
      if (hint) hint.style.opacity = clamp(1 - p * 6, 0, 1);
    }

    if (jobs && jobsSpan > 0) {
      const r = jobs.getBoundingClientRect();
      const p = clamp(-r.top / (jobs.offsetHeight - innerHeight), 0, 1);
      track.style.transform = `translate3d(${(-p * jobsSpan).toFixed(1)}px,0,0)`;
      jobs.style.setProperty('--jp', p.toFixed(3));
    }
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', () => { sizeJobs(); onScroll(); });
  addEventListener('load', () => { sizeJobs(); onScroll(); });
  sizeJobs(); frame();

  /* ---- Menu mobile ---- */
  const burger = d.querySelector('.nav__burger');
  if (burger) {
    burger.addEventListener('click', () => {
      const open = nav.classList.toggle('is-open');
      burger.setAttribute('aria-expanded', open);
    });
    nav.querySelectorAll('.nav__links a').forEach(a => a.addEventListener('click', () => {
      nav.classList.remove('is-open'); burger.setAttribute('aria-expanded', 'false');
    }));
  }

  /* ---- Mappamondo a puntini ---- */
  const globe = d.querySelector('[data-globe]');
  if (globe && window.PH_LAND) {
    const cv = globe.querySelector('canvas'), ctx = cv.getContext('2d');
    const L = window.PH_LAND, N = L.length / 2;
    const rad = Math.PI / 180;
    const lat = new Float32Array(N), lon = new Float32Array(N);
    for (let i = 0; i < N; i++) { lat[i] = L[i * 2] * rad; lon[i] = L[i * 2 + 1] * rad; }
    const hub = { n: 'Italia', la: 41.9, lo: 12.5 };
    const pins = [
      { n: 'Spagna', la: 40.4, lo: -3.7, left: true },
      { n: 'Miami', la: 25.8, lo: -80.2 },
      { n: 'Messico', la: 19.4, lo: -99.1 },
      { n: 'Argentina', la: -34.6, lo: -58.4 },
    ];
    let rot = -10, tilt = -18, w = 0, h = 0, R = 0, dpr = 1, visible = false, dragX = null, last = 0;

    const resize = () => {
      dpr = Math.min(2, devicePixelRatio || 1);
      const s = globe.clientWidth;
      w = h = s; cv.width = cv.height = Math.round(s * dpr);
      R = s * 0.42;
    };
    const proj = (la, lo) => {
      const l = lo + rot * rad, t = tilt * rad;
      const x = Math.cos(la) * Math.sin(l);
      const y0 = Math.sin(la), z0 = Math.cos(la) * Math.cos(l);
      const y = y0 * Math.cos(t) - z0 * Math.sin(t);
      const z = y0 * Math.sin(t) + z0 * Math.cos(t);
      return [w / 2 + x * R, h / 2 - y * R, z];
    };
    // arco sul globo (interpolazione sferica) dall'Italia a ogni punto
    const arcPts = (a, b, k) => {
      const A = [Math.cos(a.la*rad)*Math.cos(a.lo*rad), Math.cos(a.la*rad)*Math.sin(a.lo*rad), Math.sin(a.la*rad)];
      const B = [Math.cos(b.la*rad)*Math.cos(b.lo*rad), Math.cos(b.la*rad)*Math.sin(b.lo*rad), Math.sin(b.la*rad)];
      const om = Math.acos(clamp(A[0]*B[0]+A[1]*B[1]+A[2]*B[2], -1, 1)), s = Math.sin(om), out = [];
      for (let i = 0; i <= k; i++) {
        const t = i / k, f1 = Math.sin((1 - t) * om) / s, f2 = Math.sin(t * om) / s;
        const v = [f1*A[0]+f2*B[0], f1*A[1]+f2*B[1], f1*A[2]+f2*B[2]];
        const lift = 1 + Math.sin(Math.PI * t) * 0.07;
        out.push([Math.asin(v[2]), Math.atan2(v[1], v[0]), lift]);
      }
      return out;
    };
    const arcs = pins.map(p => arcPts(hub, p, 48));

    const draw = (ts) => {
      if (!visible) return;
      if (dragX === null && !reduce) rot += Math.min(40, ts - last) * 0.006;
      last = ts;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      // sfera
      const g = ctx.createRadialGradient(w*0.4, h*0.35, R*0.1, w/2, h/2, R);
      g.addColorStop(0, '#4E1F72'); g.addColorStop(1, '#1C0C2E');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(w/2, h/2, R, 0, Math.PI*2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,154,60,.35)'; ctx.lineWidth = 1.2; ctx.stroke();
      // terre a puntini
      for (let i = 0; i < N; i++) {
        const [x, y, z] = proj(lat[i], lon[i]);
        if (z <= 0) continue;
        ctx.fillStyle = `rgba(255,${Math.round(190 + z * 60)},${Math.round(170 + z * 70)},${(0.35 + z * 0.65).toFixed(2)})`;
        const s = 0.8 + z * 1.4;
        ctx.fillRect(x - s/2, y - s/2, s, s);
      }
      // archi
      ctx.lineWidth = 2;
      arcs.forEach(a => {
        ctx.beginPath(); let pen = false;
        for (const [la, lo, lift] of a) {
          const [x, y, z] = proj(la, lo);
          const X = w/2 + (x - w/2) * lift, Y = h/2 + (y - h/2) * lift;
          if (z > -0.05) { pen ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); pen = true; } else pen = false;
        }
        const gr = ctx.createLinearGradient(0, 0, w, h);
        gr.addColorStop(0, '#FF3B5C'); gr.addColorStop(1, '#FFD36E');
        ctx.strokeStyle = gr; ctx.stroke();
      });
      // puntine
      ctx.font = '600 13px "PH Body", system-ui, sans-serif';
      [hub, ...pins].forEach((p, i) => {
        const [x, y, z] = proj(p.la * rad, p.lo * rad);
        if (z <= 0.05) return;
        ctx.fillStyle = i === 0 ? '#FF3B5C' : '#FFD36E';
        ctx.beginPath(); ctx.arc(x, y, i === 0 ? 6 : 4.5, 0, Math.PI*2); ctx.fill();
        if (i === 0) { ctx.strokeStyle = 'rgba(255,59,92,.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 6 + (ts / 90 % 14), 0, Math.PI*2); ctx.stroke(); }
        ctx.fillStyle = `rgba(251,245,236,${Math.min(1, z * 1.6).toFixed(2)})`;
        if (p.left) { ctx.textAlign = 'right'; ctx.fillText(p.n, x - 10, y + 4); ctx.textAlign = 'left'; } else ctx.fillText(p.n, x + 10, y + 4);
      });
      requestAnimationFrame(draw);
    };

    resize();
    new ResizeObserver(resize).observe(globe);
    new IntersectionObserver(([en]) => {
      const was = visible; visible = en.isIntersecting;
      if (visible && !was) { last = performance.now(); requestAnimationFrame(draw); }
    }).observe(globe);
    globe.addEventListener('pointerdown', e => { dragX = e.clientX; globe.setPointerCapture(e.pointerId); });
    globe.addEventListener('pointermove', e => { if (dragX !== null) { rot += (e.clientX - dragX) * 0.4; dragX = e.clientX; } });
    const end = () => { dragX = null; };
    globe.addEventListener('pointerup', end); globe.addEventListener('pointercancel', end);
  }

  /* ---- Modulo contatti ---- */
  const form = d.querySelector('[data-contact]');
  if (form) {
    const msg = form.querySelector('.form__msg');
    const btn = form.querySelector('button[type=submit]');
    const waFallback = form.querySelector('[data-wa-fallback]');
    const WA = '393450398144';
    const say = (t, ok) => { msg.textContent = t; msg.className = 'form__msg ' + (ok ? 'is-ok' : 'is-err'); };
    const summary = (data) => [
      'Ciao Peek Hole! Vi scrivo dal sito.',
      `Nome: ${data.name}`,
      data.social ? `Profilo: ${data.social}` : '',
      `Situazione: ${data.status}`,
      `Faccia: ${data.face}`,
      `Lingua: ${data.lang}`,
      data.message ? `Messaggio: ${data.message}` : ''
    ].filter(Boolean).join('\n');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      form.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
      if (!form.checkValidity()) {
        const bad = form.querySelector(':invalid');
        if (bad) { bad.setAttribute('aria-invalid', 'true'); bad.focus(); }
        say('Mancano dei campi obbligatori: controlla quelli segnati.', false);
        return;
      }
      const f = new FormData(form);
      const data = Object.fromEntries(f.entries());
      data.adult = f.get('adult') === 'on';
      data.privacy = f.get('privacy') === 'on';
      btn.disabled = true; btn.textContent = 'Invio in corso…';
      try {
        const res = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
        const out = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(out.error || 'Invio non riuscito');
        form.classList.add('is-sent');
        say('Ricevuto. Ti ricontattiamo noi appena possibile.', true);
      } catch (err) {
        say((err.message || 'Invio non riuscito') + '. Puoi mandarci gli stessi dati su WhatsApp con il pulsante qui sotto.', false);
        waFallback.href = `https://wa.me/${WA}?text=${encodeURIComponent(summary(data))}`;
        waFallback.hidden = false;
      } finally {
        btn.disabled = false; btn.textContent = 'Invia la candidatura';
      }
    });
  }
})();
