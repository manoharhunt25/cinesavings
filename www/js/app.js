/* Cinesavings — dashboard UI. Data comes from window.CS_DATA (see js/boot.js). */
let BASE=window.CS_DATA;
var overrides={};try{overrides=JSON.parse(localStorage.getItem('cs-fmt-overrides')||'{}')}catch(e){}
const D={generated:BASE.generated,showings:[],cancelled:[],other_purchases:[]};
let EXTRA={rows:[],cancels:[],other:[],threads:[],lastEmail:BASE.lastEmail,syncedAt:null};
try{const raw=localStorage.getItem('cs-extra');if(raw)EXTRA=Object.assign(EXTRA,JSON.parse(raw))}catch(e){}
function ensureStd(){if(BASE.std&&Object.keys(BASE.std).length)return;const p={};BASE.rows.forEach(r=>{if(r.qty)(p[r.theatre]=p[r.theatre]||[]).push(r.ticket_price)});BASE.std={};for(const k in p){const a=p[k].sort((x,y)=>x-y);BASE.std[k]=a[Math.floor(a.length/2)]}}
function rebuild(){ensureStd();
  const now=new Date();
  const cancelled=new Set(EXTRA.cancels);
  const baseOrders=new Set(BASE.rows.map(r=>r.order));const seen=new Set();
  const all=BASE.rows.concat(EXTRA.rows.filter(r=>{const k=r.order+'|'+r.title+'|'+r.showtime;if(baseOrders.has(r.order)||seen.has(k))return false;seen.add(k);return true})).map(r=>Object.assign({},r));
  all.forEach(r=>{if(r.status==='cancelled'||cancelled.has(r.order))r.status='cancelled';else r.status=new Date(r.showtime)>now?'upcoming':'watched'});
  all.sort((a,b)=>(a.showtime||'').localeCompare(b.showtime||''));
  all.forEach((r,i)=>{r._id=i;const ov=(typeof overrides!=='undefined')&&overrides[r.order+'|'+r.title];if(ov){r.format=ov;r.format_source='you'}});
  D.showings=all.filter(r=>r.status!=='cancelled');D.cancelled=[];
  D.other_purchases=BASE.other.concat(EXTRA.other);
  D.generated=EXTRA.syncedAt?EXTRA.syncedAt.slice(0,10):BASE.generated;
}
rebuild();
const $=id=>document.getElementById(id);
const usd=n=>'$'+n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const usd0=n=>'$'+Math.round(n).toLocaleString('en-US');
const FMT_COLOR={'IMAX':'var(--series-1)','Dolby Cinema':'var(--series-7)','Premium (PLF)':'var(--series-3)','Standard':'#6b6a64'};
const store={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
const tip=$('tip');
function showTip(e,html){tip.innerHTML=html;tip.style.opacity=1;const x=Math.min(e.clientX+14,innerWidth-250);tip.style.left=x+'px';tip.style.top=(e.clientY+14)+'px'}
function hideTip(){tip.style.opacity=0}
const yearOf=s=>s.showtime.slice(0,4);
const allYears=[...new Set(D.showings.map(yearOf))].sort();
let YEAR='All';
const ycont=$('years');
['All',...allYears].forEach(y=>{const b=document.createElement('button');b.className='chip';b.textContent=y==='All'?'All time':y;b.setAttribute('aria-pressed',y===YEAR);b.onclick=()=>{YEAR=y;[...ycont.children].forEach(c=>c.setAttribute('aria-pressed',c===b));render()};ycont.appendChild(b)});

function sel(){const w=D.showings.filter(s=>s.status==='watched'&&s.mine!==false&&(YEAR==='All'||yearOf(s)===YEAR));
  const f=D.showings.filter(s=>(s.mine===false||s.friend_paid>0)&&(YEAR==='All'||yearOf(s)===YEAR));
  const c=D.cancelled.filter(s=>YEAR==='All'||(s.showtime||'').startsWith(YEAR));
  const up=D.showings.filter(s=>s.status==='upcoming'&&s.mine!==false);return{w,c,up,f}}
const sum=(a,f)=>a.reduce((t,x)=>t+f(x),0);
function count(a,f){const m=new Map();a.forEach(x=>{const k=f(x);m.set(k,(m.get(k)||0)+1)});return[...m.entries()].sort((a,b)=>b[1]-a[1])}

function hbars(el,rows,colorFn,fmtVal){const max=Math.max(...rows.map(r=>r[1]),1);const tot=sum(rows,r=>r[1]);
  el.innerHTML=rows.map(([k,v])=>`<div class="hbar" data-k="${k}" data-v="${v}"><div class="nm" title="${k}">${k}</div><div class="t"><div class="f" style="width:${Math.max(v/max*100,1.5)}%;background:${colorFn(k)}"></div></div><div class="n">${fmtVal?fmtVal(v):v}</div></div>`).join('');
  el.querySelectorAll('.hbar').forEach(r=>{r.onmousemove=e=>showTip(e,`<b>${r.dataset.k}</b><br>${r.dataset.v} showings · ${(r.dataset.v/tot*100).toFixed(0)}%`);r.onmouseleave=hideTip})}

function months(w){if(!w.length)return[];const a=w[0].showtime.slice(0,7),b=w[w.length-1].showtime.slice(0,7);const out=[];let [y,m]=a.split('-').map(Number);
  while(`${y}-${String(m).padStart(2,'0')}`<=b){out.push(`${y}-${String(m).padStart(2,'0')}`);m++;if(m>12){m=1;y++}}return out}
const MN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const mlabel=k=>MN[+k.slice(5)-1]+" '"+k.slice(2,4);

function stackedBars(svg,keys,series,tipFn,yFmt){ // series: [{name,color,vals:[]}]
  const W=svg.clientWidth||svg.parentNode.clientWidth-32;if(W<=0)return;const H=+svg.getAttribute('height'),L=34,B=24,T=8;
  const tot=keys.map((_,i)=>sum(series,s=>s.vals[i]));const max=Math.max(...tot,1);
  const stp=yFmt?Math.ceil(max/4/25)*25:Math.max(1,Math.ceil(max/4));const nice=stp*4;const n=keys.length,bw=(W-L)/n,gap=Math.min(2,bw*.2);
  let g=`<g>`;for(let i=0;i<=4;i++){const v=nice*i/4,y=T+(H-B-T)*(1-i/4);g+=`<line x1="${L}" x2="${W}" y1="${y}" y2="${y}" stroke="var(--line)" stroke-width="1"/><text x="${L-6}" y="${y+4}" text-anchor="end">${yFmt?yFmt(v):v}</text>`}
  const every=Math.ceil(n/(W/58));
  keys.forEach((k,i)=>{let y0=H-B;const x=L+i*bw+gap/2,w=Math.max(bw-gap,1);
    series.forEach((s,si)=>{const v=s.vals[i];if(!v)return;const h=(H-B-T)*v/nice;const top=si===series.length-1||series.slice(si+1).every(t=>!t.vals[i]);
      const r=top?Math.min(4,w/2):0;y0-=h;g+=`<path d="${roundTop(x,y0,w,Math.max(h-(si>0?2:0),0),r)}" fill="${s.color}"/>`;y0-=0});
    if(i%every===0)g+=`<text x="${x+w/2}" y="${H-6}" text-anchor="middle">${mlabel(k)}</text>`;
    g+=`<rect class="hit" data-i="${i}" x="${L+i*bw}" y="${T}" width="${bw}" height="${H-B-T}" fill="transparent"/>`});
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.innerHTML=g+'</g>';
  svg.querySelectorAll('.hit').forEach(r=>{r.onmousemove=e=>showTip(e,tipFn(+r.dataset.i));r.onmouseleave=hideTip})}
function roundTop(x,y,w,h,r){if(h<=0)return'';r=Math.min(r,h);return`M${x},${y+h}V${y+r}Q${x},${y} ${x+r},${y}H${x+w-r}Q${x+w},${y} ${x+w},${y+r}V${y+h}Z`}

function render(){
  const {w,c,up,f}=sel();
  const alistSav=sum(w,s=>s.alist_savings),fees=sum(w,s=>s.waived_fee),saved=alistSav+fees;
  const paid=sum(f,s=>s.friend_paid);const uniq=new Set(w.map(s=>s.title)).size;
  $('subtitle').textContent=BASE.demo?'Demo data · tap ⚙ to use your own':`${D.showings.filter(s=>s.mine!==false).length} of your movies · updated ${D.generated}`;
  $('h-saved').textContent=usd(saved);
  $('h-sub').textContent=`${usd(alistSav)} in tickets + ${usd(fees)} in waived fees across ${w.filter(s=>s.alist_tickets>0).length} A-List showings`;
  $('t-watched').textContent=w.length;$('t-unique').textContent=`${uniq} unique titles`;
  $('t-paid').textContent=usd0(paid);$('t-paid-s').textContent=`${sum(f,s=>s.friend_seats)} seats on ${f.length} orders`;
  const perShowVal=w.length?sum(w,s=>s.ticket_price)/w.length:0;$('t-avg').textContent=usd(perShowVal);
  $('t-cancel').textContent=up.length;$('t-upcoming').textContent='booked, not watched yet';
  // monthly
  const ks=months(w);const idx=Object.fromEntries(ks.map((k,i)=>[k,i]));
  const A=ks.map(()=>0),SV=ks.map(()=>0);
  w.forEach(s=>{const i=idx[s.showtime.slice(0,7)];A[i]++;SV[i]+=s.alist_savings+s.waived_fee});
  stackedBars($('c-monthly'),ks,[{name:'Movies',color:'var(--series-1)',vals:A}],
    i=>{const t=w.filter(s=>s.showtime.startsWith(ks[i]));return`<b>${mlabel(ks[i])}</b> · ${t.length} movies<br><span style="color:var(--text-muted)">${t.slice(0,4).map(s=>s.title).join(', ')}${t.length>4?'…':''}</span>`});
  stackedBars($('c-savings'),ks,[{name:'Saved',color:'var(--series-3)',vals:SV}],i=>`<b>${mlabel(ks[i])}</b><br>Saved ${usd(SV[i])}`,v=>'$'+v);
  // formats
  const fr=count(w,s=>s.format);const fcol=k=>FMT_COLOR[k]||'var(--series-4)';
  hbars($('c-fmt-mini'),fr,fcol);hbars($('c-fmt'),fr,fcol);
  hbars($('c-theatre'),count(w,s=>s.theatre.replace('AMC ','')).slice(0,6),()=>'var(--series-1)');
  hbars($('c-lang'),count(w,s=>s.language),k=>k==='English'?'#6b6a64':'var(--series-5)');
  const plf=w.filter(s=>s.format!=='Standard');
  $('fmt-tiles').innerHTML=[['Premium showings',plf.length,`${w.length?Math.round(plf.length/w.length*100):0}% of everything`],
    ['IMAX',w.filter(s=>s.format==='IMAX').length,'favourite premium screen'],['Dolby Cinema',w.filter(s=>s.format==='Dolby Cinema').length,'Dolby screenings'],
    ['Special events',w.filter(s=>s.special).length,'fan events, re-releases, early access']]
    .map(([k,v,s])=>`<div class="tile"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`).join('');
  $('fmt-note').textContent='AMC receipts don\'t print the format, so it\'s worked out from the auditorium (listed in config.js), the title, or a premium price. Tap a movie to correct it.';
  const qk=[...new Set(w.map(s=>s.showtime.slice(0,4)+'-Q'+(Math.floor((+s.showtime.slice(5,7)-1)/3)+1)))].sort();
  const F=['IMAX','Dolby Cinema','Premium (PLF)'];
  $('fmt-legend').innerHTML=F.map(f=>`<span><i style="background:${FMT_COLOR[f]}"></i>${f}</span>`).join('');
  const qser=F.map(f=>({name:f,color:FMT_COLOR[f],vals:qk.map(q=>w.filter(s=>s.format===f&&(s.showtime.slice(0,4)+'-Q'+(Math.floor((+s.showtime.slice(5,7)-1)/3)+1))===q).length)}));
  stackedBars($('c-fmt-time'),qk.map(q=>q.slice(0,4)+'-'+String((+q.slice(-1)-1)*3+1).padStart(2,'0')),qser,i=>`<b>${qk[i]}</b><br>`+qser.map(s=>`${s.name}: ${s.vals[i]}`).join('<br>'));
  // money
  $('a-n').textContent=w.filter(s=>s.alist_tickets>0).length;$('a-tix').textContent=usd0(alistSav);$('a-fee').textContent=usd0(fees);
  netCalc(saved);
  const paidRows=w.filter(s=>s.paid>0);
  $('p-total').textContent=usd(paid);$('p-n').textContent=sum(f,s=>s.friend_seats);$('p-visits').textContent=f.length;
  const oth=D.other_purchases.filter(o=>YEAR==='All'||o.date.endsWith(YEAR));$('p-other').textContent=usd(sum(oth,o=>o.paid));
  $('paid-table').innerHTML='<tr><th>Date</th><th>Movie</th><th class="r">Seats</th><th class="r">Paid</th></tr>'+f.slice().reverse().map(s=>`<tr><td class="muted">${new Date(s.showtime).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'2-digit'})}</td><td>${s.title}<div class="muted" style="font-size:11px">${s.mine!==false?'you went with A-List':'friends only'} · ${s.format}</div></td><td class="r">${s.friend_seats}</td><td class="r">${usd(s.friend_paid)}</td></tr>`).join('');
  renderMovies();renderInsights(w);renderTheaters(w);renderSpend(w,saved);
  $('foot').textContent=`${BASE.demo?'You are viewing demo data. Open ⚙ Data to connect Gmail or import your own file.':'Source: your AMC ticket emails. Sync pulls in new ones from Gmail.'} "Saved" = face value of tickets A-List covered plus convenience fees waived.`;
}
function netCalc(saved){const fee=parseFloat($('fee').value),since=$('since').value;
  if(!fee||!since){$('a-net').textContent='—';$('a-net-s').textContent='enter your fee below';return}
  const [sy,sm]=since.split('-').map(Number);let start=new Date(sy,sm-1,1),end=new Date();
  if(YEAR!=='All'){const ys=new Date(+YEAR,0,1),ye=new Date(+YEAR,11,31);if(ys>start)start=ys;if(ye<end)end=ye}
  const mo=Math.max(0,(end.getFullYear()-start.getFullYear())*12+end.getMonth()-start.getMonth()+1);const cost=mo*fee;
  $('a-net').textContent=usd0(saved-cost);$('a-net-s').textContent=`${mo} months × ${usd(fee)} = ${usd0(cost)}`}
$('fee').value=store.get('fee')||'';$('since').value=store.get('since')||'';
['fee','since'].forEach(id=>$(id).oninput=()=>{store.set(id,$(id).value);render()});

// movies list
let STATUS='watched';
const sf=$('status-f');[['watched','Watched'],['upcoming','Upcoming'],['IMAX','IMAX'],['Dolby Cinema','Dolby'],['friends','For friends']].forEach(([k,l])=>{const b=document.createElement('button');b.className='chip';b.textContent=l;b.setAttribute('aria-pressed',k===STATUS);b.onclick=()=>{STATUS=k;[...sf.children].forEach(c=>c.setAttribute('aria-pressed',c===b));renderMovies()};sf.appendChild(b)});
$('q').oninput=renderMovies;
const hue=s=>{let h=0;for(const ch of s)h=(h*31+ch.charCodeAt(0))%360;return h};
rebuild();
function renderMovies(){const q=$('q').value.toLowerCase();
  let base=STATUS==='cancelled'?D.cancelled:D.showings;
  base=base.filter(s=>YEAR==='All'||(s.showtime||'').startsWith(YEAR));
  if(STATUS==='watched'||STATUS==='upcoming')base=base.filter(s=>s.status===STATUS&&s.mine!==false);
  else if(STATUS==='friends')base=base.filter(s=>s.mine===false||s.friend_paid>0);
  else if(STATUS!=='cancelled')base=base.filter(s=>s.status==='watched'&&s.mine!==false&&s.format===STATUS);
  if(q)base=base.filter(s=>(s.title+' '+s.theatre).toLowerCase().includes(q));
  const list=base.slice().reverse();$('count').textContent=`${list.length} ${STATUS==='cancelled'?'cancelled tickets':'showings'}`;
  $('movies').innerHTML=list.slice(0,300).map(s=>{const d=new Date(s.showtime);const ini=s.title.replace(/[^A-Za-z0-9 ]/g,'').split(' ').filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase();
    const val=s.alist_savings+s.waived_fee;
    return`<div class="mv" data-id="${s._id}"><div class="poster" style="background:linear-gradient(160deg,hsl(${hue(s.title)} 60% 62%),hsl(${(hue(s.title)+40)%360} 55% 40%))">${ini}</div>
    <div><div class="ttl">${s.title}</div><div class="meta">${d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'})} · ${d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}<br>${s.theatre.replace('AMC ','')}${s.auditorium?` · Aud ${s.auditorium}`:''}${s.seats?` · ${s.seats}`:''}</div>
    <span class="tag fmt" data-k="${s.order}|${s.title}" title="Tap to change format" style="cursor:pointer">${s.format}${s.format_source==='default'||s.format_source==='price'?' ?':''}</span>${s.language!=='English'?`<span class="tag">${s.language}</span>`:''}${s.alist_tickets?'<span class="tag">A-List</span>':''}${s.mine===false?'<span class="tag">for friends</span>':''}${s.mine!==false&&s.friend_seats?`<span class="tag">+${s.friend_seats} for friends</span>`:''}${s.qty>1?`<span class="tag">${s.qty} seats</span>`:''}</div>
    <div class="price">${STATUS==='cancelled'?'<div class="p2">cancelled</div>':`${val?`<div class="p1 saved">+${usd(val)}</div><div class="p2">saved</div>`:''}${s.friend_paid?`<div class="p1">${usd(s.friend_paid)}</div><div class="p2">for friends</div>`:''}`}</div></div>`}).join('');
  $('movies').querySelectorAll('.mv').forEach(c=>c.onclick=()=>openDetail(+c.dataset.id));
  $('movies').querySelectorAll('.fmt').forEach(t=>t.onclick=(e)=>{e.stopPropagation();const opts=['Standard','IMAX','Dolby Cinema','Premium (PLF)'];const s=D.showings.concat(D.cancelled).find(x=>x.order+'|'+x.title===t.dataset.k);
    const nx=opts[(opts.indexOf(s.format)+1)%opts.length];s.format=nx;s.format_source='you';overrides[t.dataset.k]=nx;store.set('cs-fmt-overrides',JSON.stringify(overrides));render()})}

document.querySelectorAll('nav.tabs button').forEach(b=>b.onclick=()=>{document.querySelectorAll('nav.tabs button').forEach(x=>x.removeAttribute('aria-current'));b.setAttribute('aria-current','page');
  document.querySelectorAll('.view').forEach(v=>v.classList.toggle('on',v.id==='v-'+b.dataset.v));scrollTo(0,0);render()});
addEventListener('resize',()=>{clearTimeout(window._rt);window._rt=setTimeout(render,150)});


/* ---------- insights, theaters, spend, detail ---------- */
const DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];const SLOTS=['Morning','Afternoon','Evening','Late'];
const slotOf=h=>h<12?0:h<17?1:h<21?2:3;
const normTitle=t=>t.toLowerCase().replace(/[^a-z0-9]+/g,' ').replace(/\b(imax|exclusive|early access|fan event|screening|re release|\d+(st|nd|rd|th) anniversary)\b/g,'').trim();
const fmtDate=s=>new Date(s).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
function monthsCount(){const fee=parseFloat($('fee').value),since=$('since').value;if(!fee||!since)return{fee:0,mo:0};const[sy,sm]=since.split('-').map(Number);let start=new Date(sy,sm-1,1),end=new Date();
  if(YEAR!=='All'){const ys=new Date(+YEAR,0,1),ye=new Date(+YEAR,11,31);if(ys>start)start=ys;if(ye<end)end=ye}
  return{fee,mo:Math.max(0,(end.getFullYear()-start.getFullYear())*12+end.getMonth()-start.getMonth()+1)}}
function renderInsights(w){
  const grid=Array.from({length:7},()=>[0,0,0,0]),dow=[0,0,0,0,0,0,0];
  w.forEach(s=>{const d=new Date(s.showtime);grid[d.getDay()][slotOf(d.getHours())]++;dow[d.getDay()]++});
  const mx=Math.max(1,...grid.flat());
  $('c-heat').innerHTML='<div class="heat"><div></div>'+SLOTS.map(x=>`<div style="text-align:center">${x}</div>`).join('')+
    [1,2,3,4,5,6,0].map(d=>`<div style="align-self:center">${DOW[d]}</div>`+grid[d].map((v,j)=>{const a=v/mx;return`<div class="c" data-t="${DOW[d]} ${SLOTS[j].toLowerCase()}: ${v} showings" style="background:rgba(227,38,46,${v?0.15+a*0.85:0.04})">${v||''}</div>`}).join('')).join('')+'</div>';
  $('c-heat').querySelectorAll('.c').forEach(c=>{c.onmousemove=e=>showTip(e,c.dataset.t);c.onmouseleave=hideTip});
  hbars($('c-dow'),[1,2,3,4,5,6,0].map(d=>[DOW[d],dow[d]]),()=>'var(--series-1)');
  // rewatches
  const by=new Map();w.forEach(s=>{const k=normTitle(s.title);if(!by.has(k))by.set(k,[]);by.get(k).push(s)});
  const rw=[...by.values()].filter(a=>a.length>1).sort((a,b)=>b.length-a.length);
  $('c-rewatch').innerHTML=rw.length?rw.slice(0,10).map(a=>`<div>${a[0].title} <span class="muted">× ${a.length} · ${[...new Set(a.map(x=>x.format))].join(', ')}</span></div>`).join('')+(rw.length>10?`<div class="muted">+${rw.length-10} more</div>`:''):'<div class="muted">No rewatches in this period</div>';
  // double features
  const days=new Map();w.forEach(s=>{const k=s.showtime.slice(0,10);if(!days.has(k))days.set(k,[]);days.get(k).push(s)});
  const dbl=[...days.entries()].filter(([,a])=>a.length>1).reverse();
  $('c-double').innerHTML=dbl.length?dbl.slice(0,8).map(([k,a])=>`<div>${fmtDate(k+'T12:00')} <span class="muted">· ${a.map(x=>x.title).join(' + ')}</span></div>`).join('')+(dbl.length>8?`<div class="muted">+${dbl.length-8} more days</div>`:''):'<div class="muted">No double features in this period</div>';
  // tiles
  const {fee,mo}=monthsCount();const spent=fee*mo;
  const fav=dow.indexOf(Math.max(...dow));const slotTot=[0,1,2,3].map(j=>sum(grid,r=>r[j]));const favSlot=slotTot.indexOf(Math.max(...slotTot));
  const mcount=count(w,s=>s.showtime.slice(0,7));
  $('hab-tiles').innerHTML=[
    ['Cost per movie',w.length?usd(spent/w.length):'—',fee?'membership ÷ movies watched':'add your A-List fee on Money'],
    ['Favourite night',w.length?DOW[fav]:'—',w.length?`${SLOTS[favSlot].toLowerCase()} shows are your thing`:''],
    ['Double features',dbl.length,'days with 2+ movies'],
    ['Busiest month',mcount.length?mlabel(mcount[0][0]):'—',mcount.length?`${mcount[0][1]} movies`:'']]
    .map(([k,v,x])=>`<div class="tile"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${x}</div></div>`).join('');
}
const OPEN_TH=new Set(),OPEN_AUD=new Set();
function renderTheaters(w){
  const th=new Map();w.forEach(s=>{if(!th.has(s.theatre))th.set(s.theatre,[]);th.get(s.theatre).push(s)});
  const list=[...th.entries()].sort((a,b)=>b[1].length-a[1].length);
  const aud=count(w.filter(s=>s.auditorium),s=>s.theatre+' · Aud '+s.auditorium);const seat=count(w.filter(s=>s.seats),s=>s.seats.split(',')[0].trim());
  $('th-tiles').innerHTML=[['Theaters visited',list.length,'AMC locations'],['Home theater',list.length?list[0][0].replace('AMC ',''):'—',list.length?`${list[0][1].length} visits`:''],
    ['Favourite auditorium',aud.length?aud[0][0].replace('AMC ',''):'—',aud.length?`${aud[0][1]} movies in this room`:''],['Favourite seat',seat.length?seat[0][0]:'—',seat.length?`booked ${seat[0][1]} times`:'']]
    .map(([k,v,x])=>`<div class="tile"><div class="k">${k}</div><div class="v" style="font-size:${String(v).length>14?18:26}px">${v}</div><div class="s">${x}</div></div>`).join('');
  $('th-list').innerHTML=list.map(([name,a])=>{const auds=count(a.filter(s=>s.auditorium),s=>s.auditorium);const amx=auds.length?auds[0][1]:1;
    const plf=a.filter(s=>s.format!=='Standard').length;const seats=count(a.filter(s=>s.seats),s=>s.seats.split(',')[0].trim());const open=OPEN_TH.has(name);
    return`<div class="th-card"><div class="th-head" data-th="${name}"><h3>${name}</h3><span class="muted" style="font-size:12px">${open?'Hide':'Auditoriums'} ›</span></div>
    <div class="th-stats"><span><b>${a.length}</b> visits</span><span><b>${auds.length}</b> auditoriums</span><span><b>${plf}</b> premium</span>${seats.length?`<span>fav seat <b>${seats[0][0]}</b></span>`:''}<span>last <b>${fmtDate(a[a.length-1].showtime)}</b></span></div>
    ${open?auds.map(([n,v])=>{const k=name+'|'+n;const fmts=[...new Set(a.filter(s=>s.auditorium===n).map(s=>s.format))].filter(f=>f!=='Standard');
      return`<div class="aud" data-aud="${k}"><div>Aud ${n}${fmts.length?` <span class="muted" style="font-size:11px">${fmts[0].replace(' Cinema','').replace('Premium (PLF)','PLF')}</span>`:''}</div><div class="t"><div class="f" style="width:${v/amx*100}%"></div></div><div class="n" style="text-align:right">${v}</div></div>`+
      (OPEN_AUD.has(k)?`<div class="aud-movies">${a.filter(s=>s.auditorium===n).slice().reverse().map(s=>`${s.title} <span class="muted">${fmtDate(s.showtime)}${s.seats?' · '+s.seats:''}</span>`).join('<br>')}</div>`:'')}).join(''):''}</div>`}).join('');
  $('th-list').querySelectorAll('.th-head').forEach(h=>h.onclick=()=>{const k=h.dataset.th;OPEN_TH.has(k)?OPEN_TH.delete(k):OPEN_TH.add(k);renderTheaters(sel().w)});
  $('th-list').querySelectorAll('.aud').forEach(h=>h.onclick=()=>{const k=h.dataset.aud;OPEN_AUD.has(k)?OPEN_AUD.delete(k):OPEN_AUD.add(k);renderTheaters(sel().w)});
}
function renderSpend(w,saved){
  const {fee,mo}=monthsCount();const friends=sum(sel().f,s=>s.friend_paid);
  const oth=D.other_purchases.filter(o=>YEAR==='All'||o.date.endsWith(YEAR));const food=sum(oth,o=>o.paid);
  const parts=[['A-List membership',fee*mo,'var(--series-1)'],['Tickets for friends',friends,'var(--series-7)'],['Food & Popcorn Pass',food,'var(--series-3)']];
  const total=sum(parts,p=>p[1]);
  $('sp-note').textContent=fee?`Everything you've spent at AMC vs the ${usd0(saved+sum(w,s=>s.alist_tickets?0:0))} A-List saved you`:'Add your monthly A-List fee below to include membership cost';
  $('sp-legend').innerHTML=parts.map(p=>`<span><i style="background:${p[2]}"></i>${p[0]}</span>`).join('');
  $('sp-bar').innerHTML=parts.filter(p=>p[1]>0).map(p=>`<div data-t="${p[0]}: ${usd(p[1])}" style="flex:${p[1]};background:${p[2]}"></div>`).join('');
  $('sp-bar').querySelectorAll('div').forEach(d=>{d.onmousemove=e=>showTip(e,d.dataset.t);d.onmouseleave=hideTip});
  $('sp-table').innerHTML=parts.map(p=>`<tr><td><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${p[2]};margin-right:8px"></i>${p[0]}${p[0]==='A-List membership'&&fee?` <span class="muted">${mo} mo × ${usd(fee)}</span>`:''}</td><td class="r">${p[0]==='A-List membership'&&!fee?'—':usd(p[1])}</td></tr>`).join('')+
    `<tr><td><b>Total spent</b></td><td class="r"><b>${usd(total)}</b></td></tr><tr><td>Your tickets + fees A-List covered</td><td class="r saved">${usd(saved)}</td></tr>`+
    (fee?`<tr><td><b>${saved-fee*mo>=0?'Net saved':'Net cost'}</b> <span class="muted">savings − membership</span></td><td class="r"><b>${usd(Math.abs(saved-fee*mo))}</b></td></tr>`:'');
}
function allRows(){return D.showings.concat(D.cancelled)}
function openDetail(id){const s=allRows().find(r=>r._id===id);if(!s)return;const d=new Date(s.showtime);
  const same=D.showings.filter(r=>r.status==='watched'&&normTitle(r.title)===normTitle(s.title));
  const inAud=s.auditorium?D.showings.filter(r=>r.status==='watched'&&r.theatre===s.theatre&&r.auditorium===s.auditorium).length:0;
  const q=encodeURIComponent(s.title.replace(/[:\-–].*(IMAX|Anniversary|Early Access|Fan Event|Exclusive).*$/i,'').trim());
  const opts=['Standard','IMAX','Dolby Cinema','Premium (PLF)'];
  $('sheet').innerHTML=`<div class="grab"></div><div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start"><div><h3>${s.title}</h3>
    <div class="muted" style="font-size:13px;margin-top:4px">${d.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'})} · ${d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}</div></div><button class="btn" id="sheetClose" aria-label="Close">✕</button></div>
    <div style="margin-top:8px"><span class="tag">${s.status}</span>${s.language!=='English'?`<span class="tag">${s.language}</span>`:''}${s.entourage?'<span class="tag">Entourage</span>':''}${s.special?'<span class="tag">Special event</span>':''}</div>
    <div class="kv"><div><div class="k">Theater</div><div class="v">${s.theatre.replace('AMC ','')}</div></div><div><div class="k">Auditorium · Seat</div><div class="v">${s.auditorium?'Aud '+s.auditorium:'—'}${s.seats?' · '+s.seats:''}</div></div>
    <div><div class="k">Ticket value</div><div class="v">${usd(s.ticket_price)}${s.qty>1?` <span class="muted" style="font-size:12px">× ${s.qty}</span>`:''}</div></div><div><div class="k">A-List saved</div><div class="v saved">${usd(s.alist_savings)}</div></div>
    <div><div class="k">Fee waived</div><div class="v">${usd(s.waived_fee)}</div></div><div><div class="k">Paid for friends</div><div class="v">${usd(s.friend_paid||0)}${s.friend_seats?` <span class="muted" style="font-size:12px">${s.friend_seats} seat${s.friend_seats>1?'s':''}</span>`:''}</div></div>
    <div><div class="k">Times watched</div><div class="v">${same.length||'—'}</div></div><div><div class="k">Movies in this auditorium</div><div class="v">${inAud||'—'}</div></div></div>
    <div class="k muted" style="font-size:12px">Format ${s.format_source==='you'?'(set by you)':s.format_source==='default'?'(assumed — tap to fix)':'(detected from '+s.format_source+')'}</div>
    <div class="fmtpick">${opts.map(o=>`<button class="chip" data-f="${o}" aria-pressed="${o===s.format}">${o}</button>`).join('')}</div>
    <div class="links"><a href="https://www.imdb.com/find/?q=${q}" target="_blank" rel="noopener">IMDb ↗</a><a href="https://letterboxd.com/search/${q}/" target="_blank" rel="noopener">Letterboxd ↗</a></div>
    <div class="muted" style="font-size:11px;margin-top:14px">Order #${s.order}${s.order_date?' · booked '+s.order_date:''}</div>`;
  $('sheetBg').classList.add('on');
  $('sheetClose').onclick=closeDetail;
  $('sheet').querySelectorAll('.fmtpick .chip').forEach(b=>b.onclick=()=>{const k=s.order+'|'+s.title;overrides[k]=b.dataset.f;store.set('cs-fmt-overrides',JSON.stringify(overrides));
    allRows().filter(r=>r.order+'|'+r.title===k).forEach(r=>{r.format=b.dataset.f;r.format_source='you'});render();openDetail(id)})}
function closeDetail(){$('sheetBg').classList.remove('on')}
$('sheetBg').onclick=e=>{if(e.target.id==='sheetBg')closeDetail()};
addEventListener('keydown',e=>{if(e.key==='Escape')closeDetail()});

render();
