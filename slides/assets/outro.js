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
			: {rad: 0};
		const paint = () => {
			bloom.style.clipPath = card
				? `inset(${p.t}px ${p.r}px ${p.b}px ${p.l}px round ${p.round}px)`
				: `circle(${p.rad}px at ${o.x}px ${o.y}px)`;
		};
		paint();
		slide.appendChild(bloom);
		const far = Math.hypot(Math.max(o.x, W - o.x), Math.max(o.y, H - o.y)) + 20;
		const tl = gsap.timeline({onComplete: done});
		tl.to(rest, {opacity: 0, duration: .6, ease: 'power1.inOut'}, 0);
		if (o.el) tl.to(o.el, {scale: 1.06, duration: .5, ease: 'sine.inOut', transformOrigin: '50% 50%'}, 0);
		if (card) {
			tl.set(bloom, {opacity: 0}, 0)
				.to(bloom, {opacity: 1, duration: .35, ease: 'sine.inOut'}, .35)
				.to(p, {t: 0, l: 0, b: 0, r: 0, round: 0, duration: 1.15, ease: 'power3.inOut', onUpdate: paint}, .45);
		} else {
			tl.to(p, {rad: far, duration: 1.35, ease: 'power3.inOut', onUpdate: paint}, .3);
		}
		tl.to(slide.querySelector('.meta'), {opacity: 0, duration: .5}, .8);
	});
})();
