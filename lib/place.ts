/** قراءة الموقع من رابط قوقل ماب أو من إحداثيات منسوخة. */
export type Place = { lat: number; lng: number };

const N = String.raw`(-?\d{1,3}(?:\.\d+)?)`;
const SEP = String.raw`\s*(?:,|،)[\s+]*`;
/** الدبوس نفسه */
const PIN = new RegExp(`!3d${N}!4d${N}`, "g");
const QUERY = new RegExp(`[?&](?:q|query|ll|destination|daddr|markers)=(?:loc:)?${N}${SEP}${N}`);
const PATH = new RegExp(`/(?:search|place|dir/)/?${N}${SEP}${N}`);
/** وسط الشاشة، مو الدبوس: آخر خيار */
const VIEW = new RegExp(`@${N},${N}`);
const PAIR = new RegExp(`^\\(?${N}${SEP}${N}\\)?$`);

const valid = (m: RegExpMatchArray | null | undefined): Place | null => {
  if (!m) return null;
  const [lat, lng] = [Number(m[1]), Number(m[2])];
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng) ? { lat, lng } : null;
};

export function parsePlace(text: string): Place | null {
  let t = text.trim();
  try {
    t = decodeURIComponent(t);
  } catch {}
  return valid([...t.matchAll(PIN)].at(-1)) ?? valid(t.match(PAIR)) ?? valid(t.match(QUERY)) ?? valid(t.match(PATH)) ?? valid(t.match(VIEW));
}

/** الدبوس من نص صفحة قوقل. وسط الخريطة فيها ما نعتمد عليه لأنه أحياناً موقع الخادم. */
export function pinInPage(html: string): Place | null {
  return valid([...html.matchAll(PIN)][0]) ?? valid(html.match(new RegExp(`markers=${N}(?:,|%2C)${N}`, "i")));
}

const HOSTS = /^(?:maps\.app\.goo\.gl|goo\.gl|consent\.google\.com|(?:www\.|maps\.)?google\.com(?:\.sa)?)$/;

/** رابط قوقل ماب فقط، عشان الخادم ما يفتح أي رابط ثاني. */
export function mapsUrl(text: string, base?: string): URL | null {
  const link = base ? text : text.match(/https?:\/\/\S+/)?.[0]; // المشاركة من الجوال تضيف اسم المكان قبل الرابط
  if (!link) return null;
  try {
    const url = new URL(link, base);
    if (url.protocol === "http:") url.protocol = "https:";
    return HOSTS.test(url.hostname) && !url.port && !url.username ? url : null;
  } catch {
    return null;
  }
}

export const mapLink = ({ lat, lng }: Place) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
export const mapFrame = ({ lat, lng }: Place) => `https://maps.google.com/maps?q=${lat},${lng}&z=17&hl=ar&output=embed`;
