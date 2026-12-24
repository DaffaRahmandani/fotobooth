// count = jumlah kotak foto transparan di tiap frame
const png = (folder, file, name, count) => ({
  id: `${folder}-${file}`, name, label: name, src: `/frames/${folder}/${file}`,
  count, topTag: 'PNG', bg: '#FFF0F1', text: '#9F0045',
});

// Taruh frame1.png s/d frame12.png di tiap folder. Yang belum ada otomatis disembunyikan.
// Ganti nama di sini sesuai gambarmu (urutannya frame1, frame2, dst).
const NAMA = {
  frame_1x3: ['Hollywood Mini', 'Kamera Mini', 'Cowgirl Mini', 'Classical Music'],
  frame_1x4: ['Hollywood Night', 'Kamera Nostalgia', 'Cowgirl Dump','Classical Music'],
  frame_2x2: ['Hollywood Kotak', 'Kamera Kenangan', 'Cowgirl Kotak','Classical Music'],
};
const KOTAK = { frame_1x3: 3, frame_1x4: 4, frame_2x2: 4 };
const MAKS = 12;


export const PNG_FRAMES = Object.keys(KOTAK).flatMap((folder) =>
  Array.from({ length: MAKS }, (_, i) => {
    const file = `frame${i + 1}.png`;
    const frame = png(folder, file, NAMA[folder][i] || `Koleksi ${i + 1}`, KOTAK[folder]);
    return frame;
  }));

// Cari area transparan yang tidak menyentuh tepi gambar
function findHoles(img, count) {
  const w = img.naturalWidth, h = img.naturalHeight;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;
  const seen = new Uint8Array(w * h);
  const holes = [];
  const stack = [];
  const visit = (p) => {
    if (!seen[p] && data[p * 4 + 3] < 40) {
      seen[p] = 1;
      stack.push(p);
    }
  };
  for (let start = 0; start < w * h; start++) {
    visit(start);
    if (!stack.length) continue;
    let x1 = w, y1 = h, x2 = 0, y2 = 0, area = 0, edge = false;
    while (stack.length) {
      const p = stack.pop();
      const x = p % w, y = (p - x) / w;
      area++;
      x1 = Math.min(x1, x); x2 = Math.max(x2, x);
      y1 = Math.min(y1, y); y2 = Math.max(y2, y);
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge = true;
      if (x > 0) visit(p - 1);
      if (x < w - 1) visit(p + 1);
      if (y > 0) visit(p - w);
      if (y < h - 1) visit(p + w);
    }
    if (!edge && area > w * h * 0.01) holes.push({ x: x1, y: y1, w: x2 - x1 + 1, h: y2 - y1 + 1, area });
  }
  return holes
    .sort((a, b) => b.area - a.area)
    .slice(0, count)
    .sort((a, b) => (Math.abs(a.y - b.y) > a.h / 2 ? a.y - b.y : a.x - b.x));
}

// Muat font Playfair Display miring (biasa & tebal) supaya pasti terpakai di canvas
const link = typeof document !== 'undefined' && document.createElement('link');
const fontSiap = !link ? null : new Promise((res) => {
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@1,500;1,700&display=swap';
  link.onload = link.onerror = res;
  document.head.appendChild(link);
}).then(() => Promise.all([500, 700].map((b) => document.fonts.load(`italic ${b} 40px "Playfair Display"`)))).catch(() => {});

const cache = {};
const load = async (frame) => {
  const img = new Image();
  img.src = frame.src;
  await img.decode();
  return { img, holes: findHoles(img, frame.count) };
};

export async function drawPng(canvas, frame, photos, drawCover, info) {
  const ctx = canvas.getContext('2d');
  await fontSiap;
  try {
    const { img, holes } = await (cache[frame.id] ||= load(frame));
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    holes.forEach((s, i) => drawCover(ctx, photos[i], s.x, s.y, s.w, s.h, 0));
    ctx.drawImage(img, 0, 0);
    {
      const { width: w, height: h } = canvas;
      const geser = info.geser / 100;
      // Warna teks mengikuti latar: latar gelap = krem, latar terang = marun
      const [cr, cg, cb, ca] = ctx.getImageData(Math.round(w / 2), Math.round(h * Math.min(0.97, Math.max(0.02, 0.945 + geser))), 1, 1).data;
      const gelap = ca > 0 && cr * 0.3 + cg * 0.59 + cb * 0.11 < 140;
      const t = { nama: 0.94, tanggal: 0.956, warna: gelap ? '#FBEFD5' : '#45090F', klasik: true };
      ctx.fillStyle = t.warna;
      ctx.textAlign = 'center';
      const serif = (px, tebal = 500) => `italic ${tebal} ${Math.round(px)}px "Playfair Display", Georgia, serif`;
      ctx.font = serif(h * 0.02, 700);
      const tulis = (str, y) => {
        ctx.fillText(str, w / 2, h * (y + geser), w * 0.45);
      };
      tulis(info.names, t.nama);
      ctx.font = serif(h * 0.0145);
      // Gaya klasik: "08.06.26 · 04:12" jadi "08/06/2026"
      const m = info.date.match(/^(\d\d)\.(\d\d)\.(\d\d) ·/);
      tulis(t.klasik && m ? `${m[1]}/${m[2]}/20${m[3]}` : info.date, t.tanggal);
    }
    if (holes.length < frame.count) throw new Error('kotak kurang');
  } catch (e) {
    delete cache[frame.id];
    ctx.fillStyle = '#9F0045';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(e.message === 'kotak kurang' ? 'Kotak foto belum transparan' : `File tidak ditemukan: ${frame.src}`, canvas.width / 2, 60, canvas.width - 20);
  }
}