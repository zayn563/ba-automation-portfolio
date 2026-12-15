__TRACKING_CORE__
__STATE_IO__
const candidate=$('Plan Case Review').first().json;
const state=confirmCandidate(candidate,$input.all());
return [{json:{log:CaseTracker.view(state,candidate.context,candidate.case_id),notice:'Case update saved in the local investigation log.',completion:{kind:'review',case_id:candidate.case_id}}}];
