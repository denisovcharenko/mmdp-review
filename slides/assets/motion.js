/* ───────── Motion layer (GSAP) ─────────
   Every slide still says WHAT happens at each step in its HTML (data-step, data-out, --delay, the class).
   This file decides HOW it moves: instead of CSS transitions, GSAP carries each element from the pose the
   stylesheet gives it before the step to the pose it gives after, with springier eases, overshoot on things
   that pop, and an unhurried settle. Going back (or the Figma capture) jumps straight to the settled picture.
*/
(() => {
	if (!window.gsap) return;
	gsap.registerPlugin(window.CustomEase);
	document.documentElement.classList.add('motion');

	// the house curves: a long, calm settle, and a settle with a little give
	const settle = CustomEase.create('settle', 'M0,0 C0.12,0.6 0.2,1 1,1');
	const give = CustomEase.create('give', 'M0,0 C0.2,0.9 0.3,1.08 0.55,1.04 0.75,1.01 0.86,1 1,1');

	const PROPS = 'opacity,transform,clipPath';
	const prev = new Map();
	let stage = null, els = [];
	const live = new Set(); // every tween this layer started, so a jump can stop all of them

	const sec = (v) => parseFloat(v) || 0;
	const target = (el) => (el.classList.contains('line') ? el.firstElementChild || el : el);
	const visible = (el, s) => (el.dataset.step === undefined || s.on) && !s.off;
	const stateOf = (el) => ({on: el.classList.contains('on'), off: el.classList.contains('off')});
	function setState(el, s) { el.classList.toggle('on', s.on); el.classList.toggle('off', s.off); }

	// clip-path values must have the same shape at both ends to tween
	function clip(v) {
		if (!v || v === 'none') return 'inset(0% 0% 0% 0%)';
		const m = v.match(/^inset\(([^)]*)\)$/);
		if (!m) return v;
		const p = m[1].trim().split(/\s+/);
		const [t, r = t, b = t, l = r] = p;
		return `inset(${t} ${r} ${b} ${l})`;
	}
	function pose(t) {
		const cs = getComputedStyle(t);
		return {opacity: +cs.opacity, transform: cs.transform === 'none' ? 'translate(0px, 0px)' : cs.transform, clipPath: clip(cs.clipPath),
			dur: sec(cs.transitionDuration), delay: cs.getPropertyValue('--win').trim() && cs.getPropertyValue('--delay').trim() ? sec(cs.getPropertyValue('--delay')) : sec(cs.transitionDelay)};
	}
	function easeFor(el, appearing) {
		if (!appearing) return 'power3.in';
		const c = el.classList;
		if (c.contains('pop')) return 'back.out(1.3)';   // a small give (~5% past), premium rather than cartoon
		if (c.contains('swell') || c.contains('emblem') || c.contains('mess-item') || c.contains('card') || c.contains('person') || c.contains('photo')) return give;
		if (c.contains('linear')) return 'none';
		if (c.contains('draw')) return 'power3.inOut';
		if (c.contains('fade')) return 'power2.out';
		return settle;
	}

	let back = false, lastStep = -1;   // stepping back: what leaves goes at once, and what returns waits for it
	function animate(el, was, now) {
		const t = target(el);
		const running = gsap.isTweening(t);
		const current = running ? pose(t) : null;
		gsap.killTweensOf(t);
		gsap.set(t, {clearProps: PROPS});
		setState(el, was);
		const from = current || pose(t);
		setState(el, now);
		const to = pose(t);
		const appearing = visible(el, now);
		const dur = Math.max(.35, to.dur || 1) * (appearing ? 1.1 : 1.25);
		if (back) to.delay = appearing ? to.delay + .55 : 0;
		const len = back && !appearing ? Math.min(dur, .55) : dur;   // leaving takes ~70% of arriving, so steps don't snap away
		// only clip when the element really draws itself with a clip: an inset(0) clip on anything else crops
		// whatever overflows its box (rotated icons, shadows) into squares while it moves
		const FULL = 'inset(0% 0% 0% 0%)';
		const clips = from.clipPath !== FULL || to.clipPath !== FULL;
		const a = {opacity: from.opacity, transform: from.transform}, z = {opacity: to.opacity, transform: to.transform};
		if (clips) { a.clipPath = from.clipPath; z.clipPath = to.clipPath; }
		const tw = gsap.fromTo(t, a,
			{...z, duration: len, delay: to.delay,
				ease: easeFor(el, appearing), overwrite: true, clearProps: PROPS, data: lastStep, onComplete: () => live.delete(tw)});
		live.add(tw);
	}

	document.addEventListener('slidestep', (e) => {
		const {jump, step} = e.detail;
		back = step < lastStep; lastStep = step;
		if (!stage) {
			stage = document.querySelector('.stage');
			els = [...stage.querySelectorAll('[data-step], [data-out]')];
		}
		if (jump) {
			live.forEach((tw) => tw.kill());
			live.clear();
			gsap.set(els.map(target), {clearProps: PROPS});
		} else {
			// moving on before the last step finished arriving: whatever of it is still waiting comes in now, in its order
			if (!back) {
				const waiting = [...live].filter((tw) => tw.data !== step && tw.progress() === 0)
					.map((tw) => ({tw, left: tw.startTime() - tw.parent.time()})).filter((w) => w.left > .05).sort((a, b) => a.left - b.left);
				waiting.forEach((w, i) => w.tw.delay(Math.max(0, w.tw.delay() - w.left) + .06 * i));
			}
			for (const el of els) {
				const was = prev.get(el) || {on: false, off: false};
				const now = stateOf(el);
				if (visible(el, was) !== visible(el, now)) animate(el, was, now);
			}
		}
		els.forEach((el) => prev.set(el, stateOf(el)));
	});
})();

/* ───────── Full bleed ─────────
   The 1920 × 1080 picture still fits the window whole (nothing cropped, nothing stretched), but the window
   around it takes the slide's own background, so on any screen the slide reads edge to edge, with no bars.
   It follows the background as it changes (a slide that turns burgundy mid-way). */
const bleed = () => {
	const sec = document.querySelector('section.slide');
	if (!sec) return;
	const root = document.documentElement;
	const copy = () => { const cs = getComputedStyle(sec); const bg = cs.backgroundImage !== 'none' ? `${cs.backgroundImage}, ${cs.backgroundColor}` : cs.backgroundColor; root.style.background = bg; document.body.style.background = bg; };
	let raf = 0, until = 0;
	const follow = () => { copy(); if (performance.now() < until) raf = requestAnimationFrame(follow); else raf = 0; };
	const watch = (ms) => { until = Math.max(until, performance.now() + ms); if (!raf) raf = requestAnimationFrame(follow); };
	copy();
	new MutationObserver(() => watch(1600)).observe(sec, {attributes: true, attributeFilter: ['class', 'style']});
	document.addEventListener('slidestep', () => watch(1600));
	addEventListener('load', copy);
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bleed); else bleed();

/* ───────── Highlight text (after Osmo's Highlight Text on Scroll, played in time instead of on scroll) ─────────
   Whenever text comes in on a step, its letters arrive faded (20%) and light up one after another, left to right.
   Words stay whole when lines wrap; text that a script rewrites (counters) is left as it is. */
const highlightText = () => {
	if (!window.gsap) return;
	const FADE = .2, SKIP = 'svg, script, style, canvas, iframe, video, .meta, [data-count], .count, .mmdp-title, .tag';
	const split = (el) => {
		if (el._chars) return el._chars;
		const chars = [];
		const walk = (node) => {
			for (const n of [...node.childNodes]) {
				if (n.nodeType === 1) {
					if (n.matches(SKIP) || (n !== el && n.hasAttribute('data-step'))) continue;
					walk(n);
				} else if (n.nodeType === 3 && n.textContent.trim()) {
					const frag = document.createDocumentFragment();
					n.textContent.split(/(\s+)/).forEach((part) => {
						if (!part) return;
						if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
						const w = document.createElement('span');
						w.className = 'hl-w'; w.style.whiteSpace = 'nowrap';
						for (const ch of part) { const c = document.createElement('span'); c.className = 'hl-c'; c.textContent = ch; w.appendChild(c); chars.push(c); }
						frag.appendChild(w);
					});
					n.replaceWith(frag);
				}
			}
		};
		if (!el.matches(SKIP) && !el.closest('svg') && !el.closest('[data-count]')) walk(el);
		return (el._chars = chars);
	};
	const delayOf = (el) => parseFloat(getComputedStyle(el).getPropertyValue('--delay')) || 0;
	let last = -1;
	document.addEventListener('slidestep', (e) => {
		const {step, jump} = e.detail, fwd = step > last; last = step;
		document.querySelectorAll('[data-step]').forEach((el) => {
			const chars = split(el);
			if (!chars.length) return;
			gsap.killTweensOf(chars);
			if (jump || !fwd || +el.dataset.step !== step) { gsap.set(chars, {clearProps: 'opacity'}); return; }
			const each = Math.min(.035, 1.1 / chars.length);
			gsap.fromTo(chars, {opacity: FADE}, {opacity: 1, duration: .35, ease: 'none', stagger: each, delay: delayOf(el) + .15, clearProps: 'opacity'});
		});
	});
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', highlightText); else highlightText();
