// DWG e DXF → SVG con acad-ts, con le curve libere e le facce 3D che il suo esportatore salta.
import {DwgReader,DxfReader,SvgWriter,Color,Spline,Face3D,Transform,UnitsType,Insert,Dimension} from '@node-projects/acad-ts';
let patched=false;
function patch(proto){
  if(patched)return;patched=true;
  const write=proto.writeEntity,paint=proto._colorSvg,black=new Color(7);
  const known=(e,block)=>{const c=e.color.isByLayer?e.layer.color:e.color;return c.isByBlock||c.isByLayer?block||black:c};
  proto._colorSvg=function(c){return paint.call(this,c.isByBlock||c.isByLayer?this.cadEntity?known(this.cadEntity,this.cadBlock):black:c)};
  proto.writeEntity=function(entity,transform){
    transform||=new Transform();
    const spline=entity instanceof Spline,face=entity instanceof Face3D;
    if(!spline&&!face){
      const depth=this._elementStack.length,was=[this.cadEntity,this.cadBlock];
      // Dentro un blocco il colore «da blocco» è quello con cui il blocco è inserito.
      if(entity instanceof Insert||entity instanceof Dimension)this.cadBlock=known(entity,this.cadBlock);
      this.cadEntity=entity;
      // Un elemento che non si riesce a disegnare non deve nascondere tutto il resto.
      try{write.call(this,entity,transform)}
      catch(e){while(this._elementStack.length>depth)this.writeEndElement()}
      [this.cadEntity,this.cadBlock]=was;return
    }
    if(!this._isVisible(entity))return;
    this.cadEntity=entity;
    let points;
    try{points=spline?entity.polygonalVertexes(64):[entity.firstCorner,entity.secondCorner,entity.thirdCorner,entity.fourthCorner]}catch(e){return}
    if(!points?.length)return;
    this.writeStartElement(spline?'polyline':'polygon');
    this._writeEntityHeader(entity,transform);
    this.writeAttributeString('points',points.map(p=>p.x+','+p.y).join(' '));
    this.writeAttributeString('fill','none');
    this.writeEndElement()
  }
}
/* I DXF fino alla versione 12, ancora molto usati per lo scambio, non dicono a quale classe appartengono i dati e la libreria
   perderebbe le coordinate: si aggiunge la classe e le polilinee, scritte un vertice alla volta, diventano compatte. */
const CLASS={LINE:'AcDbLine',CIRCLE:'AcDbCircle',ARC:'AcDbCircle',TEXT:'AcDbText',INSERT:'AcDbBlockReference',POINT:'AcDbPoint',SOLID:'AcDbTrace',TRACE:'AcDbTrace','3DFACE':'AcDbFace'};
function legacy(file){
  const text=new TextDecoder('latin1').decode(file);
  if(text.startsWith('AutoCAD Binary')||text.includes('AcDbEntity'))return file;
  const L=text.split(/\r\n|\n|\r/),recs=[],out=[];
  for(let i=0;i+1<L.length;i+=2){const c=L[i].trim();if(c==='0'||!recs.length)recs.push([]);recs.at(-1).push([c,L[i+1]])}
  const get=(r,c)=>r.find(x=>x[0]===c)?.[1].trim(),num=(r,c)=>+get(r,c)||0;
  const put=(head,pts,closed)=>{
    if(pts.length<2)return;
    out.push(['0','LWPOLYLINE'],...head,['100','AcDbPolyline'],['90',pts.length],['70',closed?1:0]);
    for(const p of pts)out.push(['10',num(p,'10')],['20',num(p,'20')],['42',num(p,'42')])
  };
  for(let i=0;i<recs.length;i++){
    const r=recs[i],type=r[0][1].trim();
    // Gli oggetti dello spazio carta si disegnerebbero sopra il modello.
    if(CLASS[type]&&num(r,'67')===1||type==='POLYLINE'&&num(r,'67')===1){
      if(type==='POLYLINE'||num(r,'66')){while(['VERTEX','ATTRIB'].includes(recs[i+1]?.[0][1].trim()))i++;if(recs[i+1]?.[0][1].trim()==='SEQEND')i++}
      continue
    }
    if(type==='POLYLINE'){
      const v=[];while(recs[i+1]?.[0][1].trim()==='VERTEX')v.push(recs[++i]);
      if(recs[i+1]?.[0][1].trim()==='SEQEND')i++;
      const flags=num(r,'70'),head=r.filter(x=>['6','8','62'].includes(x[0]));
      if(flags&64){
        const at=v.filter(p=>num(p,'70')&64);
        for(const f of v.filter(p=>!(num(p,'70')&64)))put(head,['71','72','73','74'].map(c=>at[Math.abs(num(f,c))-1]).filter(Boolean),true)
      }else if(flags&16){
        const m=num(r,'71'),n=num(r,'72');
        for(let a=0;a<m;a++)put(head,v.slice(a*n,a*n+n),flags&32);
        for(let b=0;b<n;b++)put(head,v.filter((_,k)=>k%n===b),flags&1)
      }else put(head,v.filter(p=>!(num(p,'70')&16)),flags&1);
      continue
    }
    if(type==='ENDSEC'||!CLASS[type]){out.push(...r);continue}
    out.push(r[0],['100',CLASS[type]],...r.slice(1))
  }
  const s=out.map(x=>x[0]+'\n'+x[1]).join('\n')+'\n',bytes=new Uint8Array(s.length);
  for(let i=0;i<s.length;i++)bytes[i]=s.charCodeAt(i);
  return bytes.buffer
}
export function cadSvg(file,dwg){
  const doc=dwg?DwgReader.readFromStream(file):DxfReader.readFromStream(legacy(file)),w=new SvgWriter(new ArrayBuffer(0),doc);
  w.configuration.backgroundColor=new Color(255,255,255);
  w._createWriter();patch(Object.getPrototypeOf(w._writer));
  // L'esportatore conosce solo pollici e millimetri: senza unità scrive le coordinate così come sono.
  doc.modelSpace.units=UnitsType.Unitless;
  w._writer.writeBlock(doc.modelSpace);
  return w._writer.getOutput()
}
