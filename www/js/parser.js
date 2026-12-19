/* Cinesavings — parses AMC Theatres order / cancellation / refund emails into showing records.
   parseMessage({subject, date, plaintextBody}) ->
     {type:'order', rows:[...]} | {type:'cancel', order} | {type:'other', rec} | null
   Works on the plain-text body of the email. */
// Auditoriums known to be premium screens, from config.js (CS_CONFIG.premiumAuditoriums).
// Key: '<theatre as printed on the receipt>|<auditorium number>', value: 'IMAX' | 'Dolby Cinema' | 'Premium (PLF)'.
const KNOWN=(window.CS_CONFIG&&window.CS_CONFIG.premiumAuditoriums)||{};
const decoder=document.createElement('textarea');
function cleanBody(b){decoder.innerHTML=(b||'').replace(/</g,'&lt;');let t=decoder.value;
  t=t.replace(/\(https?:\/\/[^)]*\)/g,'').replace(/https?:\/\/\S+/g,'').replace(/[‌͏]/g,'');
  return t.split('\n').map(l=>l.trim()).filter(l=>l&&!/[{};]\s*$/.test(l)&&!/^[.#@\w\-, :\[\]=~>*()]+\{/.test(l)&&!/^(src:|font-style|\/\*)/.test(l)).join('\n')}
const money=x=>x?parseFloat(x.replace(/,/g,'')):0;
function parseShow(st){let m=st.match(/^(\d{1,2}):(\d{2})(?:\s*([AP]M))?\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/);if(!m)return null;let h=+m[1];if(m[3]){if(m[3]==='PM'&&h<12)h+=12;if(m[3]==='AM'&&h===12)h=0}
  const p=n=>String(n).padStart(2,'0');return`${m[6]}-${p(m[4])}-${p(m[5])}T${p(h)}:${m[2]}:00`}
/* Marcus Theatres ("Thank you for your ticket purchase!" / "Ticket(s) has been canceled!") */
const MARCUS_TH={Bloomington:'Marcus Bloomington Cinema + IMAX',Ronnies:'Marcus Ronnies 20 Cinema + IMAX',OFallon:"Marcus O'Fallon 15 Cinema",Chesterfield:'Marcus Chesterfield Galaxy 14 Cinema','St Charles':'Marcus St. Charles Stadium 18 Cinema'};
function parseMarcus(m,t){const L=t.split('\n'),ci=L.indexOf('confirmation number');if(ci<0)return null;const conf=L[ci+1],order='marcus-'+conf;
  if(/are\s+canceled|has been canceled/.test(t))return{type:'cancel',order};
  const DT=/^[A-Z][a-z]{2} \d{2} \d{4} \d{2}:\d{2} [AP]M$/,t0=L.findIndex(l=>/^to order:/.test(l))+1;if(!t0)return null;
  const di=L.findIndex((l,i)=>i>t0&&DT.test(l));if(di<0)return null;
  let title=L[t0],lang='English';const lm=title.match(/\s+-\s+(Telugu|Tamil|Hindi|Kannada|Malayalam|Japanese)(-SUB)?$/);if(lm){lang=lm[1];title=title.slice(0,lm.index)}title=title.replace(/\s+-\s+SUB$/,'');
  const place=L.slice(t0+1,di).join(' ');const key=Object.keys(MARCUS_TH).find(k=>place.startsWith(k));const theatre=key?MARCUS_TH[key]:'Marcus '+place.replace(/\s+\d.*$/,'');
  const d=new Date(L[di].replace(/(\d{4}) /,'$1 ')),p=n=>String(n).padStart(2,'0');const showtime=`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:00`;
  const aud=L[di+1]||'',seats=L[di+3]==='confirmation number'?L[di+2]:'';
  const qty=L.reduce((a,l)=>{const q=l.match(/^\$[\d.]+ x (\d+)$/);return a+(q?+q[1]:0)},0)||1;const total=money((L[L.indexOf('Total')+1]||'').replace('$',''));
  const fmt=aud==='IMAX'?'IMAX':/^(Super|Ultra)\d+/.test(aud)?'Premium (PLF)':'Standard';
  return{type:'order',rows:[{order,order_date:m.date.slice(0,10),entourage:false,title,showtime,theatre,auditorium:aud.replace(/^Aud\s+/,''),seats,format:fmt,format_source:'ticket',language:lang,qty,alist_tickets:0,paid_tickets:qty,
    ticket_price:Math.round(total/qty*100)/100,gross:total,alist_savings:0,waived_fee:0,paid:total,friend_paid:0,friend_seats:qty-1,tax:0,special:false,status:'watched',mine:true,chain:'Marcus'}]}}
function parseMessage(m){const subj=m.subject||'',t=cleanBody(m.plaintextBody);
  if(/Subscription Confirmation|received your payment/i.test(subj)&&/Movie Club/.test(t)){const a=(t.match(/Total\s*\|?\s*\$([\d.]+)/)||[])[1];if(!a)return null;const d=new Date(m.date);
    return{type:'other',rec:{order:'marcus-club-'+m.date.slice(0,10),date:`${d.getMonth()+1}/${d.getDate()}/${d.getFullYear()}`,kind:'marcus_club',paid:money(a)}}}
  if(/ticket purchase|Ticket\(s\) has been canceled/i.test(subj)&&/confirmation number/.test(t))return parseMarcus(m,t);
  if(/Cancel+ation|Refund/.test(subj)){const o=t.match(/Order Number:\s*(\d+)/);return o?{type:'cancel',order:o[1]}:null}
  if(!/Order Number/.test(subj))return null;
  const order=(t.match(/Order Number:\s*\n?(\d+)/)||subj.match(/Number (\d+)/)||[])[1];
  const odate=(t.match(/Order Date:\s*([\d/]+)/)||[])[1]||'';const total=money((t.match(/Total Amount:\s*\$([\d.,]+)/)||[])[1]);const tax=money((t.match(/Order Tax Total:\s*\$([\d.,]+)/)||[])[1]);
  const acct=((t.match(/^(.+?) - #\d{6,}/m)||[])[1]||'').trim();const acct2=acct.split(/\s+/).slice(0,2).join(' ');
  const blocks=t.split(/Ticket Confirmation#:\s*\n/).slice(1);const tix=[];
  blocks.forEach(b=>{const bl=b.split('\n');const si=bl.findIndex(l=>/^\d{1,2}:\d{2}(\s*[AP]M)?\s+\d{1,2}\/\d{1,2}\/\d{4}/.test(l));if(si<0)return;
    const title=bl[1].trim(),extra=bl.slice(2,si),theatre=(bl[si+1]||'').replace('AMC CLASSIC ','AMC ').trim();
    const seg=bl.slice(si,si+40).join('\n').split('Theatre Information')[0];
    let qty=0,gross=0;(seg.match(/Ticket:\s*(.+)/g)||[]).forEach(line=>{for(const mm of line.matchAll(/(\d+)\s+([A-Za-z \-]+?);\s*\$([\d.,]+)/g)){qty+=+mm[1];gross+=money(mm[3])}});
    let an=0,as=0;for(const mm of seg.matchAll(/(\d+)\s+AMC Stubs A-List Savings:\s*-?\$([\d.,]+)/g)){an+=+mm[1];as+=money(mm[2])}
    const waived=money((seg.match(/Waived Convenience Fee:\s*\$([\d.,]+)/)||[])[1]);
    const aud=(seg.match(/Auditorium:\s*(\S+)/)||[])[1]||null,seats=((seg.match(/Reserved Seats:\s*(.+)/)||[])[1]||'').trim()||null;
    const named=!!acct&&bl.slice(si,si+40).some(l=>{l=l.trim();return l===acct||(acct2&&l.startsWith(acct2)&&!/ - #/.test(l))});
    const unit=qty?gross/qty:0;let fmt='Standard',src='default';
    if(/IMAX/i.test(title)){fmt='IMAX';src='title'}else if(KNOWN[theatre+'|'+aud]){fmt=KNOWN[theatre+'|'+aud];src='auditorium'}else if(unit>=14&&unit>=((window.CS_STD||{})[theatre]||unit)*1.3){fmt='Premium (PLF)';src='price'}
    const lang=(extra.map(e=>(e.match(/(\w+) Spoken with English Subtitles/)||[])[1]).find(Boolean))||'English';
    tix.push({title,showtime:parseShow(bl[si]),theatre,auditorium:aud,seats,format:fmt,format_source:src,language:lang,qty,alist_tickets:an,paid_tickets:qty-an,
      ticket_price:Math.round(unit*100)/100,gross:Math.round(gross*100)/100,alist_savings:named?Math.round(as*100)/100:0,waived_fee:named&&qty?Math.round(waived*an/qty*100)/100:0,mine:named,friend_seats:named?qty-an:qty,special:/Fan Event|Early Access|Anniversary|Exclusive|Present/.test(title)})});
  if(!tix.length){return{type:'other',rec:{order,date:odate,kind:/Popcorn Pass/.test(t)?'popcorn_pass':(/Food and Drink/.test(t)?'food':'other'),paid:total}}}
  const n=tix.length;return{type:'order',rows:tix.map(x=>Object.assign(x,{order,order_date:odate,entourage:/Entourage/.test(subj),paid:Math.round(total/n*100)/100,friend_paid:Math.round(total/n*100)/100,tax:Math.round(tax/n*100)/100,status:'watched'}))}}
