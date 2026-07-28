const KEY='evidencia-dlhov-v5';
let data={people:[],transactions:[]};
let selectedPersonId=null;
let transactionType='increase';

const $=id=>document.getElementById(id);
const euro=n=>new Intl.NumberFormat('sk-SK',{style:'currency',currency:'EUR'}).format(Number(n||0));
const today=()=>new Date().toISOString().slice(0,10);
const uid=()=>crypto.randomUUID?crypto.randomUUID():Math.random().toString(36).slice(2)+Date.now();

function save(){localStorage.setItem(KEY,JSON.stringify(data))}
function load(){
  try{
    const raw=localStorage.getItem(KEY);
    if(raw) data=JSON.parse(raw);
  }catch{}
  if(!Array.isArray(data.people)) data.people=[];
  if(!Array.isArray(data.transactions)) data.transactions=[];
  renderHome();
}
function balanceFor(id){
  return data.transactions.filter(t=>t.personId===id).reduce((s,t)=>s+(t.type==='increase'?Number(t.amount):-Number(t.amount)),0)
}
function countFor(id){return data.transactions.filter(t=>t.personId===id).length}
function renderHome(){
  save();
  const q=$('searchInput').value.trim().toLowerCase();
  const activeOnly=$('activeOnly').checked;
  const sorted=[...data.people].filter(p=>p.name.toLowerCase().includes(q)).filter(p=>!activeOnly||balanceFor(p.id)>0).sort((a,b)=>balanceFor(b.id)-balanceFor(a.id));
  const total=data.people.reduce((s,p)=>s+Math.max(0,balanceFor(p.id)),0);
  $('totalAmount').textContent=euro(total);
  $('peopleSummary').textContent=`${data.people.length} ${data.people.length===1?'osoba':'osôb'}`;
  $('peopleList').innerHTML=sorted.length?sorted.map(p=>`
    <button class="person-card" data-id="${p.id}">
      <span class="person-main"><strong>${esc(p.name)}</strong><span>${countFor(p.id)} záznamov${p.phone?' · '+esc(p.phone):''}</span></span>
      <span class="person-amount">${euro(Math.max(0,balanceFor(p.id)))}</span>
    </button>`).join(''):`<div class="empty">Zatiaľ tu nie je žiadna osoba.</div>`;
  document.querySelectorAll('.person-card').forEach(el=>el.onclick=()=>openDetail(el.dataset.id));
}
function openDetail(id){
  selectedPersonId=id;
  $('homeView').classList.add('hidden');
  $('detailView').classList.remove('hidden');
  $('fab').classList.add('hidden');
  renderDetail();
  scrollTo(0,0);
}
function renderDetail(){
  const p=data.people.find(x=>x.id===selectedPersonId); if(!p)return;
  const tx=data.transactions.filter(t=>t.personId===p.id).sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.createdAt||0)-(a.createdAt||0));
  const inc=tx.filter(t=>t.type==='increase').reduce((s,t)=>s+Number(t.amount),0);
  const pay=tx.filter(t=>t.type==='payment').reduce((s,t)=>s+Number(t.amount),0);
  $('detailName').textContent=p.name;
  $('detailBalance').textContent=euro(Math.max(0,inc-pay));
  $('sumIncreases').textContent=euro(inc);
  $('sumPayments').textContent=euro(pay);
  $('transactionsList').innerHTML=tx.length?tx.map(t=>`
    <div class="tx-card">
      <div><div class="tx-title">${t.type==='increase'?'Navýšenie dlhu':'Splátka'}</div><div class="tx-meta">${formatDate(t.date)}${t.note?' · '+esc(t.note):''}</div></div>
      <div><div class="tx-amount ${t.type==='increase'?'plus':'minus'}">${t.type==='increase'?'+':'−'} ${euro(t.amount)}</div><button class="tx-delete" data-tx="${t.id}">Zmazať</button></div>
    </div>`).join(''):`<div class="empty">Táto osoba zatiaľ nemá žiadne záznamy.</div>`;
  document.querySelectorAll('.tx-delete').forEach(btn=>btn.onclick=()=>{if(confirm('Zmazať tento záznam?')){data.transactions=data.transactions.filter(t=>t.id!==btn.dataset.tx);save();renderDetail();}});
}
function formatDate(s){if(!s)return'';return new Intl.DateTimeFormat('sk-SK').format(new Date(s+'T12:00:00'))}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function addPerson(){
  const name=$('personName').value.trim(); if(!name)return;
  data.people.push({id:uid(),name,phone:$('personPhone').value.trim(),note:$('personNote').value.trim(),createdAt:Date.now()});
  $('personForm').reset(); save(); renderHome();
}
function addTransaction(){
  const amount=Number($('transactionAmount').value.replace(',','.'));
  if(!(amount>0))return alert('Zadaj platnú sumu.');
  data.transactions.push({id:uid(),personId:selectedPersonId,type:transactionType,amount,note:$('transactionNote').value.trim(),date:$('transactionDate').value||today(),createdAt:Date.now()});
  $('transactionForm').reset(); save(); renderDetail();
}
function backup(){
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`evidencia-dlhov-zaloha-${today()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function restore(file){
  const r=new FileReader();
  r.onload=()=>{
    try{
      const parsed=JSON.parse(r.result);
      if(Array.isArray(parsed.people)&&parsed.people.length&&typeof parsed.people[0]==='string'){
        const map=new Map(parsed.people.map(name=>[name,{id:uid(),name,phone:'',note:'',createdAt:Date.now()}]));
        data.people=[...map.values()];
        data.transactions=(parsed.transactions||[]).map(t=>({
          id:t.id||uid(),personId:map.get(t.person)?.id,type:t.type==='owes_me'?'increase':t.type==='paid_me'?'payment':t.type,
          amount:Number(t.amount||0),note:t.note||'',date:t.date||today(),createdAt:Date.now()
        })).filter(t=>t.personId&&(t.type==='increase'||t.type==='payment'));
      }else{
        data={people:parsed.people||[],transactions:parsed.transactions||[]};
      }
      save();renderHome();$('settingsDialog').close();alert('Záloha bola úspešne obnovená.');
    }catch(e){alert('Súbor zálohy sa nepodarilo načítať.')}
  };
  r.readAsText(file);
}
function exportPerson(){
  const p=data.people.find(x=>x.id===selectedPersonId); if(!p)return;
  const original=document.title;document.title=`Evidencia dlhov - ${p.name}`;
  window.print();setTimeout(()=>document.title=original,500);
}
$('fab').onclick=()=>$('personDialog').showModal();
$('savePersonBtn').onclick=e=>{e.preventDefault();addPerson();$('personDialog').close()};
$('backBtn').onclick=()=>{$('detailView').classList.add('hidden');$('homeView').classList.remove('hidden');$('fab').classList.remove('hidden');selectedPersonId=null;renderHome()};
$('increaseAction').onclick=()=>{transactionType='increase';$('transactionTitle').textContent='Navýšiť dlh';$('transactionDate').value=today();$('transactionDialog').showModal()};
$('paymentAction').onclick=()=>{transactionType='payment';$('transactionTitle').textContent='Pridať splátku';$('transactionDate').value=today();$('transactionDialog').showModal()};
$('saveTransactionBtn').onclick=e=>{e.preventDefault();addTransaction();$('transactionDialog').close()};
$('searchInput').oninput=renderHome;$('activeOnly').onchange=renderHome;
$('settingsBtn').onclick=()=>$('settingsDialog').showModal();
$('closeSettingsBtn').onclick=()=>$('settingsDialog').close();
$('backupBtn').onclick=backup;
$('restoreInput').onchange=e=>e.target.files[0]&&restore(e.target.files[0]);
$('deleteAllBtn').onclick=()=>{if(confirm('Naozaj zmazať všetky údaje?')){data={people:[],transactions:[]};save();renderHome();$('settingsDialog').close()}};
$('themeBtn').onclick=()=>{const r=document.documentElement;const cur=r.dataset.theme;r.dataset.theme=cur==='dark'?'light':'dark';localStorage.setItem('theme',r.dataset.theme)};
$('exportPersonBtn').onclick=exportPerson;
const savedTheme=localStorage.getItem('theme');if(savedTheme)document.documentElement.dataset.theme=savedTheme;
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js'));
load();
