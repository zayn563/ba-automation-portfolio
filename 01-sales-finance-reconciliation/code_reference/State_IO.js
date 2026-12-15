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
