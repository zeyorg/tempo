const fs=require('fs'), crypto=require('crypto'), assert=require('assert/strict'), Module=require('module');
const path=require('path');
const {createRequire}=Module, root=path.resolve(__dirname, '../..'), req=createRequire(path.join(root, 'package.json'));
const React=req('react'), ts=req('typescript'), constants=req('react-reconciler/constants');
global.IS_REACT_ACT_ENVIRONMENT=true;
let priority=constants.DefaultEventPriority;
const config={supportsMutation:true,isPrimaryRenderer:false,supportsPersistence:false,supportsHydration:false,now:Date.now,getRootHostContext:()=>({}),getChildHostContext:p=>p,getPublicInstance:x=>x,prepareForCommit:()=>null,resetAfterCommit:()=>{},createInstance:(type,props)=>({type,props,children:[]}),appendInitialChild:(p,c)=>p.children.push(c),finalizeInitialChildren:()=>false,shouldSetTextContent:()=>false,createTextInstance:text=>({text}),appendChildToContainer:(p,c)=>p.children.push(c),appendChild:(p,c)=>p.children.push(c),removeChildFromContainer:(p,c)=>p.children.splice(p.children.indexOf(c),1),removeChild:(p,c)=>p.children.splice(p.children.indexOf(c),1),clearContainer:p=>{p.children=[]},commitUpdate:(x,type,oldProps,newProps)=>{x.props=newProps},commitTextUpdate:(x,oldText,newText)=>{x.text=newText},scheduleTimeout:setTimeout,cancelTimeout:clearTimeout,noTimeout:-1,supportsMicrotasks:true,scheduleMicrotask:queueMicrotask,getCurrentUpdatePriority:()=>priority,setCurrentUpdatePriority:p=>priority=p,resolveUpdatePriority:()=>priority,resolveEventType:()=>null,resolveEventTimeStamp:()=>-1,trackSchedulerEvent:()=>{},shouldAttemptEagerTransition:()=>false,maySuspendCommit:()=>false,preloadInstance:()=>true,startSuspendingCommit:()=>{},suspendInstance:()=>{},waitForCommitToBeReady:()=>null,NotPendingTransition:null,HostTransitionContext:React.createContext(null),resetFormInstance:()=>{},requestPostPaintCallback:()=>{},bindToConsole:()=>{},detachDeletedInstance:()=>{}};
config.insertBefore=(p,c,b)=>{const i=p.children.indexOf(c);if(i>=0)p.children.splice(i,1);p.children.splice(p.children.indexOf(b),0,c)};config.insertInContainerBefore=config.insertBefore;
const R=req('react-reconciler')(config);
const files=[root+'/src/app/AppRoot.tsx',root+'/src/storage/index.ts',root+'/src/storage/userStateStore.ts',root+'/src/shared/lib/persistenceBarrier.ts',root+'/src/screens/RateSessionScreen.tsx'];
for(const f of files) console.log('SOURCE',f,crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'));
require.extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true,jsx:ts.JsxEmit.React}}).outputText,file);
const values=new Map();let pause=null;
const fake={getItem:async k=>values.get(k)??null,setItem:async(k,v)=>{if(k==='tempo_user_state'&&pause){const g=pause;pause=null;g.enter();await g.resume;}values.set(k,v)},removeItem:async k=>values.delete(k),getAllKeys:async()=>[...values.keys()]};
const load=Module._load;Module._load=function(request,parent,main){if(request==='expo-crypto')return {getRandomBytes:n=>crypto.randomBytes(n)};if(request==='react-native')return {Platform:{OS:'ios'}};if(parent?.filename.replace(/\\/g,'/').endsWith('/src/storage/index.ts')&&request==='@react-native-async-storage/async-storage')return {__esModule:true,default:fake};return load.call(this,request,parent,main)};
const storage=require(root+'/src/storage/index.ts');Module._load=load;
const {createPersistenceBarrier}=require(root+'/src/shared/lib/persistenceBarrier.ts');
const {mergeRepSave,decideRepSavePublication}=require(root+'/src/shared/lib/repSaveMerge.ts');
const {selectPendingRatingIntentForSave}=require(root+'/src/shared/lib/ratingIntent.ts');
const app=ts.createSourceFile(files[0],fs.readFileSync(files[0],'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const oldPath=require('path').join(__dirname,'scope-fixture.txt');
const old=ts.createSourceFile(oldPath,fs.readFileSync(oldPath,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
function find(node,name){if(ts.isVariableDeclaration(node)&&ts.isIdentifier(node.name)&&node.name.text===name&&node.initializer)return node.initializer;return ts.forEachChild(node,n=>find(n,name))}
function code(node,file){assert.ok(node);return ts.transpileModule('return ('+node.getText(file)+');',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText}
const saveCode=code(find(app,'handleSaveRating'),app), prefCode=code(find(app,'handleUpdatePreferences'),app), setCode=code(find(app,'setUserState'),app), publishCode=code(find(app,'setUserStateAndRef'),app), scopeCode=code(find(old,'scope'),old);
function bind(src,scope){return Function(...Object.keys(scope),src)(...Object.values(scope))}
const snapshot={sessions:[],onboardingComplete:true,preferences:{notificationsEnabled:true,trainingDays:[1,2,3],trainingTime:'07:00',hasFirstRealReturn:false,hasSeenOvertimeReassurance:false}};
const rep={id:'rep-1',type:'Focus',mode:'Moderate',depth:'Deep',startTime:1000000,endTime:1120000,durationSeconds:120,goal:'Focus rep',isManual:false,pauses:[]};
function gate(){let enter,release;const entered=new Promise(r=>enter=r),resume=new Promise(r=>release=r);return {enter,entered,resume,release}}
const tick=()=>new Promise(r=>setImmediate(r));

require.extensions['.tsx']=require.extensions['.ts'];
// shortcut: host controls replace native visuals, use a device test for actual touch delivery.
const visual=(name)=>function Visual(p){return React.createElement(name,p,p.children)};
const ui={Button:visual('Button'),Card:visual('Card'),IconButton:visual('IconButton'),Screen:visual('Screen'),StatLabel:visual('StatLabel'),TextField:visual('TextField')};
const oldLoad=Module._load;Module._load=function(request,parent,main){
 if(request==='react-native')return {Keyboard:{dismiss:()=>{}},Text:visual('Text'),View:visual('View'),Platform:{OS:'ios'}};
 if(request==='react-native-reanimated')return {__esModule:true,default:{View:visual('AnimatedView')},useSharedValue:v=>React.useRef({value:v}).current,useAnimatedStyle:f=>f(),withSequence:(...a)=>a[0],withSpring:v=>v,withTiming:v=>v};
 if(request==='lucide-react-native')return new Proxy({},{get:(_,k)=>visual(String(k))});
 if(parent?.filename.endsWith('RateSessionScreen.tsx')){
  if(request==='../components')return ui;
  if(request.includes('/MotionPressable'))return {MotionPressable:visual('MotionPressable')};
  if(request.includes('/ConfirmSheet'))return {ConfirmSheet:visual('ConfirmSheet')};
  if(request.includes('/Pill'))return {Pill:visual('Pill')};
  if(request.endsWith('/motion'))return {motion:{duration:{standard:1}},useReducedMotionPreference:()=>true};
 }
 return oldLoad.call(this,request,parent,main);
};
const {RateSession}=require(root+'/src/screens/RateSessionScreen.tsx');Module._load=oldLoad;
let tagNode;function seek(n){if(ts.isJsxAttribute(n)&&n.name.getText(app)==='onAddCustomTag')tagNode=n.initializer.expression;ts.forEachChild(n,seek)}seek(app);assert.ok(tagNode);const tagCode=code(tagNode,app);
const kind=process.argv[2];assert.ok(['tag','serial','safety','boundary'].includes(kind));
const timer=setTimeout(()=>{console.error('FAIL timeout 5000ms');process.exit(1)},5000);
(async()=>{
 const barrier=createPersistenceBarrier();barrier.markLoadSucceeded();const ownerIdRef={current:'owner-a'},persistenceBarrierRef={current:barrier};let errors=[],writes=[],saving;
 const syncChallengeProgress=state=>({state,newlyCompleted:[]}),nextSemanticEditTime=()=>1234567,stampLocalProfileEdits=(_p,n)=>n,latestProfileEditClock=()=>0;
 let rendered,latestScope,boundary=false,generation=0;const calls=[];
 function Host(){
  const [userState,setUserStateRaw]=React.useState(snapshot),userStateRef=React.useRef(userState);
  const prepareUserState=React.useCallback((previous,next)=>stampLocalProfileEdits(previous,next,nextSemanticEditTime(latestProfileEditClock(previous))),[]);
  const setUserStateAndRef=bind(publishCode,{useCallback:React.useCallback,userStateRef,setUserStateRaw});
  const setUserState=bind(setCode,{useCallback:React.useCallback,prepareUserState,userStateRef,setUserStateAndRef});
  // Production publishes the authority ref synchronously, not in a later effect.
  React.useEffect(()=>{const p=barrier.run(()=>storage.saveUserState(userState,ownerIdRef.current));writes.push(p);p.catch(e=>errors.push(e))},[userState]);
  const scope=bind(scopeCode,{snapshot:userState,rep,barrier,saveUserState:storage.saveUserState,pending:[],userStateRef,syncChallengeProgress,nextSemanticEditTime,stampLocalProfileEdits,latestProfileEditClock,reschedules:[]});
  Object.assign(scope,{mergeRepSave,decideRepSavePublication,selectPendingRatingIntentForSave,ownerIdRef,persistenceBarrierRef,setUserStateRaw,userStateRef,userState,prepareUserState,applyDailyReminderReconciliation:()=>Promise.resolve(true)});
  if(kind==='boundary'){const captured=generation;Object.assign(scope,{isAccountBoundaryInProgress:()=>boundary,ratingOperationGuard:()=>generation===captured&&!boundary,setActiveSession:(...args)=>calls.push(['setActiveSession',...args]),navigate:(...args)=>calls.push(['navigate',...args])});latestScope=scope;}
  const save=bind(saveCode,scope),onAddCustomTag=bind(tagCode,{setUserState});rendered=userState;
  return React.createElement(RateSession,{activeSession:rep,preferences:userState.preferences,onSave:(...args)=>{saving=save(...args)},onAddCustomTag,onBack:()=>{},onDiscardRep:()=>{}});
 }
 const container={children:[]},r=R.createContainer(container,1,null,false,null,'',e=>errors.push(e),e=>errors.push(e),e=>errors.push(e),null);
 function all(n=container){return [n,...(n.children||[]).flatMap(all)]}function text(n){return n.text??(n.children||[]).map(text).join('')}
 function one(pred){const xs=all().filter(pred);assert.equal(xs.length,1,'control count '+xs.length);return xs[0]}
 function button(label){return one(n=>n.type==='Button'&&text(n)===label)}
 await React.act(async()=>R.updateContainer(React.createElement(Host),r,null,null));await Promise.all(writes);writes=[];
 if(kind==='boundary'){
  const held=pause=gate();await React.act(async()=>{button('Save Rep').props.onPress();await tick()});await held.entered;
  boundary=true;generation++;held.release();await React.act(async()=>{await saving;await tick()});await Promise.all(writes);await tick();
  const callsA=calls.slice();boundary=false;generation++;
  const saveB=bind(saveCode,{...latestScope,activeSession:{...rep,id:'rep-2'},ratingOperationGuard:()=>true});
  await React.act(async()=>{await saveB('good');await tick()});await Promise.all(writes);await tick();
  const stored=JSON.parse(values.get('tempo_user_state')).state;const failures=[];
  for(const [name,actual,expected] of [['stored',stored.sessions.map(s=>s.id),['rep-1','rep-2']],['rendered',rendered.sessions.map(s=>s.id),['rep-1','rep-2']],['stale callback completion calls',callsA,[]]]){
   try{assert.deepEqual(actual,expected);console.log('PASS',name)}catch{console.error('FAIL',name,'actual',JSON.stringify(actual),'expected',JSON.stringify(expected));failures.push(name)}
  }
  assert.equal(errors.length,0,errors.map(String).join(';'));assert.deepEqual(failures,[],'boundary assertions');console.log('PASS boundary');clearTimeout(timer);return;
 }
 let held;
 if(kind!=='serial'){
  if(kind==='safety'){held=pause=gate();await React.act(async()=>{button('Save Rep').props.onPress();await tick()});await held.entered;console.log('HELD save write entered');}
  const add=one(n=>n.props?.accessibilityLabel==='Add a custom tag');assert.notEqual(add.props.disabled,true);await React.act(async()=>add.props.onPress());
  await React.act(async()=>one(n=>n.type==='TextField'&&n.props.placeholder==='e.g. Deep work').props.onChangeText('Novel tag'));
  const submit=button('Add');assert.notEqual(submit.props.disabled,true);await React.act(async()=>submit.props.onPress());
  assert.deepEqual(rendered.preferences.customReflectionTags,['Novel tag']);assert.ok(all().some(n=>n.type==='Text'&&text(n)==='Novel tag'));console.log('TAG visible in parent and screen before release');
  if(kind==='safety')held.release();
 }
 if(kind==='serial'){await React.act(async()=>{button('Save Rep').props.onPress();await tick()})}
 if(saving)await React.act(async()=>{await saving;await tick()});await Promise.all(writes);await tick();
 const stored=JSON.parse(values.get('tempo_user_state')).state;const result={renderedTags:rendered.preferences.customReflectionTags||[],storedTags:stored.preferences.customReflectionTags||[],renderedReps:rendered.sessions.length,storedReps:stored.sessions.length};console.log('RESULT',JSON.stringify(result));assert.equal(errors.length,0,errors.map(String).join(';'));
 if(kind !== 'tag'){assert.equal(result.renderedReps,1);assert.equal(result.storedReps,1)}
 if(kind !== 'serial'){const failures=[];for(const [name,value] of [['rendered',result.renderedTags],['persisted',result.storedTags]])try{assert.deepEqual(value,['Novel tag'])}catch{failures.push(name+' tag lost')}assert.deepEqual(failures,[],'preservation failures')}
 console.log('PASS',kind);clearTimeout(timer);
})().catch(e=>{clearTimeout(timer);console.error('FAIL',e.stack,e.errors?.map(x=>x.stack));process.exitCode=1});
