// คัดลอกไฟล์เสริมของ PDF.js ไป dist/pdfjs/ ให้ตัวอ่าน PDF ในหน้าข่าวใช้
// cmaps: ฟอนต์ CJK และฟอนต์ที่ไม่ได้ฝังในไฟล์, standard_fonts: ฟอนต์มาตรฐาน 14 ตัว,
// wasm: ถอดรหัสรูป JPEG2000/JBIG2 ที่พบใน PDF จากเครื่องสแกน, iccs: โปรไฟล์สี
import { cpSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIRS = ['cmaps', 'standard_fonts', 'wasm', 'iccs'];

export default function pdfjs() {
	return {
		name: 'hospweb-pdfjs',
		hooks: {
			'astro:build:done': ({ dir }) => {
				const src = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));
				const out = join(fileURLToPath(dir), 'pdfjs');
				for (const d of DIRS) cpSync(join(src, d), join(out, d), { recursive: true });
			},
		},
	};
}
