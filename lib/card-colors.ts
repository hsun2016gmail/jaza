/** ألوان بطاقة الولاء. الفاضي = لون جازة. */
export const CARD_COLOR = "#241b15";
export const CARD_ACCENT = "#c44b00";
export const PALETTES: [string, string, string][] = [
  ["بني", CARD_COLOR, CARD_ACCENT],
  ["أخضر", "#2c4a49", "#b04526"],
  ["كحلي", "#1d2c4d", "#c9a24b"],
  ["عنابي", "#5b1a2b", "#d9a066"],
  ["وردي", "#f3d3d8", "#b8506b"],
  ["أسود", "#111111", "#8a8a8a"],
];
export const isColor = (x: unknown): x is string => typeof x === "string" && /^#[0-9a-f]{6}$/.test(x);

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** لون الكتابة الأوضح فوق اللون: أبيض أو أسود. فأي لون يختاره المالك تبقى بطاقته مقروءة. */
export const textOn = (hex: string) => (1.05 / (luminance(hex) + 0.05) >= (luminance(hex) + 0.05) / 0.05 ? "#ffffff" : "#000000");
