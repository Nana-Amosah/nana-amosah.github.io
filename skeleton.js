const still = matchMedia('(prefers-reduced-motion: reduce)').matches, $ = (s, r = document) => [...r.querySelectorAll(s)];

/* With motion turned off, show the lamp mid-throw. Phones get a pirate cropped to fit. */
if (still) $('[data-still]').forEach(v => { v.poster = v.dataset.still; });
if (innerWidth <= 760) $('[data-small]').forEach(v => { v.poster = v.dataset.small; });

/* Clips play only while they are on screen. */
let paused = still;
const loops = $('video.loop'), seen = new Set();
const sync = () => loops.forEach(v => { if (!paused && seen.has(v)) v.play().catch(() => {}); else v.pause(); });
const io = new IntersectionObserver(list => { list.forEach(e => e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)); sync(); }, { threshold: .15 });
loops.forEach(v => io.observe(v));
/* The button in the corner of the opening film stops every moving clip on the page, or starts them. With motion turned off, nothing loads until it is pressed. */
const hold = document.querySelector('.hold');
if (hold) {
  const name = () => { hold.classList.toggle('off', paused); hold.setAttribute('aria-label', paused ? 'Play animations' : 'Pause animations'); };
  hold.onclick = () => { paused = !paused; name(); sync(); };
  name(); hold.hidden = false;
}
/* Long tables start closed on phones. */
if (innerWidth <= 760) $('.fold').forEach(d => { d.open = false; });
/* The menu bar has the project's own colour over the top of its page, and is white after that. */
const bar = document.querySelector('header'), dark = document.querySelector('[data-dark]'), menu = document.querySelector('#menu');
const over = () => bar.classList.toggle('over', !!dark && dark.getBoundingClientRect().bottom > bar.offsetHeight);
over(); addEventListener('scroll', over, { passive: true }); addEventListener('resize', over);
$('a', menu).forEach(a => a.addEventListener('click', () => menu.hidePopover()));

/* ?for=games in the address puts that kind of work first, so a link can be made for one employer. */
const work = document.querySelector('#work');
const role = work && JSON.parse(work.dataset.roles)[new URLSearchParams(location.search).get('for')];
(role?.order || []).forEach(id => {
  const li = document.getElementById(id), group = li.closest('.group');
  li.parentElement.append(li);
  if (!group.dataset.placed) { group.dataset.placed = 1; work.append(group); }
});
/* The headline names that kind of work first too. */
if (work) { const links = $('.say h1 a'), sorted = $('.group', work).map(g => links.find(a => a.hash === '#' + g.id)); links.map(a => { const spot = document.createComment(''); a.replaceWith(spot); return spot; }).forEach((spot, i) => spot.replaceWith(sorted[i])); }
/* So do the job title, what Nana is open to, and the first link. */
if (role) {
  const say = s => document.querySelector(s), first = say(`.say h1 a[href="#${role.lead}"]`), see = document.createElement('a');
  say('.who').textContent = role.who; if (role.say) first.textContent = role.say;
  say('.open-to').textContent = role.open; document.title = document.title.replace(/, .*/, ', ' + role.who);
  see.href = role.see[0]; see.textContent = role.see[1]; say('.acts').prepend(see);
}

/* Rough and final, side by side. */
$('.compare').forEach(c => {
  const [final, rough] = $('img', c); $('input', c)[0].oninput = e => c.style.setProperty('--at', e.target.value + '%');
  $('button', c).forEach((b, i, all) => { new Image().src = b.dataset.rough; new Image().src = b.dataset.final; b.onclick = () => { rough.src = b.dataset.rough; final.src = b.dataset.final; all.forEach(x => x.setAttribute('aria-pressed', x === b)); }; });
});
/* The Chemist demo loads only after Play is pressed. Quitting the game brings the picture back. */
$('.game').forEach(game => {
  const box = game.querySelector('.play'), start = box.querySelector('button'), note = game.querySelector('.note'), tools = game.querySelector('.tools'), size = tools.querySelector('button'); let frame, wait;
  const back = () => frame?.contentWindow.focus();
  const fill = on => { clearTimeout(wait); game.classList.toggle('fill', on); document.documentElement.classList.toggle('filled', on); size.textContent = on ? 'Exit full screen' : 'Full screen'; back(); };
  /* Some browsers refuse full screen and some never answer. Then the game fills the window instead. */
  const full = () => {
    if (document.fullscreenElement) { document.exitFullscreen(); return; }
    if (game.classList.contains('fill')) { fill(false); return; }
    clearTimeout(wait); wait = setTimeout(() => fill(true), 600);
    Promise.resolve(box.requestFullscreen ? box.requestFullscreen() : Promise.reject()).then(() => { fill(false); navigator.keyboard?.lock?.(['Escape']).catch(() => {}); }, () => fill(true)); // Esc frees the mouse in the game, so holding it leaves full screen
  };
  document.addEventListener('fullscreenchange', back);
  size.onclick = full;
  start.onclick = () => { frame = document.createElement('iframe'); frame.src = box.dataset.src; frame.title = 'The Chemist, playable demo'; frame.allow = 'fullscreen; autoplay'; frame.onload = back; box.append(frame); start.hidden = note.hidden = true; tools.hidden = false; frame.focus(); };
  addEventListener('message', e => {
    if (!frame || e.source !== frame.contentWindow) return;
    if (e.data === 'chemist-full') full();
    if (e.data === 'chemist-quit') { if (document.fullscreenElement) document.exitFullscreen(); fill(false); frame.remove(); frame = null; start.hidden = note.hidden = false; tools.hidden = true; start.focus(); }
  });
});

/* Pressing a picture opens it large. Arrow keys move between them, Esc closes. */
const pics = $('.zoom');
if (pics.length) {
  const box = document.createElement('dialog'); let at = 0;
  box.className = 'view'; box.setAttribute('aria-label', 'Larger picture');
  box.innerHTML = '<div class="frame" tabindex="-1"><img alt=""></div><div class="under"><p></p><div><button type="button">Previous</button><button type="button">Next</button><button type="button">Close</button></div></div>';
  document.body.append(box);
  const frame = box.querySelector('.frame'), big = box.querySelector('img'), words = box.querySelector('p'), [prev, next, close] = $('button', box);
  const show = n => {
    at = (n + pics.length) % pics.length; const img = pics[at].querySelector('img');
    big.src = img.src; big.alt = img.alt; big.width = img.getAttribute('width'); big.height = img.getAttribute('height');
    frame.classList.toggle('tall', big.height > big.width); frame.classList.toggle('screen', /trava-(?!sketch)/.test(img.src)); frame.scrollTop = 0;
    words.textContent = pics[at].closest('figure')?.querySelector('figcaption')?.textContent || img.alt.replace(/^Trava screen: /, '');
  };
  pics.forEach((b, n) => { b.onclick = () => { show(n); box.showModal(); document.documentElement.classList.add('filled'); frame.focus(); }; });
  prev.onclick = () => show(at - 1); next.onclick = () => show(at + 1); close.onclick = () => box.close();
  box.onclick = e => { if (e.target === frame || e.target === box) box.close(); };
  box.onkeydown = e => { if (e.key === 'ArrowLeft') show(at - 1); if (e.key === 'ArrowRight') show(at + 1); };
  box.onclose = () => { document.documentElement.classList.remove('filled'); pics[at].focus(); };
}
