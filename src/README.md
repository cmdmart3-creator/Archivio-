# Guida ai sorgenti di Archivio

Modifica i file di questa cartella e rigenera `index.html` dalla radice con `python3 tools/build.py`. Il browser riceve una pagina unica. L'assemblaggio richiede solo Python 3.9 o successivo e non viene eseguito sul dispositivo dell'utente.

## Dove intervenire

| Area | Responsabilità | Test principali in `tests/` |
| --- | --- | --- |
| core | Apertura IndexedDB, transazioni, avvio e aggiornamenti | storage, offline |
| library | Elenco, filtri di vista, selezione, swipe, relazioni e cestino | storage, relations, regression |
| home | Struttura principale, sezioni, limiti e accesso rapido | shortcuts, features, schedario |
| collection | Posizione nelle note | regression, shortcuts |
| folders | Cartelle classiche, regole Smart, inclusioni ed esclusioni | search, regression |
| search | Ricerca, filtri, risultati e posizione di ritorno | search, regression |
| notes | Editor, salvataggio, allegati, checklist e cronologia | notes, regression |
| calendar | Scadenze suggerite, calendario, ricorrenze ed esportazione | reminders, notes |
| media | Importazione, visore, precaricamento, posizione di lettura, gesti, PDF, modelli 3D e indice degli ZIP (`model3d.js`), EXIF e OCR | media, pdf, viewer, model3d |
| settings | Preferenze iniziali, Impostazioni e sottopagine (`menu.js`), strumenti opzionali, personalizzazione e riordino | settings, features, appearance |
| ui | Stili condivisi, animazioni, angoli, navigazione, tastiera, barre a capsula e menu «…» (`dock`), materiale e movimento comuni (`surface`), continuità dei movimenti (`flow`) | regression, viewer, flow |
| backup | Esportazione ZIP, Telegram, preferenze incluse nelle copie (`prefs.js`) e ripristino | backup, offline, regression |
| health | Duplicati, spazio e integrità | health |
| vault | Interfaccia e archivio separato della Cassaforte | vault |

## Aggiungere una funzione

1. Scegli l'area responsabile. Se la funzione introduce un flusso indipendente, crea una cartella con vista HTML, stili CSS e logica JS secondo necessità.
2. Includi ogni file una volta in [index.template.html](index.template.html) con una riga come `<!-- include home/sections.js -->` nella sezione appropriata. Il modello stabilisce anche l'ordine degli stili. I percorsi delle risorse sono relativi alla pagina finale.
3. Il JavaScript principale condivide un unico blocco lessicale. Evita nomi globali duplicati e accessi immediati a variabili inizializzate più avanti. Per nuovi componenti preferisci una funzione con stato privato e un punto di ingresso esplicito. Le preferenze di prima visualizzazione e la Cassaforte hanno script separati.
4. Per una funzione opzionale registra il controllo in `settings/features.js` e gestisci anche la disattivazione a finestra aperta. Per una sezione Home verifica ordine, visibilità e limite con preferenze precedenti.
5. Aggiungi un test che riproduca il caso utente. Per nuove risorse locali indispensabili offline aggiorna `CORE` in `../sw.js` e verifica il caricamento senza rete.

## Regole per i dati

- Mantieni lettura, verifica della versione e scritture correlate nella stessa transazione IndexedDB. Usa gli helper di `core/storage.js` e aggiorna le mappe in memoria dopo la conferma della transazione.
- Considera separatamente allegati cestinati insieme alla nota e allegati rimossi in altri momenti. Prova ripristino, cancellazione e scadenza.
- Per le cartelle usa `fPut` con la versione iniziale durante le modifiche. Il controllo limita le sovrascritture tra schede, ma localStorage non offre transazioni tra finestre.
- Per ogni nuovo campo persistente controlla importazione delle vecchie copie, esportazione, ripristino incrementale e verifica d'integrità. La Cassaforte ha un proprio database e un formato di copia dedicato.

## Prima della pubblicazione

Aggiorna insieme `VERSION` in `core/startup.js` e la cache `C` in `../sw.js`. Dalla radice del progetto esegui i comandi seguenti con Python, Node.js, Playwright, Chromium e PyMuPDF installati.

```sh
python3 tools/build.py
python3 tools/build.py --check
for test in tests/*.py; do python3 "$test" || exit 1; done
git diff --check
```

Il test `structure.py` controlla anche la sintassi dei singoli file e degli script assemblati, gli ID HTML statici e la presenza delle risorse offline. Includi nel commit i sorgenti e la pagina generata. GitHub Pages serve direttamente i file alla radice.
