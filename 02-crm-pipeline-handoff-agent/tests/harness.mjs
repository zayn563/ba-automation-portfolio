import fs from 'node:fs';
export const workflow=JSON.parse(fs.readFileSync(new URL('../workflows/CRM_Pipeline_Handoff_Agent.json',import.meta.url),'utf8'));
export const nodes=new Map(workflow.nodes.map(node=>[node.name,node]));
export function execution(id,now=Date.parse('2026-12-25T12:27:00Z')) {
  const outputs={};
  class Clock extends Date {
    constructor(...args){super(...(args.length?args:[now]));}
    static now(){return now;}
  }
  const call=(name,items=[],query=undefined)=>{
    const code=nodes.get(name)?.parameters.jsCode;
    if(typeof code!=='string')throw new Error('No code for '+name);
    const lookup=key=>{
      if(!outputs[key])throw new Error('Unexecuted ancestor: '+key);
      return {first:()=>outputs[key][0],all:()=>outputs[key]};
    };
    const result=new Function('$input','$','$execution','Date','Buffer','query',code)(
      {all:()=>items,first:()=>items[0]},lookup,{id},Clock,Buffer,query);
    if(Array.isArray(result))outputs[name]=result;
    return result;
  };
  return {id,now,outputs,call};
}

// Representative synthetic source data, not an export of the author's account.
export function fixtures(){
  const ids={2:'383876825836',3:'383876123334',6:'383876826813',16:'383330427578'};
  return Array.from({length:18},(_,i)=>({id:ids[i]||`synthetic-${i}`,properties:{
    dealname:i?`DEMO-${String(i).padStart(2,'0')}`:'Connection Test',pipeline:'default',
    dealstage:i===7?'closedlost':[6,15,16,17].includes(i)?'closedwon':'qualifiedtobuy',
    hubspot_owner_id:i===2?null:'synthetic-owner',amount:'1000',
    closedate:i===3?'2026-12-15':'2026-12-31',createdate:'2026-12-21T10:00:00Z',
    notes_last_contacted:'2026-12-21T10:00:00Z',hs_lastmodifieddate:'2026-12-25T12:25:00Z',
    onboarding_owner_email:'cs.demo@example.com',onboarding_kickoff_date:'2026-12-28',
    onboarding_handoff_summary:'Scope: CRM setup. Success: first review done. Next: confirm agenda. Risk: sample data pending.',
    onboarding_handoff_status:'Accepted'
  }}));
}
export function assess(rows,id='offline-current',offset=0){
  const e=execution(id,Date.parse('2026-12-25T12:27:00Z')+offset);
  e.call('Start CRM Read',[{json:{}}]);
  e.outputs['Read HubSpot Deals']=[{json:{statusCode:200,
    headers:{date:new Date(e.now).toUTCString(),'x-hubspot-correlation-id':`synthetic-${id}`},
    body:{total:rows.length,results:rows}}}];
  let items=e.outputs['Read HubSpot Deals'];
  for(const name of ['Normalize CRM Deals','Check Owner and Close Date','Check Required Amount','Check Stale Customer Activity','Check Closed Won Handoff'])items=e.call(name,items);
  e.call('Capture CRM Snapshot',items);
  return e;
}
