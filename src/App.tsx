import {useEffect,useRef,useState} from "react";
import {Heart,Wallet,Users,ShieldCheck,LogIn,LogOut,Gift,Loader2} from "lucide-react";
import {isSupabaseConfigured,supabase} from "./lib/supabase";

type WalletData={available_balance:number;lifetime_earned:number};
type RetryBatch={key:string;count:number};
const php=(v:number)=>new Intl.NumberFormat("en-PH",{style:"currency",currency:"PHP",minimumFractionDigits:2,maximumFractionDigits:4}).format(v);

export default function App(){
 const [email,setEmail]=useState("");
 const [password,setPassword]=useState("");
 const [signupReferral,setSignupReferral]=useState("");
 const [session,setSession]=useState<any>(null);
 const [wallet,setWallet]=useState<WalletData|null>(null);
 const [adminData,setAdminData]=useState<any>(null);
 const [adminError,setAdminError]=useState("");
 const [adminLoading,setAdminLoading]=useState(false);
 const [refCode,setRefCode]=useState("");
 const [notice,setNotice]=useState("Connect Supabase to activate accounts and server-confirmed rewards.");
 const [busy,setBusy]=useState(false);
 const [localTaps,setLocalTaps]=useState(0);
 const [pendingTaps,setPendingTaps]=useState(0);
 const [acceptedTaps,setAcceptedTaps]=useState(0);
 const [sessionReady,setSessionReady]=useState(false);
 const pendingRef=useRef(0);
 const visitTapsRef=useRef(0);
 const tapSessionRef=useRef("");
 const lastBatchAtRef=useRef(0);
 const retryRef=useRef<RetryBatch|null>(null);
 const flushBusyRef=useRef(false);

 async function refresh(id:string){
  if(!supabase)return;
  const [{data:w},{data:p}]=await Promise.all([
   supabase.from("wallets").select("available_balance,lifetime_earned").eq("user_id",id).maybeSingle(),
   supabase.from("profiles").select("referral_code").eq("id",id).maybeSingle()
  ]);
  setWallet(w as WalletData|null);
  setRefCode(p?.referral_code??"");
 }

 useEffect(()=>{
  if(!supabase)return;
  supabase.auth.getSession().then(({data})=>{
   setSession(data.session);
   if(data.session?.user)void refresh(data.session.user.id);
  });
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,next)=>{
   setSession(next);
   if(next?.user)window.setTimeout(()=>void refresh(next.user.id),0);
   else{setWallet(null);setRefCode("");}
  });
  return()=>subscription.unsubscribe();
 },[]);

 useEffect(()=>{
  const userId=session?.user?.id;
  if(!supabase||!userId){setAdminData(null);setAdminError("");return;}
  let cancelled=false;
  setAdminLoading(true);
  supabase.functions.invoke("admin-dashboard",{body:{}})
   .then(({data,error})=>{
    if(cancelled)return;
    if(error){setAdminData(null);setAdminError(error.message||"Admin access unavailable.");}
    else if(data?.role){setAdminData(data);setAdminError("");}
    else{setAdminData(null);setAdminError(data?.error||"Admin access unavailable.");}
   })
   .catch((error)=>{if(!cancelled){setAdminData(null);setAdminError(error?.message||"Could not load admin dashboard.");}})
   .finally(()=>{if(!cancelled)setAdminLoading(false);});
  return()=>{cancelled=true;};
 },[session?.user?.id]);

 // Keep rapid tap input in refs; publish counter changes at a steady cadence instead of
 // forcing the entire dashboard to render for every physical tap.
 useEffect(()=>{
  const ticker=window.setInterval(()=>{
   setPendingTaps(current=>current===pendingRef.current?current:pendingRef.current);
   setLocalTaps(current=>current===visitTapsRef.current?current:visitTapsRef.current);
  },100);
  return()=>window.clearInterval(ticker);
 },[]);

 useEffect(()=>{
  const userId=session?.user?.id;
  if(!supabase||!userId){
   tapSessionRef.current="";
   pendingRef.current=0;
   retryRef.current=null;
   setPendingTaps(0);
   setSessionReady(false);
   return;
  }
  let cancelled=false;
  let timer:number|undefined;
  async function begin(){
   setSessionReady(false);
   const {data,error}=await supabase!.functions.invoke("start-tap-session",{body:{}});
   if(cancelled)return;
   if(error||!data?.session_id){
    setNotice(error?.message??"Could not start a secure tap session. Please retry.");
    return;
   }
   tapSessionRef.current=data.session_id;
   lastBatchAtRef.current=Date.now();
   setSessionReady(true);
   setNotice("Secure tap session active. Your accepted taps are credited by the server.");
   timer=window.setInterval(()=>void flush(),1000);
  }
  async function flush(){
   if(cancelled||flushBusyRef.current||!tapSessionRef.current||pendingRef.current<1)return;
   let batch=retryRef.current;
   if(!batch){
    // Keep a safety margin for network and clock differences. Server independently validates cadence.
    const eligible=Math.min(100,Math.floor((Date.now()-lastBatchAtRef.current)/120));
    const count=Math.min(pendingRef.current,eligible);
    if(count<1)return;
    batch={key:crypto.randomUUID(),count};
    retryRef.current=batch;
   }
   flushBusyRef.current=true;
   try{
    const {data,error}=await supabase!.functions.invoke("record-taps",{body:{
     session_id:tapSessionRef.current,idempotency_key:batch.key,taps:batch.count
    }});
    if(error){
     setNotice("Tap batch not confirmed yet. Retrying safely; your balance has not been assumed.");
     return;
    }
    if(data?.accepted===true){
     pendingRef.current=Math.max(0,pendingRef.current-batch.count);
     setPendingTaps(pendingRef.current);
     setAcceptedTaps(n=>n+Number(data.accepted_taps??batch!.count));
     retryRef.current=null;
     lastBatchAtRef.current=Date.now();
     setNotice("Server confirmed "+Number(data.accepted_taps??batch.count)+" taps. Your wallet is updated.");
     await refresh(userId);
    }else if(data?.reason==="session_expired"){
     const restarted=await supabase!.functions.invoke("start-tap-session",{body:{}});
     if(!restarted.error&&restarted.data?.session_id){
      tapSessionRef.current=restarted.data.session_id;
      lastBatchAtRef.current=Date.now();
      retryRef.current=null;
      setNotice("Tap session renewed. Pending taps will be submitted for verification.");
     }else{
      setNotice("Tap session expired. Please refresh the page and sign in again.");
     }
    }else{
     // A rate-limit rejection is not credited. Keep the pending batch and retry after more elapsed time.
     setNotice(data?.reason==="tap_rate_exceeded"?"Taps are arriving too quickly. Waiting before the next verified batch.":"Tap batch was not accepted: "+String(data?.reason??"unknown reason"));
    }
   }finally{
    flushBusyRef.current=false;
   }
  }
  void begin();
  return()=>{
   cancelled=true;
   if(timer!==undefined)window.clearInterval(timer);
   tapSessionRef.current="";
   retryRef.current=null;
   flushBusyRef.current=false;
  };
 },[session?.user?.id]);

 async function authenticate(mode:"signup"|"signin"){
  if(!supabase){setNotice("Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in hosting settings.");return;}
  if(!email||!password){setNotice("Enter your email and password first.");return;}
  setBusy(true);
  const result=mode==="signup"
   ?await supabase.auth.signUp({email,password,options:{data:{referral_code:signupReferral.trim().toUpperCase()||null}}})
   :await supabase.auth.signInWithPassword({email,password});
  setBusy(false);
  setNotice(result.error?.message??(mode==="signup"?"Account created. Check your email if confirmation is enabled.":"Signed in."));
 }
 async function signOut(){
  if(!supabase)return;
  setBusy(true);
  try{
   const {error}=await supabase.auth.signOut({scope:"local"});
   const sessionAlreadyMissing=!!error&&(
    error.name==="AuthSessionMissingError"||
    /auth session missing|session missing/i.test(error.message)
   );
   if(error&&!sessionAlreadyMissing){
    setNotice("Sign out failed: "+error.message);
    return;
   }
   // A missing session means there is nothing left to revoke. Clear app state anyway.
   setSession(null);
   setWallet(null);
   setRefCode("");
   setAdminData(null);
   setAdminError("");
   setNotice("Signed out on this device. You can safely refresh this page.");
  }catch(error){
   const message=error instanceof Error?error.message:"";
   if(/auth session missing|session missing/i.test(message)){
    setSession(null);
    setWallet(null);
    setRefCode("");
    setAdminData(null);
    setAdminError("");
    setNotice("Signed out on this device. You can safely refresh this page.");
   }else{
    setNotice("Sign out failed: "+(message||"Please check your connection and try again."));
   }
  }finally{
   setBusy(false);
  }
 }
 function heartTap(){
  if(!session?.user){setNotice("Sign in first. Guest taps are never credited.");return;}
  if(!sessionReady){setNotice("Your secure tap session is starting. Please wait a moment.");return;}
  pendingRef.current+=1;
  visitTapsRef.current+=1;
  if(typeof navigator!=="undefined"&&"vibrate" in navigator)navigator.vibrate?.(8);
 }

 return <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
  <header className="flex items-center justify-between">
   <div className="flex items-center gap-3"><div className="rounded-2xl bg-rose-600 p-3 text-white"><Heart fill="currentColor"/></div><div><h1 className="text-2xl font-black">LikeToCash</h1><p className="text-xs text-rose-600">Every tap counts.</p></div></div>
   {session?<button disabled={busy} onClick={()=>void signOut()} className="flex items-center gap-2 rounded-xl border bg-white px-3 py-2 text-sm disabled:opacity-50"><LogOut size={16}/>{busy?"Signing out…":"Sign out"}</button>:<span className="text-sm text-gray-500">Heart Tap Rewards</span>}
  </header>

  {session&&adminData?.role==="admin"&&<section className="mt-6 panel p-5 sm:p-7">
   <div className="flex flex-wrap items-center justify-between gap-3">
    <div><p className="text-xs font-bold uppercase tracking-wide text-rose-600">Administration</p><h2 className="text-2xl font-black">Admin dashboard</h2><p className="text-sm text-gray-500">Secure account overview and platform monitoring.</p></div>
    {adminData?<span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">{String(adminData.role).toUpperCase()} ACCESS</span>:adminLoading?<span className="text-sm text-gray-500">Checking admin access…</span>:null}
   </div>
   {adminData?.metrics?<>
    <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3">
     {[
      ["Total users",adminData.metrics.totalUsers],
      ["Tap batches",adminData.metrics.tapBatches],
      ["Lifetime earned",php(adminData.metrics.lifetimeEarned)],
      ["Available wallet funds",php(adminData.metrics.availableBalance)],
      ["Pending withdrawals",php(adminData.metrics.pendingWithdrawal)],
      ["Platform reserve",php(adminData.metrics.platformReserve)]
     ].map(([label,value])=><div key={String(label)} className="rounded-xl bg-rose-50 p-4"><p className="text-xs text-gray-500">{label}</p><p className="mt-1 break-words text-xl font-black">{value}</p></div>)}
    </div>
    <div className="mt-5"><div className="flex items-center justify-between"><h3 className="font-bold">Withdrawal requests</h3><span className="text-xs text-gray-500">{adminData.metrics.pendingRequests} pending</span></div>
     <div className="mt-2 space-y-2">
      {(adminData.withdrawals??[]).length===0?<p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-500">No withdrawal requests yet.</p>:(adminData.withdrawals??[]).map((item:any)=><div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"><div><p className="font-semibold">{php(item.amount)}</p><p className="text-xs text-gray-500">{new Date(item.requestedAt).toLocaleString()}</p></div><span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-bold">{item.status}</span></div>)}
     </div>
    </div>
    <p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Read-only admin preview. Withdrawal approvals and real payouts remain disabled until secure payout workflows and full testing are completed.</p>
   </>:adminError?<p className="mt-4 rounded-lg bg-gray-50 p-3 text-sm text-gray-600">This account does not have admin dashboard access. {adminError}</p>:null}
  </section>}
\n  <section className="mt-7 grid gap-4 md:grid-cols-[1.3fr_.7fr]">
   <div className="panel p-5 sm:p-7">
    <div className="flex justify-between"><div><p className="text-sm font-bold text-rose-600">AVAILABLE BALANCE</p><h2 className="mt-1 text-3xl font-black">{php(Number(wallet?.available_balance??0))}</h2><p className="text-sm text-gray-500">Lifetime earned: {php(Number(wallet?.lifetime_earned??0))}</p></div><Wallet className="text-rose-500" size={34}/></div>
    <div className="my-5 rounded-2xl bg-gradient-to-br from-rose-600 to-pink-500 p-6 text-center text-white">
     <p className="font-semibold">TAP THE HEART</p>
     <button aria-label="Tap heart" aria-describedby="tap-help" disabled={!session||!sessionReady} onPointerDown={event=>{event.preventDefault();heartTap();}} onClick={event=>{if(event.detail===0)heartTap();}} className="tap-button mx-auto my-4 flex h-36 w-36 items-center justify-center rounded-full border-8 border-white/30 bg-white/15 shadow-xl disabled:opacity-50"><Heart className="tap-heart" size={78} fill="white"/></button>
     <span id="tap-help" className="sr-only">Tap or press Enter or Space to record a tap.</span>
     <p className="text-2xl font-black">{acceptedTaps.toLocaleString()} <span className="text-base font-medium">verified taps</span></p>
     <p className="mt-1 text-xs text-rose-100" aria-live="polite">{pendingTaps.toLocaleString()} pending · {localTaps.toLocaleString()} taps this visit</p>
     <p className="mt-2 text-xs text-rose-100">{sessionReady?"Secure session active":session?"Starting secure session…":"Sign in to start tapping"}</p>
    </div>
    <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">₱0.0001 per valid server-accepted tap. No daily cap; anti-bot rate limits still apply.</div>
   </div>

   <aside className="space-y-4">
    <div className="panel p-5"><div className="flex items-center gap-2 font-bold"><Users className="text-rose-500"/>Referral program</div><p className="mt-2 text-sm text-gray-600">Additional commissions: 70% Level 1 and 30% Level 2. Missing referral levels are assigned to the platform reserve.</p><p className="mt-3 rounded-lg bg-rose-50 p-3 text-xs text-gray-500">YOUR REFERRAL CODE<strong className="mt-1 block font-mono text-base text-gray-900">{refCode||"Sign in to view"}</strong></p></div>
    <div className="panel p-5"><div className="flex items-center gap-2 font-bold"><Gift className="text-rose-500"/>Withdrawals</div><p className="mt-2 text-sm text-gray-600">Minimum ₱100. Admin review required before payout.</p><button disabled className="mt-3 w-full rounded-xl bg-gray-100 px-4 py-3 text-sm font-semibold text-gray-400">Not enabled yet</button></div>
    <div className="panel p-5"><div className="flex items-center gap-2 font-bold"><ShieldCheck className="text-rose-500"/>Reward protection</div><p className="mt-2 text-sm text-gray-600">Tap batches are authenticated, session-bound, rate-checked, idempotent, and credited in one database transaction.</p></div>
   </aside>
  </section>

  {!session&&<section className="panel mt-5 p-5">
   <h3 className="font-bold">Create account or sign in</h3>
   <div className="mt-3 grid gap-3 sm:grid-cols-2">
    <input className="rounded-xl border px-3 py-3" type="email" placeholder="Email address" value={email} onChange={e=>setEmail(e.target.value)}/>
    <input className="rounded-xl border px-3 py-3" type="password" placeholder="Password (8+ characters)" value={password} onChange={e=>setPassword(e.target.value)}/>
   </div>
   <input className="mt-3 w-full rounded-xl border px-3 py-3" placeholder="Referral code (optional)" value={signupReferral} onChange={e=>setSignupReferral(e.target.value.toUpperCase())}/>
   <div className="mt-3 flex flex-wrap gap-2">
    <button disabled={busy} onClick={()=>void authenticate("signup")} className="rounded-xl bg-rose-600 px-5 py-3 font-bold text-white">{busy?<Loader2 className="inline animate-spin" size={16}/>:null} Create account</button>
    <button disabled={busy} onClick={()=>void authenticate("signin")} className="rounded-xl border px-5 py-3 font-bold"><LogIn className="mr-2 inline" size={16}/>Sign in</button>
   </div>
  </section>}

  <p role="status" className="mt-4 rounded-xl border border-rose-100 bg-white p-3 text-sm text-gray-600">{notice}</p>
  {!isSupabaseConfigured&&<p className="mt-3 text-center text-xs font-bold text-amber-700">Setup required: Supabase environment variables are not configured.</p>}
  <footer className="py-8 text-center text-xs text-gray-400">LikeToCash · PHP rewards · Withdrawals remain disabled pending payout and full security testing.</footer>
 </main>;
}
