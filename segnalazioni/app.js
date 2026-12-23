// Chiavi e lettura delle segnalazioni di Archivio. Il formato ARS1 corrisponde a repSeal in src/report/report.js.
(() => {
'use strict';
const $ = id => document.getElementById(id), S = crypto.subtle;
const CURVE = { name: 'ECDH', namedCurve: 'P-256' }, ITER = 600000, SAVED = 'archivio.segnalazioni.chiave';
const utf = s => new TextEncoder().encode(s), random = n => crypto.getRandomValues(new Uint8Array(n));
const join = (...parts) => new Uint8Array(parts.flatMap(p => [...new Uint8Array(p)]));
const b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
// Copiando da Telegram possono restare l'intestazione o gli a capo: si cerca il blocco nel testo.
const block = (text, tag) => {
  const at = text.indexOf(tag + '.');
  if (at < 0) return null;
  try { return unb64(/^[A-Za-z0-9_-]*/.exec(text.slice(at + tag.length + 1).replace(/\s+/g, ''))[0]); } catch { return null; }
};
const read = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const store = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); return true; } catch { return false; } };

async function passKey(pass, salt, use) {
  const base = await S.importKey('raw', utf(pass.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return S.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, base, { name: 'AES-GCM', length: 256 }, false, [use]);
}
// ARK1: sale 16, iv 12, chiave pubblica 65, chiave privata cifrata. La pubblica è autenticata insieme alla privata.
async function createKeys(pass) {
  const pair = await S.generateKey(CURVE, true, ['deriveBits']);
  const pub = new Uint8Array(await S.exportKey('raw', pair.publicKey)), secret = await S.exportKey('pkcs8', pair.privateKey);
  const salt = random(16), iv = random(12);
  const data = await S.encrypt({ name: 'AES-GCM', iv, additionalData: pub }, await passKey(pass, salt, 'encrypt'), secret);
  return { locked: 'ARK1.' + b64(join(salt, iv, pub, data)), pub: b64(pub) };
}
async function unlock(text, pass) {
  const u = block(text, 'ARK1');
  if (!u || u.length < 110) throw Error('La chiave privata non è completa: deve iniziare con ARK1.');
  const pub = u.slice(28, 93);
  let secret;
  try { secret = await S.decrypt({ name: 'AES-GCM', iv: u.slice(16, 28), additionalData: pub }, await passKey(pass, u.slice(0, 16), 'decrypt'), u.slice(93)); }
  catch { throw Error('Password sbagliata, oppure chiave privata incompleta.'); }
  return { pub, key: await S.importKey('pkcs8', secret, CURVE, false, ['deriveBits']) };
}
async function openReport(text, me) {
  const u = block(text, 'ARS1');
  if (!u || u.length < 94) throw Error('Il blocco non è completo: copialo di nuovo da Telegram.');
  try {
    const eph = u.slice(0, 65), from = await S.importKey('raw', eph, CURVE, false, []);
    const shared = await S.importKey('raw', await S.deriveBits({ name: 'ECDH', public: from }, me.key, 256), 'HKDF', false, ['deriveKey']);
    const key = await S.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: eph, info: join(utf('archivio-segnalazione-1'), me.pub) }, shared, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const plain = await S.decrypt({ name: 'AES-GCM', iv: u.slice(65, 77), additionalData: utf('ARS1') }, key, u.slice(77));
    return JSON.parse(new TextDecoder().decode(plain));
  } catch { throw Error('Non si apre: il blocco è incompleto, non viene dall’app o è cifrato per un’altra chiave.'); }
}
async function run(button, msg, work) {
  button.disabled = true; msg.textContent = 'Un momento…';
  try { msg.textContent = await work() || ''; } catch (e) { msg.textContent = e.message; } finally { button.disabled = false; }
}
async function copy(text, button) {
  const label = button.dataset.label ??= button.textContent;
  try { await navigator.clipboard.writeText(text); button.textContent = 'Copiato'; } catch { button.textContent = 'Copia a mano dal riquadro'; }
  setTimeout(() => { button.textContent = label; }, 2500);
}

function showSaved() {
  const saved = !!read(SAVED);
  $('lockedBox').hidden = saved; $('other').hidden = !saved; $('setup').open = !saved;
}
$('open').onclick = () => run($('open'), $('openMsg'), async () => {
  $('out').hidden = true;
  const locked = read(SAVED) || $('locked').value.trim(), me = await unlock(locked, $('pass').value), r = await openReport($('block').value, me);
  // Dopo la prima lettura riuscita la chiave, sempre protetta dalla password, resta in questo browser.
  if (!read(SAVED) && store(SAVED, locked)) { $('locked').value = ''; showSaved(); }
  $('pass').value = '';
  $('outText').textContent = String(r?.testo || ''); $('outContact').textContent = String(r?.contatto || 'Non indicato'); $('outData').textContent = String(r?.dati || 'Non allegati');
  $('out').hidden = false;
});
$('other').onclick = () => {
  if (!confirm('Togliere la chiave da questo browser? Per leggere le segnalazioni servirà la copia nel gestore delle password.')) return;
  store(SAVED, ''); showSaved();
};
$('make').onclick = () => run($('make'), $('makeMsg'), async () => {
  const pass = $('new1').value;
  if (pass.length < 12) throw Error('La password deve avere almeno 12 caratteri.');
  if (pass !== $('new2').value) throw Error('Le due password non coincidono.');
  if (!$('keys').hidden && !confirm('Sostituire le chiavi appena create?')) return;
  const keys = await createKeys(pass);
  $('keyLocked').textContent = keys.locked; $('keyPublic').textContent = keys.pub; $('keys').hidden = false; $('new1').value = $('new2').value = '';
  return 'Chiavi create. Salva subito la chiave privata: questa pagina non la conserva finché non leggi una segnalazione.';
});
$('find').onclick = () => run($('find'), $('findMsg'), async () => {
  const token = $('token').value.trim(); $('chats').replaceChildren();
  if (!/^\d{5,}:[\w-]{20,}$/.test(token)) throw Error('Il codice non sembra giusto: è del tipo 123456789:AA…');
  let data;
  try { data = await (await fetch('https://api.telegram.org/bot' + token + '/getUpdates')).json(); } catch { throw Error('Telegram non raggiungibile.'); }
  if (!data.ok) throw Error('Telegram non accetta questo codice.');
  const chats = new Map();
  for (const u of data.result) { const c = u.message?.chat; if (c?.type === 'private') chats.set(c.id, [c.first_name, c.last_name].filter(Boolean).join(' ') || c.username || ''); }
  if (!chats.size) throw Error('Nessun messaggio trovato: scrivi qualcosa al bot e riprova.');
  $('token').value = '';
  for (const [id, name] of chats) {
    const p = document.createElement('pre'), b = document.createElement('button');
    p.textContent = id + '  ' + name; b.textContent = 'Copia il numero'; b.onclick = () => copy(String(id), b); $('chats').append(p, b);
  }
  return chats.size > 1 ? 'Più persone hanno scritto al bot: scegli la tua chat.' : '';
});
// Il codice si carica prima: Safari permette di copiare solo subito dopo il tocco.
fetch('worker.js', { cache: 'no-store' }).then(r => r.ok ? r.text() : Promise.reject()).then(t => { $('workerCode').textContent = t; $('workerCode').hidden = false; }).catch(() => { $('workerMsg').textContent = 'Codice non disponibile: ricarica la pagina.'; });
$('worker').onclick = () => { if ($('workerCode').textContent) copy($('workerCode').textContent, $('worker')); };
document.querySelectorAll('[data-copy]').forEach(b => { b.onclick = () => copy($(b.dataset.copy).textContent, b); });
showSaved();
})();
