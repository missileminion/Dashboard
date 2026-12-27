// 成語 and 詩詞名言 of the day: which entry belongs to a date, and the short meaning a widget has room for.
export const dayNo = ymd => Math.round(Date.parse(ymd + "T00:00:00Z") / 864e5);
export const pick = (list, ymd, step) => list[((dayNo(ymd) * step) % list.length + list.length) % list.length];   // step shares no factor with the length: every entry once before any repeats
export function gist(w, def) {
  const t = def.split("\n").filter(l => !/^[△]/.test(l.trim())).join("").replace(/[＃◎△]/g, "");
  const ss = t.split("。").map(s => s.trim()).filter(Boolean);
  const see = def.match(/^即「([^」]+)」。/); if (see) return "同「" + see[1] + "」。";
  const src = /^(語本|語出|典出|見|出自|典源|「?.{1,9}」?之「|※)|典源.{0,4}作/;
  let s = ss.find(x => /^(後|今|或)?.{0,8}「[^」]+」.{0,4}(形容|比喻|指|表示|用|為|謂)/.test(x) && /^後/.test(x)) || ss.find(x => /(比喻|形容)/.test(x) && !src.test(x)) || ss.find(x => x.includes("「" + w + "」") && /指|形容|比喻/.test(x) && !src.test(x)) || ss.find(x => !src.test(x) && !/義同/.test(x) && x.length > 4) || ss.find(x => !src.test(x)) || ss[0];
  s = s.replace(/^(後世|後來|後)?(多|亦|則|遂|即|就|便|常|因|以)*(用|以|為|將|把)?(來)?(「[^」]+」)(一語|一詞|這句成語)?(，)?(用來|用以|用|來|則|亦|就|多|即)*/, "").replace(/^(，|、)/, "");
  if (s.length < 5) s = ss.find(x => !src.test(x) && x.length > 4 && !/^「[^」]+」(同|通)/.test(x)) || ss[0];
  return s + "。";
}
export const short = x => x.g || gist(x.w, x.d);   // the ministry's own short meaning (語義說明) where there is one
export async function sourceOf(L, w) { const i = L.I.findIndex(x => x.w === w); if (i < 0) return null; const r = await fetch(`data/moe/${String(Math.floor(i / 25)).padStart(2, "0")}.json`); if (!r.ok) throw new Error("source " + r.status); return (await r.json())[w] || null; }   // { s title, p passage (‹‹context››, [n] notes), n notes, r further sources, x the story }
let lists = null;   // { I: [{ w, d }], V: [{ k, s, a, t, m }] }, from data/daily.json (entries kept exactly as published)
export async function dailyLists() { if (!lists) { const r = await fetch("data/daily.json"); if (!r.ok) throw new Error("daily list " + r.status); lists = await r.json(); } return lists; }
export const idiomOf = (L, ymd) => pick(L.I, ymd, 337);
export const verseOf = (L, ymd) => pick(L.V, ymd, 17);
