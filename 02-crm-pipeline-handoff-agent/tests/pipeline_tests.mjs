import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fixtures,assess} from './harness.mjs';
let count=0;const test=(name,fn)=>{fn();count++;console.log('PASS '+name);};
const report=e=>JSON.parse(e.outputs['Compare CRM Snapshots'][0].json.report_json);
const compare=(e,state)=>e.call('Compare CRM Snapshots',[{json:state?{tracker_id:state.tracker_id,payload_json:state.payload_json}:{}}])[0].json;
const current=fixtures();
const before=structuredClone(current);
for(const i of [6,16])Object.assign(before[i].properties,{onboarding_owner_email:null,onboarding_kickoff_date:null,onboarding_handoff_summary:null});
const a=assess(before,'offline-baseline');const stateA=compare(a);
const b=assess(current,'offline-corrected',10000);const stateB=compare(b,stateA);
test('representative four-finding baseline becomes two open and two cleared after correction',()=>{
 assert.equal(report(a).summary.current_open_findings,4);
 assert.equal(report(b).summary.current_open_findings,2);
 assert.equal(report(b).summary.verified_cleared_this_run,2);
});
test('repeat and reopen preserve the baseline and avoid repeated clearance credit',()=>{
 const c=assess(current,'offline-repeat',20000);const stateC=compare(c,stateB);
 assert.equal(report(c).summary.verified_cleared_this_run,0);
 assert.equal(report(c).events.filter(e=>e.status==='REMAINS_CLEAR').length,2);
 const changed=structuredClone(current);changed[6].properties.onboarding_handoff_status='Ready';
 const d=assess(changed,'offline-reopened',30000);compare(d,stateC);
 assert.equal(report(d).summary.reopened_this_run,1);
 assert.deepEqual(JSON.parse(stateC.payload_json).baseline,JSON.parse(stateA.payload_json).baseline);
});
const checked=b.outputs['Check Closed Won Handoff'];
const brief=b.call('Build Async Investigation Brief',checked)[0].json;
test('five-rule summary keeps all 18 deals and the expected two findings',()=>{
 assert.equal(brief.summary.deals_received,18);assert.equal(brief.summary.total_findings,2);
 assert.equal(brief.summary.handoff_passed,4);assert.equal(brief.summary.skipped_closed_lost,1);
});
test('fixture diagnostics compare source, normalization and rules without count mismatches',()=>{
 const result=b.call('Diagnose CRM Pipeline',b.outputs['Build Async Investigation Brief']).map(i=>i.json);
 assert.equal(result[0].result,'COUNTS_MATCH_FINDINGS');
 assert.equal(result.filter(r=>/^DEMO-/.test(r.check)).length,6);
 assert.ok(result.filter(r=>/^DEMO-/.test(r.check)).every(r=>r.result==='PASS'));
});
b.call('Prepare Resolution Output',[{json:{}}]);
const prepared=b.call('Prepare AI Investigation',b.outputs['Prepare Resolution Output'])[0].json;
let observed;
test('selected evidence tool returns only this execution and rejects another deal',()=>{
 observed=b.call('read_crm_evidence',[],prepared.deal_id);
 assert.deepEqual(JSON.parse(observed),prepared.evidence_bundle);
 assert.throws(()=>b.call('read_crm_evidence',[],'another-id'),/selected deal/);
});
const answer={run_id:b.id,deal_id:prepared.deal_id,evidence_receipt:prepared.evidence_bundle.evidence_receipt,
 rule_ids:[],root_cause_status:'NOT_ESTABLISHED',explanation:'No current findings.',evidence_ids:['E2','E3'],
 unknowns:[],options:[],recommended_option_id:null,next_action:null};
const mockAgent={json:{output:JSON.stringify(answer),intermediateSteps:[{action:{tool:'read_crm_evidence',toolInput:{input:prepared.deal_id}},observation:JSON.stringify([{response:observed}])}]}};
const validated=b.call('Validate AI Investigation',[mockAgent])[0].json;
test('mocked model response passes actual validator and clean-case normalization',()=>{
 assert.equal(validated.clean_case,true);assert.equal(validated.ai_answer_source,'DETERMINISTIC_CLEAN_CASE');
 assert.deepEqual(validated.content_review_flags,[]);assert.equal(validated.recommendations_approved,false);
});
const built=b.call('Build Business Reports',[{json:validated}])[0].json;
const excelRows=b.call('Prepare Excel Action Rows',[{json:built}]);
const formatted=b.call('Format Excel Workbook',excelRows)[0].json;
test('actual report nodes reconcile and create complete HTML and XLSX exports offline',()=>{
 assert.equal(built.summary.total_findings,2);assert.equal(excelRows.length,2);
 assert.match(built.brief_html,/No corrective action is required/);
 assert.deepEqual(excelRows.map(i=>i.json['Rule ID']),['R2_OVERDUE_CLOSE_DATE','R1_MISSING_OWNER']);
 assert.equal(formatted.filter_range,'A1:K3');
 fs.mkdirSync(new URL('./.artifacts/',import.meta.url),{recursive:true});
 fs.writeFileSync(new URL('./.artifacts/pipeline.xlsx',import.meta.url),Buffer.from(formatted.xlsx_base64,'base64'));
 fs.writeFileSync(new URL('./.artifacts/pipeline.html',import.meta.url),built.brief_html);
});
test('published plain-text system prompt equals the configured runtime expression',()=>{
 const expression=JSON.parse(fs.readFileSync(new URL('../workflows/CRM_Pipeline_Handoff_Agent.json',import.meta.url))).nodes.find(n=>n.name==='AI Agent').parameters.options.systemMessage;
 const actual=new Function('$json','return ('+expression.slice(3,-2).trim()+');')(prepared);
 assert.equal(actual,fs.readFileSync(new URL('../prompts/AI_Agent_System_Message.txt',import.meta.url),'utf8'));
});
console.log(`${count} pipeline checks passed with mocked HTTP, Data Tables and model output; no live APIs were called.`);
