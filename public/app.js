"use strict";


// =====================================================
// STATE
// =====================================================

const state = {
  lang: "ar",
  config: null,
  galleryFilter: "all"
};


// =====================================================
// DOM HELPERS
// =====================================================

const $ = (
  selector,
  root = document
) =>
  root.querySelector(
    selector
  );


const $$ = (
  selector,
  root = document
) =>
  [
    ...root.querySelectorAll(
      selector
    )
  ];


// =====================================================
// SECURITY HELPERS
// =====================================================

function esc(value) {
  return String(
    value ?? ""
  ).replace(
    /[&<>"']/g,
    char =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
      })[char]
  );
}


function safeId(value) {
  const text =
    String(
      value ?? ""
    );

  return /^[A-Za-z0-9_-]{1,80}$/
    .test(text)
    ? text
    : "";
}


function safeNumber(
  value,
  fallback = 0
) {
  const number =
    Number(value);

  return Number.isFinite(
    number
  )
    ? number
    : fallback;
}


function validDate(value) {
  const text =
    String(
      value ?? ""
    );

  if (
    !/^\d{4}-\d{2}-\d{2}$/
      .test(text)
  ) {
    return false;
  }

  const [
    year,
    month,
    day
  ] =
    text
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
    date.getUTCFullYear() ===
      year &&

    date.getUTCMonth() ===
      month - 1 &&

    date.getUTCDate() ===
      day
  );
}


function validTime(value) {
  const text =
    String(
      value ?? ""
    );

  if (
    !/^\d{2}:\d{2}$/
      .test(text)
  ) {
    return false;
  }

  const [
    hour,
    minute
  ] =
    text
      .split(":")
      .map(Number);

  return (
    hour >= 0 &&
    hour <= 23 &&
    minute >= 0 &&
    minute <= 59
  );
}


function normalizePhone(value) {
  const text =
    String(
      value ?? ""
    )
      .trim();

  const hasPlus =
    text.startsWith("+");

  const digits =
    text.replace(
      /\D/g,
      ""
    );

  return `${
    hasPlus ? "+" : ""
  }${digits}`.slice(
    0,
    16
  );
}


function validPhone(value) {
  return /^\+?[0-9]{8,15}$/
    .test(
      normalizePhone(
        value
      )
    );
}


// =====================================================
// SAFE URL HELPERS
// =====================================================

function safeHttpsUrl(
  value,
  allowedHosts = []
) {
  const text =
    String(
      value ?? ""
    )
      .trim();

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
      return "";
    }

    if (
      allowedHosts.length
    ) {
      const hostname =
        url.hostname
          .toLowerCase();

      const allowed =
        allowedHosts.some(
          host =>
            hostname === host ||
            hostname.endsWith(
              `.${host}`
            )
        );

      if (!allowed) {
        return "";
      }
    }

    return url.href;

  } catch {
    return "";
  }
}


function safeImageUrl(value) {
  const text =
    String(
      value ?? ""
    )
      .trim();

  if (
    /^\/assets\/[A-Za-z0-9/_\-.%]+$/
      .test(text)
  ) {
    return text;
  }

  return safeHttpsUrl(
    text
  );
}


function waLink(
  number,
  text = ""
) {
  const digits =
    String(
      number ?? ""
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
    !/^[0-9]{8,15}$/
      .test(digits)
  ) {
    return "";
  }

  const url =
    new URL(
      `https://wa.me/${digits}`
    );

  if (text) {
    url.searchParams.set(
      "text",
      String(text)
        .slice(
          0,
          2000
        )
    );
  }

  return url.href;
}


function instagramUrl(value) {
  return safeHttpsUrl(
    value,
    [
      "instagram.com"
    ]
  );
}


// =====================================================
// API HELPER
// =====================================================

async function api(
  url,
  options = {}
) {
  const controller =
    new AbortController();

  const timeout =
    window.setTimeout(
      () =>
        controller.abort(),
      15000
    );

  try {
    const headers =
      new Headers(
        options.headers ||
        {}
      );

    const hasBody =
      options.body !==
        undefined &&
      options.body !==
        null;

    if (
      hasBody &&
      !(options.body instanceof FormData) &&
      !headers.has(
        "Content-Type"
      )
    ) {
      headers.set(
        "Content-Type",
        "application/json"
      );
    }

    headers.set(
      "Accept",
      "application/json"
    );

    const response =
      await fetch(
        url,
        {
          ...options,
          headers,
          credentials:
            "same-origin",
          signal:
            controller.signal
        }
      );

    let data = {};

    const contentType =
      response.headers.get(
        "content-type"
      ) || "";

    if (
      contentType.includes(
        "application/json"
      )
    ) {
      try {
        data =
          await response.json();
      } catch {
        data = {};
      }
    }

    if (!response.ok) {
      throw new Error(
        data.message ||
        `حدث خطأ (${response.status})`
      );
    }

    return data;

  } catch (error) {
    if (
      error?.name ===
      "AbortError"
    ) {
      throw new Error(
        state.lang === "ar"
          ? "انتهت مهلة الاتصال بالخادم."
          : "תם הזמן לחיבור לשרת."
      );
    }

    throw error;

  } finally {
    window.clearTimeout(
      timeout
    );
  }
}


// =====================================================
// LANGUAGE
// =====================================================

function translateElement(
  element
) {
  return state.lang ===
    "ar"
    ? element.dataset.ar
    : element.dataset.he;
}


function setLanguage(lang) {
  if (
    ![
      "ar",
      "he"
    ].includes(lang)
  ) {
    return;
  }

  state.lang =
    lang;

  document.documentElement.lang =
    lang;

  document.documentElement.dir =
    "rtl";

  document.body
    .classList
    .toggle(
      "he",
      lang === "he"
    );

  $$(
    "[data-ar][data-he]"
  ).forEach(
    element => {
      element.textContent =
        translateElement(
          element
        );
    }
  );

  $$(
    "[data-placeholder-ar][data-placeholder-he]"
  ).forEach(
    element => {
      element.placeholder =
        lang === "ar"
          ? element.dataset
              .placeholderAr
          : element.dataset
              .placeholderHe;
    }
  );

  $$(
    ".lang-switch button"
  ).forEach(
    button => {
      button.classList.toggle(
        "active",
        button.dataset.lang ===
          lang
      );
    }
  );

  renderDynamic();
}


// =====================================================
// ISRAEL DATE
// =====================================================

function localToday() {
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
          "2-digit"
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

  return `${obj.year}-${obj.month}-${obj.day}`;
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
    .slice(
      0,
      10
    );
}


// =====================================================
// CONFIG
// =====================================================

async function loadConfig() {
  const data =
    await api(
      "/api/public/config"
    );

  if (
    !data ||
    typeof data !==
      "object"
  ) {
    throw new Error(
      "Invalid config"
    );
  }

  state.config =
    data;

  renderDynamic();
}


// =====================================================
// RENDER CONFIG
// =====================================================

function renderDynamic() {
  if (
    !state.config
  ) {
    return;
  }

  const settings =
    state.config.settings ||
    {};

  const services =
    Array.isArray(
      state.config.services
    )
      ? state.config.services
      : [];

  const workingDays =
    Array.isArray(
      state.config.workingDays
    )
      ? state.config.workingDays
      : [];

  const gallery =
    Array.isArray(
      state.config.gallery
    )
      ? state.config.gallery
      : [];


  // ---------------------------------------------
  // TEXT
  // ---------------------------------------------

  const shopName =
    $("#shopName");

  if (shopName) {
    shopName.textContent =
      state.lang === "ar"
        ? settings.shop_name_ar ||
          ""
        : settings.shop_name_he ||
          "";
  }


  const tagline =
    $("#tagline");

  if (tagline) {
    tagline.textContent =
      state.lang === "ar"
        ? settings.tagline_ar ||
          ""
        : settings.tagline_he ||
          "";
  }


  const heroText =
    $("#heroText");

  if (heroText) {
    heroText.textContent =
      state.lang === "ar"
        ? settings.hero_text_ar ||
          ""
        : settings.hero_text_he ||
          "";
  }


  const locationText =
    $("#locationText");

  if (locationText) {
    locationText.textContent =
      state.lang === "ar"
        ? settings.location_ar ||
          ""
        : settings.location_he ||
          "";
  }


  const phoneDisplay =
    $("#phoneDisplay");

  if (phoneDisplay) {
    phoneDisplay.textContent =
      String(
        settings.phone_display ||
        ""
      );
  }


  // ---------------------------------------------
  // WHATSAPP
  // ---------------------------------------------

  const whatsapp =
    waLink(
      settings.whatsapp_number
    );

  for (
    const selector of [
      "#whatsappInfo",
      "#footerWhatsapp"
    ]
  ) {
    const link =
      $(selector);

    if (!link) {
      continue;
    }

    if (whatsapp) {
      link.href =
        whatsapp;

      link.removeAttribute(
        "aria-disabled"
      );

    } else {
      link.removeAttribute(
        "href"
      );

      link.setAttribute(
        "aria-disabled",
        "true"
      );
    }
  }


  // ---------------------------------------------
  // INSTAGRAM
  // ---------------------------------------------

  const instagram =
    instagramUrl(
      settings.instagram_url
    );

  for (
    const selector of [
      "#instagramTop",
      "#footerInstagram"
    ]
  ) {
    const link =
      $(selector);

    if (!link) {
      continue;
    }

    if (instagram) {
      link.href =
        instagram;

      link.rel =
        "noopener noreferrer";

    } else {
      link.removeAttribute(
        "href"
      );
    }
  }


  // ---------------------------------------------
  // GOOGLE MAPS
  // ---------------------------------------------

  const mapsQuery =
    String(
      settings.maps_query ||
      ""
    )
      .trim()
      .slice(
        0,
        300
      );

  const mapFrame =
    $("#mapFrame");

  const mapsLink =
    $("#mapsLink");

  if (mapsQuery) {
    const encoded =
      encodeURIComponent(
        mapsQuery
      );

    if (mapFrame) {
      mapFrame.src =
        `https://www.google.com/maps?q=${encoded}&output=embed`;
    }

    if (mapsLink) {
      mapsLink.href =
        `https://www.google.com/maps/search/?api=1&query=${encoded}`;

      mapsLink.rel =
        "noopener noreferrer";
    }

  } else {
    if (mapFrame) {
      mapFrame.removeAttribute(
        "src"
      );
    }

    if (mapsLink) {
      mapsLink.removeAttribute(
        "href"
      );
    }
  }


  // ---------------------------------------------
  // WORKING HOURS
  // ---------------------------------------------

  const openDays =
    workingDays.filter(
      day =>
        day &&
        day.is_open
    );

  const hoursSummary =
    $("#hoursSummary");

  if (hoursSummary) {
    if (
      openDays.length
    ) {
      const times =
        [
          ...new Set(
            openDays
              .map(day => {
                const open =
                  String(
                    day.open_time ||
                    ""
                  )
                    .slice(
                      0,
                      5
                    );

                const close =
                  String(
                    day.close_time ||
                    ""
                  )
                    .slice(
                      0,
                      5
                    );

                if (
                  !validTime(open) ||
                  !validTime(close)
                ) {
                  return "";
                }

                return `${open} - ${close}`;
              })
              .filter(Boolean)
          )
        ];

      hoursSummary.textContent =
        times.join(
          " / "
        );

    } else {
      hoursSummary.textContent =
        state.lang === "ar"
          ? "مغلق حاليًا"
          : "סגור כרגע";
    }
  }


  // ---------------------------------------------
  // SERVICES
  // ---------------------------------------------

  renderServices(
    services
  );

  renderServiceSelect(
    services
  );

  renderGallery(
    gallery
  );
}


// =====================================================
// SERVICES
// =====================================================

function renderServices(
  services
) {
  const grid =
    $("#servicesGrid");

  if (!grid) {
    return;
  }

  if (
    !services.length
  ) {
    grid.textContent =
      state.lang === "ar"
        ? "لا توجد خدمات متاحة."
        : "אין שירותים זמינים.";

    return;
  }

  grid.innerHTML =
    services
      .map(
        service => {
          const name =
            state.lang === "ar"
              ? service.name_ar
              : service.name_he;

          const price =
            safeNumber(
              service.price
            );

          const icon =
            String(
              service.icon ||
              "✂"
            )
              .slice(
                0,
                10
              );

          return `
            <article
              class="service-card">

              <div>
                <h3>
                  ${esc(name)}
                </h3>

                <strong>
                  ${esc(
                    price.toFixed(0)
                  )}
                  ₪
                </strong>
              </div>

              <div
                class="service-icon">
                ${esc(icon)}
              </div>

            </article>
          `;
        }
      )
      .join("");
}


// =====================================================
// SERVICE SELECT
// =====================================================

function renderServiceSelect(
  services
) {
  const select =
    $("#bookingService");

  if (!select) {
    return;
  }

  const current =
    safeId(
      select.value
    );

  const options =
    services
      .map(
        service => {
          const id =
            safeId(
              service.id
            );

          if (!id) {
            return "";
          }

          const name =
            state.lang === "ar"
              ? service.name_ar
              : service.name_he;

          const price =
            safeNumber(
              service.price
            );

          return `
            <option
              value="${esc(id)}">
              ${esc(name)}
              —
              ${esc(
                price.toFixed(0)
              )}
              ₪
            </option>
          `;
        }
      )
      .join("");

  select.innerHTML =
    `
      <option value="">
        ${
          state.lang === "ar"
            ? "اختر الخدمة"
            : "בחר שירות"
        }
      </option>
    ` +
    options;

  if (
    current &&
    [
      ...select.options
    ].some(
      option =>
        option.value ===
        current
    )
  ) {
    select.value =
      current;
  }
}


// =====================================================
// GALLERY
// =====================================================

function renderGallery(
  items
) {
  const grid =
    $("#galleryGrid");

  if (!grid) {
    return;
  }

  const filtered =
    state.galleryFilter ===
      "all"
      ? items
      : items.filter(
          item =>
            item.category ===
            state.galleryFilter
        );

  if (
    !filtered.length
  ) {
    grid.textContent =
      state.lang === "ar"
        ? "لا توجد صور في هذا القسم."
        : "אין תמונות בקטגוריה זו.";

    return;
  }

  grid.innerHTML =
    filtered
      .map(
        item => {
          const image =
            safeImageUrl(
              item.image_url
            );

          if (!image) {
            return "";
          }

          const title =
            state.lang === "ar"
              ? item.title_ar
              : item.title_he;

          return `
            <figure
              class="gallery-item">

              <img
                src="${esc(image)}"
                alt="${esc(
                  title ||
                  "Yaseen Barbershop"
                )}"
                loading="lazy"
                decoding="async">

              <span>
                ${esc(
                  title ||
                  ""
                )}
              </span>

            </figure>
          `;
        }
      )
      .join("");
}


// =====================================================
// SLOTS
// =====================================================

async function loadSlots() {
  const dateInput =
    $("#bookingDate");

  const timeSelect =
    $("#bookingTime");

  if (
    !dateInput ||
    !timeSelect
  ) {
    return;
  }

  const date =
    dateInput.value;

  timeSelect.disabled =
    true;

  timeSelect.innerHTML =
    `
      <option value="">
        ${
          state.lang === "ar"
            ? "جاري تحميل الأوقات..."
            : "טוען שעות..."
        }
      </option>
    `;

  if (
    !validDate(date)
  ) {
    timeSelect.innerHTML =
      `
        <option value="">
          ${
            state.lang === "ar"
              ? "اختر تاريخًا صحيحًا"
              : "בחר תאריך תקין"
          }
        </option>
      `;

    return;
  }

  try {
    const data =
      await api(
        `/api/public/slots?date=${encodeURIComponent(date)}`
      );

    const slots =
      Array.isArray(
        data.slots
      )
        ? data.slots.filter(
            validTime
          )
        : [];

    if (
      !data.isOpen ||
      !slots.length
    ) {
      timeSelect.innerHTML =
        `
          <option value="">
            ${
              state.lang === "ar"
                ? "لا توجد مواعيد متاحة"
                : "אין תורים פנויים"
            }
          </option>
        `;

      return;
    }

    timeSelect.innerHTML =
      `
        <option value="">
          ${
            state.lang === "ar"
              ? "اختر الوقت"
              : "בחר שעה"
          }
        </option>
      ` +
      slots
        .map(
          time =>
            `
              <option
                value="${esc(time)}">
                ${esc(time)}
              </option>
            `
        )
        .join("");

    timeSelect.disabled =
      false;

  } catch {
    timeSelect.innerHTML =
      `
        <option value="">
          ${
            state.lang === "ar"
              ? "تعذر تحميل المواعيد"
              : "לא ניתן לטעון תורים"
          }
        </option>
      `;
  }
}


// =====================================================
// TURNSTILE TOKEN
// =====================================================

function getTurnstileToken() {
  const field =
    document.querySelector(
      '[name="cf-turnstile-response"]'
    );

  return field
    ? String(
        field.value ||
        ""
      )
    : "";
}


function resetTurnstile() {
  if (
    window.turnstile &&
    typeof window.turnstile
      .reset ===
      "function"
  ) {
    try {
      window.turnstile.reset();
    } catch {
      // ignore
    }
  }
}


// =====================================================
// BOOKING
// =====================================================

$("#bookingForm")
  ?.addEventListener(
    "submit",
    async event => {
      event.preventDefault();

      const form =
        event.currentTarget;

      const message =
        $("#bookingMessage");

      const submitButton =
        form.querySelector(
          'button[type="submit"]'
        );

      if (message) {
        message.className =
          "form-message";

        message.textContent =
          "";
      }

      const customerName =
        String(
          $("#customerName")
            ?.value ||
          ""
        )
          .trim()
          .slice(
            0,
            80
          );

      const customerPhone =
        normalizePhone(
          $("#customerPhone")
            ?.value ||
          ""
        );

      const serviceId =
        safeId(
          $("#bookingService")
            ?.value ||
          ""
        );

      const bookingDate =
        String(
          $("#bookingDate")
            ?.value ||
          ""
        );

      const bookingTime =
        String(
          $("#bookingTime")
            ?.value ||
          ""
        );

      if (
        customerName.length < 2
      ) {
        showBookingError(
          state.lang === "ar"
            ? "اكتب اسمًا صحيحًا."
            : "יש להזין שם תקין."
        );

        return;
      }

      if (
        !validPhone(
          customerPhone
        )
      ) {
        showBookingError(
          state.lang === "ar"
            ? "رقم الهاتف غير صحيح."
            : "מספר הטלפון אינו תקין."
        );

        return;
      }

      if (!serviceId) {
        showBookingError(
          state.lang === "ar"
            ? "اختر الخدمة."
            : "בחר שירות."
        );

        return;
      }

      if (
        !validDate(
          bookingDate
        )
      ) {
        showBookingError(
          state.lang === "ar"
            ? "اختر تاريخًا صحيحًا."
            : "בחר תאריך תקין."
        );

        return;
      }

      if (
        !validTime(
          bookingTime
        )
      ) {
        showBookingError(
          state.lang === "ar"
            ? "اختر وقتًا صحيحًا."
            : "בחר שעה תקינה."
        );

        return;
      }

      const body = {
        customer_name:
          customerName,

        customer_phone:
          customerPhone,

        service_id:
          serviceId,

        booking_date:
          bookingDate,

        booking_time:
          bookingTime
      };

      const turnstileToken =
        getTurnstileToken();

      if (
        turnstileToken
      ) {
        body.turnstileToken =
          turnstileToken;
      }

      if (submitButton) {
        submitButton.disabled =
          true;
      }

      try {
        const data =
          await api(
            "/api/public/book",
            {
              method: "POST",

              body:
                JSON.stringify(
                  body
                )
            }
          );

        if (
          !data?.ok
        ) {
          throw new Error(
            state.lang === "ar"
              ? "تعذر إكمال الحجز."
              : "לא ניתן להשלים את ההזמנה."
          );
        }

        if (message) {
          message.className =
            "form-message success";

          message.textContent =
            state.lang === "ar"
              ? "تم حجز الموعد بنجاح. سيتم فتح واتساب."
              : "התור נקבע בהצלחה. וואטסאפ ייפתח.";
        }

        const service =
          state.config
            ?.services
            ?.find(
              item =>
                String(
                  item.id
                ) ===
                serviceId
            );

        const serviceName =
          service
            ? (
                state.lang ===
                  "ar"
                  ? service.name_ar
                  : service.name_he
              )
            : "";

        const whatsappText =
          state.lang === "ar"
            ? [
                "مرحبًا ياسين، تم حجز موعد جديد عبر الموقع:",
                `الاسم: ${customerName}`,
                `الهاتف: ${customerPhone}`,
                `الخدمة: ${serviceName}`,
                `التاريخ: ${bookingDate}`,
                `الوقت: ${bookingTime}`
              ].join("\n")
            : [
                "שלום יאסין, נקבע תור חדש באתר:",
                `שם: ${customerName}`,
                `טלפון: ${customerPhone}`,
                `שירות: ${serviceName}`,
                `תאריך: ${bookingDate}`,
                `שעה: ${bookingTime}`
              ].join("\n");

        const whatsapp =
          waLink(
            state.config
              ?.settings
              ?.whatsapp_number,
            whatsappText
          );

        await loadSlots();

        resetTurnstile();

        if (whatsapp) {
          const newWindow =
            window.open(
              whatsapp,
              "_blank",
              "noopener,noreferrer"
            );

          if (newWindow) {
            newWindow.opener =
              null;
          }
        }

      } catch (error) {
        showBookingError(
          error.message
        );

        resetTurnstile();

      } finally {
        if (submitButton) {
          submitButton.disabled =
            false;
        }
      }
    }
  );


function showBookingError(
  text
) {
  const message =
    $("#bookingMessage");

  if (!message) {
    return;
  }

  message.className =
    "form-message error";

  message.textContent =
    String(
      text ?? ""
    );
}


// =====================================================
// BOOKING DATE LIMITS
// =====================================================

const bookingDateInput =
  $("#bookingDate");

if (bookingDateInput) {
  const today =
    localToday();

  bookingDateInput.min =
    today;

  bookingDateInput.max =
    addDays(
      today,
      60
    );

  bookingDateInput
    .addEventListener(
      "change",
      () => {
        loadSlots()
          .catch(
            () => {}
          );
      }
    );
}


// =====================================================
// LANGUAGE BUTTONS
// =====================================================

$$(
  ".lang-switch button"
).forEach(
  button => {
    button.addEventListener(
      "click",
      () => {
        setLanguage(
          button.dataset.lang
        );
      }
    );
  }
);


// =====================================================
// GALLERY FILTERS
// =====================================================

$$(
  ".gallery-filters button"
).forEach(
  button => {
    button.addEventListener(
      "click",
      () => {
        const filter =
          String(
            button.dataset.gallery ||
            ""
          );

        if (
          ![
            "all",
            "adult",
            "kids",
            "shop"
          ].includes(filter)
        ) {
          return;
        }

        state.galleryFilter =
          filter;

        $$(
          ".gallery-filters button"
        ).forEach(
          item => {
            item.classList.toggle(
              "active",
              item === button
            );
          }
        );

        renderDynamic();
      }
    );
  }
);


// =====================================================
// MOBILE MENU
// =====================================================

$("#menuButton")
  ?.addEventListener(
    "click",
    () => {
      $("#nav")
        ?.classList
        .toggle(
          "open"
        );
    }
  );


$("#nav")
  ?.addEventListener(
    "click",
    event => {
      if (
        event.target.closest(
          "a"
        )
      ) {
        $("#nav")
          ?.classList
          .remove(
            "open"
          );
      }
    }
  );


// =====================================================
// CURRENT YEAR
// =====================================================

const year =
  $("#year");

if (year) {
  year.textContent =
    String(
      new Date()
        .getFullYear()
    );
}


// =====================================================
// INITIAL LOAD
// =====================================================

loadConfig()
  .catch(
    () => {
      const servicesGrid =
        $("#servicesGrid");

      if (servicesGrid) {
        servicesGrid.textContent =
          state.lang === "ar"
            ? "تعذر تحميل بيانات الموقع حاليًا."
            : "לא ניתן לטעון את נתוני האתר כרגע.";
      }

      const bookingForm =
        $("#bookingForm");

      if (bookingForm) {
        $$(
          "input, select, button",
          bookingForm
        ).forEach(
          element => {
            element.disabled =
              true;
          }
        );
      }
    }
  );