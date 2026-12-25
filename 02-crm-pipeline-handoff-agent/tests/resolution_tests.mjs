import fs from "node:fs";
import assert from "node:assert/strict";
const sources=Object.fromEntries(["Start_CRM_Read","Normalize_CRM_Deals_v4","Check_Owner_And_Close_Date","Check_Required_Amount","Check_Stale_Customer_Activity","Check_Closed_Won_Handoff","Capture_CRM_Snapshot","Compare_CRM_Snapshots","Prepare_Resolution_Output"].map(n=>[n,fs.readFileSync(new URL("../code_reference/"+(n==="Normalize_CRM_Deals_v4"?"Normalize_CRM_Deals":n)+".js",import.meta.url),"utf8")]));
const compiled=Object.fromEntries(Object.entries(sources).map(([k,v])=>[k,new Function("$input","$","$execution","Date",v)]));
const baseTime=Date.parse("2026-12-22T00:00:00Z");
function runner(id,time){
 const nodes={};class ClockDate extends Date{constructor(...args){super(...(args.length?args:[time]));}static now(){return time;}}
 const call=(name,items)=>{const result=compiled[name]({all:()=>items},name=>({first:()=>nodes[name][0],all:()=>nodes[name]}),{id},ClockDate);return result;};
 return {call,nodes,id,time};
}
const keys=["onboarding_owner_email","onboarding_kickoff_date","onboarding_handoff_summary","onboarding_handoff_status"];
const complete={onboarding_owner_email:"cs.demo@example.com",onboarding_kickoff_date:"2026-12-28",onboarding_handoff_summary:"Scope: CRM setup. Success: first review done. Next: confirm agenda. Risk: missing data.",onboarding_handoff_status:"accepted"};
const fixture=(id,stage="qualifiedtobuy",props={})=>({id,properties:{dealname:id,pipeline:"default",dealstage:stage,hubspot_owner_id:"demo-owner",amount:"1000",closedate:"2026-12-31",createdate:"2026-12-21T10:00:00Z",notes_last_contacted:null,hs_lastmodifieddate:"2026-12-21T12:00:00Z",...Object.fromEntries(keys.map(k=>[k,null])),...props}});
const raw=[fixture("Connection Test"),fixture("DEMO-01"),fixture("DEMO-02","qualifiedtobuy",{hubspot_owner_id:null}),fixture("DEMO-03","qualifiedtobuy",{closedate:"2026-12-15"}),fixture("DEMO-04"),fixture("DEMO-05","qualifiedtobuy",{closedate:"2026-12-21"}),fixture("DEMO-06","closedwon",{hubspot_owner_id:null,onboarding_handoff_status:"pending"}),fixture("DEMO-07","closedlost"),fixture("DEMO-08"),fixture("DEMO-09"),fixture("DEMO-10"),fixture("DEMO-11","qualifiedtobuy",{notes_last_contacted:"2026-12-01T05:00:00Z"}),fixture("DEMO-12","qualifiedtobuy",{notes_last_contacted:"2026-12-18T05:00:00Z"}),fixture("DEMO-13","qualifiedtobuy",{notes_last_contacted:"2026-12-07T05:00:00Z"}),fixture("DEMO-14","qualifiedtobuy",{createdate:"2026-12-01T05:00:00Z"}),fixture("DEMO-15","closedwon",complete),fixture("DEMO-16","closedwon",{onboarding_handoff_status:"pending"}),fixture("DEMO-17","closedwon",{...complete,onboarding_handoff_status:"ready"})];
const fixed=structuredClone(raw);
for(const i of [11,14])fixed[i].properties.notes_last_contacted="2026-12-21T15:00:00Z";
for(const i of [6,16,17])Object.assign(fixed[i].properties,complete);
function snapshot(rows,id,offset=0,overrides={}){
 const r=runner(id,baseTime+offset);r.nodes["Start CRM Read"]=r.call("Start_CRM_Read",[{}]);
 const transport={statusCode:200,headers:{date:new Date(r.time).toUTCString(),"x-hubspot-correlation-id":"request-"+id},body:{total:rows.length,results:rows},...overrides};
 let items=r.call("Normalize_CRM_Deals_v4",[{json:transport}]);
 for(const name of ["Check_Owner_And_Close_Date","Check_Required_Amount","Check_Stale_Customer_Activity","Check_Closed_Won_Handoff"])items=r.call(name,items);
 r.nodes["Capture CRM Snapshot"]=r.call("Capture_CRM_Snapshot",items);
 return r;
}
function compare(r,stateRow=null){return r.call("Compare_CRM_Snapshots",[{json:stateRow||{}}])[0].json;}
const stateRow=r=>({tracker_id:r.tracker_id,payload_json:r.payload_json});
const report=r=>JSON.parse(r.report_json);
const initial=compare(snapshot(raw,"run-1"));
const corrected=compare(snapshot(fixed,"run-2",10000),stateRow(initial));
const steady=compare(snapshot(fixed,"run-3",20000),stateRow(corrected));
let total=0;const test=(name,fn)=>{fn();total++;console.log("PASS "+name);};
test("observed seven-finding baseline is captured without inventing past resolutions",()=>{
 const r=report(initial);assert.equal(r.summary.current_open_findings,7);assert.equal(r.summary.baseline_created,true);assert.equal(r.summary.verified_cleared_this_run,0);
 assert.ok(r.events.every(e=>e.status==="BASELINE_OPEN"));
});
test("five source-backed corrections produce two open findings and five verified clearances",()=>{
 const r=report(corrected);assert.equal(r.summary.current_open_findings,2);assert.equal(r.summary.verified_cleared_this_run,5);assert.equal(r.summary.unverified_cases,0);
 assert.equal(r.events.filter(e=>e.status==="STILL_OPEN").length,2);
});
test("baseline is immutable and snapshots retain source before/after values",()=>{
 const first=JSON.parse(initial.payload_json),second=JSON.parse(corrected.payload_json);assert.deepEqual(first.baseline,second.baseline);
 const event=report(corrected).events.find(e=>e.deal_id==="DEMO-14");assert.equal(event.before.last_contacted_at,null);assert.equal(event.after.last_contacted_at,"2026-12-21T15:00:00Z");
});
test("unchanged cleared findings are not counted again",()=>{
 const r=report(steady);assert.equal(r.summary.verified_cleared_this_run,0);assert.equal(r.events.filter(e=>e.status==="REMAINS_CLEAR").length,5);
});
test("cleared handoff that regresses is marked reopened",()=>{
 const again=structuredClone(fixed);again[17].properties.onboarding_handoff_status="ready";
 const r=report(compare(snapshot(again,"run-4",30000),stateRow(steady)));assert.equal(r.summary.reopened_this_run,1);assert.equal(r.summary.current_open_findings,3);
});
test("a new amount issue receives its own first-seen time",()=>{
 const rows=structuredClone(fixed);rows[9].properties.amount="0";const r=report(compare(snapshot(rows,"new",30000),stateRow(steady)));
 const e=r.events.find(e=>e.rule_id==="R3_REQUIRED_AMOUNT");assert.equal(e.status,"NEW_FINDING");assert.equal(e.first_seen_at,r.read.observed_at);
});
test("disappeared deal is review, not resolution",()=>{
 const rows=raw.filter(d=>d.id!=="DEMO-16");const r=report(compare(snapshot(rows,"missing",30000),stateRow(initial)));
 assert.equal(r.events.find(e=>e.deal_id==="DEMO-16").status,"MISSING_FROM_READ");assert.equal(r.summary.verified_cleared_this_run,0);
});
test("stage change is not silently treated as a correction",()=>{
 const rows=structuredClone(raw);rows[6].properties.dealstage="closedlost";
 const r=report(compare(snapshot(rows,"scope",30000),stateRow(initial)));assert.equal(r.events.find(e=>e.deal_id==="DEMO-06").status,"SCOPE_CHANGED_REVIEW");
});
test("editing creation date to enter grace cannot close a stale-contact issue",()=>{
 const rows=structuredClone(raw);rows[14].properties.createdate="2026-12-21T10:00:00Z";
 const r=report(compare(snapshot(rows,"grace",30000),stateRow(initial)));assert.equal(r.events.find(e=>e.deal_id==="DEMO-14").status,"UNVERIFIED_REVIEW");
});
test("invalid replacement contact date cannot close the issue",()=>{
 const rows=structuredClone(raw);rows[11].properties.notes_last_contacted="invalid";
 const r=report(compare(snapshot(rows,"invalid-contact",30000),stateRow(initial)));assert.equal(r.events.find(e=>e.deal_id==="DEMO-11").status,"UNVERIFIED_REVIEW");
});
test("owner and overdue clearances require corresponding field evidence",()=>{
 const rows=structuredClone(fixed);rows[2].properties.hubspot_owner_id="new-owner";rows[3].properties.closedate="2026-12-31";
 const r=report(compare(snapshot(rows,"all-fixed",30000),stateRow(corrected)));assert.equal(r.summary.current_open_findings,0);assert.equal(r.summary.verified_cleared_this_run,2);
});
test("amount clearance requires a positive parsed amount",()=>{
 const bad=structuredClone(fixed);bad[9].properties.amount="0";const first=compare(snapshot(bad,"amount-base",30000));
 const r=report(compare(snapshot(fixed,"amount-fixed",40000),stateRow(first)));assert.equal(r.events.find(e=>e.rule_id==="R3_REQUIRED_AMOUNT").status,"VERIFIED_CLEARED");
});
test("changed evaluation date or policy requires a new baseline",()=>{
 const r=snapshot(fixed,"policy",30000);r.nodes["Capture CRM Snapshot"][0].json.context.evaluation_date="2026-12-22";
 assert.throws(()=>compare(r,stateRow(initial)),/Policy/);
});
test("same execution, repeated request ID and old snapshot are rejected",()=>{
 assert.throws(()=>compare(snapshot(raw,"run-1",30000),stateRow(initial)),/reused/);
 const r=snapshot(raw,"repeat-request",30000);r.nodes["Capture CRM Snapshot"][0].json.read.request_id="request-run-1";
 assert.throws(()=>compare(r,stateRow(initial)),/reused/);
 const old=runner("later",baseTime+600000);old.nodes["Capture CRM Snapshot"]=snapshot(raw,"run-1").nodes["Capture CRM Snapshot"];
 assert.throws(()=>compare(old,stateRow(initial)),/Current-run/);
});
test("missing, old, future and cached HTTP timestamps fail before validation",()=>{
 for(const headers of [{},{date:new Date(baseTime-600000).toUTCString()},{date:new Date(baseTime+600000).toUTCString()},{date:new Date(baseTime).toUTCString(),age:"30"}]){
 assert.throws(()=>snapshot(raw,"bad-http",0,{headers}),/Fresh-read guard/);}
});
test("non-200 response and missing full-response envelope fail",()=>{
 assert.throws(()=>snapshot(raw,"bad-status",0,{statusCode:403}),/Fresh-read guard/);
 assert.throws(()=>snapshot(raw,"no-status",0,{statusCode:undefined}),/Fresh-read guard/);
});
test("a pinned Start node from another execution is rejected",()=>{
 const r=runner("now",baseTime);r.nodes["Start CRM Read"]=[{json:{read_run_id:"old",read_started_at:new Date(baseTime).toISOString()}}];
 assert.throws(()=>r.call("Normalize_CRM_Deals_v4",[{json:{statusCode:200,headers:{date:new Date(baseTime).toUTCString()},body:{total:raw.length,results:raw}}}]),/Fresh-read guard/);
});
test("partial pages and duplicate snapshot rows are rejected",()=>{
 assert.throws(()=>snapshot(raw,"partial",0,{body:{total:19,results:raw}}),/Incomplete retrieval/);
 const r=snapshot(raw,"duplicate",30000);const d=r.nodes["Capture CRM Snapshot"][0].json.deals[0];
 assert.throws(()=>r.call("Capture_CRM_Snapshot",[{json:d},{json:d}]),/Incomplete, duplicate/);
});
test("duplicate or malformed tracking state is rejected",()=>{
 const r=snapshot(raw,"bad-state",30000);
 assert.throws(()=>r.call("Compare_CRM_Snapshots",[{json:stateRow(initial)},{json:stateRow(initial)}]),/at most one/);
 assert.throws(()=>compare(r,{tracker_id:"CRM_WEEK1_V1",payload_json:"{}"}),/incomplete/);
});
test("zero-finding first baseline does not invent an issue history",()=>{
 const clean=structuredClone(fixed);clean[2].properties.hubspot_owner_id="owner";clean[3].properties.closedate="2026-12-31";
 const r=report(compare(snapshot(clean,"clean",30000)));assert.equal(r.summary.current_open_findings,0);assert.equal(r.events.length,0);
});
test("output is ready for a single-row upsert and Markdown export",()=>{
 const r=snapshot(fixed,"output",30000);const result=compare(r,stateRow(initial));r.nodes["Compare CRM Snapshots"]=[{json:result}];
 const exported=r.call("Prepare_Resolution_Output",[{json:{}}]);assert.equal(exported.length,1);assert.equal(exported[0].json.resolution_markdown,result.resolution_markdown);
 assert.ok(result.resolution_markdown.includes("5 newly verified cleared"));assert.ok(result.resolution_markdown.includes("not proof of real-world"));
});
console.log(`${total} local resolution integration checks passed. n8n Data Table configuration and live HTTP headers must be verified by the user.`);
