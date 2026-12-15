__TRACKING_CORE__
__STATE_IO__
const candidate=$('Plan Reconciliation Save').first().json;
const state=confirmCandidate(candidate,$input.all());
return [{json:{report:CaseTracker.attach(candidate.report,state,candidate.context,candidate.scope_id,candidate.changes)}}];
