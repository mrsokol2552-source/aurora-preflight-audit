function readContext10(decoded,paths,limit=16000){
 if(!Array.isArray(decoded)||decoded.length!==3||!Array.isArray(paths)||!paths.length||!Number.isSafeInteger(limit)||limit<=0)throw Error("context request");
 const seen=new Set(),out=[];
 for(const path of paths){if(!Array.isArray(path)||!path.length||![0,1,2].includes(path[0]))throw Error("context path");const key=JSON.stringify(path);if(seen.has(key))throw Error("duplicate context path");seen.add(key);
  let value=decoded;for(const k of path){if(value===null||typeof value!=="object"||!Object.hasOwn(value,k))throw Error("missing context path "+key);value=value[k]}
  out.push({path,value});
 }
 const size=JSON.stringify(out).length;if(size>limit)throw Error("context batch "+size+" UTF-16 exceeds "+limit+"; split by complete paths or subpaths; no truncation");
 return out;
}
function buildContext10(decoded,selection=[]){
 const [w,a,c]=decoded;if(!Array.isArray(w.programs)||!Array.isArray(a.threads)||!a.execution_registry?.tasks||!Array.isArray(w.current_economic_state?.accounts))throw Error("context schema");
 const reg=a.execution_registry,threadIds=new Map(),programIds=new Set(),entries=[];
 for(let i=0;i<a.threads.length;i++){const t=a.threads[i];if(typeof t.id!=="string"||threadIds.has(t.id))throw Error("thread identity");threadIds.set(t.id,i)}
 for(const p of w.programs){if(typeof p.id!=="string"||programIds.has(p.id))throw Error("program identity");programIds.add(p.id)}
 const add=(path,role,id)=>entries.push({path,role,...(id===undefined?{}:{id})});
 // Complete partition; roles route processing, never delete data or waive applicable conditions.
 for(const [k,v] of Object.entries(w)){
  if(k==="programs")v.forEach((p,i)=>add([0,k,i],"program",p.id));
  else if(k==="foreign")Object.keys(v).forEach(id=>add([0,k,id],"country",id));
  else if(k==="current_economic_state")for(const q of Object.keys(v)){if(q==="accounts")v[q].forEach((p,i)=>add([0,k,q,i],"calculation",p.id));else add([0,k,q],/^prior_q\d_comparison$/.test(q)?"comparison":q==="quarter_summary"?"report_cache":"calculation")}
  else if(k==="delegated_initial_calibration")add([0,k],"calculation");
  else if(k==="gm_runtime")add([0,k],"technical");
  else add([0,k],"world");
 }
 for(const [k,v] of Object.entries(a)){
  if(k==="threads")v.forEach((t,i)=>add([1,k,i],"agenda",t.id));
  else if(k==="execution_registry")for(const q of Object.keys(v)){
   if(q==="tasks"||q==="results")Object.keys(v[q]).forEach(id=>add([1,k,q,id],q==="tasks"?"task":"task_result",id));
   else add([1,k,q],q==="standing"?"standing":q==="historical_map"?"history_index":q==="last_turn"?"previous_turn":"registry");
  }else add([1,k],"agenda_index");
 }
 add([2],"closed");
 const seen=new Set(),tasks=selection.map(q=>{if(seen.has(q.id)||!Object.hasOwn(reg.tasks,q.id))throw Error("invalid activation");seen.add(q.id);const t=reg.tasks[q.id];if(!Array.isArray(t.threads))throw Error("task thread list");const thread_paths=t.threads.map(id=>{if(!threadIds.has(id))throw Error("unknown task thread "+id);return [1,"threads",threadIds.get(id)]});return {id:q.id,work:q.work,review:q.review,blocked_by:q.blocked_by,task_path:[1,"execution_registry","tasks",q.id],result_path:Object.hasOwn(reg.results??{},q.id)?[1,"execution_registry","results",q.id]:null,thread_paths}});
 const identity={date:w.date,last_operation_id:w.last_operation_id,last_decision:w.last_decision,storage:w.gm_runtime.storage,module:w.gm_runtime.module.id};
 const finance=Object.fromEntries(["treasury","protected_reserve","public_debt","remaining_commitments","free_cash"].map(k=>[k,w.finance[k]]));
 const countries=w.current_economic_state.accounts.map(p=>({id:p.id,population:p.population,unemployment_pct:p.unemployment_pct,real_gdp_million:p.real_gdp_million,nominal_gdp_million:p.nominal_gdp_million}));
 const programs=w.programs.map(p=>({id:p.id,name:p.name,approved:p.approved,spent:p.spent,status:p.status}));
 return {identity,finance,countries,programs,tasks,entries,requirements:"Index only. Before scenario decisions expand applicable standing rules, country/program/domain facts, task and source mandates, dependencies and resource constraints; always cover all powers and processes under 2.0/3.3. Calculation reads full decoded state; no summary as input. Unclassified or newly added entries remain accessible and require disposition. Rebuild after changes; path indices valid only at current revision."};
}