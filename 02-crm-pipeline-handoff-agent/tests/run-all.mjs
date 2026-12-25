import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
const suites=['workflow_tests.mjs','rule_boundary_tests.mjs','resolution_tests.mjs','ai_validation_tests.mjs','report_tests.mjs','excel_tests.mjs','pipeline_tests.mjs'];
let total=0;const results=[];
for(const suite of [...suites,'workbook_checks.py']){
 const python=suite.endsWith('.py');
 const command=python?(process.platform==='win32'?'python':'python3'):process.execPath;
 const run=spawnSync(command,['tests/'+suite],{encoding:'utf8'});
 process.stdout.write(run.stdout||'');process.stderr.write(run.stderr||'');
 if(run.error)throw run.error;
 if(run.status!==0)process.exit(run.status||1);
 const checks=(run.stdout.match(/^PASS /gm)||[]).length;total+=checks;results.push({suite,named_checks:checks,status:'passed'});
}
const summary={scope:'offline mocked-service checks; no live n8n/HubSpot/Groq import or API call',node:process.version,total_named_checks:total,suites:results};
fs.mkdirSync('tests/.artifacts',{recursive:true});fs.writeFileSync('tests/.artifacts/test-summary.json',JSON.stringify(summary,null,2)+'\n');
console.log(`ALL PASSED: ${total} named offline checks across ${results.length} suites.`);
