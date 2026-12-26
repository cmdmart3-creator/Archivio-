// Ogni libreria diventa uno script autonomo che espone un solo nome globale, usabile nella pagina o in un worker.
// keepNames: la libreria CAD riconosce i dati dal nome delle classi.
import {build} from 'esbuild';
import {copyFileSync} from 'node:fs';
const OUT='../../vendor/',DIR='node_modules/';
const bundle=(contents,file,name,define={})=>build({stdin:{contents,resolveDir:'.'},bundle:true,minify:true,keepNames:true,format:'iife',globalName:name,
  legalComments:'none',target:'safari15',platform:'browser',external:['fs','path','module','crypto','node:*'],
  define:{'import.meta.url':'self.location.href',...define},logOverride:{'empty-import-meta':'silent'},outfile:OUT+file});
await bundle("export {ArchiveReader} from 'libarchive-wasm/dist/ArchiveReader.js';export {libarchiveWasm} from 'libarchive-wasm/dist/libarchiveWasm.js'",'libarchive-1.2.0.js','ArchivioArc');
await bundle("import UTIF from 'utif2';export {UTIF}",'utif-4.1.0.js','ArchivioTiff',{window:'self'});
await bundle("export {cadSvg} from './cad.js'",'acad-3.10.0.js','ArchivioCad');
await bundle("export {marked} from 'marked'",'marked-18.4.4.js','ArchivioMd');
await bundle("export {Decompress} from 'fzstd'",'fzstd-0.1.1.js','ArchivioZstd');
await bundle("export {Input,Output,Conversion,BlobSource,BufferTarget,Mp4OutputFormat,MATROSKA,WEBM,MPEG_TS,MP4,QTFF} from 'mediabunny'",'mediabunny-1.66.8.js','ArchivioMedia');
await bundle("export {default as LibRaw} from 'libraw-wasm-nothread/dist/libraw.js'",'libraw-1.6.0.js','ArchivioRaw');
copyFileSync(DIR+'libarchive-wasm/dist/libarchive.wasm',OUT+'libarchive-1.2.0.wasm');
copyFileSync(DIR+'libraw-wasm-nothread/dist/libraw.wasm',OUT+'libraw-1.6.0.wasm');
copyFileSync(DIR+'@e965/xlsx/dist/xlsx.full.min.js',OUT+'xlsx-0.20.3.js');
