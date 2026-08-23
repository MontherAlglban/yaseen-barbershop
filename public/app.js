const state={lang:"ar",config:null,galleryFilter:"all"};
const $=s=>document.querySelector(s);
const $$=s=>document.querySelectorAll(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]));

function t(el){return state.lang==="ar"?el.dataset.ar:el.dataset.he}
function setLanguage(lang){
  state.lang=lang;
  document.documentElement.lang=lang;
  document.documentElement.dir="rtl";
  document.body.classList.toggle("he",lang==="he");
  $$("[data-ar][data-he]").forEach(el=>el.textContent=t(el));
  $$("[data-placeholder-ar]").forEach(el=>el.placeholder=lang==="ar"?el.dataset.placeholderAr:el.dataset.placeholderHe);
  $$(".lang-switch button").forEach(b=>b.classList.toggle("active",b.dataset.lang===lang));
  renderDynamic();
}
function waLink(number,text=""){return `https://wa.me/${String(number||"").replace(/\D/g,"")}${text?`?text=${encodeURIComponent(text)}`:""}`}
function localToday(){
  const p=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jerusalem",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
  const o=Object.fromEntries(p.map(x=>[x.type,x.value]));return `${o.year}-${o.month}-${o.day}`;
}

async function loadConfig(){
  const r=await fetch("/api/public/config");
  if(!r.ok) throw new Error("config");
  state.config=await r.json();
  renderDynamic();
}
function renderDynamic(){
  if(!state.config)return;
  const {settings,services,workingDays,gallery}=state.config;
  $("#shopName").textContent=state.lang==="ar"?settings.shop_name_ar:settings.shop_name_he;
  $("#tagline").textContent=state.lang==="ar"?settings.tagline_ar:settings.tagline_he;
  $("#heroText").textContent=state.lang==="ar"?settings.hero_text_ar:settings.hero_text_he;
  $("#locationText").textContent=state.lang==="ar"?settings.location_ar:settings.location_he;
  $("#phoneDisplay").textContent=settings.phone_display;
  const wa=waLink(settings.whatsapp_number);
  $("#whatsappInfo").href=wa;$("#footerWhatsapp").href=wa;
  $("#instagramTop").href=settings.instagram_url||"#";$("#footerInstagram").href=settings.instagram_url||"#";
  const mq=encodeURIComponent(settings.maps_query);
  $("#mapFrame").src=`https://www.google.com/maps?q=${mq}&output=embed`;
  $("#mapsLink").href=`https://www.google.com/maps/search/?api=1&query=${mq}`;

  const openDays=(workingDays||[]).filter(d=>d.is_open);
  if(openDays.length){
    const times=[...new Set(openDays.map(d=>`${String(d.open_time).slice(0,5)} - ${String(d.close_time).slice(0,5)}`))];
    $("#hoursSummary").textContent=times.join(" / ");
  } else $("#hoursSummary").textContent=state.lang==="ar"?"مغلق حاليًا":"סגור כרגע";

  $("#servicesGrid").innerHTML=(services||[]).map(s=>`<article class="service-card"><div><h3>${esc(state.lang==="ar"?s.name_ar:s.name_he)}</h3><strong>${Number(s.price).toFixed(0)} ₪</strong></div><div class="service-icon">${esc(s.icon||"✂")}</div></article>`).join("");
  const sel=$("#bookingService"),current=sel.value;
  sel.innerHTML=`<option value="">${state.lang==="ar"?"اختر الخدمة":"בחר שירות"}</option>`+(services||[]).map(s=>`<option value="${s.id}">${esc(state.lang==="ar"?s.name_ar:s.name_he)} — ${Number(s.price).toFixed(0)} ₪</option>`).join("");
  if([...sel.options].some(o=>o.value===current))sel.value=current;
  renderGallery(gallery||[]);
}
function renderGallery(items){
  const filtered=state.galleryFilter==="all"?items:items.filter(i=>i.category===state.galleryFilter);
  $("#galleryGrid").innerHTML=filtered.map(i=>`<figure class="gallery-item"><img src="${esc(i.image_url)}" alt="${esc(state.lang==="ar"?i.title_ar:i.title_he)}" loading="lazy"><span>${esc(state.lang==="ar"?i.title_ar:i.title_he)}</span></figure>`).join("");
}
async function loadSlots(){
  const date=$("#bookingDate").value,time=$("#bookingTime");
  time.disabled=true;time.innerHTML=`<option>${state.lang==="ar"?"جاري تحميل الأوقات...":"טוען שעות..."}</option>`;
  if(!date)return;
  try{
    const r=await fetch(`/api/public/slots?date=${encodeURIComponent(date)}`),d=await r.json();
    if(!r.ok)throw new Error(d.message);
    if(!d.isOpen||!d.slots.length){time.innerHTML=`<option value="">${state.lang==="ar"?"لا توجد مواعيد متاحة":"אין תורים פנויים"}</option>`;return}
    time.innerHTML=`<option value="">${state.lang==="ar"?"اختر الوقت":"בחר שעה"}</option>`+d.slots.map(x=>`<option value="${x}">${x}</option>`).join("");
    time.disabled=false;
  }catch{time.innerHTML=`<option value="">${state.lang==="ar"?"تعذر تحميل المواعيد":"לא ניתן לטעון תורים"}</option>`}
}
$("#bookingForm").addEventListener("submit",async e=>{
  e.preventDefault();const msg=$("#bookingMessage");msg.className="form-message";msg.textContent="";
  const body={customer_name:$("#customerName").value.trim(),customer_phone:$("#customerPhone").value.trim(),service_id:$("#bookingService").value,booking_date:$("#bookingDate").value,booking_time:$("#bookingTime").value};
  try{
    const r=await fetch("/api/public/book",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}),d=await r.json();
    if(!r.ok)throw new Error(d.message||"error");
    msg.className="form-message success";msg.textContent=state.lang==="ar"?"تم حجز الموعد بنجاح. سيتم فتح واتساب.":"התור נקבע בהצלחה. וואטסאפ ייפתח.";
    const s=state.config.services.find(x=>x.id===body.service_id);
    const serviceName=state.lang==="ar"?s.name_ar:s.name_he;
    const text=state.lang==="ar"?`مرحبًا ياسين، تم حجز موعد جديد عبر الموقع:\nالاسم: ${body.customer_name}\nالهاتف: ${body.customer_phone}\nالخدمة: ${serviceName}\nالتاريخ: ${body.booking_date}\nالوقت: ${body.booking_time}`:`שלום יאסין, נקבע תור חדש באתר:\nשם: ${body.customer_name}\nטלפון: ${body.customer_phone}\nשירות: ${serviceName}\nתאריך: ${body.booking_date}\nשעה: ${body.booking_time}`;
    await loadSlots();window.open(waLink(state.config.settings.whatsapp_number,text),"_blank","noopener");
  }catch(err){msg.className="form-message error";msg.textContent=err.message}
});
$("#bookingDate").min=localToday();$("#bookingDate").addEventListener("change",loadSlots);
$$(".lang-switch button").forEach(b=>b.addEventListener("click",()=>setLanguage(b.dataset.lang)));
$$(".gallery-filters button").forEach(b=>b.addEventListener("click",()=>{state.galleryFilter=b.dataset.gallery;$$(".gallery-filters button").forEach(x=>x.classList.toggle("active",x===b));renderDynamic()}));
$("#menuButton").addEventListener("click",()=>$("#nav").classList.toggle("open"));
$("#nav").addEventListener("click",()=>$("#nav").classList.remove("open"));
$("#year").textContent=new Date().getFullYear();
loadConfig().catch(()=>{$("#servicesGrid").innerHTML='<p style="text-align:center">يرجى ربط Supabase لتشغيل البيانات والحجز.</p>'});
