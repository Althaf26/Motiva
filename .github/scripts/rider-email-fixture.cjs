const { createServer } = require('node:http');
const { generateKeyPairSync, createSign } = require('node:crypto');
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'google-test', alg: 'RS256' };
const options = { 'Content-Type': 'application/json' };
const codes = new Map();
const pack = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const records = new Map();
const port = Number(process.env.RIDER_RESEND_MOCK_PORT || 3101);

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (req.method === 'GET' && url.pathname === '/jwks') {
    res.writeHead(200, options).end(JSON.stringify({ keys: [jwk] }));
    return;
  }
  if (req.method === 'GET' && url.pathname === '/google-token') {
    const email = url.searchParams.get('email');
    const sub = url.searchParams.get('sub');
    if (!email || !sub?.startsWith('fixture-')) { res.writeHead(400).end(); return; }
    const now = Math.floor(Date.now() / 1000);
    const data = pack({ alg: 'RS256', kid: jwk.kid }) + '.' + pack({
      aud: url.searchParams.get('aud') || 'motiva-ci-fixture', iss: 'https://accounts.google.com',
      iat: now, exp: now + 120, sub, email, email_verified: true,
      nonce: url.searchParams.get('nonce') ?? undefined, hd: url.searchParams.get('hd') ?? undefined,
    });
    const credential = data + '.' + createSign('RSA-SHA256').update(data).sign(privateKey, 'base64url');
    res.writeHead(200, options).end(JSON.stringify({ credential }));
    return;
  }
  if (req.method === 'POST' && url.pathname === '/otp') {
    try {
      let raw = '';
      for await (const part of req) raw += part;
      const body = JSON.parse(raw);
      if (body.channel !== 'whatsapp' || !/^\+62800000\d{3}$/.test(body.destination)) {
        res.writeHead(400).end(); return;
      }
      codes.set(body.destination, body.code);
      res.writeHead(200).end();
    } catch { res.writeHead(400).end(); }
    return;
  }
  if (req.method === 'GET' && url.pathname === '/otp-code') {
    res.writeHead(200, options).end(JSON.stringify({ code: codes.get(url.searchParams.get('phone')) }));
    return;
  }
  if (req.method === 'POST' && req.url === '/emails') {
    try {
      let raw = '';
      for await (const part of req) raw += part;
      const body = JSON.parse(raw);
      const key = req.headers['idempotency-key'];
      if (!key || !body.to?.[0]?.endsWith('@example.test')) { res.writeHead(400).end(); return; }
      const existing = records.get(key);
      if (existing && existing.raw !== raw) { res.writeHead(409).end(); return; }
      const record = existing ?? { raw, email: body.to[0], text: body.text, attempts: 0 };
      records.set(key, record);
      record.attempts += 1;
      if (record.email === 'email-main@example.test' && record.attempts === 1 && records.size === 1) {
        res.destroy();
        return;
      }
      res.writeHead(200).end(JSON.stringify({ id: key }));
    } catch { res.writeHead(400).end(); }
    return;
  }
  if (req.method === 'GET' && req.url.startsWith('/mail/')) {
    const email = decodeURIComponent(req.url.slice(6));
    const messages = [...records.values()].filter(row => row.email === email)
      .map(({ text, attempts }) => ({ text, attempts }));
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(messages));
    return;
  }
  res.writeHead(404).end();
}).listen(port, '127.0.0.1');
