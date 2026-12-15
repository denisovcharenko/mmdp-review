/* Slide exits. When a slide has played its last step, the next slide's ground grows out of the thing we were
   looking at (a circle from a point, or a card opening up to fill the screen); the player then fades the next
   slide in on that same ground. Set it on the slide section:
     data-exit-to="light | dark | black"      the next slide's ground
     data-exit-from="#selector" or "x,y"      where it grows from (slide pixels); default the centre
                                              @lens: the lens; @hero: her white disc inside the lens
     data-exit-shape="circle | card | rise | wipe | canvas"   card: the element itself opens up to full screen;
                                              rise: the player slides the next slide up from the bottom
     data-exit-tint="var(--burgundy)"          card: fill in this colour first, then melt into the ground
*/
(() => {
	const slide = document.querySelector('.slide[data-exit-to]');
	if (!slide || !window.gsap) return;
	const GROUND = {light: 'var(--ivory)', dark: 'var(--ground-burgundy)', black: 'var(--ground-black)'};
	const W = 1920, H = 1080;

	function origin() {
		const from = slide.dataset.exitFrom || '960,540';
		if (from === '@hero' && window.heroNow) { const L = window.heroNow; return {x: L.x, y: L.y, w: 0, h: 0, r: L.r, el: null, hero: true}; }
		// one of the background rings: "@ring:700,700,470" fills that circle with the next ground, then opens it out
		if (from.startsWith('@ring:')) { const [x, y, r] = from.slice(6).split(',').map(Number); return {x, y, w: 0, h: 0, r, el: null, hero: true}; }
		if (from === '@lens' && window.lensNow) { const L = window.lensNow; return {x: L.x, y: L.y, w: 0, h: 0, r: L.r, el: null}; }
		if (/^\d/.test(from)) { const [x, y] = from.split(',').map(Number); return {x, y, w: 0, h: 0, el: null}; }
		const el = slide.querySelector(from);
		if (!el) return {x: 960, y: 540, w: 0, h: 0, el: null};
		const s = slide.getBoundingClientRect(), r = el.getBoundingClientRect(), k = s.width / W;
		const o = {x: (r.left - s.left + r.width / 2) / k, y: (r.top - s.top + r.height / 2) / k, w: r.width / k, h: r.height / k, el};
		// a small dot or a round face: the next slide's ground fills it, then grows straight out of it, from its own size
		if (slide.dataset.exitShape === 'circle' && (o.w < 40 || el.classList.contains('face'))) Object.assign(o, {r: o.w / 2, hero: true, el: null, dot: el});
		return o;
	}

	// an element's four corner radii, in slide pixels, for a clip that starts in its exact shape
	function corners(el) {
		const cs = getComputedStyle(el), k = slide.getBoundingClientRect().width / W, h = el.getBoundingClientRect().height / k;
		const w = el.getBoundingClientRect().width / k, cap = Math.min(w, h) / 2;   // a pill's 999px is really half its height
		const px = (v) => { const n = parseFloat(v) || 0; return Math.min(cap, /%/.test(v) ? n / 100 * h : n); };
		return {c1: px(cs.borderTopLeftRadius), c2: px(cs.borderTopRightRadius), c3: px(cs.borderBottomRightRadius), c4: px(cs.borderBottomLeftRadius)};
	}

	// rise: no exit of its own; the player slides the next slide up from the bottom over this one
	// wipe: the same, but the player sweeps a curved burgundy panel over (Osmo's curved wipe)
	// canvas: the player pans to the next slide as one wide canvas, the running head staying put
	if (['rise', 'wipe', 'canvas'].includes(slide.dataset.exitShape)) {
		const how = slide.dataset.exitShape;
		window.outro = () => { parent.postMessage({mmdp: 'end', [how]: true}, '*'); return new Promise(() => {}); };
		return;
	}

	window.outro = () => new Promise((done) => {
		const o = origin();
		const card = slide.dataset.exitShape === 'card' && o.el;
		const bloom = document.createElement('div');
		const ground = GROUND[slide.dataset.exitTo] || GROUND.light, tint = slide.dataset.exitTint;
		bloom.style.cssText = `position:absolute;inset:0;z-index:90;pointer-events:none;background:${tint || ground}`;
		// a tint: the shape first turns that colour, opens out in it, and only then melts into the next slide's ground
		const melt = tint ? document.createElement('div') : null;
		if (melt) { melt.style.cssText = `position:absolute;inset:0;opacity:0;background:${ground}`; bloom.appendChild(melt); }
		const rest = [...slide.children].filter((c) => !(o.el && c.contains(o.el)) && !c.classList.contains('meta'));
		const p = card
			? {t: o.y - o.h / 2, l: o.x - o.w / 2, b: H - (o.y + o.h / 2), r: W - (o.x + o.w / 2), ...corners(o.el)}
			: {rad: o.r || 0};
		const paint = () => {
			bloom.style.clipPath = card
				? `inset(${p.t}px ${p.r}px ${p.b}px ${p.l}px round ${p.c1}px ${p.c2}px ${p.c3}px ${p.c4}px)`
				: `circle(${p.rad}px at ${o.x}px ${o.y}px)`;
		};
		paint();
		slide.appendChild(bloom);
		const far = Math.hypot(Math.max(o.x, W - o.x), Math.max(o.y, H - o.y)) + 20;
		if (slide.dataset.exitShape === 'vignette' && o.el) {
			// darkness closes in slowly around her while she drifts to the centre of the next slide
			const [tx, ty, ts] = (slide.dataset.exitMove || '960,540,1').split(',').map(Number);
			const mover = o.el.closest('.hero-move') || o.el;
			const farC = Math.hypot(tx, ty) + 20;
			const v = {x: tx, y: ty, rad: farC * 1.15, soft: 520};
			bloom.style.opacity = 0;
			const mask = () => { const m = `radial-gradient(circle at ${v.x}px ${v.y}px, transparent ${v.rad}px, #000 ${v.rad + v.soft}px)`; bloom.style.webkitMaskImage = m; bloom.style.maskImage = m; };
			bloom.style.clipPath = 'none';
			// the dark lies on the stage, a little past the slide: on the slide itself it missed the last row of
			// pixels at fractional scales and left a light hairline at the frame's edge. She (z 95) stays in front
			slide.parentElement.appendChild(bloom); bloom.style.inset = '-6px';
			mover.style.transition = 'none';   // its CSS transform transition would trail GSAP and hold her back until the dark had come
			mover.style.zIndex = 95;   // she stays in front; the whole page behind her simply fades to black
			const cur = getComputedStyle(mover).transform;
			const tl2 = gsap.timeline({onComplete: done});
			const r0 = (mover.offsetWidth || o.w || 150) / 2;
			const m0 = new DOMMatrix(cur === 'none' ? undefined : cur);
			// 1 · she walks to the centre; 2 · around her, a crossfade to black (after Osmo's Cross Fade:
			//     the page fades out 0.5s power1.in while the black fades in 0.75s power1.inOut, both at once)
			bloom.style.webkitMaskImage = bloom.style.maskImage = 'none';
			// all in the same moment (client): she sets off while the page around her crossfades straight into black
			tl2.fromTo(mover, {transform: cur === 'none' ? 'translate(0px,0px)' : cur}, {x: tx - o.x + m0.e, y: ty - o.y + m0.f, scale: ts, duration: 1.8, ease: 'power2.inOut'}, 0)
				.to(rest, {opacity: 0, duration: 1.1, ease: 'power1.in'}, 0)
				.fromTo(bloom, {opacity: 0}, {opacity: 1, duration: 1.6, ease: 'power1.inOut', immediateRender: false}, 0)
				.to(slide.querySelector('.meta'), {autoAlpha: 0, duration: .8, ease: 'power1.in'}, .6)
				.to({}, {duration: .2});
			return;
		}
		const tl = gsap.timeline({onComplete: done});
		const keep = slide.hasAttribute('data-exit-keep');   // keep the scene: the next slide opens out of the lens over it
		if (!keep) tl.to(rest, {opacity: 0, duration: .5, ease: 'power2.inOut'}, 0);
		if (o.el && !card) tl.to(o.el, {scale: 1.04, duration: .4, ease: 'power2.out', transformOrigin: '50% 50%'}, 0);
		if (card) {
			// the colour first fills the card in its own shape (its arch included), then morphs out to the full screen
			// one movement: the colour floods the card quickly and, before it has settled, the card is already opening out
			tl.set(bloom, {opacity: 0}, 0)
				.to(bloom, {opacity: 1, duration: .45, ease: 'power2.out'}, .05)
				.to(p, {t: 0, l: 0, b: 0, r: 0, c1: 0, c2: 0, c3: 0, c4: 0, duration: 1.1, ease: 'expo.inOut', onUpdate: paint}, .3);
			if (melt) tl.to(melt, {opacity: 1, duration: .55, ease: 'power1.inOut'}, 1.1);
		} else {
			// out of her white disc: the white settles on her first, then opens out gently over the whole slide
			// one movement, no fade and no hold: solid white wells up from the centre of the disc, fills it, and
			// carries straight on out over the whole slide, gathering speed (the second tween takes over before the first ends)
			// a disc that is already white (the lens that found her) goes straight out from the size it has
			if (o.hero && keep) tl.to(p, {rad: far, duration: 1, ease: 'power2.in', onUpdate: paint}, 0);
			// one tween, one ease: no stop at the disc's own size (two tweens there read as a hold)
			else if (o.hero) { p.rad = 0; paint(); tl.to(p, {rad: far, duration: 1.25, ease: 'power2.in', onUpdate: paint}, 0); }
			else tl.to(p, keep ? {rad: far, duration: 1.7, ease: 'power2.inOut', onUpdate: paint} : {rad: far, duration: 1.35, ease: 'power3.inOut', onUpdate: paint}, keep ? 0 : .3);
		}
		tl.to(slide.querySelector('.meta'), {opacity: 0, duration: .4, ease: 'power1.in'}, .5);
	});
})();
