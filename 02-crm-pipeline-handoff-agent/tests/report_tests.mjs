import fs from 'node:fs';
import assert from 'node:assert/strict';
const build = new Function('$input', '$', '$execution', 'Date', 'Buffer', fs.readFileSync(new URL('../code_reference/Build_Business_Reports.js', import.meta.url), 'utf8'));
const excel = new Function('$input', '$execution', fs.readFileSync(new URL('../code_reference/Prepare_Excel_Action_Rows.js', import.meta.url), 'utf8'));
const runId = 'REPORT-TEST';
const now = Date.parse('2026-12-23T19:21:00Z');
class Clock extends Date { static now() { return now; } }
const read = {run_id: runId, started_at: '2026-12-23T19:20:57.164Z', observed_at: '2026-12-23T19:20:57.979Z',
  http_date: '2026-12-23T19:20:57.000Z', request_id: 'synthetic-test-request', pipeline_id: 'default', complete_page: true};
const context = {evaluation_date: '2026-12-21', evaluation_mode: 'FIXED_TEST_DATE', reporting_time_zone: 'Asia/Karachi',
  activity_threshold_days: 14};
const ids = {2:'383876825836',3:'383876123334',6:'383876826813',16:'383330427578'};
function fixture() {
  const deals = Array.from({length:18}, (_, i) => ({deal_id:ids[i] || 'fixture-' + i,
    deal_name:i ? 'DEMO-' + String(i).padStart(2,'0') : 'Connection Test', owner_id:'demo-owner', stage_id:'qualifiedtobuy',
    check_status:'NO_ISSUES_IN_APPLICABLE_CHECKS', findings:[], review_notes:[], days_overdue:0,
    close_date_in_reporting_zone:'2026-12-31', activity_check:'GRACE_PERIOD_NO_CONTACT',
    deal_age_without_recorded_contact:0, handoff_check:'NOT_APPLICABLE', handoff_gaps:[]}));
  Object.assign(deals[2], {deal_name:'DEMO-02 - Missing Owner', owner_id:null, check_status:'ISSUES_FOUND', findings:[{rule_id:'R1_MISSING_OWNER'}]});
  Object.assign(deals[3], {deal_name:'DEMO-03 - Overdue', close_date_in_reporting_zone:'2026-12-15', days_overdue:6, check_status:'ISSUES_FOUND', findings:[{rule_id:'R2_OVERDUE_CLOSE_DATE'}]});
  for (const i of [6,15,16,17]) Object.assign(deals[i], {stage_id:'closedwon', handoff_check:'PASS', activity_check:'NOT_APPLICABLE'});
  deals[16].deal_name = 'DEMO-16 - Missing Handoff';
  Object.assign(deals[7], {stage_id:'closedlost', check_status:'SKIPPED_CLOSED_LOST', activity_check:'NOT_APPLICABLE'});
  for (const i of [11,12,13,14]) Object.assign(deals[i], {activity_check:'PASS', last_contacted_date:'2026-12-21', days_since_recorded_contact:0});
  const findings = deals.flatMap(d => d.findings.map(f => ({key:d.deal_id+'|'+f.rule_id,deal_id:d.deal_id,rule_id:f.rule_id})));
  const events = findings.map(f => ({...f,status:'STILL_OPEN'}));
  for (const i of [6,16]) events.push({key:deals[i].deal_id+'|R5_CLOSED_WON_HANDOFF',deal_id:deals[i].deal_id,rule_id:'R5_CLOSED_WON_HANDOFF',status:'REMAINS_CLEAR'});
  const snapshot = {read:structuredClone(read),context:structuredClone(context),deals,findings};
  const resolution = {run_id:runId,read:structuredClone(read),context:structuredClone(context),events,
    summary:{current_open_findings:2,verified_cleared_this_run:0,reopened_this_run:0}};
  const ai = {schema:'CRM_AI_INVESTIGATION_V3',run_id:runId,deal_id:deals[16].deal_id,tool_evidence_matched:true,current_rule_ids:[],content_review_flags:[],
    evidence_bundle:{evidence:{E1:{read:structuredClone(read)}}},
    ai_answer:{next_action:'Verify the close date for the deal with Sales Operations.',unknowns:['Confirm the close date for the deal.']}};
  return {snapshot,resolution,ai};
}
function call(f) {
  const nodes = {'Capture CRM Snapshot': f.snapshot,'Compare CRM Snapshots':{report_json:JSON.stringify(f.resolution)}};
  return build({first:()=>({json:f.ai})},name=>({first:()=>({json:nodes[name]})}),{id:runId},Clock,Buffer)[0].json;
}
let count = 0;
const test = (name,fn) => {fn();count++;console.log('PASS '+name);};
test('all-deal counts match the supplied two-finding portfolio pattern', () => {
  const r=call(fixture());assert.equal(r.summary.deals_received,18);assert.equal(r.summary.flagged_deals,2);assert.equal(r.summary.total_findings,2);
  assert.equal(r.summary.handoff_passed,4);assert.equal(r.summary.remains_clear,2);assert.equal(r.summary.skipped_closed_lost,1);
});
test('clean selected deal never publishes the invented AI close-date action', () => {
  const r=call(fixture());assert.equal(r.selected_deal.ai_display_status,'WITHHELD_NO_CURRENT_FINDINGS');
  assert.ok(!r.brief_html.includes('Verify the close date for the deal with Sales Operations.'));
  assert.ok(!r.brief_html.includes('Confirm the close date for the deal.'));
  assert.match(r.brief_html,/No corrective action is required under the configured checks/);
  assert.equal(r.action_rows.length,2);
});
test('existing R2 and R1 findings remain in queue when selected deal is clean', () => {
  const rows=call(fixture()).action_rows;assert.deepEqual(rows.map(r=>r.rule_id),['R2_OVERDUE_CLOSE_DATE','R1_MISSING_OWNER']);
  assert.equal(rows[1].role,'Sales Operations');assert.match(rows[0].evidence,/6 days overdue at evaluation/);
});
test('same-run unapproved AI notes are shown only for flagged cases without review flags', () => {
  const f=fixture();f.ai.deal_id=f.snapshot.deals[2].deal_id;f.ai.current_rule_ids=['R1_MISSING_OWNER'];
  f.ai.ai_answer.next_action='Ask Sales Operations to confirm the accountable owner.';
  const r=call(f);assert.equal(r.selected_deal.ai_display_status,'UNAPPROVED_DRAFT');assert.match(r.brief_html,/Ask Sales Operations/);
  f.ai.content_review_flags=['QUALITY_FLAG'];const held=call(f);assert.equal(held.selected_deal.ai_display_status,'WITHHELD_CONTENT_FLAGS');
  assert.ok(!held.brief_html.includes('Ask Sales Operations to confirm the accountable owner.'));
});
test('Excel rows contain the complete queue and preserve identifiers as text', () => {
  const r=call(fixture()),rows=excel({first:()=>({json:r})},{id:runId});assert.equal(rows.length,2);
  assert.equal(rows[0].json['Deal ID'],'383876123334');assert.equal(rows[0].json['Run ID'],runId);
});
test('zero findings still produce an explicit no-action Excel notice', () => {
  const f=fixture();for(const d of f.snapshot.deals){d.findings=[];if(d.check_status==='ISSUES_FOUND')d.check_status='NO_ISSUES_IN_APPLICABLE_CHECKS';}
  f.snapshot.findings=[];f.resolution.summary.current_open_findings=0;f.resolution.events=[];
  const r=call(f),rows=excel({first:()=>({json:r})},{id:runId});assert.equal(r.action_rows.length,0);
  assert.equal(rows.length,1);assert.equal(rows[0].json['Record type'],'NOTICE');
});
test('uncertain source records are review entries, not silently omitted', () => {
  const f=fixture();f.snapshot.deals[4].check_status='NEEDS_REVIEW';f.snapshot.deals[4].review_notes=['Unknown stage policy.'];
  const r=call(f);assert.equal(r.summary.needs_review,1);assert.equal(r.action_rows.filter(q=>q.kind==='DATA_REVIEW').length,1);
});
test('disappeared findings awaiting verification remain on the review queue', () => {
  const f=fixture();f.resolution.events.push({key:'missing|R1_MISSING_OWNER',deal_id:'missing',deal_name:'Missing deal',rule_id:'R1_MISSING_OWNER',status:'MISSING_FROM_READ',note:'Verify read scope.'});
  const r=call(f);assert.equal(r.summary.resolution_review,1);assert.equal(r.action_rows.at(-1).kind,'RESOLUTION_REVIEW');
});
test('Excel formula-like text is neutralized and HTML inputs are escaped', () => {
  const f=fixture();f.snapshot.deals[2].deal_name='=HYPERLINK("bad") <script>alert(1)</script>';
  const r=call(f),rows=excel({first:()=>({json:r})},{id:runId});assert.ok(rows[1].json.Deal.startsWith("'="));
  assert.ok(!r.brief_html.includes('<script>'));assert.match(r.brief_html,/&lt;script&gt;/);
});
test('mismatched run, source metadata and incomplete pages are rejected', () => {
  for(const mutate of [f=>f.ai.run_id='old',f=>f.resolution.read.request_id='other',f=>f.snapshot.read.complete_page=false]){
    const f=fixture();mutate(f);assert.throws(()=>call(f),/matching current-execution evidence/);
  }
});
test('altered finding totals, duplicate deals and mixed selection are rejected', () => {
  for(const mutate of [f=>f.resolution.summary.current_open_findings=3,f=>f.snapshot.deals.push(f.snapshot.deals[0]),f=>f.ai.current_rule_ids=['R1_MISSING_OWNER']]){
    const f=fixture();mutate(f);assert.throws(()=>call(f),/duplicate deals|do not agree/);
  }
});
test('HTML is UTF-8, browser-ready, printable and contains no external resources', () => {
  const r=call(fixture());assert.equal(Buffer.from(r.html_base64,'base64').toString('utf8'),r.brief_html);
  assert.match(r.brief_html,/@media print/);assert.match(r.brief_html,/charset="utf-8"/);
  assert.ok(!r.brief_html.includes('<script'));assert.ok(!r.brief_html.includes('https://'));
});
test('long queues are clearly truncated in HTML and complete in Excel', () => {
  const f=fixture();for(const d of f.snapshot.deals.slice(4,14)){d.review_notes=['Review fixture.'];d.check_status='NEEDS_REVIEW';}
  const r=call(f);assert.equal(r.action_rows.length,12);assert.match(r.brief_html,/Showing 8 of 12 entries/);
  assert.equal(excel({first:()=>({json:r})},{id:runId}).length,12);
});
const example=call(fixture());
fs.mkdirSync(new URL('./.artifacts/',import.meta.url),{recursive:true});
fs.writeFileSync(new URL('./.artifacts/CRM_Brief_Layout_Example.html',import.meta.url),example.brief_html);
console.log(`${count} checks passed. Example uses synthetic REPORT-TEST fixtures, not a live CRM read.`);
