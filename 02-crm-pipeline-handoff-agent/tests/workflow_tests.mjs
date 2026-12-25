import assert from 'node:assert/strict';
import fs from 'node:fs';
import {workflow,nodes} from './harness.mjs';
const inventory=JSON.parse(fs.readFileSync(new URL('../reference/node-inventory.json',import.meta.url)));
let count=0;const test=(name,fn)=>{fn();count++;console.log('PASS '+name);};
const targets=(name,type='main')=>(workflow.connections[name]?.[type]||[]).flat().map(v=>v.node);
test('all 29 nodes have unique names and IDs and connections refer to existing nodes',()=>{
 assert.equal(workflow.nodes.length,29);assert.equal(nodes.size,29);assert.equal(new Set(workflow.nodes.map(n=>n.id)).size,29);
 for(const [from,types] of Object.entries(workflow.connections)){
  assert.ok(nodes.has(from));for(const branches of Object.values(types))for(const connection of branches.flat())assert.ok(nodes.has(connection.node));
 }
});
test('all 17 source files are byte-for-byte equal to workflow code strings and compile',()=>{
 let files=0;for(const entry of inventory){if(!entry.source_file)continue;files++;
  const source=fs.readFileSync(new URL('../'+entry.source_file,import.meta.url),'utf8');
  assert.equal(source,nodes.get(entry.node).parameters.jsCode);
  new Function('$input','$','$execution','Date','Buffer','query',source);
 }assert.equal(files,17);
});
test('normal-node references point to upstream executed ancestors, not a sibling branch',()=>{
 const parents={};for(const [name,types] of Object.entries(workflow.connections))for(const c of (types.main||[]).flat())(parents[c.node]??=[]).push(name);
 const ancestor=(from,target,seen=new Set())=>{if(seen.has(from))return false;seen.add(from);return (parents[from]||[]).some(p=>p===target||ancestor(p,target,seen));};
 for(const node of workflow.nodes.filter(n=>n.type==='n8n-nodes-base.code')){
  const references=[...node.parameters.jsCode.matchAll(/\$\(["']([^"']+)["']\)/g)].map(m=>m[1]);
  for(const reference of references)assert.ok(ancestor(node.name,reference),`${node.name} references non-ancestor ${reference}`);
 }
});
test('the model and sole read-only tool connect to the Agent and unused parser requirement is off',()=>{
 assert.deepEqual(targets('Groq Chat Model','ai_languageModel'),['AI Agent']);
 assert.deepEqual(targets('read_crm_evidence','ai_tool'),['AI Agent']);
 assert.equal(nodes.get('AI Agent').parameters.hasOutputParser,false);
 assert.equal(nodes.get('AI Agent').parameters.options.returnIntermediateSteps,true);
});
test('HubSpot HTTP is a read-only search with full status and headers retained',()=>{
 const requests=workflow.nodes.filter(n=>n.type==='n8n-nodes-base.httpRequest');assert.equal(requests.length,1);
 const p=requests[0].parameters;assert.equal(p.method,'POST');
 const url=new URL(p.url);assert.equal(url.hostname,'api.hubapi.com');assert.ok(url.pathname.endsWith('/deals/search'));
 assert.equal(p.options.response.response.fullResponse,true);assert.equal(p.options.response.response.responseFormat,'json');
 assert.equal(p.genericAuthType,'httpHeaderAuth');
});
test('public import contains no credential bindings, table IDs, pinned output or workflow identity',()=>{
 assert.equal(workflow.active,false);assert.deepEqual(workflow.pinData,{});assert.equal(workflow.settings.availableInMCP,false);
 assert.equal(workflow.id,undefined);assert.equal(workflow.meta,undefined);
 for(const node of workflow.nodes){assert.equal(node.credentials,undefined);
  if(node.type==='n8n-nodes-base.dataTable'){assert.equal(node.parameters.dataTableId.value,'');assert.equal(node.parameters.dataTableId.cachedResultUrl,undefined);}
 }
 assert.ok(!/gsk_[A-Za-z0-9]{20,}|gh[pousr]_[A-Za-z0-9]{20,}/.test(JSON.stringify(workflow)));
});
test('tracking starts on empty output and writes history before current state',()=>{
 assert.equal(nodes.get('Load CRM Tracking State').alwaysOutputData,true);
 assert.equal(nodes.get('Load CRM Tracking State').parameters.operation,'get');
 assert.deepEqual(targets('Compare CRM Snapshots'),['Save CRM Resolution History']);
 assert.deepEqual(targets('Save CRM Resolution History'),['Save CRM Tracking State']);
});
test('formatted XLSX export follows the formatter and both file types have correct MIME and names',()=>{
 assert.deepEqual(targets('Prepare Excel Action Rows'),['Format Excel Workbook']);
 assert.deepEqual(targets('Format Excel Workbook'),['Export Excel Action List']);
 for(const [name,source,mime,filename] of [
  ['Export Excel Action List','xlsx_base64','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','excel_file_name'],
  ['Export HTML Brief','html_base64','text/html','html_file_name']]){
  const p=nodes.get(name).parameters;assert.equal(p.operation,'toBinary');assert.equal(p.sourceProperty,source);
  assert.equal(p.options.mimeType,mime);assert.equal(p.options.fileName,`={{ $json.${filename} }}`);
 }
});
console.log(`${count} workflow/package checks passed; native n8n import still requires manual acceptance.`);
