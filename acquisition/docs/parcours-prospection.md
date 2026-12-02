# Parcours Prospection : fonctionnement du canal LEMO

Export du 2 décembre 2026. Ce document décrit la démo générique (lien `https://demo.lemohq.com`) telle qu'elle tourne en ligne, avec les textes exacts, les règles de décision et ce qu'on a appris en la testant. Il sert de base pour concevoir les Relances (démos personnalisées par compte, avec un scénario précis).

---

## 1. Le principe

Une personne qui ne connaît pas LEMO le vit en une minute sur WhatsApp, dans la peau d'un client de restaurant. Elle raconte son repas. LEMO creuse au bon endroit, puis lui montre ce qu'un patron recevrait, comparé à ce qu'une enquête à J+4 aurait donné. À la fin, elle peut être recontactée ou inviter d'autres personnes.

Ce qui fait la démo : **un objectif d'enquête précis côté entreprise**, une **entrée ouverte côté client**, et **une relance qui relie les deux**.

---

## 2. Le déroulé, étape par étape

### Étape 0 : le lien et l'aperçu

- **Lien principal** : `https://demo.lemohq.com`. **Lien personnel** d'un testeur : `https://demo.lemohq.com/r/LEMO/<CODE>`.
- **Aperçu WhatsApp, titre** : « Florio vous invite à tester LEMO sur WhatsApp. » Pour un lien personnel, le prénom de l'invitant remplace « Florio ».
  - Leçon : pas de mot « analyse » dans le titre, parce que les notifications le coupent en « anal… ».
- **Aperçu WhatsApp, description** : « Une invitation privée. Vivez la data émotionnelle en temps réel, en un message WhatsApp. »
- **Page** : la personne saisit son prénom, puis elle est envoyée sur WhatsApp.

### Étape 1 : le message d'entrée prérempli

> Bonjour LEMO, c'est {prénom}. Je souhaite tester l'analyse émotionnelle sur WhatsApp.

- **Aucun code visible** dans le message. C'était un retour de Louis-Christophe : le code faisait technique.
- LEMO reconnaît la phrase. L'invitant est retrouvé grâce au prénom que la page a noté, dans les 6 heures. Sans correspondance, la démo démarre quand même, sans invitant.

### Étape 2 : l'accueil, en 2 messages

> **Message 1** : Bonjour {Prénom}, je suis LEMO, le moteur d'analyse émotionnelle en temps réel : avant, pendant et après chaque expérience. Je vous ai préparé cette démo.

> **Message 2** : Repensez à votre dernier repas au restaurant. Le patron aimerait comprendre comment vous l'avez vécu. Quel moment du repas vous revient en premier ? Racontez-moi, en quelques mots ou en vocal.
>
> _Vos réponses restent confidentielles. Écrivez STOP à tout moment pour tout arrêter._

La question d'ouverture est volontairement large (retour de Louis-Christophe). Elle laisse la personne raconter avec ses mots, sans l'enfermer dans « revenir ou hésiter ».

### Étape 3 : première réponse, puis décision de l'IA

**Garde-fou hors démo.** Avant tout, l'IA classe la réponse en trois cas :
- **Réponse**, même courte ou vague (« tout ok ») : la démo continue.
- **Demande de contact** : « Vous pouvez joindre Florio, de la team LEMO : florio@lemohq.com / +33 6 85 53 17 39 », puis la question en cours est reposée.
- **Hors sujet** (prix, fonctionnement, message bizarre) : « Je suis en mode démo : je ne peux pas répondre à cette demande ici. Pour continuer la démo : [question en cours] ».

**L'objectif d'enquête**, donné à l'IA :

> Le patron du restaurant veut comprendre comment ses clients vivent leur repas : ce qui les fait revenir, et ce qui les fait commander davantage ou renoncer (dessert, boisson, plat).

**Décision.** L'IA juge si le premier récit couvre déjà cet objectif : un moment vécu, et ce qui a fait commander, renoncer ou revenir. Dans le doute, elle considère que non.

- **Objectif couvert, donc pas de relance** :
  > Merci, j'ai tout ce qu'il me faut.

  La synthèse suit directement.

- **Objectif non couvert, donc une dernière question annoncée** :
  > Merci ! Il me manque quelques détails pour que vous viviez pleinement la démo.
  >
  > {phrase IA qui reprend un élément concret de son récit et le relie à l'objectif} Une dernière question : avez-vous commandé tout ce qui vous faisait envie ce jour-là ?
  >
  > _Conseil : le vocal est le plus simple et le plus rapide._

  La question finale est fixe, mot pour mot celle de Louis-Christophe. C'est elle qui fait apparaître le chiffre d'affaires perdu.

### Étape 4 : deuxième réponse

- Le même garde-fou hors démo s'applique.
- **Jamais de troisième question.** La démo se termine ici dans tous les cas.
- Si les deux réponses font moins de 25 mots en tout, LEMO analyse une **situation type** au lieu de son récit :
  > Merci ! Pour vous montrer ce que LEMO capte, prenons une situation type :
  >
  > _« Samedi soir, table réservée à 20 h. Vingt minutes d'attente debout, sans un mot. Puis le serveur s'excuse, offre l'apéritif, et le plat est excellent. On a renoncé au dessert, on avait déjà trop attendu. Je reviendrai pour la cuisine, mais l'accueil m'a refroidi. »_

### Étape 5 : la synthèse

> _Voici un petit extrait de ce que pourrait recevoir le restaurateur :_
> *Vu par LEMO, à chaud*
> *Ressenti :* …
> *Bascule :* …
> *Angle mort :* … (orienté vers l'objectif du patron)
> _« citation exacte, vérifiée mot pour mot dans le récit »_
>
> *Réponse probable à une enquête à J+4 :* *8/10*, « Très bon repas, service agréable. »
>
> *La différence :* à chaud, vous avez donné le détail qui fait basculer une expérience. À J+4, il ne reste qu'une note, sans explication, trop tard pour agir.

- « Petit extrait » et « pourrait recevoir » montrent que c'est partiel et simulé.
- « Réponse probable » couvre l'objection « ce n'est pas forcément ça ».
- Exemple réel : la bascule « la croûte au fromage m'a fait renoncer au dessert », et l'angle mort « un dessert perdu sans jamais le savoir ».

### Étape 6 : la fin

> Cette petite démo vous a plu ?
> Envie d'en savoir plus : la team LEMO peut vous recontacter. Vous pouvez aussi inviter 3 personnes à tester.
>
> [Être recontacté] [Inviter 3 personnes]

- **Être recontacté** : la personne reçoit « Merci 🙂 Un membre de la team LEMO va prendre contact avec vous. ». Florio reçoit une notification push, et la fiche CRM affiche un encadré orange « Demande à être recontacté ».
- **Inviter 3 personnes** : « Voici votre lien personnel : 3 personnes pourront vivre la même expérience que vous. Touchez le bouton, choisissez-les, le message est prêt. » avec un bouton [Partager le lien].
  - Le bouton ouvre WhatsApp avec ce message, ni « tu » ni « vous » : « Je viens de tester LEMO, l'analyse émotionnelle en temps réel sur WhatsApp. En le testant, j'ai pensé à l'intérêt que ça pourrait avoir en entreprise, pour la relation client comme pour les équipes. Envie d'essayer ? Ça prend deux minutes : [lien] _Réponses confidentielles, traitées dans le respect du RGPD._ »
- **Après la fin** :
  - Tout message reçoit une seule fois « La démo LEMO est terminée : je ne peux pas répondre aux messages ici. Vous pouvez écrire directement à Florio. » avec un bouton [Écrire à Florio], puis plus rien.
  - Une demande de coordonnées reçoit toujours la réponse avec le mail et le numéro.

---

## 3. Invitations

- **Par défaut** : 3 invitations par personne. À la 4e, le lien répond « Ce lien d'invitation a déjà été utilisé par le nombre maximum de personnes. »
- **Illimités** : liste gérée dans le CRM, onglet « Illimités ». Aujourd'hui : Florio, Riad, Mylène, Louis-Christophe, Igor Michel, Bruno Clément, Peter.
  - Leur lien n'a pas de limite.
  - Les personnes qu'ils invitent n'ont que 3 invitations.

---

## 4. Côté CRM (onglet Prospection)

- **Fiches** : une ligne par personne, avec une pastille.
  - À contacter : démo terminée.
  - En cours.
  - Contacté : passe automatiquement quand Florio touche « Écrire sur WhatsApp ».
  - STOP.
- **Démo pas terminée** : encadré jaune qui indique où la personne s'est arrêtée (après l'accueil, ou à la dernière question) et depuis quand.
- **Indicateurs sur 7 jours** : visites de la page (dont téléphone), prénoms saisis, arrivées sur WhatsApp, démos terminées.
- **Message prérempli de Florio, démo terminée** :
  > Bonjour {Prénom}, je suis Florio, fondateur de LEMO, l'outil d'analyse émotionnelle. {phrase de remerciement écrite par l'IA, ex. « Merci d'avoir pris le temps de tester LEMO et de partager ce moment au restaurant, avec ses nuances. »}
  >
  > Auriez-vous, vous ou vos équipes, une quinzaine de minutes pour que je vous montre comment vous pourriez utiliser LEMO dans votre activité ?
  >
  > Merci et bonne journée,
  > Florio 🙂
- **Message prérempli de Florio, démo pas terminée** : même texte, avec « J'ai vu que vous aviez commencé la démo sur WhatsApp. » à la place du remerciement.

---

## 5. Ce qu'on a appris, à transposer aux Relances

1. **Un objectif d'enquête explicite côté entreprise.** L'IA ne creuse bien que si elle sait ce que l'entreprise veut apprendre. Exemple : « ce qui fait commander ou renoncer ». Pour une Relance, cet objectif vient de l'enjeu réel du compte.
2. **Une entrée ouverte, puis une relance ciblée.** La première question laisse raconter. La relance, fixe ou semi-fixe, vise l'objectif. Formule gagnante : une phrase IA qui reprend un élément du récit, puis la question métier fixe.
3. **Pas de relance quand l'objectif est déjà couvert.** Et quand il y en a une, on l'annonce comme « une dernière question », pour que la personne sache qu'elle arrive au bout.
4. **Deux messages maximum de la part du testeur.** Au-delà, on perd les gens. Si le récit est trop maigre, on montre une situation type plutôt que d'insister.
5. **La synthèse est présentée comme « ce que recevrait l'entreprise ».** Toujours un contraste avec la note à J+4, qui reste formulée comme une estimation (« réponse probable »).
6. **Un garde-fou hors démo à chaque étape.** On répond aux demandes de contact, on recadre le hors sujet, et on repose la question.
7. **Une fin courte et chaleureuse, avec 2 choix maximum.** WhatsApp limite les boutons à 20 caractères.
8. **Le ton.** Vouvoiement, pas de tiret long, deux ou trois émojis au plus. Les textes clés sont fixes et validés, l'IA ne rédige que les phrases de liaison.
9. **Aucun code ni jargon visible pour le testeur.** Les aperçus sont courts, sans mot qui peut être coupé de travers.
10. **Mesurer chaque étape.** Visite, prénom, WhatsApp, démo terminée, demande de contact. Et une alerte push à Florio sur les moments chauds.

---

## 6. Repères techniques (dossier `acquisition/`)

| Sujet | Fichier |
|---|---|
| Accueil, invitations, fin, Illimités | `src/relances.js` (`welcomeRelance`, `genericOptIn`, `relanceEnding`, `genericChoice`, `genericEnd`, `listUnlimited`) |
| Première réponse, décision de relance, synthèse | `src/onboarding.js` (`receiveExperience`, `receiveBlindspot`, `completeDemo`, `synthesisMessage`, `offDemo`, `GENERIC_OBJECTIVE`, `GENERIC_ORDER_QUESTION`, `GENERIC_EXAMPLE`) |
| Appels à l'IA | `src/llm.js` (`genericProbe`, `demoAnswerKind`, `experienceReport`) |
| Page d'invitation et aperçu | `src/invite-page.js`, `public/invite.js`, route `/r/:code` et racine `/` dans `src/server.js` |
| CRM | `src/crm-view.js` (`prospectionView`, `defaultMessage`, `unlimitedView`) |

Les textes stockés en base (table `relances`, code `LEMO`) sont :
- `moment_question` : la question d'ouverture ;
- `wa_message` : le message prérempli.

Tous les autres textes sont dans le code.
