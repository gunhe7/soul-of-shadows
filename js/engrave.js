// 금속에 새긴 글자. SHADOWS 원본(four-shadows/src/wheel3d.js)의 것. 전장의 원판(wheelart.js)과 상점의 3D(desk3d.js)가 함께 쓴다
const Engrave = (() => {
  const DIGIT = "Cinzel, 'Times New Roman', serif", HAN = "'Nanum Myeongjo', serif";
  /** R = 또렷한 글자, G = 번진 글자 (높이). draw(g, put) 의 put(글, 글꼴, 가운데 x, y, 최대 너비) */
  function engrave(w, h, blur, draw) {
    const sheet = (b) => {
      const g = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true });
      Object.assign(g, { fillStyle: '#fff', textAlign: 'center', textBaseline: 'alphabetic', filter: b ? `blur(${b}px)` : 'none' });
      draw(g, (t, font, cx, cy, wide = 1e4) => {
        g.font = font;
        const m = g.measureText(t), k = Math.min(1, wide / m.width);
        g.save(), g.translate(cx, cy + ((m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2) * k), g.scale(k, k), g.fillText(t, 0, 0), g.restore();
      });
      return g.getImageData(0, 0, w, h);
    };
    const a = sheet(0), b = sheet(blur).data;
    for (let i = 0; i < b.length; i += 4) [a.data[i], a.data[i + 1], a.data[i + 2], a.data[i + 3]] = [a.data[i + 3], b[i + 3], 0, 255];
    return a;
  }
  /** 단추의 숫자(1~8)와 발동 명패 */
  const tags = () => engrave(1024, 256, 4, (g, put) => {
    for (let i = 0; i < 8; i++) put(String(i + 1), `900 104px ${DIGIT}`, i * 128 + 64, 64, 96);
    put('발동', `800 82px ${HAN}`, 192, 192, 300);
  });
  const fonts = () => Promise.all([document.fonts.load(`900 104px ${DIGIT}`, '0123456789/'), document.fonts.load(`800 82px ${HAN}`, '발동보유구슬뽑기')]);
  return { engrave, tags, fonts, DIGIT, HAN };
})();
