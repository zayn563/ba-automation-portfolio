// Shared pure state transitions. Embedded into Code nodes by the workflow builder.
const CaseTracker=(()=>{
 const manual=['Open','In review','Correction requested','Awaiting recheck','Explained difference'];
 const statuses=[...manual,'Resolved by recheck'];
 const clone=x=>JSON.parse(JSON.stringify(x));
 const canonical=x=>JSON.stringify((function sort(v){if(Array.isArray(v))return v.map(sort);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,sort(v[k])]));return v;})(x));
 const trim=v=>String(v??'').trim();
 const iso=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
 function context(workspace,start,end,profile){
  workspace=trim(workspace);if(!workspace||workspace.length>60||/[\x00-\x1F]/.test(workspace))throw Error('Enter a workspace name of 1–60 characters.');
  if(!iso(start)||!iso(end)||start>end||(Date.parse(end)-Date.parse(start))/86400000>6)throw Error('Use valid start/end dates covering one to seven days.');
  return {workspace,workspace_key:workspace.normalize('NFKC').toLowerCase().replace(/\s+/g,' '),period_start:start,period_end:end,profile:clone(profile)};
 }
 const scopeKey=c=>canonical([c.workspace_key,c.period_start,c.period_end,c.profile]);
 function validate(s){
  if(!s||s.schema_version!==2||!s.scopes||!s.cases||!s.runs||!s.applied_events||!Number.isSafeInteger(s.next_case)||s.next_case<1||!Number.isSafeInteger(s.next_scope)||s.next_scope<1)throw Error('The local store schema is invalid. Restore a valid backup; do not overwrite it with the seed file.');
  for(const c of Object.values(s.cases))if(!statuses.includes(c.status)||!Number.isSafeInteger(c.version)||c.version<1||!Array.isArray(c.events))throw Error('A saved case is invalid. Restore or inspect the local store before continuing.');
 }
 function scopeFor(s,c,create=false){const key=scopeKey(c);let scope=Object.values(s.scopes).find(x=>x.identity===key);if(!scope&&create){const id='SCOPE-'+String(s.next_scope++).padStart(6,'0');scope={scope_id:id,identity:key,...clone(c),latest_run:null,run_ids:[]};s.scopes[id]=scope;}return scope;}
 const evidenceFields=x=>({invoice_id:x.invoice_id,invoice_date:x.invoice_date,posting_date:x.posting_date,outlet_id:x.outlet_id,branch_id:x.branch_id,currency:x.currency,amount_minor:x.amount_minor,raw_amount:x.amount_minor===null?x.raw_amount:undefined,document_type:x.document_type,valid:x.valid,issues:[...x.issues].sort()});
 function signature(c){const rows=source=>c[source].filter(x=>x.disposition!=='Duplicate').map(evidenceFields).sort((a,b)=>canonical(a).localeCompare(canonical(b)));return canonical({status:c.status,findings:[...c.findings].sort(),Sales:rows('sales_rows'),Finance:rows('finance_rows')});}
 const snapshot=(c,runId,at)=>({run_id:runId,at,comparison:clone(c)});
 function event(c,id,at,kind,actor,from,to,note,runId=null,reference=''){
  c.events.push({event_id:id,at,kind,actor,from_status:from,to_status:to,note,run_id:runId,evidence_reference:reference,case_version:c.version,owner:c.assigned_owner||'',corrected_invoice_id:c.corrected_invoice_id||null});
 }
 function checkSize(s){
  if(Object.keys(s.cases).length>2000||Object.keys(s.runs).length>100||Object.values(s.cases).reduce((n,c)=>n+c.events.length,0)>20000)throw Error('The learning-store capacity is reached. Export a backup and archive this store before extending the limits. No history was deleted.');
  const text=JSON.stringify(s);if(Buffer.byteLength(text,'utf8')>4*1024*1024)throw Error('The saved investigation store exceeds the 4 MiB learning limit. Export a backup and archive the store before extending capacity. No history was deleted.');return text;
 }
 function observe(c,current,runId,at,id,changes){
  const from=c.status,oldSignature=c.fingerprint,newSignature=signature(current);c.version++;
  c.latest=snapshot(current,runId,at);c.last_seen_run=runId;c.last_checked_run=runId;c.updated_at=at;c.fingerprint=newSignature;c.suggested_owner=current.owner;
  if(current.status==='Matched'){
   if(!current.comparable||current.sales_candidates!==1||current.finance_candidates!==1||current.findings.length||!Number.isSafeInteger(current.sales_minor)||!Number.isSafeInteger(current.finance_minor)||[...current.sales_rows,...current.finance_rows].filter(x=>x.disposition!=='Duplicate').some(x=>!x.valid))throw Error('A matched result lacks valid, unambiguous evidence from both sources. The saved log was not changed.');
   c.status='Resolved by recheck';c.tracking_result=c.corrected_invoice_id?'Linked invoice matched on recheck':'Matched on recheck';
   c.resolution={run_id:runId,at,linked_invoice_id:c.corrected_invoice_id||null};c.accepted_fingerprint=null;
   if(from!=='Resolved by recheck')changes.resolved.push(c.case_id);
  }else{
   c.resolution=null;
   if(from==='Resolved by recheck'){c.status='Open';c.reopened_count++;c.accepted_fingerprint=null;changes.reopened.push(c.case_id);c.tracking_result='Discrepancy returned';}
   else if(oldSignature!==newSignature){c.status='Open';c.accepted_fingerprint=null;c.tracking_result='Finding or business evidence changed';if(from==='Explained difference'){c.reopened_count++;changes.reopened.push(c.case_id);}}
   else if(from==='Explained difference'&&c.accepted_fingerprint===newSignature){c.status='Explained difference';c.tracking_result='Same explained difference remains';}
   else if(from==='Awaiting recheck'){c.status='In review';c.tracking_result='Recheck completed; discrepancy remains';}
   else {c.tracking_result='Discrepancy remains';}
  }
  event(c,id+':'+c.case_id,at,c.status==='Resolved by recheck'?'Recheck matched':from!==c.status?'Recheck status changed':'Recheck observed','System',from,c.status,c.tracking_result,runId);
 }
 function reconcile(state,r,workspace,at,eventId){
  validate(state);if(r.result_state==='blocked')return {state,write_required:false,blocked:true};
  const ctx=context(workspace,r.period_start,r.period_end,r.profile),next=clone(state),scope=scopeFor(next,ctx,true),runId='RUN-'+r.report_id;
  const digest=canonical({profile:r.profile,period_start:r.period_start,period_end:r.period_end,source_rows:r.source_rows,summary:r.summary});
  if(next.applied_events[eventId]){
   const run=next.runs[runId];if(!run||run.scope_id!==scope.scope_id||run.digest!==digest)throw Error('This execution reference was already saved with different data. Start a fresh form submission.');
   return {state:clone(state),scope_id:scope.scope_id,write_required:false,replay:true,changes:{created:[],resolved:[],reopened:[],not_seen:[]}};
  }
  if(next.runs[runId])throw Error('This run reference already exists. Start a fresh form submission.');
  if(scope.last_action_at&&r.created_at<scope.last_action_at)throw Error('This reconciliation started before the latest saved update. Start a fresh form submission after the correction or review; no saved log was overwritten.');
  const previous=Object.values(next.cases).filter(x=>x.scope_id===scope.scope_id),byIdentity=new Map(previous.map(c=>[c.identity,c]));
  const currentByKey=new Map(r.cases.map(c=>[c.key,c])),observed=new Set(),changes={created:[],resolved:[],reopened:[],not_seen:[]};
  for(const current of r.cases){
   // Blank IDs have no stable identity. Their cases stay separate until a reviewer links a corrected ID.
   const identity=current.key.startsWith('ROW:')?canonical([scope.scope_id,runId,current.key]):canonical([scope.scope_id,current.key]);
   let c=byIdentity.get(identity);
   if(!c&&current.status!=='Matched'){
    const id='CASE-'+String(next.next_case++).padStart(6,'0'),snap=snapshot(current,runId,at);
    c={case_id:id,scope_id:scope.scope_id,identity,original_key:current.key,invoice_id:current.invoice_id,status:'Open',version:1,assigned_owner:'',suggested_owner:current.owner,opened_at:at,updated_at:at,last_seen_run:runId,last_checked_run:runId,tracking_result:'New discrepancy',fingerprint:signature(current),accepted_fingerprint:null,corrected_invoice_id:null,reopened_count:0,resolution:null,note:'',reviewer:'',evidence_reference:'',original:clone(snap),latest:clone(snap),events:[]};
    event(c,eventId+':'+id,at,'Case created','System','',c.status,current.findings.join('; '),runId);next.cases[id]=c;changes.created.push(id);
   }else if(c){observe(c,current,runId,at,eventId,changes);}
   if(c)observed.add(c.case_id);
  }
  for(const c of previous){
   if(observed.has(c.case_id))continue;
   const linked=c.corrected_invoice_id?currentByKey.get('ID:'+c.corrected_invoice_id):null;
   if(linked){observe(c,linked,runId,at,eventId,changes);observed.add(c.case_id);continue;}
   const from=c.status;c.version++;c.updated_at=at;c.last_checked_run=runId;c.tracking_result=c.corrected_invoice_id?'Linked invoice not present in latest run':'Invoice not present in latest run';c.status='Open';c.accepted_fingerprint=null;c.resolution=null;
   if(from==='Resolved by recheck'||from==='Explained difference'){c.reopened_count++;changes.reopened.push(c.case_id);}changes.not_seen.push(c.case_id);
   // Preserve last_seen_run and latest evidence; absence is not a new matching snapshot.
   event(c,eventId+':'+c.case_id,at,'Not rechecked','System',from,c.status,c.tracking_result,runId);
  }
  next.runs[runId]={run_id:runId,scope_id:scope.scope_id,at,digest,report:clone(r)};scope.latest_run=runId;scope.last_action_at=at;scope.run_ids.push(runId);next.applied_events[eventId]={kind:'reconciliation',run_id:runId,scope_id:scope.scope_id};
  checkSize(next);return {state:next,scope_id:scope.scope_id,write_required:true,changes};
 }
 function review(state,ctx,form,at,eventId){
  validate(state);const next=clone(state),scope=scopeFor(next,ctx,false);if(!scope)throw Error('No saved reconciliation exists for this workspace, period and rule profile.');
  const c=next.cases[trim(form['Case reference'])];if(!c||c.scope_id!==scope.scope_id)throw Error('The case reference does not belong to this selected workspace, period and profile.');
  const request={case_id:c.case_id,version:trim(form['Case version']),owner:trim(form.Owner),status:trim(form.Status),reviewer:trim(form.Reviewer),note:trim(form.Explanation),evidence:trim(form['Evidence reference']),linked:trim(form['Corrected invoice ID'])};
  const requestDigest=canonical(request);
  if(next.applied_events[eventId]){if(next.applied_events[eventId].digest!==requestDigest)throw Error('This review execution reference was already used with another request.');return {state:clone(state),scope_id:scope.scope_id,write_required:false,replay:true,case_id:c.case_id};}
  if(!/^\d+$/.test(request.version)||Number(request.version)!==c.version)throw Error('This review form is stale. Open the saved log and use the current case version before updating.');
  if(!manual.includes(request.status))throw Error('Select an allowed review status. Resolved by recheck can only be set by a fresh matching reconciliation.');
  if(!request.owner||request.owner.length>100||!request.reviewer||request.reviewer.length>100||!request.note||request.note.length>2000||request.evidence.length>1000)throw Error('Provide an owner, reviewer and explanation. Keep names within 100 characters, explanation within 2,000 and evidence reference within 1,000.');
  if(c.status==='Resolved by recheck'&&request.status!=='Open')throw Error('To investigate a resolved case again, explicitly reopen it with status Open and an explanation.');
  if(request.linked){
   const rows=[...c.original.comparison.sales_rows,...c.original.comparison.finance_rows];
   if(!rows.some(x=>!x.id_valid))throw Error('A corrected invoice ID is only for cases whose original evidence contains a missing or invalid invoice ID.');
   if(request.linked.length>200||!request.evidence)throw Error('Link a corrected text invoice ID within 200 characters and provide evidence for that identity link.');
   c.corrected_invoice_id=request.linked;
  }
  if(request.status==='Explained difference'){
   if(!request.evidence)throw Error('An explained difference requires an evidence reference.');
   if(!c.latest.comparison.comparable||c.latest.comparison.status==='Matched'||c.last_seen_run!==scope.latest_run)throw Error('Only a current, valid discrepancy can be explained. Resolve invalid/ambiguous data or recheck an absent invoice first.');
   c.accepted_fingerprint=c.fingerprint;
  }else c.accepted_fingerprint=null;
  const from=c.status;c.status=request.status;c.version++;c.updated_at=at;c.assigned_owner=request.owner;c.note=request.note;c.reviewer=request.reviewer;c.evidence_reference=request.evidence;
  if(from==='Resolved by recheck'){c.reopened_count++;c.resolution=null;}
  event(c,eventId,at,request.linked?'Review and corrected-ID link':'Reviewer update',request.reviewer,from,c.status,request.note,c.last_seen_run,request.evidence);
  scope.last_action_at=at;next.applied_events[eventId]={kind:'review',case_id:c.case_id,digest:requestDigest};checkSize(next);
  return {state:next,scope_id:scope.scope_id,write_required:true,case_id:c.case_id};
 }
 function view(state,ctx,selectedCase='',selectedRun=''){
  validate(state);const scope=scopeFor(state,ctx,false),cases=scope?Object.values(state.cases).filter(x=>x.scope_id===scope.scope_id).sort((a,b)=>a.case_id.localeCompare(b.case_id)):[];
  const c=selectedCase?state.cases[selectedCase]:null;if(selectedCase&&(!c||!scope||c.scope_id!==scope.scope_id))throw Error('The selected case is outside this workspace, period or profile.');
  const run=selectedRun?state.runs[selectedRun]:null;if(selectedRun&&(!run||!scope||run.scope_id!==scope.scope_id))throw Error('The selected source run is outside this workspace, period or profile.');
  const resolved=cases.filter(c=>c.status==='Resolved by recheck').length,explained=cases.filter(c=>c.status==='Explained difference').length;
  return {context:clone(ctx),scope:scope?clone(scope):null,cases:clone(cases),selected_case:c?clone(c):null,selected_run:run?clone(run):null,runs:scope?scope.run_ids.map(id=>({run_id:id,at:state.runs[id].at,summary:clone(state.runs[id].report.summary)})):[],counts:{total:cases.length,open:cases.length-resolved-explained,resolved,explained}};
 }
 function attach(r,state,ctx,scopeId,changes={},notice='Saved in the local investigation log.'){
  const tracking=view(state,ctx);tracking.changes=changes;tracking.notice=notice;tracking.saved=true;
  const byKey=new Map(tracking.cases.filter(c=>c.last_seen_run===tracking.scope?.latest_run).map(c=>[c.latest.comparison.key,c]));
  const out=clone(r);out.tracking=tracking;out.comparison_result_state=r.result_state;
  for(const c of out.cases||[]){const log=byKey.get(c.key);if(log){c.case_reference=log.case_id;c.case_version=log.version;c.investigation_status=log.status;c.assigned_owner=log.assigned_owner;}}
  if(tracking.counts.open>0){out.result_state='attention';if(r.summary.to_investigate===0)out.message='Current invoices match, but '+tracking.counts.open+' saved cases still need review or recheck.';}
  else if(tracking.counts.explained>0&&r.summary.to_investigate>0)out.message='Current discrepancies have saved reviewer explanations. They remain differences in the invoice comparison.';
  return out;
 }
 return {manual,statuses,clone,canonical,context,scopeFor,validate,signature,checkSize,reconcile,review,view,attach};
})();

// Table operations are separate n8n Data Table nodes. This code parses their output only.
const STORE_KEY='invoice_investigation_v2';
function readStore(items){
 const rows=items.map(x=>x.json).filter(x=>x.store_key===STORE_KEY);
 if(rows.length!==1)throw Error('The local store must contain exactly one seed row. Create Reconciliation_Investigation_Store_v2 from the supplied CSV once, in this workflow project. Do not reimport the seed into an existing store.');
 const row=rows[0];if(!/^r\d+$/.test(row.revision)||!Number.isSafeInteger(Number(row.revision.slice(1))))throw Error('The saved store revision is invalid. Restore a valid backup.');
 let state;try{state=JSON.parse(row.payload);}catch{throw Error('The saved store payload is invalid JSON. Restore a valid backup before continuing.');}
 CaseTracker.validate(state);return {row,state};
}
function writeCandidate(row,result,extra,eventId,at){
 return {...extra,write_required:true,row_id:row.id,expected_revision:row.revision,new_revision:'r'+(Number(row.revision.slice(1))+1),payload_json:CaseTracker.checkSize(result.state),event_id:eventId,updated_at:at,scope_id:result.scope_id,changes:result.changes||{}};
}
function confirmCandidate(candidate,items){
 const {row,state}=readStore(items);
 if(row.revision!==candidate.new_revision||row.last_event!==candidate.event_id||row.payload!==candidate.payload_json)throw Error('This write could not be confirmed as the current store revision. Another update may have occurred. Open the saved log before retrying; this update may already have been recorded.');
 return state;
}

const PROFILE={
  "name": "Net invoice reconciliation (PKR)",
  "version": "1.0",
  "currency": "PKR",
  "tolerance_minor": 0,
  "max_files_per_source": 5,
  "max_rows_per_source": 500,
  "branches": [
    "NORTH",
    "SOUTH",
    "EAST"
  ],
  "outlets": [
    {
      "outlet_id": "O01",
      "branch_id": "NORTH",
      "active": true,
      "name": "Demo North Outlet 01"
    },
    {
      "outlet_id": "O02",
      "branch_id": "NORTH",
      "active": true,
      "name": "Demo North Outlet 02"
    },
    {
      "outlet_id": "O03",
      "branch_id": "SOUTH",
      "active": true,
      "name": "Demo South Outlet 03"
    },
    {
      "outlet_id": "O04",
      "branch_id": "EAST",
      "active": true,
      "name": "Demo East Outlet 04"
    }
  ],
  "schemas": {
    "Sales": [
      "invoice_id",
      "invoice_date",
      "outlet_id",
      "branch_id",
      "currency",
      "net_amount"
    ],
    "Finance": [
      "invoice_id",
      "invoice_date",
      "outlet_id",
      "branch_id",
      "currency",
      "net_amount",
      "posting_date"
    ]
  }
};
const {row,state}=readStore($input.all()),form=$('Review Investigation Case').first().json;
const ctx=CaseTracker.context(form.Workspace,String(form['Period start']||''),String(form['Period end']||''),PROFILE);
const eventId='review:'+String($execution.id),at=new Date().toISOString();
try{
 const result=CaseTracker.review(state,ctx,form,at,eventId);
 if(!result.write_required)return [{json:{write_required:false,log:CaseTracker.view(state,ctx,result.case_id),notice:'This review execution was already recorded. No duplicate history entry was added.'}}];
 return [{json:writeCandidate(row,result,{context:ctx,case_id:result.case_id},eventId,at)}];
}catch(e){
 let log;try{log=CaseTracker.view(state,ctx,String(form['Case reference']||'').trim());}catch{log=CaseTracker.view(state,ctx);}
 return [{json:{write_required:false,log,error:e.message,notice:'The requested update was not saved.'}}];
}
