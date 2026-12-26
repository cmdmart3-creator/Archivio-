/* ---------- documenti: Office, OpenDocument, libri, email ---------- */
/* Ogni lettore restituisce {html,res}: html passa sempre da clean(), che tiene solo struttura e testo, e res apre le immagini
   interne al documento quando arrivano sullo schermo. L'impaginazione originale non viene riprodotta. */
const DOCS=(()=>{
  const MB=1048576,TEXT_MAX=40*MB,XLSX_LIB='./vendor/xlsx-0.20.3.js';
  const IMG={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',svg:'image/svg+xml',bmp:'image/bmp'};
  const kids=(n,name)=>[...n?.children||[]].filter(c=>c.localName===name),kid=(n,name)=>kids(n,name)[0];
  const all=(n,name)=>[...n?.getElementsByTagNameNS('*',name)||[]];
  const at=(n,name)=>{for(const a of n?.attributes||[])if(a.localName===name)return a.value;return null};
  const xml=text=>{const d=new DOMParser().parseFromString(text,'application/xml');if(d.getElementsByTagName('parsererror').length)throw Error('xml');return d};
  // L'inizio di un XML lungo, con gli elementi ancora aperti richiusi: per una miniatura basta.
  const START=400000;
  const start=text=>{
    if(text.length<=START)return text;
    const cut=text.slice(0,text.lastIndexOf('<',START)),open=[];
    for(const m of cut.matchAll(/<(\/?)([A-Za-z_][\w:.-]*)(?:"[^"]*"|'[^']*'|[^'">])*>/g))if(m[1])open.pop();else if(!m[0].endsWith('/>'))open.push(m[2]);
    return cut+open.reverse().map(n=>'</'+n+'>').join('')
  };
  const path=(base,rel)=>{
    let r=String(rel||'').split(/[?#]/)[0];try{r=decodeURIComponent(r)}catch(e){}
    if(r[0]==='/')return r.slice(1);
    const p=base.split('/').slice(0,-1);
    for(const s of r.split('/'))if(s==='..')p.pop();else if(s&&s!=='.')p.push(s);
    return p.join('/')
  };
  const charset=(bytes,name)=>{try{return new TextDecoder(name||'utf-8').decode(bytes)}catch(e){return new TextDecoder('windows-1252').decode(bytes)}};
  const byteString=s=>{const b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i);return b};

  /* --- contenitore ZIP --- */
  async function unzip(blob){
    const list=await zipIndex(blob);
    if(!list){
      // Un file Office con password è un contenitore di altro tipo.
      if((await compound(blob).catch(()=>null))?.names.includes('EncryptedPackage'))throw Error('password');
      throw Error('zip')
    }
    const map=new Map(list.map(e=>[e.name,e])),lower=new Map(list.map(e=>[e.name.toLowerCase(),e]));
    const find=n=>map.get(n)||lower.get(String(n).toLowerCase());
    // Il testo si interpreta nella pagina: oltre questo limite la bloccherebbe.
    const file=async(n,max=TEXT_MAX)=>{
      const e=find(n);if(!e)return null;if(e.locked)throw Error('password');if(e.size>max)throw Error('grande');
      return zipFile(blob,e)
    };
    return {list,has:n=>!!find(n),file,
      text:async n=>{const f=await file(n);return f?charset(await f.arrayBuffer()).replace(/^\uFEFF/,''):null},
      xml:async(n,quick)=>{const f=await file(n);if(!f)return null;const t=charset(await f.arrayBuffer()).replace(/^\uFEFF/,'');return xml(quick?start(t):t)},
      res:async n=>{const type=IMG[extLow(n)],f=type&&await file(n,200*MB);return f&&new Blob([f],{type})}}
  }
  async function rels(z,part){
    const cut=part.lastIndexOf('/')+1,d=await z.xml(part.slice(0,cut)+'_rels/'+part.slice(cut)+'.rels').catch(()=>null),map=new Map();
    for(const r of all(d,'Relationship'))map.set(at(r,'Id'),{type:String(at(r,'Type')).split('/').pop(),to:at(r,'TargetMode')==='External'?at(r,'Target'):path(part,at(r,'Target'))});
    return map
  }
  const pic=key=>key&&IMG[extLow(key)]?'<img data-r="'+esc(key)+'">':'';
  const wrap=(tag,on,h)=>on&&h?'<'+tag+'>'+h+'</'+tag+'>':h;

  /* --- Word --- */
  async function docx(blob,quick){
    const z=await unzip(blob),root=await rels(z,'');
    const main=[...root.values()].find(r=>r.type==='officeDocument')?.to||'word/document.xml',d=await z.xml(main,quick);if(!d)throw Error('docx');
    const link=await rels(z,main),near=n=>path(main,n),styles=new Map(),nums=new Map(),count=new Map();
    for(const s of all(await z.xml(near('styles.xml')).catch(()=>null),'style')){
      const name=String(at(kid(s,'name'),'val')).toLowerCase(),level=/^(?:heading|titolo) (\d)/.exec(name)?.[1]||(name==='title'?1:name==='subtitle'?2:0);
      const pr=kid(s,'pPr'),out=at(kid(pr,'outlineLvl'),'val'),num=kid(pr,'numPr');
      styles.set(at(s,'styleId'),{level:Math.min(6,+level)||(out!==null&&+out<6?+out+1:0),num:num&&{id:at(kid(num,'numId'),'val'),lvl:+at(kid(num,'ilvl'),'val')||0}})
    }
    const level=l=>({fmt:at(kid(l,'numFmt'),'val'),text:at(kid(l,'lvlText'),'val')||'',start:+(at(kid(l,'start'),'val')??1)});
    const nd=await z.xml(near('numbering.xml')).catch(()=>null),abs=new Map(all(nd,'abstractNum').map(a=>[at(a,'abstractNumId'),new Map(kids(a,'lvl').map(l=>[+at(l,'ilvl'),level(l)]))]));
    for(const n of all(nd,'num')){
      // Le liste con lo stesso modello continuano la numerazione, salvo quelle che dichiarano da dove ripartire.
      const base=at(kid(n,'abstractNumId'),'val'),levels=new Map(abs.get(base)),from=new Map();
      for(const o of kids(n,'lvlOverride')){
        const i=+at(o,'ilvl'),l=kid(o,'lvl'),start=at(kid(o,'startOverride'),'val'),was=levels.get(i);
        if(l)levels.set(i,level(l));else if(was&&start!==null)levels.set(i,{...was,start:+start});
        if(start!==null)from.set(i,+start)
      }
      nums.set(at(n,'numId'),{base,levels,from})
    }
    const alpha=n=>{let s='';for(;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode(97+(n-1)%26)+s;return s};
    const roman=n=>n>9999?String(n):[[1000,'m'],[900,'cm'],[500,'d'],[400,'cd'],[100,'c'],[90,'xc'],[50,'l'],[40,'xl'],[10,'x'],[9,'ix'],[5,'v'],[4,'iv'],[1,'i']].reduce((s,[v,t])=>{while(n>=v){s+=t;n-=v}return s},'');
    const show=(n,f)=>f==='decimalZero'?pad2(n):f==='lowerLetter'?alpha(n):f==='upperLetter'?alpha(n).toUpperCase():f==='lowerRoman'?roman(n):f==='upperRoman'?roman(n).toUpperCase():String(n);
    function mark(id,lvl){
      const num=nums.get(id),list=num?.levels,l=list?.get(lvl);if(!l||l.fmt==='none')return l?'':null;
      if(l.fmt==='bullet')return '•';
      const c=count.get(num.base)||[];if(num.from){for(const i of num.from.keys())c.length=Math.min(c.length,i);num.from=null}
      c[lvl]=(c[lvl]??l.start-1)+1;c.length=lvl+1;count.set(num.base,c);
      return l.text.replace(/%(\d)/g,(_,k)=>{const q=list.get(k-1);return show(c[k-1]??q?.start??1,q?.fmt)})
    }
    const on=(pr,name)=>{const k=kid(pr,name);return !!k&&!['0','false','none'].includes(at(k,'val'))};
    let boxes=[];
    // Ciò che sta in una casella di testo si legge una volta sola, con la casella più esterna.
    const top=(c,name)=>all(c,name).filter(x=>{for(let p=x.parentNode;p&&p!==c;p=p.parentNode)if(p.localName==='txbxContent'||p.localName==='Fallback')return false;return true});
    const cells=(n,name)=>[...n.children].flatMap(c=>c.localName===name?[c]:c.localName==='sdt'?cells(kid(c,'sdtContent')||c,name):c.localName==='customXml'?cells(c,name):[]);
    function run(n){
      let h='';
      for(const c of n.children)switch(c.localName){
        case 't':h+=esc(c.textContent);break;
        case 'tab':h+='\u2003';break;
        case 'noBreakHyphen':h+='-';break;
        case 'br':case 'cr':h+=at(c,'type')==='page'?'':'<br>';break;
        case 'AlternateContent':{const k=kid(c,'Choice')||kid(c,'Fallback');if(k)h+=run(k);break}
        case 'drawing':case 'pict':case 'object':{
          for(const b of [...top(c,'blip'),...top(c,'imagedata')])h+=pic(link.get(at(b,'embed')||at(b,'id'))?.to);
          for(const t of top(c,'txbxContent'))boxes.push(t)
        }
      }
      const pr=kid(n,'rPr');if(on(pr,'vanish'))return '';
      const v=at(kid(pr,'vertAlign'),'val');
      return wrap('sup',v==='superscript',wrap('sub',v==='subscript',wrap('s',on(pr,'strike'),wrap('u',on(pr,'u'),wrap('i',on(pr,'i'),wrap('b',on(pr,'b'),h))))))
    }
    function inline(n){
      let h='';
      for(const c of n.children)switch(c.localName){
        case 'r':h+=run(c);break;
        case 'hyperlink':{const r=link.get(at(c,'id')),t=inline(c);h+=r?'<a href="'+esc(r.to)+'">'+t+'</a>':t;break}
        case 'ins':case 'smartTag':case 'sdtContent':case 'fldSimple':case 'moveTo':h+=inline(c);break;
        case 'sdt':h+=inline(kid(c,'sdtContent')||c);break;
        case 'oMath':case 'oMathPara':h+=esc(all(c,'t').map(t=>t.textContent).join(''))
      }
      return h
    }
    function blocks(n){
      let h='';
      for(const c of n.children)switch(c.localName){
        case 'p':{
          const pr=kid(c,'pPr'),st=styles.get(at(kid(pr,'pStyle'),'val')),np=kid(pr,'numPr');
          const id=np?at(kid(np,'numId'),'val'):st?.num?.id,lvl=np&&kid(np,'ilvl')?+at(kid(np,'ilvl'),'val'):st?.num?.lvl||0;
          const m=id&&id!=='0'?mark(id,lvl):null,own=boxes;boxes=[];
          const t=inline(c),inner=boxes;boxes=own;
          if(t)h+=st?.level?'<h'+st.level+'>'+(m?esc(m)+' ':'')+t+'</h'+st.level+'>':m!==null?'<p data-l="'+Math.min(8,lvl+1)+'"><span>'+esc(m)+'</span>'+t+'</p>':'<p>'+t+'</p>';
          else h+='<p></p>';
          for(const b of inner)h+='<blockquote>'+blocks(b)+'</blockquote>';break
        }
        case 'tbl':h+='<table>'+cells(c,'tr').map(r=>'<tr>'+cells(r,'tc').map(td=>{
          const pr=kid(td,'tcPr'),v=kid(pr,'vMerge');
          return '<td colspan="'+(+at(kid(pr,'gridSpan'),'val')||1)+'">'+(v&&at(v,'val')!=='restart'?'':blocks(td))+'</td>'}).join('')+'</tr>').join('')+'</table>';break;
        case 'sdt':h+=blocks(kid(c,'sdtContent')||c);break;
        case 'ins':case 'moveTo':case 'customXml':h+=blocks(c);break;
        case 'AlternateContent':{const k=kid(c,'Choice')||kid(c,'Fallback');if(k)h+=blocks(k)}
      }
      return h
    }
    let html=blocks(all(d,'body')[0]);
    const notes=all(await z.xml(near('footnotes.xml')).catch(()=>null),'footnote').filter(n=>!at(n,'type')).map(blocks).join('');
    if(notes)html+='<hr>'+notes;
    return {html,res:z.res}
  }

  /* --- PowerPoint --- */
  async function pptx(blob){
    const z=await unzip(blob),root=await rels(z,''),main=[...root.values()].find(r=>r.type==='officeDocument')?.to||'ppt/presentation.xml';
    const d=await z.xml(main);if(!d)throw Error('pptx');
    const link=await rels(z,main);let html='',n=0;
    const words=body=>kids(body,'p').map(p=>[...p.children].map(r=>r.localName==='br'?'<br>':r.localName==='r'||r.localName==='fld'?wrap('i',at(kid(r,'rPr'),'i')==='1',wrap('b',at(kid(r,'rPr'),'b')==='1',esc(kid(r,'t')?.textContent||''))):'').join(''));
    function shapes(tree,map){
      let h='';
      for(const s of tree?.children||[])switch(s.localName){
        case 'sp':{
          const type=at(all(kid(s,'nvSpPr'),'ph')[0],'type'),body=kid(s,'txBody');if(['sldNum','dt','ftr'].includes(type)||!body)break;
          const lines=words(body).filter(Boolean);if(!lines.length)break;
          h+=type==='title'||type==='ctrTitle'?'<h2>'+lines.join('<br>')+'</h2>':lines.map(l=>'<p>'+l+'</p>').join('');break
        }
        case 'pic':h+=pic(map.get(at(all(s,'blip')[0],'embed'))?.to);break;
        case 'grpSp':h+=shapes(s,map);break;
        case 'graphicFrame':for(const t of all(s,'tbl'))h+='<table>'+kids(t,'tr').map(r=>'<tr>'+kids(r,'tc').map(c=>'<td>'+words(kid(c,'txBody')).join('<br>')+'</td>').join('')+'</tr>').join('')+'</table>';break;
        case 'AlternateContent':h+=shapes(kid(s,'Choice')||kid(s,'Fallback'),map)
      }
      return h
    }
    for(const s of all(d,'sldId')){
      const id=[...s.attributes].find(a=>a.localName==='id'&&a.namespaceURI)?.value,part=link.get(id)?.to;n++;
      const sd=part&&await z.xml(part).catch(()=>null);if(!sd)continue;
      html+='<section><small>Diapositiva '+n+'</small>'+shapes(all(sd,'spTree')[0],await rels(z,part))+'</section>'
    }
    return {html,res:z.res}
  }

  /* --- OpenDocument: testi e presentazioni --- */
  const sealed=async z=>!!(await z.text('META-INF/manifest.xml').catch(()=>''))?.includes('encryption-data');
  // Solo le righe della tabella stessa, non quelle delle tabelle dentro le celle.
  const tableRows=n=>[...n.children].flatMap(c=>c.localName==='table-row'?[c]:/^table-(header-rows|rows|row-group)$/.test(c.localName)?tableRows(c):[]);
  async function odf(blob,quick){
    const z=await unzip(blob);if(await sealed(z))throw Error('password');
    const d=await z.xml('content.xml',quick);if(!d)throw Error('odf');
    const look=new Map();
    for(const s of [...all(d,'style'),...all(await z.xml('styles.xml').catch(()=>null),'style')]){
      const p=kid(s,'text-properties');look.set(at(s,'name'),{b:at(p,'font-weight')==='bold',i:at(p,'font-style')==='italic'})
    }
    const styled=(n,h)=>{const s=look.get(at(n,'style-name'));return wrap('b',s?.b,wrap('i',s?.i,h))};
    function flow(n){
      let h='';
      for(const c of n.childNodes){
        if(c.nodeType===3){h+=esc(c.data.replace(/\s+/g,' '));continue}
        if(c.nodeType!==1)continue;
        switch(c.localName){
          case 'h':{const l=Math.min(6,Math.max(1,+at(c,'outline-level')||1));h+='<h'+l+'>'+flow(c)+'</h'+l+'>';break}
          case 'p':h+='<p>'+styled(c,flow(c))+'</p>';break;
          case 'span':h+=styled(c,flow(c));break;
          case 'a':h+='<a href="'+esc(at(c,'href')||'')+'">'+flow(c)+'</a>';break;
          case 's':h+='\u00a0'.repeat(Math.min(200,+at(c,'c')||1));break;
          case 'tab':h+='\u2003';break;
          case 'line-break':h+='<br>';break;
          case 'list':h+='<ul>'+kids(c,'list-header').concat(kids(c,'list-item')).map(i=>'<li>'+flow(i)+'</li>').join('')+'</ul>';break;
          case 'table':h+='<table>'+tableRows(c).slice(0,2000).map(r=>'<tr>'+[...r.children].filter(t=>t.localName==='table-cell').slice(0,60).map(t=>'<td colspan="'+(+at(t,'number-columns-spanned')||1)+'" rowspan="'+(+at(t,'number-rows-spanned')||1)+'">'+flow(t)+'</td>').join('')+'</tr>').join('')+'</table>';break;
          case 'image':if(!kids(n,'image').slice(0,[...kids(n,'image')].indexOf(c)).some(i=>pic(at(i,'href'))))h+=pic(at(c,'href'));break;
          case 'page':h+='<section><small>Diapositiva '+(all(d,'page').indexOf(c)+1)+'</small>'+flow(c)+'</section>';break;
          case 'title':case 'desc':if(!/svg/.test(c.namespaceURI))h+=flow(c);break;
          case 'annotation':case 'tracked-changes':case 'notes':case 'sequence-decls':case 'forms':break;
          default:h+=flow(c)
        }
      }
      return h
    }
    const body=all(d,'body')[0];if(!body)throw Error('odf');
    return {html:flow(body),res:z.res}
  }

  /* --- EPUB --- */
  // In XHTML questi elementi possono chiudersi da soli; letti come HTML nasconderebbero il resto del capitolo.
  const EMPTY=/<(title|script|style|iframe|textarea|noscript)\b([^<>]*)\/>/gi;
  async function epub(blob,coverOnly){
    const z=await unzip(blob),opf=at(all(await z.xml('META-INF/container.xml'),'rootfile')[0],'full-path'),d=await z.xml(opf);if(!d)throw Error('epub');
    const files=new Map(all(d,'item').map(i=>[at(i,'id'),{to:path(opf,at(i,'href')),type:at(i,'media-type'),props:at(i,'properties')||''}]));
    // Alcuni libri offuscano solo i caratteri tipografici: il testo resta leggibile.
    const locked=new Set(all(await z.xml('META-INF/encryption.xml').catch(()=>null),'CipherReference').map(r=>path('',at(r,'URI'))));
    const cover=[...files.values()].find(f=>f.props.includes('cover-image'))||files.get(at(all(d,'meta').find(m=>at(m,'name')==='cover'),'content'));
    const front=cover&&(()=>z.res(cover.to));if(coverOnly)return {cover:front};
    let html='',partial=false;
    for(const ref of all(d,'itemref')){
      const f=files.get(at(ref,'idref'));if(!f)continue;
      if(locked.has(f.to))throw Error('drm');
      if(html.length>8*MB){partial=true;break}
      const page=new DOMParser().parseFromString((await z.text(f.to).catch(()=>null)||'').replace(EMPTY,'<$1$2></$1>'),'text/html');
      for(const im of page.querySelectorAll('img,image')){
        const src=im.getAttribute('src')||im.getAttribute('href')||im.getAttribute('xlink:href');
        const to=page.createElement('img');if(/^data:/i.test(src))to.src=src;else to.setAttribute('data-r',path(f.to,src));(im.closest('svg')||im).replaceWith(to)
      }
      html+='<section>'+(page.body?.innerHTML||'')+'</section>'
    }
    if(!html)throw Error('epub');
    return {html,partial,res:z.res,cover:front}
  }

  /* --- RTF --- */
  function rtfHtml(s,pics=[]){
    const SKIP=new Set('fonttbl colortbl stylesheet info pict object header headerl headerr headerf footer footerl footerr footerf themedata colorschememapping datastore latentstyles listtable listoverridetable rsidtbl generator xmlnstbl fldinst filetbl revtbl bkmkstart bkmkend nonshppict shpinst mhtmltag'.split(' '));
    const page=/\\ansicpg(\d+)/.exec(s)?.[1],dec=(()=>{try{return new TextDecoder('windows-'+(page||1252))}catch(e){return new TextDecoder('windows-1252')}})();
    const CHAR={emdash:'—',endash:'–',lquote:'‘',rquote:'’',ldblquote:'“',rdblquote:'”',bullet:'•',tab:'\u2003',line:'\n',emspace:'\u2003',enspace:'\u2002',cell:'\u2003'};
    let st={skip:false,b:false,i:false,uc:1},drop=0,out='',line='',half='',bytes=[];const stack=[];
    const flush=()=>{if(bytes.length){const t=dec.decode(new Uint8Array(bytes));bytes=[];add(t)}};
    // I punti elenco dei font Symbol e Wingdings stanno nella zona privata di Unicode.
    const add=t=>{t=t.replace(/[\uf000-\uf0ff]/g,'•');if(!st.skip)line+=wrap('b',st.b,wrap('i',st.i,esc(t).replace(/\n/g,'<br>')))};
    const para=()=>{flush();if(!st.skip){out+='<p>'+line+'</p>';line=''}};
    const re=/\\([a-z]+)(-?\d+)? ?|\\'([0-9a-f]{2})|\\([^a-z])|([{}])|[\r\n]+|([^\\{}\r\n]+)/gi;
    for(let m;m=re.exec(s);){
      if(m[3]){if(drop)drop--;else bytes.push(parseInt(m[3],16));continue}
      if(m[1]!=='u')flush();
      if(m[5]==='{'){stack.push({...st});st.pict=null}
      else if(m[5]==='}'){
        if(st.pict?.type&&pics.length<300){const h=st.pict.hex,b=new Uint8Array(h.length>>1);for(let i=0;i<b.length;i++)b[i]=parseInt(h.substr(i*2,2),16);line+='<img data-r="'+pics.length+'">';pics.push(new Blob([b],{type:st.pict.type}))}
        st=stack.pop()||st;drop=0}
      else if(m[6]!==undefined&&st.pict){st.pict.hex+=m[6].replace(/[^0-9a-f]/gi,'')}
      else if(m[6]!==undefined){let t=m[6];if(drop){const k=Math.min(drop,t.length);t=t.slice(k);drop-=k}if(t)add(t)}
      else if(m[4]!==undefined){
        if(m[4]==='*')st.skip=true;else if(m[4]==='~')add('\u00a0');else if(m[4]==='_')add('-');else if(m[4]==='\n'||m[4]==='\r')para();else if('\\{}'.includes(m[4]))add(m[4])
      }else if(m[1]){
        const w=m[1],n=m[2]===undefined?null:+m[2];
        if(w==='bin'){re.lastIndex+=Math.max(0,n||0);continue}
        if(w==='nonshppict')st.old=true;
        if(w==='pict'&&!st.old)st.pict={hex:'',type:''};
        else if(st.pict&&(w==='pngblip'||w==='jpegblip'))st.pict.type=w==='pngblip'?'image/png':'image/jpeg';
        if(SKIP.has(w))st.skip=true;
        else if(w==='par'||w==='sect'||w==='page'||w==='row')para();
        else if(w==='b'||w==='i')st[w]=n!==0;
        else if(w==='plain')st.b=st.i=false;
        else if(w==='uc')st.uc=n??1;
        else if(w==='u'){
          // Un'emoji arriva in due metà: si scrive intera, o il grassetto la spezzerebbe.
          const c=String.fromCharCode(n<0?n+65536:n);flush();
          if(/[\ud800-\udbff]/.test(c))half=c;else{add(/[\udc00-\udfff]/.test(c)?half+c:c);half=''}
          drop=st.uc
        }
        else if(CHAR[w])add(CHAR[w])
      }
    }
    flush();if(line)out+='<p>'+line+'</p>';
    return out
  }
  async function latin(blob){
    const b=new Uint8Array(await blob.arrayBuffer());let s='';
    for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode.apply(null,b.subarray(i,i+32768));
    return s
  }

  /* --- email --- */
  const words2047=s=>String(s||'').replace(/(?:=\?[^?]+\?[bq]\?[^?]*\?=\s*)+/gi,all=>{
    // Parole vicine con la stessa codifica si uniscono prima di leggerle: alcuni programmi le dividono a metà di una lettera.
    const runs=[];
    try{
      for(const [,cs,how,t] of all.matchAll(/=\?([^?*]+)[^?]*\?([bq])\?([^?]*)\?=/gi)){
        const raw=how.toLowerCase()==='b'?atob(t.replace(/\s/g,'')):t.replace(/_/g,' ').replace(/=([0-9a-f]{2})/gi,(_,h)=>String.fromCharCode(parseInt(h,16))),last=runs[runs.length-1];
        if(last?.cs===cs.toLowerCase())last.raw+=raw;else runs.push({cs:cs.toLowerCase(),raw})
      }
      return runs.map(r=>charset(byteString(r.raw),r.cs)).join('')+/\s*$/.exec(all)[0]
    }catch(e){return all}});
  function mimePart(s){
    // Una parte senza intestazioni inizia con la riga vuota.
    const cut=/^\r?\n|\r?\n\r?\n/.exec(s),head=(cut?s.slice(0,cut.index):s).replace(/\r?\n[ \t]+/g,' '),body=cut?s.slice(cut.index+cut[0].length):'',h=new Map();
    // Le intestazioni moderne possono contenere UTF-8 senza codifica.
    for(const l of head.split(/\r?\n/)){const k=l.indexOf(':');if(k>0&&!h.has(l.slice(0,k).toLowerCase()))h.set(l.slice(0,k).toLowerCase(),/[\x80-\xff]/.test(l)?charset(byteString(l.slice(k+1).trim())):l.slice(k+1).trim())}
    const par=(v,name)=>{
      const all=[...String(v||'').matchAll(new RegExp(';\\s*'+name+'(\\*\\d*\\*?)?\\s*=\\s*("(?:[^"\\\\]|\\\\.)*"|[^;]*)','gi'))];if(!all.length)return '';
      // Con entrambe le forme del nome vale quella estesa, che conserva gli accenti.
      const ext=all.filter(p=>p[1]),parts=ext.length?ext:all.slice(0,1);
      let t=parts.map(p=>p[2].trim().replace(/^"|"$/g,'').replace(/\\(.)/g,'$1')).join('');
      if(parts[0][1]?.endsWith('*')){const m=/^([^']*)'[^']*'(.*)$/.exec(t);try{t=charset(byteString((m?m[2]:t).replace(/%([0-9a-f]{2})/gi,(_,x)=>String.fromCharCode(parseInt(x,16)))),m?.[1])}catch(e){}}
      return words2047(t)
    };
    const ct=h.get('content-type')||'text/plain',cd=h.get('content-disposition')||'';
    return {h,body,type:ct.split(';')[0].trim().toLowerCase(),charset:par(ct,'charset'),boundary:par(ct,'boundary'),name:par(cd,'filename')||par(ct,'name'),attached:/^\s*attachment/i.test(cd)}
  }
  function mimeBytes(p){
    const how=(p.h.get('content-transfer-encoding')||'').toLowerCase();
    if(how==='base64'){const t=p.body.replace(/[^A-Za-z0-9+/]/g,'');return byteString(atob(t.slice(0,t.length-(t.length%4===1?1:0))))}
    if(how==='quoted-printable')return byteString(p.body.split('\n').map(l=>{let n=l.length;while(n&&' \t\r'.includes(l[n-1]))n--;return l.slice(0,n)}).join('\r\n').replace(/=\r\n/g,'').replace(/=([0-9a-f]{2})/gi,(_,h)=>String.fromCharCode(parseInt(h,16))));
    return byteString(p.body)
  }
  const mailHead=(subject,rows)=>'<h2>'+esc(subject||'Senza oggetto')+'</h2>'+rows.filter(r=>r[1]).map(r=>'<p><small>'+r[0]+': '+esc(r[1])+'</small></p>').join('')+'<hr>';
  const plain=t=>t.split(/\r?\n/).map(l=>'<p>'+esc(l)+'</p>').join('');
  async function eml(blob){
    const root=mimePart(await latin(blob)),files=[],cid=new Map(),shown=[];let n=0;
    const save=p=>{const ext={'message/rfc822':'eml','text/calendar':'ics','text/html':'html','text/plain':'txt','application/pdf':'pdf'}[p.type]||IMG[p.type.split('/')[1]]&&p.type.split('/')[1]||'bin';
      files.push(new File([mimeBytes(p)],(p.name||'Allegato '+(files.length+1)+'.'+ext).replace(/[\\/]/g,'_'),{type:p.type}))};
    // Il corpo è la somma delle parti nel loro ordine; solo tra alternative si sceglie, preferendo l'HTML.
    const body=(function walk(p,depth){
      const none={h:''};if(++n>500||depth>20)return none;
      if(p.type.startsWith('multipart/')&&p.boundary){
        const b='--'+p.boundary,got=[];let from=p.body.startsWith(b)?0:p.body.indexOf('\n'+b)+1;if(!from&&!p.body.startsWith(b))return none;
        for(;;){
          const start=p.body.indexOf('\n',from)+1;if(!start||p.body.startsWith(b+'--',from))break;
          let end=p.body.indexOf('\n'+b,start-1);const last=end<0;if(last)end=p.body.length;
          got.push(walk(mimePart(p.body.slice(start,Math.max(start,end)).replace(/\r$/,'')),depth+1));if(last)break;from=end+1
        }
        if(p.type!=='multipart/alternative')return {h:got.map(x=>x.h).join(''),rich:got.some(x=>x.rich)};
        const full=got.filter(x=>x.h);return full.filter(x=>x.rich).pop()||full.pop()||none
      }
      const id=(p.h.get('content-id')||'').replace(/[<>\s]/g,'');
      if(id&&p.type.startsWith('image/')){cid.set(id,new Blob([mimeBytes(p)],{type:p.type}));if(!p.attached){shown.push([id,p]);return none}}
      if(p.attached||p.name||!p.type.startsWith('text/')||p.type==='text/calendar'){save(p);return none}
      const bytes=mimeBytes(p),ascii=!p.charset||/^(us-)?ascii$/i.test(p.charset);let t;try{t=new TextDecoder(ascii?'utf-8':p.charset,{fatal:ascii}).decode(bytes)}catch(e){t=ansi.decode(bytes)}
      if(p.type==='text/html')return {h:t,rich:true};if(p.type==='text/plain')return {h:plain(t)};save(p);return none
    })(root,0).h;
    if(!root.h.size)throw Error('eml');
    const used=unescaped(body);for(const [id,p] of shown)if(!used.includes('cid:'+id))save(p);
    const g=k=>words2047(root.h.get(k)),when=new Date(g('date'));
    return {html:mailHead(g('subject'),[['Da',g('from')],['A',g('to')],['Cc',g('cc')],['Data',isNaN(when)?g('date'):when.toLocaleString(LC,{dateStyle:'long',timeStyle:'short'})]])+body,files,res:async k=>cid.get(k)}
  }

  /* --- vecchi file Office ed Outlook: contenitore a settori --- */
  async function compound(blob){
    const d=new DataView(await blob.arrayBuffer()),u=new Uint8Array(d.buffer);
    if(d.byteLength<512||d.getUint32(0)!==0xd0cf11e0)throw Error('cfb');
    const size=1<<d.getUint16(30,true),mini=1<<d.getUint16(32,true),cutoff=d.getUint32(56,true),per=size/4,END=0xfffffffa,where=n=>(n+1)*size;
    const fat=[],max=Math.ceil(u.length/size),table=[];
    for(let i=0;i<109;i++)table.push(d.getUint32(76+i*4,true));
    for(let s=d.getUint32(68,true),k=0;s<END&&k<max;k++){for(let i=0;i<per-1;i++)table.push(d.getUint32(where(s)+i*4,true));s=d.getUint32(where(s)+(per-1)*4,true)}
    for(const s of table)if(s<END&&where(s)+size<=u.length)for(let i=0;i<per;i++)fat.push(d.getUint32(where(s)+i*4,true));
    const chain=(s,length=Infinity)=>{const parts=[];for(let k=0;s<END&&k<max&&k*size<length;k++){parts.push(u.subarray(where(s),where(s)+size));s=fat[s]??END}return parts};
    const join=(parts,length)=>{const total=parts.reduce((a,p)=>a+p.length,0),o=new Uint8Array(total);let p=0;for(const x of parts){o.set(x,p);p+=x.length}return length<total?o.subarray(0,length):o};
    const dir=join(chain(d.getUint32(48,true))),dv=new DataView(dir.buffer),mfat=join(chain(d.getUint32(60,true))),mv=new DataView(mfat.buffer),nodes=[];
    for(let p=0;p+128<=dir.length;p+=128){
      const len=Math.min(64,dv.getUint16(p+64,true));let name='';for(let i=0;i+2<len;i+=2)name+=String.fromCharCode(dv.getUint16(p+i,true));
      nodes.push({name,type:dir[p+66],left:dv.getUint32(p+68,true),right:dv.getUint32(p+72,true),child:dv.getUint32(p+76,true),start:dv.getUint32(p+116,true),size:dv.getUint32(p+120,true)})
    }
    const small=nodes[0]?join(chain(nodes[0].start)):new Uint8Array(),tree=new Map(),seen=new Set();
    (function walk(i,base){
      const n=nodes[i];if(!n||seen.has(i))return;seen.add(i);walk(n.left,base);walk(n.right,base);
      if(n.type===2)tree.set(base+n.name,n);else if(n.type===1)walk(n.child,base+n.name+'/')
    })(nodes[0]?.child,'');
    const read=n=>{
      if(n.size>=cutoff)return join(chain(n.start,n.size),n.size);
      const parts=[];for(let s=n.start,k=0;s<END&&k*mini<Math.min(n.size,small.length);k++){parts.push(small.subarray(s*mini,(s+1)*mini));s=s*4+4<=mfat.length?mv.getUint32(s*4,true):END}
      return join(parts,n.size)
    };
    return {names:[...tree.keys()],get:name=>tree.has(name)?read(tree.get(name)):null}
  }
  const wide=new TextDecoder('utf-16le'),ansi=new TextDecoder('windows-1252');
  const control=t=>t.replace(/\x13[^\x13\x14\x15]*\x14/g,'').replace(/\x13[^\x13\x15]*\x15/g,'').replace(/\x0b/g,'\n').replace(/[\x07\x0c]/g,'\r').replace(/[\x00-\x08\x0e-\x1f]/g,'');
  async function doc(blob){
    const c=await compound(blob),w=c.get('WordDocument');if(!w)throw Error('doc');
    const d=new DataView(w.buffer,w.byteOffset,w.byteLength),flags=d.getUint16(10,true);if(flags&256)throw Error('password');
    const t=c.get(flags&512?'1Table':'0Table');if(!t||d.getUint16(2,true)<193)throw Error('doc');
    const v=new DataView(t.buffer,t.byteOffset,t.byteLength);let p=d.getUint32(0x1a2,true);const end=p+d.getUint32(0x1a6,true);
    while(p<end&&t[p]===1)p+=3+v.getUint16(p+1,true);
    if(t[p]!==2)throw Error('doc');
    const n=(v.getUint32(p+1,true)-4)/12,cp=i=>v.getUint32(p+5+i*4,true),main=d.getUint32(0x4c,true);let text='';
    for(let i=0;i<n;i++){
      const from=cp(i),len=Math.min(cp(i+1),main)-from;if(len<=0)break;
      const fc=v.getUint32(p+5+(n+1)*4+i*8+2,true),one=fc&0x40000000,at=one?(fc&0x3fffffff)/2:fc;
      text+=(one?ansi:wide).decode(w.subarray(at,at+len*(one?1:2)))
    }
    return {html:control(text).split('\r').map(l=>'<p>'+esc(l).replace(/\n/g,'<br>')+'</p>').join('')}
  }
  async function ppt(blob){
    const c=await compound(blob),s=c.get('PowerPoint Document'),cur=c.get('Current User');if(!s||!cur)throw Error('ppt');
    const d=new DataView(s.buffer,s.byteOffset,s.byteLength),cv=new DataView(cur.buffer,cur.byteOffset,cur.byteLength);
    if(cv.getUint32(12,true)===0xf3d1c4df)throw Error('password');
    // L'ultima versione di ogni parte: il file conserva anche quelle superate.
    const parts=new Map();let edit=cv.getUint32(16,true),docId=0;
    for(let k=0;k<1000&&edit&&edit+36<=s.length;k++){
      docId||=d.getUint32(edit+24,true);
      let p=d.getUint32(edit+20,true);const end=p+8+d.getUint32(p+4,true);p+=8;
      while(p<end){const h=d.getUint32(p,true);p+=4;for(let i=0;i<h>>>20;i++,p+=4)if(!parts.has((h&0xfffff)+i))parts.set((h&0xfffff)+i,d.getUint32(p,true))}
      edit=d.getUint32(edit+16,true)
    }
    const visit=(p,end,f)=>{while(p+8<=end){const h=d.getUint16(p,true),type=d.getUint16(p+2,true),len=d.getUint32(p+4,true);if(f(type,p+8,len,h>>4)!==false&&(h&15)===15)visit(p+8,Math.min(end,p+8+len),f);p+=8+len}};
    const words=(type,p,len)=>type===4000?wide.decode(s.subarray(p,p+len)):type===4008?ansi.decode(s.subarray(p,p+len)):'';
    const at=parts.get(docId);if(at===undefined)throw Error('ppt');
    const slides=[];
    visit(at,at+8+d.getUint32(at+4,true),(type,p,len,inst)=>{
      if(type===4080&&inst!==0)return false;
      if(type===1011)slides.push({ref:d.getUint32(p,true),text:[]});
      const t=words(type,p,len);if(t&&slides.length)slides.at(-1).text.push(t)
    });
    for(const q of slides){const p=parts.get(q.ref);if(p!==undefined)visit(p,p+8+d.getUint32(p+4,true),(type,a,len)=>{const t=words(type,a,len);if(t&&!q.text.includes(t))q.text.push(t)})}
    return {html:slides.map((q,i)=>'<section><small>Diapositiva '+(i+1)+'</small>'+q.text.map((t,k)=>control(t).split('\r').filter(l=>l.trim()).map(l=>k?'<p>'+esc(l).replace(/\n/g,'<br>')+'</p>':'<h2>'+esc(l)+'</h2>').join('')).join('')+'</section>').join('')}
  }
  /* RTF compresso di Outlook (MS-OXRTFCP). */
  function lzfu(b){
    const d=new DataView(b.buffer,b.byteOffset,b.byteLength),size=d.getUint32(4,true);if(d.getUint32(8,true)===0x414c454d)return ansi.decode(b.subarray(16));
    const seed='{\\rtf1\\ansi\\mac\\deff0\\deftab720{\\fonttbl;}{\\f0\\fnil \\froman \\fswiss \\fmodern \\fscript \\fdecor MS Sans SerifSymbolArialTimes New RomanCourier{\\colortbl\\red0\\green0\\blue0\r\n\\par \\pard\\plain\\f0\\fs20\\b\\i\\u\\tab\\tx';
    const ring=new Uint8Array(4096);ring.set(byteString(seed));let w=seed.length,p=16,s='';
    const put=c=>{ring[w]=c;w=(w+1)&4095;s+=String.fromCharCode(c)};
    while(p<b.length&&s.length<size){
      const f=b[p++];
      for(let i=0;i<8&&p<b.length;i++){
        if(!(f>>i&1)){put(b[p++]);continue}
        const h=b[p]<<8|b[p+1];p+=2;let from=h>>4;if(from===w)return s;
        for(let k=0;k<(h&15)+2;k++){put(ring[from]);from=(from+1)&4095}
      }
    }
    return s
  }
  async function msg(blob){
    const c=await compound(blob),text=(base,id)=>{const u=c.get(base+'__substg1.0_'+id+'001F'),a=u?null:c.get(base+'__substg1.0_'+id+'001E');return (u?wide.decode(u):a?ansi.decode(a):'').replace(/\0+$/,'')};
    if(!c.names.some(n=>n.startsWith('__substg1.0_')))throw Error('msg');
    const props=c.get('__properties_version1.0');let when='';
    if(props){const d=new DataView(props.buffer,props.byteOffset,props.byteLength);for(const id of [0x0e060040,0x00390040])for(let p=32;p+16<=props.length;p+=16)if(!when&&d.getUint32(p,true)===id){const t=Number(d.getBigUint64(p+8,true)/10000n)-11644473600000;if(t>0)when=new Date(t).toLocaleString(LC,{dateStyle:'long',timeStyle:'short'})}}
    const files=[],cid=new Map(),lost=[];
    for(const base of new Set(c.names.map(n=>/^__attach[^/]*\//.exec(n)?.[0]).filter(Boolean))){
      const data=c.get(base+'__substg1.0_37010102');if(!data){lost.push(text(base,'3001')||text(base,'3704')||'Messaggio');continue}
      const f=new File([data],(text(base,'3707')||text(base,'3704')||'Allegato '+(files.length+1)).replace(/[\\/]/g,'_'),{type:text(base,'370E')});files.push(f);
      const id=text(base,'3712');if(id&&IMG[extLow(f.name)])cid.set(id,new Blob([f],{type:IMG[extLow(f.name)]}))
    }
    const raw=c.get('__substg1.0_10130102'),rtf=c.get('__substg1.0_10090102'),t=text('','1000');
    const head=raw?ansi.decode(raw.subarray(0,2000)):'',name=text('','0C1A'),mail=text('','5D01')||text('','0C1F');
    const html=raw?charset(raw,/charset=["']?([\w-]+)/i.exec(head)?.[1]):text('','1013')||(t?plain(t):rtf?rtfHtml(lzfu(rtf)):'');
    return {html:mailHead(text('','0037'),[['Da',name+(mail.includes('@')&&mail!==name?' <'+mail+'>':'')],['A',text('','0E04')],['Cc',text('','0E03')],['Data',when]])+(lost.length?'<p><small>Messaggi allegati che qui non si aprono: '+esc(lost.join(', '))+'</small></p>':'')+html,files,res:async k=>cid.get(k)}
  }

  /* --- fogli di calcolo --- */
  const ROWS=20000,COLS=200;
  async function sheets(blob,alive,max=ROWS){
    const head=new Uint8Array(await blob.slice(0,1024).arrayBuffer()),start=ansi.decode(head),zip=start.startsWith('PK');
    // ODS, e pagine o testi salvati come .xls, contengono già i numeri scritti come si vedono.
    const ods=zip&&start.slice(30,120).includes('opendocument'),raw=!zip&&!head.some(b=>b<9)&&!start.startsWith('ID;')&&!start.includes('schemas-microsoft-com:office:spreadsheet');
    if(zip&&await unzip(blob).then(sealed,()=>false))throw Error('password');
    const file=await blob.arrayBuffer();
    return inWorker({js:[XLSX_LIB],data:{file,raw,ods},move:[file],alive,limit:90,job:`async({file,raw,ods})=>{
      let wb;try{wb=XLSX.read(new Uint8Array(file),{dense:true,cellFormula:false,cellHTML:false,cellNF:true,...(raw?{raw}:{}),sheetRows:${max+1}})}
      catch(e){throw Error(/password|encrypt/i.test(e&&e.message)?'password':'xlsx')}
      const info=wb.Workbook&&wb.Workbook.Sheets||[];
      return {out:wb.SheetNames.filter((n,i)=>!(info[i]&&info[i].Hidden)).map(name=>{
        const ws=wb.Sheets[name];if(!ws||!ws['!ref'])return {name,rows:[]};
        const r=XLSX.utils.decode_range(ws['!ref']),partial=XLSX.utils.decode_range(ws['!fullref']||ws['!ref']).e.r>r.e.r||r.e.r-r.s.r>=${ROWS}||r.e.c-r.s.c>=${COLS};r.e.c=Math.min(r.e.c,r.s.c+${COLS-1});r.e.r=Math.min(r.e.r,r.s.r+${ROWS-1});
        // I numeri si scrivono all'italiana: la libreria conosce solo il punto per i decimali.
        // Le date nel formato breve di Excel seguono la lingua del computer; la libreria le scrive con il mese davanti.
        const days=c=>/^m\\/d\\/yy(yy)?(\\\\? h:mm)?$/.exec(c.z===14?'m/d/yy':c.z===22?'m/d/yy h:mm':c.z||'');
        const y1904=!!(wb.Workbook&&wb.Workbook.WBProps&&wb.Workbook.WBProps.date1904);
        if(!raw&&!ods)for(const row of ws['!data']||[])for(const c of row||[])if(c&&c.t==='n'&&days(c)&&LC!=='en-US')c.w=XLSX.SSF.format('dd/mm/yyyy'+(days(c)[2]?' hh:mm':''),c.v,{date1904:y1904});else if(!EN&&c&&c.t==='n'&&/\\d[.,]\\d/.test(c.w)&&!/[:\\/]/.test(c.w)&&!/[ymdhs]/i.test(String(c.z||'').replace(/"[^"]*"|\\[[^\\]]*\\]|\\\\.|General/g,'')))c.w=c.w.replace(/[.,]/g,x=>x==='.'?',':'.');
        const IT={January:'gennaio',February:'febbraio',March:'marzo',April:'aprile',May:'maggio',June:'giugno',July:'luglio',August:'agosto',September:'settembre',October:'ottobre',November:'novembre',December:'dicembre',
          Monday:'lunedì',Tuesday:'martedì',Wednesday:'mercoledì',Thursday:'giovedì',Friday:'venerdì',Saturday:'sabato',Sunday:'domenica',
          Jan:'gen',Feb:'feb',Mar:'mar',Apr:'apr',Jun:'giu',Jul:'lug',Aug:'ago',Sep:'set',Oct:'ott',Nov:'nov',Dec:'dic',Mon:'lun',Tue:'mar',Wed:'mer',Thu:'gio',Fri:'ven',Sat:'sab',Sun:'dom'};
        if(!raw&&!EN)for(const row of ws['!data']||[])for(const c of row||[])if(c&&c.t==='n'&&c.w&&/mmm|ddd/i.test(c.z||''))c.w=c.w.replace(/[A-Z][a-z]{2,8}/g,m=>c.z.toLowerCase().includes('mmm')&&m==='May'&&!/mmmm/i.test(c.z)?'mag':IT[m]||m);
        const rows=XLSX.utils.sheet_to_json(ws,{header:1,raw:false,defval:'',range:r});
        while(rows.length&&rows[rows.length-1].every(v=>v===''))rows.pop();
        return {name,rows,partial}
      })}
    }`})
  }
  /* CSV: il separatore è quello che dà lo stesso numero di colonne in quasi tutte le prime righe: la prima può essere un titolo. */
  function csv(text,partial){
    if(!text.includes('\n'))text=text.replace(/\r/g,'\n');   // vecchi file per Mac
    const given=/^\ufeff?sep=(.)\r?\n/i.exec(text);           // riga con cui Excel dichiara il separatore
    if(given)text=text.slice(given[0].length);
    const all=['\t',';',',','|'],lines=text.slice(0,50000).replace(/"[^"]*"/g,'').split(/\r?\n/).filter(l=>l.trim()).slice(0,20);
    const steady=s=>{const n=new Map();for(const l of lines){const k=l.split(s).length;if(k>1)n.set(k,(n.get(k)||0)+1)}return Math.max(0,...n.values())/lines.length};
    const score=all.map(steady),sep=given?.[1]||all[score.findIndex(s=>s>=.6)]||all[score.indexOf(Math.max(...score))];
    const rows=[];let row=[],v='',q=false,open=null,stray=0;
    for(let i=text.charCodeAt(0)===0xfeff?1:0;;i++){
      if(i>=text.length){
        // Virgolette mai chiuse, come in "5 pollici: si torna lì e valgono come testo, o tutto il resto finirebbe in una cella.
        if(!q||partial||stray>=50)break;
        stray++;i=open.i;rows.length=open.rows;row=open.row;v='"';q=false;continue
      }
      const c=text[i];
      if(q){if(c!=='"')v+=c;else if(text[i+1]==='"'){v+='"';i++}else q=false}
      else if(c==='"'&&!v){q=true;open={i,rows:rows.length,row:row.slice()}}
      else if(c===sep){row.push(v);v=''}
      else if(c==='\n'){row.push(v.replace(/\r$/,''));v='';rows.push(row);row=[]}
      else v+=c
    }
    // Un testo tagliato finisce a metà di una riga.
    if((v||row.length)&&!partial){row.push(v);rows.push(row)}
    return rows
  }

  /* --- documento firmato (CAdES) --- */
  async function unsigned(blob,name){
    let u=new Uint8Array(await blob.arrayBuffer());
    if(u[0]!==0x30){const t=ansi.decode(u).replace(/-----[^-]+-----/g,'').replace(/\s/g,'');u=byteString(atob(t))}
    const node=p=>{
      const tag=u[p++];if((tag&31)===31)throw Error('p7m');
      let len=u[p++];if(len===128)return {tag,at:p,end:-1};
      if(len>128){let k=len&127;len=0;while(k--)len=len*256+u[p++]}
      if(!(p+len<=u.length))throw Error('p7m');
      return {tag,at:p,end:p+len}
    };
    // Con lunghezza indefinita il contenuto finisce al primo doppio zero dello stesso livello.
    function* each(n){let p=n.at;while(n.end<0?u[p]||u[p+1]:p<n.end){const c=node(p);yield c;p=after(c)}n.stop=n.end<0?p+2:n.end}
    const after=n=>{if(n.end>=0)return n.end;if(n.stop===undefined)for(const c of each(n));return n.stop};
    const bytes=n=>n.tag&32?[...each(n)].flatMap(bytes):[u.subarray(n.at,n.end)];
    const [oid,wrapped]=each(node(0));
    if(oid?.tag!==6||[...u.subarray(oid.at,oid.end)].join()!=='42,134,72,134,247,13,1,7,2'||!wrapped)throw Error('p7m');
    const [signed]=each(wrapped),parts=[...each(signed)],[,content]=each(parts[2]);
    if(!content)throw Error('staccata');
    const [data]=each(content),out=new Blob(bytes(data));
    let to=name.replace(/\.p7m$/i,'');
    const head=ansi.decode(await out.slice(0,64).arrayBuffer()).replace(/^\u00ef\u00bb\u00bf/,'').trimStart(),kind=head.startsWith('%PDF')?'pdf':head.startsWith('<?xml')?'xml':'';
    if(kind&&extLow(to)!==kind)to+='.'+kind;
    return new File([out],to||'Documento',{type:UNZIP_TYPE[extLow(to)]||''})
  }

  /* --- Blender: la piccola immagine salvata all'inizio del file --- */
  /* Il modello non si legge: il file è la memoria del programma, e forme e materiali finiti li calcola solo Blender.
     Dalla 3.0 un file compresso usa Zstandard, prima GZIP: basta decomprimerne l'inizio. */
  const ZSTD_LIB='./vendor/fzstd-0.1.1.js',BLEND_HEAD=2*MB;
  let zstdP=null;
  const zstdLib=()=>zstdP??=loadScript(ZSTD_LIB).then(()=>window.ArchivioZstd).catch(()=>{zstdP=null;throw Error('rete')});
  async function blendHead(blob){
    const m=new DataView(await blob.slice(0,4).arrayBuffer()),magic=m.byteLength<4?0:m.getUint32(0),parts=[];let size=0;
    const join=()=>{const out=new Uint8Array(size);let at=0;for(const p of parts){out.set(p,at);at+=p.length}return out};
    if(magic===0x28b52ffd){
      const z=new (await zstdLib()).Decompress(p=>{parts.push(p);size+=p.length});
      // Se la fine è danneggiata l'inizio può bastare.
      try{for(let at=0;at<blob.size&&at<2*BLEND_HEAD&&size<BLEND_HEAD;at+=65536)z.push(new Uint8Array(await blob.slice(at,at+65536).arrayBuffer()),at+65536>=blob.size)}catch(e){}
      return join()
    }
    if(magic>>>16===0x1f8b&&typeof DecompressionStream==='function'){
      const r=blob.stream().pipeThrough(new DecompressionStream('gzip')).getReader();
      try{while(size<BLEND_HEAD){const {done,value}=await r.read();if(done)break;parts.push(value);size+=value.length}}catch(e){}
      r.cancel().catch(()=>{});return join()
    }
    return new Uint8Array(await blob.slice(0,BLEND_HEAD).arrayBuffer())
  }
  async function blend(blob){
    const u=await blendHead(blob),d=new DataView(u.buffer),head=ansi.decode(u.subarray(0,17));
    // «BLENDER-v405», oppure dalla 5.0 «BLENDER17-01v0500» con blocchi più grandi.
    const old=/^BLENDER([_-])([vV])\d{3}/.exec(head),wide=/^BLENDER17-01v\d{4}/.test(head);if(!old&&!wide)throw Error('anteprima');
    const le=wide||old[2]==='v',step=wide?32:old[1]==='-'?24:20;
    for(let at=wide?17:12;at+step+8<=u.length;){
      const code=ansi.decode(u.subarray(at,at+4)),len=wide?Number(d.getBigInt64(at+16,true)):d.getInt32(at+4,le);at+=step;
      if(code==='TEST'){
        const w=d.getInt32(at,le),h=d.getInt32(at+4,le),n=w*h*4;
        if(!(w>0&&h>0&&w<=1024&&h<=1024)||n+8>len||at+8+n>u.length)break;
        const px=new ImageData(w,h),k=Math.max(1,Math.floor(512/Math.max(w,h)));
        for(let y=0;y<h;y++)px.data.set(u.subarray(at+8+(h-1-y)*w*4,at+8+(h-y)*w*4),y*w*4);
        const c=document.createElement('canvas'),big=document.createElement('canvas'),x=big.getContext('2d');
        c.width=w;c.height=h;c.getContext('2d').putImageData(px,0,0);
        // È di 128 o 256 punti: si ingrandisce, sullo stesso fondo delle miniature 3D.
        big.width=w*k;big.height=h*k;x.fillStyle='#2c2c30';x.fillRect(0,0,w*k,h*k);x.imageSmoothingQuality='high';x.drawImage(c,0,0,w*k,h*k);
        const out=await new Promise(ok=>big.toBlob(ok,'image/png'));dropVis(c);dropVis(big);if(!out)break;
        return new File([out],'Anteprima.png',{type:'image/png'})
      }
      // L'immagine sta subito dopo le informazioni di resa (REND): altrove non c'è.
      if(code!=='REND'||len<0)break;at+=len
    }
    throw Error('blender')
  }
  /* --- anteprima già contenuta nel file: iWork, Fusion, SolidWorks, Blender --- */
  async function look(blob,name=''){
    if(extLow(name)==='blend')return blend(blob);
    const head=new DataView(await blob.slice(0,4).arrayBuffer()).getUint32(0);
    if(head===0x504b0304){
      const z=await unzip(blob),pdf=z.list.find(e=>/(^|\/)Preview\.pdf$/i.test(e.name)&&e.size>1000);
      if(pdf)return new File([await z.file(pdf.name)],'Anteprima.pdf',{type:'application/pdf'});
      const pics=z.list.filter(e=>/(preview|thumbnail)[^/]*\.(jpe?g|png)$/i.test(e.name)||/previews?\/.*\.(jpe?g|png)$/i.test(e.name)).sort((a,b)=>b.size-a.size);
      if(pics[0]?.size>100)return new File([await z.res(pics[0].name)],pics[0].name.split('/').pop())
    }else if(head===0xd0cf11e0){
      const c=await compound(blob),n=c.names.find(n=>/preview(png)?$/i.test(n)),b=n&&c.get(n);
      const p=b?ansi.decode(b.subarray(0,64)).indexOf('\u2030PNG'):-1;
      if(p>=0)return new File([b.subarray(p)],'Anteprima.png',{type:'image/png'})
    }
    throw Error('anteprima')
  }

  /* --- pulizia e resa --- */
  const KEEP=new Set('del p br b strong i em u s sub sup small h1 h2 h3 h4 h5 h6 ul ol li blockquote pre code hr table thead tbody tfoot tr td th section a img span dl dt dd caption figure figcaption'.split(' '));
  const DROP=new Set('script style head title iframe object embed form input button select textarea noscript template svg math video audio link meta base'.split(' '));
  const BLOCK=new Set('div article main header footer aside address center'.split(' '));
  const unescaped=s=>{try{return decodeURIComponent(s)}catch(e){return s}};
  function clean(html){
    const src=new DOMParser().parseFromString(html,'text/html').body,out=document.createDocumentFragment();
    (function copy(from,to){
      for(const n of from.childNodes){
        if(n.nodeType===3){to.append(n.data);continue}
        if(n.localName==='input'&&n.type==='checkbox'){to.append(n.checked?'☑':'☐');continue}
        if(n.nodeType!==1||DROP.has(n.localName))continue;
        const tag=n.localName;
        if(!KEEP.has(tag)){
          if(BLOCK.has(tag)&&n.childNodes.length){const e=document.createElement('div');copy(n,e);to.append(e)}else copy(n,to);
          continue
        }
        const e=document.createElement(tag);
        if(tag==='img'){
          const s=n.getAttribute('src')||'',key=n.getAttribute('data-r')||(/^cid:/i.test(s)?unescaped(s.slice(4)):'');
          // Le immagini in rete non si caricano: segnalerebbero la lettura a chi ha scritto.
          if(/^data:image\/(png|jpe?g|gif|webp);/i.test(s))e.src=s;else if(key)e.dataset.r=key;else continue;
          e.alt=n.getAttribute('alt')||'';e.draggable=false
        }else if(tag==='a'){const h=n.getAttribute('href')||'';if(/^(https?:|mailto:|tel:)/i.test(h)){e.href=h;e.target='_blank';e.rel='noopener noreferrer'}}
        else if(tag==='td'||tag==='th')for(const k of ['colSpan','rowSpan']){const v=+n.getAttribute(k);if(v>1&&v<1000)e[k]=v}
        else if(tag==='p'&&n.dataset.l)e.dataset.l=n.dataset.l;
        copy(n,e);
        if(tag==='table'){const box=document.createElement('div');box.className='rtab';box.append(e);to.append(box)}else to.append(e)
      }
    })(src,out);
    return out
  }
  const LINE=new Set('P DIV H1 H2 H3 H4 H5 H6 LI TR BR SECTION PRE BLOCKQUOTE DT DD'.split(' '));
  function textOf(root,limit){
    let t='';
    (function walk(n){for(const c of n.childNodes){if(t.length>limit*2)return;if(c.nodeType===3)t+=c.data;else{walk(c);t+=LINE.has(c.tagName)?'\n':c.tagName==='TD'||c.tagName==='TH'?' ':''}}})(root);
    return t.replace(/[^\S\n]+/g,' ').replace(/\s*\n\s*/g,'\n').trim()
  }
  const READ={docx,docm:docx,dotx:docx,pptx,pptm:pptx,ppsx:pptx,odt:odf,ott:odf,odp:odf,epub,eml,msg,doc,dot:doc,ppt,pps:ppt,rtf:async b=>{const pics=[],html=rtfHtml(await latin(b),pics);return {html,res:n=>pics[n]}}};
  const MAX=150*MB;
  async function read(name,blob,quick){
    const f=READ[extLow(name)];if(!f)throw Error('formato');if(blob.size>MAX&&extLow(name)!=='epub')throw Error('grande');
    // Molti programmi salvano come .doc un RTF o una pagina HTML.
    if(f===doc){const h=ansi.decode(await blob.slice(0,64).arrayBuffer()).trimStart();if(h.startsWith('{\\rtf'))return READ.rtf(blob);if(h.startsWith('PK'))return docx(blob,quick);if(h[0]==='<')return {html:(await textPreview(blob,Infinity)).text}}
    return f===docx||f===odf?f(blob,quick):f(blob)
  }
  /* Testo per la ricerca. */
  async function index(name,blob,limit=60000,depth=0,alive){
    const how=richOf(name);let t='',partial=false;
    if(how==='sheet')for(const s of await sheets(blob,alive)||[]){t+=s.name+'\n';for(const r of s.rows){t+=r.filter(Boolean).join(' ')+'\n';if(t.length>limit)break}}
    else if(how==='doc'){const d=await read(name,blob);t=(d.files?.length?d.files.map(f=>f.name).join('\n')+'\n':'')+textOf(clean(d.html),limit);partial=!!d.partial}
    else if(how==='sign'&&depth<3){
      const f=await unsigned(blob,name),k=kindOf(f);
      if(k==='pdf'){const p=await pdfInfo(f);dropVis(p.canvas);return {text:p.text,partial:p.partial}}
      if(k==='text')return textPreview(f,limit);
      return richOf(f.name)?index(f.name,f,limit,depth+1,alive):{text:f.name,partial:false}
    }
    return {text:t.slice(0,limit),partial:partial||t.length>limit}
  }
  const indexed=name=>['doc','sheet','sign'].includes(richOf(name));
  /* Miniatura già presente nel documento, senza aprirlo tutto. */
  async function thumb(name,blob){
    const e=extLow(name);
    if(e==='epub'){const d=await epub(blob,true);return d.cover?await d.cover():null}
    if(RICH[e]==='look'){const f=await look(blob,name);return f.type==='application/pdf'?(await pdfInfo(f)).canvas:f}
    if(/^(od[tps]|pp[ts][xm])$/.test(e)){const z=await unzip(blob),n=['Thumbnails/thumbnail.png','docProps/thumbnail.jpeg'].find(z.has);return n?z.res(n):null}
    return null
  }
  return {read,sheets,csv,unsigned,look,clean,index,indexed,thumb}
})();
