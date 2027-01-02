// v126: what a recording from an iPhone showed. Photos are asked for before their row shows, Most likely doesn't wait for the
// day-by-day counts at a quiet place, the Live dot rests under the map, and reminders are only set again when something changed.
//   python3 -m http.server 8777 & node tests/phone-speed.spec.mjs
import pkg from 'playwright';
const {chromium}=pkg,BASE=process.env.BIRDEN_URL||'http://localhost:8777/',R={},errs=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const pad=n=>String(n).padStart(2,'0');
const ago=n=>{const d=new Date();d.setDate(d.getDate()-n);return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;};
// a stand-in for eBird and Wikipedia, as slow as they were in a recording from a real iPhone
async function open({visits=[7],lat=52.63,lng=1.29,cc='GB',sub='GB-ENG',png,failDays=false}={}){
  const b=await chromium.launch().catch(()=>chromium.launch({channel:'chrome'})),p=await(await b.newContext({serviceWorkers:'block',viewport:{width:440,height:956}})).newPage();
  p.asked=[];p.on('pageerror',e=>{if(!/Failed to load|ERR_|net::|CORS/i.test(String(e)))errs.push(String(e.stack||e))});
  const json=(r,x)=>r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(x)}).catch(()=>{});
  const B=(k,n,d,x={})=>Array.from({length:n},(_,i)=>({comName:k+' '+i,sciName:'Avis '+k.toLowerCase()+String.fromCharCode(97+i%26)+String.fromCharCode(97+(i/26|0)),speciesCode:k[0].toLowerCase()+i,obsDt:ago(typeof d==='function'?d(i):d)+' 08:00',lat,lng,locName:'Park',locId:'L1',howMany:1,...x}));
  await p.route('**://**',async r=>{const u=r.request().url();if(u.includes('localhost'))return r.continue();
    if(/en\.wikipedia\.org\/w\/api/.test(u)){await sleep(300);const t=new URL(u).searchParams.get('titles').split('|');return json(r,{query:{pages:Object.fromEntries(t.map((x,i)=>[i+1,{title:x,pageimage:x.replace(/ /g,'_')+'.jpg',thumbnail:{source:'https://upload.wikimedia.org/t/'+encodeURIComponent(x)+'.jpg'}}]))}});}
    if(/commons\.wikimedia\.org\/w\/api/.test(u)){await sleep(380);const t=new URL(u).searchParams.get('titles').split('|');return json(r,{query:{pages:Object.fromEntries(t.map((x,i)=>[i+1,{title:x,imageinfo:[{extmetadata:{LicenseShortName:{value:'CC BY 4.0'},Artist:{value:'A'}}}]}]))}});}
    if(/upload\.wikimedia/.test(u)){await sleep(350);return r.fulfill({status:200,contentType:'image/png',headers:{'cache-control':'max-age=9999'},body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64')});}
    if(!u.includes('/functions/v1/ebird/'))return r.abort().catch(()=>{});
    const q=u.split('/ebird')[1];p.asked.push(q);
    if(q.startsWith('/ref/hotspot/geo')){await sleep(1000);return json(r,Array.from({length:6},(_,i)=>({locId:'L'+(100+i),locName:'Place '+i,lat:lat+(i%3-1)/40,lng:lng+((i/3|0)-.5)/40,countryCode:cc,subnational1Code:sub,latestObsDt:ago(7)+' 08:00'})));}
    if(/\/L\d+\/recent/.test(q)){await sleep(600);return json(r,B('Local',10,i=>visits[i%visits.length]));}
    const m=q.match(/\/L\d+\/historic\/(\d+)\/(\d+)\/(\d+)/);
    if(m){await sleep(620);if(failDays)return r.abort().catch(()=>{});const d=`${m[1]}-${pad(m[2])}-${pad(m[3])}`,k=visits.find(v=>ago(v)===d);return json(r,k===undefined?[]:B('Local',10,k));}
    if(/geo\/recent\?/.test(q)){await sleep(810);return json(r,[...B('Local',10,7),...B('Wide',60,3)]);}
    if(/historic/.test(q)){await sleep(700);return json(r,[...B('Local',10,7),...B('Wide',60,3),...B('Far',60,3)]);}
    return json(r,[]);});
  await p.addInitScript(({lat,lng,cc,sub})=>{localStorage.setItem('birden_nointro','1');localStorage.setItem('birden_ob_v','78');localStorage.setItem('birden_loc',JSON.stringify({loc:{lat,lng,label:'X',cc,subdivisionCode:sub},locRegion:'global'}));},{lat,lng,cc,sub});
  await p.goto(BASE,{waitUntil:'load'});p.done=()=>b.close();return p;
}

async function likely(o){ // how long after tapping a place Most likely is ready, and what it ends as
  const p=await open(o);await p.waitForFunction(()=>localStorage.getItem('birden_spots'),null,{timeout:9000});await sleep(1500);
  await p.evaluate(()=>openPlaces());await p.waitForFunction(()=>_spotAsks.size>=5,null,{timeout:9000});await sleep(700);
  const r=await p.evaluate(async()=>{const t=performance.now();_placesPick(_pl.all.find(h=>_pl.pins.has(h.id)));_placesTab('likely');
    const birds=()=>[...document.querySelectorAll('#pl-list .pl-bird b')].map(b=>b.textContent).join();
    while(!birds()&&performance.now()-t<4000)await new Promise(r=>requestAnimationFrame(r));
    const early=birds(),days=performance.now()-t;_placesTab('rarest');const rarestWaits=!!document.querySelector('#pl-list .pl-wait');_placesTab('likely');
    while(_pl.view.area==='loading'&&performance.now()-t<8000)await new Promise(r=>requestAnimationFrame(r));
    return {ms:days,early,late:birds(),rarestWaits};});
  await p.done();return r;}
const tests=[
  async()=>{const p=await open();await p.waitForFunction(()=>document.querySelectorAll('.bcard').length>30,null,{timeout:9000});
    await p.evaluate(()=>{const S=document.getElementById('p-discover');S.scrollTop+=document.querySelector('.bcard').getBoundingClientRect().top-800;});await sleep(2500);
    const l=await p.evaluate(()=>[...document.querySelectorAll('.bcard img')].map(i=>[i.getBoundingClientRect().top-innerHeight,/upload\.wikimedia/.test(i.src)]));
    R.photosAhead=l.filter(x=>x[0]<1200).every(x=>x[1]);R.notAllAtOnce=l.filter(x=>x[0]>1700).length>5&&l.filter(x=>x[0]>1700).every(x=>!x[1]);
    const dot=()=>p.evaluate(()=>document.getAnimations().filter(a=>a.animationName==='radar-live-pulse').map(a=>a.playState).join());
    const a=await dot();await p.evaluate(()=>openPlaces());const b=await dot();await p.evaluate(()=>closePlaces());R.dotRests=a==='running'&&b==='paused'&&await dot()==='running';
    await p.done();},
  async()=>{const p=await open();const n=await p.evaluate(async()=>{ // My Birds: a screen and a half ahead there too, never the whole list
      LL=Array.from({length:70},(_,i)=>({name:'Bird '+i,sci:'Avis m'+String.fromCharCode(97+i%26)+String.fromCharCode(97+(i/26|0)),rarity:'common',xp:20,count:1,date:'2026-12-01',city:'X',history:[{date:'2026-12-01',city:'X'}]}));
      updateUI();go('lifelist');await new Promise(r=>setTimeout(r,2500));return document.querySelectorAll('#ll-cards img[src*="upload.wikimedia"]').length;});
    R.myBirdsNotAllAtOnce=n>=8&&n<45;if(!R.myBirdsNotAllAtOnce)console.log('my birds photos',n);await p.done();},
  async()=>{const r=await likely({visits:[7]});R.quietIsQuick=r.ms<1300;R.quietListStays=r.early.length>0&&r.early===r.late;R.rarestStillWaits=r.rarestWaits;},
  async()=>{const r=await likely({visits:[1,2,3,5,8]});R.busyStillCounts=r.ms>1500&&r.early===r.late;},
  async()=>{const r=await likely({visits:[7],failDays:true});R.failedDaysKeepTheList=r.early.length>0&&r.early===r.late;},
  async()=>{const p=await open();const r=await p.evaluate(async()=>{ // a stand-in for the phone's own reminders
      let q=[],n=0;const out={};
      const LN={checkPermissions:async()=>({display:'granted'}),cancel:async({notifications:l})=>{n++;q=q.filter(x=>!l.some(y=>y.id===x.id));},
        schedule:async({notifications:l})=>{n++;q.push(...l);},getPending:async()=>({notifications:q.map(x=>({...x,schedule:{at:x.schedule.at.toISOString()}}))})};
      clearTimeout(window._nudgeLocT);Notif._ln=()=>LN;
      const run=async(k,f)=>{n=0;f?.();await _nudgeRefresh();out[k]=[n,q.length];},set=c=>localStorage.setItem('birden_nudge',JSON.stringify(c));
      set({time:'12:30',weekdays:false});localStorage.removeItem('birden_nudge_set');
      await run('first');await run('back');await run('lost',()=>q.pop());await run('time',()=>set({time:'17:30',weekdays:false}));await run('back2');
      await run('moved',()=>{loc={...loc,lat:loc.lat+1};});await run('day',()=>{const s=JSON.parse(localStorage.birden_nudge_set);s.day='2020-01-01';localStorage.birden_nudge_set=JSON.stringify(s);});
      localStorage.removeItem('birden_nudge_set');q=[];n=0;await Promise.all([_nudgeRefresh(),_nudgeRefresh()]);out.twice=[n,q.length]; // opening asks twice
      return out;});
    R.askedTwiceSetOnce=r.twice+''==='2,7';
    R.remindersSetTogether=r.first+''==='2,7';R.comingBackChangesNothing=r.back+''==='0,7'&&r.back2+''==='0,7';
    R.setAgainWhenChanged=['lost','time','moved','day'].every(k=>r[k]+''==='2,7');await p.done();},
];
await Promise.all(tests.map(t=>t().catch(e=>errs.push(String(e.stack||e)))));
const bad=Object.entries(R).filter(([,v])=>v!==true);
console.log(R);errs.forEach(e=>console.log(e));
if(bad.length||errs.length||Object.keys(R).length!==13){console.log('FAILED',bad.map(x=>x[0]).join());process.exit(1);}
console.log('all good');
