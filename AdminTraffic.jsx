import {useEffect,useRef,useState} from 'react';
import {downloadCsv} from './adminExports.js';
import './audience.css';

const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const num=(v,ar)=>Number(v||0).toLocaleString(ar?'ar-EG':'en-US',{maximumFractionDigits:1});
const dateLabel=(d,ar)=>new Date(d+'T12:00:00Z').toLocaleDateString(ar?'ar-EG':'en-GB',{timeZone:'Africa/Cairo',month:'short',day:'numeric'});
const hourLabel=(d,ar)=>new Date(d).toLocaleString(ar?'ar-EG':'en-GB',{timeZone:'Africa/Cairo',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const sum=(rows,key)=>(rows||[]).reduce((s,r)=>s+Number(r[key]||0),0);

function Chart({title,rows=[],field='value',ar,bars=false,time=false}){
 const [point,setPoint]=useState(null),ref=useRef(null);
 const max=Math.max(1,...rows.map(r=>Number(r[field]||0))),w=480,h=140,pad=8;
 const x=i=>pad+i*(w-pad*2)/Math.max(1,rows.length-1);
 const y=r=>h-pad-Number(r[field]||0)*(h-pad*2)/max;
 const label=r=>time?hourLabel(r.stamp,ar):dateLabel(r.day,ar);
 const active=point===null?null:rows[Math.min(point,rows.length-1)];
 function move(e){const b=ref.current.getBoundingClientRect();setPoint(Math.max(0,Math.min(rows.length-1,Math.round((e.clientX-b.left)/b.width*(rows.length-1)))));}
 function key(e){if(!['ArrowLeft','ArrowRight','Home','End','Escape'].includes(e.key))return;e.preventDefault();setPoint(p=>e.key==='Escape'?null:e.key==='Home'?0:e.key==='End'?rows.length-1:Math.max(0,Math.min(rows.length-1,(p??0)+(e.key==='ArrowRight'?1:-1))));}
 return <div className="aud-chart-wrap" dir="ltr">
  <div className="aud-chart" ref={ref} tabIndex={rows.length?0:-1} role="group" aria-label={title} onPointerMove={move} onPointerDown={move} onPointerLeave={()=>setPoint(null)} onBlur={()=>setPoint(null)} onKeyDown={key}>
   <svg viewBox={'0 0 '+w+' '+h} preserveAspectRatio="none" aria-hidden="true">
    {[0,1,2,3].map(i=><line key={i} x1="0" x2={w} y1={pad+i*(h-pad*2)/3} y2={pad+i*(h-pad*2)/3} className="aud-gridline"/>)}
    {bars?rows.map((r,i)=><rect key={i} x={x(i)-Math.min(9,(w/Math.max(1,rows.length))*.7)/2} y={y(r)} width={Math.min(9,(w/Math.max(1,rows.length))*.7)} height={Math.max(1,h-pad-y(r))} rx="2" className={point===i?'aud-bar active':'aud-bar'}/>)
     :<polyline points={rows.map((r,i)=>x(i)+','+y(r)).join(' ')} fill="none" className="aud-line" vectorEffect="non-scaling-stroke"/>}
    {active&&<><line x1={x(point)} x2={x(point)} y1={pad} y2={h-pad} className="aud-guide"/><circle cx={x(point)} cy={y(active)} r="4" className="aud-dot"/></>}
   </svg>
   {active&&<div className="aud-tooltip" style={{left:Math.max(14,Math.min(86,x(point)/w*100))+'%'}} dir={ar?'rtl':'ltr'}><span>{label(active)}</span><strong>{num(active[field],ar)}</strong></div>}
  </div>
  {!!rows.length&&<div className="aud-chart-caption"><span>{label(rows[0])}</span><span>{label(rows.at(-1))}</span></div>}
 </div>;
}
function Change({current,previous,ar}){
 if(previous==null)return null;
 if(!Number(previous))return <small className="aud-change">{Number(current)?(ar?'جديد':'New'):'—'}</small>;
 const delta=(Number(current)-Number(previous))/Number(previous)*100;
 return <small className={'aud-change '+(delta<0?'down':'up')}>{delta<0?'↓':'↑'} {num(Math.abs(delta),ar)}%</small>;
}
function Card({title,sub,value,previous,ar,onOpen,children}){
 return <article className="aud-card aud-click-card" onClick={onOpen}>
  <div className="aud-card-heading"><div><h3>{title}</h3>{sub&&<p className="aud-sub">{sub}</p>}</div><button className="aud-open" onClick={e=>{e.stopPropagation();onOpen();}}>{ar?'التفاصيل':'Details'} ↗</button></div>
  {value!=null&&<div className="aud-value"><strong>{num(value,ar)}</strong><Change current={value} previous={previous} ar={ar}/></div>}
  <div onClick={e=>e.stopPropagation()}>{children}</div>
 </article>;
}
function Breakdown({title,rows=[],field,label,ar,onOpen}){
 const total=sum(rows,field);
 return <Card title={title} sub={ar?'اضغط لعرض التفاصيل اليومية':'Open daily breakdown'} ar={ar} onOpen={()=>onOpen(null)}>
  {total?rows.map((r,i)=>{const pct=Number(r[field])*100/total;return <button className="aud-break-row" key={i} onClick={()=>onOpen(r)}>
   <span><span>{label(r)}</span><strong>{num(pct,ar)}%</strong></span><span className="aud-track"><span style={{width:pct+'%'}}/></span>
  </button>;}):<p className="aud-empty">{ar?'لا توجد بيانات بعد':'No data yet'}</p>}
 </Card>;
}
function Detail({item,onClose,ar}){
 const close=useRef(null);
 useEffect(()=>{close.current?.focus();const f=e=>{if(e.key==='Escape')onClose();};window.addEventListener('keydown',f);return()=>window.removeEventListener('keydown',f);},[onClose]);
 return <div className="aud-overlay" onMouseDown={onClose}><section className="aud-dialog" role="dialog" aria-modal="true" aria-label={item.title} onMouseDown={e=>e.stopPropagation()}>
  <header><div><h2>{item.title}</h2><p className="aud-sub">{item.sub|| (ar?'تفاصيل الفترة المحددة':'Selected period details')}</p></div><button ref={close} onClick={onClose}>{ar?'إغلاق':'Close'} ×</button></header>
  {item.value!=null&&<div className="aud-value"><strong>{num(item.value,ar)}</strong><Change current={item.value} previous={item.previous} ar={ar}/></div>}
  {item.rows?.length?<><Chart title={item.title} rows={item.rows} field={item.field||'value'} ar={ar} bars={item.bars} time={item.time}/>
   <div className="aud-detail-list">{[...item.rows].reverse().map((r,i)=><div key={i}><span>{item.time?hourLabel(r.stamp,ar):dateLabel(r.day,ar)}</span><strong>{num(r[item.field||'value'],ar)}</strong></div>)}</div></>:!item.list?.length&&<p className="aud-empty">{ar?'لا توجد بيانات تفصيلية للفترة.':'No detailed data for this period.'}</p>}
  {item.list?.length>0&&<div className="aud-detail-list">{item.list.map((r,i)=><button className="aud-list-row" key={i} onClick={()=>item.select?.(r)} disabled={!item.select}><bdi>{r.label}</bdi><strong>{num(r.value,ar)}</strong></button>)}</div>}
  {item.path&&<a href={item.path} target="_blank" rel="noopener noreferrer">{ar?'افتح الصفحة':'Open page'} ↗</a>}
 </section></div>;
}
export default function AdminTraffic({supabase,lang}){
 const ar=lang==='ar',[day,setDay]=useState(today),[days,setDays]=useState(28),[data,setData]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[refresh,setRefresh]=useState(0),[detail,setDetail]=useState(null);
 useEffect(()=>{let live=true;setLoading(true);setError('');setData(null);
  supabase.rpc('admin_audience_details',{p_day:day,p_days:days}).then(({data,error})=>{if(!live)return;if(error)setError(ar?'تعذّر تحميل الإحصاءات.':'Could not load analytics.');else setData(data);setLoading(false);}).catch(()=>{if(live){setError(ar?'تعذّر الاتصال.':'Connection failed.');setLoading(false);}});return()=>{live=false;};
 },[supabase,day,days,refresh,ar]);
 useEffect(()=>{const t=setInterval(()=>{if(!document.hidden&&!detail)setRefresh(x=>x+1);},60000);return()=>clearInterval(t);},[detail]);
 const labels=ar?{desktop:'كمبيوتر',mobile:'هاتف',tablet:'جهاز لوحي',unknown:'غير معروف',member:'مسجّل الدخول',guest:'زائر',ar:'العربية',en:'الإنجليزية',search:'محركات البحث',social:'التواصل الاجتماعي',direct:'مباشر',referral:'مواقع أخرى',first_seen:'ظهر أول مرة خلال الفترة',returning:'ظهر قبل الفترة'}:
 {desktop:'Desktop',mobile:'Mobile',tablet:'Tablet',unknown:'Unknown',member:'Signed in',guest:'Guest',ar:'Arabic',en:'English',search:'Search',social:'Social',direct:'Direct',referral:'Other websites',first_seen:'First seen in period',returning:'Seen before period'};
 const label=k=>labels[k]||k;
 const reading=(data?.reading||[]).reduce((s,r)=>{s[r.day]=r.seconds;return s;},{});
 const daily=(data?.daily||[]).map(r=>({...r,seconds:reading[r.day]||0}));
 const metrics=[
  {title:ar?'المشاهدات':'Page views',field:'views',prev:'views'},
  {title:ar?'الزوار التقديريون':'Estimated visitors',field:'visitors',prev:'visitors'},
  {title:ar?'التسجيلات الجديدة':'New accounts',field:'registrations',prev:'registrations'},
  {title:ar?'وقت القراءة بالدقائق':'Reading time (minutes)',field:'seconds',prev:'seconds'}
 ];
 const metricRows=m=>daily.map(r=>({day:r.day,value:m.field==='seconds'?Math.round(r.seconds/60*10)/10:r[m.field]}));
 const openMetric=m=>setDetail({title:m.title,value:m.field==='seconds'?Math.round(sum(daily,'seconds')/60):sum(daily,m.field),previous:m.field==='seconds'?Number(data.previous.seconds)/60:data.previous[m.prev],rows:metricRows(m)});
 function openBreak(kind,title,r,key,field){
  const b=r&&data.breakdowns.find(x=>x.kind===kind&&x.key===r[key]);
  if(b)setDetail({title:title+' · '+label(r[key]),value:b.total,rows:b.points});
  else {
   const rows=data[kind==='device'?'devices':kind==='member'?'members':kind==='language'?'languages':kind==='page'?'pages':'sources'];
   setDetail({title,value:sum(rows,field),list:rows.map(x=>({label:label(x[key]),value:x[field],original:x})),
    select:x=>openBreak(kind,title,x.original,key,field)});
  }
 }
 const exportData=()=>downloadCsv('celltalk-traffic-'+data.from+'-'+data.to+'.csv',[
  ['Day','Views','Estimated visitors','Registrations','Reading seconds'],...daily.map(r=>[r.day,r.views,r.visitors,r.registrations,r.seconds]),[],
  ['Hour','Views'],...data.recent_hours.map(r=>[r.stamp,r.views]),[],['Page','Views'],...data.pages.map(r=>[r.path,r.views])
 ]);
 return <section className="audience-panel"><header className="aud-header"><div><h2>{ar?'تحليلات الجمهور والزيارات':'Audience & traffic analytics'}</h2><p>{ar?'اضغط على أي بطاقة لعرض تفاصيلها.':'Open any card for details.'}</p></div>
  <div className="aud-controls"><label>{ar?'تاريخ النهاية':'End date'}<input type="date" value={day} max={today()} onChange={e=>e.target.value&&setDay(e.target.value)}/></label>
   <div className="aud-period">{[7,28,90].map(d=><button key={d} aria-pressed={days===d} onClick={()=>setDays(d)}>{num(d,ar)} {ar?'يوم':'days'}</button>)}</div>
   <button disabled={loading} onClick={()=>setRefresh(x=>x+1)}>↻ {ar?'تحديث':'Refresh'}</button><button disabled={!data} onClick={exportData}>{ar?'تصدير CSV':'Export CSV'}</button></div></header>
  {loading&&<p role="status">{ar?'جاري التحميل…':'Loading…'}</p>}{error&&<p role="alert">{error}</p>}
  {data&&<>
   <div className="aud-trends">
    <Card title={metrics[0].title} sub={ar?'مقارنة بالفترة السابقة':'Compared with previous period'} ar={ar} value={sum(daily,'views')} previous={data.previous.views} onOpen={()=>openMetric(metrics[0])}>
     <Chart title={metrics[0].title} rows={metricRows(metrics[0])} ar={ar}/>
    </Card>
    <Card title={ar?'المشاهدات خلال آخر ٤٨ ساعة':'Views in the last 48 hours'} sub={ar?'توقيت القاهرة · تحديث كل دقيقة':'Cairo time · updates every minute'} ar={ar} value={sum(data.recent_hours,'views')}
     onOpen={()=>setDetail({title:ar?'آخر ٤٨ ساعة':'Last 48 hours',value:sum(data.recent_hours,'views'),rows:data.recent_hours,field:'views',bars:true,time:true})}>
     <Chart title={ar?'آخر ٤٨ ساعة':'Last 48 hours'} rows={data.recent_hours} field="views" ar={ar} bars time/>
    </Card>
   </div>
   <div className="aud-kpis">{[metrics[1],metrics[2],metrics[3]].map(m=><Card key={m.field} title={m.title} ar={ar} value={m.field==='seconds'?Math.round(sum(daily,'seconds')/60):sum(daily,m.field)} previous={m.field==='seconds'?Number(data.previous.seconds)/60:data.previous[m.prev]} onOpen={()=>openMetric(m)}/>)}
    <Card title={ar?'إجمالي الحسابات':'Total accounts'} value={data.accounts} ar={ar} onOpen={()=>{
     let count=Number(data.accounts);const rows=[...daily].reverse().map(r=>{const value=count;count-=Number(r.registrations);return {day:r.day,value};}).reverse();
     setDetail({title:ar?'إجمالي الحسابات':'Total accounts',value:data.accounts,rows});
    }}/>
   </div>
   <div className="aud-grid">
    <Card title={ar?'تُشاهد الآن':'Active now'} sub={ar?'متصفحات نشطة خلال ٥ دقائق':'Browsers active in the last 5 minutes'} value={data.online} ar={ar}
     onOpen={()=>setDetail({title:ar?'الصفحات النشطة':'Active pages',value:data.online,sub:ar?'آخر ٥ دقائق':'Last 5 minutes',list:data.live_pages.map(r=>({label:r.path,value:r.viewers})),select:r=>setDetail({title:r.label,path:r.label,value:r.value})})}>
     {data.live_pages.map(r=><button className="aud-list-row" key={r.path} onClick={()=>setDetail({title:r.path,value:r.viewers,path:r.path,live:[r]})}><bdi>{r.path}</bdi><strong>{num(r.viewers,ar)}</strong></button>)}
    </Card>
     <Card title={ar?'أهم المحتوى':'Top content'} sub={ar?'حسب المشاهدات':'By page views'} ar={ar} onOpen={()=>openBreak('page',ar?'أهم المحتوى':'Top content',null,'path','views')}>
     {data.pages.slice(0,5).map(r=><button className="aud-list-row" key={r.path} onClick={()=>openBreak('page',ar?'الصفحة':'Page',r,'path','views')}><bdi>{r.path}</bdi><strong>{num(r.views,ar)}</strong></button>)}
    </Card>
    {[
     ['device',ar?'نوع الجهاز':'Device type',data.devices,'device','visitors'],
     ['member',ar?'حالة الدخول':'Sign-in status',data.members,'member_state','visitors'],
     ['language',ar?'لغة الصفحة':'Page language',data.languages,'lang','views'],
     ['source',ar?'مصادر الزيارات':'Traffic sources',data.sources,'source','views']
    ].map(([kind,title,rows,key,field])=><Breakdown key={kind} title={title} rows={rows} field={field} label={r=>label(r[key])} ar={ar} onOpen={r=>openBreak(kind,title,r,key,field)}/>)}
    <Breakdown title={ar?'عودة الأعضاء':'Returning members'} rows={data.cohorts} field="members" label={r=>label(r.cohort)} ar={ar} onOpen={r=>setDetail({title:ar?'عودة الأعضاء':'Returning members',sub:(ar?'من بداية التتبع':'Since tracking began')+(r?' · '+label(r.cohort):''),value:r?.members??sum(data.cohorts,'members'),list:data.cohorts.map(x=>({label:label(x.cohort),value:x.members}))})}/>
    <Card title={ar?'أكثر الصفحات قراءة':'Most-read pages'} sub={ar?'دقائق القراءة المقدّرة':'Estimated reading minutes'} ar={ar} onOpen={()=>setDetail({title:ar?'أكثر الصفحات قراءة':'Most-read pages',list:data.reading_pages.map(r=>({label:r.path,value:r.seconds/60})),select:r=>setDetail({title:r.label,path:r.label,value:r.value})})}>
     {data.reading_pages.slice(0,5).map(r=><button className="aud-list-row" key={r.path} onClick={()=>setDetail({title:r.path,path:r.path,value:Math.round(r.seconds/60)})}><bdi>{r.path}</bdi><strong>{num(r.seconds/60,ar)}</strong></button>)}
    </Card>
   </div>
   <p className="community-hint">{ar?'وقت القراءة تقديري من بقاء الصفحة ظاهرة، ويبدأ من تفعيل التحديث. الزوار أيام متصفحات تقديرية وقد يتكرر المتصفح بين الأيام. الأعمار والجنس غير متاحة.':'Reading time estimates visible-page time since this update. Visitors are estimated browser-days and can repeat across days. Age and gender are unavailable.'}</p>
  </>}
  {detail&&<Detail item={detail} ar={ar} onClose={()=>setDetail(null)}/>}
 </section>;
}
