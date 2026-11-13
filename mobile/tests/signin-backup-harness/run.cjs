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
function functionDeclaration(name,scope){const node=src.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name);assert(node,'missing function '+name);const js=ts.transpileModule(node.getText(src)+'\nreturn '+name+';',{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;return Function(...Object.keys(scope),js)(...Object.values(scope));}
async function scenario(conflict, cleanupFailure=false, retainedFailure=false, supersede='', existingCopy=false){
 const legacy={sessions:[{id:'old',startTime:1,endTime:2}],onboardingComplete:true,repCategories:[]}, account={sessions:[],onboardingComplete:true,repCategories:[]};
 const original=JSON.stringify({version:1,state:legacy}); const primary=JSON.stringify({version:1,status:'kept',ownerId:'other',savedAt:1,missingReps:0,missingNotes:0,legacy});
 const map=new Map([[USER_STATE_KEY,original]]);if(conflict||existingCopy)map.set(LEGACY_BACKUP_KEY,primary);
 const backend={getItem:async k=>map.get(k)??null,getAllKeys:async()=>[...map.keys()],setItem:async(k,v)=>{if(conflict&&k.startsWith('tempo_user_state_archive'))throw Error('archive unavailable');map.set(k,v)},removeItem:async k=>map.delete(k)};
 const store=createUserStateStore(backend),barrier=createPersistenceBarrier();barrier.markLoadSucceeded();
 const ev=[],owner={current:'legacy-unknown'},userStateRef={current:legacy};let write, retryCleanup; let clearAttempts=0; let rep=JSON.stringify({ownerId:'legacy-unknown',elapsed:42}); const originalRep=rep;
 const s={persistenceBarrierRef:{current:barrier},saveUserState:(state,id)=>{ev.push('save'); return store.save(state,id)},setTimeout:(fn)=>{ev.push('clear:retry'); retryCleanup=fn},authFlowGenerationRef:{current:0},signInTokenRef:{current:0},incomingPrimaryWriteRef:{current:null},isAccountBoundaryInProgress:()=>false,getSyncUserId:async()=>'user-a',setCloudSyncStatus:x=>ev.push('status:'+x.kind),fetchAccountReconciliation:async()=>({verified:true,remote:account,userId:'user-a',sameOwner:false}),rollbackIncompleteSignIn:async()=>{ev.push('rollback')},cloudSyncAuthorizationRef:{current:{verify:()=>ev.push('authorization:verified')}},invalidateCloudAuthorization:()=>{},supabase:{auth:{getUser:async()=>({data:{user:{id:'user-a',email:'fake@example.invalid'}}})}},isPermanentAuthUser:()=>true,emailIfPermanent:u=>u.email,refreshAnalyticsIdentity:async()=>{},setAccountEmail:()=>ev.push('email'),setAccountVerified:x=>ev.push('verified:'+x),userStateRef,mergeState:()=>{throw Error('unexpected merge')},adoptAchievementUnlockTrackingForNewOwner:()=>{},ownerIdRef:owner,setUserStateFromRemote:x=>{userStateRef.current=x;ev.push('state:adopted')},reconcileNotificationsAfterAccountReplace:()=>{},cancelTrialReminderAfterAccountChange:()=>{},persistUserState:(state,id)=>{write=barrier.run(()=>store.save(state,id));return write},schedulePersistenceRetry:()=>ev.push('retry:scheduled'),pushState:async()=>{},navigate:()=>ev.push('navigate'),console:{warn:(_,...a)=>ev.push('warning:'+a.join(' '))},
 processPendingAuthCallbacksRef:{current:()=>{}},authenticatedOwnerIdRef:{current:'user-a'},observeAuthenticatedOwner:()=>{},isAccountBoundarySessionCurrent:(a,b,c)=>a===b&&b===c,activeRepBoundaryInProgressRef:{current:false},activeRepBoundaryPreflightRef:{current:false},loadActiveRep:async()=>null,activeRepCleanupContextRef:{current:{timerResumeState:null,staleRecovery:null}},isActiveRepOwnedByCurrentUser:()=>false,activeRepOwnerRef:{current:'user-a'},isActiveRepOwnerKnownAndMatches:(a,b)=>a===b,shouldPreserveInMemoryActiveRepForAccountBoundary:(a,b)=>a===b,cancelIdleWrapUpNudge:async()=>true,sweepPendingIdleNudgeCancels:async()=>{}};
 s.awaitPendingPlanSaves=require(root+'/src/shared/lib/pendingPlanSaves.ts').awaitPendingPlanSaves;
 s.pendingPlanSavesRef={current:new Set()};
 const saveUserState=s.saveUserState;
 s.saveUserState=(state,id)=>{ev.push('save-owner:'+id);return saveUserState(state,id)};
 s.rollbackIncompleteSignIn=async()=>{ev.push('rollback');return true};
 s.archiveUserStateSnapshot=(state,id)=>store.archiveSnapshot(state,id);
 s.persistAdoptionUntilStable=functionDeclaration('persistAdoptionUntilStable',{ADOPTION_ATTEMPTS:5,saveUserState:s.saveUserState,archiveUserStateSnapshot:s.archiveUserStateSnapshot});
 s.toAppState=functionDeclaration('toAppState',{EMPTY_STATE:{},normalizeCategoryRecords:x=>x,createDefaultCategories:()=>[]});
 s.setUnreadableUserStateError=error=>ev.push('unreadable:'+error.message);
 s.UnreadableUserStateError=class extends Error {};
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
  assert.strictEqual(result,false); assert.strictEqual(attempts,2,'sign-in retries the retained write once'); assert(barrier.hasPending()); assert.strictEqual(map.get(USER_STATE_KEY),original); assert.strictEqual(owner.current,'legacy-unknown'); assert.strictEqual(userStateRef.current,legacy); assert.strictEqual(rep,originalRep); assert(ev.includes('rollback')); assert(!ev.includes('clear')&&!ev.includes('state:adopted')&&!ev.includes('navigate')); console.log('retained failure: refused without changing state'); return;
 }
 if(supersede){
  s.loadUserState=async()=>{ev.push('load'); return JSON.parse(map.get(USER_STATE_KEY))};
  s.hydrateUserStateForApp=require(root+'/src/shared/lib/userStateHydration.ts').hydrateUserStateForApp;
  s.normalizeCategoryRecords=x=>x; s.createDefaultCategories=()=>[]; s.EMPTY_STATE={}; s.setUserStateRaw=x=>{userStateRef.current=x; ev.push('state:reloaded')};
  let release; let blocker;
  if(supersede==='before'){blocker=barrier.runExact(()=>new Promise(r=>{release=r})); await new Promise(r=>setImmediate(r));}
  if(supersede==='after'){const save=s.saveUserState; s.saveUserState=async (...args)=>{await save(...args); if(args[1]==='user-a')s.authFlowGenerationRef.current++}; s.persistAdoptionUntilStable=functionDeclaration('persistAdoptionUntilStable',{ADOPTION_ATTEMPTS:5,saveUserState:s.saveUserState,archiveUserStateSnapshot:s.archiveUserStateSnapshot});}
  const running=callback('handleSignedIn',s)({expectedUserId:'user-a'});
  if(supersede==='before'){await new Promise(r=>setImmediate(r)); s.authFlowGenerationRef.current++; release(); await blocker;}
  const result=await running;
  assert.strictEqual(result,false);
  if(supersede==='before'){assert(!ev.includes('state:adopted'),'superseded sign-in must not adopt'); assert.deepStrictEqual(JSON.parse(map.get(USER_STATE_KEY)).state,legacy);}
  else {assert(ev.includes('save-owner:user-a'),'incoming cache write must finish before supersession'); assert(!ev.includes('state:adopted'),'superseded sign-in must not adopt'); assert.strictEqual(owner.current,'legacy-unknown'); assert.deepStrictEqual(JSON.parse(map.get(USER_STATE_KEY)).state,legacy);}
  assert.strictEqual(JSON.parse(map.get(USER_STATE_KEY)).ownerId,'legacy-unknown','restored state must retain its outgoing owner');
  assert(!ev.includes('navigate')); console.log('superseded '+supersede+': safe'); return;
 }
 let result=await signIn({expectedUserId:'user-a'});if(write) await write.catch(()=>{});await new Promise(r=>setImmediate(r));
 const primaryKept=JSON.stringify(JSON.parse(map.get(USER_STATE_KEY)).state)===JSON.stringify(legacy);
 console.log(JSON.stringify({conflict,result,owner:owner.current,primaryKept,pending:barrier.hasPending(),events:ev,keys:[...map.keys()]}));
 const failures=[]; const check=fn=>{try{fn()}catch(e){failures.push(e.message)}};
 if(cleanupFailure){assert.strictEqual(result,false);assert.strictEqual(owner.current,'legacy-unknown');assert.strictEqual(userStateRef.current,legacy);assert.strictEqual(rep,originalRep);assert.deepStrictEqual(JSON.parse(map.get(USER_STATE_KEY)).state,legacy);assert.strictEqual(JSON.parse(map.get(USER_STATE_KEY)).ownerId,'legacy-unknown');assert(ev.includes('rollback'));assert(!ev.includes('state:adopted')&&!ev.includes('navigate'));console.log('cleanup failure: outgoing owner and rep preserved');return;}
 if(!conflict){check(()=>assert.strictEqual(result,true));check(()=>assert.strictEqual(owner.current,'user-a'));check(()=>assert.strictEqual(userStateRef.current,account));check(()=>assert(ev.includes('status:synced')));check(()=>assert.strictEqual(rep,null));check(()=>assert(ev.includes('navigate')));check(()=>assert.strictEqual(JSON.parse(map.get(USER_STATE_KEY)).ownerId,'user-a'));check(()=>assert.deepStrictEqual(JSON.parse(map.get(USER_STATE_KEY)).state,account));if(existingCopy){check(()=>assert.strictEqual(map.get(LEGACY_BACKUP_KEY),primary,'existing old copy must remain byte-identical'));check(()=>assert.deepStrictEqual(JSON.parse(map.get(LEGACY_BACKUP_KEY+':preserved:1')).legacy,legacy,'outgoing data must be preserved separately'));}else check(()=>assert.deepStrictEqual(JSON.parse(map.get(LEGACY_BACKUP_KEY)).legacy,legacy));}
 check(()=>assert.strictEqual(primaryKept,conflict));check(()=>assert.strictEqual(barrier.hasPending(),false,'no failed sign-in write remains pending'));
 if(conflict){check(()=>assert(ev.some(e=>e.includes('archive unavailable'))));check(()=>assert(!ev.includes('retry:scheduled'),'refused snapshot is not scheduled for retry'));check(()=>assert.strictEqual(rep,originalRep,'active rep remains byte-identical'));check(()=>assert.strictEqual(map.get(LEGACY_BACKUP_KEY),primary));check(()=>assert.strictEqual(result,false,'sign-in must not report success when the account archive fails'));check(()=>assert(!ev.includes('navigate'),'sign-in must not navigate when the account archive fails'));}
 if(conflict){
  check(()=>assert.strictEqual(owner.current,'legacy-unknown','old cache owner must remain'));
  check(()=>assert.strictEqual(JSON.parse(map.get(USER_STATE_KEY)).ownerId,'legacy-unknown','persisted cache owner must remain'));
  check(()=>assert.strictEqual(userStateRef.current,legacy,'old in-memory state must remain'));
  check(()=>assert(!ev.includes('status:synced'),'failed sign-in must not report synced'));
  check(()=>assert.strictEqual(barrier.hasPending(),false,'failed sign-in write must not remain queued'));
  map.delete(LEGACY_BACKUP_KEY);
  await barrier.retry().catch(()=>{});
  check(()=>assert.deepStrictEqual(JSON.parse(map.get(USER_STATE_KEY)).state,legacy,'later retry must not write the refused snapshot'));
  check(()=>assert.strictEqual(JSON.parse(map.get(USER_STATE_KEY)).ownerId,'legacy-unknown','later retry must preserve the cache owner'));
 }
 if(conflict){const b=createPersistenceBarrier();b.markLoadSucceeded(); const bad=()=>{throw Error('refused')}; let retained=0; await b.runExact(bad).catch(()=>{}); const other=b.runExact(()=>{retained++}); await new Promise(r=>setImmediate(r)); b.discard(bad); await b.retry(); await other; check(()=>assert.strictEqual(retained,1,'unrelated queued write survives discard'));}
 if(failures.length) throw Error('Assertion failures:\n'+failures.map(message=>'- '+message).join('\n'));
}
const mode=process.argv[2];
if (!['serial','safety','cleanup','hang','before','after','live','copy-conflict'].includes(mode)) throw Error('Usage: node run.cjs serial|safety|cleanup|hang|before|after|live|copy-conflict');
(async()=>{await scenario(mode==='safety',mode==='cleanup',mode==='hang', ['before','after','live'].includes(mode)?mode:'',mode==='copy-conflict')})().catch(e=>{console.error(e);process.exitCode=1});
