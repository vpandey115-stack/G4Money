import type {ReceiptData} from './receipt.ts';
// High-resolution canvas keeps names in the same Unicode fonts as the app.
// The PDF contains local image pages; no financial data goes to an export service.
export type ReceiptCanvas={width:number;height:number;getContext(type:'2d'):any;toDataURL(type:string,quality?:number):string};
type CanvasFactory=(width:number,height:number)=>ReceiptCanvas;
const W=595.28,H=841.89,SCALE=3,MARGIN=42,BOTTOM=770;
const disclaimer='Financial simulation only. No real money, securities, reserves or blockchain tokens moved. This is not a bank or brokerage confirmation. Local amounts use illustrative FX.';
export function renderReceiptPages(data:ReceiptData,factory:CanvasFactory){
 const pages:ReceiptCanvas[]=[];let canvas:ReceiptCanvas,ctx:any,y=0;
 function text(value:string,x:number,top:number,size=10,color='#383b3d',serif=false,bold=false,align:'left'|'right'='left'){ctx.textAlign=align;ctx.fillStyle=color;ctx.font=`${bold?'bold ':''}${size}px ${serif?'Georgia, serif':'Arial, sans-serif'}`;ctx.fillText(value,x,top);}
 function line(top:number){ctx.strokeStyle='#d9d0bd';ctx.lineWidth=.6;ctx.beginPath();ctx.moveTo(MARGIN,top);ctx.lineTo(W-MARGIN,top);ctx.stroke();}
 function wrap(value:string,width:number,size=10,bold=false){ctx.font=`${bold?'bold ':''}${size}px Arial, sans-serif`;const lines:string[]=[];let current='';for(const char of value.replace(/\s+/g,' ')){if(current&&ctx.measureText(current+char).width>width){lines.push(current);current=char.trimStart();}else current+=char;}if(current)lines.push(current);return lines.length?lines:['-'];}
 function footer(){line(790);text('g4 money  /  SIMULATION RECORD',MARGIN,808,8,'#70634b');text(String(pages.length),W-MARGIN-8,808,8,'#70634b');}
 function page(continued=false){if(pages.length)footer();canvas=factory(Math.round(W*SCALE),Math.round(H*SCALE));ctx=canvas.getContext('2d');if(!ctx)throw Error('PDF drawing is unavailable in this browser.');ctx.scale(SCALE,SCALE);ctx.fillStyle='#fbf8f0';ctx.fillRect(0,0,W,H);ctx.textBaseline='top';pages.push(canvas);ctx.fillStyle='#171c20';ctx.fillRect(0,0,W,92);text('g4 money',MARGIN,28,29,'#e6c990',true);text(continued?'TRANSFER RECEIPT / CONTINUED':'TRANSFER RECEIPT',MARGIN,78,9,'#ded3bd');text('SIMULATION',W-141,42,9,'#e6c990',false,true);y=108;}
 function ensure(height:number){if(y+height>BOTTOM)page(true);}
 function block(value:string,size=10,color='#383b3d',width=W-MARGIN*2){const lines=wrap(value,width,size);ensure(lines.length*(size+5)+5);for(const content of lines){ensure(size+6);text(content,MARGIN,y,size,color);y+=size+5;}y+=5;}
 function section(label:string){ensure(50);y+=8;text(label,MARGIN,y,9,'#897348',false,true);y+=18;}
 function row(label:string,value:string,emphasis=false){const left=wrap(label,263,9),right=wrap(value,211,emphasis?10:9,emphasis),height=Math.max(left.length*12,right.length*13)+8;ensure(height);if(emphasis){ctx.fillStyle='#eee6d5';ctx.fillRect(MARGIN-8,y-6,W-2*MARGIN+16,height-3);}left.forEach((v,i)=>text(v,MARGIN,y+i*12,9,'#62615a'));right.forEach((v,i)=>text(v,W-MARGIN,y+i*13,emphasis?10:9,'#20282a',false,emphasis,'right'));y+=height;}
 page();text('Your transfer, recorded.',MARGIN,y,22,'#1b2629',true);y+=30;
 block(data.recipient,13,'#252b2b');block(data.destination,9,'#66675f');y+=6;
 row('Transfer reference',data.reference);row('Created (UTC)',data.created.replace('T',' ').replace('.000Z',' UTC'));row('Payment status',data.payment);row('Investment status',data.investmentStatus);line(y);y+=5;
 section('TRANSFER BREAKDOWN');data.rows.forEach(r=>row(r.label,r.value,r.emphasis));
 section('RECORD DETAILS');data.references.forEach(r=>row(r.label,r.value));
 section('IMPORTANT');block(disclaimer,9,'#70664f');footer();return pages;
}
// Minimal PDF 1.4 image-page container, using byte offsets (not string offsets).
export function imagePagesPdf(images:{bytes:Uint8Array;width:number;height:number}[]){
 if(!images.length)throw Error('A receipt page is required.');const enc=new TextEncoder(),chunks:Uint8Array[]=[enc.encode('%PDF-1.4\n%G4Money\n')],offsets=[0];let size=chunks[0].length;
 const append=(value:string|Uint8Array)=>{const bytes=typeof value==='string'?enc.encode(value):value;chunks.push(bytes);size+=bytes.length;};
 const object=(id:number,parts:(string|Uint8Array)[])=>{offsets[id]=size;append(`${id} 0 obj\n`);parts.forEach(append);append('\nendobj\n');};
 object(1,['<< /Type /Catalog /Pages 2 0 R >>']);object(2,[`<< /Type /Pages /Count ${images.length} /Kids [${images.map((_,i)=>`${3+i*3} 0 R`).join(' ')}] >>`]);
 images.forEach((img,i)=>{const page=3+i*3,image=page+1,content=page+2,commands=`q ${W} 0 0 ${H} 0 0 cm /Receipt Do Q\n`;
  object(page,[`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Receipt ${image} 0 R >> >> /Contents ${content} 0 R >>`]);
  object(image,[`<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.bytes.length} >>\nstream\n`,img.bytes,'\nendstream']);
  object(content,[`<< /Length ${enc.encode(commands).length} >>\nstream\n${commands}endstream`]);
 });
 const xref=size,total=3+images.length*3;append(`xref\n0 ${total}\n0000000000 65535 f \n`);for(let id=1;id<total;id++)append(`${String(offsets[id]).padStart(10,'0')} 00000 n \n`);append(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
 const output=new Uint8Array(size);let position=0;for(const chunk of chunks){output.set(chunk,position);position+=chunk.length;}return output;
}
export async function downloadReceiptPdf(data:ReceiptData){
 if(document.fonts)await document.fonts.ready;
 const pages=renderReceiptPages(data,(width,height)=>{const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;return canvas;});
 const images=pages.map(canvas=>{const encoded=canvas.toDataURL('image/jpeg',.95);if(!encoded.startsWith('data:image/jpeg;base64,'))throw Error('This browser could not render the PDF.');const binary=atob(encoded.split(',')[1]);return {bytes:Uint8Array.from(binary,c=>c.charCodeAt(0)),width:canvas.width,height:canvas.height};});
 const bytes=imagePagesPdf(images),url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),anchor=document.createElement('a');anchor.href=url;anchor.download=data.reference.replace(/[^a-zA-Z0-9_-]/g,'_')+'-G4-Money-receipt.pdf';document.body.appendChild(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
