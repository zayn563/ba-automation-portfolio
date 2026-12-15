// n8n Code: Run Once for All Items. The extractor must connect directly here.
const prepared=$('Prepare Reconciliation Uploads').all(),batch=prepared[0].json,p=batch.profile;
const files=prepared.map(x=>({...x.json,rows:[],issues:[],status:'Not processed',nonblank_rows:0,blank_rows:0}));
const result={profile:p,workspace:batch.workspace,report_id:batch.report_id,created_at:batch.created_at,period_start:batch.period_start,period_end:batch.period_end,currency:p.currency,files:[],source_rows:[],file_issues:[],result_state:'validated',approval_status:'Not approved'};
function block(code,message,issues=[]){return [{json:{...result,result_state:'blocked',issue_code:code,message,file_issues:issues,files:files.map(f=>({file_id:f.file_id,source:f.source,file_name:f.file_name,status:f.status,nonblank_rows:f.nonblank_rows,blank_rows:f.blank_rows}))}}];}
if(batch.configuration_errors.length)return block('UPLOAD_SETTINGS',batch.configuration_errors.join(' '));
const byId=new Map(files.map(f=>[f.file_id,f]));let unlinked=0;
for(const [i,item] of $input.all().entries()){
 if(!Object.keys(item.json||{}).length)continue;
 let f;try{f=byId.get($('Prepare Reconciliation Uploads').itemMatching(i).json.file_id);}catch{unlinked++;continue;}
 if(!f){unlinked++;continue;}
 if(item.json.error)f.issues.push('The workbook could not be read. Open it in Excel and save a fresh .xlsx copy.');
 else if(Array.isArray(item.json.row))f.rows.push(item.json.row);
 else f.issues.push('Unexpected extraction format. The workflow owner should keep Header Row off.');
}
if(unlinked)return block('SOURCE_LINKING','We could not reliably trace the extracted rows to their uploaded files. Submit again; if it persists, share the report reference with the workflow owner.');
const trim=v=>String(v??'').trim(),upper=v=>trim(v).toUpperCase();
const iso=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
function money(raw){
 if(raw===null||raw===undefined||trim(raw)==='')return null;
 if(typeof raw==='number'){const n=Math.round(raw*100);return Number.isFinite(raw)&&Number.isSafeInteger(n)&&Math.abs(raw*100-n)<.000001?n:null;}
 if(typeof raw!=='string'||! /^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(trim(raw)))return null;
 const str=trim(raw).replace(/,/g,''),parts=str.replace(/^-/,'').split('.');
 const n=Number(parts[0])*100+Number((parts[1]||'').padEnd(2,'0'));
 return Number.isSafeInteger(n)?(str.startsWith('-')?-n:n):null;
}
const outlets=new Map(p.outlets.map(o=>[o.outlet_id,o]));
if(outlets.size!==p.outlets.length||p.outlets.some(o=>!o.outlet_id))return block('PROFILE_ERROR','The workflow owner must correct duplicate or blank IDs in the saved outlet master.');
for(const f of files){
 if(f.preflight_error)f.issues.push(f.preflight_error);
 if(!f.rows.length)f.issues.push('No readable worksheet rows were found.');
 if(f.issues.length){f.status='Rejected';continue;}
 const headers=f.rows[0].map(x=>trim(x).toLowerCase());
 const required=p.schemas[f.source];
 const missing=required.filter(h=>!headers.includes(h));
 if(missing.length)f.issues.push('Missing required columns: '+missing.join(', ')+'. Use the '+f.source+' template.');
 const populated=headers.filter(Boolean);
 if(new Set(populated).size!==populated.length)f.issues.push('Column headings are repeated. Give each heading a unique name.');
 for(const row of f.rows.slice(1)){if(row.some(x=>trim(x)!==''))f.nonblank_rows++;else f.blank_rows++;}
 if(!f.nonblank_rows)f.issues.push('This workbook has headers but no data rows.');
 if(f.nonblank_rows>p.max_rows_per_source)f.issues.push('This workbook exceeds '+p.max_rows_per_source+' rows.');
 if(f.issues.length){f.status='Rejected';continue;}
 f.status='Processed';
 const idx=Object.fromEntries(headers.map((h,i)=>[h,i]));
 f.rows.slice(1).forEach((values,i)=>{
  if(!values.some(x=>trim(x)!==''))return;
  const get=h=>idx[h]===undefined?undefined:values[idx[h]],issues=[];
  const rawId=get('invoice_id'),invoiceId=trim(rawId),idValid=typeof rawId==='string'&&invoiceId!=='';
  if(!idValid)issues.push('Invoice ID must be nonblank text. Numeric IDs may have lost leading zeros.');
  const invoiceDate=trim(get('invoice_date')),postingDate=f.source==='Finance'?trim(get('posting_date')):'';
  if(!iso(invoiceDate))issues.push('Invoice date must be YYYY-MM-DD text.');
  else if(invoiceDate<batch.period_start||invoiceDate>batch.period_end)issues.push('Invoice date is outside the selected period.');
  if(f.source==='Finance'&&!iso(postingDate))issues.push('Posting date must be YYYY-MM-DD text.');
  if(f.source==='Finance'&&iso(postingDate)&&iso(invoiceDate)&&postingDate<invoiceDate)issues.push('Posting date precedes invoice date.');
  const outletId=trim(get('outlet_id')),branchId=upper(get('branch_id')),currency=upper(get('currency'));
  if(typeof get('outlet_id')!=='string'||!outletId)issues.push('Outlet ID must be nonblank text.');
  if(!outlets.has(outletId))issues.push('Unknown outlet ID.');
  else if(!outlets.get(outletId).active)issues.push('Outlet is inactive in the saved master.');
  if(!p.branches.includes(branchId))issues.push('Unknown branch ID.');
  // A known branch/outlet assignment is compared as a business attribute, not silently discarded.
  if(currency!==p.currency)issues.push('Currency must be '+p.currency+'; no currency conversion is performed.');
  const cents=money(get('net_amount'));
  if(cents===null)issues.push('Net amount must be a number with at most two decimals.');
  else if(cents<0)issues.push('Credit notes and negative amounts are outside this invoice-only profile.');
  const type=upper(get('document_type')??'INVOICE');
  if(type!=='INVOICE')issues.push('Document type must be INVOICE; returns, cancellations and credit notes need a separate profile.');
  const row={source:f.source,file_id:f.file_id,source_file:f.file_name,source_row:i+2,invoice_id:invoiceId,invoice_date:invoiceDate,posting_date:postingDate,outlet_id:outletId,branch_id:branchId,currency,raw_amount:get('net_amount')??'',amount_minor:cents,net_amount:cents===null?null:cents/100,document_type:type,issues,id_valid:idValid,valid:issues.length===0,master_branch:outlets.get(outletId)?.branch_id||'',outlet_name:outlets.get(outletId)?.name||''};
  row.key=invoiceId!==''?invoiceId:'[UNIDENTIFIED '+f.file_id+' ROW '+row.source_row+']';
  row.signature=JSON.stringify([invoiceId,invoiceDate,postingDate,outletId,branchId,currency,cents===null?get('net_amount'):cents,type,issues]);
  result.source_rows.push(row);
 });
}
for(const f of files)for(const reason of [...new Set(f.issues)])result.file_issues.push({source:f.source,file:f.file_name,reason});
result.files=files.map(f=>({file_id:f.file_id,source:f.source,file_name:f.file_name,status:f.status,nonblank_rows:f.nonblank_rows,blank_rows:f.blank_rows}));
if(result.file_issues.length)return [{json:{...result,result_state:'blocked',issue_code:'FILE_STRUCTURE',message:'Correct the file issues and submit both sets of reports again. Comparison is blocked to avoid misleading missing-invoice findings.'}}];
for(const source of ['Sales','Finance'])if(result.source_rows.filter(x=>x.source===source).length>p.max_rows_per_source)return block('ROW_LIMIT','Upload at most '+p.max_rows_per_source+' nonblank rows per source across all files.');
return [{json:result}];
