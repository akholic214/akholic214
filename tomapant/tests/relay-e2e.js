'use strict';
/* Relay test: the straight phone-to-phone link is switched off, so every message
 * must travel through a relay (TURN) server. Uses a local relay and a local
 * signalling server. Run: node tests/relay-e2e.js */
const { chromium } = require('playwright');
const { PeerServer } = require('peer');
const Turn = require('node-turn');
const H = require('./helpers.js');

let failures = 0;
function check(cond, msg) { if (!cond) { failures++; console.log('  FAIL: ' + msg); } else console.log('  ok: ' + msg); }

(async () => {
  const PORT = 9500 + Math.floor(Math.random() * 300);
  const TURN_PORT = 3500 + Math.floor(Math.random() * 300);
  PeerServer({ port: PORT, host: '127.0.0.1', path: '/' });
  const turn = new Turn({ listeningPort: TURN_PORT, listeningIps: ['127.0.0.1'], relayIps: ['127.0.0.1'], authMech: 'long-term', credentials: { test: 'test' }, debugLevel: 'OFF' });
  turn.start();
  const { server, url } = await H.startServer();
  const browser = await chromium.launch({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'] });
  const q = `?peerserver=127.0.0.1:${PORT}&turn=127.0.0.1:${TURN_PORT}&relayonly=1&rounds=1`;
  try {
    const mk = async () => { const c = await browser.newContext(); const p = await c.newPage(); await p.goto(url + q); return p; };
    const host = await mk(); const guest = await mk();
    const code = await H.createRoom(host, 'Gazda');
    await H.joinRoom(guest, 'Oaspete', code);
    await host.waitForFunction(() => document.querySelectorAll('#lobby-players li').length === 2, null, { timeout: 20000 });
    check(true, 'two browsers connected with the straight link disabled (relay only)');
    await host.click('#btn-start');
    const L = await H.currentLetter(host); await H.currentLetter(guest);
    await H.typeAnswers(host, { tari: H.validWord('tari', L, 0) });
    await H.typeAnswers(guest, { tari: H.validWord('tari', L, 0), orase: H.validWord('orase', L, 0) });
    await host.waitForFunction(() => document.querySelector('#om-orase .om.on'), null, { timeout: 10000 });
    check(true, 'live progress arrives through the relay');
    await H.pressGata(host, true); await H.pressGata(guest, true);
    await host.waitForSelector('#screen-results.active', { timeout: 20000 }); await guest.waitForSelector('#screen-results.active', { timeout: 20000 });
    await H.waitForAnimation(host);
    const s1 = await H.readSheet(host, '#results-sheet', 'p1'); const s2 = await H.readSheet(guest, '#results-sheet', 'p2');
    check(s1.rows[0].total === 5 && s2.rows[0].total === 15, `round scored through the relay: ${s1.rows[0].total} and ${s2.rows[0].total}`);
  } catch (e) { failures++; console.log('  ERROR: ' + (e.stack || e)); }
  await browser.close(); server.close(); turn.stop();
  console.log(failures ? `\nRELAY E2E: ${failures} failure(s)` : '\nRELAY E2E: all checks passed');
  process.exit(failures ? 1 : 0);
})();
