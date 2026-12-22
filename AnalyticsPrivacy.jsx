import {useState} from 'react';
import {insightPreference,setInsightPreference} from './insightTracking.js';
import {supabase} from './supabase.js';
import './insights.css';
export default function AnalyticsPrivacy({lang}){
 const ar=lang==='ar',[choice,setChoice]=useState(insightPreference),[open,setOpen]=useState(false),[notice,setNotice]=useState('');
 if(/\/admin\/?$/.test(location.pathname))return null;
 async function choose(on){
  setChoice(on?'on':'off');setOpen(false);
  const ok=await setInsightPreference(on,supabase);
  if(!ok)setNotice(ar?'تم إيقاف التتبع، وتعذّر حذف السجل السابق الآن. أعد المحاولة من الإعدادات.':'Tracking stopped. Previous history could not be removed yet. Retry in settings.');
  else setNotice('');
 }
 const explanation=ar?'بموافقتك فقط، نقيس مسارات الصفحات والضغطات المجمّعة وعودة المتصفح باستخدام معرّف عشوائي لمدة تصل إلى ١٨٠ يومًا. يمكنك إيقافه وحذف سجل المتصفح من هنا.':'With your permission, we measure page journeys, aggregate clicks and returning browsers using a random identifier for up to 180 days. You can stop and remove this browser’s history here.';
 const buttons=<><button onClick={()=>choose(true)}>{ar?'السماح':'Allow'}</button><button onClick={()=>choose(false)}>{ar?'رفض / إيقاف':'Decline / stop'}</button></>;
 return <div className="insight-privacy" dir={ar?'rtl':'ltr'}>
  {!choice&&!open&&<aside className="insight-consent"><strong>{ar?'تحليلات اختيارية':'Optional analytics'}</strong><p>{explanation}</p><div>{buttons}</div></aside>}
  <button className="insight-settings" onClick={()=>setOpen(true)}>{ar?'إعدادات تحليلات الخصوصية':'Analytics privacy settings'}</button>
  {open&&<div className="insight-consent-overlay" onMouseDown={()=>setOpen(false)}><section role="dialog" aria-modal="true" aria-label={ar?'إعدادات التحليلات':'Analytics settings'} onMouseDown={e=>e.stopPropagation()}>
   <h3>{ar?'إعدادات التحليلات':'Analytics settings'}</h3><p>{explanation}</p><div>{buttons}<button onClick={()=>setOpen(false)}>{ar?'إغلاق':'Close'}</button></div>
  </section></div>}
  {notice&&<p role="status">{notice}</p>}
 </div>;
}
