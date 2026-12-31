/* The Chemist: the slider runs the copper sulphate experiment forward and back.
   Every picture is the real game, photographed in Unity. How they are made: README.md. */
(() => {
  const box = document.querySelector('.experiment'); if (!box) return;
  const pic = box.querySelector('canvas'), ctx = pic.getContext('2d', { alpha: false }), input = box.querySelector('input'), chemi = box.querySelector('.chemi span'), goalBox = box.querySelector('.goal'), goalText = goalBox.querySelector('span'), board = box.querySelector('.board'), steps = [...box.querySelectorAll('.steps button')];
  const LAST = +input.max, PICS = +box.dataset.pictures, lines = JSON.parse(box.dataset.lines), goals = JSON.parse(box.dataset.goals), BOARD = +box.dataset.board, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, phone = matchMedia('(max-width:480px)');
  const KEY = 10, KEEP = 24;   // every 10th picture always stays ready, so a fast drag never meets an empty frame
  let set, goal = +input.value, now = goal, raf = 0, before = 0, run = null, started = false, shown = -1, closed = false;   // closed: the visitor pressed Continue on the result board
  const said = (list, v) => { let t = ''; for (const [at, words] of list) if (v >= at) t = words; return t; };
  const write = (el, t) => { if (el.dataset.t !== t) { el.dataset.t = t; el.innerHTML = t.replace(/SO4/g, 'SO<sub>4</sub>').replace(/\*(.+?)\*/g, '<b>$1</b>'); } };   // the words come from content.js

  const still = v => Math.min(PICS, Math.round(v));   // the picture for this place on the bar; at the end it stays while Chemi and the board finish
  const label = v => {
    box.style.setProperty('--at', v / LAST);
    if (v < BOARD) closed = false;
    const open = v >= BOARD && !closed, t = closed ? box.dataset.after : said(lines, v);
    write(chemi, t); write(goalText, said(goals, v)); goalBox.hidden = closed || !said(goals, v);
    box.classList.toggle('result', open); board.inert = !open;
    input.setAttribute('aria-valuetext', open ? board.querySelector('h3').textContent + ' ' + board.querySelector('.sum').textContent : 'Chemi: ' + t);
    let on = 0; steps.forEach((b, i) => { if (v >= +b.dataset.at) on = i; }); steps.forEach((b, i) => b.setAttribute('aria-current', i === on ? 'step' : 'false'));
  };

  /* ---- the pictures ---- */
  const get = (s, n) => s.blobs[n] ||= fetch(`${s.src}${String(n).padStart(3, '0')}.webp`).then(r => { if (!r.ok) throw Error(r.status); return r.blob(); }).catch(e => { s.blobs[n] = null; throw e; });
  const hold = n => {
    const s = set; if (n < 0 || n > PICS || s.held.has(n) || s.asked.has(n)) return; s.asked.add(n);
    get(s, n).then(b => createImageBitmap(b)).then(b => {
      s.asked.delete(n); if (s !== set) return b.close(); s.held.set(n, b); wake();
      const loose = [...s.held.keys()].filter(k => k % KEY && k !== PICS);
      if (loose.length > KEEP) { const far = loose.sort((a, c) => Math.abs(c - now) - Math.abs(a - now))[0]; s.held.get(far).close(); s.held.delete(far); }
    }).catch(() => { s.asked.delete(n); });
  };
  const load = () => {
    if (set) for (const b of set.held.values()) b.close();
    const s = set = { src: box.dataset.src + (phone.matches ? 's/' : 'l/'), blobs: [], held: new Map(), asked: new Set() }; shown = -1;
    hold(still(now)); for (let n = 0; n <= PICS; n += KEY) hold(n); hold(PICS);
    let n = 0; const more = () => { if (s === set && n <= PICS) get(s, n++).then(more, more); }; for (let i = 0; i < 5; i++) more();
  };

  /* ---- drawing ---- */
  const draw = () => {
    const want = still(now); let best = -1; for (const k of set.held.keys()) if (best < 0 || Math.abs(k - want) < Math.abs(best - want)) best = k;
    if (best < 0) return false;
    if (best !== shown) { const b = set.held.get(best); if (pic.width !== b.width || pic.height !== b.height) { pic.width = b.width; pic.height = b.height; } ctx.drawImage(b, 0, 0); shown = best; box.classList.add('live'); }
    return best === want;
  };
  const tick = ms => {
    raf = 0; const real = (ms - (before || ms - 16)) / 1000, dt = Math.min(.1, real); before = ms;
    if (run !== null) { now = goal = Math.min(run, now + real * 26); input.value = Math.round(now); label(+input.value); if (now >= run) run = null; }   // a step plays by itself
    else if (now !== goal) { now = calm ? goal : now + (goal - now) * (1 - Math.exp(-dt * 14)); if (Math.abs(now - goal) < .3) now = goal; }
    const at = still(now), way = Math.sign(goal - now) || 1; for (let i = -3; i < 9; i++) hold(at + i * way); hold(still(goal));
    draw(); if (now !== goal || run !== null) raf = requestAnimationFrame(tick); else before = 0;
  };
  const wake = () => { if (!raf && set) raf = requestAnimationFrame(tick); };

  const go = v => { run = null; goal = v; box.classList.add('used'); label(v); wake(); };
  input.addEventListener('input', () => go(+input.value));
  steps.forEach(b => b.addEventListener('click', () => {
    if (calm || !set) { input.value = b.dataset.to; return go(+b.dataset.to); }
    go(+b.dataset.at); now = goal; run = +b.dataset.to; wake();
  }));
  board.querySelector('button').addEventListener('click', () => { closed = true; run = null; label(+input.value); input.focus({ preventScroll: true }); });   // as in the game, Chemi has the last word
  phone.addEventListener('change', () => { if (started) { load(); wake(); } });
  new IntersectionObserver((l, o) => { if (l.some(e => e.isIntersecting)) { o.disconnect(); started = true; load(); } }, { rootMargin: '1200px' }).observe(box);
  label(goal);
})();
