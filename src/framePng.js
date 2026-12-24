// count = jumlah kotak foto transparan di tiap frame
const png = (folder, file, name, count) => ({
  id: `${folder}-${file}`, name, label: name, src: `/frames/${folder}/${file}`,
  count, topTag: 'PNG', bg: '#FFF0F1', text: '#9F0045',
});

export const PNG_FRAMES = [
  png('frame_1x3', 'frame1.png', 'Hollywood Mini', 3),
  png('frame_1x3', 'frame2.png', 'Kamera Mini', 3),
  png('frame_1x3', 'frame3.png', 'Cowgirl Mini', 3),
  png('frame_1x4', 'frame1.png', 'Hollywood Night', 4),
  png('frame_1x4', 'frame2.png', 'Kamera Nostalgia', 4),
  png('frame_1x4', 'frame3.png', 'Cowgirl Dump', 4),
  png('frame_2x2', 'frame1.png', 'Hollywood Kotak', 4),
  png('frame_2x2', 'frame2.png', 'Kamera Kenangan', 4),
  png('frame_2x2', 'frame3.png', 'Cowgirl Kotak', 4),
];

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

const cache = {};
const load = async (frame) => {
  const img = new Image();
  img.src = frame.src;
  await img.decode();
  return { img, holes: findHoles(img, frame.count) };
};

export async function drawPng(canvas, frame, photos, drawCover) {
  const ctx = canvas.getContext('2d');
  try {
    const { img, holes } = await (cache[frame.id] ||= load(frame));
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    holes.forEach((s, i) => drawCover(ctx, photos[i], s.x, s.y, s.w, s.h, 0));
    ctx.drawImage(img, 0, 0);
    if (holes.length < frame.count) throw new Error('kotak kurang');
  } catch (e) {
    delete cache[frame.id];
    ctx.fillStyle = '#9F0045';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(e.message === 'kotak kurang' ? 'Kotak foto belum transparan' : `File tidak ditemukan: ${frame.src}`, canvas.width / 2, 60, canvas.width - 20);
  }
}