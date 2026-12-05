function decodeSnapshot(blocks){
if(blocks.length!==4)throw Error("expected four blocks");
const dict=blocks[3];function decode(x){return Array.isArray(x)?x.map(decode):x&&typeof x==="object"?("$text_ref"in x?(Object.hasOwn(dict,x.$text_ref)&&typeof dict[x.$text_ref]==="string"?dict[x.$text_ref]:(()=>{throw Error("missing text reference")})()):"$text_parts"in x?x.$text_parts.map(decode).join(""):Object.fromEntries(Object.entries(x).map(([k,v])=>[k,decode(v)]))):x}
const out=blocks.slice(0,3).map(decode),e=out[0].current_economic_state;
if(e?.commercial_transit?.$derived==="trade_register_pending_goods"){if(!Array.isArray(e.trade_register))throw Error("trade register missing");e.commercial_transit=e.trade_register.filter(t=>!t.service);if(e.commercial_transit.some(t=>!t.title_transferred_at_dispatch||!t.expected_delivery))throw Error("invalid transit derivation")}
return out;
}
function isExecDate(x){if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;const [y,m,d]=x.split("-").map(Number),days=[31,y%4===0&&(y%100!==0||y%400===0)?29:28,31,30,31,30,31,31,30,31,30,31];return m>=1&&m<=12&&d>=1&&d<=days[m-1]}
function buildExecutionIndex(reg){
 const byDate={work:{},review:{},deadline:{}},byEvent={},byDep={},ids=Object.keys(reg.tasks),terminal=new Set(["completed","cancelled","deferred","standing"]);
 const put=(o,k,v)=>{if(k!==null)(o[k]??=[]).push(v)};
 for(const id of ids){const t=reg.tasks[id];if(!["active","waiting","blocked","completed","cancelled","deferred","standing"].includes(t.status))throw Error("status "+id);
  for(const k of ["next_work_at","next_review_at","deadline"])if(t[k]!==null&&!isExecDate(t[k]))throw Error("date "+id+" "+k);
  if(!Array.isArray(t.wake_on)||!Array.isArray(t.depends_on)||new Set(t.depends_on).size!==t.depends_on.length)throw Error("triggers/dependencies "+id);
  for(const dep of t.depends_on)if(dep===id||(!Object.hasOwn(reg.tasks,dep)&&!Object.hasOwn(reg.completed_milestones??{},dep)))throw Error("unknown dependency "+id+" "+dep);
  if(terminal.has(t.status))continue;
  if(t.next_work_at===null&&t.next_review_at===null&&t.deadline===null&&!t.wake_on.length&&!t.depends_on.length)throw Error("unreachable task "+id);
  put(byDate.work,t.next_work_at,id);put(byDate.review,t.next_review_at,id);put(byDate.deadline,t.deadline,id);
  for(const e of t.wake_on){if(typeof e!=="string"||!e.trim())throw Error("event type "+id);put(byEvent,e,id)}
  for(const dep of t.depends_on)put(byDep,dep,id);
 }
 const visiting=new Set(),visited=new Set();function visit(id){if(visiting.has(id))throw Error("dependency cycle "+id);if(visited.has(id)||!reg.tasks[id])return;visiting.add(id);for(const dep of reg.tasks[id].depends_on)visit(dep);visiting.delete(id);visited.add(id)}for(const id of ids)visit(id);
 return {byDate,byEvent,byDep};
}
function dispatchExecution11(reg,index,start,end,events=[],completedNow=[],handled=[]){
 if(!isExecDate(start)||!isExecDate(end)||start>=end)throw Error("invalid interval");
 const done=new Set([...Object.keys(reg.completed_milestones??{}),...Object.entries(reg.tasks).filter(([,t])=>t.status==="completed").map(([id])=>id),...completedNow]);
 for(const id of completedNow)if(!reg.tasks[id]&&!reg.completed_milestones?.[id])throw Error("unknown completion "+id);
 const seen=new Set(handled),entries=new Map(),eventIds=new Set();
 const add=(id,kind,key)=>{const t=reg.tasks[id];if(!t||["completed","cancelled","deferred","standing"].includes(t.status))return;const token=id+"|"+kind+"|"+key;if(seen.has(token))return;let q=entries.get(id);if(!q){q={id,reasons:[],tokens:[],work:false,review:false,blocked_by:[]};entries.set(id,q)}if(q.tokens.includes(token))return;q.tokens.push(token);q.reasons.push(kind);if(kind==="work"&&t.status==="active"&&t.depends_on.every(x=>done.has(x)))q.work=true;else q.review=true;q.blocked_by=t.depends_on.filter(x=>!done.has(x));};
 for(const [kind,dates] of Object.entries(index.byDate))for(const [at,ids] of Object.entries(dates))if(kind==="work"?at<end:at<=end)for(const id of ids)add(id,kind,at);
 for(const e of events){if(!e||typeof e.id!=="string"||!e.id||eventIds.has(e.id)||typeof e.type!=="string"||!isExecDate(e.at)||e.at<start||e.at>end||typeof e.source_ref!=="string"||!e.source_ref)throw Error("invalid/duplicate event");eventIds.add(e.id);if(e.task_ids!==undefined&&(!Array.isArray(e.task_ids)||e.task_ids.some(id=>!reg.tasks[id])))throw Error("event scope");for(const id of index.byEvent[e.type]??[])if(!e.task_ids||e.task_ids.includes(id))add(id,"event",e.id);}
 for(const dep of completedNow)for(const id of index.byDep[dep]??[])if(reg.tasks[id].depends_on.every(x=>done.has(x)))add(id,"dependency",dep);
 return [...entries.values()];
}
function validateExecutionPass11(reg,selection,results,end,handled=[]){
 if(!isExecDate(end))throw Error("bad end");
 const wanted=new Map(selection.map(x=>[x.id,x])),by=new Map(),tokens=new Set(handled);
 if(wanted.size!==selection.length)throw Error("duplicate selection");
 for(const x of results){if(!wanted.has(x.id)||by.has(x.id))throw Error("unexpected or duplicate result "+x.id);by.set(x.id,x)}
 if(by.size!==wanted.size)throw Error("missing selected results");
 for(const q of selection){const x=by.get(q.id),t=reg.tasks[q.id];for(const token of q.tokens){if(tokens.has(token))throw Error("repeated token");tokens.add(token)}
  const nonempty=v=>typeof v==="string"&&!!v.trim(),validRefs=v=>Array.isArray(v)&&v.length>0&&v.every(nonempty);
  if(!["completed","progress","blocked","waiting","no_change"].includes(x.outcome)||!nonempty(x.basis)||!validRefs(x.evidence_refs)||!nonempty(x.resource_basis)||!nonempty(x.work_done)||!Array.isArray(x.effect_refs)||!x.effect_refs.every(nonempty))throw Error("incomplete result "+q.id);
  if(x.performed_work!==true&&x.performed_work!==false)throw Error("work flag");
  if(x.performed_work&&(!q.work||q.blocked_by.length))throw Error("unauthorized scheduled work "+q.id);
  if(x.outcome==="completed"){if(!nonempty(x.result_ref)||(!q.work&&!nonempty(x.completion_basis)))throw Error("unproven completion "+q.id);if(t.cadence)throw Error("recurring task cannot silently close "+q.id);}
  else {if(!nonempty(x.remaining)||!nonempty(x.reason)||!isExecDate(x.next_review_at)||x.next_review_at<=end)throw Error("missing or stale review "+q.id);if(x.next_work_at!==null&&(!isExecDate(x.next_work_at)||x.next_work_at<end))throw Error("stale work date "+q.id);if(x.outcome==="progress"&&x.next_work_at===null&&!t.wake_on.length&&!t.depends_on.length)throw Error("lost ongoing work "+q.id);if(x.outcome==="no_change"&&!nonempty(x.checked_condition))throw Error("no-change without check "+q.id);}
 }
 return [...tokens];
}
function verifyExecutionTurn11(passes,handled){
 const all=new Set();for(const pass of passes)for(const q of pass)for(const token of q.tokens){if(all.has(token))throw Error("duplicate planned activation");all.add(token)}
 const actual=new Set(handled);if(actual.size!==handled.length||all.size!==actual.size||[...all].some(x=>!actual.has(x)))throw Error("turn coverage mismatch");return true;
}
function prepareAdaptive32(w,input){
 if(input.adaptive===undefined||input.adaptive===null)return null;
 const x=input.adaptive,ec=w.current_economic_state,K=w.delegated_initial_calibration.resources,ids=K.sectors.map(s=>s.id),n=ids.length;
 const finite=v=>typeof v==="number"&&Number.isFinite(v),str=v=>typeof v==="string"&&v.trim().length>0;
 if(!finite(x.response)||x.response<0||x.response>1||!finite(x.stock_target)||x.stock_target<0||x.stock_target>2||!str(x.parameter_basis))throw Error("adaptive calibration");
 if(!Array.isArray(x.effects)||!Array.isArray(x.labor_matches))throw Error("adaptive input arrays");
 const caps=ec.accounts.map(p=>p.capacity_quantity.slice()),lab=ec.adaptive_state?.labor_coefficients?.map(q=>q.slice())??K.opening.map(o=>o.labor_hours_per_unit.slice());
 if(lab.length!==caps.length||lab.some(q=>q.length!==n||q.some(v=>!finite(v)||v<0)))throw Error("labor coefficient shape");
 const seen=new Set(ec.adaptive_state?.applied_effect_ids??[]),current=new Set(),slots=new Set(),effectTrace=[];
 for(const e of x.effects){
  const k=ec.accounts.findIndex(p=>p.id===e.country),i=ids.indexOf(e.sector);
  if(k<0||i<0||!str(e.id)||seen.has(e.id)||current.has(e.id)||!str(e.asset_ref)||!str(e.resource_ref)||!str(e.evidence_ref)||e.effective_period!==input.period||e.stage!=="verified_effective"||!["capacity","labor"].includes(e.kind))throw Error("invalid or repeated effective asset");
  const slot=[e.country,e.sector,e.kind].join("|");if(slots.has(slot))throw Error("overlapping effects require reconciled aggregate");slots.add(slot);current.add(e.id);
  if(e.kind==="capacity"){
   if(!finite(e.delta_quantity_per_quarter)||caps[k][i]+e.delta_quantity_per_quarter<0||e.delta_quantity_per_quarter===0)throw Error("capacity delta");
   const old=caps[k][i];caps[k][i]+=e.delta_quantity_per_quarter;effectTrace.push({id:e.id,country:e.country,sector:e.sector,kind:e.kind,before:old,after:caps[k][i],evidence_ref:e.evidence_ref});
  }else{
   // A verified change in the aggregate effective coefficient must be reconciled to covered output; pilot results alone do not qualify.
   const old=lab[k][i];if(!finite(e.covered_share)||e.covered_share<=0||e.covered_share>1||!finite(e.old_hours_per_unit)||!finite(e.new_hours_per_unit)||e.old_hours_per_unit<0||e.new_hours_per_unit<0||e.old_hours_per_unit>old+1e-9)throw Error("labor effect scope");
   const next=old+e.covered_share*(e.new_hours_per_unit-e.old_hours_per_unit);
   if(next<=0||!finite(next))throw Error("labor coefficient");
   lab[k][i]=next;effectTrace.push({id:e.id,country:e.country,sector:e.sector,kind:e.kind,before:old,after:next,evidence_ref:e.evidence_ref});
  }
 }
 const laborMatches=new Map();
 for(const l of x.labor_matches){
  if(!ec.accounts.some(p=>p.id===l.country)||laborMatches.has(l.country)||!Number.isSafeInteger(l.matched_opening_unemployed)||l.matched_opening_unemployed<0||!finite(l.additional_payroll_limit_million)||l.additional_payroll_limit_million<0||!str(l.evidence_ref)||!str(l.qualification_ref)||l.excludes_migration!==true||l.start_of_period!==true)throw Error("invalid matched labor pool");
  const p=ec.accounts.find(p=>p.id===l.country);if(l.matched_opening_unemployed>p.U)throw Error("labor pool exceeds opening unemployed");
  laborMatches.set(l.country,l);
 }
 return {response:x.response,stock_target:x.stock_target,parameter_basis:x.parameter_basis,caps,lab,laborMatches,effectTrace,appliedIds:[...seen,...current],previousServices:ec.trade_register.filter(t=>t.service),countries:w.calibration_reference_register.labor_reference.countries};
}
function prepareAdaptive33(w,input){
 const a=prepareAdaptive32(w,input);if(!a)return null;
 const x=input.adaptive.stock_rebalance;
 if(typeof x!=="number"||!Number.isFinite(x)||x<0||x>1)throw Error("stock rebalance calibration");
 a.stock_rebalance=x;return a;
}
function adaptPlans33(model,M,ids,ns,requestTotal,services,adaptive){
 const sum=x=>x.reduce((a,b)=>a+b,0),dot=(a,b)=>sum(a.map((v,i)=>v*b[i])),clamp=(v,l,u)=>Math.max(l,Math.min(u,v)),n=ids.length,trace=[];
 for(const m of model){
  const p=m.p,priorPlan=m.plan.slice(),serviceNow=Array(n).fill(0),serviceOld=Array(n).fill(0);
  for(const svc of services)if(svc.from===m.id){const i=ids.indexOf(svc.sector);if(i<0||!Number.isFinite(svc.paid_million)||svc.paid_million<0)throw Error("service demand");serviceNow[i]+=svc.paid_million*1e6/m.prices[i]}
  for(const svc of adaptive.previousServices)if(svc.from===m.id){const i=ids.indexOf(svc.sector);if(i>=0)serviceOld[i]+=svc.quantity_physical}
  const order=ids.map((_,i)=>m.k===0?requestTotal[i]:0),exports=p.export_quantity.map((v,i)=>Math.max(0,v-serviceOld[i])+serviceNow[i]),referenceFinal=p.final_use_quantity.map((q,i)=>q+p.export_quantity[i]);
  const desired=m.hd.map((q,i)=>q+m.publicDemand[i]+m.privateDemand[i]+order[i]+exports[i]);
  const referenceUse=M.map((row,i)=>referenceFinal[i]+dot(row,priorPlan)),gap=referenceUse.map((q,i)=>ns[i]?0:adaptive.stock_target*q-(m.opening[i]+m.arr[i]+priorPlan[i]-q));
  const planFor=final=>{
   let plan=priorPlan.slice();
   for(let it=0;it<120;it++){
    const change=M.map((row,i)=>final[i]-referenceFinal[i]+dot(row,plan)-dot(row,priorPlan));
    const signal=change.map((d,i)=>{
     if(ns[i])return d;
     let g=gap[i],increment=d;
     if(d>0&&g<0){const use=Math.min(d,-g);increment-=use;g+=use}
     else if(d<0&&g>0){const use=Math.min(-d,g);increment+=use;g-=use}
     const lim=adaptive.stock_rebalance*priorPlan[i];
     return increment+clamp(g,-lim,lim);
    });
    const next=signal.map((q,i)=>clamp(priorPlan[i]+adaptive.response*q,0,m.cap[i]));
    const err=Math.max(...next.map((q,i)=>Math.abs(q-plan[i])/Math.max(1,q,plan[i])));
    plan=next;if(err<1e-9)return {plan,iterations:it+1,change,signal};
   }
   throw Error("adaptive plan convergence "+m.id);
  };
  const first=planFor(desired),needHours=dot(first.plan,m.lab),l=adaptive.laborMatches.get(m.id),workerHours=adaptive.countries[m.k].annual_hours_per_worker/4,unitWage=m.wage/Math.max(1,m.e);
  const deficit=Math.max(0,needHours-m.hours),hire=l?Math.min(l.matched_opening_unemployed,m.u,Math.ceil(deficit/workerHours),unitWage>0?Math.floor(l.additional_payroll_limit_million/unitWage):0):0;
  const oldE=m.e,oldU=m.u,additionalPayroll=hire*unitWage;
  if(hire){m.e+=hire;m.u-=hire;m.hours+=hire*workerHours;m.wage+=additionalPayroll;m.householdBudget+=additionalPayroll;
   const desiredValue=dot(m.householdDemand,m.prices)/1e6,scale=Math.min(1,m.householdBudget/Math.max(1,desiredValue));m.hd=m.householdDemand.map(q=>q*scale)}
  const adjusted=planFor(m.hd.map((q,i)=>q+m.publicDemand[i]+m.privateDemand[i]+order[i]+exports[i]));m.plan=adjusted.plan;
  trace.push({id:m.id,prior_trend_plan:priorPlan,desired_final_quantity:desired,project_order_quantity:order,adaptive_plan:m.plan.slice(),inventory_gap:gap,incremental_demand:adjusted.change,production_signal:adjusted.signal,planned_hours:dot(m.plan,m.lab),matched_hires:hire,opening_employment_after_demography_before_hire:oldE,opening_unemployed_after_demography_before_hire:oldU,additional_payroll_million:additionalPayroll,remaining_planned_hour_gap:Math.max(0,dot(m.plan,m.lab)-m.hours),iterations:adjusted.iterations});
 }
 return trace;
}
function calculateQuarter33(w,input){
const {period,deliveryPeriod,routes,migration:mig,services,projectRequests}=input,ec=w.current_economic_state,prev=ec.accounts,K=w.delegated_initial_calibration.resources,sectors=K.sectors,ids=sectors.map(s=>s.id),ref=K.reference_prices_credits_per_unit,ns=sectors.map(s=>s.nonstorable),n=ids.length;
const sum=x=>x.reduce((a,b)=>a+b,0),dot=(a,b)=>sum(a.map((x,i)=>x*b[i])),zero=()=>Array(n).fill(0),clamp=(x,l,u)=>Math.max(l,Math.min(u,x)),value=(q,p)=>dot(q,p)/1e6,idx=id=>prev.findIndex(a=>a.id===id),near=(a,b,t=1e-7)=>Math.abs(a-b)<=t*Math.max(1,Math.abs(a),Math.abs(b));
let checks=0;const ck=(v,m)=>{checks++;if(!v)throw Error(m)};
const weights=ids.map(id=>ec.assumptions.priority_weights[id]||1),M=ids.map(id=>sectors.map(s=>s.inputs_per_unit[id]||0)),growth=ec.assumptions.plan_growth_pct.map(x=>x/100),priceRate=ec.assumptions.price_growth_pct.map(x=>x/100),demandRate=ec.assumptions.final_demand_growth_pct.map(x=>x/100),naturalRate=ec.assumptions.natural_annual_growth_pct.map(x=>x/100),inter=x=>M.map(row=>dot(row,x)),arrivals=prev.map(()=>zero());
for(const t of ec.commercial_transit){ck(t.expected_delivery===period&&t.title_transferred_at_dispatch,"transit delivery gate");arrivals[idx(t.to)][ids.indexOf(t.sector)]+=t.quantity_physical}
ck(mig.employed+mig.seeking+mig.outside_labor_force===mig.arrived,"migration cohorts");
const adaptive=prepareAdaptive33(w,input);
const model=prev.map((p,k)=>{const pop0=p.population,net=k===0?mig.arrived:k===1?-mig.arrived:0,nat=Math.round(pop0*naturalRate[k]/4),pop=pop0+net+nat,e=Math.round(p.E*(1+nat/pop0))+(k===0?mig.employed:k===1?-mig.employed:0),u=Math.round(p.U*(1+nat/pop0))+(k===0?mig.seeking:k===1?-mig.seeking:0),hours=e*w.calibration_reference_register.labor_reference.countries[k].annual_hours_per_worker/4,opening=p.inventory_quantity.slice(),arr=arrivals[k],prices=p.price_credits_per_unit.map((v,i)=>{const use=p.intermediate_quantity[i]+p.final_use_quantity[i]+p.export_quantity[i];return v*(1+priceRate[k]+(ns[i]?0:0.012*clamp((use-opening[i]-arr[i]-p.production_quantity[i])/Math.max(1,use),-.8,.8)))}),cap=adaptive?adaptive.caps[k]:p.capacity_quantity.slice(),lab=adaptive?adaptive.lab[k]:K.opening[k].labor_hours_per_unit;
const plan=p.production_quantity.map((q,i)=>{const use=p.intermediate_quantity[i]+p.final_use_quantity[i]+p.export_quantity[i],cover=(opening[i]+arr[i])/Math.max(1,use),adj=ns[i]?0:clamp((.75-cover)*.008,-.01,.01);return Math.min(cap[i],Math.max(0,q*(1+growth[k]+adj)))});
const priorCons=value(p.household_quantity,p.price_credits_per_unit),priorInv=value(p.private_capital_purchases_quantity,p.price_credits_per_unit),priorDomProject=value(p.project_quantity,p.price_credits_per_unit),privateImports=p.imports_paid_million-sum(ec.trade_register.filter(t=>t.to===p.id&&t.government_buyer).map(t=>t.paid_million)),cashSurplus=priorCons+p.fiscal.purchases+priorDomProject+p.exports_paid_million-privateImports-p.fiscal.wages-p.fiscal.revenue;
const months=p.finance.H/Math.max(1,priorCons/3),rate=clamp(.5+.3*(1-Math.min(1,months)),.5,.8),wage=p.fiscal.wages*(e/p.E)*(1+priceRate[k]*.75),transfer=p.fiscal.transfers*(pop/pop0)*(1+priceRate[k]*.75),coupon=p.fiscal.bank_coupon,other=p.fiscal.other_coupon,protect=(wage+p.fiscal.revenue)/3+priorInv*(1+demandRate[k]),payout=Math.max(0,Math.min(rate*Math.max(0,cashSurplus),p.finance.F-protect,p.finance.F-w.delegated_initial_calibration.finance.opening[k].firm_deposits));
const householdBudget=wage+transfer+other+coupon*.3+payout+.12*p.finance.H,householdDemand=p.household_demand_quantity.map(q=>Math.max(0,q*(1+demandRate[k]))),scale=Math.min(1,householdBudget/Math.max(1,value(householdDemand,prices))),hd=householdDemand.map(q=>q*scale),publicDemand=p.public_quantity.map(q=>q*(1+demandRate[k])),privateDemand=p.private_capital_purchases_quantity.map(q=>q*(1+demandRate[k]));
return {p,k,id:p.id,pop,e,u,n:pop-e-u,nat,net,hours,opening,arr,prices,cap,lab,plan,wage,transfer,coupon,other,payout,rate,months,protect,cashSurplus,householdBudget,hd,householdDemand,publicDemand,privateDemand}});
function simplex(plan,stock,lab,hours){
const A=[],B=[];for(let i=0;i<n;i++){const row=plan.map((q,j)=>(M[i][j]-(i===j?1:0))*q),s=Math.max(1,Math.abs(stock[i]),...row.map(Math.abs));A.push(row.map(x=>x/s));B.push(stock[i]/s)}A.push(plan.map((q,j)=>q*lab[j]/Math.max(1,hours)));B.push(1);for(let i=0;i<n;i++){A.push(plan.map((_,j)=>i===j?1:0));B.push(1)}
const m=A.length,N=n+m,tab=A.map((row,i)=>[...row,...Array.from({length:m},(_,j)=>i===j?1:0),B[i]]),basis=Array.from({length:m},(_,i)=>n+i);tab.push([...weights.map((v,i)=>plan[i]>0?-v:0),...Array(m).fill(0),0]);let iterations=0;
while(iterations++<3000){let col=-1;for(let j=0;j<N;j++)if(tab[m][j]<-1e-10){col=j;break}if(col<0)break;let row=-1,best=Infinity;for(let i=0;i<m;i++)if(tab[i][col]>1e-10){const t=tab[i][N]/tab[i][col];if(t<best-1e-10||(Math.abs(t-best)<1e-10&&(row<0||basis[i]<basis[row]))){best=t;row=i}}if(row<0)throw Error("LP unbounded");const v=tab[row][col];for(let j=0;j<=N;j++)tab[row][j]/=v;for(let i=0;i<=m;i++){if(i===row)continue;const f=tab[i][col];if(Math.abs(f)<1e-15)continue;for(let j=0;j<=N;j++)tab[i][j]-=f*tab[row][j]}basis[row]=col}if(iterations>=3000)throw Error("LP iteration limit");const x=zero();for(let i=0;i<m;i++)if(basis[i]<n)x[basis[i]]=clamp(tab[i][N],0,1)*plan[basis[i]];return x;}
const requests=projectRequests.map(req=>{
const prior=ec.project_packets.find(z=>z.program===req.program&&z.component===req.component);
if(req.mix){ck(near(sum(Object.values(req.mix)),1),"project mix");return {...req,qty:ids.map((id,i)=>(req.mix[id]||0)*req.requested_million*1e6/model[0].prices[i])}}
ck(!!prior,"new packet requires explicit mix");const vals=prior.physical_delivered.map((q,i)=>q*prev[0].price_credits_per_unit[i]/1e6),total=sum(vals);ck(total>0,"packet template");return {...req,qty:vals.map((v,i)=>req.requested_million*v/total*1e6/model[0].prices[i])}});
const requestTotal=zero();for(const p of requests)p.qty.forEach((q,i)=>requestTotal[i]+=q);
const adaptiveTrace=adaptive?adaptPlans33(model,M,ids,ns,requestTotal,services,adaptive):null;
let plans=model.map(x=>x.plan.slice()),results=null,trade=[],packets=[],iterations=0,prevGDP=null,converged=false;
for(let it=0;it<30;it++){iterations=it+1;trade=[];packets=[];
const rr=model.map((m,k)=>{const prod=simplex(plans[k],m.opening.map((v,i)=>v+m.arr[i]),m.lab,m.hours),interm=inter(prod),avail=prod.map((v,i)=>v+m.opening[i]+m.arr[i]-interm[i]);for(let i=0;i<n;i++)if(avail[i]<-1e-6*Math.max(1,prod[i],m.opening[i]+m.arr[i]))throw Error("LP infeasible "+m.id+" "+ids[i]);return {m,prod,interm,avail:avail.map(v=>Math.max(0,v)),public:zero(),house:zero(),project:zero(),capital:zero(),exports:zero(),importsPaid:0,exportsPaid:0,govImports:0,privateImports:0,externalIn:0,externalOut:0}});
rr[0].externalOut=mig.compensation_million;rr[1].externalIn=mig.compensation_million;
const take=(o,desired,target)=>{for(let i=0;i<n;i++){const q=Math.min(o.avail[i],Math.max(0,desired[i]));o.avail[i]-=q;o[target][i]+=q}};
for(const o of rr)take(o,o.m.publicDemand,"public");
for(const svc of services){const fr=rr[idx(svc.from)],to=rr[idx(svc.to)],i=ids.indexOf(svc.sector),q=svc.paid_million*1e6/fr.m.prices[i];if(fr.avail[i]+1e-8<q)throw Error("service capacity "+svc.from);fr.avail[i]-=q;fr.exports[i]+=q;fr.exportsPaid+=svc.paid_million;to.importsPaid+=svc.paid_million;to[svc.government_buyer?"govImports":"privateImports"]+=svc.paid_million;trade.push({...svc,quantity_physical:q,quantity_reference_million:q*ref[i]/1e6,service:true,delivery_quarter:period})}
let pscale=1;for(let i=0;i<n;i++)if(requestTotal[i]>0)pscale=Math.min(pscale,rr[0].avail[i]/requestTotal[i]);pscale=clamp(pscale,0,1);if(pscale<.999999)throw Error("project packet resources insufficient");
for(const p of requests){const qty=p.qty.map(x=>x*pscale);take(rr[0],qty,"project");packets.push({program:p.program,component:p.component,requested_million:p.requested_million,paid_million:value(qty,rr[0].m.prices),physical_delivered:qty,reference_value_million:qty.map((q,i)=>q*ref[i]/1e6),status:"modeled accepted work package; no item-level capacity commissioning"})}
for(const o of rr)take(o,o.m.hd,"house");
const orderBudget=rr.map(o=>Math.max(0,.9*o.m.p.finance.R-o.importsPaid-o.externalOut)),requestsTrade=[];
for(let k=0;k<rr.length;k++){const o=rr[k];for(let i=0;i<n;i++){if(ns[i])continue;const prior=o.m.p,baseUse=prior.intermediate_quantity[i]+prior.final_use_quantity[i],need=Math.max(0,.75*baseUse+o.m.privateDemand[i]+Math.max(0,o.m.hd[i]-o.house[i])-o.avail[i]),candidates=routes.filter(r=>r.to===o.m.id&&r.sector===ids[i]&&r.historical_modeled_ceiling_quantity>0);if(need>0&&candidates.length)requestsTrade.push({k,i,need,candidates})}}
requestsTrade.sort((a,b)=>(a.k===4?-1:0)-(b.k===4?-1:0)||weights[b.i]-weights[a.i]||a.k-b.k||a.i-b.i);
for(const req of requestsTrade){let need=req.need;const buyer=rr[req.k],i=req.i;for(const route of req.candidates.sort((a,b)=>rr[idx(a.from)].m.prices[i]-rr[idx(b.from)].m.prices[i])){if(need<1e-9)break;const seller=rr[idx(route.from)],p=seller.m.prices[i],minStock=.2*(seller.m.p.intermediate_quantity[i]+seller.m.p.final_use_quantity[i]),available=Math.max(0,seller.avail[i]-minStock-seller.m.privateDemand[i]),q=Math.max(0,Math.min(need,route.historical_modeled_ceiling_quantity,available,orderBudget[req.k]*1e6/p));if(q<1e-10)continue;const paid=q*p/1e6;seller.avail[i]-=q;seller.exports[i]+=q;seller.exportsPaid+=paid;buyer.importsPaid+=paid;buyer.privateImports+=paid;orderBudget[req.k]-=paid;need-=q;trade.push({from:route.from,to:route.to,sector:route.sector,quantity_physical:q,quantity_reference_million:q*ref[i]/1e6,paid_million:paid,service:false,dispatch_quarter:period,expected_delivery:deliveryPeriod,title_transferred_at_dispatch:true})}}
for(const o of rr)take(o,o.m.privateDemand,"capital");
const gdps=rr.map(o=>value(o.prod.map((q,i)=>q-o.interm[i]-(ns[i]?o.avail[i]:0)),ref));results=rr;let delta=0;for(let k=0;k<rr.length;k++)for(let i=0;i<n;i++)if(ns[i]){const target=Math.max(0,rr[k].prod[i]-rr[k].avail[i]);delta=Math.max(delta,Math.abs(plans[k][i]-target)/Math.max(1,model[k].plan[i]));plans[k][i]=Math.min(plans[k][i],target)}
const gdelta=prevGDP?Math.max(...gdps.map((v,k)=>Math.abs(v-prevGDP[k])/Math.max(1,v))):1;prevGDP=gdps;if(it>0&&gdelta<1e-4&&delta<1e-4){converged=true;break}}
ck(converged,"iteration convergence");
const accounts=[],summary=[];
for(const o of results){const m=o.m,p=m.p,k=m.k,loss=o.avail.map((q,i)=>ns[i]?q:0),stock=o.avail.map((q,i)=>ns[i]?0:q),finUse=ids.map((_,i)=>o.house[i]+o.public[i]+o.project[i]+o.capital[i]),nom=value(o.prod.map((q,i)=>q-o.interm[i]-loss[i]),m.prices),real=value(o.prod.map((q,i)=>q-o.interm[i]-loss[i]),ref),hours=dot(o.prod,m.lab);
const rev=p.fiscal.revenue*nom/p.nominal_gdp_million,publicPay=value(o.public,m.prices),domProj=value(o.project,m.prices),invest=domProj+o.govImports+o.externalOut,base=m.transfer+m.coupon+m.other+publicPay,cons=value(o.house,m.prices),bankPay=.3*m.coupon,owner=m.payout,f={...p.finance},start={...f},flow={H:m.wage+m.transfer+m.other+bankPay+owner-cons,F:cons+publicPay+domProj+o.exportsPaid-m.wage-owner-rev-o.privateImports,G:rev-base-invest+o.externalIn,R:o.exportsPaid-o.importsPaid+o.externalIn-o.externalOut,E:m.coupon-bankPay},minimum={H:f.H,F:f.F,G:f.G,R:f.R};
for(let j=0;j<12;j++){for(const k of ["H","F","G","R","E"])f[k]+=flow[k]/12;for(const k of ["H","F","G","R"])minimum[k]=Math.min(minimum[k],f[k])}
for(const k of ["H","F","G","R"])ck(minimum[k]>=-1e-6,"negative account "+m.id+" "+k);ck(near(f.D+f.R+f.L+f.B,f.H+f.F+f.G+f.E),"bank identity "+m.id);ck(near(f.B+f.NB,f.debt),"debt identity "+m.id);ck(m.e+m.u+m.n===m.pop&&m.e>=0&&m.u>=0&&m.n>=0,"population "+m.id);ck(hours<=m.hours*(1+1e-8),"labor "+m.id);ck(real>0&&nom>0&&Number.isFinite(real),"GDP "+m.id);ck(cons<=m.householdBudget+1e-6,"household budget "+m.id);
for(let i=0;i<n;i++){ck(o.prod[i]<=m.cap[i]*(1+1e-8)+1e-8,"capacity");ck(near(m.opening[i]+m.arr[i]+o.prod[i],o.interm[i]+finUse[i]+o.exports[i]+stock[i]+loss[i]),"material balance "+m.id+" "+i);ck(stock[i]>=0&&loss[i]>=0,"nonnegative stock");ck(!ns[i]||stock[i]===0,"nonstorable")}
const priceIndex=value(p.household_quantity,m.prices)/Math.max(1e-15,value(p.household_quantity,p.price_credits_per_unit)),unemp=100*m.u/(m.e+m.u),priorC=value(p.household_quantity,p.price_credits_per_unit),fiscal={opening:start.G,revenue:rev,wages:m.wage,transfers:m.transfer,bank_coupon:m.coupon,other_coupon:m.other,purchases:publicPay,investment:invest,external_transfer_in:o.externalIn,external_transfer_out:o.externalOut,base_expense:base,taxes:rev*.75,dividend:rev*.125,resource:rev*.0625,other:rev*.0625};
accounts.push({id:m.id,population:m.pop,natural_change:m.nat,migration_net:m.net,E:m.e,U:m.u,N:m.n,hours_used:hours,hours_limit:m.hours,unemployment_pct:unemp,price_credits_per_unit:m.prices,price_index_quarter:priceIndex,production_quantity:o.prod,intermediate_quantity:o.interm,capacity_quantity:m.cap,opening_inventory_quantity:m.opening,arrivals_quantity:m.arr,final_use_quantity:finUse,loss_quantity:loss,private_capital_purchases_quantity:o.capital,household_quantity:o.house,public_quantity:o.public,project_quantity:o.project,export_quantity:o.exports,finance:f,fiscal,household_demand_quantity:m.hd,household_desired_quantity:m.householdDemand,inventory_quantity:stock,real_gdp_million:real,nominal_gdp_million:nom,imports_paid_million:o.importsPaid,exports_paid_million:o.exportsPaid,household_owner_income_million:owner,owner_income_assumptions:{prior_operating_cash_surplus_million:m.cashSurplus,payout_rate:m.rate,protected_operating_and_capital_liquidity_million:m.protect,household_months_cash:m.months,status:"lagged ordinary private distributions; bank payout 30% coupon; no new public dividend"},clearing_minimum:minimum,paid_idle_hours:m.hours-hours,prior_quarter_real_gdp_million:p.real_gdp_million});
summary.push({id:m.id,pop:m.pop,E:m.e,U:m.u,N:m.n,unemp,hours,hoursLimit:m.hours,real,realChange:100*(real/p.real_gdp_million-1),nom,price:100*(priceIndex-1),revenue:rev,expense:base,invest,G:f.G,R:f.R,H:f.H,F:f.F,payout:owner,payoutRate:m.rate,priorCash:m.cashSurplus,household:cons,householdChange:100*(cons/priorC-1),export:o.exportsPaid,import:o.importsPaid,output:o.prod.map((q,i)=>p.production_quantity[i]>0?100*(q/p.production_quantity[i]-1):null),loss:value(loss,ref),privateInvestment:value(o.capital,m.prices)})}
ck(near(sum(accounts.map(x=>x.finance.R)),sum(prev.map(x=>x.finance.R))),"external settlement conservation");ck(near(sum(summary.map(x=>x.export)),sum(summary.map(x=>x.import))),"trade payments match");ck(sum(accounts.map(x=>x.migration_net))===0,"migration conservation");ck(near(sum(packets.map(x=>x.paid_million))+mig.compensation_million+mig.carrier_million,accounts[0].fiscal.investment),"investment reconciliation");
for(const t of trade.filter(t=>!t.service)){const r=routes.find(r=>r.from===t.from&&r.to===t.to&&r.sector===t.sector);ck(!!r&&t.quantity_physical<=r.historical_modeled_ceiling_quantity*(1+1e-9),"route cap")}
return {accounts,quarter_summary:summary,trade_register:trade,commercial_transit:trade.filter(t=>!t.service),project_packets:packets,iterations,checks,...(adaptive?{adaptive:{trace:adaptiveTrace,effects:adaptive.effectTrace,next_state:{labor_coefficients:adaptive.lab,applied_effect_ids:adaptive.appliedIds}}}:{})};
}
function compareOrders33(w,input,program){
 if(!input.adaptive||typeof program!=="string"||!input.projectRequests.some(p=>p.program===program))throw Error("counterfactual requires selected domestic packets");
 const actual=calculateQuarter33(w,input),without=calculateQuarter33(w,{...input,projectRequests:input.projectRequests.filter(p=>p.program!==program)});
 const keys=["real","nom","E","U","household","invest","G","revenue","import","export","hours","privateInvestment","price"],ids=w.delegated_initial_calibration.resources.sectors.map(s=>s.id);
 return {scope:"marginal current-quarter domestic orders only; common opening state and other assumptions; not lifetime causal effect",program,period:input.period,checks:actual.checks+without.checks,accounts:actual.quarter_summary.map((q,k)=>({id:q.id,with:Object.fromEntries(keys.map(key=>[key,q[key]])),without:Object.fromEntries(keys.map(key=>[key,without.quarter_summary[k][key]])),delta:Object.fromEntries(keys.map(key=>[key,q[key]-without.quarter_summary[k][key]]))})),sectors:ids.map((sector,i)=>({sector,delta_output:actual.accounts[0].production_quantity[i]-without.accounts[0].production_quantity[i],delta_inventory:actual.accounts[0].inventory_quantity[i]-without.accounts[0].inventory_quantity[i],delta_public_project:actual.accounts[0].project_quantity[i]-without.accounts[0].project_quantity[i],delta_private_capital:actual.accounts[0].private_capital_purchases_quantity[i]-without.accounts[0].private_capital_purchases_quantity[i]}))};
}
function compactNumber(n){
 if(!Number.isFinite(n))throw Error('nonfinite number');
 const a=JSON.stringify(n),b=n.toExponential().replace('e+','e');
 return b.length<a.length&&Object.is(Number(b),n)?b:a;
}
function compactNumericJSON(x){
 if(typeof x==='number')return compactNumber(x);
 if(Array.isArray(x))return '['+x.map(compactNumericJSON).join(',')+']';
 if(x&&typeof x==='object')return '{'+Object.entries(x).map(([k,v])=>JSON.stringify(k)+':'+compactNumericJSON(v)).join(',')+'}';
 return JSON.stringify(x);
}
function wrapNumericJSON(obj){
 const str=compactNumericJSON(obj);let out='',inside=false,esc=false,last=0;
 for(let i=0;i<str.length;i++){const ch=str[i];if(inside){if(esc)esc=false;else if(ch==='\\')esc=true;else if(ch==='"')inside=false}else if(ch==='"')inside=true;else if(ch===','&&i-last>850){out+=str.slice(last,i+1)+'\n';last=i+1}}return out+str.slice(last);
}
function roundSnapshotNumbers(blocks){
 const out=JSON.parse(JSON.stringify(blocks)),w=out[0],e=w.current_economic_state,changes=[];
 function walk(x,path,fn){if(typeof x==='number'){const y=fn(x,path);if(x!==y)changes.push({path:path.join('.'),before:x,after:y});return y}if(Array.isArray(x))return x.map((v,i)=>walk(v,[...path,i],fn));if(x&&typeof x==='object')return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,walk(v,[...path,k],fn)]));return x}
 const pct=n=>{if(Number.isInteger(n))return n;const x=Number(n.toFixed(3));return x===0&&n!==0?Number(n.toPrecision(4)):x};
 const sig=(n,p=8)=>Number.isInteger(n)?n:Number(n.toPrecision(p));
 const stat=(n,p)=>{const k=String(p.at(-1));return /_pct$|_pct_approx$/.test(k)||p.includes('sector_growth_quarter_pct')||p.includes('real_output_index_start_100')?pct(n):n};
 w.indicators=walk(w.indicators,['world','indicators'],stat);
 for(const k of ['quarter_summary',...Object.keys(e).filter(x=>/^prior_q\d_comparison$/.test(x))])if(e[k])e[k]=walk(e[k],['world','current_economic_state',k],(n,p)=>['unemp','realChange','price','householdChange'].includes(p.at(-1))||p.includes('output')?pct(n):sig(n));
 for(const a of e.accounts)if(typeof a.unemployment_pct==='number')a.unemployment_pct=walk(a.unemployment_pct,['world','current_economic_state','accounts',a.id,'unemployment_pct'],pct);
 if(w.foreign?.Earth?.unemployment_pct_estimate!==undefined)w.foreign.Earth.unemployment_pct_estimate=walk(w.foreign.Earth.unemployment_pct_estimate,['world','foreign','Earth','unemployment_pct_estimate'],pct);
 if(w.social_mobility_policy?.last_review?.household_analysis)w.social_mobility_policy.last_review.household_analysis=walk(w.social_mobility_policy.last_review.household_analysis,['world','social_mobility_policy','last_review','household_analysis'],stat);
 for(const k of ['last_efficiency_audit','efficiency_checkpoint'])if(w.gm_runtime?.[k])w.gm_runtime[k]=walk(w.gm_runtime[k],['world','gm_runtime',k],stat);
 for(const p of w.programs)if(p.engineering_pilot_latest?.local_hour_savings_pct!==undefined)p.engineering_pilot_latest.local_hour_savings_pct=walk(p.engineering_pilot_latest.local_hour_savings_pct,['world','programs',p.id,'engineering_pilot_latest','local_hour_savings_pct'],pct);
 return {blocks:out,changes};
}
function decodeCond2(blocks){
 if(blocks.length!==4)throw Error('four blocks required');
 const d=blocks[3];if(d.format!=='COND-2.0'||!Array.isArray(d.s)||!Array.isArray(d.v)||d.s.some(x=>typeof x!=='string'))throw Error('invalid dictionary');
 const active=new Set(),usedS=new Set(),usedV=new Set();
 function dec(x){
  if(typeof x==='string'&&x.startsWith('~')){if(x.startsWith('~~'))return x.slice(1);if(!/^~[0-9a-z]+$/.test(x))throw Error('invalid text ref');const i=parseInt(x.slice(1),36);if(!Number.isSafeInteger(i)||i>=d.s.length||i.toString(36)!==x.slice(1))throw Error('unknown text ref');usedS.add(i);return d.s[i]}
  if(Array.isArray(x))return x.map(dec);
  if(!x||typeof x!=='object')return x;
  const keys=Object.keys(x);if(keys.length===1&&keys[0]==='$p'){if(!Array.isArray(x.$p))throw Error('bad parts');return x.$p.map(y=>{const z=dec(y);if(typeof z!=='string')throw Error('nontext part');return z}).join('')}
  if(keys.length===1&&keys[0]==='$r'){const i=x.$r;if(!Number.isSafeInteger(i)||i<0||i>=d.v.length||active.has(i))throw Error('bad/cyclic value ref');active.add(i);usedV.add(i);const y=dec(d.v[i]);active.delete(i);return y}
  if(keys.length===1&&keys[0]==='$t'){const t=x.$t;if(!Array.isArray(t)||t.length!==2||!Array.isArray(t[0])||!Array.isArray(t[1])||new Set(t[0]).size!==t[0].length||t[0].some(k=>typeof k!=='string'))throw Error('bad table');return t[1].map(r=>{if(!Array.isArray(r)||r.length!==t[0].length)throw Error('bad row width');return Object.fromEntries(t[0].map((k,i)=>[k,dec(r[i])]))})}
  return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,dec(v)]));
 }
 const out=blocks.slice(0,3).map(dec),e=out[0].current_economic_state;
 if(e?.commercial_transit?.$derived==='trade_register_pending_goods'){e.commercial_transit=e.trade_register.filter(t=>!t.service);if(e.commercial_transit.some(t=>!t.title_transferred_at_dispatch||!t.expected_delivery))throw Error('invalid transit')}
 if(usedS.size!==d.s.length||usedV.size!==d.v.length)throw Error('unused dictionary entry');return out;
}
function packCond2(decoded,legacyPhrases=[]){
 if(decoded.length!==3)throw Error('three decoded blocks required');
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),len=x=>compactNumericJSON(x).length,raw=JSON.parse(JSON.stringify(decoded)),freq=new Map(),candidates=new Set(legacyPhrases.filter(s=>typeof s==='string'&&s.length>=45));
 const e=raw[0].current_economic_state;if(Array.isArray(e?.commercial_transit)&&Array.isArray(e.trade_register)&&e.commercial_transit.every(t=>t.title_transferred_at_dispatch&&t.expected_delivery)&&eq(e.commercial_transit,e.trade_register.filter(t=>!t.service)))e.commercial_transit={$derived:'trade_register_pending_goods'};
 function collect(x){if(typeof x==='string'){freq.set(x,(freq.get(x)||0)+1);if(x.length>=45)for(const s of x.split(/(?<=[.;])\s+/))if(s.length>=45)candidates.add(s)}else if(Array.isArray(x))x.forEach(collect);else if(x&&typeof x==='object'){if(Object.keys(x).length===1&&['$p','$r','$t'].includes(Object.keys(x)[0]))throw Error('reserved tag');Object.values(x).forEach(collect)}}raw.forEach(collect);
 const exact=new Set([...freq].filter(([s,n])=>n>=2&&(n-1)*len(s)>n*6+2).map(([s])=>s));
 const long=[...candidates].filter(s=>{if(exact.has(s))return true;let n=0;for(const [v,k] of freq){let i=0;while((i=v.indexOf(s,i))>=0){n+=k;i+=s.length}}return n>=2&&(n-1)*len(s)>n*9+15}).sort((a,b)=>b.length-a.length||a.localeCompare(b));
 const re=long.length?new RegExp(long.map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'g'):null;
 const d={format:'COND-2.0',s:[],v:[]},index=new Map();const literal=s=>s.startsWith('~')?'~'+s:s;
 function ref(s){if(!index.has(s)){index.set(s,d.s.length);d.s.push(s)}return '~'+index.get(s).toString(36)}
 function str(s){if(exact.has(s))return ref(s);if(!re||s.length<45)return literal(s);const p=[];let end=0;for(const m of s.matchAll(re)){if(m.index>end)p.push(literal(s.slice(end,m.index)));p.push(ref(m[0]));end=m.index+m[0].length}if(!p.length)return literal(s);if(end<s.length)p.push(literal(s.slice(end)));const z=p.length===1?p[0]:{$p:p};return len(z)<len(literal(s))?z:literal(s)}
 function enc(x){if(typeof x==='string')return str(x);if(Array.isArray(x)){const z=x.map(enc);if(z.length>=2&&z.every(v=>v&&typeof v==='object'&&!Array.isArray(v)&&!Object.keys(v).some(k=>['$p','$r','$t'].includes(k)))){const k=Object.keys(z[0]);if(k.length&&z.every(v=>eq(Object.keys(v),k))){const t={$t:[k,z.map(v=>k.map(key=>v[key]))]};if(len(t)<len(z))return t}}return z}if(x&&typeof x==='object')return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,enc(v)]));return x}
 let packed=raw.map(enc);const counts=new Map();function scan(x){if(x&&typeof x==='object'){const s=compactNumericJSON(x);if(s.length>=70)counts.set(s,(counts.get(s)||0)+1);(Array.isArray(x)?x:Object.values(x)).forEach(scan)}}packed.forEach(scan);
 const dup=new Set([...counts].filter(([s,n])=>n>=2&&(n-1)*s.length>n*12+2).map(([s])=>s)),vi=new Map();function dedup(x){if(!x||typeof x!=='object')return x;const s=compactNumericJSON(x);if(dup.has(s)){if(!vi.has(s)){vi.set(s,d.v.length);d.v.push(x)}return {$r:vi.get(s)}}if(!Array.isArray(x)&&Object.keys(x).length===1&&(x.$t||x.$p))return x;return Array.isArray(x)?x.map(dedup):Object.fromEntries(Object.entries(x).map(([k,v])=>[k,dedup(v)]))}packed=packed.map(dedup);
 // Remove tentative unused text entries; update references, preserving raw literal strings and table keys.
 const used=new Set();function visit(x){if(typeof x==='string'){if(/^~[0-9a-z]+$/.test(x))used.add(parseInt(x.slice(1),36));return}if(!x||typeof x!=='object')return;if(Array.isArray(x)){x.forEach(visit);return}if(Object.keys(x).length===1&&x.$t){x.$t[1].forEach(visit);return}Object.values(x).forEach(visit)}[...packed,...d.v].forEach(visit);
 const map=new Map(),strings=[];for(let i=0;i<d.s.length;i++)if(used.has(i)){map.set(i,strings.length);strings.push(d.s[i])}
 function remap(x){if(typeof x==='string')return /^~[0-9a-z]+$/.test(x)?'~'+map.get(parseInt(x.slice(1),36)).toString(36):x;if(Array.isArray(x))return x.map(remap);if(!x||typeof x!=='object')return x;if(Object.keys(x).length===1&&x.$t)return {$t:[x.$t[0],x.$t[1].map(remap)]};return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,remap(v)]))}
 const out=[...packed.map(remap),{format:d.format,s:strings,v:d.v.map(remap)}];if(!eq(decodeCond2(out),decoded))throw Error('COND-2.0 exact equality failed');return out;
}
function decodeOperationalSnapshot(blocks){return blocks[3]?.format==='COND-2.0'?decodeCond2(blocks):decodeSnapshot(blocks)}