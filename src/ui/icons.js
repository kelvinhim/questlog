/**
 * Authentic 8-Bit Pixel Art Inline SVG Icon System (16x16 pixel grid, crispEdges).
 * Every UI icon is drawn on an integer pixel grid for razor-sharp retro RPG aesthetics.
 */

const SPRITES = {
  logo: `<rect x="7" y="1" width="2" height="1"/><rect x="5" y="2" width="6" height="1"/><rect x="3" y="3" width="10" height="2"/><rect x="3" y="5" width="2" height="5"/><rect x="11" y="5" width="2" height="5"/><rect x="4" y="10" width="2" height="2"/><rect x="10" y="10" width="2" height="2"/><rect x="5" y="12" width="6" height="1"/><rect x="7" y="13" width="2" height="2"/><rect x="7" y="5" width="2" height="5" fill="var(--gold-bright)"/><rect x="6" y="6" width="4" height="3" fill="var(--accent)"/>`,
  sword: `<rect x="12" y="1" width="3" height="2"/><rect x="11" y="2" width="3" height="2"/><rect x="9" y="4" width="3" height="2"/><rect x="7" y="6" width="3" height="2"/><rect x="5" y="8" width="3" height="2"/><rect x="3" y="8" width="2" height="2"/><rect x="6" y="11" width="2" height="2"/><rect x="3" y="10" width="3" height="3"/><rect x="1" y="13" width="3" height="2"/>`,
  compass: `<rect x="5" y="1" width="6" height="2"/><rect x="3" y="3" width="2" height="2"/><rect x="11" y="3" width="2" height="2"/><rect x="1" y="5" width="2" height="6"/><rect x="13" y="5" width="2" height="6"/><rect x="3" y="11" width="2" height="2"/><rect x="11" y="11" width="2" height="2"/><rect x="5" y="13" width="6" height="2"/><rect x="8" y="5" width="3" height="3"/><rect x="5" y="8" width="3" height="3"/>`,
  flag: `<rect x="3" y="2" width="2" height="13"/><rect x="5" y="2" width="8" height="2"/><rect x="5" y="4" width="6" height="2"/><rect x="5" y="6" width="8" height="2"/>`,
  repeat: `<rect x="4" y="3" width="8" height="2"/><rect x="11" y="1" width="2" height="6"/><rect x="13" y="3" width="2" height="2"/><rect x="2" y="5" width="2" height="4"/><rect x="4" y="11" width="8" height="2"/><rect x="3" y="9" width="2" height="6"/><rect x="1" y="11" width="2" height="2"/><rect x="12" y="7" width="2" height="4"/>`,
  layers: `<rect x="6" y="2" width="4" height="2"/><rect x="3" y="4" width="10" height="2"/><rect x="1" y="6" width="14" height="2"/><rect x="2" y="9" width="12" height="2"/><rect x="2" y="12" width="12" height="2"/>`,
  clock: `<rect x="5" y="1" width="6" height="2"/><rect x="3" y="3" width="2" height="2"/><rect x="11" y="3" width="2" height="2"/><rect x="1" y="5" width="2" height="6"/><rect x="13" y="5" width="2" height="6"/><rect x="3" y="11" width="2" height="2"/><rect x="11" y="11" width="2" height="2"/><rect x="5" y="13" width="6" height="2"/><rect x="7" y="4" width="2" height="5"/><rect x="9" y="7" width="3" height="2"/>`,
  alert: `<rect x="7" y="1" width="2" height="2"/><rect x="6" y="3" width="4" height="2"/><rect x="5" y="5" width="2" height="2"/><rect x="9" y="5" width="2" height="2"/><rect x="4" y="7" width="2" height="2"/><rect x="10" y="7" width="2" height="2"/><rect x="3" y="9" width="2" height="2"/><rect x="11" y="9" width="2" height="2"/><rect x="2" y="11" width="12" height="3"/><rect x="7" y="6" width="2" height="4"/><rect x="7" y="11" width="2" height="2" fill="var(--bg-canvas)"/>`,
  bolt: `<rect x="8" y="1" width="4" height="2"/><rect x="6" y="3" width="4" height="2"/><rect x="4" y="5" width="5" height="2"/><rect x="3" y="7" width="10" height="2"/><rect x="7" y="9" width="5" height="2"/><rect x="6" y="11" width="4" height="2"/><rect x="4" y="13" width="4" height="2"/>`,
  coin: `<rect x="5" y="1" width="6" height="2"/><rect x="3" y="3" width="10" height="2"/><rect x="2" y="5" width="12" height="6"/><rect x="3" y="11" width="10" height="2"/><rect x="5" y="13" width="6" height="2"/><rect x="7" y="4" width="2" height="8" fill="var(--bg-canvas)"/>`,
  shield: `<rect x="4" y="1" width="8" height="2"/><rect x="2" y="3" width="12" height="6"/><rect x="3" y="9" width="10" height="2"/><rect x="5" y="11" width="6" height="2"/><rect x="7" y="13" width="2" height="2"/><rect x="7" y="4" width="2" height="5" fill="var(--bg-canvas)"/>`,
  journal: `<rect x="3" y="1" width="10" height="2"/><rect x="2" y="3" width="2" height="10"/><rect x="12" y="3" width="2" height="10"/><rect x="3" y="13" width="10" height="2"/><rect x="5" y="5" width="6" height="2"/><rect x="5" y="8" width="4" height="2"/><rect x="5" y="11" width="5" height="1"/>`,
  sliders: `<rect x="2" y="3" width="12" height="2"/><rect x="4" y="2" width="3" height="4"/><rect x="2" y="8" width="12" height="2"/><rect x="9" y="7" width="3" height="4"/><rect x="2" y="13" width="12" height="2"/><rect x="5" y="12" width="3" height="4"/>`,
  sparkles: `<rect x="7" y="1" width="2" height="4"/><rect x="7" y="11" width="2" height="4"/><rect x="1" y="7" width="4" height="2"/><rect x="11" y="7" width="4" height="2"/><rect x="5" y="5" width="6" height="6"/><rect x="12" y="2" width="2" height="2"/><rect x="2" y="12" width="2" height="2"/>`,
  refresh: `<rect x="5" y="2" width="7" height="2"/><rect x="10" y="1" width="2" height="5"/><rect x="12" y="3" width="2" height="2"/><rect x="3" y="4" width="2" height="5"/><rect x="4" y="12" width="7" height="2"/><rect x="4" y="10" width="2" height="5"/><rect x="2" y="11" width="2" height="2"/><rect x="11" y="7" width="2" height="5"/>`,
  search: `<rect x="4" y="2" width="6" height="2"/><rect x="2" y="4" width="2" height="6"/><rect x="10" y="4" width="2" height="6"/><rect x="4" y="10" width="6" height="2"/><rect x="10" y="10" width="2" height="2"/><rect x="12" y="12" width="3" height="3"/>`,
  check: `<rect x="12" y="3" width="3" height="3"/><rect x="10" y="5" width="3" height="3"/><rect x="8" y="7" width="3" height="3"/><rect x="6" y="9" width="3" height="3"/><rect x="4" y="9" width="3" height="3"/><rect x="2" y="7" width="3" height="3"/>`,
  trash: `<rect x="5" y="1" width="6" height="2"/><rect x="2" y="3" width="12" height="2"/><rect x="3" y="5" width="2" height="10"/><rect x="11" y="5" width="2" height="10"/><rect x="5" y="13" width="6" height="2"/><rect x="6" y="6" width="1" height="6"/><rect x="9" y="6" width="1" height="6"/>`,
  calendar: `<rect x="4" y="1" width="2" height="3"/><rect x="10" y="1" width="2" height="3"/><rect x="2" y="3" width="12" height="3"/><rect x="2" y="6" width="2" height="9"/><rect x="12" y="6" width="2" height="9"/><rect x="4" y="13" width="8" height="2"/><rect x="5" y="8" width="2" height="2"/><rect x="9" y="8" width="2" height="2"/><rect x="5" y="11" width="2" height="2"/>`,
  chevronDown: `<rect x="2" y="5" width="3" height="2"/><rect x="11" y="5" width="3" height="2"/><rect x="4" y="7" width="3" height="2"/><rect x="9" y="7" width="3" height="2"/><rect x="6" y="9" width="4" height="2"/><rect x="7" y="11" width="2" height="2"/>`,
  plus: `<rect x="7" y="2" width="2" height="12"/><rect x="2" y="7" width="12" height="2"/>`,
  x: `<rect x="2" y="2" width="3" height="3"/><rect x="11" y="2" width="3" height="3"/><rect x="5" y="5" width="6" height="6"/><rect x="2" y="11" width="3" height="3"/><rect x="11" y="11" width="3" height="3"/>`,
  lock: `<rect x="5" y="2" width="6" height="2"/><rect x="4" y="4" width="2" height="3"/><rect x="10" y="4" width="2" height="3"/><rect x="2" y="7" width="12" height="8"/><rect x="7" y="9" width="2" height="4" fill="var(--bg-canvas)"/>`,
  unlock: `<rect x="5" y="2" width="6" height="2"/><rect x="4" y="4" width="2" height="3"/><rect x="2" y="7" width="12" height="8"/><rect x="7" y="9" width="2" height="4" fill="var(--bg-canvas)"/>`,
  terminal: `<rect x="1" y="2" width="14" height="2"/><rect x="1" y="4" width="2" height="10"/><rect x="13" y="4" width="2" height="10"/><rect x="1" y="12" width="14" height="2"/><rect x="4" y="6" width="2" height="2"/><rect x="6" y="8" width="2" height="2"/><rect x="4" y="10" width="2" height="1"/><rect x="9" y="9" width="3" height="2"/>`,
  send: `<rect x="2" y="2" width="4" height="2"/><rect x="2" y="4" width="8" height="2"/><rect x="4" y="6" width="10" height="4"/><rect x="2" y="10" width="8" height="2"/><rect x="2" y="12" width="4" height="2"/>`,
  copy: `<rect x="5" y="5" width="9" height="9"/><rect x="7" y="7" width="5" height="5" fill="var(--bg-canvas)"/><rect x="2" y="2" width="8" height="2"/><rect x="2" y="4" width="2" height="6"/>`,
  book: `<rect x="2" y="2" width="5" height="2"/><rect x="9" y="2" width="5" height="2"/><rect x="1" y="4" width="6" height="10"/><rect x="9" y="4" width="6" height="10"/><rect x="7" y="4" width="2" height="10" opacity="0.6"/>`,
  film: `<rect x="1" y="3" width="14" height="10"/><rect x="3" y="5" width="2" height="2" fill="var(--bg-canvas)"/><rect x="3" y="9" width="2" height="2" fill="var(--bg-canvas)"/><rect x="11" y="5" width="2" height="2" fill="var(--bg-canvas)"/><rect x="11" y="9" width="2" height="2" fill="var(--bg-canvas)"/><rect x="6" y="6" width="4" height="4" fill="var(--bg-canvas)"/>`,
  cart: `<rect x="1" y="2" width="3" height="2"/><rect x="3" y="4" width="12" height="2"/><rect x="4" y="6" width="10" height="4"/><rect x="4" y="12" width="3" height="3"/><rect x="11" y="12" width="3" height="3"/>`,
  home: `<rect x="7" y="1" width="2" height="2"/><rect x="5" y="3" width="6" height="2"/><rect x="3" y="5" width="10" height="2"/><rect x="1" y="7" width="14" height="2"/><rect x="3" y="9" width="10" height="6"/><rect x="7" y="11" width="2" height="4" fill="var(--bg-canvas)"/>`,
  bulb: `<rect x="5" y="1" width="6" height="2"/><rect x="3" y="3" width="10" height="6"/><rect x="5" y="9" width="6" height="2"/><rect x="6" y="12" width="4" height="3"/>`,
  tag: `<rect x="2" y="2" width="6" height="2"/><rect x="2" y="4" width="8" height="4"/><rect x="4" y="8" width="8" height="4"/><rect x="8" y="12" width="4" height="2"/><rect x="4" y="4" width="2" height="2" fill="var(--bg-canvas)"/>`,
  dumbbell: `<rect x="1" y="5" width="2" height="6"/><rect x="3" y="3" width="2" height="10"/><rect x="5" y="7" width="6" height="2"/><rect x="11" y="3" width="2" height="10"/><rect x="13" y="5" width="2" height="6"/>`,
  brain: `<rect x="4" y="2" width="8" height="2"/><rect x="2" y="4" width="12" height="7"/><rect x="4" y="11" width="8" height="3"/><rect x="7" y="4" width="2" height="8" fill="var(--bg-canvas)"/><rect x="4" y="6" width="2" height="2" fill="var(--bg-canvas)"/><rect x="10" y="6" width="2" height="2" fill="var(--bg-canvas)"/>`,
  heart: `<rect x="2" y="3" width="4" height="2"/><rect x="10" y="3" width="4" height="2"/><rect x="1" y="5" width="14" height="4"/><rect x="3" y="9" width="10" height="2"/><rect x="5" y="11" width="6" height="2"/><rect x="7" y="13" width="2" height="2"/>`,
  users: `<rect x="4" y="2" width="4" height="4"/><rect x="10" y="3" width="3" height="3"/><rect x="2" y="7" width="8" height="6"/><rect x="10" y="8" width="4" height="5"/>`,
  folder: `<rect x="1" y="3" width="6" height="2"/><rect x="1" y="5" width="14" height="9"/><rect x="3" y="7" width="10" height="5" fill="var(--bg-canvas)" opacity="0.25"/>`,
  bot: `<rect x="7" y="1" width="2" height="2"/><rect x="3" y="3" width="10" height="9"/><rect x="1" y="6" width="2" height="4"/><rect x="13" y="6" width="2" height="4"/><rect x="5" y="6" width="2" height="2" fill="var(--bg-canvas)"/><rect x="9" y="6" width="2" height="2" fill="var(--bg-canvas)"/><rect x="5" y="10" width="6" height="1" fill="var(--bg-canvas)"/><rect x="4" y="13" width="8" height="2"/>`,
};

export const CATEGORY_ICON_CHOICES = [
  { id: "folder", label: "資料夾" },
  { id: "book", label: "閱讀" },
  { id: "film", label: "影劇/動漫" },
  { id: "cart", label: "超市/購物" },
  { id: "home", label: "家居/生活" },
  { id: "bulb", label: "靈感/寫作" },
  { id: "tag", label: "標籤" },
  { id: "compass", label: "探索" },
];

export function icon(name, extraClass = "") {
  const sprite = SPRITES[name] || SPRITES.layers;
  const cls = extraClass ? `icon ${extraClass}` : "icon";
  return `<span class="${cls}" aria-hidden="true"><svg viewBox="0 0 16 16" shape-rendering="crispEdges">${sprite}</svg></span>`;
}
