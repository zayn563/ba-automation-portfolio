const r=$input.first().json;if(r.result_state==='blocked')return [{json:r}];
const groups=new Map();
for(const row of r.source_rows){const key=row.invoice_id!==''?'ID:'+row.invoice_id:'ROW:'+row.key;if(!groups.has(key))groups.set(key,{key,invoice_id:row.invoice_id!==''?row.invoice_id:'(missing ID)',Sales:[],Finance:[]});groups.get(key)[row.source].push(row);}
const cases=[];let unsafe=false;
const add=(a,b)=>{const n=a+b;if(!Number.isSafeInteger(n))unsafe=true;return n;};
for(const group of groups.values()){
 const sales=group.Sales.filter(x=>x.disposition!=='Duplicate'),finance=group.Finance.filter(x=>x.disposition!=='Duplicate');
 const s=sales.length===1?sales[0]:null,f=finance.length===1?finance[0]:null;
 const flags=[];let status,owner,action;
 if(sales.length>1||finance.length>1){status='Ambiguous source key';flags.push(...(sales.length>1?['Conflicting Sales rows']:[]),...(finance.length>1?['Conflicting Finance rows']:[]));owner='Source report owner';action='Confirm the invoice grain and correct conflicting records. Never select the first record or sum split postings automatically.';}
 else if([...sales,...finance].some(x=>!x.valid)){status='Data review';flags.push(...new Set([...sales,...finance].flatMap(x=>x.issues)));owner='Source report owner';action='Correct the listed source fields and submit both report sets again.';}
 else if(!f){status='Not found in Finance';flags.push(status);owner='Finance operations';action='Check whether this invoice is absent from the supplied export, outside its extraction scope, or awaiting posting.';}
 else if(!s){status='Not found in Sales';flags.push(status);owner='Sales operations';action='Check the branch submission scope and verify whether this Finance invoice should be included.';}
 else{
  if(Math.abs(s.amount_minor-f.amount_minor)>r.profile.tolerance_minor)flags.push('Amount difference');
  if(s.outlet_id!==f.outlet_id)flags.push('Outlet mismatch');
  if(s.branch_id!==f.branch_id)flags.push('Branch mismatch');
  if(s.invoice_date!==f.invoice_date)flags.push('Invoice date mismatch');
  if(s.branch_id!==s.master_branch||f.branch_id!==f.master_branch)flags.push('Outlet/branch master assignment');
  if(f.posting_date>r.period_end)flags.push('Posted after period');
  status=flags.includes('Amount difference')?'Amount difference':flags.some(x=>/mismatch|assignment/.test(x))?'Attribute mismatch':flags.includes('Posted after period')?'Timing difference':'Matched';
  owner=status==='Amount difference'?'Sales and Finance':status==='Attribute mismatch'?'Sales / Finance / Master data':status==='Timing difference'?'Finance operations':'No investigation';
  action=status==='Matched'?'No discrepancy under the configured checks. This is not human approval.':status==='Timing difference'?'Confirm whether this posting belongs in the reporting cutoff and document the timing explanation.':'Compare the invoice evidence and agree the correct amount or attributes before correcting the source system.';
 }
 // Check master assignments and timing on eligible one-sided cases too.
 if(!['Ambiguous source key','Data review','Matched'].includes(status)){
  for(const row of [s,f].filter(Boolean))if(row.valid&&row.branch_id!==row.master_branch&&!flags.includes('Outlet/branch master assignment'))flags.push('Outlet/branch master assignment');
  if(f?.valid&&f.posting_date>r.period_end&&!flags.includes('Posted after period'))flags.push('Posted after period');
 }
 const comparable=!['Ambiguous source key','Data review'].includes(status);
 cases.push({key:group.key,invoice_id:group.invoice_id,status,findings:flags,owner,next_action:action,sales_rows:group.Sales,finance_rows:group.Finance,sales_candidates:sales.length,finance_candidates:finance.length,
  sales_amount:s?.valid?s.net_amount:null,finance_amount:f?.valid?f.net_amount:null,
  sales_minor:s?.valid?s.amount_minor:null,finance_minor:f?.valid?f.amount_minor:null,
  difference_minor:s?.valid&&f?.valid?s.amount_minor-f.amount_minor:null,
  difference:s?.valid&&f?.valid?(s.amount_minor-f.amount_minor)/100:null,
  sales_outlet:s?.valid?s.outlet_id:'',finance_outlet:f?.valid?f.outlet_id:'',sales_branch:s?.valid?s.branch_id:'',finance_branch:f?.valid?f.branch_id:'',finance_posting:f?.valid?f.posting_date:'',
  comparable,needs_investigation:status!=='Matched',priority:status==='Ambiguous source key'||status==='Data review'?1:status==='Matched'?3:2});
}
cases.sort((a,b)=>a.priority-b.priority||a.invoice_id.localeCompare(b.invoice_id));
const comp=cases.filter(x=>x.comparable),paired=comp.filter(x=>x.sales_minor!==null&&x.finance_minor!==null);
const sum=xs=>xs.reduce((n,x)=>add(n,x),0);
const sales=sum(comp.map(x=>x.sales_minor??0)),finance=sum(comp.map(x=>x.finance_minor??0));
const salesOnly=sum(comp.filter(x=>x.status==='Not found in Finance').map(x=>x.sales_minor??0));
const financeOnly=sum(comp.filter(x=>x.status==='Not found in Sales').map(x=>x.finance_minor??0));
const pairDiff=sum(paired.map(x=>x.difference_minor));
const counts=Object.fromEntries(['Matched','Amount difference','Attribute mismatch','Timing difference','Not found in Finance','Not found in Sales','Ambiguous source key','Data review'].map(s=>[s,cases.filter(x=>x.status===s).length]));
const sources=Object.fromEntries(['Sales','Finance'].map(source=>{
 const rows=r.source_rows.filter(x=>x.source===source),known=rows.filter(x=>x.amount_minor!==null);
 const disposition=Object.fromEntries(['Unique','Duplicate','Ambiguous','Invalid'].map(x=>[x,rows.filter(y=>y.disposition===x).length]));
 return [source,{rows:rows.length,known_amount:sum(known.filter(x=>x.currency===r.currency).map(x=>x.amount_minor))/100,unquantified:rows.length-known.length,non_profile_currency_rows:rows.filter(x=>x.currency!==r.currency).length,...disposition,row_check:rows.length===Object.values(disposition).reduce((a,b)=>a+b,0)}];
}));
if(unsafe)return [{json:{...r,result_state:'blocked',issue_code:'AMOUNT_RANGE',message:'The amount range exceeds safe minor-unit calculations. Split the source reports into smaller batches.'}}];
const exceptions=cases.filter(x=>x.needs_investigation),quarantine=cases.filter(x=>!x.comparable);
const bridge=sales-finance-(pairDiff+salesOnly-financeOnly);
if(bridge!==0)throw Error('Reconciliation bridge failed; do not publish this report.');
const summary={cases:cases.length,matched:counts.Matched,to_investigate:exceptions.length,quarantined:quarantine.length,comparable_cases:comp.length,comparison_available:comp.length>0,
 compared_sales:comp.length?sales/100:null,compared_finance:comp.length?finance/100:null,net_difference:comp.length?(sales-finance)/100:null,
 paired_difference:comp.length?pairDiff/100:null,sales_only:comp.length?salesOnly/100:null,finance_only:comp.length?financeOnly/100:null,bridge_difference:comp.length?bridge/100:null,
 totals_agree:comp.length?sales===finance:null,duplicates:r.source_rows.filter(x=>x.disposition==='Duplicate').length,counts,sources,
 amount_difference_cases:cases.filter(x=>x.findings.includes('Amount difference')).length,attribute_cases:cases.filter(x=>x.findings.some(y=>/mismatch|assignment/.test(y))).length,timing_cases:cases.filter(x=>x.findings.includes('Posted after period')).length};
return [{json:{...r,result_state:exceptions.length?'attention':'ready',message:!comp.length?'Data issues prevent an invoice comparison.':exceptions.length?(sales===finance?'Comparable totals agree, but '+exceptions.length+' cases need investigation.':exceptions.length+' cases need investigation.'):'All comparable invoices match under the configured rules.',cases,summary}}];
