# Guida ai sorgenti di Archivio

Modifica i file di questa cartella e rigenera `index.html` dalla radice con `python3 tools/build.py`. Il browser riceve una pagina unica. L'assemblaggio richiede solo Python 3.9 o successivo e non viene eseguito sul dispositivo dell'utente.

## Dove intervenire

| Area | Responsabilità | Test principali in `tests/` |
| --- | --- | --- |
| core | Apertura IndexedDB, transazioni, avvio e aggiornamenti | storage, offline |
| library | Elenco, colonne della galleria (`pinch.js`), filtri di vista, selezione, swipe, relazioni e cestino | storage, relations, trash, library_actions, gallery, regression |
| home | Struttura principale, sezioni e limiti | features, schedario, resume, home_state, sort |
| collection | Posizione nelle note | regression |
| folders | Cartelle classiche, regole Smart, inclusioni ed esclusioni, smistamento dopo un caricamento (`sort.js`) e cartelle suggerite (`suggest.js`) | sort, suggest, folders, folder_tabs, search, regression |
| search | Ricerca, filtri, risultati, posizione di ritorno e categorie dei documenti (`recognition`) | search, recognition, regression |
| notes | Editor, salvataggio, allegati, checklist e cronologia; `memo.*` per le note di file e cartelle | notes, memo, regression |
| media | Importazione, visore, precaricamento, posizione di lettura, gesti, PDF, lettore audio e video (`player.js`), modelli 3D ed estrazione degli archivi (`model3d.js`), RAW, TIFF e PSD (`raw.js`), lettura di documenti e fogli (`documents.js`), loro visore, CAD, archivi, firme e conversione video (`rich.js`), miniature di documenti, fogli e testi (`paper.js`), EXIF e OCR | formats, paper, media, player, pdf, pdf_open, pdf_copy, viewer, model3d, clipboard |
| settings | Preferenze iniziali, Impostazioni (`menu.js`), strumenti opzionali, personalizzazione e riordino | settings, features, appearance, customization, theme |
| ui | Stili condivisi, animazioni, angoli, navigazione, tastiera, barre a capsula e menu «…» (`dock`), materiale e movimento comuni (`surface`), fogli sospesi o ai bordi (`sheets.js`), continuità dei movimenti (`flow`), pallini mentre l’app lavora (`dots`), stella dei preferiti e cifre della Home (`accents`) | regression, viewer, flow, motion, gestures |
| backup | Esportazione ZIP, Telegram, preferenze incluse nelle copie (`prefs.js`) e ripristino | backup, backup_roundtrip, offline, regression |
| health | Duplicati, spazio e integrità | health |
| i18n | Dizionario inglese (`en.json`) e traduzione delle pagine all'avvio (`page.js`) | english |
| vault | Interfaccia e archivio separato della Cassaforte | vault |

## Aggiungere una funzione

1. Scegli l'area responsabile. Se la funzione introduce un flusso indipendente, crea una cartella con vista HTML, stili CSS e logica JS secondo necessità.
2. Includi ogni file una volta in [index.template.html](index.template.html) con una riga come `<!-- include home/sections.js -->` nella sezione appropriata. Il modello stabilisce anche l'ordine degli stili. I percorsi delle risorse sono relativi alla pagina finale.
3. Il JavaScript principale condivide un unico blocco lessicale. Evita nomi globali duplicati e accessi immediati a variabili inizializzate più avanti. Per nuovi componenti preferisci una funzione con stato privato e un punto di ingresso esplicito. Le preferenze di prima visualizzazione e la Cassaforte hanno script separati.
4. Per una funzione opzionale registra il controllo in `settings/features.js` e gestisci anche la disattivazione a finestra aperta. Per una sezione Home verifica ordine e visibilità con preferenze precedenti.
   Nei fogli di stile usa le variabili di `ui/base.css` e `ui/surface.css` (`--w`, `--ink`, `--btn`, `--s-*`), così il tema chiaro (`ui/light.css`) funziona senza altro.
   I testi si scrivono in italiano nel codice e nelle pagine, e la traduzione va in `i18n/en.json`: `text` per le frasi, `exact` per i pezzi brevi con i loro spazi (o `file:testo` se vale solo lì), `same` per ciò che resta uguale nelle pagine. La build trasforma `'Salva'` in `(EN?'Save':'Salva')`; `tests/english.py` segnala i testi dimenticati. Per date e ordinamenti usa `LC`, per i decimali `dec`. Un testo salvato o confrontato con dati salvati non deve dipendere dalla lingua.
5. Aggiungi un test che riproduca il caso utente. Per nuove risorse locali indispensabili offline aggiorna `CORE` in `../sw.js` e verifica il caricamento senza rete.

6. Le librerie dei formati stanno in `../vendor/` e si rigenerano da `../tools/vendorfmt/` e `../tools/vendor3d/`, tranne occt-import-js, copiato da npm. Lavorano nei worker creati da `inWorker` (`media/raw.js`), tranne marked e three, che girano nella pagina. Per un nuovo formato aggiorna le estensioni in `folders/model.js`, `ON_DEMAND` in `../sw.js` e `../tests/formats.py`.

## Regole per i dati

- Mantieni lettura, verifica della versione e scritture correlate nella stessa transazione IndexedDB. Usa gli helper di `core/storage.js` e aggiorna le mappe in memoria dopo la conferma della transazione.
- Considera separatamente allegati cestinati insieme alla nota e allegati rimossi in altri momenti. Prova ripristino, cancellazione e scadenza.
- Per le cartelle usa `fPut` con la versione iniziale durante le modifiche. Il controllo limita le sovrascritture tra schede, ma localStorage non offre transazioni tra finestre.
- Per ogni nuovo campo persistente controlla importazione delle vecchie copie, esportazione, ripristino incrementale e verifica d'integrità. La Cassaforte ha un proprio database e un formato di copia dedicato.

## Prima della pubblicazione

Aggiorna insieme `VERSION` in `core/startup.js` e la cache `C` in `../sw.js`. Dalla radice del progetto esegui i comandi seguenti con Python, Node.js, Playwright, Chromium, PyMuPDF e Pillow installati.

```sh
python3 tools/build.py
python3 tools/build.py --check
for test in tests/*.py; do python3 "$test" || exit 1; done
for test in tests/*.js; do node "$test" || exit 1; done
git diff --check
```

Le librerie prese da jsDelivr si verificano con l'impronta SHA-384: se ne cambi la versione aggiorna l'impronta in `media/indexing.js`, `media/rich.js` o nella tabella `SRI` di `../sw.js`.

I test `robustness.py` e `safeguards.py` raccolgono i difetti corretti dalla v167 e dalla v174, che toccano più aree. Senza browser girano `archive-space`, `core_events`, `hotfix`, `media_events`, `note_share`, `sw_network` e `zipstream`; `storage_recovery` prova gli errori delle transazioni. Il test `structure.py` controlla anche la sintassi dei singoli file e degli script assemblati, gli ID HTML statici e la presenza delle risorse offline. Includi nel commit i sorgenti e la pagina generata. GitHub Pages serve direttamente i file alla radice.
