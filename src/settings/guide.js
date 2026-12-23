/* ---------- Come funziona: la guida dentro le Impostazioni ---------- */
// Tutti i testi stanno qui. Se cambi una funzione, aggiorna anche la sua voce.
// Come nel tour: tra «» ciò che si legge su un pulsante da toccare; i luoghi (Home, Cartelle, Impostazioni) senza.
// Ogni argomento: capitolo del tour (tour/steps.js), icona, titolo, sottotitolo, voci [nome, spiegazione], pulsanti [riga delle Impostazioni da aprire, etichetta].
const GUIDE=[
  ['add','plus','Aggiungere','Foto, file e cartelle',[
    ['Un tocco su +','Aggiunge foto, video e file, anche più di uno insieme: il telefono chiede se prenderli dalla libreria, dalla fotocamera o da File.'],
    ['Il + segue la schermata','In '+SEC.media+' propone solo foto e video. In Cartelle crea una cartella. Dentro una cartella, ciò che aggiungi finisce lì.'],
    ['+ tenuto premuto','Non sceglie file: apre un menu con '+[...$('#addMenu').querySelectorAll('button:not([hidden])')].map(b=>'«'+b.textContent.trim()+'»').join(' e ')+', da quasi ogni schermata.'],
    ['Metti in cartella','Compare nell’avviso dopo un caricamento. Tocca subito una cartella per metterci tutto, oppure scegli prima solo alcuni file.'],
    ['Cartella suggerita','Se l’app ha un’idea, accanto a ogni file trovi la cartella proposta e il motivo. Toccala per cambiarla, poi tocca «Sposta». Con + la cartella è nuova e nasce solo quando confermi. L’app impara dai file già sistemati.'],
    ['File già presenti','Se un file è identico a uno che hai già, l’app te lo dice: «Salta» non lo aggiunge, «Aggiungi copia» li tiene entrambi.'],
    ['Con una tastiera','⌘V o Ctrl+V incolla nell’archivio: le foto diventano foto, testi e link diventano file di testo.']
  ],[]],
  ['home','stack','Home e aspetto','Numeri, sezioni e colori',[
    ['I numeri in alto','Toccane uno per aprire la sezione. Trascinali verso il basso, o tocca la maniglia sotto, per vedere i dettagli e Tutto l’archivio.'],
    ['Preferiti','Tocca la stella in un file aperto, o «Aggiungi ai preferiti» nella selezione. Li ritrovi tutti nel loro riquadro.'],
    ['Riprendi','Gli ultimi file che hai aperto.'],
    ['Da smistare','Tutto ciò che non è ancora in una cartella. Si attiva nelle Impostazioni, in Home.'],
    ['Sezioni','Nelle Impostazioni, in Home, scegli quali mostrare, in che ordine e con quanti elementi.'],
    ['Aspetto','Colori dello sfondo, stile dei numeri e galleria delle foto. Dimensione del testo e movimenti sono in Info e accessibilità.']
  ],[['bHomeSet','Apri Home'],['bCustom','Apri Aspetto']]],
  ['hand','check','Gesti e selezione','Scorrere, scegliere, ordinare',[
    ['Scorri una riga','Verso sinistra compare «Elimina», verso destra «Archivia». Se scorri verso destra fino in fondo, archivia subito.'],
    ['Tieni premuto','Scegli un elemento; poi tocca gli altri, o «Tutti». In basso la freccia condivide e il cestino elimina; i tre puntini aprono gli altri comandi.'],
    ['Ordine','In cima agli elenchi scegli «Data», «Nome», «Peso» o «Tipo». Tocca di nuovo la stessa voce per invertire l’ordine.'],
    ['Tornare indietro','Scorri dal bordo sinistro dello schermo.']
  ],[]],
  ['folders','folder','Cartelle','Classiche, Smart e Archiviati',[
    ['Classica','Ci metti tu gli elementi. Ognuno sta in una sola cartella.'],
    ['Smart','Si riempie da sola con le regole che scegli: parole, tipo, date, dimensione o preferiti. Gli originali restano al loro posto.'],
    ['Nota della cartella','Un testo in cima alla cartella, che si trova anche con la ricerca.'],
    ['Eliminare','Tieni premuta la cartella, poi tocca il cestino. Scegli se eliminare solo la cartella o anche i contenuti.'],
    ['Archiviati','Ciò che vuoi tenere ma non vedere ogni giorno. Li trovi in fondo a Cartelle e nelle Impostazioni, in Archivio.']
  ],[['bArchiveSet','Apri Archivio']]],
  ['search','search','Cerca','Nomi, testi, foto e filtri',[
    ['Dove cerca','Nei nomi, nelle note, negli #hashtag, nel testo di PDF e documenti e nelle scritte delle foto.'],
    ['Scritte nelle foto','Le legge il telefono, senza inviare le foto. Si spegne in Strumenti, con «Rilevamento del testo».'],
    ['Errori di scrittura','Se non trova niente, prova a correggere la parola e te lo dice.'],
    ['Filtri','Tipo di file e Preferiti sono sotto il campo. In «Filtri» trovi cartella, posizione, periodo e dimensione.'],
    ['Documenti riconosciuti','Bollette, fatture, contratti e altri documenti raggruppati da soli, in base alle parole che contengono. Può sbagliare. Si apre dalle Impostazioni, in Archivio.']
  ],[['bFeatures','Apri Strumenti'],['bArchiveSet','Apri Archivio']]],
  ['files','doc','Aprire i file','Visore, formati, video e PDF',[
    ['Gesti','Scorri di lato per passare al file vicino, trascina verso il basso per chiudere, tocca due volte o allarga con due dita per ingrandire.'],
    ['Nome e nota','Tocca il nome in alto per cambiarlo. La matita aggiunge una nota al file.'],
    ['Tre puntini','«Collegamenti» unisce il file ad altri elementi. «Crea copia PDF» sceglie, ruota e unisce pagine o aggiunge una firma disegnata, senza valore legale di firma digitale.'],
    ['Formati','Si leggono anche Word, Excel, PowerPoint, EPUB, email, foto RAW, disegni CAD e modelli 3D. L’impaginazione dei documenti è semplificata.'],
    ['Archivi compressi','ZIP, RAR, 7Z e simili si estraggono in una cartella: fino a 500 file e 300 MB, senza password.'],
    ['Video che non partono','Per formati come AVI e WMV tocca «Converti». Può richiedere minuti e l’app deve restare aperta.'],
    ['Senza rete','Foto, testi e PDF si aprono sempre. I formati meno comuni scaricano il loro lettore la prima volta, poi funzionano anche offline.']
  ],[]],
  ['notes','pen','Note','Su file e cartelle',[
    ['Su un file','Apri il file e tocca la matita. La nota si legge aprendolo e, negli elenchi, sotto al nome.'],
    ['Su una cartella','Tocca «Aggiungi una nota alla cartella» in cima alla cartella: vale per tutto il contenuto.'],
    ['Salvataggio','Si salva quando la chiudi con «Fatto». Usa #parola per ritrovarla con la ricerca.'],
    ['Note autonome','Non se ne creano più di nuove. Quelle già salvate restano e si modificano: le trovi in Tutto l’archivio, nelle cartelle e con la ricerca.']
  ],[]],
  ['backup','down','Backup','Dove sono i dati e come salvarli',[
    ['Dove sono i dati','Solo su questo dispositivo. Se cancelli i dati del sito o perdi il telefono, senza un backup perdi tutto.'],
    ['Backup ZIP','Tocca «Crea backup», poi salva il file, per esempio su iCloud Drive. Non è cifrato: chi ha il file può leggerlo.'],
    ['Telegram','Una volta collegato invia da solo backup cifrati mentre l’app è aperta. Conserva la password: senza non si possono aprire.'],
    ['Ripristino','«Importa backup» legge lo ZIP o i backup di Telegram. Per Telegram seleziona tutte le parti dell’ultimo backup completo e quelle successive.'],
    ['Che cosa resta fuori','Il cestino e la Cassaforte, che ha una copia sua.'],
    ['Puntino sull’ingranaggio','C’è un backup da fare o da salvare.']
  ],[['wBackup','Apri Backup']]],
  ['safe','lock','Cestino, spazio e Cassaforte','Recuperare, controllare, proteggere',[
    ['Cestino','Gli elementi eliminati restano '+TRASH_DAYS+' giorni. Dopo ogni eliminazione hai qualche secondo per toccare «Annulla».'],
    ['Spazio e controlli','Mostra che cosa occupa spazio, i file più grandi e i duplicati. Verifica anche che i file e i backup ZIP siano leggibili.'],
    ['Cassaforte privata','Note e file cifrati con una password, separati dal resto, fino a 32 MB. Si accende in Strumenti e si apre da Archivio. Si blocca da sola dopo 2 minuti o se esci dall’app.'],
    ['Attenzione','La password della Cassaforte non si recupera e i backup normali non la includono: esporta la sua copia cifrata. Aggiungere un file ne fa una copia; l’originale resta dov’era.']
  ],[['bArchiveSet','Apri Archivio'],['bFeatures','Apri Strumenti']]]
];
$('#guideList').innerHTML=GUIDE.map(([tour,icon,title,sub,rows,go])=>
  '<details><summary class="row"><span class="setIc">'+ico(icon)+'</span><span class="rt"><b>'+title+'</b><small>'+sub+'</small></span>'+ico('chev',16).replace('<svg','<svg class="chev"')+'</summary><div class="gBody"><dl>'
  +rows.map(([name,text])=>'<div><dt>'+name+'</dt><dd>'+text+'</dd></div>').join('')+'</dl>'
  +'<div class="gGo"><button type="button" data-tour="'+tour+'">Guarda</button>'+go.map(([id,label])=>'<button type="button" data-go="'+id+'">'+label+'</button>').join('')+'</div></div></details>').join('');
// Apre la pagina dalla sua riga: Indietro riporta lì, così si impara anche dove si trova.
$('#guideList').addEventListener('click',e=>{
  const b=e.target.closest('[data-go]');if(!b)return;
  closeSub($('#pGuide'),false);$('#'+b.dataset.go).click()
});
$('#bGuide').addEventListener('click',e=>openSub('pGuide',e.currentTarget));
