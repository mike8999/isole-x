# Îlots : répartition des élèves

Groupes et îlots, postes de TP, créneaux de passage, avec des rôles dans chaque groupe.
Le prof modifie (protégé par un code), chaque élève voit sa place grâce à son lien personnel ou à son QR code.

## Fichiers
- `index.html` : l'application à publier (autonome, compatible dès l'iPhone 8).
- `source.html` : le code source à modifier.
- `build.py` : génère `index.html` à partir de `source.html`.
- `Code.gs` : le serveur Google Apps Script.
- `package.json`, `icon-180.png` : servent à la génération.

## 1. Déployer le serveur Apps Script (une seule fois)
1. Allez sur https://script.google.com, puis « Nouveau projet ». Nommez-le « Îlots serveur ».
2. Remplacez tout le contenu par celui de `Code.gs`, puis enregistrez.
3. Cliquez sur « Déployer », puis « Nouvelle version ». Choisissez le type « Application Web » :
   - Exécuter en tant que : **Moi** ;
   - Qui a accès : **Tout le monde**.
4. Autorisez l'accès à Drive : le script crée `ilots-donnees.json` et le dossier `ilots-sauvegardes`.
5. Copiez l'URL qui se termine par `/exec`.

Pour une mise à jour du script, passez par « Gérer les déploiements », le crayon, puis « Nouvelle version ». L'URL reste la même.

## 2. Publier sur GitHub Pages
1. Créez un dépôt `ilots` sur GitHub (compte mike8999).
2. Déposez `index.html` à la racine, puis allez dans Settings, Pages, Branch `main`, `/root`.
3. Le lien sera : https://mike8999.github.io/ilots/

## 3. Premier lancement
1. Ouvrez le lien, puis « Connexion au serveur ». Collez l'URL `/exec` et enregistrez.
2. Créez votre code prof (4 caractères minimum).
3. Dans l'onglet Classes, créez une classe et collez la liste Pronote (seuls le prénom et l'initiale du nom sont gardés).
4. Créez une séance avec le bouton +.

Astuce : collez l'URL `/exec` dans `SERVER_URL`, en haut du script de `source.html`, puis relancez la génération. Les liens élèves seront alors plus courts.

## Générer index.html après une modification
```
npm install
python3 build.py
```

## Versions
Le lien habituel ouvre toujours la dernière version. Avant de publier une nouvelle version, copiez l'actuelle dans un dossier `v1/` (puis `v2/`, etc.) du dépôt. Elle reste ainsi accessible sur https://mike8999.github.io/ilots/v1/

## Code prof oublié
Dans l'éditeur Apps Script, lancez la fonction `oublierCodeProf`. Sur l'appareil, videz les données du site, puis recréez un code.
