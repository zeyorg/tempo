const fs=require('fs'), path=require('path'), assert=require('assert');
const root=path.resolve(__dirname, '../..');
const ts=require(root+'/node_modules/typescript');
const Module=require('module'), orig=Module._load;
Module._load=function(r,p,i){if(r==='expo-crypto')return {getRandomBytes:n=>require('crypto').randomBytes(n)};return orig.call(this,r,p,i)};
require.extensions['.ts']=function(m,f){m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true},fileName:f}).outputText,f)};
const {createUserStateStore,USER_STATE_KEY}=require(root+'/src/storage/userStateStore.ts');
const {LEGACY_BACKUP_KEY}=require(root+'/src/storage/legacyBackupStore.ts');
const {createPersistenceBarrier}=require(root+'/src/shared/lib/persistenceBarrier.ts');
const text=fs.readFileSync(root+'/src/app/AppRoot.tsx','utf8'); const src=ts.createSourceFile('AppRoot.tsx',text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
// shortcut: extracted callbacks run with stubs rather than React, use a mounted test for lifecycle behavior.
function callback(name,scope){const matches=[];function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(src)===name&&n.initializer&&ts.isCallExpression(n.initializer)&&n.initializer.expression.getText(src)==='useCallback')matches.push(n.initializer.arguments[0]);ts.forEachChild(n,visit)}visit(src);assert.strictEqual(matches.length,1,'expected one useCallback for '+name);const expr=matches[0];assert(expr&&ts.isArrowFunction(expr),'expected callback arrow for '+name);return Function(...Object.keys(scope),ts.transpileModule('return ('+expr.getText(src)+');',{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText)(...Object.values(scope))}
async function scenario(conflict, cleanupFailure=false, retainedFailure=false, supersede=''){
 const legacy={sessions:[{id:'old',startTime:1,endTime:2}],onboardingComplete:true}, account={sessions:[],onboardingComplete:true};
 const original=JSON.stringify({version:1,state:legacy}); const primary=JSON.stringify({version:1,status:'kept',ownerId:'other',savedAt:1,missingReps:0,missingNotes:0,legacy});
 const map=new Map([[USER_STATE_KEY,original]]);if(conflict)map.set(LEGACY_BACKUP_KEY,primary);
 const backend={getItem:async k=>map.get(k)??null,getAllKeys:async()=>[...map.keys()],setItem:async(k,v)=>{map.set(k,v)},removeItem:async k=>map.delete(k)};
 const store=createUserStateStore(backend),barrier=createPersistenceBarrier();barrier.markLoadSucceeded();
 const ev=[],owner={current:'legacy-unknown'},userStateRef={current:legacy};let write, retryCleanup; let clearAttempts=0; let rep=JSON.stringify({ownerId:'legacy-unknown',elapsed:42}); const originalRep=rep;
 const s={persistenceBarrierRef:{current:barrier},saveUserState:(state,id)=>{ev.push('save'); return store.save(state,id)},setTimeout:(fn)=>{ev.push('clear:retry'); retryCleanup=fn},authFlowGenerationRef:{current:0},signInTokenRef:{current:0},incomingPrimaryWriteRef:{current:null},isAccountBoundaryInProgress:()=>false,getSyncUserId:async()=>'user-a',setCloudSyncStatus:x=>ev.push('status:'+x.kind),fetchAccountReconciliation:async()=>({verified:true,remote:account,userId:'user-a',sameOwner:false}),rollbackIncompleteSignIn:async()=>{ev.push('rollback')},cloudSyncAuthorizationRef:{current:{verify:()=>ev.push('authorization:verified')}},invalidateCloudAuthorization:()=>{},supabase:{auth:{getUser:async()=>({data:{user:{id:'user-a',email:'fake@example.invalid'}}})}},isPermanentAuthUser:()=>true,emailIfPermanent:u=>u.email,refreshAnalyticsIdentity:async()=>{},setAccountEmail:()=>ev.push('email'),setAccountVerified:x=>ev.push('verified:'+x),userStateRef,mergeState:()=>{throw Error('unexpected merge')},adoptAchievementUnlockTrackingForNewOwner:()=>{},ownerIdRef:owner,setUserStateFromRemote:x=>{userStateRef.current=x;ev.push('state:adopted')},reconcileNotificationsAfterAccountReplace:()=>{},cancelTrialReminderAfterAccountChange:()=>{},persistUserState:(state,id)=>{write=barrier.run(()=>store.save(state,id));return write},schedulePersistenceRetry:()=>ev.push('retry:scheduled'),pushState:async()=>{},navigate:()=>ev.push('navigate'),console:{warn:(_,...a)=>ev.push('warning:'+a.join(' '))},
 processPendingAuthCallbacksRef:{current:()=>{}},authenticatedOwnerIdRef:{current:'user-a'},observeAuthenticatedOwner:()=>{},isAccountBoundarySessionCurrent:(a,b,c)=>a===b&&b===c,activeRepBoundaryInProgressRef:{current:false},activeRepBoundaryPreflightRef:{current:false},loadActiveRep:async()=>null,activeRepCleanupContextRef:{current:{timerResumeState:null,staleRecovery:null}},isActiveRepOwnedByCurrentUser:()=>false,activeRepOwnerRef:{current:'user-a'},isActiveRepOwnerKnownAndMatches:(a,b)=>a===b,shouldPreserveInMemoryActiveRepForAccountBoundary:(a,b)=>a===b,cancelIdleWrapUpNudge:async()=>true,sweepPendingIdleNudgeCancels:async()=>{}};
 const realClear=callback('clearActiveRepForAccountBoundary',s); s.clearActiveRepForAccountBoundary=async (...args)=>{ev.push('clear'); if(cleanupFailure && ++clearAttempts===1) throw Error('clear failed'); await realClear(...args); rep=null};
 if(supersede==='live'){
  owner.current='user-a';
  let releaseFetch, releaseQueue;
  s.fetchAccountReconciliation=()=>new Promise(r=>{releaseFetch=()=>r({verified:true,remote:account,userId:'user-a',sameOwner:true})});
  s.mergeState=(local,remote)=>({...remote,sessions:local.sessions});
  const blocker=barrier.runExact(()=>new Promise(r=>{releaseQueue=r}));
  await new Promise(r=>setImmediate(r));
  const running=callback('handleSignedIn',s)({expectedUserId:'user-a'});
  const changed={...legacy,sessions:[...legacy.sessions,{id:'during-signin',startTime:3,endTime:4}]};
  userStateRef.current=changed;
  releaseFetch();
  await new Promise(r=>setImmediate(r));
  releaseQueue(); await blocker;
  assert.strictEqual(await running,true);
  const stored=JSON.parse(map.get(USER_STATE_KEY)).state;
  try { assert.deepStrictEqual(stored.sessions,changed.sessions); assert.deepStrictEqual(userStateRef.current.sessions,changed.sessions); }
  catch(error){ console.error('RED: local change during sign-in was lost from storage or memory'); throw error; }
  console.log('GREEN: local change during sign-in survives in storage and memory'); return;
 }
 const signIn=callback('handleSignedIn',s);
 if(retainedFailure){
  let attempts=0; await barrier.runExact(()=>{attempts++; throw Error('earlier write failed')}).catch(()=>{});
  let timer; const result=await Promise.race([signIn({expectedUserId:'user-a'}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('sign-in did not settle behind retained failed write')),100)})]).finally(()=>clearTimeout(timer));
  assert.strictEqual(result,false); assert.strictEqual(attempts,1); assert(barrier.hasPending()); assert.strictEqual(map.get(USER_STATE_KEY),original); assert.strictEqual(owner.current,'legacy-unknown'); assert.strictEqual(userStateRef.current,legacy); assert.strictEqual(rep,originalRep); assert(ev.includes('rollback')); assert(!ev.includes('clear')&&!ev.includes('state:adopted')&&!ev.includes('navigate')); console.log('retained failure: refused without changing state'); return;
 }
 if(supersede){
  s.loadUserState=async()=>{ev.push('load'); return JSON.parse(map.get(USER_STATE_KEY))};
  s.hydrateUserStateForApp=require(root+'/src/shared/lib/userStateHydration.ts').hydrateUserStateForApp;
  s.normalizeCategoryRecords=x=>x; s.createDefaultCategories=()=>[]; s.EMPTY_STATE={}; s.setUserStateRaw=x=>{userStateRef.current=x; ev.push('state:reloaded')};
  let release; let blocker;
  if(supersede==='before'){blocker=barrier.runExact(()=>new Promise(r=>{release=r})); await new Promise(r=>setImmediate(r));}
  if(supersede==='after'){const save=s.saveUserState; s.saveUserState=async (...args)=>{await save(...args); s.authFlowGenerationRef.current++};}
  const running=callback('handleSignedIn',s)({expectedUserId:'user-a'});
  if(supersede==='before'){await new Promise(r=>setImmediate(r)); s.authFlowGenerationRef.current++; release(); await blocker;}
  const result=await running;
  assert.strictEqual(result,false);
  if(supersede==='before'){assert(!ev.includes('save'),'superseded queued write must not run'); assert.strictEqual(map.get(USER_STATE_KEY),original);}
  else {assert(ev.includes('save')); assert(ev.includes('load'),'superseded saved account must reload'); assert.strictEqual(owner.current,'user-a'); assert.deepStrictEqual(userStateRef.current.sessions,account.sessions);}
  assert(!ev.includes('navigate')); console.log('superseded '+supersede+': safe'); return;
 }
 let result=await signIn({expectedUserId:'user-a'});if(write) await write.catch(()=>{});await new Promise(r=>setImmediate(r));
 const primaryKept=map.get(USER_STATE_KEY)===original;
 console.log(JSON.stringify({conflict,result,owner:owner.current,primaryKept,pending:barrier.hasPending(),events:ev,keys:[...map.keys()]}));
 const failures=[]; const check=fn=>{try{fn()}catch(e){failures.push(e.message)}};
 if(!conflict){check(()=>assert.strictEqual(result,true));check(()=>assert.strictEqual(owner.current,'user-a'));check(()=>assert.strictEqual(userStateRef.current,account));check(()=>assert(ev.includes('status:synced')));check(()=>assert.strictEqual(rep,cleanupFailure?originalRep:null));if(cleanupFailure){check(()=>assert(ev.some(e=>e.includes('clear failed'))));check(()=>assert(ev.includes('clear:retry')));}check(()=>assert(ev.includes('navigate')));check(()=>assert.strictEqual(JSON.parse(map.get(USER_STATE_KEY)).ownerId,'user-a'));check(()=>assert.deepStrictEqual(JSON.parse(map.get(USER_STATE_KEY)).state,account));check(()=>assert.deepStrictEqual(JSON.parse(map.get(LEGACY_BACKUP_KEY)).legacy,legacy));}
 check(()=>assert.strictEqual(primaryKept,conflict));check(()=>assert.strictEqual(barrier.hasPending(),false,'no failed sign-in write remains pending'));
 if(conflict){check(()=>assert(ev.some(e=>e.includes('legacy backup is not accessible'))));check(()=>assert(!ev.includes('retry:scheduled'),'refused snapshot is not scheduled for retry'));check(()=>assert.strictEqual(rep,originalRep,'active rep remains byte-identical'));check(()=>assert.strictEqual(map.get(LEGACY_BACKUP_KEY),primary));check(()=>assert.strictEqual(result,false,'sign-in must not report success when the account cache save fails'));check(()=>assert(!ev.includes('navigate'),'sign-in must not navigate when the account cache save fails'));}
 if(conflict){
  check(()=>assert.strictEqual(owner.current,'legacy-unknown','old cache owner must remain'));
  check(()=>assert.strictEqual(userStateRef.current,legacy,'old in-memory state must remain'));
  check(()=>assert(!ev.includes('status:synced'),'failed sign-in must not report synced'));
  check(()=>assert.strictEqual(barrier.hasPending(),false,'failed sign-in write must not remain queued'));
  map.delete(LEGACY_BACKUP_KEY);
  await barrier.retry().catch(()=>{});
  check(()=>assert.strictEqual(map.get(USER_STATE_KEY),original,'later retry must not write the refused snapshot'));
 }
 if(cleanupFailure){await retryCleanup(); await new Promise(r=>setImmediate(r)); check(()=>assert.strictEqual(clearAttempts,2,'cleanup is retried')); check(()=>assert.strictEqual(rep,null,'retry clears old rep'));}
 if(conflict){const b=createPersistenceBarrier();b.markLoadSucceeded(); const bad=()=>{throw Error('refused')}; let retained=0; await b.runExact(bad).catch(()=>{}); const other=b.runExact(()=>{retained++}); await new Promise(r=>setImmediate(r)); b.discard(bad); await b.retry(); await other; check(()=>assert.strictEqual(retained,1,'unrelated queued write survives discard'));}
 if(failures.length) throw Error('Assertion failures:\n'+failures.map(message=>'- '+message).join('\n'));
}
const mode=process.argv[2];
if (!['serial','safety','cleanup','hang','before','after','live'].includes(mode)) throw Error('Usage: node run.cjs serial|safety|cleanup|hang|before|after|live');
(async()=>{await scenario(mode==='safety',mode==='cleanup',mode==='hang', ['before','after','live'].includes(mode)?mode:'')})().catch(e=>{console.error(e);process.exitCode=1});
