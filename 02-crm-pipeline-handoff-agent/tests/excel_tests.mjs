import fs from 'node:fs';
import assert from 'node:assert/strict';
const code=fs.readFileSync(new URL('../code_reference/Format_Excel_Workbook.js',import.meta.url),'utf8');
fs.mkdirSync(new URL('./.artifacts/',import.meta.url),{recursive:true});
const execute=new Function('$input','Buffer',code);
const fixture=[{"Deal": "DEMO-03 - Overdue", "Issue": "Overdue close date", "Evidence": "Close 2026-12-15; 6 days overdue at evaluation.", "Responsible team": "Assigned sales owner", "Next human action": "Confirm current deal status and the evidence-backed expected close date.", "Status": "Open", "Record type": "FINDING", "Deal ID": "383876123334", "Rule ID": "R2_OVERDUE_CLOSE_DATE", "Evaluation date": "2026-12-21", "Run ID": "167"}, {"Deal": "DEMO-02 - Missing Owner", "Issue": "Missing sales owner", "Evidence": "Sales-owner field is blank.", "Responsible team": "Sales Operations", "Next human action": "Sales Operations to confirm the accountable owner and arrange assignment.", "Status": "Open", "Record type": "FINDING", "Deal ID": "383876825836", "Rule ID": "R1_MISSING_OWNER", "Evaluation date": "2026-12-21", "Run ID": "167"}];
const call=rows=>execute({all:()=>rows.map(json=>({json}))},Buffer)[0].json;
let count=0;
const test=(label,fn)=>{fn();count++;console.log('PASS '+label);};
test('source rows produce one correctly named XLSX payload',()=>{
 const r=call(fixture);assert.equal(r.data_rows,2);assert.equal(r.excel_file_name,'CRM_Action_List_Run_167.xlsx');
 assert.equal(r.filter_range,'A1:K3');assert.equal(r.frozen_header,true);assert.equal(r.frozen_deal_column,true);
 assert.equal(Buffer.from(r.xlsx_base64,'base64').readUInt32LE(0),0x04034b50);assert.deepEqual(r.formatting_warnings,[]);
});
test('filter range expands with source row count',()=>{
 const r=call([...fixture,...fixture,...fixture]);assert.equal(r.data_rows,6);assert.equal(r.filter_range,'A1:K7');
});
test('the no-action notice remains a valid single data row',()=>{
 const row={...fixture[0],Deal:'',Issue:'No open findings or review cases','Record type':'NOTICE'};
 assert.equal(call([row]).filter_range,'A1:K2');
});
test('missing and unexpected columns stop the export instead of losing data',()=>{
 const row={...fixture[0]};delete row.Evidence;assert.throws(()=>call([row]),/11-column/);
 assert.throws(()=>call([{...fixture[0],Unexpected:'field'}]),/11-column/);
});
test('mixed source executions and evaluation dates are rejected',()=>{
 assert.throws(()=>call([fixture[0],{...fixture[1],'Run ID':'168'}]),/matching run/);
 assert.throws(()=>call([fixture[0],{...fixture[1],'Evaluation date':'2026-12-22'}]),/matching run/);
});
test('empty input and invalid XML controls are rejected',()=>{
 assert.throws(()=>call([]),/1 to 10000/);assert.throws(()=>call([{...fixture[0],Evidence:'bad\u0000value'}]),/XML controls/);
});
test('oversized cell text is rejected explicitly',()=>{
 assert.throws(()=>call([{...fixture[0],Evidence:'x'.repeat(32768)}]),/text limit/);
});
test('Unicode and formula-like text are kept as literal text',()=>{
 const rows=[{...fixture[0],Deal:'=HYPERLINK("unsafe")',Evidence:'علی & <review> — confirm owner'}];
 const r=call(rows);fs.writeFileSync(new URL('./.artifacts/excel-format-edge-test.xlsx',import.meta.url),Buffer.from(r.xlsx_base64,'base64'));
 assert.ok(r.xlsx_base64.length>1000);
});
const result=call(fixture);
fs.writeFileSync(new URL('./.artifacts/excel-format-test.xlsx',import.meta.url),Buffer.from(result.xlsx_base64,'base64'));
fs.writeFileSync(new URL('./.artifacts/excel-format-test-meta.json',import.meta.url),JSON.stringify(result));
console.log(`${count} JavaScript formatting checks passed. ZIP, values and native sheet settings are checked independently in Python.`);
