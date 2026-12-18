# Archivio

App personale per foto, video, documenti, note e promemoria. In Safari su iPhone apri il sito, tocca Condividi e scegli **Aggiungi alla schermata Home**.

- Home con accesso a Foto, File, Note e Cartelle. Preferiti e ultimi 12 elementi in ordine cronologico.
- Dal menu della nota puoi spostarla o eliminarla. Per selezionare più elementi tieni premuta una riga oppure usa la barra spaziatrice.
- Allegati, calendario e cestino con conservazione per 30 giorni.
- Ricerca per nome, testo e hashtag. L’indice dei PDF e dei file di testo arriva a 60.000 caratteri. Nelle foto il riconoscimento del testo è facoltativo.
- I dati sono salvati sul dispositivo in IndexedDB. Le preferenze, le cartelle e l’eventuale configurazione Telegram sono in localStorage. Cancellare i dati del sito può eliminare l’archivio.
- Per l’uso offline apri prima il sito online. Alcune funzioni scaricano librerie al primo uso, tra cui PDF.js, JSZip, exifr e Tesseract.

## Copie e ripristino

In Impostazioni prepara e poi salva un file ZIP **non cifrato**. Se modifichi l’archivio prima del salvataggio, rigenera la copia. Gli elementi nel cestino sono esclusi.

Se colleghi Telegram, il dispositivo invia automaticamente copie cifrate alla chat confermata. Conserva la password separatamente. Per ripristinare, seleziona tutte le parti dell’ultima copia completa e le successive copie incrementali. I frammenti incompleti dei file grandi vengono conservati per 24 ore. Verifica che i file si aprano su un archivio di prova prima di rimuovere vecchie copie.

## Verifiche locali

Esegui `python tests/regression.py` con Playwright per Python, Chromium e JSZip 3.10.1 installati. La variabile `JSZIP_PATH` indica il file locale jszip.min.js. Per un Chromium di sistema imposta `CHROMIUM_PATH`. Le prove usano solo dati temporanei e intercettano tutte le richieste di rete.
