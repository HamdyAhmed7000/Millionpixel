import {useEffect,useState} from 'react';
import './screenOrder.css';

export default function ScreenOrder({supabase,lang}){
 const ar=lang==='ar';
 const [kind,setKind]=useState('movie'),[edition,setEdition]=useState(lang),[page,setPage]=useState(0);
 const [query,setQuery]=useState(''),[q,setQ]=useState(''),[rows,setRows]=useState([]),[pins,setPins]=useState([]),[more,setMore]=useState(false);
 const [edits,setEdits]=useState({}),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[refresh,setRefresh]=useState(0);
 useEffect(()=>{const t=setTimeout(()=>{setQ(query.trim());setPage(0);},300);return()=>clearTimeout(t);},[query]);
 useEffect(()=>{let live=true;const movie=kind==='movie';
  supabase.rpc(movie?'movie_editorial':'screen_library',{p_action:movie?'list':'order_list',p_data:{kind,lang:movie?edition:lang,page,q}}).then(({data,error})=>{
   if(!live)return;if(error){setMessage(ar?'تعذّر تحميل الترتيب.':'Could not load ordering.');return;}
   setRows(data.items.slice(0,50));setPins(data.pinned||[]);setMore(data.items.length>50);setEdits({});
  }).catch(()=>{if(live)setMessage(ar?'تعذّر الاتصال.':'Connection failed.');});return()=>{live=false;};
 },[supabase,kind,edition,lang,page,q,refresh]);
 const change=(r,key,value)=>setEdits(old=>({...old,[r.id]:{display_order:r.display_order??'',pin_slot:r.pin_slot??'',...old[r.id],[key]:value}}));
 const save=async r=>{
  if(busy||!edits[r.id])return;
  const edit=edits[r.id],movie=kind==='movie',order=edit.display_order===''?null:Number(edit.display_order),slot=edit.pin_slot===''?null:Number(edit.pin_slot);
  if(order!==null&&(!Number.isSafeInteger(order)||order<0)){setMessage(ar?'اكتب رقم ترتيب صحيحًا.':'Enter a valid order number.');return;}
  setBusy(true);try{
   const {error}=await supabase.rpc(movie?'movie_editorial':'screen_library',{p_action:movie?'save':'order_save',p_data:{kind,lang:movie?edition:lang,id:r.id,display_order:order,...(movie?{pin_slot:slot}:{}),reason:reason.trim().length>=5?reason.trim():(ar?'تحديث ترتيب المحتوى وتثبيته':'Update editorial ordering and pin selection')}});
   if(error)throw error;setMessage(ar?'تم حفظ الترتيب.':'Ordering saved.');setRefresh(x=>x+1);
  }catch(e){setMessage(e.message?.includes('PIN_OCCUPIED')?(ar?'المكان مثبت لفيلم آخر. ألغِ تثبيته أولًا.':'This slot is occupied. Unpin the other movie first.'):(ar?'تعذّر الحفظ.':'Could not save.'));}finally{setBusy(false);}
 };
 const row=r=>{
  const edit=edits[r.id]||{display_order:r.display_order??'',pin_slot:r.pin_slot??''};
  return <div className="screen-order-row" key={r.id}><div className="screen-order-title"><strong dir="auto">{r.title}</strong><small>{[r.english_title,r.release_year,r.lang].filter(Boolean).join(' · ')}{kind==='movie'&&<> · {ar?'رقم النشر':'Publication no.'} <bdi>#{r.movie_number}</bdi></>}</small></div>
   <label>{ar?'ترتيب العرض':'Display order'}<input type="number" min="0" step="1" value={edit.display_order} onChange={e=>change(r,'display_order',e.target.value)}/></label>
   {kind==='movie'&&<label>{ar?'التثبيت':'Pin slot'}<select value={edit.pin_slot} onChange={e=>change(r,'pin_slot',e.target.value)}><option value="">{ar?'بدون تثبيت':'Not pinned'}</option>{[1,2,3].map(n=><option key={n} value={n} disabled={pins.some(p=>p.pin_slot===n&&p.id!==r.id)}>{n}</option>)}</select></label>}
   <button disabled={busy||!edits[r.id]} onClick={()=>save(r)}>{ar?'حفظ':'Save'}</button></div>;
 };
 const reset=()=>{setPage(0);setEdits({});setMessage('');};
 return <section className={'screen-order '+kind}><h2>{ar?'ترتيب الأفلام والمسلسلات':'Movie and series ordering'}</h2>
 <p>{ar?'رقم النشر ثابت حسب أول نشر. ترتيب العرض مستقل عن سنة الفيلم، والأرقام الأصغر تظهر أولًا. ثبّت حتى ٣ أفلام في أول الصفحة.':'Publication numbers stay fixed after first publication. Display order is independent of release year. Lower values appear first. Pin up to three movies at the top.'}</p>
 <div className="screen-order-tools"><select aria-label={ar?'نوع المحتوى':'Content type'} value={kind} onChange={e=>{setKind(e.target.value);reset();}}><option value="movie">{ar?'الأفلام':'Movies'}</option><option value="series">{ar?'المسلسلات':'Series'}</option></select>
 {kind==='movie'&&<label>{ar?'لغة الصفحة':'Page language'}<select value={edition} onChange={e=>{setEdition(e.target.value);reset();}}><option value="ar">العربية</option><option value="en">English</option></select></label>}
 <input type="search" value={query} placeholder={ar?'ابحث بالاسم أو رقم النشر':'Search title or publication number'} onChange={e=>setQuery(e.target.value)}/>
 <label>{ar?'سبب التعديل (اختياري)':'Reason (optional)'}<input value={reason} maxLength={500} onChange={e=>setReason(e.target.value)}/></label></div>
 {message&&<p role="status">{message}</p>}
 {kind==='movie'&&<><h3>{ar?'الأفلام المثبتة في أول الصفحة':'Pinned at the top'}</h3><div className="screen-order-list">{pins.length?pins.map(row):<p>{ar?'لا توجد أفلام مثبتة حاليًا.':'No movies pinned yet.'}</p>}</div><h3>{ar?'باقي الأفلام المنشورة':'Other published movies'}</h3></>}
 <div className="screen-order-list">{rows.length?rows.map(row):<p>{ar?'لا توجد نتائج.':'No results.'}</p>}</div>
 <div className="admin-pagination"><button disabled={!page} onClick={()=>setPage(p=>p-1)}>{ar?'السابق':'Previous'}</button><span>{page+1}</span><button disabled={!more} onClick={()=>setPage(p=>p+1)}>{ar?'التالي':'Next'}</button></div></section>;
}
