// 시험용 중계 서버 (TURN, UDP): node native/test/turn.mjs <시킬 프로그램> [인자 ...]. 주소를 TURN 에 넣어 그 프로그램을 켠다
import dgram from 'node:dgram';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';

const COOKIE = 0x2112a442, REALM = 'test', NONCE = randomBytes(8).toString('hex'), KEY = createHash('md5').update(`peerjs:${REALM}:peerjsp`).digest();
const read = (b) => {
  if (b.length < 20 || b.readUInt32BE(4) !== COOKIE || b.readUInt16BE(2) !== b.length - 20) return null;
  const m = { type: b.readUInt16BE(0), id: b.subarray(8, 20), has: new Map() };
  for (let i = 20; i + 4 <= b.length;) { const t = b.readUInt16BE(i), n = b.readUInt16BE(i + 2); if (t === 8) { const c = Buffer.from(b.subarray(0, i)); c.writeUInt16BE(i + 4, 2), (m.good = createHmac('sha1', KEY).update(c).digest().equals(b.subarray(i + 4, i + 24))); } m.has.set(t, b.subarray(i + 4, i + 4 + n)), (i += 4 + n + ((4 - (n % 4)) % 4)); }
  return m;
};
const attr = (t, v) => { const h = Buffer.alloc(4); h.writeUInt16BE(t, 0), h.writeUInt16BE(v.length, 2); return Buffer.concat([h, v, Buffer.alloc((4 - (v.length % 4)) % 4)]); };
const addr = (ip, port) => { const b = Buffer.alloc(8); b[1] = 1, b.writeUInt16BE(port ^ (COOKIE >>> 16), 2), ip.split('.').forEach((v, i) => (b[4 + i] = v ^ ((COOKIE >>> (24 - 8 * i)) & 255))); return b; };
const where = (v) => ({ port: v.readUInt16BE(2) ^ (COOKIE >>> 16), ip: [0, 1, 2, 3].map((i) => v[4 + i] ^ ((COOKIE >>> (24 - 8 * i)) & 255)).join('.') });
const make = (type, id, attrs, sign) => {
  let body = Buffer.concat(attrs);
  const head = (n) => { const h = Buffer.alloc(20); h.writeUInt16BE(type, 0), h.writeUInt16BE(n, 2), h.writeUInt32BE(COOKIE, 4), id.copy(h, 8); return h; };
  if (sign) body = Buffer.concat([body, attr(8, createHmac('sha1', KEY).update(Buffer.concat([head(body.length + 24), body])).digest())]);
  return Buffer.concat([head(body.length), body]);
};
const main = dgram.createSocket('udp4'), users = new Map(), count = { allocate: 0, permit: 0, sent: 0, data: 0, refused: 0, freed: 0 };
main.on('message', (b, from) => {
  const m = read(b), key = `${from.address}:${from.port}`, say = (...a) => main.send(make(...a), from.port, from.address);
  if (!m) return;
  if (m.type === 1) return say(0x101, m.id, [attr(0x20, addr(from.address, from.port))]);
  const u = users.get(key);
  if (m.type === 0x16) { // 전해 주기
    if (!u) return;
    const to = where(m.has.get(0x12));
    if (!u.let.has(to.ip)) return void count.refused++;
    count.sent++, u.s.send(m.has.get(0x13), to.port, to.ip);
    return;
  }
  if (!m.good || m.has.get(0x15)?.toString() !== NONCE) return say(m.type | 0x110, m.id, [attr(9, Buffer.from([0, 0, 4, 1])), attr(0x14, Buffer.from(REALM)), attr(0x15, Buffer.from(NONCE))]);
  if (m.type === 3) {
    const s = dgram.createSocket('udp4'), q = { s, let: new Set() };
    s.bind(0, '127.0.0.1', () => { users.set(key, q), count.allocate++, say(0x103, m.id, [attr(0x16, addr('127.0.0.1', s.address().port)), attr(0x20, addr(from.address, from.port)), attr(0xd, Buffer.from([0, 0, 2, 88]))], true); });
    s.on('message', (d, w) => { if (q.let.has(w.address)) count.data++, main.send(make(0x17, randomBytes(12), [attr(0x12, addr(w.address, w.port)), attr(0x13, d)]), from.port, from.address); else count.refused++; });
  } else if (m.type === 8 && u) u.let.add(where(m.has.get(0x12)).ip), count.permit++, say(0x108, m.id, [], true);
  else if (m.type === 4 && u) { if (!m.has.get(0xd)?.readUInt32BE(0)) u.s.close(), users.delete(key), count.freed++; say(0x104, m.id, [attr(0xd, m.has.get(0xd))], true); }
});
main.bind(0, '127.0.0.1', () => {
  const p = spawn(process.argv[2], process.argv.slice(3), { stdio: 'inherit', env: { ...process.env, TURN: `127.0.0.1:${main.address().port}` } });
  p.on('close', (code) => (console.log('중계 서버:', JSON.stringify(count), '남은 자리', users.size), process.exit(code ?? 1)));
});
