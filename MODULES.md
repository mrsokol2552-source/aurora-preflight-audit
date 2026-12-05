Аврора — действующие расчётные и служебные модули
Операция OPS-2188-04-01-03. Рабочий код ECON-Q3.2 (RC2), EXEC-SCHED-1.1, NUM-1.0 и COND-2.0; прошлые версии, описания, тестовые отчёты и эталоны сохранены полностью в ⟦audit-document-003⟧ Не читать архив штатно. Регрессионный вход: ⟦audit-document-013⟧ Выборка активных функций из предыдущего документа проверена точным сравнением исходника; код экономики и диспетчера неизменён. COND-2.0: вход четыре блока; decodeOperationalSnapshot восстанавливает три блока; старый decodeSnapshot предназначен только для COND-1.x. Перед публикацией на декодированных трёх блоках выполнить все проверки, затем roundSnapshotNumbers([...decoded,{}]) по NUM-1.0; packCond2(normalized.blocks.slice(0,3), oldDictionary.format==='COND-2.0'?oldDictionary.s:Object.values(oldDictionary)), затем wrapNumericJSON каждого блока. Не применять округление к упакованным данным. Сравнивать полное равенство после decodeCond2 с нормализованным входом; структурное сжатие не меняет ничего. Держать словарь локально; ~n — индекс s в base36, ~~ — экранирование, $p — конкатенация, $r — индекс v, $t — заголовки и строки. Идентификаторы словаря не являются предметными ID, перестраиваются при каждой записи. Словарная ссылка не разрешает менять несколько независимых объектов одновременно. $derived допускается лишь в commercial_transit при точном равенстве. Выборка поручений после декодирования EXEC-SCHED-1.1. В содержательную работу передавать проверенные необходимые срезы полного снимка, не весь сырой словарь; не исключать обязательные постоянные нормы, активные процессы, зависимости, ресурсы и охват держав. Тесты: полный roundtrip 6037 числовых листьев, 41838 точных сравнений ECON в 3x4 условных кварталах, неизменная выборка EXEC-SCHED-1.1, 4 повреждённых структуры отклонены, escape и повторная упаковка проверены. Локальный тест 423128→334749 UTF-16 (без переносов), 572 строк, 19 структур, 40 таблиц; 100 декодирований с проверкой равенства медиана 11.52 мс, упаковка 734 мс; не время полного хода. Исторические ряды и не проверенные смысловые дубликаты сохранены. Исходный снимок: ⟦audit-document-006⟧
```javascript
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
```
CTX-1.0 — OPS-2188-04-01-04. Не новый формат хранения. buildContext10 — индекс полного декодированного снимка, selection из неизменного EXEC-SCHED-1.1. readContext10 — точные пути без усечения. Возвращать только нужные пакеты, не весь decoded и не словарь. Индекс не заменяет содержание: перед решениями раскрывать исходные условия, действующие нормы, ресурсы, зависимости и обязательный охват всех держав/программ. Массивы расчётов оставлять в программной среде; в ведущего передавать результаты, ограничения и диагностические срезы. Не подменять расчётный вход сводкой. При превышении лимита вывода дробить по полным путям/подпутям, не сокращать факты. Переиспользовать данные при неизменных ревизиях, не разносить по отдельным чтениям Drive каждую ветку. Выборка и журнал покрытия перестраиваются при изменениях/событиях. Путь привязан к ревизии; закрытые сведения не раскрывать игроку. Полнота разделения проверена восстановлением всех трёх блоков. Локальный тест: {"decoded_utf16":560331,"initial_index_utf16":20193,"full_plan_utf16":25797,"entries":186,"selected":28,"work":28,"review":20,"related_threads":26,"total_threads":33,"checks":97}. Размер индекса не равен суммарному объёму последующей работы и не доказательство ускорения хода.
```javascript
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
```
DEC-1.0 RC3 — OPS-2188-04-01-05. Рабочий обработчик обычных государственных решений, регламент DEC-1.0, source SHA-256/UTF-16LE d52ddda87272c7f80508cfef72d8c6687ab0c0b0112f543ab6f2b9f52dc4d1e0. Вход: четыре блока и пакет, selection, meta; createDEC10(codec), createDriveDEC10(tools,ids,codec). Предварительная подготовка, частичное утверждение, инкрементальная COND-2.0, двухфазная ревизионно защищённая запись, exact readback, восстановление publication_record. Эталон DEC-REG-1.0-010-011: ⟦audit-document-012⟧ Загружать ограды только целыми строками. Исторический тест 10595 листьев; отдельные реальные тестовые записи 8,705 с, восстановление 6,173 с. Не автоматизировать платежи, подписания, вступление законов в силу и неподтверждённые освобождения обязательств.
```javascript
/* DEC-1.0 RC3 — Aurora. Pure preparation and guarded publication; no game clock advancement.
   Depends on canonical decodeCond2, packCond2, roundSnapshotNumbers, wrapNumericJSON.
   No external calls except through the explicitly supplied publication adapter. */
function decSHA256(text){
  // SHA-256 of exact UTF-16LE code units, including surrogate pairs.
  const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  const h=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19],n=text.length*2,b=new Uint8Array(Math.ceil((n+9)/64)*64),v=new DataView(b.buffer);for(let i=0;i<text.length;i++)v.setUint16(i*2,text.charCodeAt(i),true);b[n]=128;v.setUint32(b.length-8,Math.floor(n*8/2**32));v.setUint32(b.length-4,(n*8)>>>0);const W=new Uint32Array(64),r=(x,n)=>(x>>>n)|(x<<(32-n));
  for(let off=0;off<b.length;off+=64){for(let i=0;i<16;i++)W[i]=v.getUint32(off+i*4);for(let i=16;i<64;i++){const a=W[i-15],z=W[i-2];W[i]=(W[i-16]+(r(a,7)^r(a,18)^(a>>>3))+W[i-7]+(r(z,17)^r(z,19)^(z>>>10)))>>>0}let [a,c,d,e,f,g,j,k]=h;for(let i=0;i<64;i++){const t1=(k+(r(f,6)^r(f,11)^r(f,25))+((f&g)^(~f&j))+K[i]+W[i])>>>0,t2=((r(a,2)^r(a,13)^r(a,22))+((a&c)^(a&d)^(c&d)))>>>0;k=j;j=g;g=f;f=(e+t1)>>>0;e=d;d=c;c=a;a=(t1+t2)>>>0}const z=[a,c,d,e,f,g,j,k];for(let i=0;i<8;i++)h[i]=(h[i]+z[i])>>>0}
  return h.map(x=>x.toString(16).padStart(8,'0')).join('');
}
function decHistoryEntry(record){return `${record.operation_id} | ${record.title} | ${record.date} | DEC-1.0 | ${JSON.stringify(record)}`}
function createDEC10(codec) {
  const eq = (a,b) => JSON.stringify(a) === JSON.stringify(b);
  const clone = x => JSON.parse(JSON.stringify(x));
  const own = (x,k) => Object.hasOwn(x,k);
  const fail = m => {throw new Error('DEC-1.0: '+m)};
  const assert = (c,m) => {if(!c)fail(m)};
  const key = k => typeof k==='string' && k.length>0 && !['__proto__','constructor','prototype'].includes(k);
  const id = s => key(s) && /^[a-zA-Z0-9_-]+$/.test(s);
  const str = s => typeof s==='string' && s.trim().length>0;
  const date = s => /^\d{4}-\d{2}-\d{2}$/.test(s??'') && !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  const money = n => typeof n==='number' && Number.isFinite(n) && n>=0;
  const close = (a,b) => Math.abs(a-b)<=1e-7;
  const uniq = xs => Array.isArray(xs)&&new Set(xs).size===xs.length;
  const obj = x => x!==null&&typeof x==='object'&&!Array.isArray(x);
  const types = new Set(['mandate','program_create','program_amend','program_close','foreign_mandate','law_proposal','agreement_negotiation','agenda_disposition','task_create','task_update','agenda_link','agenda_create','agenda_update','program_proposal_accept','historical_map_link']);
  const domains = new Set(['social_mobility_policy','state_enterprise_performance','financial_planning','transport','military','politics','foreign','programs']);
  function safeJSON(x){if(typeof x==='number')assert(Number.isFinite(x),'nonfinite number');else if(Array.isArray(x))x.forEach(safeJSON);else if(obj(x)){for(const [k,v] of Object.entries(x)){assert(key(k),'unsafe key');safeJSON(v)}}else assert(x===null||['string','boolean'].includes(typeof x),'non-JSON value')}
  function lookup(list,id,label){const a=list.filter(x=>x.id===id);assert(a.length===1,'missing/duplicate '+label+' '+id);return a[0]}
  function target(w,t){assert(obj(t)&&domains.has(t.domain),'domain');if(t.domain==='programs')return lookup(w.programs,t.id,'program');if(t.domain==='foreign'){assert(id(t.id)&&own(w.foreign,t.id),'foreign actor');return w.foreign[t.id]}assert(t.id===undefined,'unexpected selector');assert(obj(w[t.domain]),'target absent');return w[t.domain]}
  function totals(w){let approved=0,spent=0;assert(uniq(w.programs.map(p=>p.id)),'duplicate program');for(const p of w.programs){assert(money(p.approved)&&money(p.spent)&&p.spent<=p.approved+1e-7,'invalid program balance '+p.id);approved+=p.approved;spent+=p.spent}return {approved,spent,remaining:approved-spent,free:w.finance.treasury-w.finance.protected_reserve-(approved-spent)}}
  function componentCheck(p){if(!p.components)return;assert(Array.isArray(p.components)&&p.components.length>0,'components');let a=0,s=0;for(const c of p.components){assert(money(c.approved)&&money(c.spent)&&c.spent<=c.approved+1e-7,'component balance');a+=c.approved;s+=c.spent}assert(close(a,p.approved)&&close(s,p.spent),'component totals')}
  function packIncremental(oldPacked,before,after){
    const dictionary=clone(oldPacked[3]);assert(dictionary.format==='COND-2.0','storage format');
    const refs=new Map(dictionary.s.map((s,i)=>[s,i]));
    const raw=x=>{if(typeof x==='string')return refs.has(x)?'~'+refs.get(x).toString(36):x.startsWith('~')?'~'+x:x;if(Array.isArray(x))return x.map(raw);if(obj(x)){assert(!['$r','$p','$t'].some(k=>own(x,k)),'reserved structure');return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,raw(v)]))}return x};
    function patch(p,a,b){if(eq(a,b))return clone(p);if(obj(p)&&obj(a)&&obj(b)&&!['$r','$p','$t','$derived'].some(k=>own(p,k)))return Object.fromEntries(Object.entries(b).map(([k,v])=>[k,own(a,k)&&own(p,k)?patch(p[k],a[k],v):raw(v)]));if(Array.isArray(p)&&Array.isArray(a)&&Array.isArray(b))return b.map((v,i)=>i<a.length&&i<p.length?patch(p[i],a[i],v):raw(v));if(obj(p)&&own(p,'$t')&&Array.isArray(a)&&Array.isArray(b)){const [keys,rows]=p.$t;if(b.every(r=>obj(r)&&eq(Object.keys(r),keys)))return {$t:[keys,b.map((r,i)=>keys.map((k,j)=>i<a.length&&i<rows.length?patch(rows[i][j],a[i][k],r[k]):raw(r[k])))]};return b.map((r,i)=>i<a.length&&i<rows.length?Object.fromEntries(Object.entries(r).map(([k,v])=>[k,keys.includes(k)?patch(rows[i][keys.indexOf(k)],a[i][k],v):raw(v)])):raw(r))}return raw(b)}
    const packed=after.map((v,i)=>patch(oldPacked[i],before[i],v));
    const usedS=new Set(),usedV=new Set(),active=new Set();
    function visit(x){if(typeof x==='string'&&/^~[0-9a-z]+$/.test(x)){const i=parseInt(x.slice(1),36);assert(i<dictionary.s.length,'string ref');usedS.add(i);return}if(Array.isArray(x)){x.forEach(visit);return}if(!obj(x))return;if(own(x,'$r')){const i=x.$r;assert(Number.isInteger(i)&&i>=0&&i<dictionary.v.length&&!active.has(i),'value ref');if(!usedV.has(i)){usedV.add(i);active.add(i);visit(dictionary.v[i]);active.delete(i)}return}if(own(x,'$t')){visit(x.$t[1]);return}Object.values(x).forEach(visit)}
    packed.forEach(visit);const sm=new Map(),vm=new Map();const ss=dictionary.s.filter((_,i)=>{if(!usedS.has(i))return false;sm.set(i,sm.size);return true});const vv=dictionary.v.filter((_,i)=>{if(!usedV.has(i))return false;vm.set(i,vm.size);return true});
    function remap(x){if(typeof x==='string'&&/^~[0-9a-z]+$/.test(x))return '~'+sm.get(parseInt(x.slice(1),36)).toString(36);if(Array.isArray(x))return x.map(remap);if(!obj(x))return x;if(own(x,'$r'))return {$r:vm.get(x.$r)};if(own(x,'$t'))return {$t:[x.$t[0],remap(x.$t[1])]};return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,remap(v)]))}
    const out=[...packed.map(remap),{format:dictionary.format,s:ss,v:vv.map(remap)}];assert(eq(codec.decodeCond2(out),after),'incremental roundtrip');return out;
  }
  function prepare(oldPacked,pkg,selection,meta){
    safeJSON(pkg);safeJSON(selection);safeJSON(meta);assert(pkg.version==='DEC-1.0'&&obj(meta)&&str(meta.stateRevision)&&str(meta.rulesRevision)&&str(meta.moduleRevision)&&str(meta.historyRevision),'version/revisions');assert(pkg.baseRevision===meta.stateRevision,'stale proposal revision');
    assert(pkg.authority==='chairman'&&str(pkg.title)&&str(pkg.chairmanQuote)&&date(pkg.date)&&/^DEC-\d{4}-\d{3}$/.test(pkg.id),'identity/mandate');assert(pkg.id.slice(4,8)===pkg.date.slice(0,4),'year mismatch');assert(pkg.payments===0,'payments require separate reconciled ledger');assert(Array.isArray(pkg.points)&&pkg.points.length>0&&pkg.points.every(p=>typeof p.id==='string'&&p.id.length>0||Number.isSafeInteger(p.id)&&p.id>0)&&uniq(pkg.points.map(p=>p.id)),'point IDs');assert(uniq(selection.approved)&&uniq(selection.notApproved)&&selection.approved.every(i=>!selection.notApproved.includes(i)),'selection overlap');const all=[...selection.approved,...selection.notApproved];assert(all.length===pkg.points.length&&pkg.points.every(p=>all.includes(p.id)),'incomplete selection');
    const before=codec.decodeCond2(oldPacked),after=clone(before),[w,a,c]=after;assert(w.date===pkg.date&&w.time_paused===true,'date/clock');assert(w.last_decision?.operation_id!==pkg.id,'already applied; reconcile');const prior=w.last_decision?.number;if(prior&&prior.slice(0,4)===pkg.date.slice(0,4))assert(Number(pkg.id.slice(-3))===Number(prior.slice(-3))+1,'decision sequence');else assert(pkg.id.endsWith('-001'),'first annual sequence');assert(!meta.historyHasID,'already in history; reconcile');
    const ref=pkg.date+'-decision-'+pkg.id.slice(-3),oldTotals=totals(w),checks=[];function check(n,v){assert(v,n);checks.push(n)}
    check('opening commitments',close(oldTotals.remaining,w.finance.remaining_commitments));check('opening free',close(oldTotals.free,w.finance.free_cash));
    const reg=a.execution_registry,programs=new Set(),threads=new Set(),newTasks=[],updatedTasks=[],effects=[],seen=new Set(),createdMandates=new Map(),createdAgendaLinks=new Set();let budget=0;
    function thread(i){return lookup(a.threads,i,'thread')}
    function expect(o,k,x){assert(own(o,k)===x.present,'presence conflict '+k);if(x.present)assert(eq(o[k],x.value),'expected value conflict '+k)}
    function mandate(action,point){const t=target(w,action.target),k=action.field;assert(key(k)&&/(mandate|proposal|authorization)(_[a-zA-Z0-9_]+)?$/.test(k),'mandate field');const v=clone(action.record);assert(obj(v)&&str(v.conditions),'mandate conditions');for(const [name,value] of [['decision_ref',ref],['operation_id',pkg.id],['approved_at',pkg.date]]){assert(!own(v,name)||v[name]===value,'mandate provenance');v[name]=value}delete v.approved_points;delete v.not_approved_points;delete v.points;const identity=JSON.stringify([action.target.domain,action.target.id??null,k]);if(createdMandates.has(identity)){assert(eq(createdMandates.get(identity),v),'inconsistent shared mandate');assert(!t[k].approved_points.includes(point.id),'duplicate mandate point');t[k].approved_points.push(point.id);t[k].points[point.id]=point.text}else{assert(!own(t,k),'mandate exists');createdMandates.set(identity,v);t[k]={...v,approved_points:[point.id],not_approved_points:clone(selection.notApproved),points:{[point.id]:point.text}}}if(action.target.domain==='programs')programs.add(action.target.id)}
    for(const p of pkg.points){assert(str(p.text)&&Array.isArray(p.actions),'point shape');if(!selection.approved.includes(p.id))continue;for(const x of p.actions){assert(obj(x)&&id(x.actionId)&&!seen.has(x.actionId)&&types.has(x.type),'unsupported/duplicate action');seen.add(x.actionId);switch(x.type){
      case 'mandate': mandate(x,p);break;
      case 'foreign_mandate': case 'agreement_negotiation': assert(x.target.domain==='foreign'||x.target.domain==='programs','foreign domain');assert(['negotiation_only','proposal_only','authorization_conditional'].includes(x.record.status),'not a signed agreement');mandate(x,p);break;
      case 'law_proposal': assert(x.target.domain==='politics'&&x.record.status==='draft_not_enacted','law must be draft');mandate(x,p);break;
      case 'program_create': {const v=clone(x.program);assert(id(v.id)&&!w.programs.some(q=>q.id===v.id)&&money(v.approved)&&v.spent===0&&str(v.name)&&/^approved(?:_|$)/.test(v.status)&&v.decision_ref===ref&&v.approved_at===pkg.date&&obj(v.mandate)&&str(v.mandate.conditions)&&v.mandate.decision_ref===ref&&v.mandate.operation_id===pkg.id&&v.mandate.approved_at===pkg.date,'new program');componentCheck(v);w.programs.push(v);programs.add(v.id);budget+=v.approved;break}
      case 'program_amend': {const v=lookup(w.programs,x.id,'program');assert(eq(v.approved,x.expectedApproved)&&money(x.approved)&&x.approved>=v.spent&&str(x.reason),'program amendment');assert(x.approved>=v.approved,'release requires close/reconciled operation');if(v.components){assert(Array.isArray(x.components)&&x.components.length===v.components.length,'component schedule');for(let i=0;i<v.components.length;i++){const q=v.components[i],n=x.components[i];assert(q.name===n.name&&eq(q.spent,n.spent)&&Object.keys(q).every(k=>k==='approved'||eq(q[k],n[k])),'component identity/spent')};v.components=clone(x.components)}budget+=x.approved-v.approved;v.approved=x.approved;componentCheck(v);programs.add(v.id);break}
      case 'program_close': {const v=lookup(w.programs,x.id,'program');assert(v.status===x.expectedStatus&&close(v.approved,v.spent)&&x.evidence?.unsettledObligations===0&&str(x.evidence?.source)&&x.evidence?.assetsAndRightsPreserved===true,'closure requires reconciled evidence; unused funds not auto-released');assert(!own(v,'closure_mandate'),'already closed');v.status='closed';v.closure_mandate={decision_ref:ref,operation_id:pkg.id,approved_at:pkg.date,evidence:clone(x.evidence)};programs.add(v.id);break}
      case 'program_proposal_accept': {assert(key(x.field)&&x.field.endsWith('_proposal'),'proposal field');const q=w.financial_planning[x.field];assert(obj(q)&&q.no_approval===true&&q.status==='proposal_only'&&eq(q.status,x.expectedStatus),'proposal state');assert(Number.isSafeInteger(x.optionIndex)&&x.optionIndex>=0&&x.optionIndex<q.options.length,'proposal option');const v=lookup(w.programs,x.programId,'program');const opt=q.options[x.optionIndex];assert(v.decision_ref===ref&&close(v.approved,opt.additional_million)&&str(x.approvedStatus)&&/^approved_/.test(x.approvedStatus),'proposal program/limit');if(opt.allocations){assert(v.components&&Object.keys(opt.allocations).length===v.components.length&&v.components.every(c=>own(opt.allocations,c.id)&&close(c.approved,opt.allocations[c.id])),'proposal allocations')}q.status=x.approvedStatus;q.no_approval=false;q.approved_decision_ref=ref;q.selected_program_id=v.id;programs.add(v.id);break}
      case 'agenda_update': {const t=thread(x.id);assert(obj(x.expected)&&obj(x.changes),'agenda patch');for(const [k,val] of Object.entries(x.changes)){assert(['name','due','next','conditions','current_mandate_ref','council','program'].includes(k)&&own(x.expected,k),'agenda field');expect(t,k,x.expected[k]);if(k==='due')assert(date(val)&&val>=pkg.date,'agenda due');if(k==='program')lookup(w.programs,val,'program');if(k==='council')assert(val.decision_ref===ref&&val.decision_at===pkg.date&&str(val.effect),'agenda council provenance');if(k==='current_mandate_ref')assert(val.decision_ref===ref&&str(val.field)&&lookup(w.programs,val.program_id,'program')[val.field]?.decision_ref===ref,'agenda program mandate reference');t[k]=clone(val)}if(!t.refs.includes(ref))t.refs.push(ref);threads.add(t.id);break}
      case 'historical_map_link': {assert(obj(reg.historical_map)&&Array.isArray(x.tasks)&&x.tasks.length>0&&x.tasks.every(i=>own(reg.tasks,i)||own(reg.completed_milestones??{},i)),'historical map tasks');const number=pkg.id.slice(4);assert(!own(reg.historical_map,number),'historical map exists');reg.historical_map[number]=clone(x.tasks);break}
      case 'agenda_create': {const v=clone(x.thread);assert(id(v.id)&&!a.threads.some(t=>t.id===v.id)&&str(v.kind)&&str(v.status)&&Array.isArray(v.refs)&&v.refs.includes(ref),'new agenda');a.threads.push(v);threads.add(v.id);break}
      case 'agenda_link': {const t=thread(x.id);assert(Array.isArray(t.refs),'thread refs');if(!t.refs.includes(ref))t.refs.push(ref);assert(key(x.field)&&x.field.includes('_ref')&&str(x.path),'agenda ref');const path=x.path.split('.');assert(path.length>=2&&domains.has(path[0])&&path.every(key),'agenda ref path');let linked=w;for(const k of path){assert(obj(linked)&&own(linked,k),'unresolved agenda reference');linked=linked[k]}assert(linked.decision_ref===ref,'agenda ref decision');const ids=(x.points??[p.id]).filter(i=>selection.approved.includes(i)),lk=JSON.stringify([t.id,x.field]);assert(ids.length>0,'empty agenda points');if(createdAgendaLinks.has(lk)){assert(t[x.field].path===x.path,'agenda link conflict');t[x.field].points=[...new Set([...t[x.field].points,...ids])]}else{assert(!own(t,x.field),'agenda ref exists');createdAgendaLinks.add(lk);t[x.field]={path:x.path,decision_ref:ref,points:ids}}if(x.due!==undefined){assert(date(x.due)&&x.due>=pkg.date,'agenda due');t.due=x.due}if(x.appendNext!==undefined){assert(str(x.appendNext)&&str(t.next),'agenda next append');t.next+=x.appendNext}threads.add(t.id);break}
      case 'agenda_disposition': {const t=thread(x.id);assert(t.status===x.expectedStatus&&['deferred','monitoring','open'].includes(x.status)&&str(x.conditions),'agenda disposition');assert(x.status!=='deferred'||!Object.values(reg.tasks).some(q=>q.threads.includes(t.id)&&q.status==='active'),'cannot defer active task automatically');t.status=x.status;t.decision_disposition={decision_ref:ref,conditions:x.conditions};if(!t.refs.includes(ref))t.refs.push(ref);threads.add(t.id);break}
      case 'task_create': {assert(id(x.id)&&!own(reg.tasks,x.id),'duplicate task');const v=clone(x.task);assert(v.status==='active'||v.status==='waiting','task status');assert(v.result_status==='pending'&&Array.isArray(v.source_decisions)&&v.source_decisions.includes(pkg.id.slice(4)),'task provenance');reg.tasks[x.id]=v;newTasks.push(x.id);v.threads.forEach(i=>threads.add(i));break}
      case 'task_update': {assert(own(reg.tasks,x.id),'missing task');const v=reg.tasks[x.id];assert(obj(x.changes)&&obj(x.expected),'task patch');for(const [k,val] of Object.entries(x.changes)){assert(['output','next_work_at','next_review_at','deadline','wake_on','depends_on','points','source_decisions'].includes(k)&&own(x.expected,k),'task field');expect(v,k,x.expected[k]);if(['points','source_decisions'].includes(k))assert(Array.isArray(val)&&v[k].every(i=>val.includes(i)),'cannot lose prior sources');v[k]=clone(val)}updatedTasks.push(x.id);v.threads.forEach(i=>threads.add(i));break}
    }effects.push({point:p.id,type:x.type,actionId:x.actionId,action:clone(x)})}}
    for(const d of selection.dispositions??[]){assert(selection.notApproved.includes(d.point)&&d.status==='deferred'&&str(d.conditions),'explicit deferred disposition');const t=thread(d.id);assert(t.status===d.expectedStatus&&!Object.values(reg.tasks).some(q=>q.threads.includes(t.id)&&q.status==='active'),'cannot defer active work');t.status='deferred';t.decision_disposition={decision_ref:ref,conditions:d.conditions};if(!t.refs.includes(ref))t.refs.push(ref);threads.add(t.id);effects.push({point:d.point,type:'explicit_defer',action:clone(d)})}assert(effects.length>0||selection.approved.length===0,'approved point without effects');for(const p of pkg.points.filter(p=>selection.approved.includes(p.id)))assert(p.actions.length>0,'approved point without action');
    check('budget selected',money(selection.additionalBudget)&&close(budget,selection.additionalBudget));const t=totals(w);check('spent unchanged',close(t.spent,oldTotals.spent));check('reserve respected',t.free>=-1e-7);if(budget!==0){w.finance.remaining_commitments=before[0].finance.remaining_commitments+budget;w.finance.free_cash=before[0].finance.free_cash-budget}check('closing commitments',close(t.remaining,w.finance.remaining_commitments));check('closing free',close(t.free,w.finance.free_cash));
    check('unique threads',uniq(a.threads.map(q=>q.id)));for(const t of a.threads){for(const v of Object.values(t)){if(obj(v)&&v.decision_ref===ref&&str(v.path)&&Array.isArray(v.points)){let q=w;for(const k of v.path.split('.')){assert(obj(q)&&own(q,k),'unresolved mandate path');q=q[k]}assert(v.points.every(i=>q.approved_points?.includes(i)),'agenda link point not in mandate')}}}for(const [i,q] of Object.entries(reg.tasks)){assert(uniq(q.threads)&&q.threads.every(j=>a.threads.some(z=>z.id===j)),'task thread '+i);if(newTasks.includes(i)||updatedTasks.includes(i)){assert(str(q.owner)&&str(q.output)&&Array.isArray(q.points)&&Array.isArray(q.source_decisions)&&Array.isArray(q.wake_on)&&uniq(q.depends_on),'task schema '+i);const current=q.points.filter(x=>typeof x==='string'&&x.startsWith(pkg.id.slice(4)+':'));assert(current.every(x=>selection.approved.some(p=>x===pkg.id.slice(4)+':'+p)),'task contains unapproved point');if(newTasks.includes(i))assert(current.length>0,'new task lacks approved point');for(const k of ['next_work_at','next_review_at','deadline'])assert(q[k]===null||date(q[k]),'task date '+i);assert(q.depends_on.every(j=>own(reg.tasks,j)||own(reg.completed_milestones??{},j)||Array.isArray(reg.completed_milestones)&&reg.completed_milestones.some(z=>z===j||z.id===j)),'dependency '+i)}}
    const active=new Set(),done=new Set();function walk(i){if(done.has(i)||!own(reg.tasks,i))return;assert(!active.has(i),'dependency cycle');active.add(i);for(const j of reg.tasks[i].depends_on??[])walk(j);active.delete(i);done.add(i)}Object.keys(reg.tasks).forEach(walk);
    check('prior task results',eq(reg.results,before[1].execution_registry.results));check('closed registry',eq(c,before[2]));for(const k of ['date','time_paused','last_operation_id','last_completed_quarter','current_economic_state','indicators','intelligence','outer_objects'])check('unchanged '+k,eq(w[k],before[0][k]));for(const k of Object.keys(w.finance))if(!['remaining_commitments','free_cash'].includes(k))check('finance '+k,eq(w.finance[k],before[0].finance[k]));
    assert(pkg.reviewDue===null||date(pkg.reviewDue)&&pkg.reviewDue>=pkg.date,'review date');w.last_decision={id:ref,number:pkg.id.slice(4),date:pkg.date,operation_id:pkg.id,approved_points:clone(selection.approved),not_approved_points:clone(selection.notApproved),programs:[...programs],agenda_ids:[...threads],additional_budget_million:budget,payments_million:0,review_due:pkg.reviewDue};
    const record={operation_id:pkg.id,decision_ref:ref,title:pkg.title,date:pkg.date,authority:pkg.authority,chairman_quote:pkg.chairmanQuote,approved:pkg.points.filter(p=>selection.approved.includes(p.id)).map(p=>({id:p.id,text:p.text})),not_approved:pkg.points.filter(p=>selection.notApproved.includes(p.id)).map(p=>({id:p.id,text:p.text})),effects,review_due:pkg.reviewDue,additional_budget_million:budget,payments_million:0,programs:[...programs],agenda_ids:[...threads],newTasks,updatedTasks,base:clone(meta)};
    record.state_digest={algorithm:'SHA-256/UTF-16LE',value:decSHA256(JSON.stringify(after))};w.last_decision.publication_record=clone(record);
    const normalized=codec.roundSnapshotNumbers([...after,{}]);check('numeric exact',eq(normalized.blocks.slice(0,3),after));let packed;let mode='incremental',packingReason=null;try{packed=packIncremental(oldPacked,before,after)}catch(e){mode='full_fallback';packingReason=String(e);packed=codec.packCond2(after,oldPacked[3].s)}const prevSize=JSON.stringify(oldPacked).length,incSize=JSON.stringify(packed).length;if(mode==='incremental'&&incSize-prevSize>Math.max(4096,prevSize*0.05)){const compact=codec.packCond2(after,oldPacked[3].s);if(JSON.stringify(compact).length<incSize){packed=compact;mode='full_threshold';packingReason='growth exceeds max(4096 UTF-16, 5% of preceding packed snapshot)'}}check('exact decoded equality',eq(codec.decodeCond2(packed),after));const strings=packed.map(codec.wrapNumericJSON);check('serialized equality',eq(codec.decodeCond2(strings.map(JSON.parse)),after));
    return {after,packed,strings,record,checks,mode,packingReason,changedBlocks:packed.map((x,i)=>eq(x,oldPacked[i])?null:i).filter(i=>i!==null)};
  }
  // Adapter must read exact state & history, use conditional revisions and verify complete text.
  // No retry of a write with an uncertain response. Re-enter with the SAME prepared operation.
  async function publish(prepared,adapter){
    const r=prepared.record,op=r.operation_id,base=r.base;let status=adapter.takeFreshInspection?.(op,base)??await adapter.inspect(op);
    if(status.historyHasID&&!status.stateHasID)fail('history-only partial publication; reconcile manually');
    if(status.stateHasID){assert(await adapter.verifyState(prepared),'state contains ID but does not equal prepared result');if(status.historyHasID){assert(await adapter.verifyHistory(r),'history mismatch');return {status:'already_verified'}}}
    else{assert(status.stateRevision===base.stateRevision&&status.rulesRevision===base.rulesRevision&&status.moduleRevision===base.moduleRevision&&status.historyRevision===base.historyRevision,'revision conflict');await adapter.writeState(prepared,base.stateRevision);assert(await adapter.verifyState(prepared),'state readback mismatch')}
    status=await adapter.inspect(op);assert(status.stateHasID&&!status.historyHasID&&status.historyRevision===base.historyRevision&&status.rulesRevision===base.rulesRevision&&status.moduleRevision===base.moduleRevision,'changed during publication; reconcile');await adapter.appendHistory(r,base.historyRevision);assert(await adapter.verifyHistory(r),'history readback mismatch');return {status:'verified'};
  }
  async function recover(packed,adapter){const after=codec.decodeCond2(packed),w=after[0],record=w.last_decision?.publication_record;assert(obj(record)&&record.operation_id===w.last_decision.operation_id&&record.state_digest?.algorithm==='SHA-256/UTF-16LE','missing recovery envelope');const clean=clone(after);delete clean[0].last_decision.publication_record;assert(decSHA256(JSON.stringify(clean))===record.state_digest.value,'recovery digest mismatch');const t=totals(w);assert(close(t.remaining,w.finance.remaining_commitments)&&close(t.free,w.finance.free_cash),'recovery finance');let status=await adapter.inspect(record.operation_id);assert(status.stateHasID&&await adapter.verifyState({after,record}),'recovery state readback');if(status.historyHasID){assert(await adapter.verifyHistory(record),'recovery history mismatch');return {status:'already_verified'}}status=await adapter.inspect(record.operation_id);assert(status.stateHasID&&!status.historyHasID&&status.historyRevision===record.base.historyRevision&&status.rulesRevision===record.base.rulesRevision&&status.moduleRevision===record.base.moduleRevision,'recovery revision conflict; reconcile manually');await adapter.appendHistory(record,record.base.historyRevision);assert(await adapter.verifyHistory(record),'recovery history readback');return {status:'recovered'};}
  return {prepare,packIncremental,publish,recover};
}
if(typeof module!=='undefined')module.exports={createDEC10,decSHA256,decHistoryEntry};
/* Google Docs adapter for the canonical four-block text document. It uses the
   current connector action shapes. The caller supplies tools and document IDs.
   Adapter tests are isolated; live integration must pass before activation. */
function createDriveDEC10(tools,ids,codec){
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),assert=(c,m)=>{if(!c)throw Error('DEC-Drive: '+m)};
 let cached=null,fresh=null;const metrics={reads:0,fullStateReads:0,revisionReads:0,historyLookups:0,writes:0,checks:0};
 async function invoke(name,args){const r=await tools[name](args);assert(r?.result,'invalid response '+name);return r.result}
 async function fullState(){metrics.reads++;metrics.fullStateReads++;const d=await invoke('mcp__Google_Drive__get_document_text',{document_id:ids.state});const ps=d.paragraphs;assert(Array.isArray(ps)&&ps.length>0,'empty state');const text=ps.map(p=>p.text).join('\n'),tab=ps[0].tabId;assert(ps.every(p=>p.tabId===tab&&p.endIndex-p.startIndex===p.text.length),'mixed tabs or index width');assert(ps.every((p,i)=>i===0?p.startIndex===1:p.startIndex===ps[i-1].endIndex+1),'paragraph index mismatch');const matches=[...text.matchAll(/```json\s*([\s\S]*?)```/g)];assert(matches.length===4,'four blocks');const packed=matches.map(m=>JSON.parse(m[1]));const decoded=codec.decodeCond2(packed);cached={revision:d.revisionId,text,tab,packed,decoded,matches};return cached}
 async function rev(document_id){metrics.reads++;metrics.revisionReads++;const d=await invoke('mcp__Google_Drive__get_document',{document_id,fields:'documentId,revisionId'});assert(d.revisionId,'missing revision');return d.revisionId}
 async function history(text_to_find){metrics.reads++;metrics.historyLookups++;const d=await invoke('mcp__Google_Drive__find_document_text_range',{document_id:ids.history,text_to_find});assert(d.revisionId,'history revision');return {revision:d.revisionId,match:d.resolvedRange??null}}
 async function load(op,previousOp){const [state,rulesRevision,moduleRevision,h,prior]=await Promise.all([fullState(),rev(ids.rules),rev(ids.module),history(op+' |'),previousOp?history(previousOp+' |'):Promise.resolve(null)]);const previous=state.decoded[0].last_decision,prev=previous?.operation_id;if(prev){assert(previousOp===prev,'previous operation must be supplied');assert(prior?.match&&prior.revision===h.revision,'previous operation not confirmed in history');if(previous.publication_record){const verified=await history(entry(previous.publication_record));assert(verified.match?.matchedText===entry(previous.publication_record)&&verified.revision===h.revision,'previous exact publication not verified')}}const meta={stateRevision:state.revision,rulesRevision,moduleRevision,historyRevision:h.revision,historyHasID:!!h.match};fresh={op,meta,status:{...meta,stateHasID:prev===op}};return {packed:state.packed,meta}}
 function takeFreshInspection(op,base){const f=fresh;fresh=null;return f&&f.op===op&&eq(f.meta,base)?f.status:null}
 function render(prepared,state){const [w,a]=prepared.after,f=w.finance;const old=state.text;let out=old;const replacements=[];function add(start,end,value){assert(start>=0&&end>=start&&end<=old.length,'range');let a=old.slice(start,end),b=value;if(a===b)return;let pre=0,suf=0;while(pre<a.length&&pre<b.length&&a[pre]===b[pre])pre++;while(suf<a.length-pre&&suf<b.length-pre&&a[a.length-1-suf]===b[b.length-1-suf])suf++;const high=x=>x>=0xD800&&x<=0xDBFF,low=x=>x>=0xDC00&&x<=0xDFFF;if(pre&&high(a.charCodeAt(pre-1))&&low(a.charCodeAt(pre)))pre--;if(suf&&low(a.charCodeAt(a.length-suf))&&high(a.charCodeAt(a.length-suf-1)))suf--;replacements.push({start:start+pre,end:end-suf,value:b.slice(pre,b.length-suf)})}
 const head=/Последнее решение: [^\n]+? \(DEC-\d{4}-\d{3}\)\./g;const hm=[...old.matchAll(head)];assert(hm.length===1,'decision header');add(hm[0].index,hm[0].index+hm[0][0].length,`Последнее решение: ${w.last_decision.number} (${w.last_decision.operation_id}).`);
 const fm=[...old.matchAll(/^Актуальные финансы \(млн\):[^\n]+$/gm)];assert(fm.length===1,'finance header');const total=w.programs.reduce((n,p)=>n+p.approved,0),spent=w.programs.reduce((n,p)=>n+p.spent,0);const n=x=>String(Number(x.toFixed(3)));const financial=`Актуальные финансы (млн): казна ${n(f.treasury)}, утверждённый портфель ${n(total)}, оплачено ${n(spent)}, остаток обязательств ${n(f.remaining_commitments)}; защищённый резерв ${n(f.protected_reserve)}, свободно ${n(f.free_cash)}; долг ${n(f.public_debt)}. ${w.programs.length} программ, ${a.threads.length} записи повестки.`;add(fm[0].index,fm[0].index+fm[0][0].length,financial);
 for(const i of prepared.changedBlocks){const m=state.matches[i],oldContent=m[1];const start=m.index+m[0].indexOf(oldContent);add(start,start+oldContent.length,prepared.strings[i]+'\n')}
 replacements.sort((a,b)=>b.start-a.start);for(const r of replacements)out=out.slice(0,r.start)+r.value+out.slice(r.end);const parsed=[...out.matchAll(/```json\s*([\s\S]*?)```/g)].map(m=>JSON.parse(m[1]));assert(eq(codec.decodeCond2(parsed),prepared.after),'render roundtrip');return {text:out,requests:replacements.flatMap(r=>[...(r.end>r.start?[{deleteContentRange:{range:{startIndex:r.start+1,endIndex:r.end+1,tabId:state.tab}}}]:[]),...(r.value?[{insertText:{location:{index:r.start+1,tabId:state.tab},text:r.value}}]:[])]),patchCount:replacements.length,utf16:out.length,insertedUtf16:replacements.reduce((n,r)=>n+r.value.length,0),deletedUtf16:replacements.reduce((n,r)=>n+r.end-r.start,0)} }
 let expectedText=null,historyEntry=null;
 const entry=decHistoryEntry;
 async function inspect(op){const [stateRevision,rulesRevision,moduleRevision,h]=await Promise.all([rev(ids.state),rev(ids.rules),rev(ids.module),history(op+' |')]);if(!cached||cached.revision!==stateRevision)await fullState();assert(cached.revision===stateRevision,'concurrent state change');return {stateRevision,rulesRevision,moduleRevision,historyRevision:h.revision,stateHasID:cached.decoded[0].last_decision?.operation_id===op,historyHasID:!!h.match}}
 async function writeState(prepared,requiredRevisionId){assert(cached?.revision===requiredRevisionId,'state cache stale');const p=render(prepared,cached);assert(p.requests.length>0,'empty write');expectedText=p.text;metrics.patchCount=p.patchCount;metrics.insertedUtf16=p.insertedUtf16;metrics.deletedUtf16=p.deletedUtf16;metrics.writes++;const r=await invoke('mcp__Google_Drive__batch_update_document',{document_id:ids.state,write_control:{requiredRevisionId},requests:p.requests});assert(r.documentId===ids.state,'state write result')}
 async function verifyState(prepared){const s=await fullState();metrics.checks++;return eq(s.decoded,prepared.after)&&(expectedText===null||s.text===expectedText)&&s.decoded[0].last_decision.operation_id===prepared.record.operation_id}
 async function appendHistory(record,requiredRevisionId){historyEntry=entry(record);metrics.writes++;const r=await invoke('mcp__Google_Drive__batch_update_document',{document_id:ids.history,write_control:{requiredRevisionId},requests:[{insertText:{endOfSegmentLocation:ids.historyTabId?{tabId:ids.historyTabId}:{},text:'\n'+historyEntry}}]});assert(r.documentId===ids.history,'history write result')}
 async function verifyHistory(record){const e=historyEntry??entry(record),h=await history(e);metrics.checks++;return h.match?.matchedText===e}
 return {load,takeFreshInspection,inspect,writeState,verifyState,appendHistory,verifyHistory,render,metrics};
}
if(typeof module!=='undefined')module.exports.createDriveDEC10=createDriveDEC10;
```
GUARD-1.0 RC1 — OPS-2188-04-01-06. SCHEMA/INV starter, explicit dependency index, CTX-MANIFEST, LINEAGE/write-set wrapper for DEC. Validator-only on current canonical state, shadow comparison for actual decisions; no expansion of authorization. Source SHA-256/UTF-16LE 3c35e12b0a462dba8a4739ea72d626f59742e53764a3a3e8109b5d2d6d490426. Entry createGuard10(codec,createDEC10(codec),decSHA256). Regression: actual canonical state, 17 malformed cases, 48 generated overspend inputs, stable-ID reorder, same DEC output, partial approval, recovery of extended envelope and duplicate avoidance. Not complete JSON Schema or coverage of all domains; no algorithm/mechanics change.
```javascript
function createGuard10(codec,dec,sha) {
  // SCHEMA-1.0/INV-1.0 starter: explicit compatible subset, not a complete JSON Schema engine.
  const own=(x,k)=>Object.hasOwn(x,k),obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x),str=x=>typeof x==="string"&&x.length>0,finite=x=>typeof x==="number"&&Number.isFinite(x),nn=x=>finite(x)&&x>=0,int=x=>Number.isSafeInteger(x)&&x>=0,strings=x=>Array.isArray(x)&&x.every(str),dt=x=>str(x)&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!isNaN(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x,nullableDate=x=>x===null||dt(x),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),cp=x=>JSON.parse(JSON.stringify(x)),sum=x=>x.reduce((a,b)=>a+b,0),near=(a,b)=>finite(a)&&finite(b)&&Math.abs(a-b)<=1e-6+1e-12*Math.max(Math.abs(a),Math.abs(b)),uniq=x=>new Set(x).size===x.length,hash=x=>sha(JSON.stringify(x));
  const schema={
    Program:{id:str,name:str,approved:nn,spent:nn,status:str},
    ExecutionTask:{owner:str,output:str,threads:strings,points:strings,status:str,next_work_at:nullableDate,next_review_at:nullableDate,deadline:nullableDate,first_report_due:nullableDate,wake_on:strings,depends_on:strings,result_status:str,source_decisions:strings},
    Agenda:{id:str,kind:str,status:str,next:str,conditions:str,refs:strings},
    Finance:{treasury:finite,protected_reserve:nn,public_debt:nn,remaining_commitments:nn,free_cash:finite},
    Account:{id:str,population:int,E:int,U:int,N:int,hours_used:nn,hours_limit:nn,inventory_quantity:x=>Array.isArray(x)&&x.every(nn)},
    Decision:{operation_id:str,date:dt,approved_points:Array.isArray,not_approved_points:Array.isArray,additional_budget_million:nn,payments_million:nn}
  };
  function validate(d){
    const errors=[],counts={schema:0,invariant:0,reference:0};
    function test(group,id,ok){counts[group]++;if(!ok)errors.push({group,id});}
    function shape(type,x,id){test("schema",id+" object",obj(x));if(!obj(x))return false;for(const [k,p] of Object.entries(schema[type]))test("schema",id+"."+k,own(x,k)&&p(x[k]));return true;}
    if(!Array.isArray(d)||d.length!==3||!obj(d[0])||!obj(d[1])||!obj(d[2]))return {ok:false,errors:[{group:"schema",id:"decoded blocks"}],counts};
    const [w,a,c]=d,r=a.execution_registry;
    test("schema","date",dt(w.date));test("schema","time_paused",typeof w.time_paused==="boolean");test("schema","programs",Array.isArray(w.programs));test("schema","threads",Array.isArray(a.threads));test("schema","registry",obj(r)&&obj(r.tasks)&&obj(r.completed_milestones));test("schema","accounts",Array.isArray(w.current_economic_state?.accounts));
    if(!Array.isArray(w.programs)||!Array.isArray(a.threads)||!obj(r?.tasks)||!obj(r?.completed_milestones)||!Array.isArray(w.current_economic_state?.accounts))return {ok:false,errors,counts};
    const p=w.programs,t=a.threads,accounts=w.current_economic_state.accounts,ps=new Set(p.map(x=>x?.id)),ts=new Set(t.map(x=>x?.id)),tids=Object.keys(r.tasks);
    test("invariant","unique program IDs",ps.size===p.length);test("invariant","unique agenda IDs",ts.size===t.length);test("invariant","unique accounts",uniq(accounts.map(x=>x?.id)));
    for(const q of p){if(!shape("Program",q,"program:"+q?.id))continue;test("invariant","program spending:"+q.id,nn(q.spent)&&nn(q.approved)&&q.spent<=q.approved+1e-6);if(own(q,"components")){const valid=Array.isArray(q.components)&&q.components.every(x=>obj(x)&&nn(x.approved)&&nn(x.spent)&&x.spent<=x.approved+1e-6);test("schema","components:"+q.id,valid);if(valid){test("invariant","component approved:"+q.id,near(sum(q.components.map(x=>x.approved)),q.approved));test("invariant","component spent:"+q.id,near(sum(q.components.map(x=>x.spent)),q.spent));}}}
    if(shape("Finance",w.finance,"finance")){
      const rem=sum(p.map(x=>x?.approved))-sum(p.map(x=>x?.spent));
      test("invariant","remaining commitments",near(rem,w.finance.remaining_commitments));
      test("invariant","free cash",near(w.finance.treasury-w.finance.protected_reserve-w.finance.remaining_commitments,w.finance.free_cash));
      // Negative free cash is a reportable fiscal condition, not automatically an invalid world.
    }
    for(const q of t){if(!shape("Agenda",q,"agenda:"+q?.id))continue;if(own(q,"program"))test("reference","agenda program:"+q.id,ps.has(q.program));}
    for(const [id,q] of Object.entries(r.tasks)){if(!shape("ExecutionTask",q,"task:"+id))continue;
      if(Array.isArray(q.threads))for(const x of q.threads)test("reference","task thread:"+id+"->"+x,ts.has(x));
      if(Array.isArray(q.depends_on))for(const x of q.depends_on)test("reference","task dependency:"+id+"->"+x,own(r.tasks,x)||own(r.completed_milestones,x));
      test("invariant","task not completed:"+id,!own(r.completed_milestones,id));
    }
    const active=new Set(),done=new Set();function walk(id){if(done.has(id)||!own(r.tasks,id))return;if(active.has(id)){test("reference","task dependency cycle:"+id,false);return;}active.add(id);for(const dep of (Array.isArray(r.tasks[id]?.depends_on)?r.tasks[id].depends_on:[]))walk(dep);active.delete(id);done.add(id);}
    for(const id of tids)walk(id);
    for(const x of accounts){if(!shape("Account",x,"account:"+x?.id))continue;test("invariant","population:"+x.id,x.population===x.E+x.U+x.N);test("invariant","labor hours:"+x.id,x.hours_used<=x.hours_limit+1e-6);}
    if(w.last_decision){shape("Decision",w.last_decision,"last_decision");if(Array.isArray(w.last_decision.approved_points)&&Array.isArray(w.last_decision.not_approved_points)){const a=w.last_decision.approved_points,b=w.last_decision.not_approved_points;test("invariant","decision points disjoint",uniq(a)&&uniq(b)&&a.every(x=>!b.includes(x)));}}
    return {ok:errors.length===0,errors,counts};
  }
  function graph(d){
    const [w,a]=d,r=a.execution_registry,nodes=new Map(),edges=new Map();
    function add(id,path){if(nodes.has(id))throw Error("duplicate typed ID "+id);nodes.set(id,path);edges.set(id,new Set());}
    function edge(s,t){if(!nodes.has(s)||!nodes.has(t))throw Error("unresolved edge "+s+" -> "+t);edges.get(s).add(t);}
    add("finance:current",[0,"finance"]);w.programs.forEach((p,i)=>add("program:"+p.id,[0,"programs",i]));a.threads.forEach((t,i)=>add("agenda:"+t.id,[1,"threads",i]));
    Object.keys(r.tasks).forEach(id=>add("task:"+id,[1,"execution_registry","tasks",id]));Object.keys(r.completed_milestones).forEach(id=>add("milestone:"+id,[1,"execution_registry","completed_milestones",id]));
    w.current_economic_state.accounts.forEach((x,i)=>add("account:"+x.id,[0,"current_economic_state","accounts",i]));
    Object.keys(w.foreign??{}).forEach(id=>add("country:"+id,[0,"foreign",id]));
    w.programs.forEach(p=>edge("program:"+p.id,"finance:current"));
    a.threads.forEach(t=>{if(t.program)edge("agenda:"+t.id,"program:"+t.program);if(t.actor&&nodes.has("country:"+t.actor))edge("agenda:"+t.id,"country:"+t.actor);});
    for(const [id,t] of Object.entries(r.tasks)){for(const q of t.threads)edge("task:"+id,"agenda:"+q);for(const q of t.depends_on)edge("task:"+id,(own(r.tasks,q)?"task:":"milestone:")+q);}
    for(const id of Object.keys(w.foreign??{})){if(nodes.has("account:"+id))edge("country:"+id,"account:"+id);}
    const rev=new Map([...nodes.keys()].map(id=>[id,[]]));for(const [s,targets] of edges)for(const t of targets)rev.get(t).push(s);
    return {nodes,edges,rev};
  }
  function contextManifest(d,seeds,base,{includeDependents=false}={}){
    if(!Array.isArray(seeds)||!seeds.length||!base?.stateRevision)throw Error("context seeds/revision");
    const g=graph(d),seen=new Set(),queue=[...seeds];if(includeDependents){for(const s of seeds)for(const id of g.rev.get(s)??[])queue.push(id);}
    while(queue.length){const id=queue.shift();if(seen.has(id))continue;if(!g.nodes.has(id))throw Error("unknown entity "+id);seen.add(id);queue.push(...g.edges.get(id));}
    const entries=[...seen].sort().map(id=>{const path=g.nodes.get(id);let value=d;for(const k of path)value=value[k];return {id,path,digest:hash(value)}});
    return {version:"CTX-MANIFEST-1.0",base:cp(base),entries,scope:"Explicit registered edges only. Add material domain/rule/physical dependencies; closed sources internal only. Not a proof of complete semantic coverage."};
  }
  function writeSet(before,after){
    const changes=[];function emit(id,a,b){if(same(a,b))return;changes.push({id,before:a===undefined?null:hash(a),after:b===undefined?null:hash(b),change:a===undefined?"create":b===undefined?"remove":"update"});}
    function keyed(label,a,b){const x=new Map(a.map(v=>[v.id,v])),y=new Map(b.map(v=>[v.id,v]));for(const k of new Set([...x.keys(),...y.keys()]))emit(label+":"+k,x.get(k),y.get(k));emit(label+":$order",a.map(v=>v.id),b.map(v=>v.id));}
    for(const k of new Set([...Object.keys(before[0]),...Object.keys(after[0])])){if(k==="programs")keyed("program",before[0][k],after[0][k]);else if(k==="finance"){for(const q of new Set([...Object.keys(before[0][k]),...Object.keys(after[0][k])]))emit("finance:"+q,before[0][k][q],after[0][k][q]);}else emit("world:"+k,before[0][k],after[0][k]);}
    for(const k of new Set([...Object.keys(before[1]),...Object.keys(after[1])])){if(k==="threads")keyed("agenda",before[1][k],after[1][k]);else if(k==="execution_registry"){const x=before[1][k],y=after[1][k];for(const q of new Set([...Object.keys(x),...Object.keys(y)])){if(q==="tasks"){for(const id of new Set([...Object.keys(x.tasks),...Object.keys(y.tasks)]))emit("task:"+id,x.tasks[id],y.tasks[id]);}else emit("registry:"+q,x[q],y[q]);}}else emit("agenda:"+k,before[1][k],after[1][k]);}emit("closed:registry",before[2],after[2]);return changes;
  }
  function prepare(packed,pkg,selection,meta){
    const before=codec.decodeCond2(packed),v0=validate(before);if(!v0.ok)throw Error("opening guard "+JSON.stringify(v0.errors));
    const p=dec.prepare(packed,pkg,selection,meta),after=cp(p.after);delete after[0].last_decision.publication_record;const v1=validate(after);if(!v1.ok)throw Error("closing guard "+JSON.stringify(v1.errors));
    if(hash(after)!==p.record.state_digest.value)throw Error("DEC state digest mismatch");
    const record=cp(p.record);
    record.audit_envelope={version:"LINEAGE-1.0",operation_id:record.operation_id,base:cp(meta),command_hash:hash({pkg,selection}),hash_algorithm:"SHA-256/UTF-16LE over exact JSON.stringify",snapshot_before:hash(before),snapshot_after:hash(after),write_set:writeSet(before,after),validators:{SCHEMA_INV_open:v0.counts,SCHEMA_INV_close:v1.counts,DEC:p.checks.slice()},phase_model:"prepared -> state_committed -> history_committed -> verified; infer phase by exact readback, no additional writes"};
    after[0].last_decision.publication_record=cp(record);
    let next,mode=p.mode;try{next=dec.packIncremental(p.packed,p.after,after)}catch(e){next=codec.packCond2(after,packed[3].s);mode="guard_full_fallback";}
    const strings=next.map(codec.wrapNumericJSON);
    if(!same(codec.decodeCond2(strings.map(JSON.parse)),after))throw Error("guard serialization");
    return {...p,record,after,packed:next,strings,mode,checks:[...p.checks,"opening guard","closing guard","lineage digest","guard serialization"],changedBlocks:next.map((x,i)=>same(x,packed[i])?null:i).filter(i=>i!==null)};
  }
  return {version:"GUARD-1.0",validate,graph,contextManifest,writeSet,prepare};
}
```
ACTOR-1.0 RC1 — OPS-2188-04-01-07. Перспективная формализация действующих правил самостоятельности государств, партий и предприятий. Профили в decoded[2].actor_policy (закрыто, не включать в публичный доклад). createActorPolicy10() -> validateRegistry(decoded,registry,rules), lookup, visibleObservations, evaluate(profile,packet), select(profile,packet,choice), quarterCoverage(registry,rows), voteCheck(politics,rows), updateReviews(registry,rows,closingDate,operationId). Выбор лишь намерения; действующие юридические, ресурсные и исполнительные механизмы неизменны. SHA-256/UTF-16LE 83d9836899ae9b124757882348973e2c4af884ebc6bc47817d12ae7fd7791fbf. Тесты на актуальных идентичностях и изолированных сценариях, не результаты игры.
```javascript
function createActorPolicy10(){
 const own=(x,k)=>Object.hasOwn(x,k),obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x),str=x=>typeof x==="string"&&x.trim().length>0,copy=x=>JSON.parse(JSON.stringify(x)),unique=xs=>new Set(xs).size===xs.length,need=(x,msg)=>{if(!x)throw Error(msg)},date=x=>str(x)&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
 const epistemic=new Set(["fact","reported","model_assessment","working_hypothesis"]),channels=new Set(["own_records","public","direct_communication","authorized_shared","actor_intelligence","actor_estimate"]);
 const kinds=new Set(["monitor","investigate","prepare","negotiate","propose","vote_position","continue","execute","defer"]),scopes=new Set(["no_commitment","existing_authority","new_commitment","institutional_position"]),gateKeys=["authority","resources","obligations","timing","knowledge","coordination"];
 const rank={harm:-1,neutral:0,benefit:1},impacts=new Set(["harm","neutral","benefit","unknown"]);
 function lookup(d,ref,rules){
  need(obj(ref)&&str(ref.domain),"source reference");let v;
  const [w,a]=d;
  if(ref.domain==="rule"){need(str(ref.anchor)&&typeof rules==="string"&&rules.includes(ref.anchor),"missing rule anchor");return true}
  if(ref.domain==="world")v=w;
  else if(ref.domain==="foreign")v=w.foreign?.[ref.id];
  else if(ref.domain==="program")v=w.programs.find(x=>x.id===ref.id);
  else if(ref.domain==="agenda")v=a.threads.find(x=>x.id===ref.id);
  else if(ref.domain==="account")v=w.current_economic_state.accounts.find(x=>x.id===ref.id);
  else if(ref.domain==="party")v=w.politics.parties?.[ref.id];
  else if(ref.domain==="shipyard")v=w.transport.shipyards.find(x=>x.name===ref.id);
  else if(ref.domain==="task")v=a.execution_registry.tasks?.[ref.id];
  else need(false,"unsupported source domain");
  need(v!==undefined,"unresolved source "+ref.domain+":"+ref.id);
  for(const k of ref.path??[]){need((obj(v)||Array.isArray(v))&&own(v,k),"unresolved field "+k);v=v[k]}
  return v;
 }
 function validateRegistry(d,reg,rules){
  need(reg?.version==="ACTOR-1.0"&&date(reg.initialized_at)&&obj(reg.profiles)&&obj(reg.observer_groups)&&obj(reg.last_reviews),"registry schema");
  const ids=Object.keys(reg.profiles),mandatory=["state:Aurora","state:Earth","state:Mars","state:Consortium","state:Pluto"];
  for(const id of mandatory)need(own(reg.profiles,id),"missing state "+id);
  for(const [id,p] of Object.entries(reg.profiles)){
   need(p.id===id&&str(p.label)&&["state","party","enterprise"].includes(p.kind)&&["player_government","independent"].includes(p.control),"actor identity");
   need(Array.isArray(p.identity_refs)&&p.identity_refs.length&&Array.isArray(p.objectives)&&p.objectives.length&&unique(p.objectives.map(x=>x.id)),"actor profile");
   for(const r of p.identity_refs)lookup(d,r,rules);
   for(const o of p.objectives){need(str(o.id)&&str(o.statement)&&epistemic.has(o.epistemic)&&Array.isArray(o.basis)&&o.basis.length,"goal evidence");for(const r of o.basis)lookup(d,r,rules);}
   need(Array.isArray(p.constraints)&&p.constraints.every(x=>str(x.statement)&&Array.isArray(x.basis)&&x.basis.length),"constraints");
   for(const c of p.constraints)for(const r of c.basis)lookup(d,r,rules);
   for(const r of p.capability_refs??[])lookup(d,r,rules);
   for(const r of p.project_refs??[])lookup(d,r,rules);
   need(Array.isArray(p.review_triggers)&&p.review_triggers.every(str),"review triggers");
   need(p.strategy===null||obj(p.strategy),"strategy");
   need(p.beliefs===null||Array.isArray(p.beliefs),"beliefs");
   need(p.control!=="player_government"||id==="state:Aurora","player identity");
   if(p.kind==="party")need(p.control==="independent"&&p.identity_refs.some(r=>r.domain==="party"),"party independence");
  }
  for(const [name] of Object.entries(d[0].politics.parties)){if(name==="Независимые")continue;need(Object.values(reg.profiles).some(p=>p.kind==="party"&&p.identity_refs.some(r=>r.domain==="party"&&r.id===name)),"missing party "+name)}
  for(const s of d[0].transport.shipyards)need(Object.values(reg.profiles).some(p=>p.kind==="enterprise"&&p.identity_refs.some(r=>r.domain==="shipyard"&&r.id===s.name)),"missing shipyard");
  need(reg.observer_groups.independents?.decision_actor===false&&!ids.includes("party:independents"),"independents are not a unitary party");
  for(const id of Object.keys(reg.last_reviews))need(own(reg.profiles,id),"unknown review actor");
  return {actors:ids.length,states:ids.filter(x=>reg.profiles[x].kind==="state").length,parties:ids.filter(x=>reg.profiles[x].kind==="party").length,enterprises:ids.filter(x=>reg.profiles[x].kind==="enterprise").length,source_checks:ids.reduce((n,id)=>{const p=reg.profiles[id];return n+p.identity_refs.length+p.objectives.reduce((s,x)=>s+x.basis.length,0)+p.constraints.reduce((s,x)=>s+x.basis.length,0)+(p.capability_refs??[]).length+(p.project_refs??[]).length},0)};
 }
 function visibleObservations(actorId,observations,asOf){
  need(str(actorId)&&Array.isArray(observations)&&date(asOf)&&unique(observations.map(x=>x.id)),"observation envelope");
  const map=new Map();
  for(const o of observations){
   need(obj(o)&&str(o.id)&&str(o.statement)&&date(o.as_of)&&o.as_of<=asOf&&epistemic.has(o.epistemic)&&channels.has(o.channel)&&Array.isArray(o.source_refs)&&o.source_refs.length>0&&o.source_refs.every(str),"observation provenance/date");
   need(["public","actor_private","shared"].includes(o.visibility),"observation visibility");
   if(o.visibility==="actor_private"){need(str(o.owner),"private observation owner");if(o.owner!==actorId)continue}
   if(o.visibility==="shared"){need(Array.isArray(o.recipients)&&o.recipients.every(str),"observation recipients");if(!o.recipients.includes(actorId))continue}
   if(o.channel==="own_records")need(o.owner===actorId||o.visibility!=="actor_private","own record attribution");
   map.set(o.id,o);
  }
  return map;
 }
 function evaluate(profile,packet){
  need(profile?.id===packet.actor_id&&date(packet.as_of)&&Array.isArray(packet.candidates)&&packet.candidates.length&&unique(packet.candidates.map(x=>x.id)),"review identity/candidates");
  const obs=visibleObservations(profile.id,packet.observations,packet.as_of),goals=profile.objectives.map(o=>o.id);
  need(packet.candidates.some(c=>["monitor","defer","investigate"].includes(c.kind)&&c.scope==="no_commitment"),"missing reversible alternative");
  const allowed=[],blocked=[];
  function checkRefs(refs,label){need(Array.isArray(refs)&&refs.length>0&&unique(refs)&&refs.every(id=>obs.has(id)),"inaccessible/missing evidence "+label);}
  for(const c of packet.candidates){
   need(str(c.id)&&str(c.description)&&kinds.has(c.kind)&&scopes.has(c.scope)&&obj(c.gates)&&obj(c.impacts),"candidate schema");
   need(Object.keys(c.gates).length===gateKeys.length&&gateKeys.every(k=>own(c.gates,k)),"missing/unrecognized gate");
   need(Object.keys(c.impacts).length===goals.length&&goals.every(k=>own(c.impacts,k)),"incomplete goal assessment");
   const reasons=[];
   for(const k of gateKeys){
    const g=c.gates[k];need(obj(g)&&["pass","fail","unknown"].includes(g.status)&&str(g.reason),"gate assessment "+k);
    checkRefs(g.evidence,k);
    if(g.status==="fail")reasons.push(k+":fail");
    if(g.status==="unknown")reasons.push(k+":unknown");
   }
   for(const k of goals){const x=c.impacts[k];need(obj(x)&&impacts.has(x.value)&&str(x.reason),"goal assessment "+k);checkRefs(x.evidence,k)}
   if(profile.control==="player_government"&&(c.scope==="new_commitment"||c.kind==="vote_position"))reasons.push("reserved_to_player_or_institution");
   if(profile.kind==="party"&&!["no_commitment","institutional_position"].includes(c.scope))reasons.push("party_cannot_execute_state_policy");
   if(profile.kind==="enterprise"&&(c.scope==="institutional_position"||c.kind==="vote_position"))reasons.push("enterprise_not_parliament");
   if(c.kind==="vote_position"&&profile.kind!=="party")reasons.push("not_party");
   if(["monitor","investigate","prepare","negotiate","propose","defer"].includes(c.kind)&&c.scope==="new_commitment")reasons.push("preparation_is_not_commitment");
   if(c.kind==="execute"&&c.scope==="no_commitment")reasons.push("execution_requires_authority");
   if(reasons.length)blocked.push({id:c.id,reasons});else allowed.push(c);
  }
  function dominates(a,b){
   let strict=false;
   for(const k of goals){const x=a.impacts[k].value,y=b.impacts[k].value;if(x==="unknown"||y==="unknown")return false;if(rank[x]<rank[y])return false;if(rank[x]>rank[y])strict=true}
   return strict;
  }
  const frontier=allowed.filter(x=>!allowed.some(y=>y.id!==x.id&&dominates(y,x))).map(x=>x.id).sort();
  return {actor_id:profile.id,as_of:packet.as_of,eligible:allowed.map(x=>x.id).sort(),blocked:blocked.sort((a,b)=>a.id.localeCompare(b.id)),frontier,observations_used:[...obs.keys()].sort(),status:frontier.length===0?"no_verified_option":frontier.length===1?"one_nondominated_option":"tradeoff_requires_reasoned_choice",effect:"intent_only_no_authority_payment_or_outcome"};
 }
 function select(profile,packet,choice){
  const e=evaluate(profile,packet);
  need(obj(choice)&&str(choice.reason),"reasoned selection");
  if(e.frontier.length===0){need(choice.candidate_id===null,"no feasible choice");return {...e,selected:null,reason:choice.reason}}
  need(e.frontier.includes(choice.candidate_id),"selected blocked/dominated option; revise evidence or candidate set");
  return {...e,selected:choice.candidate_id,reason:choice.reason};
 }
 function quarterCoverage(reg,rows){
  need(Array.isArray(rows)&&unique(rows.map(x=>x.actor_id)),"duplicate actor coverage");
  for(const x of rows){need(own(reg.profiles,x.actor_id)&&["reviewed","monitor_no_material_change","blocked_missing_evidence"].includes(x.status)&&str(x.reason),"coverage row");if(reg.profiles[x.actor_id].kind==="state")need(x.status!=="monitor_no_material_change","each state needs substantive quarterly review");}
  const missing=Object.keys(reg.profiles).filter(id=>!rows.some(x=>x.actor_id===id));
  return {ok:missing.length===0,missing,counts:Object.fromEntries(["reviewed","monitor_no_material_change","blocked_missing_evidence"].map(k=>[k,rows.filter(x=>x.status===k).length]))};
 }
 function voteCheck(politics,rows){
  need(Array.isArray(rows)&&rows.length===Object.keys(politics.parties).length&&unique(rows.map(x=>x.party)),"vote groups");
  const totals={yes:0,no:0,abstain:0,absent:0};
  for(const x of rows){need(own(politics.parties,x.party),"unknown group");for(const k of Object.keys(totals)){need(Number.isSafeInteger(x[k])&&x[k]>=0,"invalid vote count");totals[k]+=x[k]}need(Object.keys(totals).reduce((n,k)=>n+x[k],0)===politics.parties[x.party],"group seat mismatch");}
  need(Object.values(totals).reduce((n,v)=>n+v,0)===politics.parliament_seats,"total seat mismatch");
  return totals;
 }
 function updateReviews(reg,rows,closingDate,operationId){
  need(date(closingDate)&&closingDate>reg.initialized_at&&str(operationId)&&operationId.startsWith("TURN-"+closingDate+"-"),"quarter receipt only");
  const cov=quarterCoverage(reg,rows);need(cov.ok,"incomplete actor review");
  const next=copy(reg);
  for(const x of rows){
   const prev=next.last_reviews[x.actor_id];need(!prev||prev.date<closingDate,"duplicate/stale review");
   need(Array.isArray(x.evidence_refs)&&x.evidence_refs.every(str),"review provenance");
   if(x.status==="reviewed"){need(str(x.intent_ref)&&str(x.intent_status),"review intent reference");}
   if(x.strategy_change!==undefined){need(obj(x.strategy_change)&&str(x.strategy_change.reason)&&Array.isArray(x.strategy_change.evidence_refs)&&x.strategy_change.evidence_refs.length&&x.strategy_change.evidence_refs.every(str),"unsupported strategy change");next.profiles[x.actor_id].strategy={as_of:closingDate,...copy(x.strategy_change)};}
   if(x.beliefs!==undefined){need(Array.isArray(x.beliefs)&&x.beliefs.every(b=>obj(b)&&str(b.statement)&&epistemic.has(b.epistemic)&&Array.isArray(b.source_refs)&&b.source_refs.length&&b.source_refs.every(str)&&date(b.as_of)&&b.as_of<=closingDate),"belief provenance");next.profiles[x.actor_id].beliefs=copy(x.beliefs);}
   next.last_reviews[x.actor_id]={date:closingDate,operation_id:operationId,status:x.status,reason:x.reason,evidence_refs:copy(x.evidence_refs),intent_ref:x.intent_ref??null,intent_status:x.intent_status??null};
  }
  return next;
 }
 return {version:"ACTOR-1.0",lookup,validateRegistry,visibleObservations,evaluate,select,quarterCoverage,voteCheck,updateReviews};
}
```
DOMAIN-1.0 RC1 — OPS-2188-04-01-08. Общий модуль четырёх перспективных предметных пилотов без изменения ECON, ACTOR, EXEC, DEC. createDomainChecks10(decSHA256) => opening/partition/cohortStep/training/hours/householdPartition/populationView; researchView/researchTransition; fleetView/fleetCheck; draw. Source SHA-256/UTF-16LE 087681ffd6d5c12591a84184b9f71e969be9affc02f19aedfa8cb9598b2d7924. Подробные инструкции в ACTOR/DOMAIN и действующих правилах. Все исходные факты остаются в своих реестрах; неизвестные распределения, квалификация и оперативная готовность не выдумываются.
```javascript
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
```