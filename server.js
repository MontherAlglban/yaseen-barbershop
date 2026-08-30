require("dotenv").config();

const crypto = require("crypto");
const express = require("express");
const path = require("path");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const bcrypt = require("bcryptjs");
const multer = require("multer");
const sharp = require("sharp");
const { createClient } = require("@supabase/supabase-js");

const app = express();

const PROD =
  process.env.NODE_ENV === "production" ||
  Boolean(process.env.VERCEL);

const ADMIN_COOKIE = PROD
  ? "__Host-yaseen_admin"
  : "yaseen_admin";

const ADMIN_ISS = "yaseen-barbershop";
const ADMIN_AUD = "yaseen-admin";

const MAX_BOOKING_DAYS = Math.max(
  1,
  Math.min(
    365,
    Number(process.env.MAX_BOOKING_DAYS_AHEAD) || 60
  )
);

const MAX_PHONE_BOOKINGS = Math.max(
  1,
  Math.min(
    20,
    Number(process.env.MAX_ACTIVE_BOOKINGS_PER_PHONE) || 3
  )
);

const TURNSTILE_REQUIRED =
  String(
    process.env.TURNSTILE_REQUIRED || "false"
  ).toLowerCase() === "true";

const AUDIT_ENABLED =
  String(
    process.env.AUDIT_LOG_ENABLED || "false"
  ).toLowerCase() === "true";


// =====================================================
// UPLOAD SECURITY
// =====================================================

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 4,
    parts: 5,
    fieldSize: 4096
  }
});


// =====================================================
// EXPRESS SECURITY
// =====================================================

app.disable("x-powered-by");

app.set("etag", false);


// =====================================================
// HELMET + CONTENT SECURITY POLICY
// =====================================================

app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,

      directives: {
        defaultSrc: [
          "'self'"
        ],

        scriptSrc: [
          "'self'",
          "https://challenges.cloudflare.com"
        ],

        styleSrc: [
          "'self'",
          "https://fonts.googleapis.com"
        ],

        fontSrc: [
          "'self'",
          "https://fonts.gstatic.com"
        ],

        imgSrc: [
          "'self'",
          "data:",
          "blob:",
          "https:"
        ],

        connectSrc: [
          "'self'",
          "https://challenges.cloudflare.com"
        ],

        frameSrc: [
          "https://www.google.com",
          "https://maps.google.com",
          "https://challenges.cloudflare.com"
        ],

        objectSrc: [
          "'none'"
        ],

        baseUri: [
          "'self'"
        ],

        formAction: [
          "'self'"
        ],

        frameAncestors: [
          "'none'"
        ],

        upgradeInsecureRequests:
          PROD ? [] : null
      }
    },

    crossOriginResourcePolicy: {
      policy: "same-origin"
    },

    referrerPolicy: {
      policy: "no-referrer"
    }
  })
);


// =====================================================
// EXTRA SECURITY HEADERS
// =====================================================

app.use((req, res, next) => {

  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
  );

  res.setHeader(
    "X-Content-Type-Options",
    "nosniff"
  );

  req.requestId =
    crypto.randomUUID();

  res.setHeader(
    "X-Request-ID",
    req.requestId
  );

  next();
});


// =====================================================
// BODY PARSING
// =====================================================

app.use(
  express.json({
    limit: "256kb",
    strict: true,
    type: "application/json"
  })
);

app.use(
  cookieParser()
);


// =====================================================
// ADMIN CACHE PROTECTION
// =====================================================

app.use(
  "/api/admin",
  (req, res, next) => {

    res.setHeader(
      "Cache-Control",
      "no-store, max-age=0"
    );

    res.setHeader(
      "Pragma",
      "no-cache"
    );

    next();
  }
);


// =====================================================
// ADMIN CSRF / ORIGIN PROTECTION
// =====================================================

app.use(
  "/api/admin",
  (req, res, next) => {

    if (
      ![
        "POST",
        "PUT",
        "PATCH",
        "DELETE"
      ].includes(req.method)
    ) {
      return next();
    }

    const secFetchSite =
      String(
        req.get("sec-fetch-site") || ""
      ).toLowerCase();

    if (
      secFetchSite === "cross-site"
    ) {

      return res
        .status(403)
        .json({
          message:
            "طلب غير مسموح."
        });
    }

    const origin =
      req.get("origin");

    if (!origin) {

      if (PROD) {

        return res
          .status(403)
          .json({
            message:
              "مصدر الطلب غير مسموح."
          });
      }

      return next();
    }

    if (
      !allowedOrigins(req)
        .has(origin)
    ) {

      return res
        .status(403)
        .json({
          message:
            "مصدر الطلب غير مسموح."
        });
    }

    next();
  }
);


// =====================================================
// ADMIN CONTENT TYPE PROTECTION
// =====================================================

app.use(
  "/api/admin",
  (req, res, next) => {

    if (
      ![
        "POST",
        "PUT",
        "PATCH"
      ].includes(req.method)
    ) {
      return next();
    }

    if (
      req.path ===
      "/gallery-upload"
    ) {

      if (
        !req.is(
          "multipart/form-data"
        )
      ) {

        return res
          .status(415)
          .json({
            message:
              "نوع الطلب غير مدعوم."
          });
      }

      return next();
    }

    if (
      hasBody(req) &&
      !req.is(
        "application/json"
      )
    ) {

      return res
        .status(415)
        .json({
          message:
            "يجب إرسال JSON."
        });
    }

    next();
  }
);


// =====================================================
// STATIC FILES
// =====================================================

app.use(
  express.static(
    path.join(
      __dirname,
      "public"
    )
  )
);


// =====================================================
// SUPABASE CONNECTION
// =====================================================

let client = null;

function db() {

  const url =
    String(
      process.env.SUPABASE_URL || ""
    ).trim();

  const key =
    String(
      process.env.SUPABASE_SECRET_KEY || ""
    ).trim();

  if (
    !url ||
    !key
  ) {

    throw httpError(
      503,
      "إعدادات قاعدة البيانات غير مكتملة."
    );
  }

  if (!client) {

    client =
      createClient(
        url,
        key,
        {
          auth: {
            persistSession: false,
            autoRefreshToken: false
          }
        }
      );
  }

  return client;
}


// =====================================================
// HELPERS
// =====================================================

function httpError(
  status,
  message
) {

  const error =
    new Error(message);

  error.status =
    status;

  return error;
}


function cleanText(
  value,
  max = 180
) {

  return String(
    value ?? ""
  )
    .normalize("NFKC")

    .replace(
      /[\u0000-\u001F\u007F]/g,
      ""
    )

    .trim()

    .slice(
      0,
      max
    );
}


function safeId(value) {

  return /^[A-Za-z0-9_-]{1,80}$/
    .test(
      String(
        value || ""
      )
    );
}


function safeNum(
  value,
  min,
  max
) {

  const number =
    Number(value);

  return (
    Number.isFinite(number) &&
    number >= min &&
    number <= max
  )
    ? number
    : null;
}


function safeInt(
  value,
  min,
  max
) {

  const number =
    Number(value);

  return (
    Number.isInteger(number) &&
    number >= min &&
    number <= max
  )
    ? number
    : null;
}


// =====================================================
// DATE VALIDATION
// =====================================================

function validDate(value) {

  value =
    String(
      value || ""
    );

  if (
    !/^\d{4}-\d{2}-\d{2}$/
      .test(value)
  ) {
    return false;
  }

  const [
    year,
    month,
    day
  ] =
    value
      .split("-")
      .map(Number);

  const date =
    new Date(
      Date.UTC(
        year,
        month - 1,
        day
      )
    );

  return (
    date.getUTCFullYear()
      === year &&

    date.getUTCMonth()
      === month - 1 &&

    date.getUTCDate()
      === day
  );
}


const isIsoDate =
  validDate;


// =====================================================
// TIME VALIDATION
// =====================================================

function validTime(value) {

  value =
    String(
      value || ""
    );

  if (
    !/^\d{2}:\d{2}$/
      .test(value)
  ) {
    return false;
  }

  const [
    hour,
    minute
  ] =
    value
      .split(":")
      .map(Number);

  return (
    hour >= 0 &&
    hour <= 23 &&
    minute >= 0 &&
    minute <= 59
  );
}


const isTime =
  validTime;


function normalizeTime(value) {

  const text =
    cleanText(
      value,
      8
    );

  return /^\d{2}:\d{2}/
    .test(text)
    ? text.slice(0, 5)
    : text;
}


// =====================================================
// PHONE VALIDATION
// =====================================================

function normalizePhone(value) {

  const text =
    cleanText(
      value,
      40
    );

  const plus =
    text.startsWith("+");

  const digits =
    text.replace(
      /\D/g,
      ""
    );

  return `${
    plus ? "+" : ""
  }${digits}`;
}


function validPhone(value) {

  return /^\+?[0-9]{8,15}$/
    .test(
      String(
        value || ""
      )
    );
}


// =====================================================
// NAME VALIDATION
// =====================================================

function cleanName(value) {

  const text =
    cleanText(
      value,
      80
    );

  return (
    text.length >= 2 &&
    !/[<>]/.test(text)
  )
    ? text
    : null;
}


// =====================================================
// URL VALIDATION
// =====================================================

function httpsUrl(
  value,
  hosts = []
) {

  const text =
    cleanText(
      value,
      1000
    );

  if (!text) {
    return "";
  }

  try {

    const url =
      new URL(text);

    if (
      url.protocol !==
      "https:"
    ) {
      return null;
    }

    if (
      hosts.length &&
      !hosts.some(host => {

        const hostname =
          url.hostname
            .toLowerCase();

        return (
          hostname === host ||
          hostname.endsWith(
            `.${host}`
          )
        );
      })
    ) {

      return null;
    }

    return url.toString();

  } catch {

    return null;
  }
}


function galleryUrl(value) {

  const text =
    cleanText(
      value,
      1000
    );

  if (
    /^\/assets\/[A-Za-z0-9/_\-.%]+$/
      .test(text)
  ) {

    return text;
  }

  return httpsUrl(text);
}


// =====================================================
// BOOKING TIME HELPERS
// =====================================================

function weekdayOf(
  dateString
) {

  return new Date(
    `${dateString}T12:00:00Z`
  ).getUTCDay();
}


function minutesOf(time) {

  time =
    normalizeTime(time);

  if (
    !validTime(time)
  ) {
    return NaN;
  }

  const [
    hour,
    minute
  ] =
    time
      .split(":")
      .map(Number);

  return (
    hour * 60 +
    minute
  );
}


function timeFromMinutes(
  minutes
) {

  return `${
    String(
      Math.floor(
        minutes / 60
      )
    ).padStart(2, "0")
  }:${
    String(
      minutes % 60
    ).padStart(2, "0")
  }`;
}


// =====================================================
// CURRENT ISRAEL TIME
// =====================================================

function israelNow() {

  const parts =
    new Intl.DateTimeFormat(
      "en-CA",
      {
        timeZone:
          "Asia/Jerusalem",

        year:
          "numeric",

        month:
          "2-digit",

        day:
          "2-digit",

        hour:
          "2-digit",

        minute:
          "2-digit",

        hourCycle:
          "h23"
      }
    )
      .formatToParts(
        new Date()
      );

  const obj =
    Object.fromEntries(
      parts.map(
        part => [
          part.type,
          part.value
        ]
      )
    );

  return {
    date:
      `${obj.year}-${obj.month}-${obj.day}`,

    time:
      `${obj.hour}:${obj.minute}`
  };
}


function addDays(
  dateString,
  days
) {

  const [
    year,
    month,
    day
  ] =
    dateString
      .split("-")
      .map(Number);

  const date =
    new Date(
      Date.UTC(
        year,
        month - 1,
        day
      )
    );

  date.setUTCDate(
    date.getUTCDate() +
    days
  );

  return date
    .toISOString()
    .slice(0, 10);
}


function bookableDate(
  date
) {

  if (
    !validDate(date)
  ) {
    return false;
  }

  const now =
    israelNow();

  return (
    date >= now.date &&
    date <=
      addDays(
        now.date,
        MAX_BOOKING_DAYS
      )
  );
}


// =====================================================
// SLOT GENERATION
// =====================================================

function generateSlots(day) {

  if (
    !day ||
    !day.is_open
  ) {
    return [];
  }

  const start =
    minutesOf(
      day.open_time
    );

  const end =
    minutesOf(
      day.close_time
    );

  const step =
    safeInt(
      Number(
        day.slot_minutes
      ),
      5,
      240
    );

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    !step ||
    start >= end
  ) {

    return [];
  }

  const output = [];

  for (
    let minute = start;

    minute + step <= end &&
    output.length < 200;

    minute += step
  ) {

    output.push(
      timeFromMinutes(
        minute
      )
    );
  }

  return output;
}


// =====================================================
// TIMING SAFE EMAIL CHECK
// =====================================================

function timingSafeSame(
  a,
  b
) {

  const first =
    Buffer.from(
      String(a)
    );

  const second =
    Buffer.from(
      String(b)
    );

  return (
    first.length ===
      second.length &&

    crypto.timingSafeEqual(
      first,
      second
    )
  );
}


function hasBody(req) {

  return (
    Number(
      req.get(
        "content-length"
      ) || 0
    ) > 0 ||

    Boolean(
      req.get(
        "transfer-encoding"
      )
    )
  );
}


// =====================================================
// ALLOWED ORIGINS
// =====================================================

function allowedOrigins(req) {

  const origins =
    new Set();

  const configured =
    String(
      process.env.APP_ORIGIN || ""
    )
      .split(",")
      .map(
        value =>
          value.trim()
      )
      .filter(Boolean);

  for (
    const item of configured
  ) {

    try {

      origins.add(
        new URL(item)
          .origin
      );

    } catch {
      // ignore invalid origin
    }
  }

  if (
    process.env
      .VERCEL_PROJECT_PRODUCTION_URL
  ) {

    origins.add(
      `https://${
        process.env
          .VERCEL_PROJECT_PRODUCTION_URL
      }`
    );
  }

  if (
    process.env
      .VERCEL_URL
  ) {

    origins.add(
      `https://${
        process.env
          .VERCEL_URL
      }`
    );
  }

  if (!PROD) {

    const host =
      req.get("host");

    if (host) {

      origins.add(
        `http://${host}`
      );

      origins.add(
        `https://${host}`
      );
    }

    origins.add(
      "http://localhost:3000"
    );

    origins.add(
      "http://127.0.0.1:3000"
    );
  }

  return origins;
}


// =====================================================
// CLOUDFLARE TURNSTILE
// =====================================================

async function verifyTurnstile(
  token
) {

  if (
    !TURNSTILE_REQUIRED
  ) {

    return true;
  }

  const secret =
    String(
      process.env
        .TURNSTILE_SECRET_KEY || ""
    ).trim();

  if (!secret) {

    throw httpError(
      503,
      "الحماية من الروبوتات غير مهيأة."
    );
  }

  const cleanToken =
    cleanText(
      token,
      3000
    );

  if (!cleanToken) {
    return false;
  }

  const body =
    new URLSearchParams({
      secret,
      response:
        cleanToken
    });

  const controller =
    new AbortController();

  const timer =
    setTimeout(
      () =>
        controller.abort(),
      5000
    );

  try {

    const response =
      await fetch(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        {
          method:
            "POST",

          headers: {
            "Content-Type":
              "application/x-www-form-urlencoded"
          },

          body,

          signal:
            controller.signal
        }
      );

    if (
      !response.ok
    ) {

      return false;
    }

    const result =
      await response.json();

    if (
      result.success !==
      true
    ) {

      return false;
    }

    if (
      result.action &&
      result.action !==
        "booking"
    ) {

      return false;
    }

    const allowedHosts =
      String(
        process.env
          .TURNSTILE_ALLOWED_HOSTNAMES ||
        ""
      )
        .split(",")
        .map(
          value =>
            value
              .trim()
              .toLowerCase()
        )
        .filter(Boolean);

    if (
      allowedHosts.length &&
      !allowedHosts.includes(
        String(
          result.hostname || ""
        ).toLowerCase()
      )
    ) {

      return false;
    }

    return true;

  } catch (error) {

    if (
      error?.name ===
      "AbortError"
    ) {

      return false;
    }

    throw error;

  } finally {

    clearTimeout(
      timer
    );
  }
}


// =====================================================
// ADMIN JWT SECURITY
// =====================================================

function adminSecret() {

  const secret =
    String(
      process.env
        .ADMIN_SESSION_SECRET ||
      ""
    );

  if (
    Buffer.byteLength(
      secret,
      "utf8"
    ) < 32
  ) {

    throw httpError(
      503,
      "ADMIN_SESSION_SECRET يجب أن يكون 32 حرفًا على الأقل."
    );
  }

  return new TextEncoder()
    .encode(secret);
}


function sessionVersion() {

  return cleanText(
    process.env
      .ADMIN_SESSION_VERSION ||
    "1",
    50
  );
}


async function signAdminToken(
  payload
) {

  const {
    SignJWT
  } =
    await import(
      "jose"
    );

  return new SignJWT({
    ...payload,

    sv:
      sessionVersion()
  })

    .setProtectedHeader({
      alg:
        "HS256",

      typ:
        "JWT"
    })

    .setIssuer(
      ADMIN_ISS
    )

    .setAudience(
      ADMIN_AUD
    )

    .setJti(
      crypto.randomUUID()
    )

    .setIssuedAt()

    .setExpirationTime(
      "2h"
    )

    .sign(
      adminSecret()
    );
}


async function verifyAdminToken(
  token
) {

  const {
    jwtVerify
  } =
    await import(
      "jose"
    );

  const {
    payload
  } =
    await jwtVerify(
      token,

      adminSecret(),

      {
        algorithms: [
          "HS256"
        ],

        issuer:
          ADMIN_ISS,

        audience:
          ADMIN_AUD
      }
    );

  const email =
    cleanText(
      process.env
        .ADMIN_EMAIL ||
      "",
      120
    )
      .toLowerCase();

  if (
    payload.role !==
      "admin" ||

    payload.sv !==
      sessionVersion() ||

    !email ||

    String(
      payload.email || ""
    ).toLowerCase() !==
      email
  ) {

    throw new Error(
      "Invalid admin session"
    );
  }

  return payload;
}


async function requireAdmin(
  req,
  res,
  next
) {

  try {

    const token =
      req.cookies[
        ADMIN_COOKIE
      ];

    if (!token) {

      return res
        .status(401)
        .json({
          message:
            "يجب تسجيل الدخول."
        });
    }

    req.admin =
      await verifyAdminToken(
        token
      );

    next();

  } catch {

    clearAdminCookie(
      res
    );

    res
      .status(401)
      .json({
        message:
          "انتهت جلسة الإدارة. سجل الدخول مجددًا."
      });
  }
}


function cookieOptions() {

  return {
    httpOnly:
      true,

    secure:
      PROD,

    sameSite:
      "strict",

    maxAge:
      2 *
      60 *
      60 *
      1000,

    path:
      "/"
  };
}


function clearAdminCookie(
  res
) {

  res.clearCookie(
    ADMIN_COOKIE,
    {
      httpOnly:
        true,

      secure:
        PROD,

      sameSite:
        "strict",

      path:
        "/"
    }
  );
}


// =====================================================
// AUDIT LOGGING
// =====================================================

async function audit(
  action,
  req,
  entityType = null,
  entityId = null,
  metadata = {}
) {

  if (
    !AUDIT_ENABLED
  ) {
    return;
  }

  try {

    await db()
      .from(
        "admin_audit_logs"
      )
      .insert({

        action:
          cleanText(
            action,
            100
          ),

        actor:
          req?.admin?.email
            ? cleanText(
                req.admin.email,
                120
              )
            : null,

        entity_type:
          entityType,

        entity_id:
          entityId
            ? cleanText(
                entityId,
                120
              )
            : null,

        metadata
      });

  } catch (error) {

    console.warn(
      "Audit log failed:",
      error?.message ||
      "unknown"
    );
  }
}


// =====================================================
// DATABASE HELPERS
// =====================================================

async function getDay(
  date
) {

  const {
    data,
    error
  } =
    await db()
      .from(
        "working_days"
      )

      .select("*")

      .eq(
        "weekday",
        weekdayOf(date)
      )

      .single();

  if (error) {
    throw error;
  }

  return data;
}


async function getAvailableSlots(
  date
) {

  if (
    !validDate(date)
  ) {

    return {
      day:
        null,

      slots:
        []
    };
  }

  const day =
    await getDay(
      date
    );

  let slots =
    generateSlots(
      day
    );

  if (
    !slots.length
  ) {

    return {
      day,
      slots:
        []
    };
  }

  const {
    data,
    error
  } =
    await db()
      .from(
        "bookings"
      )

      .select(
        "booking_time"
      )

      .eq(
        "booking_date",
        date
      )

      .eq(
        "status",
        "confirmed"
      );

  if (error) {
    throw error;
  }

  const booked =
    new Set(
      (data || [])
        .map(
          booking =>
            normalizeTime(
              booking.booking_time
            )
        )
    );

  const now =
    israelNow();

  slots =
    slots.filter(
      time => {

        if (
          booked.has(time)
        ) {
          return false;
        }

        if (
          date <
          now.date
        ) {
          return false;
        }

        if (
          date ===
            now.date &&
          time <=
            now.time
        ) {
          return false;
        }

        return true;
      }
    );

  return {
    day,
    slots
  };
}


async function activeService(
  id
) {

  if (
    !safeId(id)
  ) {
    return null;
  }

  const {
    data,
    error
  } =
    await db()
      .from(
        "services"
      )

      .select(
        "id,name_ar,name_he,price,active"
      )

      .eq(
        "id",
        id
      )

      .eq(
        "active",
        true
      )

      .single();

  return error
    ? null
    : data;
}


async function countPhoneBookings(
  phone
) {

  const {
    count,
    error
  } =
    await db()
      .from(
        "bookings"
      )

      .select(
        "id",
        {
          count:
            "exact",

          head:
            true
        }
      )

      .eq(
        "customer_phone",
        phone
      )

      .eq(
        "status",
        "confirmed"
      )

      .gte(
        "booking_date",
        israelNow().date
      );

  if (error) {
    throw error;
  }

  return count || 0;
}


// =====================================================
// PUBLIC API
// =====================================================

app.get(
  "/api/health",
  async (
    req,
    res,
    next
  ) => {

    try {

      res.setHeader(
        "Cache-Control",
        "no-store"
      );

      const {
        error
      } =
        await db()
          .from(
            "site_settings"
          )

          .select("id")

          .limit(1);

      if (error) {
        throw error;
      }

      res.json({
        ok:
          true,

        service:
          "Yaseen Barbershop API",

        time:
          new Date()
            .toISOString()
      });

    } catch (error) {

      next(error);
    }
  }
);


// =====================================================
// PUBLIC CONFIG
// =====================================================

app.get(
  "/api/public/config",
  async (
    req,
    res,
    next
  ) => {

    try {

      const supabase =
        db();

      const [
        settingsQ,
        servicesQ,
        daysQ,
        galleryQ
      ] =
        await Promise.all([

          supabase
            .from(
              "site_settings"
            )

            .select("*")

            .eq(
              "id",
              1
            )

            .single(),

          supabase
            .from(
              "services"
            )

            .select("*")

            .eq(
              "active",
              true
            )

            .order(
              "sort_order"
            ),

          supabase
            .from(
              "working_days"
            )

            .select("*")

            .order(
              "weekday"
            ),

          supabase
            .from(
              "gallery"
            )

            .select("*")

            .eq(
              "active",
              true
            )

            .order(
              "sort_order"
            )
        ]);

      for (
        const query of [
          settingsQ,
          servicesQ,
          daysQ,
          galleryQ
        ]
      ) {

        if (
          query.error
        ) {
          throw query.error;
        }
      }

      res.json({

        settings:
          settingsQ.data,

        services:
          servicesQ.data,

        workingDays:
          daysQ.data,

        gallery:
          galleryQ.data
      });

    } catch (error) {

      next(error);
    }
  }
);


// =====================================================
// PUBLIC AVAILABLE SLOTS
// =====================================================

app.get(
  "/api/public/slots",
  async (
    req,
    res,
    next
  ) => {

    try {

      res.setHeader(
        "Cache-Control",
        "no-store"
      );

      const date =
        cleanText(
          req.query.date,
          10
        );

      if (
        !validDate(date)
      ) {

        return res
          .status(400)
          .json({
            message:
              "تاريخ غير صحيح."
          });
      }

      if (
        !bookableDate(
          date
        )
      ) {

        return res
          .status(400)
          .json({
            message:
              `يمكن عرض المواعيد حتى ${MAX_BOOKING_DAYS} يومًا مقدمًا فقط.`
          });
      }

      const {
        day,
        slots
      } =
        await getAvailableSlots(
          date
        );

      res.json({
        date,

        isOpen:
          Boolean(
            day?.is_open
          ),

        slots
      });

    } catch (error) {

      next(error);
    }
  }
);


// =====================================================
// PUBLIC BOOKING
// =====================================================

app.post(
  "/api/public/book",
  async (
    req,
    res,
    next
  ) => {

    try {

      res.setHeader(
        "Cache-Control",
        "no-store"
      );

      if (
        !req.is(
          "application/json"
        )
      ) {

        return res
          .status(415)
          .json({
            message:
              "يجب إرسال JSON."
          });
      }

      const turnstileOk =
        await verifyTurnstile(
          req.body
            .turnstileToken
        );

      if (
        !turnstileOk
      ) {

        return res
          .status(403)
          .json({
            message:
              "فشل التحقق الأمني. أعد المحاولة."
          });
      }

      const customer_name =
        cleanName(
          req.body
            .customer_name
        );

      const customer_phone =
        normalizePhone(
          req.body
            .customer_phone
        );

      const service_id =
        cleanText(
          req.body
            .service_id,
          80
        );

      const booking_date =
        cleanText(
          req.body
            .booking_date,
          10
        );

      const booking_time =
        normalizeTime(
          req.body
            .booking_time
        );

      if (
        !customer_name ||

        !validPhone(
          customer_phone
        ) ||

        !safeId(
          service_id
        ) ||

        !validDate(
          booking_date
        ) ||

        !validTime(
          booking_time
        )
      ) {

        return res
          .status(400)
          .json({
            message:
              "بيانات الحجز غير مكتملة أو غير صحيحة."
          });
      }

      if (
        !bookableDate(
          booking_date
        )
      ) {

        return res
          .status(400)
          .json({
            message:
              `يمكن الحجز حتى ${MAX_BOOKING_DAYS} يومًا مقدمًا فقط.`
          });
      }

      const now =
        israelNow();

      if (
        booking_date <
          now.date ||

        (
          booking_date ===
            now.date &&

          booking_time <=
            now.time
        )
      ) {

        return res
          .status(400)
          .json({
            message:
              "لا يمكن حجز موعد مضى."
          });
      }

      const activeBookings =
        await countPhoneBookings(
          customer_phone
        );

      if (
        activeBookings >=
        MAX_PHONE_BOOKINGS
      ) {

        return res
          .status(429)
          .json({
            message:
              "يوجد عدد كبير من الحجوزات المستقبلية لهذا الرقم."
          });
      }

      const service =
        await activeService(
          service_id
        );

      if (!service) {

        return res
          .status(400)
          .json({
            message:
              "الخدمة غير متاحة."
          });
      }

      const {
        slots
      } =
        await getAvailableSlots(
          booking_date
        );

      if (
        !slots.includes(
          booking_time
        )
      ) {

        return res
          .status(409)
          .json({
            message:
              "هذا الوقت غير متاح. اختر موعدًا آخر."
          });
      }

      const {
        data,
        error
      } =
        await db()
          .from(
            "bookings"
          )

          .insert({
            customer_name,
            customer_phone,
            service_id,
            booking_date,
            booking_time,
            status:
              "confirmed",
            source:
              "website"
          })

          .select("id")

          .single();

      if (error) {

        if (
          error.code ===
          "23505"
        ) {

          return res
            .status(409)
            .json({
              message:
                "تم حجز هذا الموعد قبل لحظات. اختر وقتًا آخر."
            });
        }

        throw error;
      }

      res
        .status(201)
        .json({
          ok:
            true,

          bookingId:
            data.id
        });

    } catch (error) {

      next(error);
    }
  }
);


// =====================================================
// ADMIN AUTH
// =====================================================

app.post(
  "/api/admin/login",
  async (
    req,
    res,
    next
  ) => {

    try {

      const email =
        cleanText(
          req.body.email,
          120
        )
          .toLowerCase();

      const password =
        String(
          req.body.password ||
          ""
        );

      const expectedEmail =
        cleanText(
          process.env
            .ADMIN_EMAIL ||
          "",
          120
        )
          .toLowerCase();

      const hash =
        String(
          process.env
            .ADMIN_PASSWORD_HASH ||
          ""
        );

      if (
        !expectedEmail ||

        !/^\$2[aby]\$\d{2}\$/
          .test(hash)
      ) {

        return res
          .status(503)
          .json({
            message:
              "بيانات دخول الإدارة غير مهيأة على السيرفر."
          });
      }

      if (
        !email ||

        password.length < 1 ||

        password.length > 200
      ) {

        return res
          .status(401)
          .json({
            message:
              "البريد أو كلمة المرور غير صحيحة."
          });
      }

      const emailOk =
        timingSafeSame(
          email,
          expectedEmail
        );

      const passwordOk =
        await bcrypt.compare(
          password,
          hash
        );

      if (
        !emailOk ||
        !passwordOk
      ) {

        console.warn(
          "Admin login failed",
          {
            requestId:
              req.requestId
          }
        );

        return res
          .status(401)
          .json({
            message:
              "البريد أو كلمة المرور غير صحيحة."
          });
      }

      const token =
        await signAdminToken({
          email:
            expectedEmail,

          role:
            "admin"
        });

      res.cookie(
        ADMIN_COOKIE,
        token,
        cookieOptions()
      );

      res.json({
        ok:
          true
      });

    } catch (error) {

      next(error);
    }
  }
);


// =====================================================
// ADMIN LOGOUT
// =====================================================

app.post(
  "/api/admin/logout",
  (
    req,
    res
  ) => {

    clearAdminCookie(
      res
    );

    res.json({
      ok:
        true
    });
  }
);


// =====================================================
// ADMIN SESSION
// =====================================================

app.get(
  "/api/admin/session",
  requireAdmin,
  (
    req,
    res
  ) => {

    res.json({
      ok:
        true,

      email:
        req.admin.email
    });
  }
);


// =====================================================
// ADMIN DASHBOARD
// =====================================================

app.get(
  "/api/admin/dashboard",
  requireAdmin,
  async (
    req,
    res,
    next
  ) => {

    try {

      const supabase =
        db();

      const now =
        israelNow();

      const [
        allQ,
        todayQ,
        servicesQ
      ] =
        await Promise.all([

          supabase
            .from(
              "bookings"
            )

            .select(
              "id,status",
              {
                count:
                  "exact"
              }
            ),

          supabase
            .from(
              "bookings"
            )

            .select(
              "id,status",
              {
                count:
                  "exact"
              }
            )

            .eq(
              "booking_date",
              now.date
            ),

          supabase
            .from(
              "services"
            )

            .select(
              "id",
              {
                count:
                  "exact"
              }
            )

            .eq(
              "active",
              true
            )
        ]);

      for (
        const query of [
          allQ,
          todayQ,
          servicesQ
        ]
      ) {

        if (
          query.error
        ) {
          throw query.error;
        }
      }

      const todayRows =
        todayQ.data || [];

      res.json({

        today:
          todayQ.count || 0,

        todayConfirmed:
          todayRows
            .filter(
              item =>
                item.status ===
                "confirmed"
            )
            .length,

        total:
          allQ.count || 0,

        activeServices:
          servicesQ.count || 0
      });

    } catch (error) {

      next(error);
    }
  }
);


// =====================================================
// ADMIN BOOKINGS
// =====================================================

app.get(
  "/api/admin/bookings",
  requireAdmin,
  async (
    req,
    res,
    next
  ) => {

    try {

      let query =
        db()
          .from(
            "bookings"
          )

          .select(
            "*, services(name_ar,name_he,price)"
          )

          .order(
            "booking_date",
            {
              ascending:
                false
            }
          )

          .order(
            "booking_time",
            {
              ascending:
                false
            }
          );

      const date =
        cleanText(
          req.query.date,
          10
        );

      const status =
        cleanText(
          req.query.status,
          20
        );

      if (
        date &&
        validDate(date)
      ) {

        query =
          query.eq(
            "booking_date",
            date
          );
      }

      if (
        [
          "confirmed",
          "completed",
          "cancelled",
          "no_show"
        ].includes(status)
      ) {

        query =
          query.eq(
            "status",
            status
          );
      }

      const {
        data,
        error
      } =
        await query
          .limit(500);

      if (error) {
        throw error;
      }

      res.json({
        bookings:
          data || []
      });

    } catch (error) {

      next(error);
    }
  }
);


// =====================================================
// ADMIN CREATE BOOKING
// =====================================================

app.post(
  "/api/admin/bookings",
  requireAdmin,
  async (
    req,
    res,
    next
  ) => {

    try {

      const customer_name =
        cleanName(
          req.body
            .customer_name
        );

      const customer_phone =
        normalizePhone(
          req.body
            .customer_phone
        );

      const service_id =
        cleanText(
          req.body
            .service_id,
          80
        );

      const booking_date =
        cleanText(
          req.body
            .booking_date,
          10
        );

      const booking_time =
        normalizeTime(
          req.body
            .booking_time
        );

      const notes =
        cleanText(
          req.body.notes,
          500
        );

      if (
        !customer_name ||

        !validPhone(
          customer_phone
        ) ||

        !safeId(
          service_id
        ) ||

        !validDate(
          booking_date
        ) ||

        !validTime(
          booking_time
        ) ||

        /[<>]/.test(
          notes
        )
      ) {

        return res
          .status(400)
          .json({
            message:
              "بيانات الموعد غير صحيحة."
          });
      }

      const service =
        await activeService(
          service_id
        );

      if (!service) {

        return res
          .status(400)
          .json({
            message:
              "الخدمة غير متاحة."
          });
      }

      const {
        slots
      } =
        await getAvailableSlots(
          booking_date
        );

      if (
        !slots.includes(
          booking_time
        )
      ) {

        return res
          .status(409)
          .json({
            message:
              "الوقت غير متاح."
          });
      }

      const {
        data,
        error
      } =
        await db()
          .from(
            "bookings"
          )

          .insert({
            customer_name,
            customer_phone,
            service_id,
            booking_date,
            booking_time,
            notes,
            status:
              "confirmed",
            source:
              "admin"
          })

          .select()

          .single();

      if (error) {

        if (
          error.code ===
          "23505"
        ) {

          return res
            .status(409)
            .json({
              message:
                "هذا الوقت محجوز بالفعل."
            });
        }

        throw error;
      }

      await audit(
        "BOOKING_CREATED",
        req,
        "booking",
        data.id
      );

      res
        .status(201)
        .json({
          booking:
            data
        });

    } catch (error) {

      next(error);
    }
  }
);


// =====================================================
// ADMIN UPDATE BOOKING
// =====================================================

app.patch(
  "/api/admin/bookings/:id",
  requireAdmin,
  async (
    req,
    res,
    next
  ) => {

    try {

      const id =
        cleanText(
          req.params.id,
          80
        );

      if (
        !safeId(id)
      ) {

        return res
          .status(400)
          .json({
            message:
              "معرّف الحجز غير صحيح."
          });
      }

      const row = {};

      if (
        req.body
          .customer_name != null
      ) {

        const value =
          cleanName(
            req.body
              .customer_name
          );

        if (!value) {

          return res
            .status(400)
            .json({
              message:
                "اسم العميل غير صحيح."
            });
        }

        row.customer_name =
          value;
      }

      if (
        req.body
          .customer_phone != null
      ) {

        const value =
          normalizePhone(
            req.body
              .customer_phone
          );

        if (
          !validPhone(value)
        ) {

          return res
            .status(400)
            .json({
              message:
                "رقم الهاتف غير صحيح."
            });
        }

        row.customer_phone =
          value;
      }

      if (
        req.body
          .service_id != null
      ) {

        const value =
          cleanText(
            req.body
              .service_id,
            80
          );

        const service =
          safeId(value)
            ? await activeService(
                value
              )
            : null;

        if (
          !service
        ) {

          return res
            .status(400)
            .json({
              message:
                "الخدمة غير متاحة."
            });
        }

        row.service_id =
          value;
      }

      if (
        req.body.notes != null
      ) {

        const value =
          cleanText(
            req.body.notes,
            500
          );

        if (
          /[<>]/.test(value)
        ) {

          return res
            .status(400)
            .json({
              message:
                "الملاحظات تحتوي رموزًا غير مسموحة."
            });
        }

        row.notes =
          value;
      }

      if (
        req.body.status != null
      ) {

        if (
          ![
            "confirmed",
            "completed",
            "cancelled",
            "no_show"
          ].includes(
            req.body.status
          )
        ) {

          return res
            .status(400)
            .json({
              message:
                "حالة الحجز غير صحيحة."
            });
        }

        row.status =
          req.body.status;

        if (
          req.body.status ===
          "cancelled"
        ) {

          row.cancelled_at =
            new Date()
              .toISOString();
        }
      }

      if (
        !Object.keys(row)
          .length
      ) {

        return res
          .status(400)
          .json({
            message:
              "لا توجد بيانات صالحة للتعديل."
          });
      }

      row.updated_at =
        new Date()
          .toISOString();

      const {
        data,
        error
      } =
        await db()
          .from(
            "bookings"
          )

          .update(row)

          .eq(
            "id",
            id
          )

          .select()

          .single();

      if (error) {
        throw error;
      }

      await audit(
        "BOOKING_UPDATED",
        req,
        "booking",
        id,
        {
          fields:
            Object.keys(row)
        }
      );

      res.json({
        booking:
          data
      });

    } catch (error) {

      next(error);
    }
  }
);


// =====================================================
// ADMIN DELETE BOOKING
// =====================================================

app.delete(
  "/api/admin/bookings/:id",
  requireAdmin,
  async (
    req,
    res,
    next
  ) => {

    try {

      const id =
        cleanText(
          req.params.id,
          80
        );

      if (
        !safeId(id)
      ) {

        return res
          .status(400)
          .json({
            message:
              "معرّف الحجز غير صحيح."
          });
      }

      const {
        error
      } =
        await db()
          .from(
            "bookings"
          )

          .delete()

          .eq(
            "id",
            id
          );

      if (error) {
        throw error;
      }

      await audit(
        "BOOKING_DELETED",
        req,
        "booking",
        id
      );

      res.json({
        ok:
          true
      });

    } catch (error) {

      next(error);
    }
  }
);


// =====================================================
// ADMIN SERVICES
// =====================================================

app.get(
  "/api/admin/services",
  requireAdmin,
  async (
    req,
    res,
    next
  ) => {

    try {

      const {
        data,
        error
      } =
        await db()
          .from(
            "services"
          )

          .select("*")

          .order(
            "sort_order"
          );

      if (error) {
        throw error;
      }

      res.json({
        services:
          data || []
      });

    } catch (error) {

      next(error);
    }
  }
);


// =====================================================
// CREATE SERVICE
// =====================================================

app.post(
  "/api/admin/services",
  requireAdmin,
  async (
    req,
    res,
    next
  ) => {

    try {

      const name_ar =
        cleanText(
          req.body.name_ar,
          100
        );

      const name_he =
        cleanText(
          req.body.name_he,
          100
        );

      const icon =
        cleanText(
          req.body.icon ||
          "✂",
          10
        );

      const price =
        safeNum(
          req.body.price,
          0,
          10000
        );

      const duration_minutes =
        safeInt(
          Number(
            req.body
              .duration_minutes ||
            30
          ),
          5,
          240
        );

      const sort_order =
        safeInt(
          Number(
            req.body
              .sort_order ||
            0
          ),
          -10000,
          10000
        );

      if (
        !name_ar ||

        !name_he ||

        /[<>]/.test(
          name_ar +
          name_he +
          icon
        ) ||

        price == null ||

        duration_minutes ==
          null ||

        sort_order ==
          null
      ) {

        return res
          .status(400)
          .json({
            message:
              "بيانات الخدمة غير صحيحة."
          });
      }

      if (
        req.body.active != null &&
        typeof req.body.active !==
          "boolean"
      ) {

        return res
          .status(400)
          .json({
            message:
              "حالة الخدمة غير صحيحة."
          });
      }

      const {
        data,
        error
      } =
        await db()
          .from(
            "services"
          )

          .insert({
            name_ar,
            name_he,
            price,
            duration_minutes,
            icon,
            sort_order,

            active:
              req.body.active !==
              false
          })

          .select()

          .single();

      if (error) {
        throw error;
      }

      await audit(
        "SERVICE_CREATED",
        req,
        "service",
        data.id
      );

      res
        .status(201)
        .json({
          service:
            data
        });

    } catch (error) {

      next(error);
    }
  }
);


// =====================================================
// UPDATE SERVICE
// =====================================================

app.patch(
  "/api/admin/services/:id",
  requireAdmin,
  async (
    req,
    res,
    next
  ) => {

    try {

      const id =
        cleanText(
          req.params.id,
          80
        );

      if (
        !safeId(id)
      ) {

        return res
          .status(400)
          .json({
            message:
              "معرّف الخدمة غير صحيح."
          });
      }

      const row = {};

      for (
        const key of [
          "name_ar",
          "name_he",
          "icon"
        ]
      ) {

        if (
          req.body[key] != null
        ) {

          const value =
            cleanText(
              req.body[key],
              key === "icon"
                ? 10
                : 100
            );

          if (
            !value ||
            /[<>]/.test(value)
          ) {

            return res
              .status(400)
              .json({
                message:
                  "بيانات الخدمة غير صحيحة."
              });
          }

          row[key] =
            value;
        }
      }

      if (
        req.body.price != null
      ) {

        const value =
          safeNum(
            req.body.price,
            0,
            10000
          );

        if (
          value == null
        ) {

          return res
            .status(400)
            .json({
              message:
                "السعر غير صحيح."
            });
        }

        row.price =
          value;
      }

      if (
        req.body
          .duration_minutes != null
      ) {

        const value =
          safeInt(
            Number(
              req.body
                .duration_minutes
            ),
            5,
            240
          );

        if (
          value == null
        ) {

          return res
            .status(400)
            .json({
              message:
                "مدة الخدمة غير صحيحة."
            });
        }

        row.duration_minutes =
          value;
      }

      if (
        req.body
          .sort_order != null
      ) {

        const value =
          safeInt(
            Number(
              req.body
                .sort_order
            ),
            -10000,
            10000
          );

        if (
          value == null
        ) {

          return res
            .status(400)
            .json({
              message:
                "الترتيب غير صحيح."
            });
        }

        row.sort_order =
          value;
      }

      if (
        req.body.active != null
      ) {

        if (
          typeof req.body.active !==
          "boolean"
        ) {

          return res
            .status(400)
            .json({
              message:
                "حالة الخدمة غير صحيحة."
            });
        }

        row.active =
          req.body.active;
      }

      if (
        !Object.keys(row)
          .length
      ) {

        return res
          .status(400)
          .json({
            message:
              "لا توجد بيانات صالحة للتعديل."
          });
      }

      row.updated_at =
        new Date()
          .toISOString();

      const {
        data,
        error
      } =
        await db()
          .from(
            "services"
          )

          .update(row)

          .eq(
            "id",
            id
          )

          .select()

          .single();

      if (error) {
        throw error;
      }

      await audit(
        "SERVICE_UPDATED",
        req,
        "service",
        id,
        {
          fields:
            Object.keys(row)
        }
      );

      res.json({
        service:
          data
      });

    } catch (error) {

      next(error);
    }
  }
);


// =====================================================
// DELETE SERVICE
// =====================================================

app.delete(
  "/api/admin/services/:id",
  requireAdmin,
  async (
    req,
    res,
    next
  ) => {

    try {

      const id =
        cleanText(
          req.params.id,
          80
        );

      if (
        !safeId(id)
      ) {

        return res
          .status(400)
          .json({
            message:
              "معرّف الخدمة غير صحيح."
          });
      }

      const {
        error
      } =
        await db()
          .from(
            "services"
          )

          .delete()

          .eq(
            "id",
            id
          );

      if (error) {

        if (
          error.code ===
          "23503"
        ) {

          return res
            .status(409)
            .json({
              message:
                "لا يمكن حذف خدمة لها حجوزات. قم بتعطيلها بدلًا من حذفها."
            });
        }

        throw error;
      }

      await audit(
        "SERVICE_DELETED",
        req,
        "service",
        id
      );

      res.json({
        ok:
          true
      });

    } catch (error) {

      next(error);
    }
  }
);


// =====================================================
// ADMIN WORKING DAYS
// =====================================================

app.get(
  "/api/admin/working-days",
  requireAdmin,
  async (
    req,
    res,
    next
  ) => {

    try {

      const {
        data,
        error
      } =
        await db()
          .from(
            "working_days"
          )

          .select("*")

          .order(
            "weekday"
          );

      if (error) {
        throw error;
      }

      res.json({
        days:
          data || []
      });

    } catch (error) {

      next(error);
    }
  }
);


app.patch(
  "/api/admin/working-days/:weekday",
  requireAdmin,
  async (
    req,
    res,
    next
  ) => {

    try {

      const weekday =
        Number(
          req.params.weekday
        );

      if (
        !Number.isInteger(
          weekday
        ) ||

        weekday < 0 ||

        weekday > 6
      ) {

        return res
          .status(400)
          .json({
            message:
              "يوم غير صحيح."
          });
      }

      const row = {};

      if (
        req.body.is_open != null
      ) {

        if (
          typeof req.body.is_open !==
          "boolean"
        ) {

          return res
            .status(400)
            .json({
              message:
                "حالة اليوم غير صحيحة."
            });
        }

        row.is_open =
          req.body.is_open;
      }

      if (
        req.body.open_time != null
      ) {

        const value =
          normalizeTime(
            req.body.open_time
          );

        if (
          !validTime(value)
        ) {

          return res
            .status(400)
            .json({
              message:
                "وقت الفتح غير صحيح."
            });
        }

        row.open_time =
          value;
      }

      if (
        req.body.close_time != null
      ) {

        const value =
          normalizeTime(
            req.body.close_time
          );

        if (
          !validTime(value)
        ) {

          return res
            .status(400)
            .json({
              message:
                "وقت الإغلاق غير صحيح."
            });
        }

        row.close_time =
          value;
      }

      if (
        req.body.slot_minutes != null
      ) {

        const value =
          safeInt(
            Number(
              req.body
                .slot_minutes
            ),
            15,
            120
          );

        if (
          value == null
        ) {

          return res
            .status(400)
            .json({
              message:
                "مدة الموعد غير صحيحة."
            });
        }

        row.slot_minutes =
          value;
      }

      if (
        !Object.keys(row)
          .length
      ) {

        return res
          .status(400)
          .json({
            message:
              "لا توجد بيانات صالحة للتعديل."
          });
      }

      const {
        data: current,
        error:
          currentError
      } =
        await db()
          .from(
            "working_days"
          )

          .select("*")

          .eq(
            "weekday",
            weekday
          )

          .single();

      if (
        currentError
      ) {

        throw currentError;
      }

      const open =
        row.open_time ??
        normalizeTime(
          current.open_time
        );

      const close =
        row.close_time ??
        normalizeTime(
          current.close_time
        );

      const isOpen =
        row.is_open ??
        current.is_open;

      if (
        isOpen &&

        (
          !validTime(open) ||

          !validTime(close) ||

          minutesOf(open) >=
            minutesOf(close)
        )
      ) {

        return res
          .status(400)
          .json({
            message:
              "وقت الفتح يجب أن يكون قبل وقت الإغلاق."
          });
      }

      const {
        data,
        error
      } =
        await db()
          .from(
            "working_days"
          )

          .update(row)

          .eq(
            "weekday",
            weekday
          )

          .select()

          .single();

      if (error) {
        throw error;
      }

      await audit(
        "WORKING_DAY_UPDATED",
        req,
        "working_day",
        String(weekday),
        {
          fields:
            Object.keys(row)
        }
      );

      res.json({
        day:
          data
      });

    } catch (error) {

      next(error);
    }
  }
);


// =====================================================
// ADMIN SETTINGS
// =====================================================

app.get(
  "/api/admin/settings",
  requireAdmin,
  async (
    req,
    res,
    next
  ) => {

    try {

      const {
        data,
        error
      } =
        await db()
          .from(
            "site_settings"
          )

          .select("*")

          .eq(
            "id",
            1
          )

          .single();

      if (error) {
        throw error;
      }

      res.json({
        settings:
          data
      });

    } catch (error) {

      next(error);
    }
  }
);


app.patch(
  "/api/admin/settings",
  requireAdmin,
  async (
    req,
    res,
    next
  ) => {

    try {

      const row = {};

      const textFields = [
        "shop_name_ar",
        "shop_name_he",
        "tagline_ar",
        "tagline_he",
        "hero_text_ar",
        "hero_text_he",
        "phone_display",
        "location_ar",
        "location_he",
        "maps_query"
      ];

      for (
        const key of textFields
      ) {

        if (
          req.body[key] != null
        ) {

          const value =
            cleanText(
              req.body[key],
              300
            );

          if (
            /[<>]/.test(value)
          ) {

            return res
              .status(400)
              .json({
                message:
                  `القيمة في ${key} تحتوي رموزًا غير مسموحة.`
              });
          }

          row[key] =
            value;
        }
      }

      if (
        req.body
          .whatsapp_number != null
      ) {

        const value =
          cleanText(
            req.body
              .whatsapp_number,
            40
          )

            .replace(
              /\D/g,
              ""
            )

            .slice(
              0,
              15
            );

        if (
          value &&

          !/^[0-9]{8,15}$/
            .test(value)
        ) {

          return res
            .status(400)
            .json({
              message:
                "رقم WhatsApp غير صحيح."
            });
        }

        row.whatsapp_number =
          value;
      }

      if (
        req.body
          .instagram_url != null
      ) {

        const value =
          httpsUrl(
            req.body
              .instagram_url,
            [
              "instagram.com"
            ]
          );

        if (
          value === null
        ) {

          return res
            .status(400)
            .json({
              message:
                "رابط Instagram يجب أن يكون HTTPS من instagram.com."
            });
        }

        row.instagram_url =
          value;
      }

      if (
        !Object.keys(row)
          .length
      ) {

        return res
          .status(400)
          .json({
            message:
              "لا توجد بيانات صالحة للتعديل."
          });
      }

      row.updated_at =
        new Date()
          .toISOString();

      const {
        data,
        error
      } =
        await db()
          .from(
            "site_settings"
          )

          .update(row)

          .eq(
            "id",
            1
          )

          .select()

          .single();

      if (error) {
        throw error;
      }

      await audit(
        "SITE_SETTINGS_UPDATED",
        req,
        "site_settings",
        "1",
        {
          fields:
            Object.keys(row)
        }
      );

      res.json({
        settings:
          data
      });

    } catch (error) {

      next(error);
    }
  }
);


// =====================================================
// ADMIN GALLERY
// =====================================================

app.get(
  "/api/admin/gallery",
  requireAdmin,
  async (
    req,
    res,
    next
  ) => {

    try {

      const {
        data,
        error
      } =
        await db()
          .from(
            "gallery"
          )

          .select("*")

          .order(
            "sort_order"
          );

      if (error) {
        throw error;
      }

      res.json({
        gallery:
          data || []
      });

    } catch (error) {

      next(error);
    }
  }
);


// =====================================================
// CREATE GALLERY ITEM
// =====================================================

app.post(
  "/api/admin/gallery",
  requireAdmin,
  async (
    req,
    res,
    next
  ) => {

    try {

      const image_url =
        galleryUrl(
          req.body
            .image_url
        );

      const category =
        cleanText(
          req.body
            .category,
          20
        );

      const title_ar =
        cleanText(
          req.body
            .title_ar,
          100
        );

      const title_he =
        cleanText(
          req.body
            .title_he,
          100
        );

      const sort_order =
        safeInt(
          Number(
            req.body
              .sort_order ||
            0
          ),
          -10000,
          10000
        );

      if (
        !image_url
      ) {

        return res
          .status(400)
          .json({
            message:
              "رابط الصورة يجب أن يكون HTTPS أو مسارًا محليًا صالحًا."
          });
      }

      if (
        ![
          "adult",
          "kids",
          "shop"
        ].includes(
          category
        )
      ) {

        return res
          .status(400)
          .json({
            message:
              "تصنيف الصورة غير صحيح."
          });
      }

      if (
        /[<>]/.test(
          title_ar +
          title_he
        ) ||

        sort_order == null
      ) {

        return res
          .status(400)
          .json({
            message:
              "بيانات الصورة غير صحيحة."
          });
      }

      if (
        req.body.active != null &&

        typeof req.body.active !==
          "boolean"
      ) {

        return res
          .status(400)
          .json({
            message:
              "حالة الصورة غير صحيحة."
          });
      }

      const {
        data,
        error
      } =
        await db()
          .from(
            "gallery"
          )

          .insert({
            image_url,
            category,
            title_ar,
            title_he,
            sort_order,

            active:
              req.body.active !==
              false
          })

          .select()

          .single();

      if (error) {
        throw error;
      }

      await audit(
        "GALLERY_ITEM_CREATED",
        req,
        "gallery",
        data.id
      );

      res
        .status(201)
        .json({
          item:
            data
        });

    } catch (error) {

      next(error);
    }
  }
);


// =====================================================
// UPDATE GALLERY ITEM
// =====================================================

app.patch(
  "/api/admin/gallery/:id",
  requireAdmin,
  async (
    req,
    res,
    next
  ) => {

    try {

      const id =
        cleanText(
          req.params.id,
          80
        );

      if (
        !safeId(id)
      ) {

        return res
          .status(400)
          .json({
            message:
              "معرّف الصورة غير صحيح."
          });
      }

      const row = {};

      if (
        req.body.image_url != null
      ) {

        const value =
          galleryUrl(
            req.body
              .image_url
          );

        if (!value) {

          return res
            .status(400)
            .json({
              message:
                "رابط الصورة غير صالح."
            });
        }

        row.image_url =
          value;
      }

      for (
        const key of [
          "title_ar",
          "title_he"
        ]
      ) {

        if (
          req.body[key] != null
        ) {

          const value =
            cleanText(
              req.body[key],
              100
            );

          if (
            /[<>]/.test(value)
          ) {

            return res
              .status(400)
              .json({
                message:
                  "عنوان الصورة غير صحيح."
              });
          }

          row[key] =
            value;
        }
      }

      if (
        req.body.category != null
      ) {

        if (
          ![
            "adult",
            "kids",
            "shop"
          ].includes(
            req.body.category
          )
        ) {

          return res
            .status(400)
            .json({
              message:
                "تصنيف الصورة غير صحيح."
            });
        }

        row.category =
          req.body.category;
      }

      if (
        req.body.sort_order != null
      ) {

        const value =
          safeInt(
            Number(
              req.body
                .sort_order
            ),
            -10000,
            10000
          );

        if (
          value == null
        ) {

          return res
            .status(400)
            .json({
              message:
                "ترتيب الصورة غير صحيح."
            });
        }

        row.sort_order =
          value;
      }

      if (
        req.body.active != null
      ) {

        if (
          typeof req.body.active !==
          "boolean"
        ) {

          return res
            .status(400)
            .json({
              message:
                "حالة الصورة غير صحيحة."
            });
        }

        row.active =
          req.body.active;
      }

      if (
        !Object.keys(row)
          .length
      ) {

        return res
          .status(400)
          .json({
            message:
              "لا توجد بيانات صالحة للتعديل."
          });
      }

      const {
        data,
        error
      } =
        await db()
          .from(
            "gallery"
          )

          .update(row)

          .eq(
            "id",
            id
          )

          .select()

          .single();

      if (error) {
        throw error;
      }

      await audit(
        "GALLERY_ITEM_UPDATED",
        req,
        "gallery",
        id,
        {
          fields:
            Object.keys(row)
        }
      );

      res.json({
        item:
          data
      });

    } catch (error) {

      next(error);
    }
  }
);


// =====================================================
// DELETE GALLERY ITEM
// =====================================================

app.delete(
  "/api/admin/gallery/:id",
  requireAdmin,
  async (
    req,
    res,
    next
  ) => {

    try {

      const id =
        cleanText(
          req.params.id,
          80
        );

      if (
        !safeId(id)
      ) {

        return res
          .status(400)
          .json({
            message:
              "معرّف الصورة غير صحيح."
          });
      }

      const {
        error
      } =
        await db()
          .from(
            "gallery"
          )

          .delete()

          .eq(
            "id",
            id
          );

      if (error) {
        throw error;
      }

      await audit(
        "GALLERY_ITEM_DELETED",
        req,
        "gallery",
        id
      );

      res.json({
        ok:
          true
      });

    } catch (error) {

      next(error);
    }
  }
);


// =====================================================
// SECURE GALLERY IMAGE UPLOAD
// =====================================================

app.post(
  "/api/admin/gallery-upload",

  requireAdmin,

  upload.single("image"),

  async (
    req,
    res,
    next
  ) => {

    try {

      if (
        !req.file
      ) {

        return res
          .status(400)
          .json({
            message:
              "اختر صورة."
          });
      }

      let metadata;

      try {

        metadata =
          await sharp(
            req.file.buffer,
            {
              limitInputPixels:
                25_000_000,

              failOn:
                "warning"
            }
          )
            .metadata();

      } catch {

        return res
          .status(400)
          .json({
            message:
              "الملف ليس صورة صالحة."
          });
      }

      if (
        ![
          "jpeg",
          "png",
          "webp"
        ].includes(
          metadata.format
        )
      ) {

        return res
          .status(400)
          .json({
            message:
              "نوع الصورة غير مدعوم."
          });
      }

      let processedImage;

      try {

        processedImage =
          await sharp(
            req.file.buffer,
            {
              limitInputPixels:
                25_000_000,

              failOn:
                "warning"
            }
          )

            .rotate()

            .resize({
              width:
                2000,

              height:
                2000,

              fit:
                "inside",

              withoutEnlargement:
                true
            })

            .webp({
              quality:
                85,

              effort:
                4
            })

            .toBuffer();

      } catch {

        return res
          .status(400)
          .json({
            message:
              "تعذر معالجة الصورة."
          });
      }

      if (
        processedImage.length >
        5 *
        1024 *
        1024
      ) {

        return res
          .status(400)
          .json({
            message:
              "الصورة كبيرة جدًا بعد المعالجة."
          });
      }

      const filename =
        `${
          crypto.randomUUID()
        }.webp`;

      const {
        error
      } =
        await db()
          .storage

          .from(
            "gallery"
          )

          .upload(
            filename,
            processedImage,
            {
              contentType:
                "image/webp",

              cacheControl:
                "31536000",

              upsert:
                false
            }
          );

      if (error) {
        throw error;
      }

      const {
        data
      } =
        db()
          .storage

          .from(
            "gallery"
          )

          .getPublicUrl(
            filename
          );

      await audit(
        "GALLERY_IMAGE_UPLOADED",
        req,
        "gallery_storage",
        filename
      );

      res
        .status(201)
        .json({
          url:
            data.publicUrl
        });

    } catch (error) {

      next(error);
    }
  }
);


// =====================================================
// FRIENDLY ROUTES
// =====================================================

app.get(
  "/admin",
  (
    req,
    res
  ) => {

    res.sendFile(
      path.join(
        __dirname,
        "public",
        "admin",
        "index.html"
      )
    );
  }
);


app.get(
  "/",
  (
    req,
    res
  ) => {

    res.sendFile(
      path.join(
        __dirname,
        "public",
        "index.html"
      )
    );
  }
);


// =====================================================
// UNKNOWN API ROUTES
// =====================================================

app.use(
  "/api",
  (
    req,
    res
  ) => {

    res
      .status(404)
      .json({
        message:
          "المسار غير موجود."
      });
  }
);


// =====================================================
// GLOBAL ERROR HANDLER
// =====================================================

app.use(
  (
    err,
    req,
    res,
    next
  ) => {

    if (
      res.headersSent
    ) {

      return next(err);
    }

    let status =
      Number(
        err.status ||
        err.statusCode ||
        500
      );

    let message =
      "حدث خطأ في الخادم.";

    if (
      err instanceof
      multer.MulterError
    ) {

      status =
        400;

      message =
        err.code ===
        "LIMIT_FILE_SIZE"
          ? "حجم الصورة يتجاوز 5MB."
          : "ملف الرفع غير صالح.";

    } else if (
      err?.type ===
      "entity.parse.failed"
    ) {

      status =
        400;

      message =
        "JSON غير صالح.";

    } else if (
      err?.type ===
      "entity.too.large"
    ) {

      status =
        413;

      message =
        "حجم الطلب أكبر من المسموح.";

    } else if (
      status >= 400 &&
      status < 500 &&
      err.message
    ) {

      message =
        cleanText(
          err.message,
          300
        );
    }

    const log = {
      requestId:
        req.requestId,

      method:
        req.method,

      path:
        req.path,

      status,

      code:
        err?.code ||
        null,

      message:
        err?.message ||
        "unknown"
    };

    if (PROD) {

      console.error(
        "Request failed",
        log
      );

    } else {

      console.error(
        "Request failed",
        log,
        err?.stack || ""
      );
    }

    res
      .status(status)
      .json({

        message,

        requestId:
          req.requestId,

        ...(
          PROD
            ? {}
            : {
                detail:
                  cleanText(
                    err?.message ||
                    "",
                    500
                  )
              }
        )
      });
  }
);


// =====================================================
// EXPORT FOR VERCEL
// =====================================================

module.exports =
  app;


// =====================================================
// LOCAL SERVER
// =====================================================

if (
  require.main ===
  module
) {

  const port =
    Number(
      process.env.PORT
    ) || 3000;

  app.listen(
    port,
    () => {

      console.log(
        `Yaseen Barbershop: http://localhost:${port}`
      );
    }
  );
}