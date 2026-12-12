export const seasons=['spring','summer','fall','winter'] as const;
export type Season=(typeof seasons)[number];
export const signaturePalettes=['cyberpunk','grid'] as const;
export type SignaturePalette=(typeof signaturePalettes)[number];
export type Palette='classic'|Season|SignaturePalette;
export type Appearance='auto'|Palette;
export function isSignaturePalette(value:unknown):value is SignaturePalette{
 return signaturePalettes.some(p=>p===value);
}
export function appearanceFrom(value:unknown):Appearance {
 return value==='classic'||(seasons.some(s=>s===value)||isSignaturePalette(value))?value as Appearance:'auto';
}
const usMonth=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'numeric'});
export function activeSeason(mode:Appearance,date=new Date()):Palette {
 if(mode!=='auto')return mode;
 const month=Number(usMonth.format(date));
 return month<3||month===12?'winter':month<6?'spring':month<9?'summer':'fall';
}

export type Atmosphere='auto'|'off'|Season;
export function atmosphereFrom(value:unknown):Atmosphere{
 return value==='off'||seasons.some(s=>s===value)?value as Atmosphere:'auto';
}
export function atmosphereSeason(effect:Atmosphere,palette:Palette,date=new Date()):Season|SignaturePalette|null{
 if(effect==='off')return null;
 if(isSignaturePalette(palette))return palette;
 if(effect!=='auto')return effect;
 return seasons.some(s=>s===palette)?palette as Season:activeSeason('auto',date) as Season;
}
