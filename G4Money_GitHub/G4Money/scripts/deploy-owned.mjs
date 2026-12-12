import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
const config=JSON.parse(await readFile(new URL('../wrangler.jsonc',import.meta.url),'utf8'));
const binding=config.d1_databases?.find(x=>x.binding==='DB');
if(!binding?.database_id||binding.database_id==='00000000-0000-4000-8000-000000000000')throw Error('Create your own Cloudflare D1 database and set its database_id in wrangler.jsonc first.');
if(!config.vars?.SUPABASE_URL||config.vars.SUPABASE_URL.includes('configure-'))throw Error('Configure your Supabase project URL in wrangler.jsonc first.');
function run(args){const result=spawnSync(process.execPath,args,{stdio:'inherit'});if(result.error)throw result.error;if(result.status!==0)process.exit(result.status||1);}
run(['node_modules/typescript/bin/tsc','--noEmit']);
run(['node_modules/wrangler/bin/wrangler.js','d1','migrations','apply',binding.database_name,'--remote','--config','wrangler.jsonc']);
run(['node_modules/vinext/dist/cli.js','build']);
run(['node_modules/wrangler/bin/wrangler.js','deploy','--config','dist/server/wrangler.json']);
