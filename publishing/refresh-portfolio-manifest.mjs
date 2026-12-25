// Standard-library file inventory. Does not modify project galleries or workflows.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const run=spawnSync('git',['ls-files','--cached','--others','--exclude-standard','--full-name','-z'],{cwd:root,encoding:'utf8'});
if(run.error)throw run.error;if(run.status!==0)throw new Error(run.stderr||'Cannot enumerate repository files.');
const files=[...new Set(run.stdout.split('\0').filter(Boolean))].filter(p=>p!=='PORTFOLIO_MANIFEST.json').sort().flatMap(p=>{
 const absolute=path.join(root,p);if(!fs.existsSync(absolute)||!fs.lstatSync(absolute).isFile())return [];
 const data=fs.readFileSync(absolute);return [{path:p,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')}];
});
const output=path.join(root,'PORTFOLIO_MANIFEST.json');
if(process.argv.includes('--check')){
 const saved=JSON.parse(fs.readFileSync(output,'utf8'));
 if(JSON.stringify(saved.files)!==JSON.stringify(files))throw new Error('Portfolio inventory is stale. Run node publishing/refresh-portfolio-manifest.mjs and commit the updated manifest.');
 console.log(`Inventory matches ${files.length} public repository files.`);
}else{
 fs.writeFileSync(output,JSON.stringify({files},null,2)+'\n');
 console.log(`Refreshed inventory for ${files.length} public repository files.`);
}
