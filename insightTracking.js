import {useEffect} from 'react';
const PREF='celltalk-optional-insights',ID='celltalk-insight-id',SESSION='celltalk-insight-session';
const lifetime=180*86400000;
export function insightPreference(){try{return localStorage.getItem(PREF)||'';}catch{return 'off';}}
function identifiers(){
 if(insightPreference()!=='on')return null;
 try{
  const now=Date.now();let v=JSON.parse(localStorage.getItem(ID)||'null');
  if(!v||now-v.created>lifetime){v={id:crypto.randomUUID(),created:now};localStorage.setItem(ID,JSON.stringify(v));}
  let s=JSON.parse(sessionStorage.getItem(SESSION)||'null');
  if(!s||now-s.last>1800000||s.visitor!==v.id)s={id:crypto.randomUUID(),visitor:v.id};
  s.last=now;sessionStorage.setItem(SESSION,JSON.stringify(s));return {visitor:v.id,session:s.id};
 }catch{return null;}
}
export async function setInsightPreference(on,supabase){
 try{
  const old=JSON.parse(localStorage.getItem(ID)||'null');
  localStorage.setItem(PREF,on?'on':'off');window.dispatchEvent(new Event('celltalk-insight-choice'));
  if(!on&&old?.id){
   const {error}=await supabase.rpc('record_insight',{p_action:'forget',p_visitor:old.id,p_session:null,p_daily:null,p_path:null,p_device:null,p_x:null,p_y:null});
   if(error)throw error;
   localStorage.removeItem(ID);sessionStorage.removeItem(SESSION);
  }
  return true;
 }catch{return false;}
}
export function sendInsight(supabase,action,path,daily,device,x=null,y=null){
 const ids=identifiers();if(!ids)return;
 return supabase.rpc('record_insight',{p_action:action,p_visitor:ids.visitor,p_session:ids.session,p_daily:daily,p_path:path,p_device:device,p_x:x,p_y:y});
}
export function useInsightClicks(supabase,path,getDaily,getDevice){
 useEffect(()=>{
  if(!supabase||/\/admin\/?$/.test(path))return;
  const visit=()=>{try{void sendInsight(supabase,'visit',path,getDaily(),getDevice())?.then(()=>{},()=>{});}catch{}};
  const click=e=>{
   if(!e.isTrusted||!e.target?.closest||e.target.closest('input,textarea,select,[contenteditable],form,.insight-privacy'))return;
   try{
    const root=document.documentElement,w=Math.max(root.scrollWidth,innerWidth),h=Math.max(root.scrollHeight,innerHeight);
    const x=Math.max(0,Math.min(11,Math.floor((e.clientX+scrollX)/w*12)));
    const y=Math.max(0,Math.min(11,Math.floor((e.clientY+scrollY)/h*12)));
    void sendInsight(supabase,'click',path,getDaily(),getDevice(),x,y)?.then(()=>{},()=>{});
   }catch{}
  };
  window.addEventListener('celltalk-insight-choice',visit);document.addEventListener('click',click,true);
  return()=>{window.removeEventListener('celltalk-insight-choice',visit);document.removeEventListener('click',click,true);};
 },[supabase,path,getDaily,getDevice]);
}
