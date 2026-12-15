import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=async name=>fs.readFile(root+'/code_reference/'+name+'.js','utf8');
const profile=JSON.parse(await fs.readFile(root+'/reference/reconciliation_profile.json','utf8'));
const fixtures=JSON.parse(await fs.readFile(root+'/tests/fixture_data.json','utf8'));
const prepareCode=(await read('Prepare_Reconciliation_Uploads')).replace('__PROFILE__',JSON.stringify(profile));
const prepare=new Function('$input','$execution',prepareCode),normalize=new Function('$input','$',await read('Normalize_and_Validate_Sources')),keys=new Function('$input',await read('Check_Source_Keys')),reconcile=new Function('$input',await read('Reconcile_Invoices')),htmlBuild=new Function('$input','Buffer',await read('Build_Reconciliation_Results'));
const tests=[];const copy=x=>JSON.parse(JSON.stringify(x));
const test=(name,fn)=>{fn();tests.push({name,status:'PASS'});};
function run(input=fixtures[0],formChanges={},options={}){
 const scenario=copy(input),form={Workspace:'demo','Reconciliation profile':profile.name,'Period start':'2026-12-07','Period end':'2026-12-13',...(scenario.form||{}),...formChanges};
 const binary=Object.fromEntries(scenario.files.map((f,i)=>[(f.source==='Sales'?'Sales_reports_':'Finance_reports_')+i,{fileName:path.basename(f.file),data:'mock-binary'}]));
 const prepared=prepare({first:()=>({json:form,binary})},{id:scenario.id});
 const origins=[],extracted=scenario.files.flatMap((f,j)=>f.rows.map(row=>{origins.push(j);return {json:{row},pairedItem:{item:origins.length-1}};}));
 const validated=normalize({all:()=>extracted},name=>{assert.equal(name,'Prepare Reconciliation Uploads');return {all:()=>prepared,itemMatching:i=>{if(options.brokenLink)throw Error('Broken lineage');return prepared[origins[i]];}};})[0].json;
 const checked=keys({first:()=>({json:validated})})[0].json;
 const before=JSON.stringify(checked),r=reconcile({first:()=>({json:checked})})[0].json;
 assert.equal(JSON.stringify(checked),before,'Matching must not mutate source rows');
 return r;
}
for(const fixture of fixtures)test('Scenario '+fixture.id,()=>{
 const r=run(fixture),e=fixture.expected;
 if(e.blocked){assert.equal(r.result_state,'blocked');assert.equal(r.issue_code,e.blocked);return;}
 for(const [key,value] of Object.entries(e)){if(key==='counts'){for(const [status,count] of Object.entries(value))assert.equal(r.summary.counts[status],count,status);}else assert.equal(r.summary[key],value,key);}
 assert.equal(r.summary.bridge_difference,r.summary.comparison_available?0:null);
 assert.equal(Object.values(r.summary.counts).reduce((a,b)=>a+b,0),r.summary.cases);
 assert.ok(Object.values(r.summary.sources).every(x=>x.row_check));
});
test('Equal totals still produce three precise invoice findings',()=>{const r=run();assert.equal(r.message,'Comparable totals agree, but 3 cases need investigation.');assert.equal(r.cases.find(x=>x.invoice_id==='B').difference,-50);assert.equal(r.summary.paired_difference,-50);assert.equal(r.summary.sales_only,300);assert.equal(r.summary.finance_only,250);});
test('The same invoice in both sources is a match, never a cross-source duplicate',()=>{const r=run(fixtures[1]);assert.equal(r.summary.duplicates,0);assert.equal(r.summary.matched,3);});
test('A bad Finance amount does not create a false not-found-in-Finance result',()=>{const r=run(fixtures[6]);assert.equal(r.cases.find(x=>x.invoice_id==='B').status,'Data review');assert.equal(r.summary.counts['Not found in Sales'],0);assert.equal(r.summary.counts['Not found in Finance'],0);});
test('Conflicting Finance IDs are held instead of selecting or summing a match',()=>{const x=copy(fixtures[1]);x.files[1].rows.push([...x.files[1].rows[1]]);x.files[1].rows.at(-1)[5]=125;const r=run(x);assert.equal(r.cases.find(x=>x.invoice_id==='A').status,'Ambiguous source key');assert.equal(r.summary.quarantined,1);});
test('Amount and attribute differences coexist on one case',()=>{const x=copy(fixtures[4]);x.files[1].rows[1][5]=110;const r=run(x),c=r.cases[0];assert.equal(c.status,'Amount difference');assert.ok(c.findings.includes('Outlet mismatch'));assert.ok(c.findings.includes('Branch mismatch'));assert.equal(r.summary.to_investigate,1);});
test('Master assignment error is flagged even when both reports agree on the wrong branch',()=>{const x=copy(fixtures[4]);x.files[1].rows[1][2]='O01';x.files[0].rows[1][3]='SOUTH';const r=run(x);assert.ok(r.cases[0].findings.includes('Outlet/branch master assignment'));});
test('Invoice matching is case sensitive',()=>{const x=copy(fixtures[1]);x.files[1].rows[1][0]='a';const r=run(x);assert.equal(r.summary.counts['Not found in Finance'],1);assert.equal(r.summary.counts['Not found in Sales'],1);});
test('A nonzero one-cent difference is an amount exception',()=>{const x=copy(fixtures[1]);x.files[1].rows[1][5]=100.01;const r=run(x);assert.equal(r.summary.amount_difference_cases,1);assert.equal(r.summary.net_difference,-.01);});
test('Zero-value invoices are retained and match',()=>{const x=copy(fixtures[4]);x.files[1].rows[1]=[...x.files[0].rows[1],'2026-12-09'];x.files[0].rows[1][5]=0;x.files[1].rows[1][5]=0;const r=run(x);assert.equal(r.summary.matched,1);assert.equal(r.summary.compared_sales,0);});
test('Blank data rows retain physical source row numbering',()=>{const x=copy(fixtures[1]);x.files[0].rows.splice(1,0,[]);const r=run(x);assert.equal(r.source_rows.find(x=>x.source==='Sales').source_row,3);assert.equal(r.files[0].blank_rows,1);});
test('Out-of-period candidate is reviewed rather than treated as absent',()=>{const x=copy(fixtures[1]);x.files[1].rows[1][1]='2026-12-01';const r=run(x);assert.equal(r.cases.find(x=>x.invoice_id==='A').status,'Data review');});
test('Invalid dates, reporting profile and missing source stop comparison',()=>{assert.equal(run(fixtures[0],{'Period end':'2026-13-01'}).issue_code,'UPLOAD_SETTINGS');assert.equal(run(fixtures[0],{'Reconciliation profile':'Other'}).issue_code,'UPLOAD_SETTINGS');const x=copy(fixtures[0]);x.files=x.files.filter(f=>f.source==='Sales');assert.equal(run(x).issue_code,'UPLOAD_SETTINGS');});
test('Untraceable source linkage blocks the whole comparison',()=>{assert.equal(run(fixtures[0],{},{brokenLink:true}).issue_code,'SOURCE_LINKING');});
test('Numeric invoice IDs need data review without being coerced into eligible matches or false missing cases',()=>{const x=copy(fixtures[1]);x.files[0].rows[1][0]=123;x.files[1].rows[1][0]='123';const r=run(x);assert.ok(r.cases.some(c=>c.status==='Data review'));assert.equal(r.summary.matched,2);assert.equal(r.summary.counts['Not found in Sales'],0);});
test('Foreign currency rows are quarantined and never added to raw PKR totals',()=>{const r=run(fixtures[10]);assert.equal(r.summary.sources.Sales.known_amount,30);assert.equal(r.summary.sources.Finance.known_amount,30);assert.equal(r.summary.sources.Sales.non_profile_currency_rows,1);assert.equal(r.summary.compared_sales,null);});
test('Duplicate headings reject the file instead of silently choosing a column',()=>{const x=copy(fixtures[1]);x.files[0].rows[0].push('invoice_id');assert.equal(run(x).issue_code,'FILE_STRUCTURE');});
test('Browser report explains the bridge and escapes source content',()=>{const r=run();const html=htmlBuild({first:()=>({json:r})},Buffer)[0].json.html;assert.ok(html.includes('Equal totals do not prove invoice agreement'));assert.ok(html.includes('PKR -50.00'));assert.ok(html.includes('Source evidence'));const x=copy(fixtures[1]);x.files[0].rows[1][0]='<script>alert(1)</script>';const h=htmlBuild({first:()=>({json:run(x)})},Buffer)[0].json.html;assert.ok(!h.includes('<script>'));assert.ok(h.includes('&lt;script&gt;'));});
test('Repeated filenames retain separate upload references',()=>{const x=copy(fixtures[12]);for(const f of x.files)f.file=f.source+'.xlsx';const r=run(x);assert.equal(new Set(r.source_rows.map(x=>x.file_id)).size,4);const html=htmlBuild({first:()=>({json:r})},Buffer)[0].json.html;assert.ok(html.includes('[upload_1]'));assert.ok(html.includes('[upload_2]'));});
test('A valid ID cannot collide with an internal missing-ID reference',()=>{const x=copy(fixtures[1]),id='[UNIDENTIFIED upload_1 ROW 5]';x.files[0].rows[1][0]=id;x.files[1].rows[1][0]=id;const blank=[...x.files[0].rows[1]];blank[0]='';x.files[0].rows.push(blank);const r=run(x);assert.equal(r.source_rows.find(x=>x.source==='Sales'&&x.invoice_id===id).disposition,'Unique');assert.equal(r.summary.matched,3);assert.equal(r.summary.counts['Data review'],1);});
await fs.mkdir(root+'/checks',{recursive:true});
await fs.writeFile(root+'/checks/Engine_Checks.json',JSON.stringify({passed:tests.length,failed:0,tests,scope:'Simulated n8n items and file lineage; live n8n integration pending'},null,2));
await fs.writeFile(root+'/tests/example_results.json',JSON.stringify(Object.fromEntries(fixtures.map(x=>[x.id,run(x)])),null,2));
console.log(JSON.stringify({engine_checks:tests.length,status:'PASS'}));
export {run,fixtures,profile,root};
