function createDomainChecks10(sha){
 const ok=(v,n)=>{if(!v)throw Error(n)},own=(o,k)=>Object.hasOwn(o,k),obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x),str=x=>typeof x==="string"&&x.trim().length>0,num=x=>typeof x==="number"&&Number.isFinite(x),nn=x=>num(x)&&x>=0,int=x=>Number.isSafeInteger(x)&&x>=0,positive=x=>int(x)&&x>0,cp=x=>JSON.parse(JSON.stringify(x)),eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),sum=xs=>xs.reduce((a,b)=>a+b,0),uniq=xs=>new Set(xs).size===xs.length,refs=x=>Array.isArray(x)&&x.length>0&&x.every(str),date=x=>str(x)&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!isNaN(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x,near=(a,b)=>num(a)&&num(b)&&Math.abs(a-b)<=1e-6+Math.max(Math.abs(a),Math.abs(b))*1e-12;
 const employment=["E","U","N"],skills=["unknown","general","production","engineering","science_digital","social","management_specialized"];
 const dims=["status","skill","age","territory"];
 function cell(c){ok(obj(c)&&employment.includes(c.status)&&skills.includes(c.skill)&&str(c.age)&&str(c.territory),"cohort cell");return JSON.stringify(dims.map(k=>c[k]))}
 function partition(account,cells){
  ok(Array.isArray(cells)&&cells.every(c=>obj(c)&&int(c.count)),"cohort counts");const ids=cells.map(cell);ok(uniq(ids),"duplicate cohort cell");const totals=Object.fromEntries(employment.map(k=>[k,sum(cells.filter(c=>c.status===k).map(c=>c.count))]));ok(int(account.population)&&employment.every(k=>int(account[k])&&account[k]===totals[k])&&sum(Object.values(totals))===account.population,"cohort total");return totals;
 }
 function opening(account){const cells=employment.map(status=>({status,skill:"unknown",age:"unknown",territory:"unknown",count:account[status]}));partition(account,cells);return cells}
 function cohortStep(account,cells,batches,closing){
  partition(account,cells);ok(account.id===closing.id&&Array.isArray(batches),"cohort period");let map=new Map(cells.map(c=>[cell(c),cp(c)])),seen=new Set(),lastDate="",natural=0,migration=0;
  const types=["birth","death","immigration","emigration","hire","separation","labor_entry","labor_exit","training","aging","internal_move","reclassify"];
  for(const b of batches){ok(date(b.date)&&b.date>=lastDate&&Array.isArray(b.flows),"batch date/flows");lastDate=b.date;const uses=new Map(),adds=new Map();
   for(const f of b.flows){ok(str(f.id)&&!seen.has(f.id)&&types.includes(f.type)&&positive(f.count)&&refs(f.source_refs),"cohort flow evidence/identity");seen.add(f.id);
    const src=f.from===null?null:cell(f.from),dst=f.to===null?null:cell(f.to),t=f.type;
    if(t==="birth"||t==="immigration"){ok(src===null&&dst!==null,"arrival shape");if(t==="birth"){ok(f.to.status==="N","newborn status");natural+=f.count}else migration+=f.count;}
    else if(t==="death"||t==="emigration"){ok(src!==null&&dst===null,"departure shape");if(t==="death")natural-=f.count;else migration-=f.count;}
    else {ok(src!==null&&dst!==null&&src!==dst,"internal transition");const changed=dims.filter(k=>f.from[k]!==f.to[k]);const only=k=>changed.length===1&&changed[0]===k;switch(t){
      case "hire":ok(only("status")&&f.from.status!=="E"&&f.to.status==="E","hire status");break;
      case "separation":ok(only("status")&&f.from.status==="E"&&f.to.status!=="E","separation status");break;
      case "labor_entry":ok(only("status")&&f.from.status==="N"&&f.to.status==="U","labor entry");break;
      case "labor_exit":ok(only("status")&&f.from.status==="U"&&f.to.status==="N","labor exit");break;
      case "training":ok(only("skill")&&f.to.skill!=="unknown"&&str(f.completion_ref),"completed training evidence");break;
      case "aging":ok(only("age"),"age transition");break;
      case "internal_move":ok(only("territory"),"territory transition");break;
      case "reclassify":ok(!changed.includes("status")&&changed.every(k=>f.from[k]==="unknown"&&f.to[k]!=="unknown"),"reclassification is evidence only");break;
    }}
    if(src!==null)uses.set(src,(uses.get(src)??0)+f.count);
    if(dst!==null){const prev=adds.get(dst);adds.set(dst,{...Object.fromEntries(dims.map(k=>[k,f.to[k]])),count:(prev?.count??0)+f.count})}
   }
   for(const [k,n] of uses)ok(map.has(k)&&map.get(k).count>=n,"opening stock overdraw "+k);
   for(const [k,n] of uses)map.get(k).count-=n;
   for(const [k,c] of adds){if(map.has(k))map.get(k).count+=c.count;else map.set(k,c)}
  }
  const after=[...map.values()].filter(c=>c.count>0);partition(closing,after);ok(Number.isSafeInteger(closing.natural_change)&&natural===closing.natural_change&&Number.isSafeInteger(closing.migration_net)&&migration===closing.migration_net,"demographic net mismatch");return {cells:after.sort((a,b)=>cell(a).localeCompare(cell(b))),flows:seen.size,natural,migration};
 }
 function training(x){
  ok(obj(x)&&["opening","enrolled","completed","dropout","closing","capacity"].every(k=>int(x[k]))&&refs(x.source_refs),"training data");ok(x.opening+x.enrolled-x.completed-x.dropout===x.closing&&x.closing<=x.capacity&&x.completed+x.dropout<=x.opening+x.enrolled,"training balance");if(x.completed>0)ok(refs(x.completion_refs),"training completion evidence");return x.closing;
 }
 function hours(account,pools,allocations){
  ok(nn(account.hours_limit)&&Array.isArray(pools)&&uniq(pools.map(p=>p.id))&&Array.isArray(allocations)&&uniq(allocations.map(a=>a.id)),"hours shape");for(const p of pools)ok(str(p.id)&&nn(p.available)&&refs(p.source_refs),"skill pool evidence");ok(sum(pools.map(p=>p.available))<=account.hours_limit+1e-6,"pool overlap/total");const used={};for(const a of allocations){ok(str(a.id)&&str(a.pool)&&nn(a.hours)&&refs(a.source_refs)&&pools.some(p=>p.id===a.pool),"allocation evidence");used[a.pool]=(used[a.pool]??0)+a.hours}for(const p of pools)ok((used[p.id]??0)<=p.available+1e-6,"skill pool overdraw");return {assigned:sum(Object.values(used)),known_available:sum(pools.map(p=>p.available)),unallocated_aggregate:account.hours_limit-sum(pools.map(p=>p.available))};
 }
 function householdPartition(total,groups){
  ok(obj(total)&&Array.isArray(groups)&&uniq(groups.map(g=>g.id)),"household partition");const out={};
  for(const g of groups)ok(str(g.id)&&str(g.definition)&&refs(g.source_refs)&&obj(g.values),"household group basis");
  for(const [metric,target] of Object.entries(total)){ok(obj(target)&&str(target.unit)&&(target.value===null||nn(target.value)),"aggregate value");let known=0,unknown=0;for(const g of groups){const v=g.values[metric];if(v===null||v===undefined){unknown++;continue}ok(nn(v),"group amount");known+=v}if(target.value!==null)ok(known<=target.value+1e-6,"household aggregate over-allocation "+metric);out[metric]={known,unallocated:target.value===null?null:Math.max(0,target.value-known),unknown_groups:unknown,unit:target.unit};}
  return out;
 }
 function populationView(w){
  const accounts=w.current_economic_state.accounts,program=w.programs.find(x=>x.id==="new_home"),m=program.migration_q1_2188,h=w.social_mobility_policy.last_review.household_analysis;
  const av=accounts.find(x=>x.id==="Aurora");ok(m.employed+m.seeking+m.outside_labor_force===m.arrived&&m.employed<=av.E&&m.seeking<=av.U&&m.outside_labor_force<=av.N,"migration observation mismatch");const p=w.social_mobility_policy.last_review.workforce_pilot;ok(p.matched_hires_subset<=m.employed&&p.additional_net_employment===0,"migration hire subset double count");
  return {countries:accounts.map(a=>({id:a.id,stocks:opening(a),net_natural:a.natural_change,net_migration:a.migration_net})),observed_migration_flow:{as_of:w.date,arrivals:m.arrived,E:m.employed,U:m.seeking,N:m.outside_labor_force,matched_subset:p.matched_hires_subset,scope:"period flow; not added to closing stock or retained as current group without proof"},welfare:{unit:"million_credits",cash_inflow_components:cp(h.financing_flows),cash_inflows:sum(Object.values(h.financing_flows)),consumption:h.consumption_million,closing_deposits:av.finance.H,distribution:null,scope:"selected aggregate cash flows; not disposable income, wealth, or income distribution"}};
 }
 const researchGates={1:["hypothesis"],2:["theory"],3:["laboratory_confirmation"],4:["experimental_installation"],5:["working_prototype"],6:["target_environment_trials"],7:["pilot_production"],8:["industrial_qualification","resource_feasibility","reliability","cost_assessment","scaling_evidence"],9:["accepted_serial_production"]};
 function researchView(w){const p=w.programs.find(x=>x.id==="science"),e=p.engineering_pilot_latest;ok(p.components.length===3&&uniq(p.components.map(c=>c.name)),"research identity");ok(positive(e.tasks)&&positive(e.conventional_hours)&&nn(e.ai_with_review_rework_hours)&&e.first_pass_accepted_each+e.corrected_each===e.tasks&&near(100*(1-e.ai_with_review_rework_hours/e.conventional_hours),e.local_hour_savings_pct),"paired experiment consistency");return {program:p.id,components:p.components.map(c=>({id:c.name,recorded_stage:c.stage,numeric_stage:null,result:c.result})),paired_pilot:{tasks:e.tasks,conventional_hours:e.conventional_hours,assisted_hours:e.ai_with_review_rework_hours,local_saving_pct:e.local_hour_savings_pct,first_pass_each:e.first_pass_accepted_each,corrected_each:e.corrected_each,scope:e.status},industrial_effect_authorized:false};}
 function researchTransition(x){
  ok(obj(x)&&date(x.as_of)&&str(x.tech_id)&&(x.from===null||int(x.from)&&x.from>=1&&x.from<=9)&&int(x.to)&&x.to>=1&&x.to<=9&&Array.isArray(x.evidence)&&uniq(x.evidence.map(e=>e.id)),"research transition");
  for(const e of x.evidence)ok(str(e.id)&&str(e.gate)&&["verified","unverified","failed"].includes(e.status)&&date(e.date)&&e.date<=x.as_of&&refs(e.source_refs)&&str(e.result),"research evidence");
  const verified=new Set(x.evidence.filter(e=>e.status==="verified").map(e=>e.gate));
  if(x.from!==null&&x.to<x.from){ok(verified.has("regression_evidence"),"unsubstantiated regression");return {eligible:true,missing:[],effect:"assessment_only"}}
  const required=[];for(let i=(x.from??0)+1;i<=x.to;i++)required.push(...researchGates[i]);const missing=required.filter(k=>!verified.has(k));return {eligible:missing.length===0,missing,effect:"assessment_only_no_stage_change_or_output"};
 }
 const fleetGates=["authority","crew","maintenance","materiel","endurance","command_and_sensors","mobility","logistics","mission_fit","replacement_and_repair"];
 function fleetView(w){const f=w.military.fleet;ok(Array.isArray(f)&&uniq(f.map(x=>x.class))&&f.every(x=>str(x.class)&&int(x.total)&&int(x.ready)&&x.ready<=x.total),"fleet counts");const total=sum(f.map(x=>x.total)),ready=sum(f.map(x=>x.ready));ok(total===w.military.audit_last_report.fleet_total&&ready===w.military.audit_last_report.fleet_ready_last_confirmed,"fleet report mismatch");return {classes:cp(f),total,ready,other:total-ready,as_of:w.military.audit_last_report.date,unestablished:fleetGates.filter(k=>k!=="authority"),scope:"reported aggregate ready counts; no mission endurance inferred"}}
 function fleetCheck(fleet,requests,capacities){
  ok(Array.isArray(fleet)&&uniq(fleet.map(f=>f.class))&&fleet.every(f=>int(f.ready)&&int(f.total)&&f.ready<=f.total)&&Array.isArray(requests)&&uniq(requests.map(x=>x.id))&&obj(capacities),"fleet request");const ships={},used={},blocked=[];
  for(const q of requests){ok(str(q.id)&&obj(q.ships)&&obj(q.gates)&&obj(q.resources)&&refs(q.source_refs),"mission evidence");for(const k of fleetGates){const g=q.gates[k];ok(obj(g)&&["pass","fail","unknown"].includes(g.status)&&refs(g.source_refs),"gate evidence "+k);if(g.status!=="pass")blocked.push(q.id+":"+k+":"+g.status)}for(const [cls,n] of Object.entries(q.ships)){ok(fleet.some(x=>x.class===cls)&&int(n),"mission class");ships[cls]=(ships[cls]??0)+n}for(const [k,n] of Object.entries(q.resources)){ok(nn(n),"mission resource quantity");used[k]=(used[k]??0)+n;}}
  for(const f of fleet)if((ships[f.class]??0)>f.ready)blocked.push("ship_overallocation:"+f.class);
  for(const [k,n] of Object.entries(used)){const c=capacities[k];if(!c||c.available===null){blocked.push("unknown_resource:"+k);continue}ok(nn(c.available)&&str(c.unit)&&refs(c.source_refs),"capacity evidence");if(n>c.available+1e-6)blocked.push("resource_overallocation:"+k)}
  return {eligible:blocked.length===0,blocked,ships,used,effect:"feasibility_only_no_deployment"};
 }
 const SPACE=2**52,algorithm="SHA256-UTF16LE-52/rejection-v1";
 function raw(seed,namespace,event_id,index,attempt){return parseInt(sha(JSON.stringify(["RNG-1.0",seed,namespace,event_id,index,attempt])).slice(0,13),16)}
 function draw(reg,q,prior=[]){
  ok(reg?.version==="RNG-1.0"&&reg.algorithm===algorithm&&str(reg.seed)&&str(reg.seed_ref)&&obj(q)&&str(q.namespace)&&str(q.event_id)&&int(q.index)&&date(q.date)&&refs(q.source_refs)&&str(q.authorization_ref)&&obj(q.distribution)&&Array.isArray(prior),"rng request");ok(q.date>=reg.initialized_at,"retroactive draw");const d=q.distribution,kind=d.kind;
  if(kind==="bernoulli")ok(Object.keys(d).length===2&&num(d.p)&&d.p>=0&&d.p<=1,"probability");
  else if(kind==="uniform_int")ok(Object.keys(d).length===3&&Number.isSafeInteger(d.min)&&Number.isSafeInteger(d.max)&&d.max>=d.min&&d.max-d.min+1<=SPACE,"integer range");
  else if(kind==="uniform_01")ok(Object.keys(d).length===1,"uniform distribution");else ok(false,"unsupported distribution");
  const key=JSON.stringify([q.namespace,q.event_id,q.index]);ok(uniq(prior.map(r=>r.key)),"duplicate RNG receipt");const request={namespace:q.namespace,event_id:q.event_id,index:q.index,date:q.date,distribution:cp(d),authorization_ref:q.authorization_ref,source_refs:cp(q.source_refs)};
  let n=raw(reg.seed,q.namespace,q.event_id,q.index,0),attempt=0,result;
  if(kind==="uniform_int"){const span=d.max-d.min+1,limit=SPACE-SPACE%span;while(n>=limit){attempt++;ok(attempt<=128,"rng rejection bound");n=raw(reg.seed,q.namespace,q.event_id,q.index,attempt)}result=d.min+n%span;}
  else if(kind==="bernoulli")result=n/SPACE<d.p;else result=n/SPACE;
  const record={key,version:reg.version,algorithm,seed_ref:reg.seed_ref,request,attempt,result};const old=prior.find(r=>r.key===key);if(old){ok(eq(old,record),"RNG replay mismatch");return cp(old)}return record;
 }
 return {version:"DOMAIN-1.0",skills,employment,opening,partition,cohortStep,training,hours,householdPartition,populationView,researchView,researchTransition,researchGates,fleetView,fleetCheck,fleetGates,algorithm,draw};
}