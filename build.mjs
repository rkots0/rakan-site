// يبني الموقع: node build.mjs            → dist/
// معاينة بملف واحد:  node build.mjs --preview → dist-preview/index.html
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const at = (...p) => path.join(root, ...p);
const preview = process.argv.includes('--preview');
const problems = [];
const read = n => JSON.parse(fs.readFileSync(at('content', n + '.json'), 'utf8'));
const C = Object.fromEntries(['site', 'about', 'works', 'numbers', 'brands', 'contact'].map(n => [n, read(n)]));
const icons = JSON.parse(fs.readFileSync(at('src/icons.json'), 'utf8'));
const logoSizes = JSON.parse(fs.readFileSync(at('src/logo-sizes.json'), 'utf8'));

const esc = x => String(x ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const lines = x => esc(String(x ?? '').trim()).replace(/\r?\n/g, '<br>');
const need = (v, where) => { if (v === undefined || v === null || String(v).trim() === '') problems.push(`خانة فاضية: ${where}`); return v; };
const MAX = 25 * 1024 * 1024;
const file = (p, where) => {
  need(p, where); if (!p) return '';
  const abs = at('public', p.replace(/^\/+/, ''));
  if (!abs.startsWith(at('public') + path.sep) || !fs.existsSync(abs)) { problems.push(`الملف غير موجود (${where}): ${p}`); return ''; }
  if (fs.statSync(abs).size > MAX) problems.push(`الملف أكبر من 25 ميجا (${where}): ${p}`);
  return p.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
};
const link = (u, where) => { need(u, where); if (!/^(https:\/\/|mailto:)/.test(u || '')) problems.push(`رابط غير صحيح (${where}): ${u}`); return esc(u); };

const { site, about, works: { works }, numbers: n, brands, contact } = C;
if (works.length !== 6) problems.push(`لازم 6 أعمال بالضبط، والموجود ${works.length}`);
if (brands.photos.length !== 2) problems.push(`لازم صورتين في قسم العلامات، والموجود ${brands.photos.length}`);
const wa = String(contact.whatsapp ?? '').replace(/\D/g, '');
if (wa.length < 10) problems.push('رقم الواتساب ناقص');

const int = (v, where) => { const x = Number(v); if (!Number.isInteger(x) || x < 0) problems.push(`رقم غير صحيح: ${where}`); return x; };
const total = int(n.total, 'مجموع الإعلانات');
if (total < 1 || total > 600) problems.push('مجموع الإعلانات لازم بين 1 و600');
const cap = v => Math.min(total, v);
const data = {
  works: works.map((w, i) => {
    const where = `العمل ${i + 1} (${w.title || 'بدون اسم'})`;
    const still = !!w.cover;
    return { t: need(w.title, where), k: w.kind || '', q: w.question || '', h: need(w.question_mark, where + ' السؤال'), d: w.text || '', n: w.note || '',
      v: file(w.video, where + ' المقطع'), s: file(w.cover || w.motion, where + ' صورة البطاقة'), still };
  }),
  tiles: [total, cap(int(n.repeat_ads, 'إعلانات العملاء المتكررين')), cap(int(n.top, 'إعلانات أكثر عميل'))],
  whatsapp: wa,
};

// توزيع الشعارات على صفوف من 3 أو 4، والأكبر في الوسط
const rows = k => { if (k < 5) return [k]; if (k === 5) return [3, 2]; const r = Math.ceil(k / 4), out = Array(r).fill(Math.floor(k / r)); let x = k % r, mid = (r - 1) / 2;
  [...out.keys()].sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid)).slice(0, x).forEach(i => out[i]++); return out; };
const spans = rows(brands.logos.length).flatMap(k => Array(k).fill(12 / k));

const parts = {
  skills: about.skills.map(s => `<div><dt>${esc(s.title)}</dt><dd>${lines(s.text)}</dd></div>`).join(''),
  numbers: [[n.total, n.total_label], [n.repeat, n.repeat_label], [n.top, n.top_label]].map(([a, b], i) => `<button aria-pressed="${i === 0}"><b>${esc(a)}</b>${esc(b)}</button>`).join('')
    + (n.period ? `<p>كل ورقة هنا إعلان، ${esc(n.period)}.</p>` : '')
    + (n.tiktok || n.snapchat ? `<p class="fo">يتابعني ${[n.tiktok && `<b>${esc(n.tiktok)}</b> في تيك توك`, n.snapchat && `<b>${esc(n.snapchat)}</b> في سناب`].filter(Boolean).join('، و')}.</p>` : ''),
  photos: brands.photos.map((p, i) => `<figure><span class="tp a"></span><img src="${file(p.image, `صورة ${i + 1}`)}" alt="${esc(p.alt || p.title)}"><figcaption><b>${esc(p.title)}</b>${esc(p.text)}</figcaption></figure>`).join(''),
  logos: brands.logos.map((l, i) => { const size = logoSizes[l.image]; return `<li style="grid-column:span ${spans[i]}"><img src="${file(l.image, `شعار ${l.name}`)}" alt="${esc(need(l.name, `اسم الشعار ${i + 1}`))}" style="--w:${size || 100}"${size ? '' : ' data-fix'}></li>`; }).join(''),
  links: [{ type: 'whatsapp', url: `https://wa.me/${wa}` }, ...contact.links].map(l => { const k = icons[l.type]; if (!k) { problems.push(`نوع رابط غير معروف: ${l.type}`); return ''; }
    const u = l.type === 'email' && !/^mailto:/.test(l.url) ? 'mailto:' + l.url : l.url;
    return `<li><a href="${link(u, k.name)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true">${k.svg}</svg>${k.name}</a></li>`; }).join(''),
  data: JSON.stringify(data).replace(/</g, '\\u003c'),
};
let html = fs.readFileSync(at('src/index.html'), 'utf8').replace(/\[\[([\w.]+)\]\]/g, (_, k) => {
  if (k in parts) return parts[k];
  const [a, b] = k.split('.'); return lines(need(C[a]?.[b], k));
});

if (problems.length) { console.error('ما انبنى الموقع، والنسخة المنشورة باقية مثل ما هي:\n- ' + problems.join('\n- ')); process.exit(1); }

if (preview) {
  const mime = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.woff2': 'font/woff2' };
  html = html.replace(/(?:design|photos|logos|covers)\/[^"')\s\\]+/g, p => { const f = at('public', decodeURIComponent(p)); return `data:${mime[path.extname(f).toLowerCase()]};base64,${fs.readFileSync(f).toString('base64')}`; });
}
const out = at(preview ? 'dist-preview' : 'dist');
fs.mkdirSync(out, { recursive: true });
fs.cpSync(at(preview ? 'public/videos' : 'public'), preview ? path.join(out, 'videos') : out, { recursive: true, filter: f => !path.basename(f).startsWith('.') });
fs.writeFileSync(path.join(out, 'index.html'), html);
console.log(`تم: ${path.join(out, 'index.html')}`);
