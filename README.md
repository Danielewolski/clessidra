# WolskiDev Timer ⏳

Online su **https://timer.wolskidev.site**

Timer per allenamenti **Round** e **Tabata**, pensato per iPhone e da vedere anche da lontano: ogni fase ha il suo colore a tutto schermo. È una web app (PWA) statica: niente server, niente database, funziona anche offline.

| Fase | Colore |
|---|---|
| Preparati | 🔵 azzurro |
| Lavoro | 🟢 verde lime |
| Riposo | 🩷 magenta |
| Riposo tra cicli (solo Tabata) | 🟠 arancio |
| Rinfrescati | ⚫ nero |

- **Round**: preparati → (lavoro + riposo) × round → rinfrescati.
- **Tabata**: come Round, ma i round si ripetono per più **cicli**, con un riposo tra un ciclo e l'altro.
- Una fase impostata a 0 viene saltata.
- **Round infiniti (∞)**: nell'editor premi + oltre 99 round. L'allenamento va avanti finché non premi ✕. Nel JSON: `"round": "infinito"`.

## Cambiare gli allenamenti di default
I preset che vedono tutti sono in [`timers.json`](timers.json):

```json
{ "nome": "Tabata classico", "tipo": "tabata", "preparati": 10, "lavoro": 20, "riposo": 10,
  "round": 8, "cicli": 1, "riposoCicli": 0, "rinfrescati": 60 }
```

I tempi vanno in secondi (`20`) oppure come `"minuti:secondi"` (`"3:00"`). `cicli` e `riposoCicli` servono solo per il Tabata. Modifica il file, fai commit e push.

Gli allenamenti creati nell'app con **Round** o **Tabata** restano salvati solo sul dispositivo.

## Installarla su iPhone
1. Apri **https://timer.wolskidev.site** in **Safari**.
2. **Condividi → Aggiungi alla schermata Home**.
3. Aprila dall'icona: si apre a schermo intero e funziona anche offline.

## Consigli
- Tocca 🔊 in alto per sentire i suoni di lavoro e riposo e regolare il volume. Usa il volume dei **media**, non quello della suoneria.
- Durante l'allenamento lo schermo resta acceso. Se non succede, imposta *Impostazioni → Schermo e luminosità → Blocco automatico → Mai*.
- L'app deve restare aperta e in primo piano: se la chiudi o blocchi il telefono, iOS la sospende e non suona. Il tempo resta comunque giusto quando la riapri.
- Negli ultimi 3 secondi di ogni fase senti un bip e lo schermo lampeggia.

## Aggiornamenti
L'app si apre subito dalla cache e scarica la versione nuova in background. Dopo un push di `index.html`, `style.css` o `app.js`, le modifiche si vedono alla **seconda** apertura. `timers.json` invece si aggiorna già alla prima.

## File
| File | A cosa serve |
|---|---|
| `index.html`, `style.css`, `app.js` | l'app |
| `timers.json` | gli allenamenti per tutti |
| `sw.js` | cache per l'uso offline |
| `manifest.webmanifest`, `icons/` | icona e installazione |

## Font
Anton e Inter, in `fonts/`, sono di Google Fonts con licenza SIL Open Font License: inclusi nell'app per funzionare anche offline.
