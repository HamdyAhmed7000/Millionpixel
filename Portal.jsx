import {sectionKeys,sectionUrl,sectionNames} from './sectionRoutes.js';
import SiteLogin from './SiteLogin.jsx';
import './siteLogin.css';
import CinemaPages from './CinemaPages.jsx';
import ScreenLibrary from './ScreenLibrary.jsx';
import MemberNotice from './MemberNotice.jsx';
import PageTracker from './PageTracker.jsx';
import Frequencies from './Frequencies.jsx';
import SiteFooter from './SiteFooter.jsx';
import AdminContent from './AdminContent.jsx';
import {useEffect,useState} from 'react';
import {supabase} from './supabase.js';
import App from './App.jsx';
import LiveAuctions from './LiveAuctions.jsx';
import AdviceExchange from './AdviceExchange.jsx';
import ComedyWill from './ComedyWill.jsx';
import DreamCemetery from './DreamCemetery.jsx';
import './community.css';
import './auctionCyber.css';
export default function Portal(){
 const [route,setRoute]=useState(()=>location.pathname+location.search);
 useEffect(()=>{const update=()=>setRoute(location.pathname+location.search);window.addEventListener('popstate',update);return()=>window.removeEventListener('popstate',update);},[]);
 const path=route.split('?')[0],lang=path.startsWith('/en/')?'en':'ar',ar=lang==='ar';
 const page=/\/(movie-stories|series-stories|latest-news)(?:\/[^/]+)?\/?$/.test(path)?(path.includes('/movie-stories')?'movies':path.includes('/series-stories')?'series':'news'):/\/frequencies(?:\/[^/]+)?\/?$/.test(path)?'frequencies':/\/admin\/?$/.test(path)?'admin':/\/auctions\/?$/.test(path)?'auctions':/\/advice\/?$/.test(path)?'advice':/\/comedy-will\/?$/.test(path)?'will':/\/dreams\/?$/.test(path)?'dreams':/\/login\/?$/.test(path)?'login':'home';
 const [session,setSession]=useState(null),[profile,setProfile]=useState(null);
 useEffect(()=>{if(!supabase)return;let alive=true;supabase.auth.getSession().then(({data})=>{if(alive)setSession(data.session);});const {data}=supabase.auth.onAuthStateChange((_event,s)=>setSession(s));return()=>{alive=false;data.subscription.unsubscribe();};},[]);
 useEffect(()=>{let alive=true;setProfile(null);if(session)supabase.rpc('admin_suite',{p_action:'access',p_data:{}}).then(({data,error})=>{if(alive&&!error)setProfile(data);});return()=>{alive=false;};},[session?.user?.id]);
 const names={...sectionNames(lang),admin:ar?'إدارة المحتوى':'Manage content',login:ar?'تسجيل الدخول':'Sign in'};
 const urls=Object.fromEntries([...sectionKeys,'admin','login'].map(k=>[k,sectionUrl(k,lang)]));
 useEffect(()=>{document.title=page==='home'?'CellTalk':names[page]+' | CellTalk';},[page,lang]);
 const [sections,setSections]=useState(null),[navigation,setNavigation]=useState(null),[configError,setConfigError]=useState(false);
 useEffect(()=>{let alive=true;const load=()=>supabase?.rpc('site_operations',{p_action:'navigation',p_data:{}}).then(({data,error})=>{if(alive){if(!error){setSections(data.sections);setNavigation(data);setConfigError(false);}else setConfigError(true);}}).catch(()=>{if(alive)setConfigError(true);});load();const timer=setInterval(load,30000);window.addEventListener('celltalk-sections-changed',load);window.addEventListener('focus',load);return()=>{alive=false;clearInterval(timer);window.removeEventListener('celltalk-sections-changed',load);window.removeEventListener('focus',load);};},[]);
 useEffect(()=>{
  if(path==='/'&&navigation&&navigation.default_section!=='home'){
   const key=navigation.default_section;
   if(sectionKeys.includes(key)&&navigation.sections[key]===true)location.replace(sectionUrl(key,lang)+location.search);
  }
 },[path,navigation?.default_section,navigation?.sections,lang]);
 const owner=profile?.is_owner===true,hidden=sections?.[page]===false&&!owner;
 if(page!=='admin'&&page!=='login'&&(!sections||configError||(path==='/'&&navigation?.default_section!=='home')))return <main className="hub-page" dir={ar?'rtl':'ltr'}><h1>CellTalk</h1><p role="status">{configError?(ar?'تعذّر التحقق من إتاحة الأقسام. حاول إعادة التحميل.':'Could not check section availability. Please reload.'):(ar?'جاري التحميل…':'Loading…')}</p>{configError&&<button onClick={()=>location.reload()}>{ar?'إعادة المحاولة':'Retry'}</button>}<a href={'/'+lang+'/admin'}>{ar?'الإدارة':'Admin'}</a></main>;
 const publicProfile=profile?{...profile,is_admin:profile.is_admin&&profile.is_owner!==false}:null;
 return <>{!hidden&&<PageTracker key={path} supabase={supabase}/>}<header className="hub-navigation" dir={ar?'rtl':'ltr'}><a className="hub-brand" href="/">C<span>CellTalk</span></a><nav aria-label={ar?'أقسام الموقع':'Site sections'}>{[...new Set([...(navigation?.order||sectionKeys),...sectionKeys,'admin'])].filter(key=>(key==='admin'?profile?.is_admin:sections?.[key]!==false||owner)).map(key=><a key={key} href={urls[key]} aria-current={page===key?'page':undefined}>{names[key]}</a>)}</nav><div className="hub-account-actions"><a className="hub-login-link" href={`/${lang}/login?next=${encodeURIComponent(page==='login'?'/':location.pathname+location.search+location.hash)}`}>{session?(ar?'حسابي':'My account'):(ar?'تسجيل الدخول':'Sign in')}</a>{page!=='home'&&<a className="hub-language" href={`/${ar?'en':'ar'}/${page==='will'?'comedy-will':page==='movies'?'movie-stories':page==='series'?'series-stories':page==='news'?'latest-news':page}`}>{ar?'English':'العربية'}</a>}</div></header>{hidden?<main className="hub-page maintenance-page" dir={ar?'rtl':'ltr'}><span>CellTalk</span><h1>{ar?'القسم غير متاح حاليًا':'This section is currently unavailable'}</h1><p>{ar?'بنجهّز حاجة أحسن. تقدر تستكشف باقي أقسام الموقع.':'We are preparing an update. You can explore the other available sections.'}</p>{navigation?.default_section&&<a href={sectionUrl(navigation.default_section,lang)}>{ar?'الذهاب للصفحة الرئيسية':'Go to the default page'}</a>}</main>:page==='home'?<div className="site-home-frame"><App/></div>:<main className="hub-page">{page==='login'?<SiteLogin supabase={supabase} session={session} lang={lang}/>:page==='series'?<ScreenLibrary key={route} kind="series" lang={lang} supabase={supabase} profile={publicProfile}/>:page==='movies'&&!path.split('/')[3]?<ScreenLibrary key={route} kind="movie" lang={lang} supabase={supabase} profile={publicProfile}/>: (page==='movies'||page==='news')?<CinemaPages key={route} kind={page==='movies'?'movie':'news'} lang={lang} supabase={supabase} session={session} profile={publicProfile}/>:page==='frequencies'?<Frequencies key={route} lang={lang} supabase={supabase} session={session} profile={publicProfile}/>:page==='admin'?<AdminContent supabase={supabase} session={session} profile={profile} lang={lang}/>:page==='auctions'?<LiveAuctions lang={lang} session={session} profile={publicProfile} supabase={supabase}/>:page==='advice'?<AdviceExchange supabase={supabase} session={session} profile={publicProfile}/>:page==='will'?<ComedyWill lang={lang}/>:<DreamCemetery lang={lang} session={session} profile={publicProfile} supabase={supabase}/>}</main>}<MemberNotice supabase={supabase} session={session} lang={lang}/><SiteFooter lang={lang} sections={sections} order={navigation?.order} owner={owner}/></>;
}
