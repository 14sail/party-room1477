// 就你最會算的全部解答：不同的算法都列、同一種只列一次；最多的那題電視和手機都放得下
const { startGame } = require('../room-setup.cjs');
// 0 還是 0，其他數字換成不特別的小數：值一樣就是同一種算法
const NUM = [0, 1.137, 2.291, 3.413, 4.559, 5.677, 6.823, 7.939, 9.071, 10.193];
const calc = (e, num) =>
  eval(
    e
      .replace(/−/g, '-')
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/\d/g, (c) => '(' + num(c) + ')'),
  );
const key = (e) => calc(e, (c) => NUM[c]).toPrecision(9);

module.exports = async (w) => {
  const g = await startGame(w, 'c24', {}, { solo: true });
  let qi = 0;
  const show = async (d) => {
    qi++;
    await w.edit(
      (x) => (x.rooms.PARTY2.play = { c24: { d, qi, st: w.time - 9000, qt: w.time - 13700, rv: { [qi]: true } } }),
    );
    await w.tick(300);
    return g.tv.page.locator('.c24-all li').allInnerTexts();
  };
  for (const [d, must] of [
    ['2448', '(4 + 8) × (4 − 2)'],
    ['2245', '2 × 2 × 5 + 4'],
    ['2356', '2 × 5 × 3 − 6'],
    ['0146', '0 × 1 + 4 × 6'],
    ['3388', '8 ÷ (3 − 8 ÷ 3)'],
    ['1789', '1 × 8 × (9 − 7) + 8'],
  ]) {
    const list = await show(d);
    for (const e of list) {
      if (Math.abs(calc(e, (c) => c) - 24) > 1e-9) throw new Error(d + ' 算錯：' + e);
      if (e.replace(/\D/g, '').split('').sort().join('') !== d) throw new Error(d + ' 數字不對：' + e);
    }
    const keys = list.map(key);
    if (new Set(keys).size !== keys.length) throw new Error(d + ' 重複列同一種：' + list.join('；'));
    if (d !== '1789' && !keys.includes(key(must))) throw new Error(d + ' 沒列 ' + must + '：' + list.join('；'));
  }
  // 1789 有 15 種，是最多的
  for (const [width, height] of [
    [1920, 1080],
    [1280, 720],
  ]) {
    await g.tv.page.setViewportSize({ width, height });
    const n = (await show('1789')).length;
    if (n !== 15) throw new Error('1789 應該有 15 種，現在 ' + n);
    const r = await g.tv.page.evaluate(() => {
      const all = document.querySelector('.c24-all');
      const box = all.getBoundingClientRect();
      const li = [...all.children].map((x) => x.getBoundingClientRect());
      const cards = document.querySelector('.c24-cards').getBoundingClientRect();
      return {
        cut: li.some((x) => x.top < box.top - 1 || x.bottom > box.bottom + 1 || x.left < 0 || x.right > innerWidth),
        up: cards.top < document.querySelector('.mm-top').getBoundingClientRect().bottom - 1,
        size: parseFloat(getComputedStyle(all).fontSize) / innerHeight,
      };
    });
    if (r.cut || r.up || r.size < 0.035) throw new Error('電視放不下解答 ' + width + '：' + JSON.stringify(r));
  }
  await g.ann.tap('[data-tab=game]');
  for (const width of [320, 375]) {
    await g.ann.page.setViewportSize({ width, height: 667 });
    const wide = await g.ann.page.evaluate(
      () =>
        document.documentElement.scrollWidth > innerWidth ||
        [...document.querySelectorAll('.c24-sol li')].some((x) => x.scrollWidth > x.clientWidth + 1),
    );
    if (wide) throw new Error('手機放不下解答 ' + width);
  }
  await w.snap('最多種解法');
};
