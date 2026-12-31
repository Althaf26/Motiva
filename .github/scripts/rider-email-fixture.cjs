const { createServer } = require('node:http');
const records = new Map();
const port = Number(process.env.RIDER_RESEND_MOCK_PORT || 3101);

createServer(async (req, res) => {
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
