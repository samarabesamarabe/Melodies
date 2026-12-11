# Melodies Studio

Studio de création musicale entre amis : Channel rack, piano roll, playlist, mixage (égaliseur, sidechain, effets),
91 sons libres de droits, import de ses propres sons, export WAV et MP3, défi de la semaine, sons des amis, remix.

## Comptes partagés avec Melodies
Melodies Studio utilise **la même base de données Neon** que Melodies :
- un compte créé sur l’un des deux sites marche sur l’autre (même pseudo, même mot de passe) ;
- une demande d’accès acceptée une fois (sur Melodies ou sur le Studio) vaut pour les deux ;
- les amis sont les mêmes sur les deux sites.

## Variables d’environnement (Vercel)
- `DATABASE_URL` (ou `POSTGRES_URL`) : **la même que celle de Melodies** (obligatoire pour partager les comptes)
- `SESSION_SECRET` : 32 caractères minimum (peut être la même que Melodies)
- `ADMIN_PSEUDO` : ton pseudo (le même que sur Melodies), pour accepter les demandes
- `CONTACT_EMAIL` : facultatif, affiché aux personnes en attente

## Application
Le site s’installe comme une application (Mac, PC, téléphone) :
- Chrome ou Edge (Mac et PC) : bouton « Installer l’appli » en haut à droite, ou icône d’installation dans la barre d’adresse ;
- Safari sur Mac : menu Fichier → Ajouter au Dock ;
- iPhone / iPad : Partager → Sur l’écran d’accueil.
