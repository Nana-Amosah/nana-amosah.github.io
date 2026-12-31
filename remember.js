/* The Deed: Grandpa's study is forgotten, then the slider remembers it.
   The frames are the game's own CubeReveal effect, photographed in Unity. The haze is the game's MemoryLoss shader, running live here. */
(() => {
  const box = document.querySelector('.remember'); if (!box) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, base = box.dataset.src, LAST = +box.dataset.last;
  const pic = box.querySelector('canvas'), input = box.querySelector('input'), pct = box.querySelector('.pct b'), says = box.querySelector('.says'), fire = box.querySelector('video');
  const lines = JSON.parse(box.dataset.lines);
  const ease = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const gl = pic.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });

  /* ---- the bar ---- */
  let goal = 1, now = 1, busy = false, line = null;
  const bar = v => { const n = Math.round(v * 100); box.style.setProperty('--at', v * 100 + '%'); pct.textContent = n; input.setAttribute('aria-valuetext', n + '% remembered'); };
  const speak = v => { let t = ''; for (const [at, words] of lines) if (v >= at) t = words; if (t !== line) { line = t; says.textContent = t; } };

  /* ---- the frames ---- */
  const small = innerWidth * devicePixelRatio <= 1000, size = small ? [960, 540] : [1600, 900], blobs = [], held = new Map(), asked = new Set();
  pic.width = size[0]; pic.height = size[1];
  const url = n => `${base}${small ? 's' : 'l'}/${String(n).padStart(3, '0')}.webp`;
  const get = n => blobs[n] ||= fetch(url(n)).then(r => { if (!r.ok) throw Error(r.status); return r.blob(); });
  const hold = n => {
    if (n < 0 || n > LAST || held.has(n) || asked.has(n)) return; asked.add(n);
    get(n).then(b => createImageBitmap(b, { colorSpaceConversion: 'none' })).then(b => {
      asked.delete(n); held.set(n, b); wake();
      if (held.size > 26) { const far = [...held.keys()].sort((a, c) => Math.abs(c - now * LAST) - Math.abs(a - now * LAST))[0]; held.get(far).close(); held.delete(far); }
    }, () => { asked.delete(n); blobs[n] = null; });
  };
  const nearest = n => { let best = null; for (const k of held.keys()) if (best === null || Math.abs(k - n) < Math.abs(best - n)) best = k; return best; };

  /* ---- drawing ---- */
  const quad = `#version 300 es
    uniform vec4 box; out vec2 uv; void main(){ vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1); uv=p; gl_Position=vec4((box.xy+p*box.zw)*2.-1.,0,1); }`;
  const head = `#version 300 es
    precision highp float; in vec2 uv; out vec4 o;
    vec3 lin(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }
    vec3 enc(vec3 c){ return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }`;
  const program = src => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, quad], [gl.FRAGMENT_SHADER, head + src]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u };
  };
  const texture = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  let room, haze, show, texA, texB, texH, canvas, buffer, items = null, look, inA = -1, inB = -1, broken = !gl;
  const setup = () => {
    room = program(`uniform sampler2D a,b; uniform float k; void main(){ vec2 t=vec2(uv.x,1.-uv.y); o=vec4(mix(lin(texture(a,t).rgb),lin(texture(b,t).rgb),k),1); }`);
    show = program(`uniform sampler2D a; void main(){ o=vec4(enc(texture(a,uv).rgb),1); }`);
    /* DeedMemory/MemoryLoss, line for line, with the settings of the scene */
    haze = program(`uniform sampler2D tex; uniform vec3 tint; uniform float row,rows,seedy,t,forgetting,reaching,movement,opacity;
      const vec3 lost=vec3(.40,.43,.47);
      vec3 at(vec2 p,float side){ p=clamp(p,vec2(.002),vec2(.998)); return texture(tex,vec2((p.x+side)*.5,(row+1.-p.y)/rows)).rgb; }
      float Hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float Noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(Hash(i),Hash(i+vec2(1,0)),f.x),mix(Hash(i+vec2(0,1)),Hash(i+1.),f.x),f.y); }
      float Fbm(vec2 p){ float v=0.,a=.5; for(int k=0;k<4;k++){ v+=a*Noise(p); p*=2.03; a*=.5; } return v; }
      void main(){
        vec3 tintl=lin(tint),lostl=lin(lost); vec2 seed=vec2(seedy,seedy*.57); float mv=movement;
        float Fe=clamp(forgetting+.06*sin(t*.35)+mv*.12*sin(t*.9+1.3),0.,1.);
        vec2 uv0=uv, q=uv0+mv*.035*(vec2(Fbm(uv0*3.2+seed+vec2(t*.22,0)),Fbm(uv0*3.2+seed+vec2(0,t*.19)+5.))-.5);
        float band=floor(q.y*14.+.5*sin(t*.3)), slip=(Noise(vec2(band*3.1+seedy,t*.45))-.5)*2.; slip=sign(slip)*smoothstep(.35,1.,abs(slip)); q.x+=mv*slip*.045*(.4+.6*Fe);
        vec2 crisp=at(q,0.).rg, blur=at(q,1.).rg;
        float shimmer=mv*.04*sin(t*2.1+q.y*28.+Fbm(q*10.+t*.5)*6.), thr=.35+Fe*.25+shimmer, soft=.04+Fe*.16;
        float proto=smoothstep(thr-soft,thr+soft,blur.r), gistCover=mix(crisp.r,proto,Fe*.8);
        float n=Fbm(q*4.4+seed+vec2(t*.05,-t*.03)*(1.+2.*mv)), flick=.55+.45*sin(t*1.6+n*9.);
        float pocket=smoothstep(.66-reaching*.28,.69-reaching*.28,n)*flick, cover=mix(gistCover,crisp.r,pocket);
        float hn=Fbm(q*6.6+seed*1.7+vec2(-t*.02,t*.015)*(1.+3.*mv)+7.), th=.80-Fe*.26-mv*.05*sin(t*.7+hn*4.);
        float hole=smoothstep(0.,.07,hn-th)*(1.-pocket)*.62, holeRim=(1.-smoothstep(0.,.047,abs(hn-th)))*cover*step(.2,Fe)*.6;
        vec2 dc=(q-vec2(.5,.45))*2.; float w=exp(-dot(dc,dc)/(.10+.28*(1.-Fe)));
        float tone=crisp.r>.01?crisp.g:blur.g/max(blur.r,.05), shade=mix(1.,.55+.75*clamp(tone,0.,1.),.7);
        vec3 gist=mix(lostl,tintl,clamp(w*(1.-.35*Fe)+.12,0.,1.))*shade, verb=tintl*.62*(.75+.5*clamp(tone,0.,1.)), col=mix(gist,verb,pocket);
        vec2 px=vec2(1.5/512.); vec2 cx=at(q+vec2(px.x,0),0.).rg, cy=at(q+vec2(0,px.y),0.).rg;
        float contour=clamp((abs(cx.g-crisp.g)+abs(cy.g-crisp.g))*9.,0.,1.)*crisp.r*cx.r*cy.r, detail=max((1.-Fe)*(1.-Fe),pocket);
        col=mix(col,col*.62,contour*detail*cover*.7);
        float rim=smoothstep(.08,.5,cover)*(1.-smoothstep(.5,.92,cover))*(.35+.65*w); col=mix(col,mix(tintl,vec3(1,.9,.78),.5),rim*.55);
        float gb=at(q-vec2(.0275*sin(t*.4),.0125*cos(t*.33)),1.).r, ghost=(1.-smoothstep(0.,.05,abs(gb-thr)))*Fe*.55*(.5+.5*sin(t*.6));
        float fog=.78+.22*Fbm(q*76.+seed+vec2(t*.6,0)), fill=cover*(.48+.52*w)*fog*(1.-hole); fill=max(fill,pocket*cover);
        float lines=clamp(rim*.5*(1.-hole)+holeRim*.35,0.,1.), alpha=clamp(fill+lines,0.,1.)*opacity;
        col=mix(col,vec3(.85,.78,.7),ghost); alpha=max(alpha,ghost*opacity);
        vec2 drift=vec2(-t*.025,-t*.055), cell=floor((uv0+drift)*52.), fr=fract((uv0+drift)*52.)-.5; float hc=Hash(cell+seed); vec2 origin=(cell+.5)/52.-drift;
        float nearEdge=step(.08,at(origin+vec2(0,-.03),1.).r)*(1.-step(.5,at(origin,0.).r));
        float fleck=step(.9-mv*.12,hc)*nearEdge*smoothstep(.22,.05,length(fr+vec2(sin(t+hc*6.)*.15,0)))*mv*(.5+.5*sin(t*2.+hc*20.));
        col=mix(col,mix(tintl,vec3(1,.92,.8),.4),fleck*(1.-alpha)); alpha=max(alpha,fleck*.75*opacity);
        col*=vec3(1.55,1.45,1.28); // the game's final grade, measured against a picture of the real haze
        o=vec4(col,alpha*(1.-smoothstep(.3,.7,at(uv0,0.).b)));
      }`);
    texA = texture(); texB = texture(); texH = null; canvas = texture(); inA = inB = -1;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, size[0], size[1], 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    buffer = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, buffer); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, canvas, 0);
    gl.viewport(0, 0, size[0], size[1]);
    const shapes = new Image(); shapes.onload = () => { texH = texture(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, shapes); wake(); }; shapes.src = base + 'haze.webp';
  };
  const fill = (tex, bmp) => { gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp); };
  const bind = (unit, tex, spot) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(spot, unit); };
  const seen = (it, v) => 1 - ease(it.at - .015, it.at + .03, v);
  const draw = (v, t) => {
    const f = v * LAST, a = nearest(Math.floor(f)); if (a === null) return false;
    const b = held.has(Math.floor(f)) && held.has(Math.floor(f) + 1) ? Math.floor(f) + 1 : a;
    gl.activeTexture(gl.TEXTURE0); if (inA !== a) { fill(texA, held.get(a)); inA = a; } if (b !== a && inB !== b) { fill(texB, held.get(b)); inB = b; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer); gl.disable(gl.BLEND);
    gl.useProgram(room.p); bind(0, texA, room.u.a); bind(1, b === a ? texA : texB, room.u.b); gl.uniform1f(room.u.k, b === a ? 0 : f - Math.floor(f)); gl.uniform4f(room.u.box, 0, 0, 1, 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (texH && items) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(haze.p); const u = haze.u; bind(0, texH, u.tex);
      gl.uniform3fv(u.tint, look.tint); gl.uniform1f(u.forgetting, look.forgetting); gl.uniform1f(u.reaching, look.reaching); gl.uniform1f(u.movement, look.movement); gl.uniform1f(u.rows, look.items.length); gl.uniform1f(u.t, t);
      for (const it of items) { const s = seen(it, v); if (s <= 0) continue; gl.uniform4fv(u.box, it.box); gl.uniform1f(u.row, it.row); gl.uniform1f(u.seedy, it.seed); gl.uniform1f(u.opacity, .9 * s * (calm ? 1 : .85 + .15 * Math.sin(t * 2.4 + it.seed))); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.BLEND); gl.useProgram(show.p); bind(0, canvas, show.u.a); gl.uniform4f(show.u.box, 0, 0, 1, 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  };

  /* ---- time ---- */
  let near = false, raf = 0, before = 0, clock = 3, intro = null, played = false, ready = false, dirty = true;
  const wake = () => { dirty = true; if (!raf && near && !broken) raf = requestAnimationFrame(tick); };
  const tick = ms => {
    raf = 0; const dt = Math.min(.1, (ms - (before || ms)) / 1000); before = ms;
    if (intro !== null) { intro += dt / 4.2; goal = now = 1 - ease(0, 1, intro); input.value = Math.round(now * 100); bar(now); speak(now); if (intro >= 1) { intro = null; box.classList.add('ask'); } }
    else if (now !== goal) { now = calm ? goal : now + (goal - now) * (1 - Math.exp(-dt * 11)); if (Math.abs(now - goal) < .0008) now = goal; }
    if (!calm) clock += dt;
    const f = Math.floor(now * LAST), way = Math.sign(goal - now) || (intro !== null ? -1 : 1); for (let i = -1; i < 9; i++) hold(f + i * way); if (goal !== now) hold(Math.round(goal * LAST));
    const drew = draw(now, clock); if (drew && !ready) { ready = true; box.classList.add('live'); }
    const done = now > .999 && intro === null; fire.classList.toggle('on', done); if (done && !calm) fire.play().catch(() => {}); else fire.pause();
    dirty = false; const alive = !calm && items && items.some(it => seen(it, now) > 0);
    if (near && (alive || now !== goal || intro !== null || !drew)) raf = requestAnimationFrame(tick); else before = 0;
  };
  const start = () => {
    if (broken) return; try { setup(); } catch (e) { broken = true; return; }
    fetch(base + 'haze.json').then(r => r.json()).then(j => { look = j; items = j.items.map((it, row) => ({ ...it, row })); ['doors', 'clock'].forEach(id => items.unshift(items.splice(items.findIndex(i => i.id === id), 1)[0])); wake(); });
    if (calm) { goal = now = 0; input.value = 0; bar(0); speak(0); box.classList.add('ask'); } else { hold(LAST); }
    let n = LAST; const more = () => { if (n >= 0) get(n--).then(more, more); }; for (let i = 0; i < 5; i++) more();
  };
  pic.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; });
  pic.addEventListener('webglcontextrestored', () => { setup(); wake(); });
  /* With no WebGL the plain pictures still answer to the slider. */
  const plain = box.querySelector('.study img');
  input.addEventListener('input', () => {
    if (intro !== null) { intro = null; } played = true; box.classList.remove('ask'); goal = input.value / 100; bar(goal); speak(goal);
    if (broken) plain.src = url(Math.round(goal * LAST)); else wake();
  });
  new IntersectionObserver((l, o) => { if (l[0].isIntersecting) { o.disconnect(); start(); } }, { rootMargin: '900px' }).observe(box);
  new IntersectionObserver(l => { near = l[0].isIntersecting; if (near) { before = 0; wake(); } else { cancelAnimationFrame(raf); raf = 0; fire.pause(); } }).observe(box);
  /* The room is whole when it comes into view. Then it is forgotten. */
  new IntersectionObserver((l, o) => { if (!l[0].isIntersecting || played || calm || broken) return; o.disconnect(); const go = () => { if (played) return; if (!ready || blobs.filter(Boolean).length < 40) return setTimeout(go, 200); played = true; intro = 0; wake(); }; setTimeout(go, 700); }, { threshold: .6 }).observe(box.querySelector('.study'));
  if (broken) { plain.src = url(0); bar(0); speak(0); } else bar(1);
})();
