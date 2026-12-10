# Țomapant

Jocul clasic cu foaia de hârtie (Țări, Orașe, Munți, Ape, Plante, Animale, Nume, Total), jucat online între 2 și 5 prieteni, fiecare pe telefonul lui. Totul este într-un singur fișier: `tomapant.html`.

## Cum se joacă

1. Deschide `tomapant.html` pe fiecare telefon (sau linkul paginii, dacă este găzduită).
2. Un jucător apasă „Creează o cameră” și le trimite celorlalți codul de 5 caractere.
3. Ceilalți apasă „Intră într-o cameră” și scriu codul.
4. Gazda alege setările și apasă „Începe jocul”.

Jocul merge prin internet (Wi-Fi sau date mobile), nu prin apel telefonic. Telefoanele încearcă întâi o legătură directă între ele; dacă rețeaua nu o permite, mesajele trec printr-un releu gratuit al proiectului PeerJS. Serverele folosite: serverul public de semnalizare PeerJS, servere STUN publice și releul (TURN) PeerJS.

## Ce mai știe jocul

- **Joc cu robotul**: un singur telefon, fără internet. Robotul are trei niveluri și poate fi adăugat și într-o cameră cu prieteni.
- **Tragerea literei**: litera se învârte și cade înainte să pornească ceasul.
- **Personaje**, progresul adversarilor în timp real, reacții cu emoji, podium și premii la final, „Trimite rezultatul”.
- **Bonus opțional**: 15 puncte când ești singurul cu un răspuns bun la o rubrică.
- Ziua arată ca un caiet de matematică, noaptea ca o tablă cu cretă (după tema telefonului).

Fonturile Baloo 2 și Patrick Hand (licență SIL OFL) sunt incluse în fișier, nu se descarcă nimic.

## Structura proiectului

- `tomapant.html`: fișierul final, gata de folosit (generat de `npm run build`).
- `src/engine.js`: normalizare, căutare în dicționar, reguli de literă, declinări, punctaj.
- `src/app.js`: transportul (PeerJS sau BroadcastChannel pentru teste), logica gazdei, oglinda oaspetelui, interfața.
- `src/styles.css`, `src/template.html`: aspectul paginii.
- `data/*.txt`: dicționarul, un fișier pe categorie, `Canonic = variantă1 = variantă2` pe linie.
- `data/parts/`: bucățile din care au fost scrise listele (`npm run merge` le combină în `data/*.txt`).
- `scripts/build.js`: verifică datele, le comprimă și asamblează `tomapant.html`.
- `scripts/stats.js`: totaluri și numărători pe literă; iese cu eroare dacă minimele nu sunt atinse.
- `tests/unit.test.js`: teste pentru motor (`npm test`).
- `tests/e2e.js`: un joc complet jucat de Playwright în două file (`?transport=local`), plus o rundă în trei jucători.
- `tests/peer-e2e.js`: același joc prin PeerJS și WebRTC reale, cu un server de semnalizare local, în contexte de browser separate (reconectare, pierdere silențioasă a legăturii, reîncărcarea gazdei, intrare dintr-un link).
- `tests/relay-e2e.js`: un joc cu legătura directă oprită, totul trecând printr-un releu local.
- `tests/screenshots.js`: capturi de ecran la 390x844, 360x800 și 1366x768, în modul luminos și întunecat.

## Comenzi

```bash
npm install
npm run merge
npm run stats
npm run build
npm test
npm run e2e
npm run peer-e2e
npm run screenshots
```

## Găzduire gratuită pe GitHub Pages

Jocul trebuie deschis dintr-o adresă https obișnuită. Nu funcționează în previzualizarea de fișiere de pe iPhone și nici în pagini care blochează conexiunile externe.

1. În repository, Settings, Pages, la Source alege „Deploy from a branch”.
2. Alege ramura `tomapant` și folderul `/ (root)`, apoi Save.
3. După un minut, jocul este la `https://<utilizator>.github.io/<repository>/tomapant/`. Linkul din lobby include codul camerei, așa că prietenul intră dintr-o singură atingere.
