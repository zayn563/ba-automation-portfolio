const r=$input.first().json;if(r.result_state==='blocked')return [{json:r}];
const rows=r.source_rows.map(x=>({...x})),groups=new Map();
for(const row of rows){const k=JSON.stringify([row.source,row.invoice_id!==''?'ID:'+row.invoice_id:'ROW:'+row.key]);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(row);}
for(const group of groups.values()){
 const signatures=new Map();
 for(const row of group){
  // Invalid rows remain individually visible. Only valid, exactly repeated business rows are omitted.
  if(row.valid&&signatures.has(row.signature)){row.disposition='Duplicate';const original=signatures.get(row.signature);row.duplicate_of=original.source_file+' ['+original.file_id+'] · row '+original.source_row;}
  else{row.disposition=row.valid?'Unique':'Invalid';if(row.valid)signatures.set(row.signature,row);}
 }
 const candidates=group.filter(x=>x.disposition!=='Duplicate');
 if(candidates.length>1)for(const row of candidates)row.disposition='Ambiguous';
}
return [{json:{...r,source_rows:rows}}];
