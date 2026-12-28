# Archivio

App personale per foto, video e documenti, con note su file e cartelle. In Safari su iPhone apri il sito, tocca Condividi e scegli **Aggiungi alla schermata Home**.

- Preferiti, cartelle, allegati e cestino con conservazione per 30 giorni.
- Il pulsante **+** apre subito il selettore di sistema, senza pannello intermedio (dalla v124): nella Home e in File quello di iOS con Libreria foto, Fotocamera e File; in Media foto e video. Dalla v157 in File si può scegliere qualsiasi tipo di file: prima iOS poteva lasciare in grigio STEP, 3MF e altri formati. In Cartelle crea una cartella. Con una tastiera puoi ancora incollare con ⌘V nell’archivio: le foto diventano foto, testi e link diventano un file di testo.
- Ricerca per nome, testo e hashtag. L’indice dei PDF e dei file di testo arriva a 60.000 caratteri. Nelle foto il riconoscimento del testo è facoltativo.
- I dati sono salvati sul dispositivo in IndexedDB. Le preferenze, le cartelle e l’eventuale configurazione Telegram sono in localStorage. Cancellare i dati del sito può eliminare l’archivio.
- Per l’uso offline apri prima il sito online. Dalla v197 l’app si apre subito dalla copia locale, senza aspettare la rete, e si aggiorna in background. Dopo l’installazione del service worker puoi esportare, verificare e importare ZIP anche senza rete. JSZip 3.10.1 è incluso in vendor con licenza MIT. PDF.js è incluso; exifr, Tesseract, il convertitore STEP e i lettori dei formati meno comuni richiedono la rete al primo uso.

## Copie e ripristino

In **Impostazioni → Backup** prepara e poi salva un file ZIP **non cifrato**. Se modifichi l’archivio prima del salvataggio, rigenera la copia. Gli elementi nel cestino sono esclusi. Dalla versione 97 **Ultimo backup** si aggiorna quando tocchi Scarica o completi Condividi con una copia completa; una copia parziale o un menu annullato non contano.

Se colleghi Telegram, il dispositivo invia automaticamente copie cifrate alla chat confermata. Conserva la password separatamente. Per ripristinare, seleziona tutte le parti dell’ultima copia completa e le successive copie incrementali. I frammenti incompleti dei file grandi vengono conservati per 24 ore. Verifica che i file si aprano su un archivio di prova prima di rimuovere vecchie copie.

Dalla versione 138 l’importazione legge a blocchi gli ZIP creati dall’app: anche le copie oltre 2 GB si possono ripristinare. Prima di scrivere controlla l’integrità di ogni file, quindi una copia grande richiede più tempo.

Dalla versione 139 ZIP e copie Telegram contengono anche le preferenze: Aspetto, Home, funzioni facoltative, ordinamenti e rilevamento del testo. Su un dispositivo mai personalizzato si applicano da sole; altrimenti, se sono diverse, l’app chiede prima di sostituirle. Restano fuori il collegamento Telegram, la sua password e la Cassaforte. Un cambio di sole preferenze non fa partire l’invio automatico su Telegram: viaggia con il successivo, oppure con **Invia ora**.

## Sviluppo

I sorgenti sono divisi in [15 aree funzionali](src/README.md). Modifica i file in `src/`, poi esegui `python3 tools/build.py` per rigenerare `index.html`. Il comando `python3 tools/build.py --check` verifica che la pagina pubblicata corrisponda ai sorgenti e che la versione coincida con la cache di `sw.js`.

## Verifiche locali

Esegui `python tests/regression.py` con Playwright per Python e Chromium installati; per tutte le prove servono anche Node.js, PyMuPDF e Pillow. Per un Chromium di sistema imposta `CHROMIUM_PATH`. Le prove usano solo dati temporanei e intercettano tutte le richieste di rete.

## Password, lettore e selezione più chiari dalla v229

- **Password di un backup sbagliata**: la finestra resta aperta, il campo trema e il messaggio diventa rosso. Prima si chiudeva e si riapriva. Dopo tre errori il file viene saltato, come prima.
- **Riproduci e Pausa**: le due icone si scambiano sfumando, invece che di scatto.
- **Elementi scelti**: nel numero della selezione girano solo le cifre cambiate, come nella Home.
- Con i movimenti ridotti cambia solo lo stato.

Le prove sono in `tests/interrupted.py`, `tests/player.py` e `tests/motion.py`.

## File in caricamento senza riquadro nero dalla v228

Mentre un file si carica, la sua riga ha lo stesso aspetto delle altre: sta sullo sfondo della pagina, con l’anello di avanzamento al posto della miniatura. Foto e allegati delle note usano il velo chiaro dei riquadri vicini. Prima erano blocchi neri squadrati.

## Pannello delle cartelle satinato dalla v227

**Nuova cartella**, **Modifica** e **Sposta in cartella** hanno lo stesso fondo satinato dei fogli e dei menu: lasciano intravedere, sfocato, ciò che sta dietro. Prima il fondo era pieno.

## Stile dei numeri nel lettore audio e negli allegati dalla v226

Lo stile scelto in **Impostazioni → Aspetto → Numeri** vale anche per il tempo grande del lettore audio e per le sigle degli allegati nelle note (PDF, ZIP…). Prima restavano a puntini, tranne le sigle con Pixel. Con **Punctum** i due punti del tempo sono tondi e le sigle restano a puntini, più leggibili in piccolo.

## Numeri Punctum dalla v225

In **Impostazioni → Aspetto** gli stili dei numeri sono sette: si aggiunge **Punctum**, cifre fini a punti tondi con lo zero squadrato e barrato. Il font (licenza OFL, in `fonts/`) è ridotto ai caratteri essenziali e salvato per l’uso offline. Lo stile già scelto non cambia.

## Pallini al posto delle luci dalla v223

- **Modelli 3D**: durante l’apertura gira una sfera di pallini, che poi volano a formare il modello. Un tocco salta l’animazione. L’attesa usa solo trasformazioni CSS, che possono continuare anche mentre la lettura del modello occupa il processore.
- **Importazione, estrazione degli ZIP e ripristino**: la pillola mostra la percentuale che scorre. Se tutto va bene si chiude in un cerchio con la spunta e si riapre con il risultato.
- **Backup, Telegram e lettura del testo nelle foto**: l’icona diventa di pallini mentre l’app lavora e alla fine mostra la spunta. Telegram mostra anche la percentuale, al posto della linea lungo il bordo.
- **Ricerca**: nel campo c’è una lente di pallini, che si scompone mentre scrivi e si ricompone quando ti fermi.
- Il bagliore colorato resta soltanto nel lettore audio. Con i **Movimenti** ridotti i pallini restano fermi.

Il codice è in `src/ui/dots.js`, `src/ui/dots.css` e `src/ui/feedback.js`, le prove in `tests/model3d.py`, `tests/appearance.py` e `tests/motion.py`.

## Tipo di file nel testo dalla v222

- Il tipo non copre più la miniatura. In **Riprendi** è scritto sotto il nome, negli elenchi apre la riga dei dettagli: «Blender · 94 KB» al posto di «File · 94 KB».
- I programmi più comuni hanno il loro nome (Word, Excel, PowerPoint, Pages, Numbers, Keynote, Blender, SolidWorks, Fusion); per gli altri si legge l’estensione.
- Solo gli allegati delle note, dove il nome non si vede, tengono l’estensione in una piccola capsula scura.
- Le estensioni non sono più tagliate a quattro lettere (BLEN, SLDP).

Il codice è in `src/library/rows.js`, le prove in `tests/paper.py`.

## Gesti e movimenti più fluidi dalla v221

- **Swipe veloci tra le foto**: ogni swipe conta, anche se parte mentre la foto prima sta ancora arrivando. Prima sfogliando in fretta se ne perdeva circa la metà.
- **Pannelli ripresi al volo**: un pannello lasciato e ripreso mentre torna a posto segue subito il dito. Due ritorni molto ravvicinati non chiudono più anche la schermata dietro.
- **Archivia ed Elimina dalla riga**: il posto della riga si chiude insieme alle altre che salgono, senza ricalcolare la pagina a ogni fotogramma, e l’elenco è di nuovo pronto prima.
- **Riordino**: la riga lasciata scivola al suo posto invece di scattare.
- **Sezioni con molte foto**: le miniature lontane si preparano dopo l’animazione d’ingresso.
- **Backup pronto**: la miniatura di un documento, di un PDF o di un modello 3D creata in background non fa più risultare da rifare una copia già preparata, e per questo motivo un invio su Telegram non finisce più con modifiche ancora da inviare.

Il codice è in `src/ui/navigation.js`, `src/ui/flow.js`, `src/media/gestures.js` e `src/library/swipe.js`, le prove in `tests/gestures.py` e in `check_backup_stays_fresh` di `tests/overlaps.py`.

## Anteprima dei file Blender dalla v220

- I file **.blend** mostrano la piccola immagine che Blender salva nel file, nel visore e come miniatura. Valgono i file di ogni versione, anche compressi. Per quelli compressi con Blender 3.0 o successivo un lettore di pochi KB si scarica al primo uso.
- Il modello non si apre in 3D: forme e materiali finiti li calcola solo Blender. Per vederli esporta in **GLB** (File → Esporta → glTF 2.0).
- Se il file è stato salvato senza anteprima, l’app lo dice.

Il codice è in `src/media/documents.js`, le prove in `check_blender` di `tests/formats.py`.

## Materiali dei modelli 3D dalla v219

- Gli **OBJ** si vedono con colori, immagini, trasparenze e rilievi del loro file **MTL**. Anche **GLTF**, **FBX** e **DAE** usano le immagini tenute in file a parte.
- I file si cercano per nome accanto al modello: nella stessa cartella dell’archivio o nella stessa nota. Aggiungili insieme, oppure anche dopo: alla prima apertura la miniatura si aggiorna.
- Uno **ZIP** che contiene modelli mostra **Apri il modello 3D**: si apre con i suoi materiali senza estrarre nulla. **Contenuto dello ZIP** torna all’elenco. RAR e 7z vanno prima estratti.
- Se manca qualcosa il modello si apre lo stesso e in alto si legge quale file manca. Un’immagine assente non lascia più la superficie nera.
- I **GLB con compressione Draco** si aprono. Il decodificatore, circa 250 KB, si scarica al primo uso e poi funziona senza rete.
- I DAE senza normali non appaiono più neri.

Restano fuori le texture KTX2 e DDS e i colori dipinti negli slicer dentro i 3MF. Il codice è in `src/media/model3d.js`, le prove in `check_materials` di `tests/model3d.py`.

## Impostazioni in un pannello solo dalla v218

- **Personalizzazione**, **Schermata Home**, **Backup** e **Spazio e controlli** si aprono nello stesso pannello delle Impostazioni, che resta fermo e della stessa altezza: cambia solo il contenuto. Prima ogni pagina era un pannello a sé, più alto o più basso.
- La freccia ‹ e lo swipe di lato tornano alle Impostazioni. Trascinando il pannello verso il basso si chiude tutto, come toccando fuori.

La prova è `check_still_panel` in `tests/settings.py`.

## Impostazioni dopo Modifica Home dalla v217

- Dopo aver chiuso **Modifica Home** dalla Home, le **Impostazioni** si aprivano ma restavano invisibili fino al riavvio dell’app (dalla v214). Ora si vedono sempre. La prova è in `tests/settings.py`.

## Miniature dei documenti dalla v216

- **Word, OpenDocument, RTF, Excel, CSV e testi** hanno una miniatura con l’inizio del file: titoli, testo, tabelle e immagini, oppure le prime righe e colonne. È un’anteprima semplificata, non la pagina esatta.
- ZIP, audio e file vuoti, danneggiati, con password o troppo grandi restano con l’etichetta.
- Le miniature nascono sul dispositivo, una alla volta e solo quando non stai usando l’app: anche quelle dei file già in archivio compaiono poco alla volta. Un file che non riesce non si riprova a ogni apertura.

Il codice è in `src/media/paper.js`, le prove in `tests/paper.py`.

## Colore unico e sfondo più mosso dalla v215

- In **Personalizzazione**, creando o modificando una combinazione, **Tutto** mette davvero lo stesso colore in alto, al centro e in basso. Prima sopra e sotto metteva due tinte vicine e lo sfondo risultava di più colori. Le combinazioni già salvate restano com’erano: per averle di un colore solo si scelgono **Modifica**, **Tutto** e il colore.
- Lo **Sfondo animato** si muove un po’ di più e un po’ più in fretta.

Le prove sono in `tests/appearance.py` e `tests/customization.js`.

## Modifica Home e Cassaforte dalla v214

- In fondo alla Home c'è **Modifica Home**: apre la pagina Schermata Home senza passare dalle Impostazioni e, chiudendola, si torna allo stesso punto. Non compare al primo avvio, in selezione e nelle altre pagine. La voce nelle Impostazioni resta.
- La **Cassaforte** è una riga sola nelle Impostazioni e si apre con un tocco, senza interruttore. Chi l'aveva creata e poi spenta la ritrova intatta.
- In Backup l'avviso che la Cassaforte non è inclusa compare solo se ne esiste una.

Le prove sono in `tests/settings.py` e `tests/vault.py`.

## Gesti e ricerca più precisi dalla v213

- **Home**: un secondo dito mentre si trascinano i numeri non li lascia più a metà.
- **Ricerca**: il filtro Cartella trova anche gli allegati delle note che stanno in quella cartella, cartelle Smart comprese.
- **Impostazioni** e le loro pagine, riaperte subito dopo averle chiuse con lo swipe, compaiono con la loro animazione e non di scatto.
- Nel menu della selezione le frecce della tastiera saltano le voci nascoste.

Le prove sono in `tests/overlaps.py`.

## Copie più sicure ed elenchi più veloci dalla v212

- **Ripristino**: se lo spazio finisce a metà di uno ZIP, cartelle, regole e note delle cartelle restano. Prima andavano perse.
- **Telegram**: un file eliminato dopo un invio interrotto non ricompare più dal ripristino, e non dà più un falso avviso di file mancante. Il formato delle copie non cambia.
- **Sicurezza**: audio e video si leggono solo dal dispositivo. Una playlist con il nome di un video non può più contattare un server.
- **Galleria**: cambiando le colonne con due dita la foto guardata resta ferma; prima poteva spostarsi fino a una riga.
- **Elenchi grandi**: con migliaia di elementi Tutto e Media si aprono e scorrono molto meglio, con lo stesso aspetto.
- Corretti anche l'avviso di spazio finito durante l'estrazione di uno ZIP, un modello 3D che falliva in ritardo e la rinomina durante lo scorrimento nel visore.

Le prove sono in `tests/interrupted.py`, `tests/late_media.py`, `tests/biglist.py` e `tests/gallery.py`.

## Selezione e schermate più coerenti dalla v211

- **Sposta in cartella** è nella barra di selezione, dai 375 px in su; sugli schermi più stretti resta nel menu «…». Sotto i 430 px il conteggio mostra solo il numero, VoiceOver legge ancora il testo intero.
- **Backup** avverte che la Cassaforte non è inclusa nella copia, quando è attiva. La sua copia si esporta dalla Cassaforte.
- **Archiviati** compare in Cartelle solo se c'è qualcosa. In Spazio e controlli le righe a 0 B non si vedono.
- I pulsanti principali hanno lo stesso colore ovunque. Le cartelle con regole si chiamano sempre **cartelle Smart**.
- Con il tema Chiaro i pannelli aperti sopra il visore non sono più grigi. A 320 px non escono più testi dai pulsanti.

Le prove sono in `tests/library_actions.py`, `tests/flow.py` e `tests/trash.py`.

## Interfaccia più semplice dalla v210

- **Icone**: anche i simboli rimasti fuori (stella e × dei filtri, frecce dell’ordinamento, maniglie, strumenti delle note) sono di Hugeicons. Date e dimensioni, Estrai e Apri la Cassaforte hanno un’icona propria.
- **Pannelli**: Collegamenti, Allega, Posizione, Metti in cartella e quelli delle note hanno il titolo al centro e la × a destra, come le altre pagine. I controlli bassi si toccano su un’area più alta, senza cambiare aspetto.
- **Testi**: tolte le spiegazioni ovvie e accorciate le altre. Restano gli avvisi su password, copie e dati che si possono perdere.
- **Testo nelle foto** si legge sempre, senza interruttore: la vecchia scelta si ignora, anche nei backup. Avanzamento e nuovo tentativo sono in **Spazio e controlli**. Una foto che non si legge, o che chiude l’app durante la lettura, si prova tre volte (`ocrTry`); poi solo toccando la riga.
- La pagina **Documenti riconosciuti** non c’è più. Le categorie restano nei filtri della ricerca e nelle cartelle suggerite.

Le prove sono in `tests/media.py`, `tests/recognition.py`, `tests/settings.py` e `tests/backup_roundtrip.py`.

## Nuove combinazioni dalla v209

- In **Personalizzazione** l’elenco delle combinazioni finisce sempre con **Nuova**, anche quando ne usi una tua. **Modifica** compare accanto al titolo solo per le tue.
- I colori si scelgono in un posto solo, creando o modificando una combinazione: con **Tutto** un colore fa lo sfondo intero, con **In alto**, **Al centro** e **In basso** cambi una zona. La striscia **Il tuo colore** non c’è più: ripeteva la stessa scelta.
- Una combinazione nuova parte da un colore non ancora usato, si può salvare subito e il nome è facoltativo. **Annulla** e Indietro rimettono lo sfondo di prima. Gli stessi colori non si salvano due volte.
- Le combinazioni salvate restano. Un colore usato con la v208 senza salvarlo entra tra le tue quando apri la pagina.
- Tornando da **Modifica** con lo swipe si muove solo il contenuto del foglio: prima usciva il foglio intero e per un attimo si vedeva la Home.

Le prove sono in `tests/settings.py`, `tests/appearance.py` e `tests/customization.js`.

## Personalizzazione dalla v208

- **Colore e numeri** ora si chiama **Personalizzazione**.
- **Il tuo colore** (fino alla v208): tocca uno dei sei cerchi, o l’ultimo per un colore qualsiasi, e lo sfondo è fatto; le due tinte vicine le sceglie l’app. Resta senza doverlo salvare. **Salva** lo tiene tra le combinazioni, e **Modifica** permette di rifinirlo con un nome e una tinta per zona. Prima servivano nome, tre zone e conferma.
- Le icone sono quelle di [Hugeicons](https://hugeicons.com), serie gratuita con licenza MIT, comprese quelle del lettore e della Cassaforte. Le etichette dei tipi di file restano quelle di prima.
- Modificando una combinazione il foglio resta alto com’era: lo spazio in più va all’anteprima, con Annulla e Salva in fondo.

Le prove sono in `tests/settings.py`, `tests/appearance.py` e `tests/customization.js`.

### Creare una cartella

- C’è un’icona dedicata: in Home accanto all’ingranaggio, nella pagina Cartelle in alto a destra. Dalla Home la cartella appena creata si apre, in Cartelle si resta nell’elenco. Non compare dentro una cartella, nelle altre pagine, durante una selezione e in Home al primo avvio.
- Il **+** aggiunge sempre e solo foto e file, anche in Cartelle, e lì si può anche incollare. Tenerlo premuto non fa più nulla.
- **Nuova cartella**, **Modifica** e **Sposta in cartella** hanno l’aspetto dei fogli delle Impostazioni: × a sinistra, **Crea** o **Salva** a destra. Il pannello resta in alto, dove la tastiera non lo copre. Il colore scelto si vede sull’icona accanto al nome.
- I colori sono sei, più uno qualsiasi. Le cartelle esistenti tengono il loro. Una versione precedente dell’app mostra verde acqua una cartella con un colore fuori dalla tavolozza.
- Le regole di una cartella Smart sono righe come quelle delle Impostazioni.

Le prove sono in `tests/folders.py` e `tests/sort.py`.

## Note dei file scritte sul posto dalla v207

- La nota di un file o di una cartella si scrive in una **capsula sopra la tastiera**, senza riquadri né contorni: il file resta visibile e la capsula cresce con il testo. Prima era una finestra in alto con un campo dentro.
- Sopra la tastiera ci sono **Elenco**, che mette un punto alle righe (Invio continua, su un punto vuoto lo chiude), e **Testo del file**, se il file ne ha. Sono caratteri normali: la nota resta testo semplice.
- Toccando una nota già scritta si apre intera, **in lettura** e senza tastiera; toccando il testo si modifica. La matita apre subito la scrittura.
- Nel visore la nota mostra fino a quattro righe intere: prima l’ultima poteva essere tagliata a metà.

Salvataggio, Annulla e dati non cambiano. Le prove sono in `tests/memo.py`.

## Fogli delle Impostazioni ai bordi dalla v205

- Un foglio che riempie lo schermo (Impostazioni, Schermata Home, Backup con Telegram aperto) arriva ai lati e al fondo, con tondi solo gli angoli in alto: prima restava una striscia sottile in cui spuntavano pezzi della Home.
- I fogli più bassi restano staccati dai bordi. Su iPad e computer tutti restano staccati.
- **Colore e numeri** è una pagina sola, con un’unica anteprima, alta quanto il suo contenuto. Prima erano due pagine, vuote per metà.
- **Spazio e controlli** e **Documenti riconosciuti** erano finestre al centro con la X: ora sono pagine come le altre, con la freccia Indietro e gli stessi gesti (di lato per tornare, verso il basso per chiudere). Aprendole non compare più il cerchio blu attorno al pulsante.

Le prove sono in `tests/settings.py` e `tests/customization.js`.

## Impostazioni in una pagina sola dalla v204

- Le **Impostazioni** sono una pagina sola divisa per argomento: Aspetto, Generali, Ricerca, Archivio e Privacy. Ogni voce mostra il valore attuale e le scelte brevi si cambiano lì, senza entrare in un’altra pagina. Le categorie Archivio, Strumenti e Info e accessibilità non ci sono più.
- **Tema** è Glass (lo sfondo satinato di sempre), Chiaro o Scuro (nero pieno). Con Chiaro le combinazioni diventano pastello; il visore resta nero, perché foto e video si guardano così. **Movimenti** è un interruttore: finché non lo tocchi segue il dispositivo.
- **Colore** ha sei combinazioni pronte: Grafite, Rossi, Oceano, Tramonto, Bosco e Viola. Con **Crea** ne componi una tua, con un nome e una tinta per zona tra sei colori di base o uno qualsiasi; poi si può modificare o eliminare. Chi aveva scelto le tinte zona per zona le ritrova come **La mia 1**, dopo quelle pronte.
- **Lingua**: italiano o inglese. Con Auto l’app è in italiano sui telefoni in italiano e in inglese su tutti gli altri; in alternativa la scegli tu. Cambiano anche date, ordine alfabetico, decimali e i nomi delle cartelle dentro lo ZIP. Nomi, note e cartelle già creati restano come sono. La lingua vale per il dispositivo: non viaggia nei backup. La lettura del testo nelle foto e le categorie dei documenti restano pensate per testi in italiano.
- **Galleria**: le colonne si cambiano con due dita, da 2 a 6; la foto in mezzo resta al suo posto. Al computer con il pinch sul trackpad, Ctrl e la rotella, oppure con i tasti + e −.
- **Spazio e controlli** è in ordine: contenuti, Libera spazio, Controlli e file più grandi. Backup, Documenti riconosciuti e Cassaforte hanno la stessa testata delle altre pagine.
- Non si scelgono più: intensità delle tinte, colonne, angoli delle foto (sempre tondi), sfocatura ai bordi e quanti elementi mostrare in Home (12 media, 8 negli altri elenchi).

Le prove sono in `tests/settings.py`, `tests/appearance.py`, `tests/customization.js`, `tests/theme.py` (contrasto di ogni testo con il tema chiaro), `tests/english.py` (ogni testo tradotto) e `tests/gallery.py`.

## Numero delle sezioni animato dalla v203

- Anche nel numero grande in cima a una sezione o a una cartella girano solo le cifre cambiate, come nella Home. Passando a un’altra sezione il numero compare intero.

Le prove sono in `tests/motion.py`.

## Stella e numeri animati dalla v202

- Toccando la **stella** nel visore o in una nota il giallo la riempie dal centro, con un anello e otto scintille. Togliendola il colore si svuota verso il centro. L’effetto parte solo dopo il salvataggio e non passando a un altro file.
- Quando un **numero della Home** cambia girano solo le cifre diverse, verso l’alto se aumenta e verso il basso se diminuisce. Prima sfocava tutto il numero.
- Con i movimenti ridotti cambia solo lo stato. I movimenti sono adattati da beUI, con licenza MIT (`vendor/beui.LICENSE.txt`).

Le prove sono in `tests/motion.py`.

## Testata senza fascia dalla v201

- Con lo sfondo colorato, dietro **Archivio** si vedeva una fascia più accesa con un bordo sotto, che spariva quando i numeri si stringevano. Era il velo sfocato della testata: ora non ravviva più i colori e compare solo quando i contenuti le passano sotto. Anche quello della barra in basso non ravviva più i colori.

Le prove sono in `tests/schedario.py`.

## Sfondo colorato per intero dalla v200

- Con una tinta anche la base dello sfondo prende una sua versione scura, sfumata da una zona all’altra. Prima sotto le tinte restava un grigio fisso, visibile soprattutto a sinistra e con lo sfondo animato. Lo seguono i veli dietro testata e barra in basso.
- La base ha una luminosità fissa, perché il testo resti leggibile: con tinte chiare come giallo e arancio tende al marrone. Nero, Grigio, Grigio scuro, Argento e Nessuno restano com’erano, e così lo sfondo iniziale.
- In **Aspetto → Sfondo** ci sono cinque **Combinazioni** pronte (Rossi, Oceano, Tramonto, Bosco e Viola), le tinte sono cerchi senza nome sotto, con il nome di quella scelta in fondo, e la scelta attiva è bianca. I neutri sono in fondo alla tavolozza.

Le prove sono in `tests/appearance.py`.

## Totale dello spazio coerente dalla v199

- In **Impostazioni → Archivio** il **Totale stimato** non è più minore dei contenuti. Se il browser dà una stima più bassa, o non la dà, il totale vale quanto i contenuti e una nota lo spiega; la riga degli altri dati compare solo quando si può calcolare.
- **Spazio e controlli** segnala la stima troppo bassa come non attendibile, invece di dirla vicina a quanto misurato.

Le prove sono in `tests/archive-space.js` e `tests/settings.py`.

## Elenchi della Home che si chiudono dalla v198

- Toccando il titolo di **Riprendi**, **Media recenti** o **Aggiunti di recente** l’elenco si chiude e resta solo il titolo, con la freccia di lato; un altro tocco lo riapre. **Tutto** continua ad aprire la sezione completa.
- La scelta resta tra un’apertura e l’altra ed è compresa nelle preferenze dei backup.
- Gli elementi di un elenco chiuso non entrano in **Tutti** durante la selezione.

Le prove sono in `tests/home_state.py` e `tests/home_state.js`.

## Avvio più rapido dalla v197

- L’app si apre **dalla copia sul dispositivo** e non aspetta più la rete: prima, con una connessione lenta, potevano passare fino a 4 secondi.
- Quando esce una **versione nuova** si vede per un momento quella precedente, poi l’app si ricarica da sola. Se stai usando una nota, un file, la ricerca o le Impostazioni aspetta che tu abbia finito.

Le prove sono in `tests/sw_network.js` e `tests/offline.py`.

## Selezione più fluida dalla v186

- **Tenendo premuto** l’elemento si stringe una volta sola, senza rimbalzi: foto e cartelle restano un po’ più piccole finché sono scelte, le righe cambiano solo colore e il nome non si sposta.
- **Uscendo** dalla selezione i cerchietti sfumano e le foto tornano grandi, invece di sparire di colpo. Le due barre in basso si danno il cambio in dissolvenza.
- Negli elenchi con **nomi su due righe** le altre righe non saltano più quando l’elenco si aggiorna.

## Senza guida né tour dalla v193

La guida **Come funziona** e il **Tour dell’app** sono stati tolti dalle Impostazioni. Se un tour era rimasto interrotto, l’app elimina i suoi dati di prova all’apertura; l’archivio non cambia.

## Cartelle suggerite dalla v184

- L’avviso dopo un caricamento non cambia. Toccando **Metti in cartella**, se l’app ha un’idea il pannello mostra ogni file con la cartella suggerita e il motivo; **Sposta** li sistema insieme e per 5 secondi resta **Annulla**. Senza suggerimenti il pannello è quello di prima, che si raggiunge anche con **Scelgo a mano**.
- Toccando la cartella accanto a un file la si cambia, o si lascia il file fuori. Niente si sposta senza conferma.
- I suggerimenti vengono, nell’ordine, dai file simili già sistemati, dal nome di una cartella presente nel nome del file, dalla categoria del documento e, per le foto, da quelle scattate nelle stesse ore. Sistemando i file l’app ha più esempi: una correzione vale anche per i file simili successivi.
- Se manca la cartella adatta ne propone una nuova, segnata con **+**: nasce solo alla conferma e Annulla la toglie.
- Tutto avviene sul dispositivo, con il testo già letto. L’app non riconosce che cosa c’è in una foto senza scritte; il testo delle foto si legge dopo il caricamento, e se arriva a pannello aperto la riga si completa.

Le prove sono in `tests/suggest.py`.

## Preferiti al posto di Note dalla v183

- **Riquadri della Home**: Media, File, Cartelle e Preferiti. Il riquadro Preferiti ha preso il posto di Note e si ordina o si nasconde come gli altri; la sezione Preferiti sotto i riquadri non c’è più.
- **Niente più note autonome nuove**: le note si scrivono su un file o su una cartella. Quelle già salvate restano, si aprono e si modificano da Tutto l’archivio, dalle cartelle, dai Preferiti e dalla ricerca, ed entrano nei backup.
- **Strumenti di scrittura**, il filtro Note della ricerca e il tipo Note delle cartelle Smart compaiono solo se nell’archivio c’è ancora una nota autonoma.
- Un testo o un link incollato con la tastiera nell’archivio diventa un file di testo.

## Home, smistamento e archiviati dalla v180

- **Una riga di numeri**: a riposo la Home mostra Media, File, Cartelle e Preferiti su una riga sola. Scorrendo si stringe accanto ai nomi; tirandola giù, o toccando la maniglia, si apre la griglia con i dettagli e Tutto l’archivio.
- **Numero grande nelle sezioni**: sta sotto il titolo e, scorrendo, si rimpicciolisce fino ad affiancarlo.
- **Riprendi** è attivo dall’inizio. Foto, file e note nuove stanno in un solo elenco, **Aggiunti di recente**; riattivando **Media recenti** le foto tornano nella loro fila. Chi aveva già cambiato le sezioni tiene le proprie; chi aveva quelle iniziali passa alle nuove.
- **Smistamento**: dopo un caricamento l’avviso offre **Metti in cartella**. Toccando subito una cartella vanno lì tutti i file; scegliendone prima alcuni si spostano solo quelli e gli altri aspettano la cartella successiva. In cima ci sono le cartelle usate da poco. Toccando il testo dell’avviso si vedono i file evidenziati, come prima.
- **+ tenuto premuto** (fino alla v207; dalla v208 c’è l’icona dedicata nella testata): Nuova cartella (fino alla v182 anche Nuova nota), da qualsiasi schermata. Il tocco semplice resta quello di prima. Dalla v181, mentre tieni premuto, un colore si allarga dal centro e, quando riempie il pulsante, si apre il menu.
- **Archiviati** è in fondo a **Cartelle** e in **Impostazioni → Archivio**, non più nella testata.
- **Avviso backup** sotto i numeri: compare dopo 7 giorni senza copie, si toglie con la × e torna dopo 3 giorni se serve ancora. Con Telegram collegato non compare, tranne quando gli invii non riescono e l’ultima copia ha almeno 2 giorni. Un controllo che non trova niente da inviare ora aggiorna la data dell’ultimo backup.
- **Note**: in lettura liste, grassetti e tabelle si vedono sempre; **Strumenti di scrittura** riguarda solo la barra per inserirli. Negli elenchi i simboli non compaiono.
- I **nomi lunghi** occupano due righe negli elenchi.

Le prove sono in `tests/sort.py` e `tests/schedario.py`.

## Refusi nei titoli dalla v179

- La correzione guarda **prima i titoli** di file, note e cartelle: anche con la parola non finita, la prima lettera sbagliata, parole di quattro lettere, parole attaccate come «ContrattoLavoro» o più refusi insieme.
- Se la parola scritta male compare solo dentro qualche testo, i risultati restano e sopra appare **Forse cercavi «…»** con i titoli simili.

## Correzioni dalla v178

- **Visore**: due swipe dal bordo uno dopo l’altro, o uno swipe mentre si chiude, non lasciano più il file successivo fuori schermo. Un pizzico mentre un file si apre non blocca più lo zoom e non fa perdere la pagina salvata di un PDF. Un terzo dito non fa saltare la foto. Una foto rovinata mostra «Anteprima non disponibile».
- **Aggiunta di file**: un file che non si legge, per esempio non ancora scaricato da iCloud, viene segnalato invece di entrare vuoto, e un errore su un file non ferma gli altri. Solo se manca spazio l’aggiunta si interrompe, e dice quanti file restano fuori.
- **Backup**: la copia pronta non scade più mentre l’app legge il testo di foto e documenti in background. Importando subito dopo **Svuota** gli elementi tornano. Un doppio tocco su **Ripristina** non conferma anche la domanda successiva.
- **Note**: toccare la stella e chiudere subito non mostra più «Nota cambiata altrove». Se la nota di un file non si può eliminare, il testo resta nel riquadro. Con il telefono in orizzontale gli allegati sono più bassi e il testo ha più spazio.
- **CSV**: virgolette mai chiuse, colonne in più dopo le prime righe, la riga `sep=` di Excel e i vecchi file per Mac si leggono bene; oltre 200 colonne l’app lo dice.
- **Animazioni**: chiudendo Impostazioni l’elenco non si legge più attraverso il pannello e la barra in basso ricompare sfumando. Aprire e chiudere subito Cerca o una nota non fa più un lampo. Lo sfondo animato si ferma anche dietro Impostazioni e finestre, tranne in Aspetto, e con molte foto **Tutti** risponde prima.
- **Selezione**: sugli schermi stretti i pulsanti restano nella barra; del conteggio si vede solo il numero.

## Ricerca dalla v177

- Le **cartelle** si trovano anche dal nome; prima contava solo la loro nota.
- Singolare e plurale si equivalgono: «bollette» trova «bolletta». Se non c’è nessun risultato l’app prova a correggere un **refuso** e lo dice: «Forse cercavi «bolletta»».
- Quando la parola sta dentro una nota, un PDF o una foto con testo, sotto al nome si legge il **punto in cui compare**, evidenziato.
- I risultati con la parola nel **titolo** vengono prima di quelli che la contengono solo nel testo; a parità, i più recenti.
- Se sono i filtri a nascondere i risultati, **Cerca senza filtri** li toglie e dice quanti ce ne sono.
- Le regole delle cartelle Smart non cambiano: cercano le parole esatte come prima.

## Annulla dopo ogni eliminazione dalla v172

- **Elimina per sempre**, su uno o più elementi del cestino, mostra per 5 secondi **Annulla** come **Svuota**. La cancellazione vera avviene allo scadere, quando ne parte un’altra, oppure subito se metti l’app in secondo piano.
- Dopo aver spostato elementi nel cestino o eliminato cartelle, **Annulla** resta per 4 secondi anche se tocchi altrove o scorri. Per toglierlo prima, spingi giù l’avviso.

## Correzioni ai formati dalla v171

- **Archivi**: un RAR o un TAR danneggiato, incompleto o diviso in più parti ora lo dice, prima e dopo l’estrazione, e i file rovinati non si salvano. Prima potevano sembrare estratti per intero. Si estraggono anche i collegamenti fisici dei TAR e i GZ in più parti.
- **Salva la copia** dal menu **…** conferma solo se il file è stato davvero aggiunto.
- **Stabilità**: un documento che blocca l’app non viene riletto a ogni apertura: dopo due tentativi si lascia stare. RAW, TIFF e PSD si leggono in background una volta sola e mai con un file aperto. I PSD si aprono a tratti, senza caricarli per intero; i disegni CAD arrivano a 30 MB.
- **Fogli**: le date brevi di Excel sono giorno/mese/anno; ODS e i file .xls esportati dalle banche come pagine o testo mantengono punti e virgole. Nei CSV la prima riga può essere un titolo.
- **Documenti**: numerazione dei DOCX come in Word, celle unite negli ODT, capitoli degli EPUB che mancavano, corpo completo e nomi degli allegati nelle email, avviso quando il file ha una password.
- **Video**: un errore a metà riproduzione non avvia più la conversione. Se il solo cambio di contenitore non basta resta **Converti**.
- Rinominando un file con un’altra estensione cambia subito il lettore. I TIFF rispettano l’orientamento.

## Nuovi formati dalla v169

- **Foto RAW**: CR2, CR3, CRW (Canon), NEF, NRW (Nikon), ARW, SR2, SRF (Sony), RAF (Fujifilm), ORF (Olympus), RW2 (Panasonic), RWL (Leica), PEF (Pentax), DNG, SRW (Samsung), X3F (Sigma), 3FR, FFF (Hasselblad), IIQ (Phase One), MRW, DCR, KDC, ERF, MEF, MOS. L’app mostra il JPEG che la fotocamera salva dentro il file, con dati di scatto, miniatura e orientamento; se manca o è piccolo sviluppa i dati del sensore con LibRaw, a metà risoluzione. Si aprono anche **TIFF** e **PSD**.
- **Documenti**: DOCX, ODT, RTF, EPUB, PPTX, ODP, EML, MSG e, solo per il testo, i vecchi DOC e PPT. L’impaginazione è semplificata: servono per leggere, non per stampare. Il testo entra nella ricerca, anche per i file già salvati. Gli allegati delle email si salvano in una cartella. Le immagini remote delle email non si caricano.
- **Fogli**: XLSX, XLS, XLSB, XLSM, ODS come tabelle, un foglio alla volta, fino a 20.000 righe. Anche **CSV** e **TSV** diventano tabelle e il **Markdown** è formattato.
- **Archivi**: TAR, GZ, TGZ, BZ2, XZ, RAR e 7Z fino a 300 MB si estraggono in una cartella, come gli ZIP. Quelli con password no.
- **Disegni e modelli**: DXF e DWG come disegno (solo spazio modello); PLY, FBX, DAE, GLTF, IGES e BREP nel visore 3D. Un GLTF che rimanda ad altri file va esportato come GLB (dalla v219 basta avere gli altri file accanto).
- **Firme P7M**: si vede il documento contenuto e dal menu **…** lo si può salvare. L’app **non verifica la firma**.
- **Solo anteprima**: Pages, Numbers, Keynote, SolidWorks e Fusion mostrano l’immagine che il programma ha salvato nel file, se c’è.
- **Video e audio**: se il browser non riproduce un MKV o un TS, l’app prova a cambiare solo il contenitore, senza perdita (fino a 600 MB). Per AVI, WMV, MPG e simili c’è **Converti** (fino a 300 MB): scarica circa 32 MB al primo uso, può richiedere diversi minuti e l’app deve restare aperta. Dal menu **…** si salva la copia MP4. L’originale non cambia.
- Ogni lettore si scarica al primo uso e poi funziona offline. Le licenze sono in `vendor/formati.LICENSE.txt`. FFmpeg (GPL) non è incluso: arriva da jsDelivr, con controllo dell’impronta.

## Lettore audio e video dalla v168

Video e audio hanno i comandi dell’app al posto di quelli del browser: riproduzione, salti di 10 secondi, velocità fino a 2×, muto e, per i video, schermo intero. Durante la riproduzione i comandi del video si nascondono da soli e tornano con un tocco. Gli audio fino a 6 minuti e 12 MB mostrano la forma d’onda, calcolata sul dispositivo; gli altri hanno una barra semplice. Le note vocali si riascoltano con lo stesso lettore prima di allegarle.

Con il lettore aperto la barra in basso diventa un pulsante **…** accanto alla X, con Preferiti, Condividi e le altre azioni. Nel cestino la barra resta in basso.

Dalla v170 su iPhone i video si aprono direttamente nel lettore di sistema: nel visore resta il pulsante di riproduzione e alla chiusura il video si ferma dov’era (dalla v171 senza i comandi di Safari in basso). Audio, note vocali e altri dispositivi mantengono il lettore dell’app.

## Correzioni dalla v167

- **Note**: tenere premuta una riga in un elenco lungo non blocca più l’app. Una nota nel cestino non si modifica dalle caselle. Se il salvataggio non riesce, **Riprova** aggiunge anche i file scelti e la registrazione vocale resta nel pannello.
- **Cartelle**: nella griglia ogni icona ha di nuovo il colore scelto per la cartella.
- **Ricerca**: l’apostrofo dritto e quello tipografico si equivalgono. Un allegato segue la posizione e la cartella della sua nota nei filtri Posizione e Senza cartella.
- **Visore**: ruotando il telefono PDF e testi restano dove stavi leggendo e le pagine tornano nitide.
- **File**: i testi in Windows-1252, come i CSV di Excel, si leggono correttamente. I disegni su fondo trasparente hanno una miniatura visibile. Le copie PDF ricevono la miniatura durante l’indicizzazione. Vale per i file aggiunti da ora: indice e miniature già salvati non cambiano.
- **Backup**: con molte note lo ZIP si prepara molto più in fretta. Una copia pronta da oltre 24 ore va rifatta. Condividi conta come backup anche se scegliere la cartella richiede più di 20 secondi. Telegram riparte se il browser ha chiuso la connessione ai dati.
- **Cassaforte**: annullare la scelta di un file non la chiude più.
- **Cestino**: sfiorare l’avviso dopo **Svuota** non accorcia più i 5 secondi di **Annulla**.

## Cestino e testata dalla v165

- **Svuota** nel cestino mostra per 5 secondi **Annulla**, che rimette tutto com’era. L’avviso resta anche se tocchi altrove o scorri; la cancellazione vera avviene allo scadere, oppure subito se metti l’app in secondo piano. Dalla v172 vale anche per **Elimina per sempre**.
- La sfocatura in alto finisce con la testata e non copre più la prima riga del contenuto.

## Accesso rapido, tolto dalla v164

La sezione facoltativa Accesso rapido della Home e il suo elenco nelle Impostazioni non ci sono più, perché ripetevano comandi già presenti: la penna crea una nota (fino alla v172), **+** aggiunge file, il riquadro Cartelle apre le cartelle e lì **+** ne crea una. Le cartelle e le altre impostazioni della Home non cambiano.

## Calendario e promemoria, tolti dalla v163

Calendario, promemoria, ricorrenze, date di scadenza suggerite, sezioni Promemoria e In scadenza della Home, filtro Promemoria e regola «Solo con promemoria attivi» delle cartelle Smart non ci sono più. Le note nate come promemoria restano note normali. Le date già salvate non vengono cancellate: restano nei dati e nei backup, ma l’app non le mostra e non le usa. Una cartella Smart che aveva solo quella regola conserva i collegamenti manuali.

## Impostazioni dalla v99

Dalla v204 le Impostazioni sono una pagina sola, con in cima la riga del **Backup**; sotto, le voci divise per argomento. La riga del backup è rossa, con il pulsante **Crea** (o **Salva**, se la copia è già pronta), quando manca una copia o l’ultima ha almeno 7 giorni; altrimenti è verde e senza pulsante. Toccandola si apre la pagina Backup. Indietro, Esc e lo scorrimento dal bordo sinistro chiudono la pagina aperta. Dalla v146 il pannello è alto quanto il contenuto e sta in basso, a portata di pollice.

- **Backup** raccoglie lo ZIP, l’importazione e Telegram, con la procedura di collegamento in tre passi. «Oggi», «ieri» e i giorni dell’ultimo backup e dell’ultimo invio a Telegram contano i giorni di calendario, non le ultime 24 ore.
- **Schermata Home** apre sezioni e riquadri: le maniglie per l’ordine compaiono solo dopo aver toccato **Riordina**.
- **Strumenti di scrittura** compare solo se nell’archivio c’è ancora una nota autonoma.

### Dettaglio spazio

In **Impostazioni → Spazio e controlli** il pulsante **Analizza lo spazio** mostra che cosa occupa spazio per questo sito: foto, file e note, l’app salvata per l’uso offline, le librerie scaricate (PDF, testo nelle foto, ZIP), la cassaforte, la copia di backup pronta, i residui di backup temporanei, le versioni precedenti e le preferenze. Elenca anche i dati di altre pagine pubblicate allo stesso indirizzo (per esempio altre app sullo stesso account GitHub Pages), che il browser conta insieme ad Archivio. In fondo confronta quanto misurato con la stima del browser e indica la parte non spiegata. **Libera i residui di Archivio** elimina residui di backup, versioni precedenti e librerie (si riscaricano quando servono); contenuti, cassaforte, copia di backup pronta e dati di altre pagine non vengono toccati. La voce «App e altri dati» si chiama ora **Altri dati del sito (stima)**. Dalla v106 le icone delle categorie della prima schermata delle Impostazioni sono solo simboli, senza riquadro colorato né animazione.

### Stile dei riquadri e indicatori

Dalla v151 lo sfondo dell’app non è più nero: è un vetro satinato, grigi molto sfumati. Dalla v154 le tinte iniziali sono nero in alto, grigio al centro e grigio scuro in basso, e la tavolozza comincia dai neutri (fino alla v199). In **Impostazioni → Personalizzazione** scegli una combinazione o un colore tuo, che puoi rifinire con una tinta per ciascuna di tre zone, in alto, al centro e in basso; le tinte sono smorzate perché il testo resti leggibile. Dalla v152 **Sfondo animato**, acceso all’inizio dalla v154, fa scivolare le tinte (dalla v153 in modo più evidente); resta fermo con il tema Scuro e con Movimenti spento. Dalla v167 una zona Nero è nera piena, senza il grigio di base sotto, e se nessuna zona ha un colore (solo Nero o Nessuno) tutto lo sfondo diventa nero; Nessuno accanto a un colore resta grigio. Il tema **Scuro** toglie tinte e sfumature e lascia la pagina nera piena. I colori delle singole sezioni non si scelgono più da lì: quelli già scelti restano, il ripristino riporta quelli iniziali. Nella Home numeri, icone e testo stanno liberi sulla pagina, senza schede, bianchi e fermi. Gli elenchi di file e note non hanno più un riquadro dietro: le righe stanno direttamente sullo sfondo. La scansione dei numeri e il suo Movimento non ci sono più. Il bagliore colorato si accende solo mentre l’app lavora: ricerca, backup, invio completo al bot, importazioni e testo nelle foto. Dalla v150 non ci sono più gli stili **Minimal**, **Neon** e **Bordi neon** (con Intensità, Spessore del contorno e Scansione morbida) né la disposizione **Fasce**: colori e numeri scelti restano, anche da una vecchia copia. Le note più vecchie qui sotto possono ancora nominarli.

Dalla v112 l’opzione **Percentuali nei riquadri** è stata tolta e i riquadri mostrano sempre la descrizione sotto il numero. Dalla v104 Tutto l’archivio non mostra più la percentuale «del limite»: l’unico limite reale è lo spazio libero del dispositivo. Dalla v102 non ci sono più righelli a linee né nei riquadri della Home né nel riquadro Backup delle Impostazioni, che mostra titolo e icona in alto, i giorni (o «Oggi») e lo stato sotto; dalla v103 i due riquadri sono più bassi.

## Schedario dalla v149

Dalla v189 dietro ai numeri non c’è più il velo grigio sfocato, che con le tinte dello sfondo si vedeva come una fascia: c’è lo stesso sfondo della pagina, e i contenuti ci sfumano dentro senza un confine.

Dalla v182 i numeri non inseguono più lo scorrimento: appena si scorre di qualche pixel si stringono con un'unica animazione breve, uguale piano o veloce, affidata al browser.

Dalla v181 i numeri si rimpiccioliscono in modo più graduale anche con uno scorrimento veloce, e il velo dietro si sposta senza cambiare altezza: la pagina non viene ricalcolata a ogni fotogramma.

Dalla v176 il velo dietro ai numeri compare in modo graduale mentre i riquadri si chiudono: lo sfondo non cambia più di colpo all’inizio dello scorrimento.

Dalla v153 i numeri inseguono lo scorrimento con un movimento continuo e senza ricalcolare la pagina: anche un gesto lento resta fluido.

Dalla v154 lo Schedario è l’unica disposizione della Home: **Classico** e la scheda **Stile** di Aspetto non ci sono più, e una vecchia scelta salvata viene ignorata. Dalla v151 nomi e numeri restano fermi sotto la testata e i contenuti sfumano sotto di loro, senza bordi. Foto, File, Note e Cartelle mostrano dalla v155 il nome in piccolo al posto dell’icona, con la descrizione vicino al numero. Un tocco apre sempre la sezione.

- Dalla v180 a riposo c’è una riga sola di numeri, che scorrendo si stringe con nome e numero affiancati. **Tutto l’archivio** e i dettagli si vedono con la griglia aperta.
- Tirando giù la pila, o toccando la maniglia, la griglia si apre anche a metà di un elenco lungo, senza spostarlo. Riprendendo a scorrere si richiudono. Lasciata a metà, la pila si completa da sola.
- Dalla v194, tornando a una Home già scorsa, i numeri sono subito stretti e lo sfondo dietro di loro è già al suo posto. Prima, per un attimo, le anteprime si vedevano sotto il titolo e i numeri; succedeva anche chiudendo un file, quando si aggiorna **Riprendi**.
- Dalla v194, con lo swipe indietro la sezione finisce di uscire mentre la schermata precedente entra, senza un vuoto in mezzo.
- Dalla v195 **Riprendi** si aggiorna mentre il file è ancora aperto: chiudendolo la fila è già in ordine e non si muove. Prima le schede scivolavano a file chiuso e la fila scorreva di lato per poi saltare indietro. Riprendi e Media recenti restano dove le avevi fatte scorrere quando la Home si aggiorna per altri motivi.
- Le sezioni messe prima dei riquadri scorrono via normalmente; quelle dopo ci passano sotto. Senza sezioni dopo i riquadri la pila resta ferma e aperta.

Il codice è in `src/home/schedario.js` e `schedario.css`, le prove in `tests/schedario.py`.

## Selezione dalla v158

Con uno o più elementi selezionati la barra in basso ha **Condividi** ed **Elimina**; **Preferiti** è nel menu ⋯, con Sposta in cartella e Archivia. Nel cestino la barra ha **Ripristina**, Condividi ed Elimina per sempre, senza menu.

Tenendo premuto un elemento questo si stringe, poi rimbalza quando viene selezionato e i cerchietti compaiono a cascata. Con i movimenti ridotti la selezione è immediata.

## Eliminare le cartelle dalla v160

In **Cartelle** tieni premuta una cartella per selezionarla, poi tocca le altre da aggiungere. Il cestino nella barra chiede cosa eliminare: **Solo la cartella** lascia gli elementi nell’archivio, **Cartella e contenuti** li sposta anche nel cestino, dove restano 30 giorni. La stessa scelta appare con la matita dentro la cartella → **Elimina cartella**. **Annulla** nel messaggio rimette a posto cartella e contenuti.

Gli elementi archiviati che appartenevano alla cartella restano negli Archiviati. Delle schede Smart si elimina solo la scheda: i suoi elementi stanno altrove.

## Cestino e avviso di backup dalla v155

- Il **Cestino** si apre anche dagli **Archiviati**, con la riga in alto. Indietro riporta da dove si era partiti: Archiviati o Impostazioni → Archivio.
- Le miniature mostrano i giorni rimasti, in rosso da 3 in giù. Foto, file e note aperti dal cestino hanno **Ripristina** ed **Elimina per sempre**; preferiti, cartelle, nuovo nome e modifica tornano dopo il ripristino.
- In basso ci sono **Cerca**, che dal cestino trova soltanto gli elementi eliminati, e dalla v158 **Svuota**, prima in alto.
- La conferma di eliminazione ha un fondo pieno.
- Negli elenchi un file senza anteprima è una paginetta con l’estensione, tinta per tipo (PDF rosso, fogli di calcolo verde, Word blu); una nota è un foglietto con le righe.
- In una nota aperta la data è allineata a sinistra con il testo, non più centrata nello spazio rimasto.
- Il bollino del backup in Tutto l’archivio non c’è più. Un puntino giallo sull’ingranaggio segnala un backup da fare o da salvare, con la stessa regola della riga **Backup** nelle Impostazioni.

## Angoli e contorni dalla v109

Il pannello della ricerca, quello della nota, i fogli delle Impostazioni e le finestre Stato dell’archivio e Documenti riconosciuti hanno angoli concentrici: il raggio esterno è il raggio del campo o del pulsante tondo vicino all’angolo più il margine (34 = 26 + 8 nella ricerca e nella nota, 39 = 23 + 16 nei fogli e nelle due finestre), così la distanza dal bordo resta uguale lungo tutta la curva. Questi contenitori non usano più la curva a superellisse, che non può essere concentrica con pulsanti e campi tondi; riquadri, gruppi e miniature la mantengono. Filtri e Applica stanno a 14 px dal bordo (20 + 14 = 34). Nella ricerca campo, X, Filtri e menu dei filtri hanno lo stesso contorno sottile dei pulsanti tondi, come già il testo della nota.

Dalla v110 lo stesso vale per il bollino di Tutto l’archivio (tolto nella v155; per esempio «Nessun backup») e per gli allegati della nota. Il bollino sta alla stessa distanza dall’alto e da destra, scelta perché resti uguale anche lungo l’angolo a superellisse del riquadro, con il titolo centrato accanto e lo stesso contorno sottile dei pulsanti (il bollino giallo di avviso resta giallo). Gli allegati hanno angoli da 26 px a 8 px dal bordo del pannello (26 + 8 = 34), come il testo della nota; anche la striscia che scorre ha quegli angoli, la X sta a 14 px dall’angolo dell’allegato (12 + 14 = 26) e, in modifica, l’estensione del file scende sopra il nome.

## Filtri di ricerca dalla v113

Sotto il campo di ricerca i filtri rapidi (tipo di file, Preferiti) sono sempre visibili e si applicano con un tocco; un secondo tocco li toglie. I filtri attivi compaiono in testa come chip con ×, che li rimuove da soli, e dalla v116 una piccola X in un cerchio, come i pulsanti tondi dell’app, in fondo alla riga, presente appena c’è un filtro attivo, li toglie tutti (prima era il chip Azzera). Il pannello Filtri contiene solo Cartella, Posizione, Categoria, Periodo e Dimensione: le scelte si applicano subito e il pulsante in basso mostra il conteggio (per esempio «Mostra 2 risultati»). Periodo e Dimensione offrono valori predefiniti; le date e i megabyte manuali compaiono solo con Personalizzato, anche nelle Cartelle Smart. Dalla v114 il Periodo comprende anche **Oggi**, nelle ricerche e nelle Cartelle Smart. Esc chiude prima il pannello dei filtri e poi la ricerca. Dalla v115 un filtro rapido toccato resta al suo posto nella riga e cambia solo colore.

## Icona dalla v128

Cartella frontale in bianco e nero, a forme piene; dalla v130 è chiara su fondo scuro. In `icon-src/` ci sono l’SVG completo e i tre livelli separati (sfondo, retro, tasca), utilizzabili in Icon Composer per un’eventuale app nativa. I PNG alla radice derivano da `icona.svg`. Se cambi l’icona, aumenta il parametro `?v=` nel manifest e in `src/index.template.html`.

## Numeri Outfit dalla v125

In **Impostazioni → Aspetto** gli stili dei numeri sono sei: si aggiunge **Outfit**, cifre tonde e pulite di spessore medio. Il font (licenza OFL, in `fonts/`) è ridotto ai caratteri essenziali e salvato per l’uso offline. Lo stile già scelto non cambia.

## Libero e Home dalla v136

- **Libero** è un quarto stile dei riquadri: nella Home niente schede, bordi o bagliori, solo numeri e testo in bianco e nero. Il riflesso argento nelle cifre è sempre attivo e si ferma con Movimento su Fermo. Cartelle, finestre e Impostazioni tengono il fondo pieno.
- I riquadri di **Classico** sono su due colonne in tutti gli stili: Foto, File, Note e Cartelle hanno la stessa forma. Con un numero dispari l’ultimo occupa tutta la riga.
- **Media recenti** è una fila che scorre di lato, con 12 foto se il numero è Automatico. Senza preferiti, al posto della sezione c’è una sola riga di suggerimento.
- L’ordine iniziale della Home è: Riquadri, Da smistare, Riprendi, Media recenti, Aggiunti di recente. Chi aveva già cambiato l’ordine tiene il proprio; le sezioni attive non cambiano.

## Predefiniti dalla v132

Un’installazione nuova, o **Ripristina tutte le impostazioni iniziali**, usa i numeri **Outfit**; stile, intensità, movimento e contorno dei riquadri non si scelgono più dalla v150. Le preferenze già salvate non vengono cambiate.

## Aspetto e spazio dalla v131

- **Aspetto** era diviso in quattro schede; dalla v150 sono tre: **Sfondo**, **Numeri** e **Media**.
- **Spazio e controlli** è l’unica voce sullo spazio: contenuti, analisi di app e altri dati con la pulizia dei residui, file più grandi, duplicati, integrità e verifica dei backup.
- Il nero satinato di barre, menu e pannelli è un po’ più trasparente.

## Movimenti ovunque, più leggeri dalla v158

- **Elenchi**: quando elimini, archivi, ripristini, aggiungi o riordini, gli elementi rimasti scivolano al nuovo posto, chi esce sfuma e chi entra compare. Si muove solo ciò che è in vista.
- **File aggiunti**: dalla v162, toccando l’avviso alla fine di un’importazione si va ai file appena arrivati: la cartella aperta, oppure Media, File o Tutto se sono di tipi diversi. Un velo chiaro e leggero li segnala per un paio di secondi.
- **Scelte e schede**: il velo della voce attiva scivola su quella nuova, in Aspetto, nelle Impostazioni e nella barra di ordinamento. Le schede di Aspetto scorrono nel verso scelto. Filtri, campi facoltativi e titolo della sezione compaiono con una dissolvenza.
- **Correzioni**: durante un’importazione le foto già arrivate non rifanno più l’ingresso e le barre di avanzamento crescono in modo continuo. L’ingresso a cascata è più breve.
- **Fluidità**: due regole CSS facevano ricalcolare gli stili di tutta la pagina a ogni elemento inserito o tolto. Senza, ordinare o eliminare in un elenco di 500 note richiede circa un terzo del calcolo degli stili di prima (prove locali in Chromium).
- **Uscita dal visore** (dalla v161): scorrendo dal bordo sinistro il file segue il dito senza sfumare, al rilascio prosegue alla stessa velocità e l’elenco risponde subito. Se torni indietro con il dito prima di lasciare, il file resta aperto.
- Con i **Movimenti** ridotti niente si sposta, neppure gli scorrimenti automatici della pagina.

## Un solo materiale e un solo movimento dalla v127

- Tutta l’app usa il grigio scuro denso della barra e del menu **…** del visore: riquadri, gruppi, pulsanti, barre, menu, fogli, finestre, ricerca e avvisi. La scelta **Superfici** (Nero, Vetro, Più trasparente) non c’è più e una preferenza salvata viene ignorata; anche in Minimal e Bordi neon i riquadri hanno un fondo pieno. Bagliori, numeri e colori non cambiano.
- **Movimento**: menu, ricerca, note, finestre e fogli emergono dal basso ed escono sfumando, come il menu **…**. Sezioni e pagine delle Impostazioni fanno lo stesso gesto di lato, nel verso in cui stai andando.
- Impostazioni e Aspetto sono pannelli staccati dai bordi. Al tocco righe e pulsanti si accendono con lo stesso velo chiaro; la scelta attiva è sempre un velo più chiaro con testo bianco.
- Con **Sfocatura ai bordi** su **No** il grigio diventa pieno e senza sfocatura.

## Cartelle dal backup dalla v175

- Importando un backup ZIP completo, l’app chiede se ripristinare le cartelle eliminate dopo quella copia. Tornano con nome, colore, nota e regole Smart. Gli elementi rientrano nella loro cartella solo se nel frattempo non sono stati messi in un’altra; quelli nel cestino ci restano. Con più backup vale il più recente. Le copie Telegram non fanno la domanda.
- Le finestre di conferma non mostrano più un bordo bianco attorno ad **Annulla**, comparso nella v174.
- I testi grigi sono un po’ più chiari, per leggerli meglio sullo sfondo.
- **Impostazioni → Home** non mostra più i pallini colorati accanto ai riquadri.

## Revisione completa dalla v174

Una lettura di tutto il codice, con le correzioni verificate in Chromium. Le prove nuove sono in `tests/safeguards.py`.

- **Aggiornamenti**: l’app aperta passa di nuovo da sola alla versione nuova, come prima della v167. Aspetta che non ci siano finestre, scelte di file o un **Annulla** ancora valido. Una rete che si ferma a metà della pagina non blocca più l’avvio: dopo 4 secondi si usa la copia locale.
- **Backup**: un file che il dispositivo non riesce più a leggere viene escluso e dichiarato, invece di fermare l’intera copia, e una copia precedente può ripararlo. Se in un ripristino da Telegram manca l’ultima parte, l’app lo dice.
- **Registrazioni vocali**: con lo spazio esaurito restano nel pannello, pronte per un altro tentativo.
- **Note di file e cartelle**: **Annulla** riporta l’ultimo testo salvato. Un campo svuotato e lasciato in secondo piano non elimina la nota.
- **Copie PDF**: la copia di alcune pagine non contiene più, nascoste, le pagine escluse a cui rimandano collegamenti e moduli. Le copie create prima della v174 vanno rifatte se devono restare riservate.
- **Documenti**: caselle di testo una volta sola, oggetti delle email con lettere divise, emoji negli RTF, mesi e giorni in italiano nei fogli, immagini delle email mai perse.
- **Ricerca**: nei risultati si legge sempre la cartella e si trovano tutte le cartelle, non solo le prime dieci.
- **Finestre**: la pagina dietro una conferma resta ferma. Un avviso scaduto non è più raggiungibile. Con i filtri aperti il gesto Indietro chiude solo i filtri.
- **Archivi grandi**: avvio, selezione, ordinamento e chiusura di una nota solo letta sono più rapidi, perché l’elenco non si ricrea quando non serve e le parti lontane dallo schermo si preparano dopo.
- **Librerie**: EXIF e lettura del testo nelle foto arrivano da jsDelivr e si usano solo se l’impronta è quella attesa.
- Il token del bot e la chiave delle copie Telegram restano in chiaro nei dati di questo sito, perché servono all’invio automatico. Chi può leggere quei dati può leggere anche le copie nella chat.

## Note su file e cartelle dalla v173

- **Ogni file può avere la sua nota**: foto, video, audio, PDF, documenti, ZIP, modelli 3D e formati senza anteprima. Nel visore tocca la matita a sinistra della stella. Il testo compare nella stessa barra dei pulsanti e si nasconde con lei; tocca il testo per modificarlo. Con video e audio la matita sta in alto accanto a **…** e il testo sopra i comandi; nel lettore a schermo intero di iPhone non si vede.
- **Inserisci il testo del file** copia nella nota il testo già letto dall’app, fino a 4.000 caratteri. Compare solo se quel testo c’è. Toccando fuori dalla finestra la nota si salva; **Elimina la nota** si può annullare.
- **Nota della cartella**: sta in cima alla cartella, fino a 4.000 caratteri. Nelle cartelle Smart prende il posto di **Dettagli**, che resta visibile come nota.
- Negli elenchi l’inizio della nota sta sotto il nome del file; sulle foto c’è una piccola matita. La ricerca trova anche queste note, evidenzia la parola e mostra le cartelle la cui nota corrisponde.
- Le note di file e cartelle entrano nei backup. Nel cestino la nota di un file si legge ma non si modifica.
- La matita della Home non c’è più: dalla v183 non si creano più note autonome.

## Riquadri, visore e note dalla v124

- Dalla v184 la sezione con foto e video si chiama **Media** (prima **Foto**) e la fila della Home **Media recenti**.
- Dalla v124 sotto il numero dei riquadri c’è un dato nuovo invece del titolo ripetuto: spazio occupato per Media e File, ultima modifica per Note, elementi contenuti per Cartelle.
- Dalla v125 in **Minimal** non c’è più il bordo fermo, resta solo la striscia luminosa.
- Dalla v125, aprendo una foto da Media recenti nella Home, il visore scorre tutte le foto e non solo le anteprime; il menu «…» e la barra di selezione si chiudono con una breve dissolvenza.
- Dalla v125 il conteggio di Cartelle comprende le note e gli elementi delle cartelle Smart, contati una volta sola.
- Dalla v124 la barra di lettura della nota (con **Modifica**) non compare più mentre si scrive.

## Movimenti e Impostazioni dalla v126

- **Foto**: aprendo una foto, l’immagine cresce dalla miniatura toccata; chiudendo (X, Esc o trascinando in basso) torna alla miniatura della foto in vista, se è sullo schermo. Da **Media recenti** il visore scorre tutte le foto, non solo le anteprime.
- **Sezioni**: entrano da destra e, tornando indietro, da sinistra. Archiviati e Cestino si chiudono con la stessa freccia a sinistra di Media, File e Note.
- **Cerca**: la capsula in basso sale fino al campo di ricerca e torna giù alla chiusura. Filtri e Mostra risultati sono bianchi, come le altre azioni principali; l’azzurro indica solo i filtri attivi.
- **Selezione**: accanto al conteggio c’è il pulsante **Tutti** (poi **Nessuno**). Menu **…** e barra di selezione escono sfumando.
- **Primo avvio**: con l’archivio vuoto e nessuna preferenza salvata, la Home propone Aggiungi foto o file e Importa backup (dalla v173 senza Scrivi una nota) al posto dei riquadri a zero.
- **Impostazioni**: le pagine entrano da destra e la prima schermata sparisce dietro, così si vede un pannello solo; il testo secondario è più chiaro. **Crea backup ora** è in evidenza solo quando la copia manca o ha almeno 7 giorni. In Home la quantità compare solo per le sezioni attive.
- Con i **Movimenti** ridotti foto e ricerca si aprono senza spostamenti.

## Visore e barre a capsula dalla v116

- **Una sola barra in basso**: nel visore, nella selezione e nella nota in lettura le azioni stanno in un’unica capsula traslucida, invece che in cerchi separati. Dalla v119 la barra della Home (Nuova nota, Cerca, Aggiungi) torna a elementi separati, come fino alla v115. Le azioni meno frequenti sono nel menu **…** con il nome scritto. Nel visore la capsula contiene Preferito, Condividi e **…** (Rinomina, Sposta in cartella, Collegamenti, Crea copia PDF, Elimina). Nella selezione contiene Annulla, il conteggio, Preferiti, Condividi e **…** (Sposta in cartella, Archivia o Ripristina, Elimina). Il menu si chiude toccando fuori, con Esc o dopo una scelta.
- **Testata**: dalla v121 il nome del file e i dettagli sono allineati a sinistra e la X per chiudere sta a destra.
- **Rinomina**: tocca il nome del file in alto e scrivi lì; Invio conferma, Esc annulla. L’estensione resta fuori dalla selezione. Dalla v173 la matita nel visore scrive la nota del file.
- **Strumenti PDF** si chiama ora **Crea copia PDF** ed è nel menu **…**: crea una copia scegliendo, ruotando o unendo pagine, oppure con una firma disegnata. **Collegamenti** associa il file a note, foto o altri file.
- **Lettura immersiva**: nei PDF e nei testi le barre si nascondono scorrendo verso il basso e tornano scorrendo verso l’alto, a fine documento o con un tocco. Nei PDF compare per un attimo il numero di pagina. Alla riapertura PDF e testi riprendono dal punto in cui li avevi lasciati (ultimi 150 file, solo su questo dispositivo).
- **Testi più leggibili**: i file .txt e .md usano un carattere proporzionale in una colonna di lettura e seguono la Dimensione del testo; CSV, JSON, log e codice restano a spaziatura fissa.
- **Cambio file più rapido**: il file successivo e quello precedente vengono preparati in anticipo (per i PDF fino a 40 MB, solo se PDF.js è già stato scaricato), e la lettura parte insieme all’animazione. Il passaggio fra due PDF scende da circa 340 a circa 165 ms nelle prove locali.

## Funzionalità facoltative dalla v78

Nelle **Impostazioni** resta una scelta personale: **Strumenti di scrittura** (dalla v210 il testo nelle foto si legge sempre, dalla v214 la Cassaforte non ha più un interruttore). Le preferenze si applicano a questo browser.

Dalla v114 sono sempre attivi, senza interruttore: posizione, riconoscimento dei documenti (Documenti riconosciuti), ricerca avanzata, regole Smart, collegamenti, cronologia delle note, strumenti PDF, controllo dei duplicati, Spazio e controlli e verifica dei backup. I vecchi valori salvati per queste voci vengono ignorati. **Spazio e controlli** e **Documenti riconosciuti** sono sempre in **Impostazioni → Archivio**. Dalla v118 la posizione non dipende più da Raccolta, che è stata tolta. All’importazione Archivio chiede sempre prima di saltare un file identico a uno già presente. Le versioni delle note vengono sempre registrate; il pulsante **Cronologia** compare con gli Strumenti di scrittura attivi o quando la nota ha già versioni salvate.

- **Da smistare** (dalla v118) riunisce le vecchie sezioni Raccolta e Da organizzare: mostra tutto ciò che non è in una cartella. Spostando un elemento in una cartella sparisce da qui. Si attiva in **Impostazioni → Home**; chi aveva Raccolta visibile ritrova Da smistare al suo posto. Non ripete più i pulsanti Testo o link, Foto e file e Incolla: usa il **+**.
- **Condividi con Archivio** è stato tolto nella v122, con la guida, il prompt per Siri, l’indirizzo `#raccolta` e la finestra di conferma. Su iPhone Safari non consente alle web app di comparire nel menu Condividi, e il comando rapido che lo sostituiva si è rivelato poco affidabile. Per portare qualcosa da un’altra app: usa Salva su File, oppure salva la foto in Foto, e poi tocca **+** in Archivio. Un testo copiato si incolla nella nota di un file.
- **Documenti riconosciuti** applica regole locali al testo disponibile e assegna una categoria (bolletta, fattura, contratto e altre), usata anche nei filtri di ricerca. Per le immagini serve **Rilevamento del testo**.
- I filtri di ricerca e le regole Smart combinano criteri di data e dimensione. Le regole già salvate continuano a funzionare anche con i controlli avanzati nascosti.
- Le note possono contenere checklist, modelli, tabelle, formattazione e registrazioni fino a cinque minuti. Per registrare serve il permesso del microfono. La cronologia conserva fino a 20 versioni del testo. Le versioni salvate restano nei backup ordinari anche se disattivi la funzione.
- Nel visualizzatore PDF puoi produrre copie, estrarre, riordinare, dividere, unire e ruotare pagine e aggiungere una firma disegnata. Le copie possono perdere firme digitali, segnalibri e moduli. I PDF protetti da password sono esclusi. La libreria pdf-lib è inclusa con licenza MIT nella cartella vendor.
- **Esporta backup** prepara uno ZIP sul dispositivo. Usa **Scarica ZIP** oppure **Condividi / Salva in File** e conferma soltanto dopo aver controllato il file. Nei browser compatibili lo ZIP viene scritto progressivamente su disco, senza accumulare i file in RAM. La copia pronta resta nella memoria locale temporanea (24 ore), senza invio al server, per poter riprovare anche dopo una riapertura. Rigenera ZIP sostituisce la copia pronta. Le modifiche successive non sono incluse nel file già creato.
- **Spazio e controlli** confronta i duplicati, elenca i file più grandi e verifica contenuti e backup ZIP completi. Nessuna cancellazione automatica. Le verifiche ZIP non coprono i backup incrementali Telegram o quelli della cassaforte.
- La **Cassaforte privata** conserva note e copie di file cifrate in un archivio separato. Gli originali esterni rimangono al loro posto. Limiti complessivi di 32 MiB e 1.000 elementi. Esporta la copia cifrata dedicata `.avlt` e custodisci la password. Lo ZIP ordinario e il backup Telegram non includono la cassaforte. Importa la copia su un dispositivo senza cassaforte. Non esiste un recupero password.

Per eseguire anche i test dedicati installa PyMuPDF, Pillow e Node.js e avvia ogni script in `tests/` nello stesso ambiente di regression.py. Le verifiche usano archivi locali di prova.

## PDF grandi e Cassaforte dalla v141

- I PDF oltre 48 MB si leggono a blocchi dal disco, sia nel visore sia per la ricerca, e la memoria usata viene liberata durante la lettura. Se l’indicizzazione di un PDF grande richiede troppo tempo, la ricerca copre solo la prima parte. Dalla v143 anche unire, dividere, ruotare e firmare leggono solo la struttura del documento: immagini e contenuti passano dal disco alla copia pochi MB alla volta. Serve spazio libero per un file provvisorio grande quanto la copia, cancellato subito dopo. Se il browser non permette la scrittura su disco, si usa la memoria e sopra i 150 MB l’app avvisa prima.
- Se l’indice interno di un PDF grande è danneggiato, l’app lo ricostruisce leggendo il file a blocchi, sia per aprirlo sia per le copie. L’originale non cambia. Da un file interrotto si recuperano le pagine complete e un messaggio segnala quante.
- Nella **Cassaforte** la nota che stai scrivendo viene conservata cifrata, con la stessa chiave, mentre scrivi. Dopo un blocco automatico si riapre allo sblocco. **Annulla** la elimina. La bozza non entra nella copia `.avlt` finché non salvi.

## Apertura rapida dalla v147

- PDF.js è incluso nell’app (`vendor/`) e si legge sempre dalla copia locale: aprire un PDF non passa più dalla rete e funziona offline fin dall’installazione.
- Un motore PDF resta pronto per l’apertura successiva e si spegne quando l’app va in background. Il file si comincia a leggere quando il dito tocca la riga.
- Finché la pagina nitida non è disegnata si vede la miniatura. Ogni PDF fino a 48 MB si legge intero, oltre a blocchi.

## Modelli 3D, ZIP e testo dalla v156

- I file **STL, OBJ, 3MF, GLB e STEP** (`.step`, `.stp`) si aprono nel visore: un dito ruota, due dita ingrandiscono e spostano, il doppio tocco torna alla vista iniziale. Per passare a un altro file chiudi il modello con la X. In alto si leggono i triangoli e, per STL, 3MF e STEP, le misure X × Y × Z (nell’unità del file; in millimetri per STEP). La miniatura si crea all’importazione o, per i file già salvati, alla prima apertura.
- Dalla v159 i modelli possono arrivare a 300 MB per STL e GLB, 120 MB per OBJ, 80 MB per 3MF e 50 MB per STEP. Oltre 100, 40, 30 e 20 MB l’app chiede conferma, perché Safari non comunica la memoria del dispositivo. Impara da ciò che succede: dopo un’apertura riuscita non avvisa più fino a quella misura; se la pagina si ricarica, o la memoria non basta, avvisa prima di riprovare con modelli simili. Queste misure restano sul dispositivo e non entrano nei backup. Il modello occupa tutto lo schermo: muovendolo le barre si nascondono, un tocco le mostra o le nasconde. Durante l’apertura tutto lo schermo ha il bagliore della ricerca, e per gli STEP lunghi il tempo trascorso.
- Dalla v196 il bagliore è diverso ogni volta che si accende: colori, lato da cui arriva, verso, velocità e grandezza sono scelti a caso, e cambiano sempre in modo evidente rispetto all’accensione precedente. Vale per i modelli 3D, la ricerca, il backup, Telegram, il testo nelle foto, gli avvisi di avanzamento e il lettore audio.
- Dalla v219 gli OBJ usano i materiali del file MTL e si aprono i GLB con compressione Draco. Le texture KTX2 non sono supportate. Le risorse in rete indicate da un modello non vengono scaricate.
- Per gli **STEP** l’app scarica un convertitore di circa 8 MB alla prima apertura, poi lo conserva e funziona anche offline; aggiungere un file non lo scarica. **Libera i residui di Archivio** lo elimina: si riscarica quando serve. Il convertitore è occt-import-js 0.0.23 con Open CASCADE, licenza LGPL 2.1, in file separati e non modificati dentro `vendor/`.
- Gli **ZIP** mostrano l’elenco dei file contenuti, letto dall’indice. Dalla v157 **Estrai in una cartella** aggiunge i file all’archivio in una nuova cartella con il nome dello ZIP, che resta dov’è: fino a 500 file e 300 MB per ZIP. Le sottocartelle non vengono ricreate. Sono esclusi gli ZIP protetti da password, quelli allegati a una nota e quelli nel cestino. Serve iOS 16.4 o successivo.
- Dalla v164 si estraggono **più ZIP insieme**: selezionali, tocca i tre puntini e poi **Estrai**. Ogni ZIP ha la sua cartella e i limiti valgono per ciascuno. La voce compare solo se la selezione contiene soltanto ZIP. Se uno non si può estrarre, gli altri proseguono e l’avviso finale dice quale è rimasto fuori.
- XML, HTML, YAML, sottotitoli, G-code e i principali file di codice si leggono come testo e, se aggiunti da questa versione, si trovano con la ricerca.
- three.js 0.170.0 è incluso in `vendor/` con licenza MIT e funziona offline. Si rigenera da `tools/vendor3d` con `npm install && npm run build`.

## Completamenti della v80

- **Collegamenti** permette di associare note, immagini e file già salvati. Il collegamento è consultabile in entrambi i sensi. Rimuoverlo lascia gli originali nelle loro posizioni. Gli allegati restano con la nota di origine e gli elementi nel cestino vengono nascosti.
- In una nota tocca la graffetta → **Posizione attuale** per richiedere le coordinate al dispositivo. Dai un nome al luogo e conferma: nella nota vengono inseriti il nome e un link a Mappe. La posizione salvata entra anche nei backup ordinari.
- Le Cartelle Smart supportano **Solo preferiti** insieme agli altri criteri.
- Il **Controllo automatico** facoltativo verifica una volta al giorno, mentre l’app è visibile, la presenza dei file e dei riferimenti agli allegati. Consulta l’esito in **Spazio e controlli**. Per controllare la leggibilità dei contenuti avvia la verifica completa manuale. I controlli non eliminano nulla.

## Personalizzazione della Home

Nelle **Impostazioni** puoi scegliere il tema, i colori dello sfondo e lo stile dei numeri.

L'anteprima usa i conteggi reali senza aprire le sezioni. Le precedenti scelte di colore, ordine, visibilità dei riquadri e movimento vengono conservate. Le nuove opzioni non modificano i file o le note salvate.

Le vecchie disposizioni (Aurora, Mosaico, Fasce e, dalla v154, Classico) passano automaticamente allo Schedario.

Visibilità e ordine delle sezioni si scelgono in **Impostazioni → Schermata Home**. Le modifiche sono applicate e salvate subito.
