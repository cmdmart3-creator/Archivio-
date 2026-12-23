// Segnalazioni di Archivio: riceve un blocco già cifrato e lo consegna al bot Telegram.
// Da incollare in un Cloudflare Worker. In Settings → Variables and Secrets servono due valori di tipo Secret:
//   BOT_TOKEN  il codice del bot dato da @BotFather
//   CHAT_ID    il numero della tua chat, trovato in segnalazioni/
// Il Worker non ha la chiave privata, quindi non può leggere le segnalazioni. Non salva niente.
const ORIGIN = 'https://cmdmart3-creator.github.io';
const MAX_BODY = 5000;                  // un blocco valido arriva a circa 3.900 caratteri
const PER_IP = 3, IP_WINDOW = 10 * 60e3;   // invii per indirizzo in 10 minuti
const TOTAL = 30, TOTAL_WINDOW = 60 * 60e3; // invii complessivi in un'ora
// I contatori stanno in memoria: ogni copia del Worker ha i suoi e si azzerano al riavvio. Frenano gli abusi, non li escludono.
const byIp = new Map();
let all = [];

function allowed(ip, now) {
  all = all.filter(t => now - t < TOTAL_WINDOW);
  for (const [key, times] of byIp) {
    const recent = times.filter(t => now - t < IP_WINDOW);
    if (recent.length) byIp.set(key, recent); else byIp.delete(key);
  }
  const mine = byIp.get(ip) || [];
  if (mine.length >= PER_IP || all.length >= TOTAL) return false;
  byIp.set(ip, [...mine, now]); all.push(now);
  return true;
}

export default {
  async fetch(request, env) {
    const headers = {
      'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Methods': 'POST',
      'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400',
      'Vary': 'Origin', 'Cache-Control': 'no-store'
    };
    const reply = (status, text) => new Response(text, { status, headers });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    // Aprendo l'indirizzo nel browser si vede solo se la configurazione è completa.
    if (request.method === 'GET') return reply(200, env.BOT_TOKEN && env.CHAT_ID ? 'Worker pronto' : 'Mancano BOT_TOKEN o CHAT_ID');
    if (request.method !== 'POST') return reply(405, 'Metodo non ammesso');
    if (request.headers.get('Origin') !== ORIGIN) return reply(403, 'Origine non ammessa');
    if (!env.BOT_TOKEN || !env.CHAT_ID) return reply(503, 'Configurazione incompleta');
    if (Number(request.headers.get('Content-Length')) > MAX_BODY) return reply(413, 'Troppo grande');
    let body;
    try {
      const text = await request.text();
      if (text.length > MAX_BODY) return reply(413, 'Troppo grande');
      body = JSON.parse(text);
    } catch { return reply(400, 'Richiesta non valida'); }
    // Passano solo un numero di versione e un blocco cifrato: nessun testo leggibile può arrivare in chat.
    if (!Number.isInteger(body?.v) || body.v < 1 || body.v > 99999 || typeof body.r !== 'string' || !/^ARS1\.[A-Za-z0-9_-]{125,3950}$/.test(body.r)) return reply(400, 'Richiesta non valida');
    if (!allowed(request.headers.get('CF-Connecting-IP') || '', Date.now())) return reply(429, 'Troppe segnalazioni');
    try {
      const sent = await fetch('https://api.telegram.org/bot' + env.BOT_TOKEN + '/sendMessage', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: env.CHAT_ID, parse_mode: 'HTML', text: '🐞 Nuova segnalazione, Archivio v' + body.v + '\n<pre>' + body.r + '</pre>' })
      });
      return sent.ok ? reply(200, 'ok') : reply(502, 'Telegram non ha accettato il messaggio');
    } catch { return reply(502, 'Telegram non raggiungibile'); }
  }
};
