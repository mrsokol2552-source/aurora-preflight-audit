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