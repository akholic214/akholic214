const { chromium } = require('playwright');
const H = require('./helpers.js');
(async () => {
  const { server, url } = await H.startServer();
  const browser = await chromium.launch();
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: scheme });
    const pages = [];
    for (let i = 0; i < 4; i++) { const p = await ctx.newPage(); await p.goto(url + '?transport=local'); pages.push(p); }
    await pages[0].evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    const names = ['Paul', 'Andrei', 'Ioana', 'Mihai'];
    for (let i = 0; i < 4; i++) { await pages[i].fill('#player-name', names[i]); await pages[i].click('.avatar-opt >> nth=' + (i * 2)); }
    const code = await H.createRoom(pages[0], 'Paul');
    for (let i = 1; i < 4; i++) await H.joinRoom(pages[i], names[i], code);
    await pages[0].waitForFunction(() => document.querySelectorAll('#lobby-players li').length === 4);
    await H.setOption(pages[0], 'round', '60');
    await pages[0].click('#btn-start');
    const L = await H.currentLetter(pages[0]);
    for (const p of pages.slice(1)) await H.currentLetter(p);
    const w = (c, n) => H.validWord(c, L, n);
    await H.typeAnswers(pages[0], { tari: w('tari', 0), orase: w('orase', 0), munti: w('munti', 0) });
    await H.typeAnswers(pages[1], { tari: w('tari', 0), orase: w('orase', 1), munti: w('munti', 1), ape: w('ape', 0), plante: w('plante', 0), animale: w('animale', 0), nume: w('nume', 0) });
    await H.typeAnswers(pages[2], { tari: w('tari', 1), ape: w('ape', 1), nume: w('nume', 1) });
    await H.typeAnswers(pages[3], { orase: w('orase', 2) });
    await H.pressGata(pages[1], false);
    await pages[0].waitForTimeout(2500);
    await pages[0].click('#f-ape');
    await pages[0].screenshot({ path: `screenshots/progress-iphone-${scheme}.png` });
    await ctx.close();
  }
  await browser.close(); server.close();
})();
