export function keyboardIsOpen(layoutHeight:number,visualHeight:number,scale:number,editing:boolean):boolean{
 return editing&&scale<1.15&&layoutHeight-visualHeight>Math.max(140,layoutHeight*.2);
}
export function mobilePlatform(agent:string,touchPoints=0):'ios'|'android'|'other'{
 return /iPad|iPhone|iPod/.test(agent)||(/Macintosh/.test(agent)&&touchPoints>1)?'ios':/Android/.test(agent)?'android':'other';
}
