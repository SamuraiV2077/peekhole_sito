// Peek Hole — piccolo server per il modulo di candidatura.
// Riceve POST /api/contact dal sito e inoltra la scheda a un canale Discord.
// Il webhook NON sta nel codice: si legge da PEEKHOLE_WEBHOOK (file /etc/peekhole/contact.env).
import http from 'node:http';

const WEBHOOK = process.env.PEEKHOLE_WEBHOOK || '';
const PORT = Number(process.env.PORT || 3091);
if (!/^https:\/\/(discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(WEBHOOK)) {
  console.error('PEEKHOLE_WEBHOOK mancante o non valido');
  process.exit(1);
}

const ONE_OF = {
  age: ['18–24', '25–34', '35–44', '45 o più'],
  channel: ['WhatsApp', 'Instagram', 'Email', 'Telegram'],
  status: ['Parto da zero', 'Ho già un OnlyFans', "Sono con un'altra agenzia"],
  face: ['Lo mostro', 'Preferisco di no', 'Non lo so ancora'],
  lang: ['Italiano', 'Español'],
};
const LIMITS = { name: 80, contact: 120, social: 160, message: 1500 };
const recent = new Map(); // ip -> timestamps (max 4 invii l'ora)

const send = (res, code, body) => {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(body));
};
const text = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
// niente menzioni o markdown pericolosi su Discord
const safe = (v) => v.replace(/@/g, '@​').replace(/[`*_~|>]/g, (c) => '\\' + c) || '—';

http.createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/api/contact') return send(res, 404, { error: 'Pagina non trovata' });

  const ip = (req.headers['x-real-ip'] || req.socket.remoteAddress || '?').toString();
  const now = Date.now();
  const hits = (recent.get(ip) || []).filter((t) => now - t < 3_600_000);
  if (hits.length >= 4) return send(res, 429, { error: 'Hai già inviato diverse richieste: riprova tra un po\'' });

  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 10_000) return send(res, 413, { error: 'Messaggio troppo lungo' });
  }
  let d;
  try { d = JSON.parse(raw); } catch { return send(res, 400, { error: 'Dati non leggibili' }); }

  if (d.website) return send(res, 200, { ok: true }); // trappola per i bot

  const f = {
    name: text(d.name, LIMITS.name),
    contact: text(d.contact, LIMITS.contact),
    social: text(d.social, LIMITS.social),
    message: text(d.message, LIMITS.message),
  };
  for (const k of Object.keys(ONE_OF)) f[k] = ONE_OF[k].includes(d[k]) ? d[k] : '';

  if (f.name.length < 2 || f.contact.length < 3 || !f.age || !f.channel || !f.status || !f.face || !f.lang)
    return send(res, 400, { error: 'Mancano dei campi obbligatori' });
  if (d.adult !== true || d.privacy !== true)
    return send(res, 400, { error: 'Servono la conferma della maggiore età e il consenso privacy' });

  hits.push(now);
  recent.set(ip, hits);

  const payload = {
    username: 'Peek Hole · Candidature',
    allowed_mentions: { parse: [] },
    embeds: [{
      title: '🔑 Nuova candidatura dal sito',
      color: 0xff3b5c,
      fields: [
        { name: 'Nome', value: safe(f.name), inline: true },
        { name: 'Età', value: f.age, inline: true },
        { name: 'Lingua', value: f.lang, inline: true },
        { name: `Contatto (${f.channel})`, value: safe(f.contact) },
        { name: 'Profilo', value: safe(f.social) },
        { name: 'A che punto è', value: f.status, inline: true },
        { name: 'Viso', value: f.face, inline: true },
        { name: 'Messaggio', value: safe(f.message).slice(0, 1024) },
      ],
      footer: { text: 'thisispeekhole.com · maggiorenne e privacy confermati' },
      timestamp: new Date().toISOString(),
    }],
  };

  try {
    const r = await fetch(WEBHOOK, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error('Discord ' + r.status);
    send(res, 200, { ok: true });
  } catch (e) {
    console.error('Invio a Discord fallito:', e.message);
    send(res, 502, { error: 'Invio non riuscito' });
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Peek Hole contatti su 127.0.0.1:${PORT}`));

// pulizia del contatore ogni ora
setInterval(() => { const n = Date.now(); for (const [k, v] of recent) if (!v.some((t) => n - t < 3_600_000)) recent.delete(k); }, 3_600_000).unref();
