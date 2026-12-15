__TRACKING_CORE__
__STATE_IO__
const {row,state}=readStore($input.all()),r=$('Reconcile Invoices').first().json;
const ctx=CaseTracker.context(r.workspace,r.period_start,r.period_end,r.profile),eventId='reconciliation:'+r.report_id;
const at=new Date().toISOString(),outcome=CaseTracker.reconcile(state,r,r.workspace,at,eventId);
if(!outcome.write_required)return [{json:{write_required:false,report:CaseTracker.attach(r,state,ctx,outcome.scope_id,outcome.changes,'This execution was already recorded; the log was not duplicated.')}}];
return [{json:writeCandidate(row,outcome,{report:r,context:ctx},eventId,at)}];
