__TRACKING_CORE__
__STATE_IO__
const PROFILE=__PROFILE__;
const {state}=readStore($input.all()),form=$('Open Saved Investigation Log').first().json.query||{};
const ctx=CaseTracker.context(form.Workspace||'demo',String(form['Period start']||'2026-12-07'),String(form['Period end']||'2026-12-13'),PROFILE);
let log,error='';
try{log=CaseTracker.view(state,ctx,String(form['Case reference']||'').trim(),String(form['Run reference']||'').trim());}
catch(e){error=e.message;log=CaseTracker.view(state,ctx);}
return [{json:{log,error,notice:'Loaded from the local n8n Data Table. Viewing the log does not change case status.'}}];
