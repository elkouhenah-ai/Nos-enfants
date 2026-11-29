# Nos enfants – Guide d'installation (synchronisation Papa + Maman)

L'application fonctionne tout de suite en **mode démo**, avec les données sur un seul téléphone.
Pour la partager avec maman, il faut 3 étapes : Firebase (la base de données), l'hébergement (GitHub Pages) et l'installation sur les deux téléphones.

---

## Étape 1 – Créer la base Firebase (environ 10 min, gratuit)

1. Aller sur https://console.firebase.google.com avec ton compte Google, puis **Ajouter un projet** et le nommer `nos-enfants`. Google Analytics n'est pas utile.
2. **Créer les comptes de connexion** : menu **Authentication**, puis **Commencer**, puis **E-mail/Mot de passe**, que tu actives.
   Ensuite, onglet **Users**, puis **Ajouter un utilisateur** : crée un compte pour toi et un pour maman (e-mail et mot de passe).
3. **Créer la base** : menu **Firestore Database**, puis **Créer une base de données**. Choisis la région `eur3 (europe-west)` et le **mode production**.
4. **Règles de sécurité** : onglet **Règles** de Firestore. Remplace tout par le texte ci-dessous, en mettant vos deux e-mails, puis clique sur **Publier** :

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /families/{fam}/{document=**} {
      allow read, write: if request.auth != null
        && request.auth.token.email in ['TON-EMAIL@gmail.com', 'EMAIL-MAMAN@gmail.com'];
    }
  }
}
```
   → Seules ces deux adresses peuvent lire ou modifier les données des enfants.

5. **Récupérer la configuration** : roue dentée, puis **Paramètres du projet**, puis **Vos applications**, puis l'icône **</>** (Web). Donne-lui le nom `nos-enfants` et ne coche pas Hosting. Copie le bloc `firebaseConfig = { apiKey: ..., authDomain: ..., projectId: ..., ... }`.

6. Dans `index.html`, remplace la ligne
   `const FIREBASE_CONFIG = null;`
   par
   `const FIREBASE_CONFIG = { apiKey: "...", authDomain: "...", projectId: "...", storageBucket: "...", messagingSenderId: "...", appId: "..." };`
   (ou envoie-moi le bloc et je le fais).

> La clé `apiKey` de Firebase n'est pas un mot de passe. Elle peut être visible dans le code. Ce qui protège les données, ce sont les **règles de l'étape 4** et les comptes de connexion.

## Étape 2 – Héberger l'app (GitHub Pages, gratuit)

1. Sur GitHub (compte `elkouhenah-ai`), crée un nouveau dépôt nommé `nos-enfants`, en **Public**. GitHub Pages gratuit exige un dépôt public. Le dépôt ne contient que le code : les données des enfants restent dans Firebase, protégées.
2. Envoie dans le dépôt tous les fichiers de ce dossier : `index.html`, `manifest.json`, `sw.js` et les 3 icônes.
3. **Settings**, puis **Pages**, puis Source : `Deploy from a branch`, branche `main`, dossier `/ (root)`, puis **Save**.
4. Après 1 à 2 minutes, l'app est en ligne à : `https://elkouhenah-ai.github.io/nos-enfants/`

## Étape 3 – Installer sur les téléphones

- **iPhone (maman)** : ouvrir le lien dans **Safari**, appuyer sur le bouton Partager, puis **Sur l'écran d'accueil**.
- **Android (toi)** : ouvrir le lien dans **Chrome**, menu ⋮, puis **Installer l'application** (ou « Ajouter à l'écran d'accueil »).
- Chacun se connecte avec son e-mail, puis choisit **Papa** ou **Maman** au premier lancement.

---

## Bon à savoir

- **Hors connexion** : on peut cocher sans réseau, et tout se synchronise au retour d'internet.
- **Rappels** : la version 1 affiche les rappels *dans l'app* (médicaments du jour, devoirs pour demain, anniversaires à venir). Les notifications sur l'écran verrouillé de l'iPhone demandent un serveur d'envoi. C'est prévu pour la version 2.
- **Calendrier scolaire** : ce sont les dates AEFE Maroc 2026-2027. Il faut les vérifier avec Léon l'Africain. Les fêtes religieuses sont des dates approximatives (calendrier lunaire).
- **Sauvegarde** : Réglages, puis Exporter. Fais-le de temps en temps.
- **Mise à jour de l'app** : il suffit de remplacer `index.html` sur GitHub. Les données ne sont pas touchées.
