// Make sure every glyph painted onto a canvas texture is present before the textures are drawn.
import { SIGNS } from './world.js';
export async function loadFonts() {
  const t = Object.values(SIGNS).flatMap(k => [...k.V, ...k.H]).join('') + '雲豹藍鵲台灣黑熊太魯閣高麗菜一顆五十阿嬤滷肉飯珍奶超人熱炒起跳福爾摩沙慢禁行機車待轉停九份老街夜市加速半糖少冰全油門東西橫貫公路北信義不斷崖清水暮色山城小心落石衝恭賀新禧國泰民安風調雨順長春祠茶樓芋圓個人車隊空';
  const f = ['900 40px "Noto Sans TC"', '700 40px "Noto Sans TC"', '900 40px "Noto Serif TC"', '400 40px "WDXL Lubrifont TC"', '700 40px "LXGW WenKai TC"', '900 40px "Overpass"', '700 40px "Overpass"', 'italic 600 40px "Barlow Condensed"', 'italic 700 40px "Barlow Condensed"', '600 40px "Barlow Condensed"'];
  await Promise.race([Promise.allSettled(f.map(x => document.fonts.load(x, /Overpass|Barlow/.test(x) ? 'TAXI 0123' : t))), new Promise(r => setTimeout(r, 9000))]);
}
