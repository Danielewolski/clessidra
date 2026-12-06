# Clessidra ⏳

Timer a schermo intero per iPhone, da vedere anche da lontano. È una web app (PWA) statica: niente server, niente database, funziona anche offline.

## Cambiare i timer di default
I preset che vedono tutti sono in [`timers.json`](timers.json):

```json
{ "nome": "Pasta", "emoji": "🍝", "min": 10, "colore": "#ff9f43" }
```

Campi: `nome`, `emoji`, `ore`, `min`, `sec` (metti solo quelli che servono) e `colore` (`#rrggbb`). Modifica il file, fai commit e push: l'app scarica i preset nuovi alla prossima apertura.

I timer creati con **+** nell'app restano salvati solo sul dispositivo dove li hai creati.

## Installarla su iPhone
1. Apri il link di GitHub Pages in **Safari**.
2. **Condividi → Aggiungi alla schermata Home**.
3. Aprila dall'icona: si apre a schermo intero e funziona anche offline.

## Consigli
- Tocca 🔊 in alto per provare il suono e regolare il volume. Usa il volume dei **media**, non quello della suoneria.
- Con un timer attivo lo schermo resta acceso (icona ☀️ gialla). Se non succede, imposta *Impostazioni → Schermo e luminosità → Blocco automatico → Mai*.
- L'app deve restare aperta e in primo piano: se la chiudi o blocchi il telefono, iOS la sospende e non suona.
- Quando suona, un tocco ovunque sullo schermo lo ferma.

## Aggiornamenti
L'app si apre subito dalla cache e scarica la versione nuova in background. Dopo un push di `index.html`, `style.css` o `app.js`, le modifiche si vedono alla **seconda** apertura. `timers.json` invece si aggiorna già alla prima.

## File
| File | A cosa serve |
|---|---|
| `index.html`, `style.css`, `app.js` | l'app |
| `timers.json` | i preset per tutti |
| `sw.js` | cache per l'uso offline |
| `manifest.webmanifest`, `icons/` | icona e installazione |
