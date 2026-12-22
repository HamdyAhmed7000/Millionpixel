import {useEffect,useMemo,useState} from 'react';
import './insights.css';
const n=(v,ar)=>Number(v||0).toLocaleString(ar?'ar-EG':'en-US',{maximumFractionDigits:1});
const stamp=(v,ar)=>new Date(v).toLocaleString(ar?'ar-EG':'en-GB',{timeZone:'Africa/Cairo',dateStyle:'short',timeStyle:'short'});
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function parseCsv(text){
 const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];
  if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
  else if(c===','&&!quoted){row.push(cell);cell='';}
  else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(Boolean))rows.push(row);row=[];cell='';}
  else cell+=c;
 }
 row.push(cell);if(row.some(Boolean))rows.push(row);return rows;
}
function SeoPanel({supabase,ar}){
 const [data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[dimension,setDimension]=useState('pages'),[start,setStart]=useState(''),[end,setEnd]=useState(today),[preview,setPreview]=useState(null),[message,setMessage]=useState(''),[selected,setSelected]=useState('');
 async function load(){const {data,error}=await supabase.rpc('admin_seo',{p_action:'read',p_data:{}});if(error)setError(ar?'تعذّر تحميل لوحة SEO.':'Could not load SEO dashboard.');else setData(data);}
 useEffect(()=>{load();},[supabase]);
 async function readFile(file){
  setPreview(null);setError('');setMessage('');if(!file)return;
  try{
   if(file.size>3000000)throw Error();
   const [header,...rows]=parseCsv((await file.text()).replace(/^\uFEFF/,''));
   const h=header.map(v=>v.trim().toLowerCase());
   const idx=(en,arab)=>h.findIndex(x=>x===en||x===arab);
   const clicks=idx('clicks','النقرات'),impressions=idx('impressions','مرات الظهور'),position=idx('position','الموضع');
   if(clicks<0||impressions<0||position<0||rows.length>5000)throw Error();
   const number=v=>Number(String(v??'').replace(/[,٬]/g,'').trim());
   const parsed=rows.map(r=>({key:(r[0]||'').trim(),clicks:number(r[clicks]),impressions:number(r[impressions]),position:number(r[position])}));
   if(!parsed.length||parsed.some(r=>!r.key||r.key.length>500||![r.clicks,r.impressions,r.position].every(v=>Number.isFinite(v)&&v>=0)||dimension==='pages'&&!/^https:\/\/(www\.)?celltalk\.info(\/|$)/i.test(r.key)))throw Error();
   setPreview({rows:parsed,dimension});
  }catch{setError(ar?'ملف CSV غير صالح. صدّر Pages أو Queries بالإنجليزية أو العربية، بحد أقصى ٥٠٠٠ صف.':'Invalid CSV. Export Pages or Queries with English or Arabic headers, up to 5,000 rows.');}
 }
 async function save(e){e.preventDefault();if(!preview||!start||!end||start>end)return;setBusy(true);setError('');
  const {data,error}=await supabase.rpc('admin_seo',{p_action:'import',p_data:{...preview,start,end}});
  if(error)setError(ar?'تعذّر حفظ الملف. راجع التواريخ والبيانات.':'Import failed. Check the dates and rows.');
  else{setData(data);setPreview(null);setMessage(ar?'تم استيراد التقرير.':'Report imported.');}setBusy(false);
 }
 const imports=(data?.imports||[]).filter(x=>x.dimension===dimension);
 const report=imports.find(x=>x.id===selected)||imports[0],rows=report?.rows||[];
 const clicks=rows.reduce((s,r)=>s+Number(r.clicks),0),impressions=rows.reduce((s,r)=>s+Number(r.impressions),0);
 const labels=ar?{title_ok:'طول العنوان',description_ok:'الوصف',cover_ok:'صورة HTTPS',body_ok:'طول النص'}:{title_ok:'Title length',description_ok:'Description',cover_ok:'HTTPS cover',body_ok:'Text length'};
 return <div className="ins-panel"><h2>{ar?'لوحة SEO':'SEO dashboard'}</h2>
  <p>{ar?'فحص تحريري للمحتوى المنشور وبيانات البحث المستوردة من Google Search Console.':'Editorial checks for published content and imported Google Search Console reports.'}</p>
  {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
  {data&&<><section className="ins-box"><h3>{ar?'جاهزية المحتوى':'Content readiness'}</h3><p>{n(data.total,ar)} {ar?'صفحة منشورة':'published pages'} · {ar?'الفحص يعرض أول ٥٠٠ صفحة حسب الحاجة للمراجعة.':'Showing up to 500 pages, lowest score first.'}</p>
   <div className="ins-scroll">{data.audit.map(r=><details key={r.path} className="ins-audit"><summary><span>{r.title}</span><strong>{r.passed*25}%</strong></summary>
    <ul>{Object.entries(labels).map(([key,l])=><li key={key}>{r[key]?'✓':'○'} {l}</li>)}</ul><a href={r.path} target="_blank" rel="noopener noreferrer">{ar?'افتح الصفحة':'Open page'} ↗</a></details>)}</div>
   <small>{ar?'الفحص يقيس الحقول التحريرية ولا يمثل تقييم Google أو ضمان الفهرسة.':'Checks evaluate editorial fields and do not represent Google ranking or indexing.'}</small>
  </section>
  <section className="ins-box"><h3>{ar?'أداء البحث':'Search performance'}</h3><a href="https://search.google.com/search-console" target="_blank" rel="noopener noreferrer">Google Search Console ↗</a>
   <p>{ar?'استورد CSV من تقرير الأداء بعد تصديره من Search Console. لا يوجد مزامنة تلقائية.':'Import a Performance CSV exported from Search Console. Automatic sync is not connected.'}</p>
   <div className="ins-tabs">{['pages','queries'].map(k=><button key={k} aria-pressed={dimension===k} onClick={()=>{setDimension(k);setPreview(null);setSelected('');}}>{k==='pages'?(ar?'الصفحات':'Pages'):(ar?'عبارات البحث':'Queries')}</button>)}</div>
   {report?<><label>{ar?'التقرير':'Report'} <select value={report.id} onChange={e=>setSelected(e.target.value)}>{imports.map(x=><option key={x.id} value={x.id}>{x.start} — {x.end}</option>)}</select></label>
    <div className="ins-kpis"><div>{ar?'النقرات':'Clicks'} <strong>{n(clicks,ar)}</strong></div><div>{ar?'مرات الظهور':'Impressions'} <strong>{n(impressions,ar)}</strong></div><div>CTR <strong>{n(impressions?clicks/impressions*100:0,ar)}%</strong></div></div>
    <div className="ins-scroll">{[...rows].sort((a,b)=>b.clicks-a.clicks).slice(0,100).map((r,i)=><details className="ins-audit" key={i}><summary><span>{r.key}</span><strong>{n(r.clicks,ar)}</strong></summary><p>{ar?'مرات الظهور':'Impressions'} {n(r.impressions,ar)} · CTR {n(r.impressions?r.clicks/r.impressions*100:0,ar)}% · {ar?'متوسط الموضع':'Position'} {n(r.position,ar)}</p></details>)}</div></>
   :<p>{ar?'لم يُستورد تقرير لهذا النوع بعد.':'No report imported for this dimension yet.'}</p>}
   <form className="ins-import" onSubmit={save}><h4>{ar?'استيراد تقرير':'Import a report'}</h4>
    <label>{ar?'بداية الفترة في التقرير':'Report start'}<input type="date" required value={start} onChange={e=>setStart(e.target.value)}/></label>
    <label>{ar?'نهاية الفترة':'Report end'}<input type="date" required max={today()} value={end} onChange={e=>setEnd(e.target.value)}/></label>
    <label>CSV · {dimension==='pages'?'Pages':'Queries'}<input key={dimension} type="file" accept=".csv,text/csv" onChange={e=>readFile(e.target.files?.[0])}/></label>
    {preview&&<p>{n(preview.rows.length,ar)} {ar?'صف جاهز للحفظ':'rows ready to save'}</p>}
    <button disabled={!preview||busy||!start||!end||start>end}>{ar?'حفظ التقرير':'Save report'}</button>
   </form>
  </section></>}
 </div>;
}
export default function AdminInsights({supabase,lang}){
 const ar=lang==='ar',[tab,setTab]=useState('journey'),[days,setDays]=useState(28),[path,setPath]=useState(''),[device,setDevice]=useState('all'),[data,setData]=useState(null),[error,setError]=useState(''),[reload,setReload]=useState(0),[point,setPoint]=useState(null);
 useEffect(()=>{let live=true;setError('');supabase.rpc('admin_insights',{p_days:days,p_path:path,p_device:device}).then(({data,error})=>{if(!live)return;if(error)setError(ar?'تعذّر تحميل التحليلات.':'Could not load insights.');else setData(data);}).catch(()=>{if(live)setError(ar?'تعذّر الاتصال.':'Connection failed.');});return()=>{live=false;};},[supabase,days,path,device,reload,ar]);
 useEffect(()=>{if(data?.paths?.length&&!path)setPath(data.paths[0].path);},[data,path]);
 const cells=useMemo(()=>new Map((data?.cells||[]).map(c=>[c.x+','+c.y,Number(c.clicks)])),[data]);
 const max=Math.max(1,...cells.values());
 const tabs=[['journey',ar?'رحلة الزائر':'Visitor journey'],['retention',ar?'عودة الزوار':'Retention'],['heat',ar?'خريطة الضغط':'Click heatmap'],['seo','SEO']];
 return <section className="ins-panel"><h2>{ar?'تحليلات متقدمة':'Advanced insights'}</h2>
  <div className="ins-tabs">{tabs.map(([k,l])=><button key={k} aria-pressed={tab===k} onClick={()=>setTab(k)}>{l}</button>)}</div>
  {tab==='seo'?<SeoPanel supabase={supabase} ar={ar}/>:<>
   <div className="ins-tabs">{[7,28,90].map(v=><button key={v} aria-pressed={days===v} onClick={()=>setDays(v)}>{n(v,ar)} {ar?'يوم':'days'}</button>)}<button onClick={()=>setReload(x=>x+1)}>↻ {ar?'تحديث':'Refresh'}</button></div>
   {error&&<p role="alert">{error}</p>}{!data&&<p>{ar?'جاري التحميل…':'Loading…'}</p>}
   {data&&<><p className="ins-note">{ar?'البيانات من الزوار الذين وافقوا على التحليلات الاختيارية فقط، وتبدأ من تفعيل الميزة.':'Data covers visitors who opted into optional analytics, starting when enabled.'}</p>
    {tab==='journey'&&<div className="ins-box"><h3>{ar?'آخر ٢٠ رحلة':'Latest 20 journeys'}</h3>{data.journeys.length?data.journeys.map((j,i)=><details className="ins-audit" key={i}><summary>{ar?'رحلة':'Journey'} {n(i+1,ar)} · {stamp(j.last_at,ar)} · {n(j.steps.length,ar)} {ar?'خطوات':'steps'}</summary>
     <ol>{j.steps.map((s,k)=><li key={k}><a href={s.path} target="_blank" rel="noopener noreferrer"><bdi>{s.path}</bdi></a> · {stamp(s.at,ar)}</li>)}</ol></details>):<p>{ar?'لا توجد رحلات مسجّلة بعد.':'No journeys recorded yet.'}</p>}</div>}
    {tab==='retention'&&<div className="ins-box"><h3>{ar?'معدل العودة':'Return rate'}</h3><p>{ar?'نسبة المتصفحات التي عادت في اليوم المحدد بعد أول زيارة مقاسة. نستبعد من لم يمر عليه وقت كافٍ.':'Share of browsers returning on the exact day after their first measured visit. Incomplete cohorts are excluded.'}</p>
     <div className="ins-kpis">{data.retention.map(r=><div key={r.offset_days}>{ar?'بعد':'Day'} {n(r.offset_days,ar)} {ar?'يوم':''}<strong>{r.eligible?n(r.returned/r.eligible*100,ar)+'%':'—'}</strong><small>{n(r.returned,ar)} / {n(r.eligible,ar)}</small></div>)}</div></div>}
    {tab==='heat'&&<div className="ins-box"><h3>{ar?'خريطة الضغط الحرارية':'Click heatmap'}</h3><div className="ins-tabs"><label>{ar?'الصفحة':'Page'} <select value={path} onChange={e=>{setPath(e.target.value);setPoint(null);}}>{!data.paths.length&&<option value="">—</option>}{data.paths.map(r=><option key={r.path} value={r.path}>{r.path} ({n(r.clicks,ar)})</option>)}</select></label>
     <label>{ar?'الجهاز':'Device'} <select value={device} onChange={e=>setDevice(e.target.value)}>{[['all',ar?'الكل':'All'],['desktop',ar?'كمبيوتر':'Desktop'],['mobile',ar?'هاتف':'Mobile'],['tablet',ar?'لوحي':'Tablet'],['unknown',ar?'غير معروف':'Unknown']].map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label></div>
     {path&&cells.size?<><div className="ins-heat" dir="ltr">{Array.from({length:144},(_,i)=>{const x=i%12,y=Math.floor(i/12),v=cells.get(x+','+y)||0;return <button key={i} style={{background:v?'rgba(245,83,52,'+(0.15+0.85*v/max)+')':'var(--ins-soft)'}} title={n(v,ar)} aria-label={'X '+(x+1)+' Y '+(y+1)+': '+n(v,ar)} onMouseEnter={()=>setPoint({x,y,v})} onFocus={()=>setPoint({x,y,v})} onClick={()=>setPoint({x,y,v})}/>;})}</div>
      <p role="status">{point?(ar?'الخلية':'Cell')+' '+n(point.x+1,ar)+' / '+n(point.y+1,ar)+' · '+n(point.v,ar)+' '+(ar?'ضغطة':'clicks'):(ar?'قف على خلية أو اضغط عليها لعرض العدد.':'Hover or select a cell to see its count.')}</p></>:<p>{ar?'لا توجد ضغطات لهذه الصفحة بعد.':'No clicks for this page yet.'}</p>}
     <small>{ar?'الخريطة تقسم مساحة الصفحة إلى ١٢ × ١٢؛ لا تسجل نصوص الحقول.':'The page is divided into a 12 × 12 grid. Form contents are never recorded.'}</small>
    </div>}
   </>}
  </>}
 </section>;
}
