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