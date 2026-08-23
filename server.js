require("dotenv").config();
const express = require("express");
const path = require("path");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const bcrypt = require("bcryptjs");
const multer = require("multer");
const { createClient } = require("@supabase/supabase-js");

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 6 * 1024 * 1024 }
});

app.disable("x-powered-by");
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

// express.static works locally. On Vercel, public/** is served from Vercel CDN.
app.use(express.static(path.join(__dirname, "public")));

function db() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    const error = new Error("Supabase environment variables are missing.");
    error.status = 503;
    throw error;
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function cleanText(value, max = 180) {
  return String(value ?? "").trim().slice(0, max);
}

function isIsoDate(v) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(v || ""));
}
function isTime(v) {
  return /^\d{2}:\d{2}$/.test(String(v || ""));
}
function normalizeTime(v) {
  return String(v || "").slice(0,5);
}
function weekdayOf(dateString) {
  return new Date(`${dateString}T12:00:00Z`).getUTCDay();
}
function minutesOf(time) {
  const [h,m] = normalizeTime(time).split(":").map(Number);
  return h*60+m;
}
function timeFromMinutes(min) {
  const h = Math.floor(min/60);
  const m = min%60;
  return `${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}`;
}
function israelNow() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jerusalem",
    year:"numeric",month:"2-digit",day:"2-digit",
    hour:"2-digit",minute:"2-digit",hourCycle:"h23"
  }).formatToParts(new Date());
  const obj = Object.fromEntries(parts.map(p => [p.type,p.value]));
  return { date:`${obj.year}-${obj.month}-${obj.day}`, time:`${obj.hour}:${obj.minute}` };
}
function generateSlots(day) {
  if (!day || !day.is_open) return [];
  const start = minutesOf(day.open_time);
  const end = minutesOf(day.close_time);
  const step = Number(day.slot_minutes || 30);
  const out = [];
  for (let m=start; m+step<=end; m+=step) out.push(timeFromMinutes(m));
  return out;
}
function timingSafeSame(a,b) {
  const crypto = require("crypto");
  const ab = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

// --- Signed stateless admin cookie, compatible with serverless ---
async function signAdminToken(payload) {
  const { SignJWT } = await import("jose");
  const secret = new TextEncoder().encode(process.env.ADMIN_SESSION_SECRET || "");
  if (secret.length < 32) throw Object.assign(new Error("ADMIN_SESSION_SECRET must be at least 32 characters."), {status:503});
  return new SignJWT(payload)
    .setProtectedHeader({alg:"HS256"})
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(secret);
}
async function verifyAdminToken(token) {
  const { jwtVerify } = await import("jose");
  const secret = new TextEncoder().encode(process.env.ADMIN_SESSION_SECRET || "");
  const { payload } = await jwtVerify(token, secret);
  return payload;
}
async function requireAdmin(req,res,next) {
  try {
    const token = req.cookies.yaseen_admin;
    if (!token) return res.status(401).json({message:"يجب تسجيل الدخول."});
    req.admin = await verifyAdminToken(token);
    next();
  } catch {
    res.status(401).json({message:"انتهت جلسة الإدارة. سجل الدخول مجددًا."});
  }
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL),
    sameSite: "strict",
    maxAge: 12 * 60 * 60 * 1000,
    path: "/"
  };
}

async function getDay(date) {
  const supabase = db();
  const weekday = weekdayOf(date);
  const { data, error } = await supabase.from("working_days").select("*").eq("weekday", weekday).single();
  if (error) throw error;
  return data;
}

async function getAvailableSlots(date) {
  const supabase = db();
  const day = await getDay(date);
  let slots = generateSlots(day);
  if (!slots.length) return {day, slots:[]};

  const { data: bookings, error } = await supabase
    .from("bookings")
    .select("booking_time")
    .eq("booking_date", date)
    .eq("status","confirmed");
  if (error) throw error;

  const booked = new Set((bookings || []).map(b => normalizeTime(b.booking_time)));
  const now = israelNow();

  slots = slots.filter(t => {
    if (booked.has(t)) return false;
    if (date < now.date) return false;
    if (date === now.date && t <= now.time) return false;
    return true;
  });
  return {day, slots};
}

// ---------- PUBLIC API ----------
app.get("/api/health", async (req,res,next) => {
  try {
    const supabase = db();
    const { error } = await supabase.from("site_settings").select("id").limit(1);
    if (error) throw error;
    res.json({ok:true, service:"Yaseen Barbershop API", time:new Date().toISOString()});
  } catch(err) { next(err); }
});

app.get("/api/public/config", async (req,res,next) => {
  try {
    const supabase = db();
    const [settingsQ, servicesQ, daysQ, galleryQ] = await Promise.all([
      supabase.from("site_settings").select("*").eq("id",1).single(),
      supabase.from("services").select("*").eq("active",true).order("sort_order"),
      supabase.from("working_days").select("*").order("weekday"),
      supabase.from("gallery").select("*").eq("active",true).order("sort_order")
    ]);
    for (const q of [settingsQ,servicesQ,daysQ,galleryQ]) if (q.error) throw q.error;
    res.json({
      settings: settingsQ.data,
      services: servicesQ.data,
      workingDays: daysQ.data,
      gallery: galleryQ.data
    });
  } catch(err) { next(err); }
});

app.get("/api/public/slots", async (req,res,next) => {
  try {
    const date = cleanText(req.query.date,10);
    if (!isIsoDate(date)) return res.status(400).json({message:"تاريخ غير صحيح."});
    const {day,slots} = await getAvailableSlots(date);
    res.json({date, isOpen:Boolean(day?.is_open), slots});
  } catch(err) { next(err); }
});

app.post("/api/public/book", async (req,res,next) => {
  try {
    const supabase = db();
    const customer_name = cleanText(req.body.customer_name,80);
    const customer_phone = cleanText(req.body.customer_phone,40);
    const service_id = cleanText(req.body.service_id,80);
    const booking_date = cleanText(req.body.booking_date,10);
    const booking_time = normalizeTime(req.body.booking_time);

    if (customer_name.length < 2 || customer_phone.length < 7 || !service_id || !isIsoDate(booking_date) || !isTime(booking_time)) {
      return res.status(400).json({message:"بيانات الحجز غير مكتملة أو غير صحيحة."});
    }

    const now = israelNow();
    if (booking_date < now.date || (booking_date === now.date && booking_time <= now.time)) {
      return res.status(400).json({message:"لا يمكن حجز موعد مضى."});
    }

    const { data: service, error: serviceError } = await supabase
      .from("services").select("id,name_ar,name_he,price,active")
      .eq("id",service_id).eq("active",true).single();
    if (serviceError || !service) return res.status(400).json({message:"الخدمة غير متاحة."});

    const {slots} = await getAvailableSlots(booking_date);
    if (!slots.includes(booking_time)) {
      return res.status(409).json({message:"هذا الوقت غير متاح. اختر موعدًا آخر."});
    }

    const { data: booking, error } = await supabase.from("bookings").insert({
      customer_name, customer_phone, service_id,
      booking_date, booking_time, status:"confirmed", source:"website"
    }).select("id").single();

    if (error) {
      if (error.code === "23505") {
        return res.status(409).json({message:"تم حجز هذا الموعد قبل لحظات. اختر وقتًا آخر."});
      }
      throw error;
    }
    res.status(201).json({ok:true, bookingId:booking.id});
  } catch(err) { next(err); }
});

// ---------- ADMIN AUTH ----------
app.post("/api/admin/login", async (req,res,next) => {
  try {
    const email = cleanText(req.body.email,120).toLowerCase();
    const password = String(req.body.password || "");
    const expectedEmail = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    const hash = String(process.env.ADMIN_PASSWORD_HASH || "");

    if (!expectedEmail || !hash) return res.status(503).json({message:"بيانات دخول الإدارة غير مهيأة على السيرفر."});
    const emailOk = timingSafeSame(email, expectedEmail);
    const passwordOk = await bcrypt.compare(password, hash);

    if (!emailOk || !passwordOk) return res.status(401).json({message:"البريد أو كلمة المرور غير صحيحة."});

    const token = await signAdminToken({email:expectedEmail, role:"admin"});
    res.cookie("yaseen_admin", token, cookieOptions());
    res.json({ok:true});
  } catch(err) { next(err); }
});

app.post("/api/admin/logout", (req,res) => {
  res.clearCookie("yaseen_admin", {path:"/"});
  res.json({ok:true});
});

app.get("/api/admin/session", requireAdmin, (req,res) => {
  res.json({ok:true,email:req.admin.email});
});

// ---------- ADMIN DASHBOARD ----------
app.get("/api/admin/dashboard", requireAdmin, async (req,res,next) => {
  try {
    const supabase = db();
    const now = israelNow();
    const [allQ,todayQ,servicesQ] = await Promise.all([
      supabase.from("bookings").select("id,status",{count:"exact"}),
      supabase.from("bookings").select("id,status",{count:"exact"}).eq("booking_date",now.date),
      supabase.from("services").select("id",{count:"exact"}).eq("active",true)
    ]);
    for (const q of [allQ,todayQ,servicesQ]) if (q.error) throw q.error;
    const todayRows = todayQ.data || [];
    res.json({
      today: todayQ.count || 0,
      todayConfirmed: todayRows.filter(x=>x.status==="confirmed").length,
      total: allQ.count || 0,
      activeServices: servicesQ.count || 0
    });
  } catch(err) { next(err); }
});

// ---------- ADMIN BOOKINGS ----------
app.get("/api/admin/bookings", requireAdmin, async (req,res,next) => {
  try {
    const supabase = db();
    let q = supabase.from("bookings")
      .select("*, services(name_ar,name_he,price)")
      .order("booking_date",{ascending:false})
      .order("booking_time",{ascending:false});
    if (isIsoDate(req.query.date)) q = q.eq("booking_date",req.query.date);
    if (["confirmed","completed","cancelled","no_show"].includes(req.query.status)) q = q.eq("status",req.query.status);
    const {data,error} = await q.limit(500);
    if (error) throw error;
    res.json({bookings:data || []});
  } catch(err) { next(err); }
});

app.post("/api/admin/bookings", requireAdmin, async (req,res,next) => {
  try {
    const supabase = db();
    const row = {
      customer_name:cleanText(req.body.customer_name,80),
      customer_phone:cleanText(req.body.customer_phone,40),
      service_id:cleanText(req.body.service_id,80),
      booking_date:cleanText(req.body.booking_date,10),
      booking_time:normalizeTime(req.body.booking_time),
      notes:cleanText(req.body.notes,500),
      status:"confirmed",
      source:"admin"
    };
    if (!row.customer_name || !row.customer_phone || !isIsoDate(row.booking_date) || !isTime(row.booking_time)) {
      return res.status(400).json({message:"بيانات الموعد غير صحيحة."});
    }
    const {slots} = await getAvailableSlots(row.booking_date);
    if (!slots.includes(row.booking_time)) return res.status(409).json({message:"الوقت غير متاح."});
    const {data,error} = await supabase.from("bookings").insert(row).select().single();
    if (error) {
      if (error.code === "23505") return res.status(409).json({message:"هذا الوقت محجوز بالفعل."});
      throw error;
    }
    res.status(201).json({booking:data});
  } catch(err) { next(err); }
});

app.patch("/api/admin/bookings/:id", requireAdmin, async (req,res,next) => {
  try {
    const supabase = db();
    const allowed = {};
    if (req.body.customer_name != null) allowed.customer_name = cleanText(req.body.customer_name,80);
    if (req.body.customer_phone != null) allowed.customer_phone = cleanText(req.body.customer_phone,40);
    if (req.body.service_id != null) allowed.service_id = cleanText(req.body.service_id,80);
    if (req.body.notes != null) allowed.notes = cleanText(req.body.notes,500);
    if (["confirmed","completed","cancelled","no_show"].includes(req.body.status)) {
      allowed.status = req.body.status;
      if (req.body.status === "cancelled") allowed.cancelled_at = new Date().toISOString();
    }
    allowed.updated_at = new Date().toISOString();
    const {data,error} = await supabase.from("bookings").update(allowed).eq("id",req.params.id).select().single();
    if (error) throw error;
    res.json({booking:data});
  } catch(err) { next(err); }
});

app.delete("/api/admin/bookings/:id", requireAdmin, async (req,res,next) => {
  try {
    const supabase = db();
    const {error} = await supabase.from("bookings").delete().eq("id",req.params.id);
    if (error) throw error;
    res.json({ok:true});
  } catch(err) { next(err); }
});

// ---------- ADMIN SERVICES ----------
app.get("/api/admin/services", requireAdmin, async (req,res,next) => {
  try {
    const {data,error} = await db().from("services").select("*").order("sort_order");
    if (error) throw error;
    res.json({services:data || []});
  } catch(err) { next(err); }
});

app.post("/api/admin/services", requireAdmin, async (req,res,next) => {
  try {
    const row = {
      name_ar:cleanText(req.body.name_ar,100),
      name_he:cleanText(req.body.name_he,100),
      price:Number(req.body.price),
      duration_minutes:Number(req.body.duration_minutes || 30),
      icon:cleanText(req.body.icon || "✂",10),
      sort_order:Number(req.body.sort_order || 0),
      active:req.body.active !== false
    };
    if (!row.name_ar || !row.name_he || !Number.isFinite(row.price) || row.price < 0) return res.status(400).json({message:"بيانات الخدمة غير صحيحة."});
    const {data,error} = await db().from("services").insert(row).select().single();
    if (error) throw error;
    res.status(201).json({service:data});
  } catch(err) { next(err); }
});

app.patch("/api/admin/services/:id", requireAdmin, async (req,res,next) => {
  try {
    const row = {};
    for (const k of ["name_ar","name_he","icon"]) if (req.body[k] != null) row[k] = cleanText(req.body[k],100);
    for (const k of ["price","duration_minutes","sort_order"]) if (req.body[k] != null) row[k] = Number(req.body[k]);
    if (typeof req.body.active === "boolean") row.active = req.body.active;
    row.updated_at = new Date().toISOString();
    const {data,error} = await db().from("services").update(row).eq("id",req.params.id).select().single();
    if (error) throw error;
    res.json({service:data});
  } catch(err) { next(err); }
});

app.delete("/api/admin/services/:id", requireAdmin, async (req,res,next) => {
  try {
    const {error} = await db().from("services").delete().eq("id",req.params.id);
    if (error) {
      if (error.code === "23503") return res.status(409).json({message:"لا يمكن حذف خدمة لها حجوزات. قم بتعطيلها بدلًا من حذفها."});
      throw error;
    }
    res.json({ok:true});
  } catch(err) { next(err); }
});

// ---------- ADMIN WORKING DAYS ----------
app.get("/api/admin/working-days", requireAdmin, async (req,res,next) => {
  try {
    const {data,error} = await db().from("working_days").select("*").order("weekday");
    if (error) throw error;
    res.json({days:data || []});
  } catch(err) { next(err); }
});
app.patch("/api/admin/working-days/:weekday", requireAdmin, async (req,res,next) => {
  try {
    const weekday = Number(req.params.weekday);
    if (!Number.isInteger(weekday) || weekday<0 || weekday>6) return res.status(400).json({message:"يوم غير صحيح."});
    const row = {};
    if (typeof req.body.is_open === "boolean") row.is_open=req.body.is_open;
    if (req.body.open_time && isTime(req.body.open_time)) row.open_time=req.body.open_time;
    if (req.body.close_time && isTime(req.body.close_time)) row.close_time=req.body.close_time;
    if (req.body.slot_minutes != null) row.slot_minutes=Math.max(15,Math.min(120,Number(req.body.slot_minutes)));
    const {data,error} = await db().from("working_days").update(row).eq("weekday",weekday).select().single();
    if (error) throw error;
    res.json({day:data});
  } catch(err) { next(err); }
});

// ---------- ADMIN SETTINGS ----------
app.get("/api/admin/settings", requireAdmin, async (req,res,next) => {
  try {
    const {data,error} = await db().from("site_settings").select("*").eq("id",1).single();
    if (error) throw error;
    res.json({settings:data});
  } catch(err) { next(err); }
});
app.patch("/api/admin/settings", requireAdmin, async (req,res,next) => {
  try {
    const fields=["shop_name_ar","shop_name_he","tagline_ar","tagline_he","hero_text_ar","hero_text_he","whatsapp_number","phone_display","location_ar","location_he","maps_query","instagram_url"];
    const row={};
    for (const key of fields) if (req.body[key] != null) row[key]=cleanText(req.body[key],300);
    row.updated_at=new Date().toISOString();
    const {data,error}=await db().from("site_settings").update(row).eq("id",1).select().single();
    if(error) throw error;
    res.json({settings:data});
  } catch(err) { next(err); }
});

// ---------- ADMIN GALLERY ----------
app.get("/api/admin/gallery", requireAdmin, async (req,res,next) => {
  try {
    const {data,error}=await db().from("gallery").select("*").order("sort_order");
    if(error) throw error;
    res.json({gallery:data || []});
  } catch(err) { next(err); }
});
app.post("/api/admin/gallery", requireAdmin, async (req,res,next) => {
  try {
    const row={
      image_url:cleanText(req.body.image_url,1000),
      category:["adult","kids","shop"].includes(req.body.category)?req.body.category:"adult",
      title_ar:cleanText(req.body.title_ar,100),
      title_he:cleanText(req.body.title_he,100),
      sort_order:Number(req.body.sort_order||0),
      active:req.body.active!==false
    };
    if(!row.image_url) return res.status(400).json({message:"رابط الصورة مطلوب."});
    const {data,error}=await db().from("gallery").insert(row).select().single();
    if(error) throw error;
    res.status(201).json({item:data});
  } catch(err) { next(err); }
});
app.patch("/api/admin/gallery/:id", requireAdmin, async (req,res,next) => {
  try {
    const row={};
    for(const k of ["image_url","title_ar","title_he"]) if(req.body[k]!=null) row[k]=cleanText(req.body[k],1000);
    if(["adult","kids","shop"].includes(req.body.category)) row.category=req.body.category;
    if(req.body.sort_order!=null) row.sort_order=Number(req.body.sort_order);
    if(typeof req.body.active==="boolean") row.active=req.body.active;
    const {data,error}=await db().from("gallery").update(row).eq("id",req.params.id).select().single();
    if(error) throw error;
    res.json({item:data});
  } catch(err) { next(err); }
});
app.delete("/api/admin/gallery/:id", requireAdmin, async (req,res,next) => {
  try {
    const {error}=await db().from("gallery").delete().eq("id",req.params.id);
    if(error) throw error;
    res.json({ok:true});
  } catch(err) { next(err); }
});

app.post("/api/admin/gallery-upload", requireAdmin, upload.single("image"), async (req,res,next) => {
  try {
    if(!req.file) return res.status(400).json({message:"اختر صورة."});
    if(!["image/jpeg","image/png","image/webp"].includes(req.file.mimetype)) return res.status(400).json({message:"نوع الصورة غير مدعوم."});
    const ext = req.file.mimetype==="image/png"?"png":req.file.mimetype==="image/webp"?"webp":"jpg";
    const filename=`${Date.now()}-${Math.random().toString(36).slice(2,10)}.${ext}`;
    const supabase=db();
    const {error}=await supabase.storage.from("gallery").upload(filename,req.file.buffer,{contentType:req.file.mimetype,upsert:false});
    if(error) throw error;
    const {data}=supabase.storage.from("gallery").getPublicUrl(filename);
    res.status(201).json({url:data.publicUrl});
  } catch(err) { next(err); }
});

// ---------- Friendly local routes ----------
app.get("/admin", (req,res) => res.sendFile(path.join(__dirname,"public","admin","index.html")));
app.get("/", (req,res) => res.sendFile(path.join(__dirname,"public","index.html")));

// Robust serverless error response.
app.use((err,req,res,next) => {
  console.error(err);
  const status = err.status || 500;
  res.status(status).json({
    message: status === 500 ? "حدث خطأ في الخادم." : err.message,
    ...(process.env.NODE_ENV === "development" ? {detail:err.message} : {})
  });
});

module.exports = app;

if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`Yaseen Barbershop: http://localhost:${port}`));
}
