import {useEffect,useRef,useState} from "react";
import {Heart,Wallet,Users,ShieldCheck,LogIn,LogOut,Loader2,Home,MousePointerClick,Menu,X,LayoutDashboard,Gift,Newspaper,TrendingUp,Bell,Trophy,History,RefreshCw,AlertTriangle} from "lucide-react";
import {isSupabaseConfigured,supabase} from "./lib/supabase";

type WalletData={available_balance:number;lifetime_earned:number;pending_withdrawal:number};
type RetryBatch={key:string;count:number};
const php=(v:number)=>new Intl.NumberFormat("en-PH",{style:"currency",currency:"PHP",minimumFractionDigits:2,maximumFractionDigits:4}).format(v);

type HeartParticle={id:number;x:number;y:number;dx:number;rise:number;size:number};

function TapHeartButton({disabled,onTap}:{disabled:boolean;onTap:()=>void}){
 const [burst,setBurst]=useState(0);
 const [particles,setParticles]=useState<HeartParticle[]>([]);
 const particleId=useRef(0);
 function animate(x:number,y:number){
  setBurst(value=>value+1);
  const next=Array.from({length:3},()=>{
   const id=++particleId.current;
   return {id,x,y,dx:(Math.random()-.5)*90,rise:85+Math.random()*65,size:24+Math.random()*18};
  });
  setParticles(current=>[...current,...next].slice(-18));
  window.setTimeout(()=>{
   const expired=new Set(next.map(item=>item.id));
   setParticles(current=>current.filter(item=>!expired.has(item.id)));
  },1150);
 }
 return <button aria-label="Tap heart" aria-describedby="tap-help" disabled={disabled}
  onPointerDown={event=>{event.preventDefault();const rect=event.currentTarget.getBoundingClientRect();animate(((event.clientX-rect.left)/rect.width)*100,((event.clientY-rect.top)/rect.height)*100);onTap();}}
  onClick={event=>{if(event.detail===0){animate(50,50);onTap();}}}
  className="tap-button mx-auto my-5 flex h-36 w-36 items-center justify-center rounded-full border-8 border-white/30 bg-white/15 shadow-xl disabled:opacity-50">
  <Heart key={burst} className="tap-heart" size={78} fill="white"/>
  {particles.map(item=><span key={item.id} className="heart-particle" aria-hidden="true" style={{left:item.x+"%",top:item.y+"%",fontSize:item.size+"px","--dx":item.dx+"px","--rise":item.rise+"px"} as React.CSSProperties}>♥</span>)}
 </button>;
}

export default function App(){
 const [email,setEmail]=useState("");
 const [password,setPassword]=useState("");
 const [fullName,setFullName]=useState("");
 const [nickname,setNickname]=useState("");
 const [profileData,setProfileData]=useState<{full_name:string|null;nickname:string|null;user_id:string|null}>({full_name:null,nickname:null,user_id:null});
 const [signupReferral,setSignupReferral]=useState("");
 const [referralLinkCopied,setReferralLinkCopied]=useState(false);
 const [session,setSession]=useState<any>(null);
 const [wallet,setWallet]=useState<WalletData|null>(null);
 const [adminData,setAdminData]=useState<any>(null);
 const [adminError,setAdminError]=useState("");
 const [adminLoading,setAdminLoading]=useState(false);
 const [refCode,setRefCode]=useState("");
 const [notice,setNotice]=useState("Connect Supabase to activate accounts and server-confirmed rewards.");
 const [busy,setBusy]=useState(false);
 const [activeView,setActiveView]=useState<"dashboard"|"referrals"|"withdrawals"|"security"|"admin"|"offers"|"insights"|"history"|"notifications"|"leaderboard">("dashboard");
 const [mobileNavOpen,setMobileNavOpen]=useState(false);
 const [userTransactions,setUserTransactions]=useState<any[]>([]);
 const [userNotifications,setUserNotifications]=useState<any[]>([]);
 const [leaderboardRows,setLeaderboardRows]=useState<any[]>([]);
 const [achievementRows,setAchievementRows]=useState<any[]>([]);
 const [leaderboardPeriod,setLeaderboardPeriod]=useState<"daily"|"weekly"|"monthly"|"all_time">("weekly");
 const [isOnline,setIsOnline]=useState(typeof navigator==="undefined"?true:navigator.onLine);
 const [activityLoading,setActivityLoading]=useState(false);
 const [pendingTaps,setPendingTaps]=useState(0);

 const [dailyTapCount,setDailyTapCount]=useState(0);
 const [sessionReady,setSessionReady]=useState(false);
 const [withdrawalAmount,setWithdrawalAmount]=useState("100");
 const [gcashName,setGcashName]=useState("");
 const [gcashNumber,setGcashNumber]=useState("");
 const [withdrawalRows,setWithdrawalRows]=useState<any[]>([]);
 const [withdrawalBusy,setWithdrawalBusy]=useState(false);
 const [adminWithdrawalFilter,setAdminWithdrawalFilter]=useState<"pending"|"approved"|"rejected"|"paid">("pending");
 const [adminPayoutReference,setAdminPayoutReference]=useState("");
 const [adminWithdrawalNote,setAdminWithdrawalNote]=useState("");
 const [popup,setPopup]=useState<{title:string;message:string;kind:"success"|"error"|"info"}|null>(null);
 const [promoCodeInput,setPromoCodeInput]=useState("");
 const [promoTapValue,setPromoTapValue]=useState("10000");
 const [promoRewardType,setPromoRewardType]=useState("taps");
 const [promoMultiplier,setPromoMultiplier]=useState("2");
 const [promoAutoTapMinutes,setPromoAutoTapMinutes]=useState("30");
 const [tapMultiplier,setTapMultiplier]=useState(1);
 const [tapMultiplierExpiresAt,setTapMultiplierExpiresAt]=useState<string|null>(null);
 const [autoTapExpiresAt,setAutoTapExpiresAt]=useState<string|null>(null);
 const [promoSlots,setPromoSlots]=useState("1");
 const [promoDurationHours,setPromoDurationHours]=useState("24");
 const [promoCodes,setPromoCodes]=useState<any[]>([]);
 const [promoBusy,setPromoBusy]=useState(false);
 const [createdPromoCode,setCreatedPromoCode]=useState<any>(null);
 const showFeedback=(title:string,message:string,kind:"success"|"error"|"info"="info")=>{
  setNotice(message);
  setPopup({title,message,kind});
 };
 const adsenseClient=((import.meta.env.VITE_ADSENSE_CLIENT_ID as string|undefined)?.trim()||"ca-pub-8391063969377098");
 const adsenseSlot=(import.meta.env.VITE_ADSENSE_UPDATES_SLOT_ID as string|undefined)?.trim();
 const pendingRef=useRef(0);
 const queuePersistTimerRef=useRef<number|undefined>(undefined);
 const tapSessionRef=useRef("");
 const lastBatchAtRef=useRef(0);
 const retryRef=useRef<RetryBatch|null>(null);
 const flushBusyRef=useRef(false);
 const lastWalletSyncAtRef=useRef(0);
 function persistTapQueue(userId:string){
  try{
   localStorage.setItem("liketocash:tap-queue:"+userId,JSON.stringify({pending:pendingRef.current,retry:retryRef.current}));
  }catch{
   // Keep tapping available if browser storage is disabled.
  }
 }
 function scheduleTapQueueSave(userId:string){
  if(queuePersistTimerRef.current!==undefined)window.clearTimeout(queuePersistTimerRef.current);
  queuePersistTimerRef.current=window.setTimeout(()=>{
   queuePersistTimerRef.current=undefined;
   persistTapQueue(userId);
  },250);
 }
 async function refreshDailyTapCount(){
  if(!supabase)return;
  const {data,error}=await supabase.rpc("get_my_daily_tap_count");
  if(!error)setDailyTapCount(Number(data??0));
 }

 async function refreshWallet(id:string){
  if(!supabase)return;
  const {data,error}=await supabase.from("wallets").select("available_balance,lifetime_earned,pending_withdrawal").eq("user_id",id).maybeSingle();
  if(!error)setWallet(data as WalletData|null);
  lastWalletSyncAtRef.current=Date.now();
 }
 async function refreshProfile(id:string){
  if(!supabase)return;
  const {data}=await supabase.from("profiles").select("referral_code,full_name,nickname,user_id,active_tap_multiplier,tap_multiplier_expires_at,auto_tap_expires_at").eq("id",id).maybeSingle();
  setRefCode(data?.referral_code??"");
  setProfileData({full_name:data?.full_name??null,nickname:data?.nickname??null,user_id:data?.user_id??null});
  const multiplierActive=!!data?.tap_multiplier_expires_at&&new Date(data.tap_multiplier_expires_at).getTime()>Date.now();
  setTapMultiplier(multiplierActive?Number(data.active_tap_multiplier??1):1);
  setTapMultiplierExpiresAt(multiplierActive?data.tap_multiplier_expires_at:null);
  setAutoTapExpiresAt(data?.auto_tap_expires_at&&new Date(data.auto_tap_expires_at).getTime()>Date.now()?data.auto_tap_expires_at:null);
 }
 async function refresh(id:string){
  await Promise.all([refreshWallet(id),refreshProfile(id)]);
 }

 useEffect(()=>{
  const flushQueuedTapSave=()=>{
   if(queuePersistTimerRef.current===undefined)return;
   window.clearTimeout(queuePersistTimerRef.current);
   queuePersistTimerRef.current=undefined;
   const userId=session?.user?.id;
   if(userId)persistTapQueue(userId);
  };
  window.addEventListener("pagehide",flushQueuedTapSave);
  document.addEventListener("visibilitychange",flushQueuedTapSave);
  return()=>{window.removeEventListener("pagehide",flushQueuedTapSave);document.removeEventListener("visibilitychange",flushQueuedTapSave);};
 },[session?.user?.id]);

 useEffect(()=>{
  const incomingReferral=new URLSearchParams(window.location.search).get("ref");
  if(incomingReferral)setSignupReferral(incomingReferral.trim().toUpperCase());
 },[]);

 useEffect(()=>{
  if(!supabase)return;
  supabase.auth.getSession().then(({data})=>{
   setSession(data.session);
   if(data.session?.user)void refresh(data.session.user.id);
  });
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,next)=>{
   setSession(next);
   if(next?.user)window.setTimeout(()=>void refresh(next.user.id),0);
   else{setWallet(null);setRefCode("");setProfileData({full_name:null,nickname:null,user_id:null});setTapMultiplier(1);setTapMultiplierExpiresAt(null);setAutoTapExpiresAt(null);}
  });
  return()=>subscription.unsubscribe();
 },[]);

 // The database function enforces one ₱0.50 login reward per Manila calendar day.
 useEffect(()=>{
  const userId=session?.user?.id;
  if(!supabase||!userId)return;
  let cancelled=false;
  (async()=>{
   const {error}=await supabase!.rpc("claim_daily_login_reward");
   if(cancelled)return;
   if(error){
    console.error("Automatic daily login reward could not be confirmed:",error.message);
    return;
   }
   // Credit happens automatically in the database once per Manila calendar day.
   // Keep the login flow quiet; only refresh the wallet after the server responds.
   await refreshWallet(userId);
  })();
  return()=>{cancelled=true;};
 },[session?.user?.id]);

 // Load AdSense only on the separate Updates & Offers page, never on the tap-game screen.
 useEffect(()=>{
  if(activeView!=="offers"||!adsenseClient||!adsenseSlot)return;
  const scriptId="liketocash-adsense-script";
  if(!document.getElementById(scriptId)){
   const script=document.createElement("script");
   script.id=scriptId;
   script.async=true;
   script.crossOrigin="anonymous";
   script.src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client="+encodeURIComponent(adsenseClient);
   document.head.appendChild(script);
  }
  const timer=window.setTimeout(()=>{
   try{
    const adWindow=window as any;
    if(!adWindow.adsbygoogle)adWindow.adsbygoogle=[];
    adWindow.adsbygoogle.push({});
   }catch(error){console.warn("AdSense slot could not be initialized.",error);}
  },0);
  return()=>window.clearTimeout(timer);
 },[activeView,adsenseClient,adsenseSlot]);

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
  },250);
  return()=>window.clearInterval(ticker);
 },[]);

 useEffect(()=>{
  if(!session?.user?.id)return;
  const dayFormatter=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Manila",year:"numeric",month:"2-digit",day:"2-digit"});
  let currentDay=dayFormatter.format(new Date());
  const timer=window.setInterval(()=>{
   const nextDay=dayFormatter.format(new Date());
   if(nextDay!==currentDay){
    currentDay=nextDay;
    void refreshDailyTapCount();
   }
  },30000);
  return()=>window.clearInterval(timer);
 },[session?.user?.id]);

 useEffect(()=>{
  const userId=session?.user?.id;
  if(!supabase||!userId){
   tapSessionRef.current="";
   pendingRef.current=0;
   retryRef.current=null;
   setPendingTaps(0);
   setDailyTapCount(0);
   setSessionReady(false);
   return;
  }
  let cancelled=false;
  try{
   const saved=JSON.parse(localStorage.getItem("liketocash:tap-queue:"+userId)||"null");
   const savedPending=Number(saved?.pending);
   pendingRef.current=Number.isSafeInteger(savedPending)&&savedPending>0?Math.min(savedPending,1000000):0;
   const savedRetry=saved?.retry;
   retryRef.current=savedRetry&&typeof savedRetry.key==="string"&&Number.isSafeInteger(savedRetry.count)&&savedRetry.count>0&&savedRetry.count<=100&&savedRetry.count<=pendingRef.current
    ?{key:savedRetry.key,count:savedRetry.count}:null;
  }catch{
   pendingRef.current=0;
   retryRef.current=null;
  }
  setPendingTaps(pendingRef.current);
  void refreshDailyTapCount();
  let timer:number|undefined;
  let startingSession=false;
  async function begin(){
   if(cancelled||startingSession||!navigator.onLine)return;
   startingSession=true;
   setSessionReady(false);
   try{
    const {data,error}=await supabase!.functions.invoke("start-tap-session",{body:{}});
    if(cancelled)return;
    if(error||!data?.session_id){
     setNotice("Offline or reconnecting. Auto taps are being saved on this device and will sync when internet returns.");
     return;
    }
    tapSessionRef.current=data.session_id;
    lastBatchAtRef.current=Date.now();
    setSessionReady(true);
    setNotice("Secure tap session active. Offline auto taps will sync when your connection returns.");
   }finally{
    startingSession=false;
   }
  }
  async function flush(){
   if(cancelled||!navigator.onLine||flushBusyRef.current||!tapSessionRef.current||pendingRef.current<1)return;
   let batch=retryRef.current;
   if(!batch){
    // Keep a safety margin for network and clock differences. Server independently validates cadence.
    const eligible=Math.min(100,Math.floor((Date.now()-lastBatchAtRef.current)/120));
    const count=Math.min(pendingRef.current,eligible);
    if(count<1)return;
    batch={key:crypto.randomUUID(),count};
    retryRef.current=batch;
    persistTapQueue(userId);
   }
   flushBusyRef.current=true;
   try{
    const {data,error}=await supabase!.functions.invoke("record-taps",{body:{
     session_id:tapSessionRef.current,idempotency_key:batch.key,taps:batch.count
    }});
    if(error){
     showFeedback("Connection interrupted","Your taps are saved and will be retried safely. No unconfirmed reward has been added.","info");
     return;
    }
    if(data?.accepted===true){
     pendingRef.current=Math.max(0,pendingRef.current-batch.count);
     setPendingTaps(pendingRef.current);
     const acceptedCount=Number(data.accepted_taps??batch!.count);
     if(data.duplicate)void refreshDailyTapCount();
     else setDailyTapCount(current=>current+acceptedCount);
     retryRef.current=null;
     persistTapQueue(userId);
     lastBatchAtRef.current=Date.now();
     const playerReward=Number(data.player_reward??0);
     if(!data.duplicate&&Number.isFinite(playerReward)&&playerReward>=0){
      setWallet(current=>current?{
       ...current,
       available_balance:Number(current.available_balance??0)+playerReward,
       lifetime_earned:Number(current.lifetime_earned??0)+playerReward
      }:current);
     }
     // Reconcile authoritative wallet data at most once per minute, or immediately on an idempotent retry.
     if(data.duplicate||Date.now()-lastWalletSyncAtRef.current>=60000)await refreshWallet(userId);
     setNotice("Server confirmed "+Number(data.accepted_taps??batch.count)+" taps. Your wallet is updated.");
    }else if(data?.reason==="session_expired"){
     const restarted=await supabase!.functions.invoke("start-tap-session",{body:{}});
     if(!restarted.error&&restarted.data?.session_id){
      tapSessionRef.current=restarted.data.session_id;
      lastBatchAtRef.current=Date.now();
      retryRef.current=null;
      showFeedback("Tap session restored","Your saved pending taps will be submitted for verification.","success");
     }else{
      showFeedback("Session expired","Please refresh the page and sign in again. Your saved pending taps remain on this device.","error");
     }
    }else{
     // A rate-limit rejection is not credited. Keep the pending batch and retry after more elapsed time.
     showFeedback("Tap verification",data?.reason==="tap_rate_exceeded"?"Taps are arriving too quickly. Please slow down while verification catches up.":"Your tap batch wasn't accepted: "+String(data?.reason??"unknown reason"),"error");
    }
   }finally{
    flushBusyRef.current=false;
   }
  }
  void begin();
  // Retry session creation and queued-batch delivery after network interruptions.
  timer=window.setInterval(()=>{
   if(!navigator.onLine)return;
   if(!tapSessionRef.current)void begin();
   else void flush();
  },5000);
  const handleOnline=()=>{if(!tapSessionRef.current)void begin();else void flush();};
  window.addEventListener("online",handleOnline);
  return()=>{
   cancelled=true;
   window.removeEventListener("online",handleOnline);
   if(timer!==undefined)window.clearInterval(timer);
   tapSessionRef.current="";
   retryRef.current=null;
   flushBusyRef.current=false;
  };
 },[session?.user?.id]);

 async function authenticate(mode:"signup"|"signin"){
  if(!supabase){showFeedback("Setup required","The app connection is not configured yet. Please contact the administrator.","error");return;}
  if(!email||!password){showFeedback("Missing information","Enter your email and password to continue.","info");return;}
  if(mode==="signup"&&(!fullName.trim()||!nickname.trim())){showFeedback("Complete your profile","Enter your complete name and nickname before creating an account.","info");return;}
  if(mode==="signup"&&(fullName.trim().length>120||nickname.trim().length>30)){showFeedback("Check your name","Complete name must be 120 characters or less and nickname 30 characters or less.","error");return;}
  setBusy(true);
  const result=mode==="signup"
   ?await supabase.auth.signUp({email,password,options:{data:{full_name:fullName.trim(),nickname:nickname.trim(),referral_code:signupReferral.trim().toUpperCase()||null}}})
   :await supabase.auth.signInWithPassword({email,password});
  setBusy(false);
  if(result.error)showFeedback(mode==="signup"?"Sign-up failed":"Login failed",result.error.message,"error");else showFeedback(mode==="signup"?"Account created":"Welcome back",mode==="signup"?"Your account was created. Check your email if confirmation is enabled.":"You are now signed in.","success");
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
    showFeedback("Sign-out failed",error.message,"error");
    return;
   }
   // A missing session means there is nothing left to revoke. Clear app state anyway.
   setSession(null);
   setWallet(null);
   setRefCode("");
   setAdminData(null);
   setAdminError("");
   showFeedback("Signed out","You have been signed out on this device.","success");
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
    showFeedback("Sign-out failed",message||"Please check your connection and try again.","error");
   }
  }finally{
   setBusy(false);
  }
 }
 async function loadUserWithdrawals(){
  if(!supabase||!session?.user?.id){setWithdrawalRows([]);return;}
  const {data,error}=await supabase.from("withdrawals").select("id,amount,payout_method,status,requested_at,admin_note,payout_reference").eq("user_id",session.user.id).order("requested_at",{ascending:false}).limit(20);
  if(!error)setWithdrawalRows(data??[]);
 }
 useEffect(()=>{if(activeView==="withdrawals"&&session?.user?.id)void loadUserWithdrawals();},[activeView,session?.user?.id]);
 async function loadUserTransactions(){if(!supabase||!session?.user?.id)return;setActivityLoading(true);const {data,error}=await supabase.from("transactions").select("id,transaction_type,amount,status,description,created_at").eq("user_id",session.user.id).order("created_at",{ascending:false}).limit(50);if(!error)setUserTransactions(data??[]);setActivityLoading(false);}
 async function loadUserNotifications(){if(!supabase||!session?.user?.id)return;const {data,error}=await supabase.from("user_notifications").select("id,title,message,category,is_read,created_at").eq("user_id",session.user.id).order("created_at",{ascending:false}).limit(50);if(!error)setUserNotifications(data??[]);}
 async function markNotificationRead(id:string){if(!supabase)return;const {error}=await supabase.from("user_notifications").update({is_read:true}).eq("id",id);if(!error)setUserNotifications(rows=>rows.map(row=>row.id===id?{...row,is_read:true}:row));}
 async function markAllNotificationsRead(){if(!supabase||!session?.user?.id)return;const {error}=await supabase.from("user_notifications").update({is_read:true}).eq("user_id",session.user.id).eq("is_read",false);if(!error)setUserNotifications(rows=>rows.map(row=>({...row,is_read:true})));}
 async function loadLeaderboard(){if(!supabase||!session?.user?.id)return;const {data,error}=await supabase.rpc("get_leaderboard",{p_period:leaderboardPeriod});if(!error)setLeaderboardRows(data??[]);const [a,b]=await Promise.all([supabase.from("achievements").select("id,title,description,icon,tap_threshold,sort_order").order("sort_order"),supabase.from("user_achievements").select("achievement_id,unlocked_at").eq("user_id",session.user.id)]);if(!a.error&&!b.error){const unlocked=new Map((b.data??[]).map((row:any)=>[row.achievement_id,row.unlocked_at]));setAchievementRows((a.data??[]).map((row:any)=>({...row,unlockedAt:unlocked.get(row.id)??null})));}}
 useEffect(()=>{if(activeView==="history"&&session?.user?.id)void loadUserTransactions();if(activeView==="notifications"&&session?.user?.id)void loadUserNotifications();if(activeView==="leaderboard"&&session?.user?.id)void loadLeaderboard();},[activeView,session?.user?.id,leaderboardPeriod]);
 useEffect(()=>{const online=()=>setIsOnline(true);const offline=()=>setIsOnline(false);window.addEventListener("online",online);window.addEventListener("offline",offline);return()=>{window.removeEventListener("online",online);window.removeEventListener("offline",offline);};},[]);
 useEffect(()=>{if(!session?.user?.id||!supabase)return;const channel=supabase.channel("ltc-notifications-"+session.user.id).on("postgres_changes",{event:"INSERT",schema:"public",table:"user_notifications",filter:"user_id=eq."+session.user.id},()=>{if(activeView==="notifications")void loadUserNotifications();}).subscribe();return()=>{void supabase?.removeChannel(channel);};},[session?.user?.id,activeView]);
 useEffect(()=>{if(activeView==="admin"&&adminData?.role==="admin")void loadPromoCodes();},[activeView,adminData?.role]);
 async function submitWithdrawal(){
  if(!supabase||!session?.user?.id){setPopup({title:"Sign in required",message:"Please sign in before requesting a withdrawal.",kind:"info"});return;}
  const requestedAmount=Number(withdrawalAmount);
  setWithdrawalBusy(true);
  const {error}=await supabase.rpc("request_gcash_withdrawal",{p_amount:requestedAmount,p_account_name:gcashName,p_gcash_number:gcashNumber});
  if(error){
   await refreshWallet(session.user.id);
   setWithdrawalBusy(false);
   if(/insufficient available balance/i.test(error.message)){
    const available=Number(wallet?.available_balance??0);
    setPopup({title:"Insufficient balance",message:"You requested "+php(requestedAmount)+", but your available balance is "+php(available)+". Your withdrawal was not submitted and no funds were deducted. Earn more or enter a lower amount, then try again.",kind:"error"});
   }else{
    setPopup({title:"Withdrawal request failed",message:error.message||"We couldn't submit your request. Please try again.",kind:"error"});
   }
   return;
  }
  setWithdrawalBusy(false);
  setGcashName("");setGcashNumber("");setWithdrawalAmount("100");
  await Promise.all([refreshWallet(session.user.id),loadUserWithdrawals()]);
  setPopup({title:"Request submitted",message:"Your GCash withdrawal request was submitted successfully. The requested amount is now reserved while an administrator reviews it.",kind:"success"});
 }
 async function reviewWithdrawal(id:string,action:"approve"|"reject"|"paid"|"pending"){
  if(!supabase)return;
  if(action==="paid"&&!adminPayoutReference.trim()){showFeedback("Reference required","Enter the GCash transaction reference before marking this request as paid.","info");return;}
  setWithdrawalBusy(true);
  const {error}=await supabase.rpc("admin_review_withdrawal",{p_withdrawal_id:id,p_action:action,p_admin_note:adminWithdrawalNote||null,p_payout_reference:action==="paid"?adminPayoutReference.trim():null});
  if(error){showFeedback("Admin action failed",error.message,"error");setWithdrawalBusy(false);return;}
  showFeedback(action==="paid"?"Withdrawal marked paid":action==="pending"?"Withdrawal moved to pending":"Withdrawal "+(action==="approve"?"approved":"rejected"),action==="paid"?"The request is marked as paid. Confirm that the GCash transfer was completed.":action==="approve"?"The withdrawal request was approved.":action==="reject"?"The withdrawal was rejected and the held funds were returned.":"The request is back in the pending queue for review.","success");
  setAdminPayoutReference("");setAdminWithdrawalNote("");
  const {data,error:reloadError}=await supabase.functions.invoke("admin-dashboard",{body:{}});
  if(!reloadError&&data?.role)setAdminData(data);
  setWithdrawalBusy(false);
  if(session?.user?.id)await refreshWallet(session.user.id);
 }
 async function redeemPromoCode(){
  if(!supabase||!session?.user?.id){showFeedback("Sign in required","Sign in before redeeming a promo code.","info");return;}
  const code=promoCodeInput.trim();
  if(!/^\d{6}$/.test(code)){showFeedback("Invalid code","Enter the 6-digit code provided by the administrator.","error");return;}
  setPromoBusy(true);
  const {data,error}=await supabase.rpc("redeem_promo_code",{p_code:code});
  setPromoBusy(false);
  if(error){showFeedback("Code redemption failed",error.message,"error");return;}
  setPromoCodeInput("");
  await refresh(session.user.id);
  if(data?.reward_type==="multiplier")showFeedback("Multiplier activated!",String(data.multiplier)+"x tap rewards are active until "+new Date(data.active_until).toLocaleString()+".","success");
  else if(data?.reward_type==="auto_tap")showFeedback("Auto tap activated!","Auto tap is active until "+new Date(data.active_until).toLocaleString()+". Keep LikeToCash open and visible for automatic verified taps.","success");
  else showFeedback("Code redeemed!",Number(data?.taps_awarded??0).toLocaleString()+" bonus taps were converted to "+php(Number(data?.reward_amount??0))+" and added to your wallet.","success");
 }
 async function loadPromoCodes(){
  if(!supabase)return;
  const {data,error}=await supabase.rpc("admin_list_promo_codes");
  if(!error)setPromoCodes(Array.isArray(data)?data:[]);
 }
 async function createPromoCode(){
  if(!supabase)return;
  setPromoBusy(true);setCreatedPromoCode(null);
  const {data,error}=await supabase.rpc("admin_create_promo_code",{p_reward_type:promoRewardType,p_tap_value:promoRewardType==="taps"?Number(promoTapValue):null,p_slots:Number(promoSlots),p_duration_hours:Number(promoDurationHours),p_multiplier:promoRewardType==="multiplier"?Number(promoMultiplier):null,p_auto_tap_minutes:promoRewardType==="auto_tap"?Number(promoAutoTapMinutes):null});
  setPromoBusy(false);
  if(error){showFeedback("Code creation failed",error.message,"error");return;}
  setCreatedPromoCode(data);
  await loadPromoCodes();
  showFeedback("Promo code created","Your 6-digit code is ready. Copy it and share it with eligible users.","success");
 }
 function heartTap(){
  if(!session?.user){showFeedback("Sign in to earn","Guest taps are not credited. Sign in or create an account to start earning.","info");return;}
  if(!sessionReady){showFeedback("Getting things ready","Your secure tap session is starting. Please wait a moment.","info");return;}
  pendingRef.current+=1;
  scheduleTapQueueSave(session.user.id);
  if(typeof navigator!=="undefined"&&"vibrate" in navigator)navigator.vibrate?.(8);
 }

 useEffect(()=>{
  const userId=session?.user?.id;
  const expiry=autoTapExpiresAt?new Date(autoTapExpiresAt).getTime():0;
  if(!userId||!expiry||expiry<=Date.now())return;
  const timer=window.setInterval(()=>{
   if(Date.now()>=expiry){setAutoTapExpiresAt(null);return;}
   if(document.visibilityState!=="visible")return;
   if(pendingRef.current>=1000000)return;
   pendingRef.current+=1;
   setPendingTaps(pendingRef.current);
   scheduleTapQueueSave(userId);
  },1000);
  return()=>window.clearInterval(timer);
 },[session?.user?.id,autoTapExpiresAt]);

 const navItems=[
  {id:"dashboard" as const,label:"Dashboard",icon:Home},
  {id:"referrals" as const,label:"Referrals",icon:Users},
  {id:"withdrawals" as const,label:"Withdrawals",icon:Wallet},
  {id:"security" as const,label:"Account & Security",icon:ShieldCheck},
  {id:"offers" as const,label:"Updates & Offers",icon:Newspaper},
  {id:"history" as const,label:"Transaction History",icon:History},
  {id:"notifications" as const,label:"Notifications",icon:Bell},
  {id:"leaderboard" as const,label:"Leaderboard & Achievements",icon:Trophy},
  ...(session&&adminData?.role==="admin"?[{id:"insights" as const,label:"Insights",icon:TrendingUp},{id:"admin" as const,label:"Admin dashboard",icon:LayoutDashboard}]:[])
 ];
 const referralLink=refCode?`${window.location.origin}/?ref=${encodeURIComponent(refCode)}`:"";
 const copyReferralLink=async()=>{
  if(!referralLink)return;
  try{
   await navigator.clipboard.writeText(referralLink);
   setReferralLinkCopied(true);
   showFeedback("Referral link copied","Your personal referral link is ready to share.","success");
   window.setTimeout(()=>setReferralLinkCopied(false),2200);
  }catch{
   showFeedback("Couldn't copy link","Select and copy your referral link manually.","error");
  }
 };
 const pageTitles:Record<typeof activeView,string>={
  dashboard:"Dashboard",referrals:"Referral program",withdrawals:"Withdrawals",
  security:"Account & Security",admin:"Admin dashboard",offers:"Updates & Offers",insights:"Overall insights",history:"Transaction History",notifications:"Notifications",leaderboard:"Leaderboard & Achievements"
 };
 function navigate(view:typeof activeView){
  setActiveView(view);
  setMobileNavOpen(false);
 }
 const sidebar=<div className="ltc-sidebar flex h-full flex-col bg-white">
  <div className="flex items-center gap-3 border-b border-rose-100 px-5 py-5">
   <div className="ltc-brand-mark rounded-xl bg-rose-600 p-2.5 text-white"><Heart fill="currentColor" size={22}/></div>
   <div><p className="text-lg font-black text-gray-900">LikeToCash</p><p className="text-xs text-rose-600">Every tap counts.</p></div>
   <button aria-label="Close navigation" onClick={()=>setMobileNavOpen(false)} className="ml-auto rounded-lg p-2 text-gray-500 hover:bg-rose-50 lg:hidden"><X size={20}/></button>
  </div>
  <div className="px-4 pt-6"><p className="px-3 text-[11px] font-bold uppercase tracking-widest text-gray-400">Workspace</p>
   <nav className="mt-3 space-y-1" aria-label="Main navigation">
    {navItems.map(item=>{const Icon=item.icon;return <button key={item.id} onClick={()=>navigate(item.id)} aria-current={activeView===item.id?"page":undefined} className={`ltc-nav-link flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold transition ${activeView===item.id?"is-active bg-rose-600 text-white shadow-md shadow-rose-200":"text-gray-600 hover:bg-rose-50 hover:text-rose-700"}`}><Icon size={18}/><span>{item.label}</span></button>;})}
   </nav>
  </div>
  <div className="mt-auto p-4">
   <div className="ltc-safe-card rounded-2xl bg-rose-50 p-4"><div className="flex items-center gap-2 text-sm font-bold text-rose-800"><ShieldCheck size={17}/>Safe rewards</div><p className="mt-2 text-xs leading-5 text-rose-700">Verified taps and secure account sessions help protect your rewards.</p></div>
   <p className="mt-4 text-center text-[11px] text-gray-400">LikeToCash · v1.0</p>
  </div>
 </div>;
 return <div className="ltc-shell min-h-screen bg-rose-50/60 lg:flex">
  <style>{`\n   @keyframes ltc-heart-pop{0%{transform:scale(.62) rotate(-12deg)}32%{transform:scale(1.28) rotate(7deg)}58%{transform:scale(.92) rotate(-4deg)}78%{transform:scale(1.08)}100%{transform:scale(1) rotate(0)}}\n   @keyframes ltc-heart-glow{0%{box-shadow:0 0 0 0 rgba(255,255,255,.55),0 12px 28px rgba(136,19,55,.2)}45%{box-shadow:0 0 0 18px rgba(255,255,255,0),0 12px 34px rgba(136,19,55,.28)}100%{box-shadow:0 0 0 26px rgba(255,255,255,0),0 12px 28px rgba(136,19,55,.2)}}\n   @keyframes ltc-tiktok-like{0%{opacity:0;transform:translate(-50%,-45%) scale(.25) rotate(-12deg)}12%{opacity:1;transform:translate(-50%,-55%) scale(1.18) rotate(8deg)}28%{transform:translate(calc(-50% + var(--dx)*.35),-75%) scale(1) rotate(-5deg)}100%{opacity:0;transform:translate(calc(-50% + var(--dx)),calc(-50% - var(--rise))) scale(.72) rotate(18deg)}}\n   .tap-button{position:relative;isolation:isolate;overflow:visible;transition:transform .14s ease,filter .14s ease;touch-action:manipulation;-webkit-tap-highlight-color:transparent}\n   .tap-button:active{transform:scale(.93);filter:brightness(1.12)}\n   .tap-heart{filter:drop-shadow(0 3px 5px rgba(136,19,55,.25));animation:ltc-heart-pop .42s cubic-bezier(.2,.8,.2,1) both}\n   .tap-button:has(.heart-burst){animation:ltc-heart-glow .55s ease-out}\n   .heart-burst{position:absolute;inset:0;pointer-events:none;z-index:3}\n   .heart-particle{position:absolute;pointer-events:none;line-height:1;color:#fff;opacity:0;filter:drop-shadow(0 2px 5px rgba(136,19,55,.28));animation:ltc-tiktok-like 1.05s cubic-bezier(.18,.72,.25,1) forwards}\n   @media(prefers-reduced-motion:reduce){.tap-heart,.tap-button:has(.heart-burst),.heart-particle{animation:none!important}.tap-button{transition:none}}\n  `}</style>
  <aside className="ltc-sidebar-frame hidden w-64 shrink-0 border-r border-rose-100 bg-white lg:fixed lg:inset-y-0 lg:flex">{sidebar}</aside>
  {mobileNavOpen&&<div className="fixed inset-0 z-50 lg:hidden"><button aria-label="Close navigation overlay" onClick={()=>setMobileNavOpen(false)} className="absolute inset-0 bg-gray-950/40"/><aside className="absolute inset-y-0 left-0 w-[min(82vw,300px)] shadow-2xl">{sidebar}</aside></div>}
  <div className="min-w-0 flex-1 lg:ml-64">
   <header className="ltc-topbar sticky top-0 z-30 flex items-center justify-between border-b border-rose-100 bg-white/95 px-4 py-3 backdrop-blur sm:px-6 lg:px-8">
    <div className="flex items-center gap-3">
     <button aria-label="Open navigation" onClick={()=>setMobileNavOpen(true)} className="rounded-xl border border-rose-100 p-2 text-gray-700 hover:bg-rose-50 lg:hidden"><Menu size={20}/></button>
     <div><p className="text-xs font-semibold text-rose-600">LIKETOCASH / WORKSPACE</p><h1 className="text-lg font-black text-gray-900 sm:text-xl">{pageTitles[activeView]}</h1></div>
    </div>
    <div className="flex items-center gap-2">
     {session?<><span className="hidden max-w-[180px] truncate text-xs text-gray-500 sm:block">{session.user?.email}</span><button disabled={busy} onClick={()=>void signOut()} className="flex items-center gap-2 rounded-xl border border-rose-100 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-rose-50 disabled:opacity-50"><LogOut size={16}/><span className="hidden sm:inline">{busy?"Signing out…":"Sign out"}</span></button></>:<span className="text-xs text-gray-500">Guest mode</span>}
    </div>
   </header>
   <main className="ltc-main mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
    {!isOnline&&<div role="status" className="mb-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><AlertTriangle size={19} className="mt-0.5 shrink-0"/><div><strong>You are offline.</strong><p className="mt-1">Pending taps are saved on this device. They will sync when your internet connection returns. Keep this page open and visible for auto tap.</p></div></div>}
    {activeView==="dashboard"&&<>
     <div className="ltc-page-intro mb-6"><p className="text-sm text-gray-500">WELCOME BACK · YOUR REWARDS SPACE</p><h2 className="mt-1 text-2xl font-black text-gray-900">Your earning overview</h2><p className="mt-2 text-sm text-gray-500">Track your taps, grow your balance, and collect rewards.</p></div>
     {session&&<section className="ltc-redeem panel mb-5 p-5 sm:p-6"><div className="flex items-center gap-3"><div className="rounded-xl bg-amber-50 p-3 text-amber-600"><Gift size={22}/></div><div><h3 className="font-bold text-gray-900">Redeem a reward code</h3><p className="text-sm text-gray-500">Enter a 6-digit code from the administrator.</p></div></div><form className="mt-4 flex flex-col gap-2 sm:flex-row" onSubmit={e=>{e.preventDefault();void redeemPromoCode();}}><input aria-label="Six-digit reward code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={promoCodeInput} onChange={e=>setPromoCodeInput(e.target.value.replace(/\D/g,"").slice(0,6))} placeholder="000000" className="min-w-0 flex-1 rounded-xl border border-rose-200 px-4 py-3 text-center font-mono text-xl tracking-[0.35em]"/><button disabled={promoBusy||promoCodeInput.length!==6} className="rounded-xl bg-rose-600 px-5 py-3 font-bold text-white disabled:opacity-50">{promoBusy?"Checking…":"Redeem code"}</button></form><p className="mt-2 text-xs text-gray-500">Each code can be redeemed once per account, while slots remain and before it expires.</p></section>}
     <div className="grid gap-4 md:grid-cols-2">
      <section className="ltc-stat-card panel p-5 sm:p-6"><div className="flex items-center justify-between"><div><p className="text-xs font-bold tracking-wide text-rose-600">AVAILABLE BALANCE</p><h2 className="mt-2 text-3xl font-black text-gray-900">{php(Number(wallet?.available_balance??0))}</h2><p className="mt-1 text-sm text-gray-500">Lifetime earned: {php(Number(wallet?.lifetime_earned??0))}</p></div><div className="rounded-2xl bg-rose-50 p-3 text-rose-600"><Wallet size={28}/></div></div></section>
      <section className="ltc-stat-card panel p-5 sm:p-6"><p className="text-xs font-bold tracking-wide text-rose-600">TAP ACTIVITY</p><div className="mt-2 flex items-end justify-between"><div><p className="text-3xl font-black text-gray-900">{dailyTapCount.toLocaleString()}</p><p className="text-sm text-gray-500">Total taps today</p></div><div className="rounded-2xl bg-rose-50 p-3 text-rose-600"><MousePointerClick size={28}/></div></div><p className="mt-3 text-xs text-gray-500">{pendingTaps.toLocaleString()} pending taps · total taps today</p>{tapMultiplier>1&&tapMultiplierExpiresAt&&<p className="mt-2 text-xs font-bold text-amber-700">{tapMultiplier}x multiplier active until {new Date(tapMultiplierExpiresAt).toLocaleTimeString()}</p>}{autoTapExpiresAt&&<p className="mt-2 text-xs font-bold text-emerald-700">Auto tap active until {new Date(autoTapExpiresAt).toLocaleTimeString()} · 1 tap/second</p>}</section>
     </div>
     <section className="ltc-game-card panel mt-5 p-5 sm:p-7">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs font-bold uppercase tracking-wide text-rose-600">Tap-to-earn game</p><h3 className="text-xl font-black text-gray-900">Tap the heart</h3></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${sessionReady?"bg-emerald-50 text-emerald-700":"bg-amber-50 text-amber-700"}`}>{sessionReady?"Secure session active":session?"Starting secure session…":"Sign in required"}</span></div>
      <div className="ltc-game-stage rounded-2xl bg-gradient-to-br from-rose-600 to-pink-500 p-6 text-center text-white sm:p-8">
       <p className="font-semibold">EVERY VALID TAP COUNTS</p>
       <TapHeartButton disabled={!session||!sessionReady} onTap={heartTap}/>
       <span id="tap-help" className="sr-only">Tap or press Enter or Space to record a tap.</span>
       <p className="text-2xl font-black">{dailyTapCount.toLocaleString()} <span className="text-base font-medium">taps today</span></p>
       <p className="mt-1 text-xs text-rose-100">{pendingTaps.toLocaleString()} pending taps · saved across refreshes</p>
       <p className="mt-2 text-xs text-rose-100">{sessionReady?"Your secure tap session is ready":session?"Please wait while your secure session starts":"Sign in to start tapping"}</p>
      </div>
      <div className="mt-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">₱0.0001 per valid server-accepted tap. No daily cap; anti-bot rate limits still apply.</div>
     </section>
     {!session&&<section className="panel mt-5 p-5 sm:p-6"><h3 className="font-bold text-gray-900">Create account or sign in</h3><div className="mt-3 grid gap-3 sm:grid-cols-2"><input className="rounded-xl border border-rose-100 px-3 py-3" type="text" autoComplete="name" maxLength={120} placeholder="Complete name (for new accounts)" value={fullName} onChange={e=>setFullName(e.target.value)}/><input className="rounded-xl border border-rose-100 px-3 py-3" type="text" autoComplete="nickname" maxLength={30} placeholder="Nickname (for new accounts)" value={nickname} onChange={e=>setNickname(e.target.value)}/><input className="rounded-xl border border-rose-100 px-3 py-3" type="email" autoComplete="email" placeholder="Email address" value={email} onChange={e=>setEmail(e.target.value)}/><input className="rounded-xl border border-rose-100 px-3 py-3" type="password" autoComplete="new-password" placeholder="Password (8+ characters)" value={password} onChange={e=>setPassword(e.target.value)}/></div><input className="mt-3 w-full rounded-xl border border-rose-100 px-3 py-3" placeholder="Referral code (optional)" value={signupReferral} onChange={e=>setSignupReferral(e.target.value.toUpperCase())}/><p className="mt-2 text-xs text-gray-500">Complete name and nickname are required only when creating a new account.</p><div className="mt-3 flex flex-wrap gap-2"><button disabled={busy} onClick={()=>void authenticate("signup")} className="rounded-xl bg-rose-600 px-5 py-3 font-bold text-white disabled:opacity-50">{busy?<Loader2 className="inline animate-spin" size={16}/>:null} Create account</button><button disabled={busy} onClick={()=>void authenticate("signin")} className="rounded-xl border border-rose-200 px-5 py-3 font-bold text-gray-700"><LogIn className="mr-2 inline" size={16}/>Sign in</button></div></section>}
    </>}
    {activeView==="offers"&&<section className="panel p-5 sm:p-7"><div className="flex items-center gap-3"><div className="rounded-xl bg-rose-50 p-3 text-rose-600"><Newspaper size={24}/></div><div><h2 className="text-xl font-black text-gray-900">Updates & Offers</h2><p className="text-sm text-gray-500">Announcements, helpful information, and partner offers.</p></div></div><div className="mt-6 rounded-2xl bg-rose-50 p-5"><h3 className="font-bold text-gray-900">Welcome to LikeToCash</h3><p className="mt-2 text-sm leading-6 text-gray-700">Check this page for platform announcements, feature updates, community reminders, and special offers. Your tap game remains separate, so advertisements on this page will never cover or interrupt your tapping.</p><p className="mt-3 text-sm leading-6 text-gray-700">Remember: your daily login bonus is ₱0.50 once per Philippine calendar day. Keep your account secure and never click an advertisement to earn a reward.</p></div><div className="mt-6"><div className="mb-3 flex items-center justify-between"><h3 className="font-bold text-gray-900">Sponsored content</h3><span className="text-xs text-gray-400">Advertisement</span></div>{adsenseClient&&adsenseSlot?<ins className="adsbygoogle block min-h-[100px] w-full" style={{display:"block"}} data-ad-client={adsenseClient} data-ad-slot={adsenseSlot} data-ad-format="auto" data-full-width-responsive="true"/>:<div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-5 text-sm text-gray-600"><p className="font-semibold text-gray-800">Ad space is not configured yet.</p><p className="mt-1">After Google approves your site and provides an ad unit, add VITE_ADSENSE_CLIENT_ID and VITE_ADSENSE_UPDATES_SLOT_ID to your Vercel environment variables, then redeploy.</p></div>}</div><p className="mt-4 text-xs text-gray-500">Ads appear only on this page when Google has an eligible ad available. No ad is guaranteed to fill every visit.</p></section>}
    {activeView==="referrals"&&<section className="panel p-5 sm:p-7"><div className="flex items-center gap-3"><div className="rounded-xl bg-rose-50 p-3 text-rose-600"><Users size={24}/></div><div><h2 className="text-xl font-black text-gray-900">Referral program</h2><p className="text-sm text-gray-500">Invite friends and earn referral commissions.</p></div></div><div className="mt-6 grid gap-4 sm:grid-cols-2"><div className="rounded-2xl bg-rose-50 p-5"><p className="text-xs font-bold uppercase tracking-wide text-rose-600">Your referral code</p><p className="mt-2 break-all font-mono text-2xl font-black text-gray-900">{refCode||"Sign in to view"}</p><p className="mt-2 text-sm text-gray-600">Share your personal link. Friends who sign up through it will have your referral code filled in automatically.</p><div className="mt-4"><label className="text-xs font-bold uppercase tracking-wide text-gray-500" htmlFor="referral-link">Your referral link</label><div className="mt-2 flex flex-col gap-2 sm:flex-row"><input id="referral-link" readOnly value={referralLink} placeholder="Sign in to generate your link" className="min-w-0 flex-1 rounded-xl border border-rose-200 bg-white px-3 py-3 text-sm text-gray-700"/><button disabled={!referralLink} onClick={()=>void copyReferralLink()} className="rounded-xl bg-rose-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-40">{referralLinkCopied?"Copied!":"Copy referral link"}</button></div></div><button disabled={!refCode} onClick={()=>{void navigator.clipboard?.writeText(refCode).then(()=>showFeedback("Referral code copied","Your referral code is ready to share.","success")).catch(()=>showFeedback("Couldn't copy code","Please select and copy your referral code manually.","error"));}} className="mt-3 rounded-xl border border-rose-200 px-4 py-2 text-sm font-bold text-rose-700 disabled:opacity-40">Copy referral code instead</button></div><div className="rounded-2xl border border-rose-100 p-5"><h3 className="font-bold text-gray-900">Commission structure</h3><div className="mt-4 flex justify-between border-b border-rose-100 pb-3"><span className="text-sm text-gray-600">Level 1 referral</span><strong className="text-rose-600">50%</strong></div><div className="flex justify-between py-3"><span className="text-sm text-gray-600">Level 2 referral</span><strong className="text-rose-600">20%</strong></div><p className="mt-2 text-xs leading-5 text-gray-500">Level 1 receives 50% and Level 2 receives 20% of the tap reward. The remaining 30%, plus any unavailable referral share, goes to the platform reserve.</p></div></div></section>}
    {activeView==="withdrawals"&&<section className="panel p-5 sm:p-7"><div className="flex items-center gap-3"><div className="rounded-xl bg-rose-50 p-3 text-rose-600"><Wallet size={24}/></div><div><h2 className="text-xl font-black text-gray-900">GCash withdrawals</h2><p className="text-sm text-gray-500">Request a manual GCash payout and track its status.</p></div></div><div className="mt-6 grid gap-4 sm:grid-cols-2"><div className="rounded-2xl bg-rose-50 p-5"><p className="text-xs font-bold uppercase tracking-wide text-rose-600">Available balance</p><p className="mt-2 text-3xl font-black text-gray-900">{php(Number(wallet?.available_balance??0))}</p><p className="mt-1 text-xs text-gray-500">Minimum withdrawal ₱100</p></div><div className="rounded-2xl bg-gray-50 p-5"><p className="text-xs font-bold uppercase tracking-wide text-gray-500">Held for processing</p><p className="mt-2 text-3xl font-black text-gray-900">{php(Number(wallet?.pending_withdrawal??0))}</p><p className="mt-1 text-xs text-gray-500">Returned automatically if admin rejects.</p></div></div><form className="mt-6 space-y-4 rounded-2xl border border-rose-100 p-5" onSubmit={e=>{e.preventDefault();void submitWithdrawal();}}><h3 className="font-bold text-gray-900">New withdrawal request</h3><div><label className="mb-1 block text-sm font-semibold text-gray-700">Amount (PHP)</label><input required type="number" min="100" max="100000" step="0.01" value={withdrawalAmount} onChange={e=>setWithdrawalAmount(e.target.value)} className="w-full rounded-xl border border-rose-200 px-3 py-3"/></div><div><label className="mb-1 block text-sm font-semibold text-gray-700">GCash account name</label><input required minLength={2} maxLength={100} value={gcashName} onChange={e=>setGcashName(e.target.value)} placeholder="Name registered with GCash" className="w-full rounded-xl border border-rose-200 px-3 py-3"/></div><div><label className="mb-1 block text-sm font-semibold text-gray-700">GCash mobile number</label><input required inputMode="tel" autoComplete="tel" value={gcashNumber} onChange={e=>setGcashNumber(e.target.value)} placeholder="09XXXXXXXXX" className="w-full rounded-xl border border-rose-200 px-3 py-3"/></div><p className="text-xs leading-5 text-gray-500">Your mobile number is stored encrypted using Supabase Vault. Only authorized administrators can view it to process your payout. Requests reserve funds immediately.</p><button disabled={withdrawalBusy||!session} className="w-full rounded-xl bg-rose-600 px-4 py-3 font-bold text-white disabled:opacity-50">{withdrawalBusy?"Submitting…":"Submit GCash withdrawal request"}</button>{!session&&<p className="text-sm text-amber-700">Sign in to request a withdrawal.</p>}</form><div className="mt-7"><h3 className="font-bold text-gray-900">Your withdrawal history</h3><div className="mt-3 space-y-2">{withdrawalRows.length===0?<p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-500">No withdrawal requests yet.</p>:withdrawalRows.map(row=><div key={row.id} className="rounded-xl border border-rose-100 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><strong>{php(Number(row.amount))}</strong><span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-bold uppercase">{row.status}</span></div><p className="mt-1 text-xs text-gray-500">GCash · {new Date(row.requested_at).toLocaleString()}</p>{row.admin_note&&<p className="mt-2 text-sm text-gray-600">Admin note: {row.admin_note}</p>}</div>)}</div></div><p className="mt-5 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Manual payout: after approval, an administrator sends your GCash payment and records the GCash transaction reference. This app does not automatically send money.</p></section>}
    {activeView==="security"&&<section className="panel p-5 sm:p-7"><div className="flex items-center gap-3"><div className="rounded-xl bg-rose-50 p-3 text-rose-600"><ShieldCheck size={24}/></div><div><h2 className="text-xl font-black text-gray-900">Account & Security</h2><p className="text-sm text-gray-500">Your account and reward protection information.</p></div></div><div className="mt-6 divide-y divide-rose-100 rounded-2xl border border-rose-100"><div className="p-4"><p className="text-xs text-gray-500">Unique LikeToCash user ID</p><p className="mt-1 break-all font-mono text-lg font-black text-rose-700">{profileData.user_id??"Loading…"}</p><p className="mt-1 text-xs text-gray-500">Use this ID when contacting support.</p></div><div className="p-4"><p className="text-xs text-gray-500">Complete name</p><p className="mt-1 font-semibold text-gray-900">{profileData.full_name??"Not provided"}</p><p className="mt-3 text-xs text-gray-500">Nickname</p><p className="mt-1 font-semibold text-gray-900">{profileData.nickname??"Not provided"}</p></div><div className="p-4"><p className="text-xs text-gray-500">Signed-in account</p><p className="mt-1 break-all font-semibold text-gray-900">{session?.user?.email??"Not signed in"}</p></div><div className="p-4"><p className="font-semibold text-gray-900">Verified tap processing</p><p className="mt-1 text-sm text-gray-600">Tap batches are authenticated, session-bound, rate-checked, idempotent, and credited in one database transaction.</p></div><div className="p-4"><p className="font-semibold text-gray-900">Session status</p><p className="mt-1 text-sm text-gray-600">{sessionReady?"Secure tap session active":session?"Secure tap session is starting":"No active signed-in session"}</p></div></div></section>}
    {activeView==="history"&&<section className="panel p-5 sm:p-7"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-black text-gray-900">Transaction history</h2><p className="text-sm text-gray-500">Your latest 50 wallet transactions.</p></div><button onClick={()=>void loadUserTransactions()} className="flex items-center gap-2 rounded-xl border border-rose-200 px-3 py-2 text-sm font-bold text-rose-700"><RefreshCw size={15}/>Refresh</button></div>{activityLoading?<p className="mt-5 text-sm text-gray-500">Loading transactions...</p>:userTransactions.length?<div className="mt-5 space-y-3">{userTransactions.map(tx=><div key={tx.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-100 p-4"><div className="min-w-0"><p className="font-bold capitalize text-gray-900">{String(tx.transaction_type).replaceAll("_"," ")}</p><p className="mt-1 text-xs text-gray-500">{tx.description||"Wallet transaction"} · {new Date(tx.created_at).toLocaleString("en-PH")}</p><span className="mt-2 inline-block rounded-full bg-gray-100 px-2 py-1 text-[11px] font-bold uppercase text-gray-600">{tx.status}</span></div><strong className="text-lg text-emerald-700">{php(Number(tx.amount))}</strong></div>)}</div>:<p className="mt-5 rounded-xl bg-gray-50 p-4 text-sm text-gray-500">No transactions found yet.</p>}</section>}
    {activeView==="notifications"&&<section className="panel p-5 sm:p-7"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-black text-gray-900">Notification center</h2><p className="text-sm text-gray-500">Wallet, referral, withdrawal, and achievement updates.</p></div><button onClick={()=>void markAllNotificationsRead()} className="rounded-xl border border-rose-200 px-3 py-2 text-sm font-bold text-rose-700">Mark all as read</button></div><div className="mt-5 space-y-3">{userNotifications.length?userNotifications.map(item=><button key={item.id} onClick={()=>!item.is_read&&void markNotificationRead(item.id)} className={"w-full rounded-xl border p-4 text-left "+(item.is_read?"border-gray-100 bg-white":"border-rose-200 bg-rose-50/70")}><div className="flex items-start justify-between gap-3"><div><p className="font-bold text-gray-900">{item.title}</p><p className="mt-1 text-sm leading-5 text-gray-600">{item.message}</p><p className="mt-2 text-xs text-gray-400">{new Date(item.created_at).toLocaleString("en-PH")}</p></div>{!item.is_read&&<span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-rose-600"/>}</div></button>):<p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-500">You are all caught up. New reward and withdrawal updates will appear here.</p>}</div></section>}
    {activeView==="leaderboard"&&<section className="space-y-5"><div className="panel p-5 sm:p-7"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-black text-gray-900">Leaderboard</h2><p className="text-sm text-gray-500">Rankings use server-verified taps only.</p></div><select aria-label="Leaderboard period" value={leaderboardPeriod} onChange={e=>setLeaderboardPeriod(e.target.value as typeof leaderboardPeriod)} className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-sm font-semibold"><option value="daily">Today</option><option value="weekly">This week</option><option value="monthly">This month</option><option value="all_time">All time</option></select></div><div className="mt-5 space-y-2">{leaderboardRows.length?leaderboardRows.map(row=><div key={row.rank_no} className={"flex items-center gap-3 rounded-xl p-3 "+(row.is_me?"border border-rose-200 bg-rose-50":"bg-gray-50")}><span className="w-10 text-center text-lg font-black text-rose-600">#{row.rank_no}</span><div className="min-w-0 flex-1"><p className="truncate font-bold text-gray-900">{row.nickname}{row.is_me?" (You)":""}</p><p className="text-xs text-gray-500">Verified taps</p></div><strong className="text-gray-900">{Number(row.verified_taps).toLocaleString()}</strong></div>):<p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-500">No verified tap activity for this period yet.</p>}</div><p className="mt-4 text-xs text-gray-500">Only nicknames and verified tap totals are shown. Your email and full name are never displayed.</p></div><div className="panel p-5 sm:p-7"><h3 className="text-xl font-black text-gray-900">Achievements</h3><p className="text-sm text-gray-500">Unlock badges with verified tap milestones. Achievements do not add cash rewards.</p><div className="mt-5 grid gap-3 sm:grid-cols-2">{achievementRows.map(item=><div key={item.id} className={"flex items-center gap-3 rounded-xl border p-4 "+(item.unlockedAt?"border-amber-200 bg-amber-50":"border-gray-100 bg-gray-50")}><span className="text-3xl">{item.icon}</span><div className="min-w-0 flex-1"><p className="font-bold text-gray-900">{item.title}</p><p className="text-xs text-gray-500">{item.description}</p><p className="mt-1 text-[11px] font-bold text-gray-500">{item.unlockedAt?"Unlocked "+new Date(item.unlockedAt).toLocaleDateString("en-PH"):Number(item.tap_threshold).toLocaleString()+" verified taps required"}</p></div>{item.unlockedAt&&<Trophy className="shrink-0 text-amber-600" size={20}/>}</div>)}</div></div></section>}
    {activeView==="insights"&&session&&adminData?.role==="admin"&&<section className="space-y-5">
     <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-rose-600">Platform intelligence</p><h2 className="text-2xl font-black text-gray-900">Overall insights</h2><p className="text-sm text-gray-500">A consolidated view of LikeToCash activity and platform finances.</p></div><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">ADMIN ONLY</span></div>
     {adminData?.metrics?<>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
       {[["Total registered users",Number(adminData.metrics.totalUsers??0).toLocaleString()],["All-time verified taps",Number(adminData.tapAnalytics?.overall?.total_taps??0).toLocaleString()],["Lifetime rewards earned",php(Number(adminData.metrics.lifetimeEarned??0))],["Available wallet balance",php(Number(adminData.metrics.availableBalance??0))],["Funds held for withdrawals",php(Number(adminData.metrics.pendingWithdrawal??0))],["Platform reserve",php(Number(adminData.metrics.platformReserve??0))]].map(([label,value])=><div key={label} className="panel p-4 sm:p-5"><p className="text-xs font-semibold text-gray-500">{label}</p><p className="mt-2 break-words text-xl font-black text-gray-900 sm:text-2xl">{value}</p></div>)}
      </div>
      <div className="panel p-5 sm:p-6"><div className="flex items-center justify-between gap-3"><div><h3 className="text-lg font-black text-gray-900">Financial control</h3><p className="text-sm text-gray-500">Recorded wallet obligations and reward outflows.</p></div><Wallet className="text-rose-600" size={22}/></div>{adminData.financialOverview?<><div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3">{[["User wallet liability",adminData.financialOverview.user_liability],["Available wallet funds",adminData.financialOverview.available_wallets],["Funds held for withdrawals",adminData.financialOverview.pending_withdrawals],["Tap rewards posted",adminData.financialOverview.tap_rewards],["Referral commissions",adminData.financialOverview.referral_commissions],["Daily login bonuses",adminData.financialOverview.login_bonuses],["Promo rewards",adminData.financialOverview.promo_rewards],["Platform reserve",adminData.financialOverview.platform_reserve]].map(([label,value])=><div key={String(label)} className="rounded-xl bg-rose-50 p-3"><p className="text-xs text-gray-500">{label}</p><p className="mt-1 break-words text-lg font-black text-gray-900">{php(Number(value??0))}</p></div>)}</div><p className="mt-3 text-xs text-gray-500">User wallet liability = available balances + funds reserved for withdrawals. Ad revenue is not included because no verified ad-revenue integration is connected.</p></>:<p className="mt-3 text-sm text-gray-500">Financial summary unavailable.</p>}</div>
      <div className="panel p-5 sm:p-6">
       <div className="flex items-center gap-2"><Heart className="text-rose-600" size={20}/><h3 className="text-lg font-black text-gray-900">Verified tap activity</h3></div>
       <p className="mt-1 text-sm text-gray-500">Only server-accepted taps are included in these totals.</p>
       {(()=>{const rows=(adminData.tapAnalytics?.daily??[]).slice(-14);const max=Math.max(1,...rows.map((r:any)=>Number(r.total_taps??0)));return <div className="mt-5 space-y-3">{rows.length?rows.map((r:any)=><div key={r.period} className="grid grid-cols-[76px_1fr_58px] items-center gap-2 text-xs"><span className="text-gray-500">{new Date(r.period+"T00:00:00").toLocaleDateString("en-PH",{month:"short",day:"numeric"})}</span><div className="h-3 overflow-hidden rounded-full bg-rose-50"><div className="h-full rounded-full bg-rose-500" style={{width:(Number(r.total_taps??0)/max*100)+"%"}}/></div><strong className="text-right text-gray-800">{Number(r.total_taps??0).toLocaleString()}</strong></div>):<p className="text-sm text-gray-500">No verified tap activity recorded yet.</p>}</div>})()}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
       <div className="panel p-5"><h3 className="font-bold text-gray-900">Monthly tap totals</h3><div className="mt-3 space-y-2">{(adminData.tapAnalytics?.monthly??[]).slice(-12).reverse().map((r:any)=><div key={r.period} className="flex items-center justify-between border-b border-gray-100 py-2 text-sm"><span className="text-gray-600">{new Date(r.period+"T00:00:00").toLocaleDateString("en-PH",{month:"long",year:"numeric"})}</span><strong>{Number(r.total_taps??0).toLocaleString()}</strong></div>)}{!(adminData.tapAnalytics?.monthly??[]).length&&<p className="text-sm text-gray-500">No monthly data yet.</p>}</div></div>
       <div className="panel p-5"><h3 className="font-bold text-gray-900">Recent wallet transactions</h3><div className="mt-3 space-y-3">{(adminData.recentTransactions??[]).length?(adminData.recentTransactions??[]).map((tx:any,i:number)=><div key={tx.id??(String(tx.created_at)+i)} className="flex items-start justify-between gap-3 border-b border-gray-100 pb-3"><div><p className="text-sm font-semibold text-gray-800">{String(tx.transaction_type??"Transaction").replaceAll("_"," ")}</p><p className="text-xs text-gray-500">{tx.created_at?new Date(tx.created_at).toLocaleString():""}</p></div><div className="text-right"><strong className="text-sm text-gray-900">{php(Number(tx.amount??0))}</strong><p className="text-xs text-gray-500">{tx.status??"—"}</p></div></div>):<p className="text-sm text-gray-500">No recent transactions available.</p>}</div></div>
      </div>
      <div className="panel p-5 sm:p-6"><div className="flex items-center gap-2"><ShieldCheck className="text-rose-600" size={20}/><h3 className="text-lg font-black text-gray-900">Anti-cheat & fraud monitoring</h3></div><p className="mt-1 text-sm text-gray-500">Signals recorded by server-side tap verification. Review suspicious patterns before taking account action.</p>{adminData.fraudOverview?<><div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-xl bg-amber-50 p-4"><p className="text-xs text-amber-800">Events · last 24 hours</p><p className="text-2xl font-black text-gray-900">{Number(adminData.fraudOverview.last_24h??0).toLocaleString()}</p></div><div className="rounded-xl bg-rose-50 p-4"><p className="text-xs text-rose-700">Events · last 7 days</p><p className="text-2xl font-black text-gray-900">{Number(adminData.fraudOverview.last_7d??0).toLocaleString()}</p></div></div><div className="mt-4 grid gap-4 lg:grid-cols-2"><div><h4 className="font-bold text-gray-900">Event types · 7 days</h4><div className="mt-2 space-y-2">{(adminData.fraudOverview.by_type??[]).length?adminData.fraudOverview.by_type.map((row:any)=><div key={row.event_type} className="flex justify-between gap-3 rounded-lg bg-gray-50 p-3 text-sm"><span className="break-all text-gray-600">{row.event_type.replaceAll("_"," ")}</span><strong>{Number(row.total).toLocaleString()}</strong></div>):<p className="text-sm text-gray-500">No fraud signals recorded.</p>}</div></div><div><h4 className="font-bold text-gray-900">Recent security events</h4><div className="mt-2 max-h-72 space-y-2 overflow-y-auto">{(adminData.fraudOverview.recent??[]).length?adminData.fraudOverview.recent.map((row:any,i:number)=><div key={row.event_type+row.created_at+i} className="rounded-lg bg-gray-50 p-3"><p className="text-sm font-bold text-gray-800">{row.event_type.replaceAll("_"," ")}</p><p className="mt-1 text-xs text-gray-500">{new Date(row.created_at).toLocaleString("en-PH")} · Account {String(row.user_id??"unknown").slice(0,8)}</p></div>):<p className="text-sm text-gray-500">No recent events.</p>}</div></div></div></>:<p className="mt-3 text-sm text-gray-500">Fraud monitoring data unavailable.</p>}</div>
      <p className="rounded-xl bg-amber-50 p-4 text-xs leading-5 text-amber-800">These figures summarize recorded platform data. Wallet balances and reserve are current snapshots; tap charts use Philippine calendar periods. Recent transactions show the latest records returned by the admin dashboard.</p>
     </>:<div className="panel p-5 text-sm text-gray-500">{adminLoading?"Loading platform insights…":adminError||"Insights are currently unavailable."}</div>}
    </section>}
    {activeView==="admin"&&session&&adminData?.role==="admin"&&<section className="panel p-5 sm:p-7"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-rose-600">Administration</p><h2 className="text-2xl font-black text-gray-900">Admin dashboard</h2><p className="text-sm text-gray-500">Secure account overview and platform monitoring.</p></div><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">ADMIN ACCESS</span></div>{adminData?.metrics?<><div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3">{[["Total users",adminData.metrics.totalUsers],["Lifetime earned",php(adminData.metrics.lifetimeEarned)],["Available wallet funds",php(adminData.metrics.availableBalance)],["Pending withdrawals",php(adminData.metrics.pendingWithdrawal)],["Platform reserve",php(adminData.metrics.platformReserve)]].map(([label,value])=><div key={String(label)} className="rounded-xl bg-rose-50 p-4"><p className="text-xs text-gray-500">{label}</p><p className="mt-1 break-words text-xl font-black text-gray-900">{value}</p></div>)}</div>
<section className="mt-7 rounded-2xl border border-rose-100 p-5">
 <div><h3 className="text-lg font-black text-gray-900">Reward code generator</h3><p className="mt-1 text-sm text-gray-500">Generate 6-digit codes for instant tap credits, tap multipliers, or auto tap rewards.</p></div>
 <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();void createPromoCode();}}>
  <label className="text-sm font-semibold text-gray-700">Type of Reward<select value={promoRewardType} onChange={e=>setPromoRewardType(e.target.value)} className="mt-1 w-full rounded-xl border border-rose-200 px-3 py-3"><option value="taps">Taps</option><option value="multiplier">Taps Multiplier</option><option value="auto_tap">Auto Tap</option></select></label>
  {promoRewardType==="taps"&&<label className="text-sm font-semibold text-gray-700">Value (taps: 10,000–1,000,000)<input type="number" min="10000" max="1000000" step="1" required value={promoTapValue} onChange={e=>setPromoTapValue(e.target.value)} className="mt-1 w-full rounded-xl border border-rose-200 px-3 py-3"/></label>}
  {promoRewardType==="multiplier"&&<label className="text-sm font-semibold text-gray-700">Taps multiplier<select value={promoMultiplier} onChange={e=>setPromoMultiplier(e.target.value)} className="mt-1 w-full rounded-xl border border-rose-200 px-3 py-3"><option value="2">2x</option><option value="3">3x</option><option value="4">4x</option><option value="5">5x</option></select><span className="mt-1 block text-xs font-normal text-gray-500">Applies to tap earnings for the selected code duration.</span></label>}
  {promoRewardType==="auto_tap"&&<label className="text-sm font-semibold text-gray-700">Auto tap duration<select value={promoAutoTapMinutes} onChange={e=>setPromoAutoTapMinutes(e.target.value)} className="mt-1 w-full rounded-xl border border-rose-200 px-3 py-3"><option value="30">30 minutes</option><option value="60">1 hour</option><option value="180">3 hours</option><option value="360">6 hours</option><option value="720">12 hours</option><option value="1440">24 hours</option></select><span className="mt-1 block text-xs font-normal text-gray-500">One tap per second while the app is open and visible, including when offline; taps sync after reconnection.</span></label>}
  <label className="text-sm font-semibold text-gray-700">Code validity (hours)<input type="number" min="1" max="8760" step="1" required value={promoDurationHours} onChange={e=>setPromoDurationHours(e.target.value)} className="mt-1 w-full rounded-xl border border-rose-200 px-3 py-3"/><span className="mt-1 block text-xs font-normal text-gray-500">{promoRewardType==="multiplier"?"The multiplier also lasts this long after redemption.":"How long users can redeem this code."}</span></label>
  <label className="text-sm font-semibold text-gray-700">Number of slots<input type="number" min="1" max="100000" step="1" required value={promoSlots} onChange={e=>setPromoSlots(e.target.value)} className="mt-1 w-full rounded-xl border border-rose-200 px-3 py-3"/></label>
  <div className="flex items-end"><button disabled={promoBusy} className="w-full rounded-xl bg-rose-600 px-4 py-3 font-bold text-white disabled:opacity-50">{promoBusy?"Generating…":"Generate 6-digit code"}</button></div>
 </form>
 {createdPromoCode&&<div className="mt-4 rounded-xl bg-emerald-50 p-4"><p className="text-xs font-bold uppercase text-emerald-700">New code — copy before leaving</p><div className="mt-2 flex flex-wrap items-center justify-between gap-2"><strong className="font-mono text-3xl tracking-[0.25em] text-gray-900">{createdPromoCode.code}</strong><button onClick={()=>void navigator.clipboard.writeText(createdPromoCode.code).then(()=>showFeedback("Copied","Promo code copied to clipboard.","success")).catch(()=>showFeedback("Copy failed","Please copy the code manually.","error"))} className="rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-bold text-emerald-800">Copy code</button></div><p className="mt-2 text-xs text-emerald-800">{createdPromoCode.reward_type==="multiplier"?String(createdPromoCode.multiplier)+"x tap multiplier":createdPromoCode.reward_type==="auto_tap"?"Auto tap · "+({30:"30 minutes",60:"1 hour",180:"3 hours",360:"6 hours",720:"12 hours",1440:"24 hours"} as Record<number,string>)[Number(createdPromoCode.auto_tap_minutes)]:Number(createdPromoCode.tap_value).toLocaleString()+" bonus taps"} · {createdPromoCode.slots} slots · code expires {new Date(createdPromoCode.expires_at).toLocaleString()}</p></div>}
 <div className="mt-5 flex items-center justify-between"><h4 className="font-bold text-gray-900">Created codes</h4><button onClick={()=>void loadPromoCodes()} className="text-sm font-bold text-rose-600">Refresh</button></div>
 <div className="mt-3 space-y-2">{promoCodes.length?promoCodes.map(row=><div key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-gray-50 p-3"><div><p className="font-mono text-lg font-black tracking-widest text-gray-900">{row.code}</p><p className="text-xs text-gray-500">{row.reward_type==="multiplier"?String(row.multiplier)+"x multiplier · "+row.duration_hours+"h":row.reward_type==="auto_tap"?"Auto tap · "+({30:"30m",60:"1h",180:"3h",360:"6h",720:"12h",1440:"24h"} as Record<number,string>)[Number(row.auto_tap_minutes)]:Number(row.tap_value).toLocaleString()+" taps"} · {row.redemption_count}/{row.max_redemptions} slots used</p><p className="text-xs text-gray-500">Expires {new Date(row.expires_at).toLocaleString()}</p></div><span className={"rounded-full px-3 py-1 text-xs font-bold "+(row.is_active&&new Date(row.expires_at)>new Date()&&row.redemption_count<row.max_redemptions?"bg-emerald-100 text-emerald-700":"bg-gray-200 text-gray-600")}>{!row.is_active?"Inactive":new Date(row.expires_at)<=new Date()?"Expired":row.redemption_count>=row.max_redemptions?"Fully redeemed":"Active"}</span></div>):<p className="rounded-xl bg-gray-50 p-3 text-sm text-gray-500">No reward codes created yet.</p>}</div>
 <p className="mt-3 text-xs leading-5 text-gray-500">Tap codes credit wallet bonuses. Multipliers increase only the redeemer's verified tap reward, not referral commissions. Auto tap adds one pending tap per second while the app is open and visible, even without internet. Pending taps are saved on this device and submitted for server verification after reconnection. It cannot run while the browser is closed.</p>
</section>
{adminData.tapAnalytics&&<section className="mt-7 space-y-5">
 <div><div className="mb-3 flex items-center gap-2"><Heart className="text-rose-600" size={20}/><h3 className="text-lg font-black text-gray-900">Tap Analytics</h3></div>
 <div className="rounded-2xl bg-rose-600 p-5 text-white"><p className="text-xs font-bold uppercase tracking-wide text-rose-100">Overall verified heart taps</p><p className="mt-2 text-3xl font-black">{Number(adminData.tapAnalytics.overall?.total_taps??0).toLocaleString()}</p></div></div>
 <div className="grid gap-4 lg:grid-cols-3">
  {([{key:"daily",title:"Daily taps · last 30 days",rows:adminData.tapAnalytics.daily??[]},{key:"monthly",title:"Monthly taps · last 12 months",rows:adminData.tapAnalytics.monthly??[]},{key:"yearly",title:"Yearly taps · all years",rows:adminData.tapAnalytics.yearly??[]}]).map(group=><div key={group.key} className="rounded-xl border border-rose-100 p-4"><h4 className="mb-3 font-bold text-gray-900">{group.title}</h4><div className="max-h-72 space-y-2 overflow-y-auto">{group.rows.length?group.rows.slice().reverse().map((row:any)=><div key={row.period} className="flex items-center justify-between gap-2 border-b border-gray-100 pb-2 text-sm"><span className="text-gray-600">{group.key==="daily"?new Date(row.period+"T00:00:00").toLocaleDateString("en-PH",{month:"short",day:"numeric",year:"numeric"}):group.key==="monthly"?new Date(row.period+"T00:00:00").toLocaleDateString("en-PH",{month:"short",year:"numeric"}):new Date(row.period+"T00:00:00").getFullYear()}</span><strong className="text-gray-900">{Number(row.total_taps).toLocaleString()}</strong></div>):<p className="text-sm text-gray-500">No tap activity yet.</p>}</div></div>)}
 </div>

 <p className="rounded-lg bg-gray-50 p-3 text-xs text-gray-500">Analytics use verified, server-accepted tap counts and Philippine calendar dates. Pending or rejected taps are excluded.</p>
</section>}<div className="mt-6">
 <div className="flex flex-wrap items-center justify-between gap-3">
  <div><h3 className="font-bold text-gray-900">GCash withdrawal management</h3><p className="mt-1 text-xs text-gray-500">Review requests by status and manage each payout.</p></div>
  <button disabled={adminLoading} onClick={()=>void (async()=>{setAdminLoading(true);const {data,error}=await supabase!.functions.invoke("admin-dashboard",{body:{}});if(!error&&data?.role)setAdminData(data);else if(error)showFeedback("Refresh failed",error.message,"error");setAdminLoading(false);})()} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-700">Refresh</button>
 </div>
 <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
  {(["pending","approved","rejected","paid"] as const).map(status=>{const count=(adminData.withdrawals??[]).filter((w:any)=>w.status===status).length;return <button key={status} onClick={()=>setAdminWithdrawalFilter(status)} className={`rounded-xl border px-3 py-3 text-left transition ${adminWithdrawalFilter===status?"border-rose-300 bg-rose-50 ring-2 ring-rose-100":"border-gray-200 bg-white hover:bg-gray-50"}`}><span className="block text-xs font-bold uppercase tracking-wide text-gray-500">{status}</span><strong className="mt-1 block text-2xl text-gray-900">{count}</strong></button>;})}
 </div>
 <div className="mt-4 overflow-hidden rounded-xl border border-gray-200 bg-white"><div className="overflow-x-auto">
  <table className="w-full min-w-[1040px] border-collapse text-left text-sm">
   <thead className="bg-gray-50 text-[11px] uppercase tracking-wide text-gray-500"><tr><th className="px-4 py-3">UserID</th><th className="px-4 py-3">Account name</th><th className="px-4 py-3">Account Number</th><th className="px-4 py-3 text-right">Amount</th><th className="px-4 py-3">Requested</th><th className="px-4 py-3">Actions</th></tr></thead>
   <tbody className="divide-y divide-gray-100">
    {(adminData.withdrawals??[]).filter((item:any)=>item.status===adminWithdrawalFilter).length===0?<tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-gray-500">No {adminWithdrawalFilter} withdrawal requests.</td></tr>:(adminData.withdrawals??[]).filter((item:any)=>item.status===adminWithdrawalFilter).map((item:any)=><tr key={item.id} className="align-top hover:bg-gray-50/70">
     <td className="px-4 py-4"><span className="block max-w-[180px] truncate font-mono text-xs text-gray-600" title={item.userId}>{item.userId}</span><span className="mt-1 block text-[10px] text-gray-400">ID: {item.id.slice(0,8)}</span></td>
     <td className="px-4 py-4"><span className="font-semibold text-gray-900">{item.accountName||"—"}</span><span className="mt-1 block text-xs text-gray-400">{item.payoutMethod||"GCash"}</span></td>
     <td className="px-4 py-4 font-mono text-sm text-gray-700">{item.gcashNumber||"Unavailable"}</td>
     <td className="px-4 py-4 text-right font-black text-gray-900">{php(item.amount)}</td>
     <td className="px-4 py-4 text-xs text-gray-500">{new Date(item.requestedAt).toLocaleString("en-PH")}</td>
     <td className="px-4 py-4"><div className="flex max-w-[420px] flex-wrap gap-2">
      <button onClick={()=>{const detail="UserID: "+item.userId+"\nAccount name: "+(item.accountName||"—")+"\nGCash number: "+(item.gcashNumber||"Unavailable")+"\nAmount: "+php(item.amount)+"\nStatus: "+item.status;setPopup({title:"Verify withdrawal details",message:detail,kind:"info"});}} className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-700">Verify</button>
      {item.status==="pending"&&<button disabled={withdrawalBusy} onClick={()=>void reviewWithdrawal(item.id,"approve")} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Approved</button>}
      {(item.status==="pending"||item.status==="approved")&&<button disabled={withdrawalBusy} onClick={()=>void reviewWithdrawal(item.id,"reject")} className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Reject</button>}
      {(item.status==="approved"||item.status==="rejected")&&<button disabled={withdrawalBusy} onClick={()=>void reviewWithdrawal(item.id,"pending")} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 disabled:opacity-50">Mark as pending</button>}
      {item.status==="approved"&&<><input aria-label="GCash transaction reference" value={adminPayoutReference} onChange={e=>setAdminPayoutReference(e.target.value)} placeholder="GCash reference" className="w-36 rounded-lg border px-2 py-2 text-xs"/><button disabled={withdrawalBusy||!adminPayoutReference.trim()} onClick={()=>void reviewWithdrawal(item.id,"paid")} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Mark paid</button></>}
     </div></td>
    </tr>)}
   </tbody>
  </table>
 </div><div className="border-t border-gray-100 px-4 py-3 text-xs text-gray-500">Showing {(adminData.withdrawals??[]).filter((item:any)=>item.status===adminWithdrawalFilter).length} {adminWithdrawalFilter} request(s). Scroll horizontally to see all columns.</div></div>
</div><p className="mt-5 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Manual payouts only. Send the GCash transfer in your GCash app first; then mark the request paid and enter its transaction reference. Never mark a request paid before the transfer succeeds.</p></>:adminLoading?<p className="mt-5 text-sm text-gray-500">Loading admin metrics…</p>:<p className="mt-5 rounded-lg bg-gray-50 p-3 text-sm text-gray-600">{adminError||"Admin dashboard data is unavailable."}</p>}</section>}
    <nav className="ltc-mobile-nav lg:hidden" aria-label="Quick navigation">
     {navItems.filter(item=>["dashboard","referrals","withdrawals","notifications"].includes(item.id)).map(item=>{const Icon=item.icon;return <button key={item.id} onClick={()=>navigate(item.id)} aria-current={activeView===item.id?"page":undefined} className={activeView===item.id?"is-active":""}><Icon size={19}/><span>{item.id==="notifications"?"Alerts":item.label}</span></button>;})}
    </nav>
    <p role="status" className="mt-5 rounded-xl border border-rose-100 bg-white p-3 text-sm text-gray-600">{notice}</p>
    {popup&&<div className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-950/60 p-4" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setPopup(null);}}>
     <div role="alertdialog" aria-modal="true" aria-labelledby="withdrawal-popup-title" className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
      <div className={"mx-auto flex h-14 w-14 items-center justify-center rounded-full "+(popup.kind==="success"?"bg-emerald-100 text-emerald-600":popup.kind==="error"?"bg-rose-100 text-rose-600":"bg-blue-100 text-blue-600")}>
       {popup.kind==="success"?<ShieldCheck size={28}/>:popup.kind==="error"?<Wallet size={28}/>:<ShieldCheck size={28}/>}
      </div>
      <h3 id="withdrawal-popup-title" className="mt-4 text-center text-xl font-black text-gray-900">{popup.title}</h3>
      <p className="mt-2 text-center text-sm leading-6 text-gray-600">{popup.message}</p>
      <button autoFocus onClick={()=>setPopup(null)} className="mt-6 w-full rounded-xl bg-rose-600 px-4 py-3 font-bold text-white shadow-sm transition hover:bg-rose-700">Okay, got it</button>
     </div>
    </div>}
    {!isSupabaseConfigured&&<p className="mt-3 text-center text-xs font-bold text-amber-700">Setup required: Supabase environment variables are not configured.</p>}
    <footer className="py-8 text-center text-xs text-gray-400">LikeToCash · PHP rewards · Manual GCash withdrawals · Admin review required.</footer>
   </main>
  </div>
 </div>;
}
