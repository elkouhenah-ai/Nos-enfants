// Dar El Kouhen – envoi des notifications (lancé toutes les 15 min par GitHub Actions).
// Lit les données dans Firestore et envoie les rappels via Firebase Cloud Messaging.
// Les journaux ne contiennent AUCUNE donnée personnelle (dépôt public).
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';

const FAMILY_ID = 'famille';
const TZ = 'Africa/Casablanca';
const APP_URL = 'https://elkouhenah-ai.github.io/Nos-enfants/';
const LATE_MAX = 90;          // un rappel en retard de plus de 90 min n'est plus envoyé
const EVENING = 18 * 60;      // rappels du lendemain à 18 h
const MORNING = 8 * 60;       // anniversaires à 8 h
const DRY = process.argv.includes('--dry');

/* ---------- Temps local (Casablanca) ---------- */
export function localNow(date = new Date()){
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {timeZone: TZ, year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23'})
    .formatToParts(date).map(x => [x.type, x.value]));
  return {ymd: `${p.year}-${p.month}-${p.day}`, min: (+p.hour) * 60 + (+p.minute)};
}
const toMin = hm => { const [h, m] = String(hm || '').split(':').map(Number); return Number.isFinite(h) ? h * 60 + (m || 0) : null; };
export const addDays = (ymd, n) => { const [y, m, d] = ymd.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return t.toISOString().slice(0, 10); };
const dow = ymd => { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
const mmdd = s => s ? s.slice(-5) : '';
// "dû et pas trop en retard"
const due = (now, at) => at !== null && now >= at && now - at <= LATE_MAX;

/* ---------- Calcul des rappels (fonction pure, testable) ---------- */
export function computeReminders(d, now){
  const out = [];  // {id, title, body}
  const kid = id => d.children[id]; const name = id => kid(id)?.short || kid(id)?.name || '';
  const tomorrow = addDays(now.ymd, 1);

  // 💊 Médicaments à l'heure de chaque prise non cochée
  for (const t of Object.values(d.treatments)) {
    if ((t.start && t.start > now.ymd) || (t.end && t.end < now.ymd)) continue;
    for (const hm of String(t.times || '').split(/[,;\s]+/).filter(Boolean)) {
      const at = toMin(hm); if (!due(now.min, at)) continue;
      const doseKey = `${t.id}__${now.ymd}__${hm.replace(':', '')}`;
      if (d.doses[doseKey]) continue;
      out.push({id: `med_${doseKey}`, title: `💊 ${name(t.childId)} : ${t.name}`, body: `Prise de ${hm}${t.dose ? ' – ' + t.dose : ''}`});
    }
  }
  // ⚽ Activités 1 h avant
  for (const a of Object.values(d.schedule)) {
    if (a.kind !== 'activite' || !(a.days || []).includes(dow(now.ymd))) continue;
    const start = toMin(a.start); if (start === null || !due(now.min, start - 60)) continue;
    out.push({id: `act_${a.id}_${now.ymd}`, title: `${a.emoji || '✨'} ${a.title} – ${name(a.childId)}`, body: `Aujourd'hui à ${a.start}${a.place ? ' · ' + a.place : ''}`});
  }
  // 📚 La veille à 18 h : devoirs, contrôles, événements de demain (un message par enfant)
  if (due(now.min, EVENING)) {
    const perKid = {};
    for (const h of Object.values(d.homework)) if (!h.done && h.due === tomorrow) (perKid[h.childId] ||= []).push(`${h.type === 'controle' ? '📝 Contrôle' : '📚'} ${h.subject ? h.subject + ' : ' : ''}${h.title}`);
    for (const [k, items] of Object.entries(perKid)) out.push({id: `hw_${k}_${tomorrow}`, title: `📚 Demain pour ${name(k)}`, body: items.join('\n')});
    for (const e of Object.values(d.events)) if (e.date === tomorrow && !e.testPush) out.push({id: `ev_${e.id}_${tomorrow}`, title: `${e.emoji || '📌'} Demain : ${e.title}`, body: e.notes || 'Pensez à vous organiser'});
  }
  // 🎂 Anniversaires à 8 h : J-7, la veille, le jour même
  if (due(now.min, MORNING)) {
    const people = [...Object.values(d.children).map(k => ({id: k.id, n: k.short || k.name, b: k.birth})), ...Object.values(d.contacts).map(c => ({id: c.id, n: c.name, b: c.birth}))];
    for (const [delta, label] of [[0, "aujourd'hui"], [1, 'demain'], [7, 'dans 7 jours']]) {
      const target = addDays(now.ymd, delta);
      for (const p of people) if (p.b && mmdd(p.b) === mmdd(target))
        out.push({id: `bday_${p.id}_${target}_${delta}`, title: `🎂 Anniversaire de ${p.n}`, body: `C'est ${label} !`});
    }
  }
  // 🔔 Test demandé depuis l'app : envoyé tout de suite
  for (const e of Object.values(d.events)) if (e.testPush) out.push({id: `test_${e.id}`, title: '🔔 Dar El Kouhen', body: 'Les notifications fonctionnent sur ce téléphone ✅', deleteEvent: e.id});

  return out.filter(r => !d.notified[r.id]);
}

/* ---------- Exécution ---------- */
async function main(){
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) { console.log('Secret FIREBASE_SERVICE_ACCOUNT absent : rien à faire.'); return; }
  initializeApp({credential: cert(JSON.parse(raw))});
  const db = getFirestore(), fam = db.collection('families').doc(FAMILY_ID);
  const cols = ['children', 'homework', 'treatments', 'doses', 'schedule', 'contacts', 'events', 'devices', 'notified'];
  const d = {};
  await Promise.all(cols.map(async c => { const snap = await fam.collection(c).get(); d[c] = {}; snap.forEach(doc => d[c][doc.id] = {...doc.data(), id: doc.id}); }));

  const now = localNow();
  const reminders = computeReminders(d, now);
  const devices = Object.values(d.devices).filter(x => x.token);
  console.log(`Rappels à envoyer : ${reminders.length} · appareils : ${devices.length}`);
  if (!reminders.length || !devices.length || DRY) return;

  const messaging = getMessaging(); const dead = new Set(); let sent = 0;
  for (const r of reminders) {
    const res = await messaging.sendEachForMulticast({
      tokens: devices.map(x => x.token),
      notification: {title: r.title, body: r.body},
      webpush: {notification: {icon: APP_URL + 'icon-192.png', badge: APP_URL + 'icon-192.png', tag: r.id}, fcmOptions: {link: APP_URL}},
    });
    res.responses.forEach((x, i) => { if (!x.success && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(x.error?.code || '')) dead.add(devices[i].id); });
    if (res.successCount > 0) { sent++; await fam.collection('notified').doc(r.id).set({at: Date.now()}); if (r.deleteEvent) await fam.collection('events').doc(r.deleteEvent).delete(); }
  }
  for (const id of dead) await fam.collection('devices').doc(id).delete();
  // Nettoyage de l'historique (> 10 jours)
  const old = Date.now() - 10 * 864e5;
  for (const n of Object.values(d.notified)) if ((n.at || 0) < old) await fam.collection('notified').doc(n.id).delete();
  console.log(`Envoyés : ${sent} · appareils retirés : ${dead.size}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error('Erreur :', e.code || e.message); process.exit(1); });
