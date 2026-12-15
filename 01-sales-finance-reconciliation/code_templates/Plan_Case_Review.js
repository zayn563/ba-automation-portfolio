__TRACKING_CORE__
__STATE_IO__
const PROFILE=__PROFILE__;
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
