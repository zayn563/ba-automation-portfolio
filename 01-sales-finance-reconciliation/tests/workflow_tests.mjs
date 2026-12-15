import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {run,root,fixtures,profile} from './baseline_tests.mjs';
const w=JSON.parse(await fs.readFile(root+'/Reconciliation_Guided_Navigation_v2_1.json','utf8'));
const seed=JSON.parse(await fs.readFile(root+'/reference/empty_state.json','utf8'));
const node=name=>w.nodes.find(n=>n.name===name);
const compile=name=>new Function('$input','$','$execution','Buffer',node(name).parameters.jsCode);
const plan=compile('Plan Reconciliation Save'),verify=compile('Verify Reconciliation Save'),review=compile('Plan Case Review'),confirmReview=compile('Verify Case Review'),view=compile('Build Saved Log View'),render=compile('Render Saved Log'),renderReview=compile('Render Review Result'),workbook=compile('Build Reconciliation Workbook'),mainHtml=compile('Build Reconciliation Results');
let sequence=0;
function store(){return {id:1,store_key:'invoice_investigation_v2',revision:'r0',payload:JSON.stringify(seed),last_event:'seed',updated_at:'Not started'};}
const items=row=>({all:()=>[{json:structuredClone(row)}],first:()=>({json:structuredClone(row)})});
function update(row,candidate){if(row.id!==candidate.row_id||row.revision!==candidate.expected_revision)return false;Object.assign(row,{revision:candidate.new_revision,payload:candidate.payload_json,last_event:candidate.event_id,updated_at:candidate.updated_at});return true;}
function main(row,id='01_equal_totals_hidden_errors'){
 const r=run(fixtures.find(x=>x.id===id));r.workspace='flow-demo';r.report_id='FLOW-'+(++sequence);r.created_at=new Date().toISOString();
 const candidate=plan(items(row),name=>{assert.equal(name,'Reconcile Invoices');return {first:()=>({json:r})};},{id:r.report_id},Buffer)[0].json;
 let enriched=candidate;
 if(candidate.write_required){assert.ok(update(row,candidate));enriched=verify(items(row),name=>({first:()=>({json:candidate})}),{},Buffer)[0].json;}
 const wb=workbook({first:()=>({json:enriched})},()=>{}, {},Buffer)[0].json;
 const html=mainHtml({first:()=>({json:wb})},()=>{}, {},Buffer)[0].json.html;
 return {r,candidate,enriched,wb,html};
}
function form(row,status='In review',extra={}){
 const state=JSON.parse(row.payload),c=Object.values(state.cases).find(x=>x.invoice_id==='B');
 return {Workspace:'flow-demo','Period start':'2026-12-07','Period end':'2026-12-13','Case reference':c.case_id,'Case version':c.version,Owner:'Demo Finance owner',Status:status,Reviewer:'Demo reviewer',Explanation:'Reviewed local invoice B; the Sales source needs correction.','Evidence reference':'Local invoice B reference',...extra};
}
function saveReview(row,form){
 const candidate=review(items(row),()=>({first:()=>({json:form})}),{id:'REVIEW-'+(++sequence)},Buffer)[0].json;
 let value=candidate;if(candidate.write_required){assert.ok(update(row,candidate));value=confirmReview(items(row),()=>({first:()=>({json:candidate})}),{},Buffer)[0].json;}
 return {candidate,value,html:renderReview({first:()=>({json:value})},()=>{}, {},Buffer)[0].json.html};
}
const tests=[];const test=(name,f)=>{f();tests.push({name,status:'PASS'});};
test('All nodes and literal references resolve; no credentials or static workflow data',()=>{assert.equal(new Set(w.nodes.map(x=>x.id)).size,w.nodes.length);assert.equal(w.active,false);for(const n of w.nodes){assert.ok(!n.credentials);if(n.type==='n8n-nodes-base.code'){assert.ok(!/__(?:TRACKING_CORE|STATE_IO|PROFILE|LOG_UI)__/.test(n.parameters.jsCode));assert.ok(!n.parameters.jsCode.includes('$getWorkflowStaticData'));assert.ok(!n.parameters.jsCode.includes('/workspace/'));new Function('$input','$','$execution','Buffer',n.parameters.jsCode);for(const match of n.parameters.jsCode.matchAll(/\$\('([^']+)'\)/g))assert.ok(node(match[1]),match[1]);}}});
test('Data Table reads use the supplied local table by name',()=>{const gets=w.nodes.filter(n=>n.type==='n8n-nodes-base.dataTable'&&n.parameters.operation==='get');assert.equal(gets.length,5);for(const n of gets){assert.equal(n.parameters.dataTableId.mode,'name');assert.equal(n.parameters.dataTableId.value,'Reconciliation_Investigation_Store_v2');assert.equal(n.alwaysOutputData,true);assert.equal(n.parameters.returnAll,true);}});
test('Writes update only the matching root row and expected revision with AND conditions',()=>{const writes=w.nodes.filter(n=>n.type==='n8n-nodes-base.dataTable'&&n.parameters.operation==='update');assert.equal(writes.length,2);for(const n of writes){assert.equal(n.parameters.matchType,'allConditions');assert.deepEqual(n.parameters.filters.conditions.map(x=>x.keyName),['store_key','id','revision']);assert.ok(n.parameters.columns.value.payload.includes('payload_json'));assert.equal(n.alwaysOutputData,true);}});
test('No destructive data-table node or unseeded upsert/insert exists',()=>{assert.ok(w.nodes.filter(n=>n.type==='n8n-nodes-base.dataTable').every(n=>['get','update'].includes(n.parameters.operation)));});
test('Three entry points have separate responses and unique paths',()=>{assert.equal(w.nodes.filter(n=>n.type==='n8n-nodes-base.formTrigger').length,2);assert.equal(w.nodes.filter(n=>n.type==='n8n-nodes-base.webhook').length,1);assert.equal(node('Upload Reconciliation Reports').parameters.options.path,'sales-finance-investigation-v2');assert.equal(node('Review Investigation Case').parameters.options.path,'investigation-review-v2');assert.equal(node('Open Saved Investigation Log').parameters.path,'investigation-log-v2');assert.equal(node('Saved Log Response').parameters.respondWith,'text');assert.equal(node('Saved Log Response').parameters.responseBody,'={{ $json.html }}');});
test('Each completion has exactly one upstream trigger, avoiding form-trigger ambiguity',()=>{
 const reverse=new Map();for(const [from,out] of Object.entries(w.connections))for(const list of out.main)for(const edge of list){assert.ok(node(edge.node));if(!reverse.has(edge.node))reverse.set(edge.node,[]);reverse.get(edge.node).push(from);}
 for(const ending of ['Reconciliation Results Page','Case Review Result Page','Saved Log Response']){const seen=new Set(),todo=[ending],roots=new Set();while(todo.length){const name=todo.pop();if(seen.has(name))continue;seen.add(name);const n=node(name);if(['n8n-nodes-base.formTrigger','n8n-nodes-base.webhook'].includes(n.type))roots.add(name);todo.push(...(reverse.get(name)||[]));}assert.equal(roots.size,1,ending);}
});
test('The manual review dropdown cannot manually resolve cases',()=>{const fields=node('Review Investigation Case').parameters.formFields.values,options=fields.find(x=>x.fieldLabel==='Status').fieldOptions.values.map(x=>x.option);assert.ok(!options.includes('Resolved by recheck'));for(const label of ['Case reference','Case version','Owner','Reviewer','Explanation'])assert.equal(fields.find(x=>x.fieldLabel===label).requiredField,true);});
const row=store(),baseline=main(row);
test('Baseline end-to-end saves cases before returning the working Excel and report',()=>{assert.equal(row.revision,'r1');assert.equal(Object.keys(JSON.parse(row.payload).cases).length,3);assert.ok(baseline.wb.workbook_base64);assert.ok(baseline.html.includes('Saved investigation log'));assert.ok(baseline.html.includes('Open current case'));assert.ok(baseline.html.includes('investigation-log-v2'));});
const reviewOne=saveReview(row,form(row,'Correction requested'));
test('Review flow persists owner and explanation and renders the updated case history',()=>{const b=Object.values(JSON.parse(row.payload).cases).find(x=>x.invoice_id==='B');assert.equal(b.status,'Correction requested');assert.equal(b.assigned_owner,'Demo Finance owner');assert.ok(reviewOne.html.includes('Case update saved'));assert.ok(reviewOne.html.includes('Reviewed local invoice B'));});
const stale=form(row,'In review');saveReview(row,form(row,'Awaiting recheck'));
test('Stale form shows an error and does not change the stored row',()=>{const before=row.payload;const o=saveReview(row,stale);assert.equal(o.candidate.write_required,false);assert.equal(row.payload,before);assert.ok(o.html.includes('stale'));});
const corrected=main(row,'14_B_corrected');
test('Correction recheck confirms B resolved while retaining original evidence and C/D',()=>{const state=JSON.parse(row.payload),b=Object.values(state.cases).find(x=>x.invoice_id==='B');assert.equal(b.status,'Resolved by recheck');assert.equal(b.original.comparison.sales_amount,200);assert.equal(b.latest.comparison.sales_amount,250);assert.equal(corrected.wb.tracking.counts.open,2);assert.ok(corrected.html.includes('Resolved by recheck'));});
const loaded=JSON.parse(JSON.stringify(row));
const logValue=view(items(loaded),()=>({first:()=>({json:{query:{Workspace:'flow-demo','Period start':'2026-12-07','Period end':'2026-12-13'}}})}),{},Buffer)[0].json;
const logHtml=render({first:()=>({json:logValue})},()=>{}, {},Buffer)[0].json.html;
test('A fresh GET reads the saved state without changing it',()=>{assert.equal(logValue.log.counts.open,2);assert.equal(logValue.log.counts.resolved,1);assert.equal(loaded.payload,row.payload);assert.ok(logHtml.includes('Refresh latest status'));assert.ok(logHtml.includes('Resolved by recheck'));});
test('A conflicting global revision is not silently overwritten or falsely confirmed',()=>{const candidate=structuredClone(corrected.candidate);candidate.expected_revision='r0';candidate.event_id='conflicting-event';const before=row.payload;assert.equal(update(row,candidate),false);assert.equal(row.payload,before);assert.throws(()=>verify(items(row),()=>({first:()=>({json:candidate})}),{},Buffer),/could not be confirmed/);});
test('Missing, duplicate and malformed root rows fail instead of resetting evidence',()=>{assert.throws(()=>plan({all:()=>[]},()=>({first:()=>({json:baseline.r})}),{},Buffer),/exactly one seed/);assert.throws(()=>plan({all:()=>[{json:row},{json:row}]},()=>({first:()=>({json:baseline.r})}),{},Buffer),/exactly one seed/);assert.throws(()=>plan(items({...row,payload:'bad JSON'}),()=>({first:()=>({json:baseline.r})}),{},Buffer),/invalid JSON/);});
test('Log HTML and CSV escape user-supplied content',()=>{const UI=new Function('Buffer',(w.nodes.find(n=>n.name==='Render Saved Log').parameters.jsCode.split('return [{json:')[0])+'\nreturn CaseLogUI;')(Buffer);const fake=structuredClone(logValue);fake.log.cases[0].note='<script>alert(1)</script>';fake.log.cases[0].assigned_owner='=HYPERLINK("bad")';fake.log.selected_case=fake.log.cases[0];const h=UI.render(fake);assert.ok(!h.includes('<script>'));assert.ok(h.includes('&lt;script&gt;'));const csv=UI.casesCsv(fake.log.cases);assert.ok(csv.includes("'=HYPERLINK"));});
await fs.writeFile(root+'/checks/Workflow_Checks.json',JSON.stringify({passed:tests.length,failed:0,tests,scope:'Simulated Data Table get/update protocol; live n8n storage integration pending'},null,2));
await fs.writeFile(root+'/examples/Baseline_Reconciliation.html',baseline.html);await fs.writeFile(root+'/examples/Baseline_Reconciliation.xlsx',Buffer.from(baseline.wb.workbook_base64,'base64'));
await fs.writeFile(root+'/examples/B_Corrected_Reconciliation.html',corrected.html);await fs.writeFile(root+'/examples/B_Corrected_Reconciliation.xlsx',Buffer.from(corrected.wb.workbook_base64,'base64'));
await fs.writeFile(root+'/examples/Saved_Investigation_Log.html',logHtml);
await fs.writeFile(root+'/examples/Saved_Review_Result.html',reviewOne.html);
await fs.writeFile(root+'/examples/storage_row_after_recheck.json',JSON.stringify(row,null,2));
console.log(JSON.stringify({workflow_checks:tests.length,status:'PASS',nodes:w.nodes.length}));
