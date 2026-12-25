import assert from 'node:assert/strict';
import {fixtures,assess} from './harness.mjs';
let count=0;const test=(name,fn)=>{fn();count++;console.log('PASS '+name);};
function deal(properties={}){const d=fixtures()[1];Object.assign(d.properties,properties);return d;}
const check=d=>assess([d]).outputs['Check Closed Won Handoff'][0].json;
test('missing owner fails only in the mapped open stage',()=>{
 assert.equal(check(deal({hubspot_owner_id:null})).owner_check,'FAIL');
 assert.equal(check(deal({hubspot_owner_id:'owner'})).owner_check,'PASS');
});
test('due today passes and yesterday fails the date rule',()=>{
 assert.equal(check(deal({closedate:'2026-12-21'})).overdue_check,'PASS');
 assert.equal(check(deal({closedate:'2026-12-20'})).days_overdue,1);
});
test('missing or malformed close dates require review',()=>{
 for(const v of [null,'tomorrow','2026-02-30'])assert.equal(check(deal({closedate:v})).overdue_check,'NEEDS_REVIEW');
});
test('amount rejects blank, malformed, zero and negative values while accepting a positive decimal',()=>{
 for(const amount of [null,'bad','0','-1'])assert.equal(check(deal({amount})).amount_check,'FAIL');
 assert.equal(check(deal({amount:'12.50'})).amount_check,'PASS');
});
test('recorded-contact threshold is strictly greater than 14 calendar days',()=>{
 assert.equal(check(deal({notes_last_contacted:'2026-12-07T00:00:00Z'})).activity_check,'PASS');
 assert.equal(check(deal({notes_last_contacted:'2026-12-06T00:00:00Z'})).activity_check,'FAIL');
});
test('blank contact at 14 days is grace and at 15 days is a finding',()=>{
 assert.equal(check(deal({notes_last_contacted:null,createdate:'2026-12-07T00:00:00Z'})).activity_check,'GRACE_PERIOD_NO_CONTACT');
 assert.equal(check(deal({notes_last_contacted:null,createdate:'2026-12-06T00:00:00Z'})).activity_check,'FAIL');
});
test('future contact and omitted required properties require review',()=>{
 assert.equal(check(deal({notes_last_contacted:'2026-12-22T00:00:00Z'})).activity_check,'NEEDS_REVIEW');
 const d=deal();delete d.properties.notes_last_contacted;assert.equal(check(d).activity_check,'NEEDS_REVIEW');
});
test('accepted status alone cannot clear three missing handoff fields',()=>{
 const d=check(deal({dealstage:'closedwon',onboarding_owner_email:null,onboarding_kickoff_date:null,onboarding_handoff_summary:null}));
 assert.equal(d.handoff_check,'FAIL');assert.equal(d.handoff_gaps.length,3);assert.equal(d.findings.length,1);
});
test('ready awaits acceptance and unknown status requires review',()=>{
 assert.equal(check(deal({dealstage:'closedwon',onboarding_handoff_status:'Ready'})).handoff_check,'AWAITING_ACCEPTANCE');
 assert.equal(check(deal({dealstage:'closedwon',onboarding_handoff_status:'Unmapped'})).handoff_check,'NEEDS_REVIEW');
});
test('invalid email, kickoff and short summary cannot pass a won handoff',()=>{
 for(const field of [{onboarding_owner_email:'invalid'},{onboarding_kickoff_date:'2026-02-30'},{onboarding_handoff_summary:'TBD'}]){
  assert.equal(check(deal({dealstage:'closedwon',...field})).handoff_check,'FAIL');
 }
});
test('closed stage applicability does not invent open-deal failures',()=>{
 const won=check(deal({dealstage:'closedwon',hubspot_owner_id:null,amount:'0'}));
 assert.equal(won.handoff_check,'PASS');assert.equal(won.owner_check,'NOT_APPLICABLE');assert.equal(won.findings.length,0);
 assert.equal(check(deal({dealstage:'closedlost',hubspot_owner_id:null,amount:'0'})).check_status,'SKIPPED_CLOSED_LOST');
});
test('unmapped stage is review and partial pages are rejected',()=>{
 assert.equal(check(deal({dealstage:'other'})).check_status,'NEEDS_REVIEW');
 const e=assess([deal()]);const raw=structuredClone(e.outputs['Read HubSpot Deals']);raw[0].json.body.paging={next:{after:'next'}};
 assert.throws(()=>e.call('Normalize CRM Deals',raw),/Incomplete retrieval/);
});
console.log(`${count} named rule-boundary checks passed.`);
