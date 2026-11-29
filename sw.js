// Service worker : garde l'app disponible hors connexion (les données sont gérées par Firebase).
const CACHE = 'dar-el-kouhen-v4';

// Notifications (Firebase Cloud Messaging) : affichées même quand l'app est fermée
try {
  importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js', 'https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
  firebase.initializeApp({
    apiKey: "AIzaSyDqvkat1bjA5lqduCaEag8LNjxXgQ-NCV8",
    authDomain: "mes-enfants-b56d4.firebaseapp.com",
    projectId: "mes-enfants-b56d4",
    storageBucket: "mes-enfants-b56d4.firebasestorage.app",
    messagingSenderId: "522396291185",
    appId: "1:522396291185:web:6886c9f243d2aeb1d90bd0"
  });
  firebase.messaging();
} catch (e) { /* hors ligne au premier chargement : sera réessayé */ }

// Le clic sur une notification ouvre l'app (géré par Firebase via le lien envoyé).
const SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './icon-180.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // Réseau d'abord (pour recevoir les mises à jour), cache si hors connexion
  e.respondWith(
    fetch(e.request)
      .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request).then(r => r || caches.match('./index.html')))
  );
});
