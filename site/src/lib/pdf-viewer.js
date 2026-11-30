// ตัวอ่าน PDF ฝั่งเบราว์เซอร์ (ใช้กับ components/PdfViewer.astro)
// ไฟล์เสริมของ PDF.js (cmaps ฟอนต์มาตรฐาน wasm) ถูกคัดลอกไป /pdfjs/ ตอน build (integrations/pdfjs.mjs)
const BASE = import.meta.env.BASE_URL;
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];

let lib;
async function pdfjs() {
	lib ??= Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?worker')]).then(([m, W]) => {
		m.GlobalWorkerOptions.workerPort = new W.default();
		return m;
	});
	return lib;
}

export function initPdfViewers() {
	const viewers = document.querySelectorAll('.pdfv:not([data-init])');
	if (!viewers.length) return;
	const io = new IntersectionObserver(
		(entries) => {
			for (const e of entries) {
				if (!e.isIntersecting) continue;
				io.unobserve(e.target);
				open(e.target);
			}
		},
		{ rootMargin: '400px 0px' },
	);
	viewers.forEach((v) => {
		v.dataset.init = '';
		io.observe(v);
	});
}

async function open(root) {
	const box = root.querySelector('.pdfv-pages');
	const msg = box.querySelector('.pdfv-msg');
	let doc;
	try {
		const m = await pdfjs();
		doc = await m.getDocument({
			url: root.dataset.pdf,
			cMapUrl: `${BASE}pdfjs/cmaps/`,
			cMapPacked: true,
			standardFontDataUrl: `${BASE}pdfjs/standard_fonts/`,
			wasmUrl: `${BASE}pdfjs/wasm/`,
			iccUrl: `${BASE}pdfjs/iccs/`,
			isEvalSupported: false,
		}).promise;
	} catch (err) {
		console.warn('[pdf]', err);
		msg.textContent = 'เปิดเอกสารในหน้านี้ไม่ได้ กดดาวน์โหลดเพื่ออ่าน';
		return;
	}
	msg.remove();

	const first = (await doc.getPage(1)).getViewport({ scale: 1 });
	const pages = [];
	for (let i = 1; i <= doc.numPages; i++) {
		const el = document.createElement('div');
		el.className = 'pdfv-page';
		el.dataset.n = i;
		el.style.aspectRatio = `${first.width} / ${first.height}`;
		el.setAttribute('aria-label', `หน้า ${i}`);
		box.append(el);
		pages.push({ el, drawn: 0, task: null });
	}

	let zoom = 1;
	const pct = root.querySelector('[data-pct]');
	const cur = root.querySelector('[data-cur]');
	root.querySelector('[data-total]').textContent = doc.numPages;
	root.querySelector('.pdfv-pg').hidden = false;
	root.querySelector('.pdfv-zoom').hidden = false;

	const visible = new Set();
	async function draw(p) {
		const width = box.clientWidth - 24;
		const want = Math.round(width * zoom);
		if (p.drawn === want || want <= 0) return;
		p.drawn = want;
		p.task?.cancel();
		const page = await doc.getPage(+p.el.dataset.n);
		const vp1 = page.getViewport({ scale: 1 });
		p.el.style.aspectRatio = `${vp1.width} / ${vp1.height}`;
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		const vp = page.getViewport({ scale: (want / vp1.width) * dpr });
		const canvas = document.createElement('canvas');
		canvas.width = Math.floor(vp.width);
		canvas.height = Math.floor(vp.height);
		p.task = page.render({ canvas, viewport: vp });
		try {
			await p.task.promise;
			p.el.replaceChildren(canvas);
		} catch (err) {
			if (err?.name !== 'RenderingCancelledException') console.warn('[pdf]', err);
		}
	}

	const pio = new IntersectionObserver(
		(entries) => {
			for (const e of entries) {
				const p = pages[e.target.dataset.n - 1];
				if (e.isIntersecting) {
					visible.add(p);
					draw(p);
				} else visible.delete(p);
			}
		},
		{ root: box, rootMargin: '600px 0px' },
	);
	pages.forEach((p) => pio.observe(p.el));

	// หน้าที่อยู่กลางกรอบ = หน้าปัจจุบัน
	box.addEventListener(
		'scroll',
		() => {
			const mid = box.scrollTop + box.clientHeight / 2;
			const p = pages.find((x) => x.el.offsetTop + x.el.offsetHeight > mid);
			cur.textContent = p ? p.el.dataset.n : doc.numPages;
		},
		{ passive: true },
	);

	function setZoom(z) {
		const top = box.scrollTop / (box.scrollHeight || 1);
		zoom = z;
		pct.textContent = `${Math.round(z * 100)}%`;
		box.style.setProperty('--pdfv-w', `${z * 100}%`);
		box.scrollTop = top * box.scrollHeight;
		visible.forEach(draw);
	}
	root.querySelectorAll('[data-zoom]').forEach((b) =>
		b.addEventListener('click', () => {
			const i = ZOOMS.indexOf(zoom) + Number(b.dataset.zoom);
			if (i >= 0 && i < ZOOMS.length) setZoom(ZOOMS[i]);
		}),
	);

	const full = root.querySelector('[data-full]');
	full.hidden = false;
	full.addEventListener('click', () => {
		if (document.fullscreenElement) document.exitFullscreen();
		else if (root.requestFullscreen) root.requestFullscreen();
		else window.open(root.dataset.pdf, '_blank', 'noopener'); // iPhone ไม่มีโหมดเต็มจอ: เปิดไฟล์ในแท็บใหม่
	});
	root.addEventListener('fullscreenchange', () => visible.forEach(draw));
	let rt;
	new ResizeObserver(() => {
		clearTimeout(rt);
		rt = setTimeout(() => visible.forEach(draw), 150);
	}).observe(box);
}
