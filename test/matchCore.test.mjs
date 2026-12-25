// 친구 초대 1:1 대전의 규칙 층: 방장·손님 두 상태 기계를 메모리 버스로 잇고, 유실·역순·위조·재연결·재대국을 본다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CODE_LEN, RESEND_MS, createMatchCore, newRoomCode, parseRoomCode } from '../src/net/matchCore.js';

function room({ drop = () => false } = {}) {
  let t = 1000;
  const now = () => t;
  const peers = [];
  const sent = [];
  const signing = new Set();   // 아직 안 끝난 서명(WebCrypto 는 다른 스레드라 느린 PC · CI 에서 몇 번 기다려야 끝날지 모른다)
  const bus = (msg) => { sent.push(msg); if (drop(msg)) return; for (const p of peers) p.core.receive(structuredClone(msg)); };
  const add = (id, opts = {}) => {
    const applied = [];
    const p = { id, applied, failNext: false };
    if (opts.signPly) {
      const sign = opts.signPly;
      opts = { ...opts, signPly: (...a) => { const job = Promise.resolve(sign(...a)); signing.add(job); job.finally(() => signing.delete(job)).catch(() => {}); return job; } };
    }
    p.core = createMatchCore({ id, now, send: bus, apply: async (mv) => { if (p.failNext) { p.failNext = typeof p.failNext === 'number' ? p.failNext - 1 : false; return false; } applied.push(mv); return true; }, ...opts });
    peers.push(p);
    return p;
  };
  // 서명이 실제로 끝난 뒤에 메시지가 다 오갈 때까지 기다린다 — 횟수만 세면 CI 에서 서명보다 먼저 끝난다(11-26 부터 네 번 실패).
  const settle = async () => {
    const drain = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
    await drain();
    while (signing.size) { await Promise.allSettled([...signing]); await drain(); }
  };
  return { add, settle, sent, peers, advance: (ms) => { t += ms; }, remove: (p) => peers.splice(peers.indexOf(p), 1) };
}

test('room codes are 6 safe characters and can be read back from an invite link', () => {
  const code = newRoomCode(() => 0.5);
  assert.equal(code.length, CODE_LEN);
  assert.equal(parseRoomCode(`https://x.pages.dev/?room=${code.toLowerCase()}`), code);
  assert.equal(parseRoomCode(` ${code} `), code);
  assert.equal(parseRoomCode('ABC'), null);
  assert.equal(parseRoomCode('ABCDE0'), null, '0 is not used (looks like O)');
});

test('the guest gets the other color and both sides see each move once', async () => {
  const r = room();
  const host = r.add('h', { host: true, hostColor: 'w' });
  const guest = r.add('g', { host: false });
  guest.core.join();
  await r.settle();
  assert.equal(guest.core.view().myColor, 'b');
  assert.deepEqual(guest.core.takeReset(), { color: 'b', game: 1, moves: [] });
  await r.settle();
  assert.ok(host.core.local({ from: 'e2', to: 'e4' }));
  await r.settle();
  assert.deepEqual(guest.applied, [{ from: 'e2', to: 'e4', promotion: undefined }]);
  assert.equal(host.core.view().waitingAck, 0, 'the guest acked');
  assert.equal(guest.core.local({ from: 'e2', to: 'e4' }), false, 'not the guest’s color');
  assert.ok(guest.core.local({ from: 'e7', to: 'e5' }));
  await r.settle();
  assert.equal(host.applied.length, 1);
  assert.equal(host.core.view().plies, 2);
  assert.equal(guest.core.view().plies, 2);
});

test('a lost move is sent again until acked, and a duplicate is not applied twice', async () => {
  let dropped = 0;
  const r = room({ drop: (m) => m.t === 'move' && dropped++ === 0 });
  const host = r.add('h', { host: true });
  const guest = r.add('g', { host: false });
  guest.core.join();
  await r.settle();
  guest.core.takeReset();
  await r.settle();
  host.core.local({ from: 'd2', to: 'd4' });
  await r.settle();
  assert.equal(guest.applied.length, 0, 'first send lost');
  r.advance(RESEND_MS);
  host.core.tick();
  await r.settle();
  assert.equal(guest.applied.length, 1);
  guest.core.receive({ t: 'move', seq: 1, uci: 'd2d4', from: 'h' });
  await r.settle();
  assert.equal(guest.applied.length, 1, 'duplicate ignored');
});

test('forged, out-of-order and failed moves never advance the count', async () => {
  const r = room();
  const host = r.add('h', { host: true });
  const guest = r.add('g', { host: false });
  guest.core.join();
  await r.settle();
  guest.core.takeReset();
  await r.settle();
  host.core.local({ from: 'e2', to: 'e4' });
  await r.settle();
  // 손님이 흑 차례에 불법 수(퀸 점프)를 보낸 척
  host.core.receive({ t: 'move', seq: 2, uci: 'd8h4', from: 'g' });
  await r.settle();
  assert.equal(host.core.view().plies, 1);
  // 번호를 건너뛴 수
  host.core.receive({ t: 'move', seq: 3, uci: 'e7e5', from: 'g' });
  await r.settle();
  assert.equal(host.core.view().plies, 1);
  // 엔진이 적용에 실패하면 번호를 올리지 않는다(옛 수신 큐의 결함)
  host.failNext = true;
  host.core.receive({ t: 'move', seq: 2, uci: 'e7e5', from: 'g' });
  await r.settle();
  assert.equal(host.core.view().plies, 1);
  host.core.receive({ t: 'move', seq: 2, uci: 'e7e5', from: 'g' });
  await r.settle();
  assert.equal(host.core.view().plies, 2);
});

test('a third person is told the room is full', async () => {
  const r = room();
  r.add('h', { host: true });
  const guest = r.add('g', { host: false });
  guest.core.join();
  await r.settle();
  const third = r.add('x', { host: false });
  third.core.join();
  await r.settle();
  assert.equal(third.core.view().full, true);
  assert.equal(third.core.view().myColor, null);
});

test('a guest that reloads gets the whole game back from the host', async () => {
  const r = room();
  const host = r.add('h', { host: true, hostColor: 'b' });
  const guest = r.add('g', { host: false });
  guest.core.join();
  await r.settle();
  guest.core.takeReset();
  await r.settle();
  guest.core.local({ from: 'g1', to: 'f3' });
  await r.settle();
  host.core.local({ from: 'g8', to: 'f6' });
  await r.settle();
  r.remove(guest);
  const again = r.add('g', { host: false });
  again.core.join();
  await r.settle();
  const reset = again.core.takeReset();
  assert.equal(reset.color, 'w');
  assert.equal(reset.moves.length, 2);
  await r.settle();
  assert.equal(again.core.view().plies, 2);
  assert.ok(again.core.local({ from: 'e2', to: 'e4' }), 'white to move after the reload');
});

test('resign ends both sides; a rematch swaps the colors', async () => {
  const r = room();
  const host = r.add('h', { host: true, hostColor: 'w' });
  const guest = r.add('g', { host: false });
  guest.core.join();
  await r.settle();
  guest.core.takeReset();
  await r.settle();
  guest.core.resign();
  await r.settle();
  assert.deepEqual(host.core.view().ended, { result: 'win', reason: 'resign' });
  assert.deepEqual(guest.core.view().ended, { result: 'loss', reason: 'resign' });
  guest.core.rematch();
  await r.settle();
  assert.equal(host.core.view().rematch, 'peer');
  host.core.rematch();
  await r.settle();
  assert.equal(host.core.takeReset().color, 'b');
  assert.equal(guest.core.takeReset().color, 'w');
  await r.settle();
  assert.equal(guest.core.view().ended, null);
  assert.equal(guest.core.view().game, 2);
});

test('checkmate is seen on both sides from their own color', async () => {
  const r = room();
  const host = r.add('h', { host: true, hostColor: 'w' });
  const guest = r.add('g', { host: false });
  guest.core.join();
  await r.settle();
  guest.core.takeReset();
  await r.settle();
  const line = [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']];
  for (const [i, [from, to]] of line.entries()) {
    (i % 2 ? guest : host).core.local({ from, to });
    await r.settle();
  }
  assert.deepEqual(host.core.view().ended, { result: 'loss', reason: 'checkmate' });
  assert.deepEqual(guest.core.view().ended, { result: 'win', reason: 'checkmate' });
});

test('when both sides asked for a rematch (one request was lost), the game starts without a third click', async () => {
  let lost = 0;
  const r = room({ drop: (m) => m.t === 'rematch' && lost++ === 0 });
  const host = r.add('h', { host: true, hostColor: 'w' });
  const guest = r.add('g', { host: false });
  guest.core.join();
  await r.settle();
  guest.core.takeReset();
  await r.settle();
  host.core.resign();
  await r.settle();
  guest.core.rematch();   // lost on the way
  await r.settle();
  assert.equal(host.core.view().rematch, null);
  host.core.rematch();
  await r.settle();
  assert.equal(host.core.view().game, 2);
  assert.equal(guest.core.view().game, 2);
  assert.equal(guest.core.view().myColor, 'w');
});

test('a late, shorter state from the host does not wipe a move of mine that is still on its way', async () => {
  const r = room();
  const host = r.add('h', { host: true, hostColor: 'w' });
  const guest = r.add('g', { host: false });
  guest.core.join();
  await r.settle();
  guest.core.takeReset();
  await r.settle();
  host.core.local({ from: 'e2', to: 'e4' });
  await r.settle();
  guest.core.local({ from: 'e7', to: 'e5' });
  await r.settle();
  guest.core.receive({ t: 'state', from: 'h', hostColor: 'w', game: 1, moves: ['e2e4'], ended: null });
  await r.settle();
  assert.equal(guest.core.view().reset, null, 'no redraw');
  assert.equal(guest.core.view().plies, 2);
  assert.equal(guest.core.view().turn, 'w');
});

test('when the engine cannot take a catch-up move, the whole game is redrawn from the host', async () => {
  const r = room();
  const host = r.add('h', { host: true, hostColor: 'w' });
  const guest = r.add('g', { host: false });
  guest.core.join();
  await r.settle();
  guest.core.takeReset();
  await r.settle();
  guest.failNext = 2;
  host.core.local({ from: 'e2', to: 'e4' });   // the guest engine refuses twice → guest asks again → state → catch-up
  await r.settle();
  const reset = guest.core.view().reset;
  assert.ok(reset, 'redraw requested');
  assert.equal(reset.moves.length, 1);
});

test('a ranked room: the host decides, the guest follows, and each side learns the other’s device key (LA-R R-1)', async () => {
  const r = room();
  const host = r.add('h', { host: true, ranked: true, key: 'HOSTKEY_abc123' });
  const guest = r.add('g', { host: false, ranked: false, key: 'GUESTKEY-xyz789' });
  assert.equal(guest.core.view().ranked, false, 'a guest cannot make a room ranked by itself');
  guest.core.join();
  await r.settle();
  assert.equal(host.core.view().ranked, true);
  assert.equal(guest.core.view().ranked, true, 'taken from the host’s state');
  assert.equal(host.core.view().peerKey, 'GUESTKEY-xyz789');
  assert.equal(guest.core.view().peerKey, 'HOSTKEY_abc123');
  // 다시 두기도 랭크 그대로
  guest.core.takeReset();
  await r.settle();
  host.core.resign();
  await r.settle();
  guest.core.rematch();
  host.core.rematch();
  await r.settle();
  assert.equal(host.core.view().game, 2);
  assert.equal(guest.core.view().ranked, true);
});

test('a friendly room stays unranked, and a malformed key is ignored', async () => {
  const r = room();
  const host = r.add('h', { host: true, key: 'bad key with spaces' });
  const guest = r.add('g', { host: false, key: '<script>' });
  guest.core.join();
  await r.settle();
  assert.equal(guest.core.view().ranked, false);
  assert.equal(host.core.view().peerKey, null);
  assert.equal(guest.core.view().peerKey, null);
});

test('R-4: receipts, think times, abandon after 60s and void before the first moves', async () => {
  const { loadIdentity } = await import('../src/net/identity.js');
  const { plyText, signReport, checkReport, checkAbandon, buildMatch } = await import('../src/rank/report.js');
  const { ABANDON_MS, FIRST_MOVE_MS } = await import('../src/net/matchCore.js');
  const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
  const hk = await loadIdentity(mem()), gk = await loadIdentity(mem());
  const r = room();
  const signer = (me, color) => (moves, game) => {
    const peerKey = me === hk ? gk.id : hk.id;
    return me.sign(plyText({ room: 'BJ8GK3', game, white: color === 'w' ? me.id : peerKey, black: color === 'w' ? peerKey : me.id, moves }));
  };
  const host = r.add('h', { host: true, hostColor: 'w', ranked: true, key: hk.id, pub: hk.pub, signPly: signer(hk, 'w') });
  const guest = r.add('g', { host: false, key: gk.id, pub: gk.pub, signPly: signer(gk, 'b') });
  guest.core.join();
  await r.settle();
  guest.core.takeReset();
  await r.settle();
  // 첫 수 전 60초: 무효로 끝낼 수 있다(아직 59초면 안 됨)
  r.advance(FIRST_MOVE_MS - 1000);
  assert.equal(host.core.view().canVoid, false);
  r.advance(1000);
  assert.equal(host.core.view().canVoid, true);
  r.advance(-FIRST_MOVE_MS);   // 시계를 되돌려 판을 이어 간다(테스트용)
  r.advance(3000);
  assert.ok(host.core.local({ from: 'e2', to: 'e4' }));
  await r.settle();
  r.advance(800);
  assert.ok(guest.core.local({ from: 'e7', to: 'e5' }));
  await r.settle();
  assert.deepEqual(host.core.view().think, [3000]);
  assert.deepEqual(guest.core.view().think, [800]);
  assert.equal(host.core.view().peerReceipt?.seq, 2, 'the guest signed the game after its own move');
  assert.equal(host.core.view().canVoid, false, 'two moves made: no void any more');
  // 손님이 사라졌다: 59초에는 아직, 60초가 지나면 이탈 몰수
  r.remove(guest);
  assert.ok(host.core.local({ from: 'g1', to: 'f3' }));
  r.advance(ABANDON_MS - 1000);
  assert.equal(host.core.claimAbandon(), false);
  r.advance(1000);
  assert.equal(host.core.claimAbandon(), true);
  const v = host.core.view();
  assert.deepEqual(v.ended, { result: 'win', reason: 'abandon' });
  const match = buildMatch({ room: 'BJ8GK3', game: v.game, myColor: 'w', myKey: hk.id, peerKey: gk.id, moves: v.moves, ended: v.ended });
  const meta = { build: 1, start: v.gameAt, end: v.endAt, think: v.think };
  assert.deepEqual(v.peerReceipt.pub, { x: gk.pub.x, y: gk.pub.y }, 'the receipt carries the leaver’s public key');
  const rep = await signReport(match, hk, meta, v.peerReceipt);
  assert.equal((await checkReport(rep)).ok, true);
  assert.equal((await checkAbandon(rep)).ok, true);
});

test('R-4: 상대 수를 연출하는 동안 먼저 온 영수증을 버리지 않는다 — 두고 바로 나가도 몰수가 된다', async () => {
  const r = room();
  const signPly = async (moves) => `sig${moves.length}`;
  const key = (c) => c.repeat(16);
  let land = /** @type {null | (() => void)} */ (null);
  // 방장 화면: 상대 수 연출이 끝나야(land) apply 가 true 를 돌려준다 — 실제 게임의 잡기 연출 2초와 같은 모양
  const host = r.add('h', { host: true, hostColor: 'w', ranked: true, key: key('h'), signPly, apply: () => new Promise((ok) => { land = () => ok(true); }) });
  const guest = r.add('g', { host: false, key: key('g'), signPly });
  guest.core.join();
  await r.settle();
  guest.core.takeReset();
  await r.settle();
  host.core.local({ from: 'e2', to: 'e4' });
  await r.settle();
  guest.core.local({ from: 'e7', to: 'e5' });
  await r.settle();
  r.remove(guest);   // 수를 두자마자 창을 닫았다 — ping 으로 영수증을 다시 보낼 기회가 없다
  assert.equal(host.core.view().plies, 1, '아직 연출 중');
  land?.();
  await r.settle();
  assert.equal(host.core.view().plies, 2);
  assert.equal(host.core.view().peerReceipt?.seq, 2, '연출 중에 온 영수증이 남아 있다');
  assert.ok(host.core.local({ from: 'g1', to: 'f3' }));
  r.advance(60_000);
  assert.equal(host.core.claimAbandon(), true, '두고 바로 나간 쪽이 몰수패가 된다');
});

test('a late rematch request from the last game does not show up in the new one', async () => {
  const r = room();
  const host = r.add('h', { host: true });
  const guest = r.add('g', { host: false });
  guest.core.join();
  await r.settle();
  guest.core.takeReset();
  host.core.resign();
  await r.settle();
  host.core.rematch();
  await r.settle();
  guest.core.rematch();
  await r.settle();
  guest.core.takeReset();
  assert.equal(host.core.view().game, 2);
  await host.core.receive({ t: 'rematch', game: 1, from: 'g' });   // 지난 판 요청이 늦게 도착
  assert.equal(host.core.view().rematch, null);
});
