import {useState} from 'react';
import {sectionNames} from './sectionRoutes.js';

export default function SectionNavigationSettings({supabase,lang,rows,defaultSection,onSaved}) {
 const ar=lang==='ar',names=sectionNames(lang);
 const [order,setOrder]=useState(()=>rows.map(r=>r.key)),[chosen,setChosen]=useState(defaultSection);
 const [reason,setReason]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const visible=new Set(rows.filter(r=>r.visible).map(r=>r.key));
 const move=(i,step)=>setOrder(current=>{const next=[...current];[next[i],next[i+step]]=[next[i+step],next[i]];return next;});
 const save=async e=>{
  e.preventDefault();if(busy)return;setBusy(true);setMessage('');
  try {
   const {error}=await supabase.rpc('site_operations',{p_action:'set_navigation',p_data:{order,default_section:chosen,reason:reason.trim()}});
   if(error)throw error;
   setReason('');setMessage(ar?'تم حفظ ترتيب الأقسام والصفحة الافتراضية.':'Section order and default page saved.');
   await onSaved();window.dispatchEvent(new Event('celltalk-sections-changed'));
  } catch {setMessage(ar?'تعذّر الحفظ. اختر قسمًا ظاهرًا واكتب سبب القرار.':'Could not save. Choose a visible section and enter a reason.');}
  finally{setBusy(false);}
 };
 return <form className="community-card section-navigation-settings" onSubmit={save}>
  <h3>{ar?'ترتيب الأقسام والصفحة الافتراضية':'Section order and default page'}</h3>
  <p>{ar?'رتّب الأقسام بأسهم الأعلى والأسفل. الترتيب يظهر في قوائم الموقع على الكمبيوتر والموبايل.':'Use the arrows to arrange sections in the site menus on desktop and mobile.'}</p>
  <ol className="section-order-list">{order.map((key,i)=><li key={key}>
   <span>{i+1}. {names[key]||key} {!visible.has(key)&&<small>{ar?'مخفي':'Hidden'}</small>}</span>
   <div><button type="button" disabled={busy||i===0} aria-label={(ar?'نقل لأعلى ':'Move up ')+(names[key]||key)} onClick={()=>move(i,-1)}>↑</button>
   <button type="button" disabled={busy||i===order.length-1} aria-label={(ar?'نقل لأسفل ':'Move down ')+(names[key]||key)} onClick={()=>move(i,1)}>↓</button></div>
  </li>)}</ol>
  <label>{ar?'الصفحة الافتراضية عند فتح الموقع':'Default page when opening the site'}
   <select value={chosen||''} onChange={e=>setChosen(e.target.value)} required>{order.filter(k=>visible.has(k)).map(k=><option key={k} value={k}>{names[k]||k}</option>)}</select>
  </label>
  <label>{ar?'سبب التعديل':'Reason for change'}<input required minLength={5} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
  <button className="community-primary" disabled={busy||!visible.has(chosen)}>{ar?'حفظ ترتيب الأقسام':'Save section navigation'}</button>
  {message&&<p role="status">{message}</p>}
 </form>;
}
