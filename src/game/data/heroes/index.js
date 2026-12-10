// 英雄注册表。暂未添加正式英雄：在此 import 你的英雄文件并加入 HEROES 数组。
import template from './_template.js';
import angie from './angie.js';
import tianyi from './tianyi.js';
import jet from './jet.js';
import sky from './sky.js';

export const HEROES = [
  angie,
  tianyi,
  jet,
  sky,
  // 例如：import myHero from './myHero.js'; 然后写 myHero,
];

// 开发/测试：URL 带 ?demo=1 时加载示例模板英雄
export function getHeroes() {
  const demo = typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo');
  return demo ? [...HEROES, template] : HEROES;
}
