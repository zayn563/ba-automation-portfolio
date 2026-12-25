import fs from 'node:fs';
import assert from 'node:assert/strict';
const code = fs.readFileSync(new URL('../code_reference/Validate_AI_Investigation.js', import.meta.url), 'utf8');
const evaluate = new Function('$input', '$', '$execution', 'Date', code);
const time = Date.parse('2026-12-22T14:12:00Z');
class Clock extends Date { static now() { return time; } }
const bundle = {schema: 'CRM_AI_EVIDENCE_V1', run_id: '156', deal_id: '383876123334',
  evidence_receipt: '156|383876123334|2026-12-22T14:11:50.029Z', evidence: {
    E1: {read: {run_id: '156', observed_at: '2026-12-22T14:11:50.029Z', complete_page: true},
      deal_id: '383876123334', context: {evaluation_date: '2026-12-21', evaluation_mode: 'FIXED_TEST_DATE'}},
    E2: {current_rule_ids: ['R2_OVERDUE_CLOSE_DATE'], checks: {overdue_check: 'FAIL'}},
    E3: {close_date_in_reporting_zone: '2026-12-15', days_overdue: 6, amount: 1000},
    E4: [{rule_id: 'R2_OVERDUE_CLOSE_DATE', status: 'STILL_OPEN'}], E5: 'Synthetic demo; financial impact is not established.'
  }};
const answer = {run_id: '156', deal_id: '383876123334', evidence_receipt: bundle.evidence_receipt,
  rule_ids: ['R2_OVERDUE_CLOSE_DATE'], root_cause_status: 'NOT_ESTABLISHED',
  explanation: 'The deal close date is six days before the fixed evaluation date.', evidence_ids: ['E2', 'E3'],
  unknowns: ['Is the close date correct or should it be updated to reflect a realistic future date?'],
  options: [
    {id: 'A', action: 'Update the close date to a future date or mark the deal as overdue',
      benefit: 'Aligns with policy, reduces risk of missed deadlines', tradeoff: 'May delay revenue recognition if the deal is still viable'},
    {id: 'B', action: 'Mark the deal as closed (won or lost) based on current status',
      benefit: 'Clears pipeline and reduces clutter', tradeoff: 'Risk of prematurely closing a potentially viable opportunity'}
  ], recommended_option_id: 'A', next_action: 'Contact the assigned sales owner to confirm current status.'};
const prepared = () => ({run_id: '156', deal_id: bundle.deal_id, deal_name: 'DEMO-03 - Overdue', evidence_bundle: structuredClone(bundle)});
const result = () => ({output: JSON.stringify(answer), intermediateSteps: [{
  action: {tool: 'read_crm_evidence', toolInput: {input: bundle.deal_id}},
  observation: JSON.stringify([{response: JSON.stringify(bundle)}])
}]});
function run(r = result(), p = prepared()) {
  return evaluate({all: () => [{json: r}]}, () => ({first: () => ({json: p})}), {id: '156'}, Clock)[0].json;
}
let total = 0;
const test = (label, fn) => {fn(); total++; console.log('PASS ' + label);};
test('observed n8n wrapper and toolInput shape pass provenance checks', () => {
  const out = run(); assert.equal(out.tool_evidence_matched, true);
  assert.equal(out.validation_status, 'STRUCTURE_AND_TOOL_EVIDENCE_CHECKED');
});
test('posted recommendation language gets both review flags, not approval', () => {
  const out = run(); assert.deepEqual(out.content_review_flags, [
    'UNSUPPORTED_FINANCIAL_IMPACT_LANGUAGE', 'RECORD_CHANGE_PROPOSAL_REQUIRES_HUMAN_CONFIRMATION']);
  assert.equal(out.content_review_status, 'REVISION_REQUIRED'); assert.equal(out.recommendations_approved, false);
});
test('investigation-only recommendations still require human review', () => {
  const r = result(), a = structuredClone(answer);
  a.options = [{id: 'A', action: 'Ask assigned owner to confirm current status.', benefit: 'Clarifies the next step.', tradeoff: 'Requires a response.'},
    {id: 'B', action: 'Review recorded commercial evidence with the owner.', benefit: 'Adds context.', tradeoff: 'Requires review time.'}];
  r.output = JSON.stringify(a); const out = run(r);
  assert.deepEqual(out.content_review_flags, []); assert.equal(out.content_review_status, 'HUMAN_REVIEW_REQUIRED');
  assert.equal(out.human_review_required, true); assert.equal(out.recommendations_approved, false);
});
test('direct observation also works', () => {
  const r = result(); r.intermediateSteps[0].observation = JSON.stringify(bundle); assert.equal(run(r).tool_evidence_matched, true);
});
test('key-order changes do not cause false mismatches', () => {
  const r = result(), reverse = Object.fromEntries(Object.entries(bundle).reverse());
  r.intermediateSteps[0].observation = JSON.stringify([{response: JSON.stringify(reverse)}]);
  assert.equal(run(r).tool_evidence_matched, true);
});
test('altered field evidence is rejected', () => {
  const r = result(), altered = structuredClone(bundle); altered.evidence.E3.amount = 999;
  r.intermediateSteps[0].observation = JSON.stringify([{response: JSON.stringify(altered)}]);
  assert.throws(() => run(r), /No selected-deal tool response/);
});
test('multiple response wrappers are rejected', () => {
  const r = result(); r.intermediateSteps[0].observation = JSON.stringify([{response: JSON.stringify(bundle)}, {response: JSON.stringify(bundle)}]);
  assert.throws(() => run(r), /No selected-deal tool response/);
});
test('missing, wrong-deal and unexpected tool calls are rejected', () => {
  let r = result(); r.intermediateSteps = []; assert.throws(() => run(r), /No tool calls/);
  r = result(); r.intermediateSteps[0].action.toolInput.input = 'other'; assert.throws(() => run(r), /No selected-deal/);
  r = result(); r.intermediateSteps[0].action.tool = 'write_crm'; assert.throws(() => run(r), /Unexpected tool/);
});
test('wrong run, future read and expired read are rejected', () => {
  for (const update of [p => p.evidence_bundle.run_id = 'old', p => p.evidence_bundle.evidence.E1.read.observed_at = new Date(time + 60000).toISOString(),
    p => p.evidence_bundle.evidence.E1.read.observed_at = new Date(time - 600000).toISOString()]) {
    const p = prepared(); update(p); assert.throws(() => run(result(), p), /Fresh, complete evidence/);
  }
});
test('wrong answer identities, fabricated rules and root-cause marker are rejected', () => {
  for (const [key, value] of [['run_id', 'old'], ['deal_id', 'other'], ['evidence_receipt', 'fake'], ['rule_ids', ['R1_MISSING_OWNER']], ['root_cause_status', 'PROVEN']]) {
    const r = result(), a = structuredClone(answer); a[key] = value; r.output = JSON.stringify(a);
    assert.throws(() => run(r), /does not match|changed the current/);
  }
});
test('malformed JSON, invalid references and malformed options are rejected', () => {
  let r = result(); r.output = 'not json'; assert.throws(() => run(r), /not valid JSON/);
  for (const [key, value] of [['evidence_ids', ['E99']], ['options', []], ['recommended_option_id', 'C']]) {
    r = result(); const a = structuredClone(answer); a[key] = value; r.output = JSON.stringify(a); assert.throws(() => run(r), /Invalid evidence|Expected options/);
  }
});
test('markdown preserves evidence and labels recommendations unapproved', () => {
  const md = run().ai_investigation_markdown;
  assert.match(md, /REVISION_REQUIRED/); assert.match(md, /Recommendations are unapproved/);
  assert.match(md, /do not prove every AI question/); assert.match(md, /2026-12-15/);
});

function currentCase(explanation, action = 'Ask the assigned sales owner to confirm the current status and whether the close date should be updated') {
  const p = prepared(), b = p.evidence_bundle;
  b.evidence.E1.context.activity_threshold_days = 14;
  Object.assign(b.evidence.E2.checks, {activity_check: 'GRACE_PERIOD_NO_CONTACT', owner_check: 'PASS', amount_check: 'PASS', handoff_check: 'NOT_APPLICABLE'});
  Object.assign(b.evidence.E3, {last_contacted_date: null, deal_age_without_recorded_contact: 0});
  const a = structuredClone(answer);
  a.explanation = explanation;
  a.options = [{id: 'A', action, benefit: 'Clarifies status.', tradeoff: 'Depends on owner response time.'},
    {id: 'B', action: 'Review recorded evidence with the owner to verify the overdue close date and any recorded activity.', benefit: 'Adds context.', tradeoff: 'Requires review time.'}];
  a.next_action = 'Contact the assigned owner to confirm current status and whether the close date needs correction.';
  const r = result(); r.output = JSON.stringify(a);
  r.intermediateSteps[0].observation = JSON.stringify([{response: JSON.stringify(b)}]);
  return {p, r};
}
const corrected = 'The close date is six days before the evaluation date. The contact grace period has not expired. No last-contacted timestamp is recorded in the fetched field.';
test('the original confirmation question no longer causes a record-change false positive', () => {
  const {p, r} = currentCase(corrected); const out = run(r, p);
  assert.deepEqual(out.content_review_flags, []);
  assert.equal(out.content_review_status, 'HUMAN_REVIEW_REQUIRED');
});
test('reported wrong grace and date wording are caught without a false record-change warning', () => {
  const {p, r} = currentCase('The close date is 6 days past the evaluation date. The activity policy indicates a grace period has expired.');
  const out = run(r, p);
  assert.deepEqual(out.content_review_flags, ['AI_GRACE_PERIOD_INTERPRETATION_CONTRADICTS_RULE_OUTPUT', 'AI_DATE_DIRECTION_REQUIRES_REVISION']);
  assert.equal(out.content_review_status, 'REVISION_REQUIRED');
});
test('exported facts remain correct even when the AI explanation is wrong', () => {
  const {p, r} = currentCase('The grace period has expired.'); const out = run(r, p);
  assert.match(out.rule_summary, /6 calendar days before evaluation date 2026-12-21/);
  assert.match(out.activity_summary, /Creation age is 0 calendar days/);
  assert.match(out.activity_summary, /within the 14-day grace period/);
  assert.match(out.activity_summary, /grace period has not expired/);
  assert.ok(!out.ai_investigation_markdown.includes('The grace period has expired.'));
  assert.equal(out.ai_answer.explanation, 'The grace period has expired.');
  assert.equal(out.summary_source, 'DETERMINISTIC_RULE_OUTPUT');
});
test('date and rule identifiers retain their characters in the summary', () => {
  const {p, r} = currentCase(corrected); const out = run(r, p);
  assert.match(out.ai_investigation_markdown, /R2_OVERDUE_CLOSE_DATE/);
  assert.ok(!out.ai_investigation_markdown.includes('R2OVERDUECLOSEDATE'));
});
test('direct, delegated, conditional and combined edit instructions still get flagged', () => {
  for (const action of ['Update the close date to tomorrow.', 'Close the deal.', 'Ask the sales owner to update the close date.',
    'Confirm current status and update the close date.', 'After confirmation, mark the deal as closed lost.']) {
    const {p, r} = currentCase(corrected, action); const out = run(r, p);
    assert.ok(out.content_review_flags.includes('RECORD_CHANGE_PROPOSAL_REQUIRES_HUMAN_CONFIRMATION'), action);
  }
});
test('review questions, close-date nouns and negative instructions are not edits', () => {
  for (const action of ['Ask the owner whether to update the close date.', 'Review the close date with the owner.',
    'Confirm whether the close date should be updated.', 'Do not update the close date without confirmed evidence.']) {
    const {p, r} = currentCase(corrected, action); assert.deepEqual(run(r, p).content_review_flags, [], action);
  }
});
test('the 14-day grace boundary is accepted and inconsistent grace evidence is rejected', () => {
  let {p, r} = currentCase(corrected);
  p.evidence_bundle.evidence.E3.deal_age_without_recorded_contact = 14;
  r.intermediateSteps[0].observation = JSON.stringify([{response: JSON.stringify(p.evidence_bundle)}]);
  assert.match(run(r, p).activity_summary, /within the 14-day grace period/);
  p.evidence_bundle.evidence.E3.deal_age_without_recorded_contact = 15;
  r.intermediateSteps[0].observation = JSON.stringify([{response: JSON.stringify(p.evidence_bundle)}]);
  assert.throws(() => run(r, p), /Inconsistent contact grace-period/);
});
test('stale-contact failure is not described as being inside grace', () => {
  const {p, r} = currentCase('The contact check fails.');
  p.evidence_bundle.evidence.E2.checks.activity_check = 'FAIL';
  p.evidence_bundle.evidence.E3.activity_failure_reason = 'NO_RECORDED_CONTACT_AFTER_GRACE';
  r.intermediateSteps[0].observation = JSON.stringify([{response: JSON.stringify(p.evidence_bundle)}]);
  const out = run(r, p); assert.match(out.activity_summary, /check fails/); assert.ok(!out.activity_summary.includes('within the'));
});

function cleanCase(rawChanges = {}) {
  const p = prepared(), b = p.evidence_bundle;
  b.deal_id = '383330427578'; p.deal_id = b.deal_id; p.deal_name = 'DEMO-16 - Missing Handoff';
  b.evidence_receipt = b.run_id + '|' + b.deal_id + '|' + b.evidence.E1.read.observed_at;
  b.evidence.E1.deal_id = b.deal_id;
  b.evidence.E2.current_rule_ids = [];
  b.evidence.E2.checks = {owner_check:'NOT_APPLICABLE',overdue_check:'NOT_APPLICABLE',amount_check:'NOT_APPLICABLE',activity_check:'NOT_APPLICABLE',handoff_check:'PASS',review_notes:[],check_status:'NO_ISSUES_IN_APPLICABLE_CHECKS'};
  b.evidence.E3.stage_id = 'closedwon';
  const a = {...structuredClone(answer), run_id:b.run_id,deal_id:b.deal_id,evidence_receipt:b.evidence_receipt,rule_ids:[],
    explanation:'No current findings were emitted by the configured checks.',unknowns:[],...rawChanges};
  const r = {output:JSON.stringify(a),intermediateSteps:[{action:{tool:'read_crm_evidence',toolInput:{input:b.deal_id}},observation:JSON.stringify([{response:JSON.stringify(b)}])}]};
  return {p,r};
}
test('observed clean-case empty unknowns no longer fail validation', () => {
  const {p,r} = cleanCase(); const out = run(r,p);
  assert.equal(out.clean_case,true);assert.equal(out.ai_answer_source,'DETERMINISTIC_CLEAN_CASE');
  assert.deepEqual(out.ai_answer.unknowns,[]);assert.deepEqual(out.ai_answer.options,[]);assert.equal(out.ai_answer.recommended_option_id,null);
});
test('clean cases support an empty or null model next_action and empty options', () => {
  for(const next of ['',null]) {
    const {p,r}=cleanCase({next_action:next,options:[],recommended_option_id:null});
    assert.match(run(r,p).ai_answer.next_action,/No corrective action/);
  }
});
test('invented clean-case proposals are preserved for audit but withheld from the report', () => {
  const {p,r}=cleanCase({next_action:'Verify the missing close date.',unknowns:['Confirm the close date.']});
  const out=run(r,p);
  assert.equal(out.raw_ai_answer.next_action,'Verify the missing close date.');
  assert.ok(!out.ai_investigation_markdown.includes('Verify the missing close date.'));
  assert.ok(!out.ai_investigation_markdown.includes('Confirm the close date.'));
  assert.match(out.ai_investigation_markdown,/No corrective action/);
});
test('clean-case normalization never bypasses tool or identity checks', () => {
  let {p,r}=cleanCase();r.intermediateSteps=[];assert.throws(()=>run(r,p),/No tool calls/);
  ({p,r}=cleanCase());const a=JSON.parse(r.output);a.deal_id='other';r.output=JSON.stringify(a);assert.throws(()=>run(r,p),/does not match/);
});
test('a real finding with empty questions still fails with a field-specific message', () => {
  const r=result(),a=JSON.parse(r.output);a.unknowns=[];r.output=JSON.stringify(a);
  assert.throws(()=>run(r),/unknowns must contain 1 to 5/);
});
test('data-review notes prevent a deal being treated as clean', () => {
  const {p,r}=cleanCase();p.evidence_bundle.evidence.E2.checks.review_notes=['Confirm source coverage.'];
  r.intermediateSteps[0].observation=JSON.stringify([{response:JSON.stringify(p.evidence_bundle)}]);
  assert.throws(()=>run(r,p),/unknowns must contain 1 to 5/);
});
test('new validator output keeps the report-builder schema contract', () => {
  const {p,r}=cleanCase();const out=run(r,p);
  assert.equal(out.schema,'CRM_AI_INVESTIGATION_V3');assert.equal(out.validator_version,'4');
  assert.equal(out.tool_evidence_matched,true);assert.deepEqual(out.content_review_flags,[]);
});
test('clean-case validator output feeds the actual HTML builder and Excel row code', () => {
  const baseUrl=import.meta.url;
  const source=fs.readFileSync(new URL('./report_tests.mjs',baseUrl),'utf8');
  const prefix=source.slice(0,source.indexOf('let count = 0;')).replace(/^import .*$/gm,'').replace(/import\.meta\.url/g,'baseUrl');
  const fixtureFactory=new Function('fs','baseUrl',prefix+';return fixture;')(fs,baseUrl);
  const f=fixtureFactory();const {p,r}=cleanCase();const b=p.evidence_bundle;
  b.run_id=f.snapshot.read.run_id;p.run_id=b.run_id;b.evidence.E1.read=structuredClone(f.snapshot.read);
  b.evidence.E1.context=structuredClone(f.snapshot.context);
  b.evidence_receipt=[b.run_id,b.deal_id,b.evidence.E1.read.observed_at].join('|');
  const a=JSON.parse(r.output);a.run_id=b.run_id;a.evidence_receipt=b.evidence_receipt;a.unknowns=[];a.next_action=null;
  r.output=JSON.stringify(a);r.intermediateSteps[0].observation=JSON.stringify([{response:JSON.stringify(b)}]);
  class ReportClock extends Date {static now(){return Date.parse(b.evidence.E1.read.observed_at)+1000;}}
  const validated=evaluate({all:()=>[{json:r}]},()=>({first:()=>({json:p})}),{id:b.run_id},ReportClock)[0].json;
  const nodes={'Capture CRM Snapshot':f.snapshot,'Compare CRM Snapshots':{report_json:JSON.stringify(f.resolution)}};
  const buildCode=fs.readFileSync(new URL('../code_reference/Build_Business_Reports.js',baseUrl),'utf8');
  const built=new Function('$input','$','$execution','Date','Buffer',buildCode)(
    {first:()=>({json:validated})},name=>({first:()=>({json:nodes[name]})}),{id:b.run_id},ReportClock,Buffer)[0].json;
  assert.equal(built.summary.total_findings,2);assert.equal(built.selected_deal.ai_display_status,'WITHHELD_NO_CURRENT_FINDINGS');
  assert.match(built.brief_html,/No corrective action is required/);
  const rowsCode=fs.readFileSync(new URL('../code_reference/Prepare_Excel_Action_Rows.js',baseUrl),'utf8');
  const rows=new Function('$input','$execution',rowsCode)({first:()=>({json:built})},{id:b.run_id});
  assert.equal(rows.length,2);assert.deepEqual(rows.map(row=>row.json['Rule ID']),['R2_OVERDUE_CLOSE_DATE','R1_MISSING_OWNER']);
});
console.log(`${total} local validator checks passed. The clean case does not require invented questions or corrective options.`);
