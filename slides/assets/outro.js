/* Slide exits. When a slide has played its last step, the next slide's ground grows out of the thing we were
   looking at (a circle from a point, or a card opening up to fill the screen); the player then fades the next
   slide in on that same ground. Set it on the slide section:
     data-exit-to="light | dark | black"      the next slide's ground
     data-exit-from="#selector" or "x,y"      where it grows from (slide pixels); default the centre
     data-exit-shape="circle | card"          card: the element itself opens up to full screen
*/
(() => {
	const slide = document.querySelector('.slide[data-exit-to]');
	if (!slide || !window.gsap) return;
	const GROUND = {light: 'var(--ivory)', dark: 'var(--ground-burgundy)', black: 'var(--ground-black)'};
	const W = 1920, H = 1080;

	function origin() {
		const from = slide.dataset.exitFrom || '960,540';
		if (from === '@lens' && window.lensNow) { const L = window.lensNow; return {x: L.x, y: L.y, w: 0, h: 0, r: L.r, el: null}; }
		if (/^\d/.test(from)) { const [x, y] = from.split(',').map(Number); return {x, y, w: 0, h: 0, el: null}; }
		const el = slide.querySelector(from);
		if (!el) return {x: 960, y: 540, w: 0, h: 0, el: null};
		const s = slide.getBoundingClientRect(), r = el.getBoundingClientRect(), k = s.width / W;
		return {x: (r.left - s.left + r.width / 2) / k, y: (r.top - s.top + r.height / 2) / k, w: r.width / k, h: r.height / k, el};
	}

	window.outro = () => new Promise((done) => {
		const o = origin();
		const card = slide.dataset.exitShape === 'card' && o.el;
		const bloom = document.createElement('div');
		bloom.style.cssText = `position:absolute;inset:0;z-index:90;pointer-events:none;background:${GROUND[slide.dataset.exitTo] || GROUND.light}`;
		const rest = [...slide.children].filter((c) => !(o.el && c.contains(o.el)) && !c.classList.contains('meta'));
		const p = card
			? {t: o.y - o.h / 2, l: o.x - o.w / 2, b: H - (o.y + o.h / 2), r: W - (o.x + o.w / 2), round: 18}
			: {rad: o.r || 0};
		const paint = () => {
			bloom.style.clipPath = card
				? `inset(${p.t}px ${p.r}px ${p.b}px ${p.l}px round ${p.round}px)`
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
			bloom.style.clipPath = 'none'; mask();
			const cur = getComputedStyle(mover).transform;
			const tl2 = gsap.timeline({onComplete: done});
			const r0 = (mover.offsetWidth || o.w || 150) / 2;
			const m0 = new DOMMatrix(cur === 'none' ? undefined : cur);
			// 1 · she walks to the centre while the rest of the slide steps back
			tl2.to(rest, {opacity: 0, duration: 1.2, ease: 'sine.inOut'}, 0)
				.fromTo(mover, {transform: cur === 'none' ? 'translate(0px,0px)' : cur}, {x: tx - o.x + m0.e, y: ty - o.y + m0.f, scale: ts, duration: 1.8, ease: 'power2.inOut'}, .2)
			// 2 · then the dark slowly fades in around her
			// 2 · then everything around her simply fades into the dark (no spotlight)
				.set(v, {rad: r0 * ts, soft: 2, onComplete: mask}, 1.9)
				.fromTo(bloom, {opacity: 0}, {opacity: 1, duration: 2.4, ease: 'sine.inOut', immediateRender: false}, 1.9)
				.to(slide.querySelector('.meta'), {opacity: 0, duration: 1}, 2.6)
				.to({}, {duration: .3});
			return;
		}
		const tl = gsap.timeline({onComplete: done});
		const keep = slide.hasAttribute('data-exit-keep');   // keep the scene: the next slide opens out of the lens over it
		if (!keep) tl.to(rest, {opacity: 0, duration: .6, ease: 'power1.inOut'}, 0);
		if (o.el) tl.to(o.el, {scale: 1.06, duration: .5, ease: 'sine.inOut', transformOrigin: '50% 50%'}, 0);
		if (card) {
			tl.set(bloom, {opacity: 0}, 0)
				.to(bloom, {opacity: 1, duration: .35, ease: 'sine.inOut'}, .35)
				.to(p, {t: 0, l: 0, b: 0, r: 0, round: 0, duration: 1.15, ease: 'power3.inOut', onUpdate: paint}, .45);
		} else {
			tl.to(p, keep ? {rad: far, duration: 1.7, ease: 'power2.inOut', onUpdate: paint} : {rad: far, duration: 1.35, ease: 'power3.inOut', onUpdate: paint}, keep ? 0 : .3);
		}
		tl.to(slide.querySelector('.meta'), {opacity: 0, duration: .5}, .8);
	});
})();
