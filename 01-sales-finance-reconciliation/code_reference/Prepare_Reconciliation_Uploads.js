// n8n Code: Run Once for All Items. Source role comes from the upload field.
const profile={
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
const input=$input.first(),form=input.json||{};
const trim=v=>String(v??'').trim();
const iso=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const start=trim(form['Period start']),end=trim(form['Period end']);
const errors=[];
const workspace=trim(form.Workspace);
if(!workspace||workspace.length>60)errors.push("Enter a workspace name of 1–60 characters.");
if(form['Reconciliation profile']!==profile.name)errors.push('Select the Net invoice reconciliation (PKR) profile.');
if(!iso(start)||!iso(end)||start>end||Math.round((Date.parse(end)-Date.parse(start))/86400000)>6)errors.push('Select valid dates for a period of one to seven days. For the samples use 2026-12-07 to 2026-12-13.');
const uploaded=Object.entries(input.binary||{}).map(([key,binary],i)=>{
 const normalized=key.replace(/[^A-Za-z0-9]/g,'_').toLowerCase();
 const source=/^(sales_reports|sales_files)(?:_?\d+)?$/.test(normalized)?'Sales':/^(finance_reports|finance_files)(?:_?\d+)?$/.test(normalized)?'Finance':null;
 return {source,key,binary,file_id:'upload_'+(i+1),file_name:binary.fileName||key};
});
if(uploaded.some(f=>!f.source))errors.push('An uploaded file could not be assigned to Sales or Finance. Use the two labelled upload fields; do not rename them.');
for(const source of ['Sales','Finance']){
 const count=uploaded.filter(x=>x.source===source).length;
 if(!count)errors.push('Upload at least one '+source+' report.');
 if(count>profile.max_files_per_source)errors.push('Upload at most '+profile.max_files_per_source+' '+source+' files.');
}
const batch={profile,workspace,period_start:start,period_end:end,configuration_errors:errors,report_id:String($execution.id),created_at:new Date().toISOString()};
if(!uploaded.length)return [{json:{...batch,file_id:'none',file_name:'No upload',source:'Unknown',preflight_error:'No file received.'}}];
return uploaded.map(f=>({json:{...batch,file_id:f.file_id,file_name:f.file_name,source:f.source||'Unknown',original_binary_key:f.key,preflight_error:/\.xlsx$/i.test(f.file_name)?'':'Upload an .xlsx workbook.'},binary:{data:f.binary},pairedItem:{item:0}}));
