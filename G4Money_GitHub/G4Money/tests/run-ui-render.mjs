import {createRequire} from 'node:module';
import {writeFile,rm} from 'node:fs/promises';
import {renderToStaticMarkup} from 'react-dom/server';
import React from 'react';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.resolve('vite')),{build}=require('esbuild');
for(const [name,phrases] of [['fx-dashboard',['CURRENCY WATCH','USD → INR','Source: Twelve Data','Estimated INR']],['brokerage-pilot',['ALPACA BROKER API SANDBOX','No money moves between Wise and Alpaca','Link a remittance investment']]]){
 const target=new URL('../.g4-'+name+'.mjs',import.meta.url);
 try{await build({entryPoints:[new URL('../app/'+name+'.tsx',import.meta.url).pathname],outfile:target.pathname,bundle:true,platform:'node',format:'esm',jsx:'automatic',packages:'external',logLevel:'silent'});const {default:Component}=await import(target.href+'?'+Date.now()),html=renderToStaticMarkup(React.createElement(Component));for(const p of phrases)assert.ok(html.includes(p),name+': '+p);assert.ok(!/NaN|undefined/.test(html));console.log(name+' server render passed');}finally{await rm(target,{force:true});}
}
