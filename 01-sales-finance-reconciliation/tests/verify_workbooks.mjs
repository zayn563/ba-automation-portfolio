import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {FileBlob,SpreadsheetFile} from '@oai/artifact-tool';
const root=fileURLToPath(new URL('..',import.meta.url));
const results=JSON.parse(await fs.readFile(root+'/tests/example_results.json','utf8'));
const tests=[];const test=(name,f)=>{f();tests.push({name,status:'PASS'});};
for(const [file,id] of [['Baseline_Reconciliation','01_equal_totals_hidden_errors'],['B_Corrected_Reconciliation','14_B_corrected']]){
 const w=await SpreadsheetFile.importXlsx(await FileBlob.load(root+'/examples/'+file+'.xlsx'));w.recalculate();
 const summary=w.worksheets.getItem('Reconciliation Summary'),reg=w.worksheets.getItem('Invoice Register'),checks=w.worksheets.getItem('Source Checks'),settings=w.worksheets.getItem('Report Settings'),r=results[id],s=r.summary;
 const val=(sheet,cell)=>sheet.getRange(cell).values[0][0];
 test(file+': native formulas reproduce counts and the signed amount bridge',()=>{
  for(const [cell,expected] of Object.entries({C7:s.cases,C8:s.matched,C9:s.to_investigate,C10:s.quarantined,C12:s.compared_sales??'n.a.',C13:s.compared_finance??'n.a.',C14:s.net_difference??'n.a.',C16:s.paired_difference??'n.a.',C17:s.sales_only??'n.a.',C18:s.finance_only??'n.a.',C19:s.bridge_difference??'n.a.',C21:s.duplicates,C27:s.sources.Sales.known_amount,C28:s.sources.Finance.known_amount}))assert.equal(val(summary,cell),expected,cell);
 });
 test(file+': guarded XLOOKUP amounts and differences agree with the fresh source run',()=>{for(const [i,c] of r.cases.entries()){assert.equal(val(reg,'J'+(7+i)),c.sales_amount??'n.a.');assert.equal(val(reg,'K'+(7+i)),c.finance_amount??'n.a.');assert.equal(val(reg,'L'+(7+i)),c.difference??'n.a.');}});
 test(file+': source disposition counts balance; new workspace is retained',()=>{assert.equal(val(checks,'C12'),0);assert.equal(val(checks,'D12'),0);assert.equal(val(settings,'C21'),'flow-demo');assert.equal(val(summary,'B9'),'Current comparison exceptions');});
 const scan=await w.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!|#SPILL!|#CALC!',options:{useRegex:true,maxResults:30},summary:'Scoped export error scan'});
 await fs.writeFile(root+'/checks/'+file+'_Formula_Scan.json',scan.ndjson);
 if(file==='Baseline_Reconciliation'){
  for(const [sheetName,range,name] of [['Reconciliation Summary','B2:D33','Summary_Preview.png'],['Report Settings','B17:C23','Settings_Preview.png']]){
   const blob=await w.render({sheetName,range,scale:1.2,format:'png'});await fs.writeFile(root+'/checks/'+name,new Uint8Array(await blob.arrayBuffer()));
  }
  w.worksheets.getItem('Finance Source').getRange('I8').values=[[200]];w.recalculate();
  test('Disposable source edit recalculates XLOOKUP, signed difference and bridge without changing Sales',()=>{const i=r.cases.findIndex(c=>c.invoice_id==='B');assert.equal(val(reg,'L'+(7+i)),0);assert.equal(val(summary,'C13'),550);assert.equal(val(summary,'C14'),50);assert.equal(val(summary,'C19'),0);assert.equal(val(summary,'C12'),600);});
 }
}
await fs.writeFile(root+'/checks/Workbook_Recalculation_Checks.json',JSON.stringify({passed:tests.length,failed:0,tests,engine:'Artifact Tool; native desktop Excel not available. Input edit was on a disposable in-memory copy.'},null,2));
console.log(JSON.stringify({workbook_checks:tests.length,status:'PASS'}));
