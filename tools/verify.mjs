import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = path => readFileSync(join(root, path), 'utf8');
const json = path => JSON.parse(read(path));
const sha = (data, encoding) => createHash('sha256').update(data, encoding).digest('hex');
const canonical = value => JSON.stringify(value);
const equal = (actual, expected, label) => assert.equal(canonical(actual), canonical(expected), label);

function list(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    if (directory === root && entry.name === '.git' && entry.isDirectory()) return [];
    const full = join(directory, entry.name);
    if (entry.isDirectory()) return list(full);
    assert.ok(entry.isFile(), 'Unexpected entry: ' + entry.name);
    return [relative(root, full).split(sep).join('/')];
  });
}
const manifest = json('PUBLIC-MANIFEST.json');
const paths = [...list(root)].sort();
assert.deepEqual(paths, ['PUBLIC-MANIFEST.json', ...manifest.files.map(row => row.path)].sort());
for (const {path, bytes, sha256} of manifest.files) {
  const data = readFileSync(join(root, path));
  assert.equal(data.length, bytes, path + ' size');
  assert.equal(sha(data), sha256, path + ' SHA-256');
}
console.log('Манифест UTF-8:', manifest.files.length, 'файлов, один манифест отдельно');

function blocks(path, language) {
  const fence = '\x60'.repeat(3);
  return [...read(path).matchAll(new RegExp('^'+fence+language+'[ \\t]*\\n([\\s\\S]*?)\\n'+fence+'(?=\\n|$)','gm'))]
    .map(match => match[1]);
}
const fromSnapshot = path => blocks(path, 'json').map(JSON.parse);
const js = manifest.files.filter(row=>/^modules\/[^/]+\.js$/.test(row.path)).map(row=>row.path).sort();
const fencedModules = blocks('MODULES.md','javascript');
assert.equal(js.length,6);
assert.equal(fencedModules.length,js.length);
const sandbox = createContext(Object.create(null), { codeGeneration: { strings:false, wasm:false }});
for (const [index, file] of js.entries()) {
  const code = read(file);
  assert.equal(code, fencedModules[index], file + ' / MODULES.md');
  runInContext(code, sandbox, { filename:file, timeout:5000 });
}
const api = runInContext('({decodeCond2, packCond2, wrapNumericJSON, roundSnapshotNumbers, decodeOperationalSnapshot, ' +
  'createDEC10, createGuard10, createActorPolicy10, createDomainChecks10, buildContext10, readContext10, ' +
  'calculateQuarter33, buildExecutionIndex, dispatchExecution11})', sandbox);

const packed = fromSnapshot('STATE.md');
assert.equal(packed.length,4);
assert.equal(packed[3].format,'COND-2.0');
const views = api.decodeCond2(packed);
const [world, agenda, referee] = views;
for (const [index, name] of ['WORLD','AGENDA','REFEREE'].entries()) {
  equal(views[index], json('decoded/'+name+'.json'), name + ' projection');
}
equal(packed.map(block=>JSON.parse(api.wrapNumericJSON(block))),packed,'NUM-1.0 serialization');
assert.equal(api.roundSnapshotNumbers([...views,{}]).changes.length,0,'NUM-1.0 stable at current checkpoint');
assert.equal(world.date,'2188-04-01');
assert.equal(world.time_paused,true);
assert.equal(world.gm_runtime.last_technical_operation.id ?? world.gm_runtime.last_technical_operation,'OPS-2188-04-01-09');

const archived = new Map(['PRE-COND-STATE','PRE-NUM-STATE','DEC-SCRATCH-STATE'].map(name=>{
  const blocks = fromSnapshot('fixtures/'+name+'.md');
  assert.equal(blocks.length,4,name);
  return [name,{blocks,decoded:api.decodeOperationalSnapshot(blocks)}];
}));
const preNum = archived.get('PRE-NUM-STATE').decoded;
const postNum = archived.get('PRE-COND-STATE').decoded;
const rounded = api.roundSnapshotNumbers([...preNum,{}]);
for (const key of ['finance','indicators','current_economic_state']) {
  equal(rounded.blocks[0][key],postNum[0][key],'NUM-1.0 historical: '+key);
}
console.log('Снимки:', 1+archived.size, 'по четыре блока. NUM, активный и исторический срезы:',rounded.changes.length,'округлений до PRE-COND');

const codec = {decodeCond2:api.decodeCond2,packCond2:api.packCond2,
  roundSnapshotNumbers:api.roundSnapshotNumbers,wrapNumericJSON:api.wrapNumericJSON};
const dec = api.createDEC10(codec);
const hashText = text => sha(text,'utf16le');
const guard = api.createGuard10(codec,dec,hashText);
const validated = guard.validate(views);
assert.ok(validated.ok, JSON.stringify(validated.errors));
const graph = guard.graph(views);
const edgeCount = [...graph.edges.values()].reduce((n,edges)=>n+edges.size,0);
const actorPolicy = api.createActorPolicy10();
const actors = actorPolicy.validateRegistry(views,referee.actor_policy,read('RULES.md'));
const refCount = Object.values(referee.actor_policy.profiles).reduce((n,p) => n + p.identity_refs.length +
  p.capability_refs.length + p.project_refs.length +
  [...p.objectives,...p.constraints].reduce((count,item)=>count+item.basis.length,0),0);
const ctx = api.buildContext10(views);
for (const entry of ctx.entries) {
  assert.doesNotThrow(()=>api.readContext10(views,[entry.path],10_000_000));
}
const registry = agenda.execution_registry;
const index = api.buildExecutionIndex(registry);
const selection = api.dispatchExecution11(registry,index,'2188-04-01','2188-07-01');
assert.ok(selection.length>0);
assert.equal(new Set(selection.map(item=>item.id)).size,selection.length);
console.log('GUARD:',validated.counts,'граф:',graph.nodes.size,'узлов,',edgeCount,'связей');
console.log('ACTOR:',actors.actors,'синтетических профилей,',refCount,'ссылок; CTX:',ctx.entries.length,'путей; EXEC:',selection.length,'отобранных задач');
const domain = api.createDomainChecks10(hashText);
assert.equal(domain.populationView(world).countries.length,5);
assert.equal(domain.researchView(world).industrial_effect_authorized,false);
const fleet = domain.fleetView(world);
assert.ok(fleet.total>=fleet.ready);
const drawRequest = {namespace:'public-audit',event_id:'synthetic-example',index:0,date:world.date,
  source_refs:['RULES.md#RNG-1.0'],authorization_ref:'AUDIT-RNG-1',distribution:{kind:'uniform_int',min:1,max:6}};
const receipt = domain.draw(referee.rng,drawRequest);
assert.ok(receipt.result>=1&&receipt.result<=6);
equal(domain.draw(referee.rng,drawRequest,[receipt]),receipt,'synthetic RNG replay');

const legacy = blocks('fixtures/PRE-COND-MODULES.md','javascript')[0];
runInContext(legacy,sandbox,{filename:'historical-ECON-Q3.1',timeout:5000});
const econLegacy = runInContext('calculateQuarter',sandbox);
const [fixture] = fromSnapshot('fixtures/ECON-Q3.1-INPUT.md');
const [benchmark] = fromSnapshot('fixtures/PRE-COND-MODULES.md');
assert.equal(fixture.opening_date,benchmark.source_state_date);
assert.equal(fixture.source_revision,benchmark.source_state_revision);
const historical = econLegacy(fixture.world,benchmark.input);
const active = api.calculateQuarter33(fixture.world,benchmark.input);
assert.equal(historical.quarter_summary.length,benchmark.expected_summary.length);
function compareSummary(expected, actual, label) {
  if (typeof expected === 'number') {
    assert.equal(typeof actual,'number',label);
    assert.ok(Math.abs(expected-actual)<=benchmark.relative_tolerance*Math.max(1,Math.abs(expected)),
      label + ': ' + actual + ' vs ' + expected);
    return 1;
  }
  if (expected && typeof expected==='object') {
    assert.deepEqual(Object.keys(actual).sort(),Object.keys(expected).sort(),label);
    return Object.keys(expected).reduce((n,key)=>n+compareSummary(expected[key],actual[key],label+'.'+key),0);
  }
  assert.equal(actual,expected,label);
  return 1;
}
const legacyCount = compareSummary(benchmark.expected_summary,historical.quarter_summary,'ECON-Q3.1');
const compared = compareSummary(benchmark.expected_summary,active.quarter_summary,'ECON-Q3.2 RC2');
assert.equal(compared,legacyCount);
console.log('ECON:',compared,'полей квартальной сводки, проверены Q3.1 и Q3.2 RC2');

const scratch = archived.get('DEC-SCRATCH-STATE');
const scratchWorld = scratch.decoded[0];
const base = {stateRevision:'test-state',rulesRevision:'test-rules',moduleRevision:'test-modules',
  historyRevision:'test-history',historyHasID:false};
const pkg = {version:'DEC-1.0',id:'DEC-2188-014',title:'Синтетическая регрессия',date:scratchWorld.date,
  authority:'chairman',chairmanQuote:'Только автономное испытание',baseRevision:base.stateRevision,reviewDue:null,payments:0,
  points:[{id:1,text:'Отметка в тестовой программе',actions:[{type:'mandate',actionId:'audit-mandate',
    target:{domain:'programs',id:scratchWorld.programs[0].id},field:'audit_mandate',
    record:{conditions:'Изолированный пример без игрового действия'}}]}]};
const choice = {approved:[1],notApproved:[],additionalBudget:0};
assert.throws(()=>dec.prepare(scratch.blocks,{...pkg,baseRevision:'stale'},choice,base),/stale proposal/);
const prepared = dec.prepare(scratch.blocks,pkg,choice,base);
equal(prepared.after[0].finance,scratchWorld.finance,'DEC leaves finance intact');
equal(prepared.after[2],scratch.decoded[2],'DEC leaves referee intact');
let state, history;
const adapter = {
  inspect:async()=>({...base,stateHasID:!!state,historyHasID:!!history}),
  writeState:async p=>{state=p.after;},
  verifyState:async p=>canonical(state)===canonical(p.after),
  appendHistory:async r=>{history=r;},
  verifyHistory:async r=>canonical(history)===canonical(r),
};
assert.equal((await dec.publish(prepared,adapter)).status,'verified');
assert.equal((await dec.publish(prepared,adapter)).status,'already_verified');
history=undefined;
assert.equal((await dec.recover(prepared.packed,adapter)).status,'recovered');
assert.equal((await dec.recover(prepared.packed,adapter)).status,'already_verified');
console.log('DOMAIN: COHORT / EVIDENCE / FLEET-OPS / синтетический RNG. DEC:',prepared.checks.length,'проверок и запись, повтор, восстановление в памяти.');

