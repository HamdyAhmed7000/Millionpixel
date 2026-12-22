import {useEffect} from 'react';
import {sendInsight,useInsightClicks} from './insightTracking.js';

function deviceClass(){
 const ua=navigator.userAgent||'';
 if(/iPad|Tablet|Android(?!.*Mobile)/i.test(ua)||(/Macintosh/i.test(ua)&&navigator.maxTouchPoints>1))return 'tablet';
 if(/Mobile|iPhone|iPod/i.test(ua))return 'mobile';
 return /Windows|Macintosh|Linux|CrOS/i.test(ua)?'desktop':'unknown';
}
function visitor(){
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 let value=JSON.parse(localStorage.getItem('celltalk-daily-visitor')||'null');
 if(value?.day!==day||!value?.id){value={day,id:crypto.randomUUID()};localStorage.setItem('celltalk-daily-visitor',JSON.stringify(value));}
 return value.id;
}
function attribution(){
 try{
  const stored=sessionStorage.getItem('celltalk-attribution');if(stored)return JSON.parse(stored);
  let host='';try{host=new URL(document.referrer).hostname.toLowerCase();}catch{}
  if(['celltalk.info','www.celltalk.info','millionpixel-pi.vercel.app',location.hostname].includes(host))host='';
  const source=!host?'direct':/(^|\.)(google\.[a-z.]+|bing.com|duckduckgo.com|search.yahoo.com)$/.test(host)?'search':/(^|\.)(facebook.com|instagram.com|t.co|twitter.com|x.com|youtube.com|tiktok.com|reddit.com|linkedin.com|l.facebook.com)$/.test(host)?'social':'referral';
  const result={source,host};sessionStorage.setItem('celltalk-attribution',JSON.stringify(result));return result;
 }catch{return {source:'unknown',host:''};}
}
export default function PageTracker({supabase}){
 useInsightClicks(supabase,location.pathname,visitor,deviceClass);
 useEffect(()=>{
  if(!supabase||/\/admin\/?$/.test(location.pathname))return;
  const path=location.pathname;let recorded=null,disposed=false;
  async function ping(){
   try{
    const id=visitor(),active=!document.hidden;
    if(active&&recorded!==id){
     const a=attribution();
     const {error}=await supabase.rpc('record_visit_audience',{p_path:path,p_visitor:id,p_source:a.source,p_host:a.host,p_device:deviceClass()});
     if(error||disposed)return;recorded=id;
     try{void sendInsight(supabase,'visit',path,id,deviceClass())?.then(()=>{},()=>{});}catch{}
    }
    if(recorded!==id)return;
    await Promise.all([
     supabase.rpc('browser_heartbeat',{p_path:path,p_visitor:id}),
     supabase.rpc('record_reading_time',{p_path:path,p_visitor:id,p_active:active})
    ]);
   }catch{}
  }
  ping();const timer=setInterval(()=>{if(!document.hidden)ping();},60000);
  document.addEventListener('visibilitychange',ping);
  return()=>{disposed=true;clearInterval(timer);document.removeEventListener('visibilitychange',ping);
   if(recorded)try{void supabase.rpc('record_reading_time',{p_path:path,p_visitor:recorded,p_active:false}).then(()=>{},()=>{});}catch{}
  };
 },[supabase]);
 return null;
}
