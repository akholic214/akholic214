'use strict';
/* Real PeerJS test: a local PeerServer for signalling and genuine WebRTC data
 * channels between separate browser contexts. Run: node tests/peer-e2e.js */
const { chromium } = require('playwright');
const { PeerServer } = require('peer');
const H = require('./helpers.js');

let failures = 0;
function check(cond, msg) { if (!cond) { failures++; console.log('  FAIL: ' + msg); } else console.log('  ok: ' + msg); }

(async () => {
  const PORT = 9000 + Math.floor(Math.random() * 500);
  const ps = PeerServer({ port: PORT, host: '127.0.0.1', path: '/' });
  const { server, url } = await H.startServer();
  const browser = await chromium.launch({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
  const q = `?peerserver=127.0.0.1:${PORT}&rounds=2`;
  const logs = [];
  async function newPlayer() {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
    p.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
    await p.goto(url + q);
    return p;
  }
  try {
    const host = await newPlayer(); const guest = await newPlayer(); const third = await newPlayer();
    const code = await H.createRoom(host, 'Gazda');
    console.log('  room', code);
    await H.joinRoom(guest, 'Oaspete', code);
    await H.joinRoom(third, 'Trei', code.toLowerCase());
    await host.waitForFunction(() => document.querySelectorAll('#lobby-players li').length === 3, null, { timeout: 15000 });
    check(true, 'three separate browser contexts connected over real PeerJS/WebRTC');
    // joining a room that does not exist gives the friendly error
    const stray = await newPlayer();
    await stray.fill('#player-name', 'Rătăcit'); await stray.fill('#join-code', 'ZZZZ9'); await stray.click('#btn-join');
    await stray.waitForFunction(() => document.getElementById('start-error').style.display !== 'none', null, { timeout: 30000 });
    check((await stray.textContent('#start-error')).includes('Camera nu există'), 'missing room error: ' + (await stray.textContent('#start-error')));
    await host.selectOption('#set-grace', '5');
    await host.click('#btn-start');
    const pages = [host, guest, third];
    for (let round = 0; round < 2; round++) {
      const L = await H.currentLetter(host);
      for (const p of pages.slice(1)) check((await H.currentLetter(p)) === L, 'guest sees letter ' + L);
      const t = await Promise.all(pages.map((p) => p.evaluate(() => { const l = window.__tomapantDev.getLocal(); return l.deadline - Date.now(); })));
      check(Math.abs(t[0] - t[1]) < 1500 && Math.abs(t[0] - t[2]) < 1500, 'timers in sync: ' + t.map((x) => Math.round(x / 1000)).join(', ') + ' s');
      await H.typeAnswers(host, { tari: H.validWord('tari', L, 0), orase: H.validWord('orase', L, 0), nume: H.unknownWord(L, 'p' + round) });
      await H.typeAnswers(guest, { tari: H.validWord('tari', L, 0), orase: H.validWord('orase', L, 1) });
      await H.typeAnswers(third, { tari: H.validWord('tari', L, 1), animale: H.validWord('animale', L, 0) });
      if (round === 1) {
        // drop the guest's connection mid-round and let it reconnect
        await guest.evaluate(() => window.__tomapantDev.disconnect());
        await guest.waitForFunction(() => document.getElementById('conn-bar').style.display !== 'none');
        await guest.waitForFunction(() => document.getElementById('conn-bar').style.display === 'none', null, { timeout: 30000 });
        check((await guest.inputValue('#f-orase')) === H.validWord('orase', L, 1), 'guest reconnected over PeerJS with answers kept');
      }
      await H.pressGata(host, true); await H.pressGata(guest, true); await H.pressGata(third, true);
      await H.review(guest, {}); await H.review(third, {});
      for (const p of pages) await p.waitForSelector('#screen-results.active', { timeout: 20000 });
      await H.waitForAnimation(host);
      const s1 = await H.readSheet(host, '#results-sheet', 'p1'); const s2 = await H.readSheet(guest, '#results-sheet', 'p2'); const s3 = await H.readSheet(third, '#results-sheet', 'p3');
      check(JSON.stringify(s1.rows[round].cells.map((c) => c.pts)) === JSON.stringify([5, 10, 0, 0, 0, 0, 10]), 'host row ' + JSON.stringify(s1.rows[round].cells.map((c) => c.pts)));
      check(JSON.stringify(s2.rows[round].cells.map((c) => c.pts)) === JSON.stringify([5, 10, 0, 0, 0, 0, 0]), 'guest row');
      check(JSON.stringify(s3.rows[round].cells.map((c) => c.pts)) === JSON.stringify([10, 0, 0, 0, 0, 10, 0]), 'third row');
      await host.click('#btn-next-round');
    }
    for (const p of pages) await p.waitForSelector('#screen-gameover.active', { timeout: 20000 });
    check((await host.textContent('#verdict')).includes('Ai câștigat'), 'host wins 50 to 30 and 40');
    await host.click('#btn-rematch');
    for (const p of pages) await H.currentLetter(p);
    check(true, 'rematch reaches every player over PeerJS');
    // --- silent connection loss: the guest stops answering without closing the link ---
    await guest.evaluate(() => window.__tomapantDev.mute(true));
    await host.waitForFunction(() => document.querySelectorAll('#opp-status .chip.off').length === 1, null, { timeout: 25000 });
    check(true, 'host notices a silent guest within the heartbeat window');
    await guest.waitForFunction(() => document.getElementById('conn-bar').style.display !== 'none', null, { timeout: 25000 });
    await guest.waitForFunction(() => document.getElementById('conn-bar').style.display === 'none', null, { timeout: 30000 });
    await host.waitForFunction(() => document.querySelectorAll('#opp-status .chip.off').length === 0, null, { timeout: 15000 });
    check(true, 'silent guest detects the dead link itself and reconnects');
    // --- host refresh in the middle of the game: same room code, guests come back on their own ---
    for (const p of pages) await H.pressGata(p, true);
    for (const p of pages) await p.waitForSelector('#screen-results.active', { timeout: 20000 });
    await host.reload();
    await host.waitForSelector('#screen-results.active', { timeout: 30000 });
    await host.waitForFunction(() => { const st = window.__tomapantDev.getState(); return st && st.players.every((p) => p.connected); }, null, { timeout: 45000 });
    check(true, 'host refreshed, re-opened the same room, both guests reconnected');
    await host.click('#btn-next-round');
    for (const p of pages) await H.currentLetter(p);
    check((await guest.textContent('#round-num')).trim() === '2', 'game continues after the host refresh');
    // --- host refresh in the middle of a round: the round keeps running ---
    const Lr = await H.currentLetter(host);
    await H.typeAnswers(host, { orase: H.validWord('orase', Lr, 0) });
    await host.waitForTimeout(400);
    await host.reload();
    await host.waitForSelector('#screen-round.active', { timeout: 30000 });
    check((await host.inputValue('#f-orase')) === H.validWord('orase', Lr, 0), 'host refresh mid-round keeps the typed answer');
    const left = await host.evaluate(() => window.__tomapantDev.getLocal().deadline - Date.now());
    check(left > 60000 && left < 120000, 'round timer continues after the host refresh: ' + Math.round(left / 1000) + ' s left');
    await host.waitForFunction(() => window.__tomapantDev.getState().players.every((p) => p.connected), null, { timeout: 45000 });
    for (const p of pages) await H.pressGata(p, true);
    for (const p of pages) await p.waitForSelector('#screen-results.active', { timeout: 20000 });
    check(true, 'round finishes normally after the host refresh');
    // --- one-tap join from a shared link, and leaving the lobby ---
    const h2 = await newPlayer();
    const code2 = await H.createRoom(h2, 'Gazda2');
    const ctx = await browser.newContext();
    const tap = await ctx.newPage();
    await tap.goto(url + q); await tap.evaluate(() => localStorage.setItem('tomapant_nume', 'Linkuț'));
    await tap.goto(url + q + '&cod=' + code2);
    await tap.waitForSelector('#screen-lobby.active', { timeout: 20000 });
    await h2.waitForFunction(() => document.querySelectorAll('#lobby-players li').length === 2, null, { timeout: 15000 });
    check(true, 'opening a shared link with a saved name joins the room with no typing');
    await tap.click('#lobby-leave');
    await h2.waitForFunction(() => document.querySelectorAll('#lobby-players li').length === 1, null, { timeout: 15000 });
    check((await h2.$eval('#btn-start', (b) => b.disabled)), 'a guest who leaves the lobby is removed and Start is disabled again');
    check(logs.length === 0, 'no page errors: ' + logs.slice(0, 3).join(' | '));
  } catch (e) { failures++; console.log('  ERROR: ' + (e.stack || e)); console.log(logs.slice(0, 5).join('\n')); }
  await browser.close(); server.close();
  console.log(failures ? `\nPEER E2E: ${failures} failure(s)` : '\nPEER E2E: all checks passed');
  process.exit(failures ? 1 : 0);
})();
