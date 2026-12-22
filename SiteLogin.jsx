import {useState} from 'react';

export default function SiteLogin({supabase, session, lang}) {
 const ar=lang==='ar';
 const [mode,setMode]=useState('signin'),[email,setEmail]=useState(''),[password,setPassword]=useState('');
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const requested=new URLSearchParams(location.search).get('next')||'/';
 let next='/';
 try {
  const target=new URL(requested,location.origin);
  if(requested.startsWith('/')&&target.origin===location.origin&&!target.pathname.includes('/login'))next=target.pathname+target.search+target.hash;
 } catch {}
 const submit=async e=>{
  e.preventDefault();if(busy||!supabase)return;
  setBusy(true);setMessage('');
  try {
   let result;
   if(mode==='magic') result=await supabase.auth.signInWithOtp({email:email.trim(),options:{emailRedirectTo:location.origin}});
   else if(mode==='signup') result=await supabase.auth.signUp({email:email.trim(),password,options:{emailRedirectTo:location.origin}});
   else result=await supabase.auth.signInWithPassword({email:email.trim(),password});
   if(result.error) throw result.error;
   if(result.data.session){location.assign(next);return;}
   setMessage(mode==='magic'?(ar?'راجع بريدك لفتح رابط الدخول.':'Check your email for the sign-in link.'):(ar?'راجع بريدك لتأكيد حسابك.':'Check your email to confirm your account.'));
   setPassword('');
  } catch(error){setMessage(error.message||(ar?'تعذّر تسجيل الدخول. حاول مرة أخرى.':'Could not sign in. Please try again.'));}
  finally{setBusy(false);}
 };
 const signOut=async()=>{if(busy||!supabase)return;setBusy(true);try{const {error}=await supabase.auth.signOut();if(error)throw error;setMessage(ar?'تم تسجيل الخروج.':'Signed out.');}catch(error){setMessage(error.message);}finally{setBusy(false);}};
 return <section className="site-login-page" dir={ar?'rtl':'ltr'}>
  <div className="site-login-card">
   <span className="site-login-brand">CellTalk</span>
   <h1>{session?(ar?'حسابك':'Your account'):mode==='signup'?(ar?'إنشاء حساب':'Create an account'):(ar?'تسجيل الدخول':'Sign in')}</h1>
   {session?<><p dir="auto">{session.user.email}</p><button disabled={busy} onClick={signOut}>{ar?'تسجيل الخروج':'Sign out'}</button><a href={next}>{ar?'الرجوع للموقع':'Back to the site'}</a></>:<>
    <p>{ar?'ادخل حسابك للمشاركة ومتابعة محتواك على CellTalk.':'Access your account to participate and manage your content on CellTalk.'}</p>
    <div className="site-login-modes">
     {['signin','signup','magic'].map((m,i)=><button key={m} type="button" aria-pressed={mode===m} onClick={()=>{setMode(m);setMessage('');}}>{(ar?['دخول','حساب جديد','رابط البريد']:['Sign in','Sign up','Email link'])[i]}</button>)}
    </div>
    <form onSubmit={submit}>
     <label>{ar?'البريد الإلكتروني':'Email address'}<input type="email" required autoComplete="email" dir="ltr" value={email} onChange={e=>setEmail(e.target.value)}/></label>
     {mode!=='magic'&&<label>{ar?'كلمة المرور':'Password'}<input type="password" required minLength={6} autoComplete={mode==='signup'?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)}/></label>}
     <button type="submit" disabled={busy||!supabase}>{busy?(ar?'جاري الانتظار…':'Please wait…'):mode==='magic'?(ar?'إرسال رابط الدخول':'Send sign-in link'):mode==='signup'?(ar?'إنشاء حساب':'Create account'):(ar?'تسجيل الدخول':'Sign in')}</button>
    </form>
   </>}
   {message&&<p role="status">{message}</p>}
   {!supabase&&<p role="alert">{ar?'تسجيل الدخول غير متاح حاليًا.':'Sign-in is currently unavailable.'}</p>}
  </div>
 </section>;
}
