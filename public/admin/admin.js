"use strict";

const $ = (selector, root = document) =>
  root.querySelector(selector);

const $$ = (selector, root = document) =>
  [...root.querySelectorAll(selector)];

const cache = {
  services: [],
  days: [],
  gallery: [],
  settings: null
};

const statusAr = {
  confirmed: "مؤكد",
  completed: "مكتمل",
  cancelled: "ملغى",
  no_show: "لم يحضر"
};

const titles = {
  dashboard: "الرئيسية",
  bookings: "الحجوزات",
  services: "الخدمات والأسعار",
  days: "أيام وساعات العمل",
  gallery: "معرض الصور",
  settings: "بيانات الموقع"
};


// =====================================================
// SECURITY HELPERS
// =====================================================

function esc(value) {
  return String(value ?? "")
    .replace(
      /[&<>"']/g,
      char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
      })[char]
    );
}


function safeId(value) {
  const id =
    String(value ?? "");

  return /^[A-Za-z0-9_-]{1,80}$/
    .test(id)
    ? id
    : "";
}


function safeWeekday(value) {
  const number =
    Number(value);

  return (
    Number.isInteger(number) &&
    number >= 0 &&
    number <= 6
  )
    ? number
    : null;
}


function safeNumber(
  value,
  fallback = 0
) {
  const number =
    Number(value);

  return Number.isFinite(number)
    ? number
    : fallback;
}


function safeTime(value) {
  const text =
    String(value ?? "")
      .slice(0, 5);

  return /^\d{2}:\d{2}$/
    .test(text)
    ? text
    : "";
}


function safeImageUrl(value) {
  const text =
    String(value ?? "")
      .trim();

  if (
    /^\/assets\/[A-Za-z0-9/_\-.%]+$/
      .test(text)
  ) {
    return text;
  }

  try {
    const url =
      new URL(
        text,
        window.location.origin
      );

    if (
      url.protocol !== "https:"
    ) {
      return "";
    }

    return url.href;

  } catch {
    return "";
  }
}


function toast(message) {
  const element =
    $("#toast");

  if (!element) {
    return;
  }

  element.textContent =
    String(message ?? "");

  element.classList.add(
    "show"
  );

  window.setTimeout(
    () => {
      element.classList.remove(
        "show"
      );
    },
    2500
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
      () => controller.abort(),
      15000
    );

  try {
    const headers =
      new Headers(
        options.headers || {}
      );

    const hasBody =
      options.body !== undefined &&
      options.body !== null;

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
          credentials: "same-origin",
          signal: controller.signal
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

    if (
      response.status === 401
    ) {
      showLogin();

      throw new Error(
        data.message ||
        "يجب تسجيل الدخول."
      );
    }

    if (!response.ok) {
      throw new Error(
        data.message ||
        `حدث خطأ (${response.status}).`
      );
    }

    return data;

  } catch (error) {
    if (
      error?.name ===
      "AbortError"
    ) {
      throw new Error(
        "انتهت مهلة الاتصال بالخادم."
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
// LOGIN / APP VISIBILITY
// =====================================================

function showLogin() {
  $("#loginScreen")
    ?.classList
    .remove("hidden");

  $("#adminApp")
    ?.classList
    .add("hidden");

  const password =
    $("#loginPassword");

  if (password) {
    password.value = "";
  }
}


function showApp() {
  $("#loginScreen")
    ?.classList
    .add("hidden");

  $("#adminApp")
    ?.classList
    .remove("hidden");
}


// =====================================================
// LOGIN
// =====================================================

$("#loginForm")
  ?.addEventListener(
    "submit",
    async event => {
      event.preventDefault();

      const message =
        $("#loginMsg");

      if (message) {
        message.textContent =
          "";
      }

      const email =
        $("#loginEmail")
          ?.value
          .trim() || "";

      const password =
        $("#loginPassword")
          ?.value || "";

      if (
        !email ||
        !password
      ) {
        if (message) {
          message.textContent =
            "أدخل البريد وكلمة المرور.";
        }

        return;
      }

      const submitButton =
        event.currentTarget
          .querySelector(
            'button[type="submit"]'
          );

      if (submitButton) {
        submitButton.disabled =
          true;
      }

      try {
        await api(
          "/api/admin/login",
          {
            method: "POST",

            body:
              JSON.stringify({
                email,
                password
              })
          }
        );

        $("#loginPassword").value =
          "";

        showApp();

        await loadDashboard();

      } catch (error) {
        if (message) {
          message.textContent =
            error.message;
        }

      } finally {
        if (submitButton) {
          submitButton.disabled =
            false;
        }
      }
    }
  );


// =====================================================
// LOGOUT
// =====================================================

$("#logoutBtn")
  ?.addEventListener(
    "click",
    async () => {
      try {
        await api(
          "/api/admin/logout",
          {
            method: "POST"
          }
        );

      } catch {
        // logout locally anyway
      } finally {
        showLogin();
      }
    }
  );


// =====================================================
// SIDEBAR
// =====================================================

$("#sidebarToggle")
  ?.addEventListener(
    "click",
    () => {
      $(".sidebar")
        ?.classList
        .toggle("open");
    }
  );


$$(".sidebar nav button")
  .forEach(button => {
    button.addEventListener(
      "click",
      async () => {
        const page =
          String(
            button.dataset.page ||
            ""
          );

        if (
          !Object.prototype
            .hasOwnProperty
            .call(
              titles,
              page
            )
        ) {
          return;
        }

        $$(".sidebar nav button")
          .forEach(item => {
            item.classList.toggle(
              "active",
              item === button
            );
          });

        $$(".page")
          .forEach(item => {
            item.classList.remove(
              "active"
            );
          });

        const target =
          $(`#page-${page}`);

        target?.classList.add(
          "active"
        );

        const title =
          $("#pageTitle");

        if (title) {
          title.textContent =
            titles[page];
        }

        $(".sidebar")
          ?.classList
          .remove("open");

        try {
          switch (page) {
            case "dashboard":
              await loadDashboard();
              break;

            case "bookings":
              await loadBookings();
              break;

            case "services":
              await loadServices();
              break;

            case "days":
              await loadDays();
              break;

            case "gallery":
              await loadGallery();
              break;

            case "settings":
              await loadSettings();
              break;
          }

        } catch (error) {
          toast(
            error.message
          );
        }
      }
    );
  });


// =====================================================
// DASHBOARD
// =====================================================

async function loadDashboard() {
  const data =
    await api(
      "/api/admin/dashboard"
    );

  $("#statToday").textContent =
    safeNumber(
      data.today
    );

  $("#statConfirmed").textContent =
    safeNumber(
      data.todayConfirmed
    );

  $("#statTotal").textContent =
    safeNumber(
      data.total
    );

  $("#statServices").textContent =
    safeNumber(
      data.activeServices
    );
}


// =====================================================
// BOOKINGS
// =====================================================

async function loadBookings() {
  const params =
    new URLSearchParams();

  const filterDate =
    $("#bookingFilterDate")
      ?.value || "";

  const filterStatus =
    $("#bookingFilterStatus")
      ?.value || "";

  if (filterDate) {
    params.set(
      "date",
      filterDate
    );
  }

  if (filterStatus) {
    params.set(
      "status",
      filterStatus
    );
  }

  const data =
    await api(
      `/api/admin/bookings?${params.toString()}`
    );

  const tbody =
    $("#bookingsBody");

  if (!tbody) {
    return;
  }

  if (
    !Array.isArray(
      data.bookings
    ) ||
    !data.bookings.length
  ) {
    tbody.innerHTML =
      '<tr><td colspan="7">لا توجد حجوزات.</td></tr>';

    return;
  }

  tbody.innerHTML =
    data.bookings
      .map(booking => {
        const id =
          safeId(
            booking.id
          );

        const status =
          Object.prototype
            .hasOwnProperty
            .call(
              statusAr,
              booking.status
            )
            ? booking.status
            : "confirmed";

        const actionButtons =
          status === "confirmed"
            ? `
              <button
                type="button"
                class="booking-action"
                data-action="complete"
                data-id="${esc(id)}">
                مكتمل
              </button>

              <button
                type="button"
                class="booking-action"
                data-action="cancel"
                data-id="${esc(id)}">
                إلغاء
              </button>
            `
            : "";

        return `
          <tr>
            <td>
              ${esc(
                booking.booking_date
              )}
            </td>

            <td>
              ${esc(
                safeTime(
                  booking.booking_time
                )
              )}
            </td>

            <td>
              ${esc(
                booking.customer_name
              )}
            </td>

            <td>
              ${esc(
                booking.customer_phone
              )}
            </td>

            <td>
              ${esc(
                booking.services
                  ?.name_ar ||
                ""
              )}
            </td>

            <td>
              <span
                class="status ${esc(status)}">
                ${esc(
                  statusAr[status]
                )}
              </span>
            </td>

            <td>
              ${actionButtons}

              <button
                type="button"
                class="booking-action"
                data-action="delete"
                data-id="${esc(id)}">
                حذف
              </button>
            </td>
          </tr>
        `;
      })
      .join("");
}


$("#bookingsBody")
  ?.addEventListener(
    "click",
    async event => {
      const button =
        event.target.closest(
          ".booking-action"
        );

      if (!button) {
        return;
      }

      const id =
        safeId(
          button.dataset.id
        );

      const action =
        String(
          button.dataset.action ||
          ""
        );

      if (!id) {
        toast(
          "معرّف الحجز غير صالح."
        );

        return;
      }

      button.disabled =
        true;

      try {
        if (
          action ===
          "complete"
        ) {
          await setBookingStatus(
            id,
            "completed"
          );

        } else if (
          action ===
          "cancel"
        ) {
          await setBookingStatus(
            id,
            "cancelled"
          );

        } else if (
          action ===
          "delete"
        ) {
          await deleteBooking(
            id
          );
        }

      } finally {
        button.disabled =
          false;
      }
    }
  );


$("#refreshBookings")
  ?.addEventListener(
    "click",
    () => {
      loadBookings()
        .catch(
          error =>
            toast(
              error.message
            )
        );
    }
  );


$("#bookingFilterDate")
  ?.addEventListener(
    "change",
    () => {
      loadBookings()
        .catch(
          error =>
            toast(
              error.message
            )
        );
    }
  );


$("#bookingFilterStatus")
  ?.addEventListener(
    "change",
    () => {
      loadBookings()
        .catch(
          error =>
            toast(
              error.message
            )
        );
    }
  );


async function setBookingStatus(
  id,
  status
) {
  if (
    ![
      "completed",
      "cancelled"
    ].includes(status)
  ) {
    return;
  }

  if (
    status ===
      "cancelled" &&
    !window.confirm(
      "إلغاء هذا الموعد؟"
    )
  ) {
    return;
  }

  try {
    await api(
      `/api/admin/bookings/${encodeURIComponent(id)}`,
      {
        method: "PATCH",

        body:
          JSON.stringify({
            status
          })
      }
    );

    toast(
      "تم تحديث الموعد"
    );

    await loadBookings();

    await loadDashboard();

  } catch (error) {
    toast(
      error.message
    );
  }
}


async function deleteBooking(
  id
) {
  if (
    !window.confirm(
      "حذف الحجز نهائيًا؟"
    )
  ) {
    return;
  }

  try {
    await api(
      `/api/admin/bookings/${encodeURIComponent(id)}`,
      {
        method: "DELETE"
      }
    );

    toast(
      "تم الحذف"
    );

    await loadBookings();

    await loadDashboard();

  } catch (error) {
    toast(
      error.message
    );
  }
}


// =====================================================
// MODAL
// =====================================================

function openModal(
  title,
  html,
  onSave
) {
  const modal =
    $("#modal");

  const form =
    $("#modalForm");

  const fields =
    $("#modalFields");

  if (
    !modal ||
    !form ||
    !fields
  ) {
    return;
  }

  $("#modalTitle").textContent =
    String(title ?? "");

  fields.innerHTML =
    html;

  modal.showModal();

  const submitHandler =
    async event => {
      event.preventDefault();

      const saveButton =
        form.querySelector(
          'button[type="submit"]'
        );

      if (saveButton) {
        saveButton.disabled =
          true;
      }

      try {
        await onSave(
          new FormData(form)
        );

        modal.close();

      } catch (error) {
        toast(
          error.message
        );

      } finally {
        if (saveButton) {
          saveButton.disabled =
            false;
        }
      }
    };

  form.addEventListener(
    "submit",
    submitHandler,
    {
      once: true
    }
  );

  modal.addEventListener(
    "close",
    () => {
      form.removeEventListener(
        "submit",
        submitHandler
      );

      fields.textContent =
        "";
    },
    {
      once: true
    }
  );
}


// =====================================================
// ADD BOOKING
// =====================================================

$("#openAddBooking")
  ?.addEventListener(
    "click",
    async () => {
      try {
        if (
          !cache.services.length
        ) {
          await loadServices(
            false
          );
        }

        const options =
          cache.services
            .filter(
              service =>
                service.active
            )
            .map(service => {
              const id =
                safeId(
                  service.id
                );

              return `
                <option
                  value="${esc(id)}">
                  ${esc(
                    service.name_ar
                  )}
                </option>
              `;
            })
            .join("");

        openModal(
          "إضافة موعد يدوي",
          `
            <label>
              الاسم
              <input
                name="customer_name"
                maxlength="80"
                required>
            </label>

            <label>
              الهاتف
              <input
                name="customer_phone"
                maxlength="20"
                inputmode="tel"
                required>
            </label>

            <label>
              الخدمة
              <select
                name="service_id"
                required>
                ${options}
              </select>
            </label>

            <label>
              التاريخ
              <input
                type="date"
                name="booking_date"
                required>
            </label>

            <label>
              الوقت
              <input
                type="time"
                name="booking_time"
                step="1800"
                required>
            </label>

            <label>
              ملاحظات
              <input
                name="notes"
                maxlength="500">
            </label>
          `,
          async formData => {
            await api(
              "/api/admin/bookings",
              {
                method: "POST",

                body:
                  JSON.stringify(
                    Object.fromEntries(
                      formData
                    )
                  )
              }
            );

            toast(
              "تمت إضافة الموعد"
            );

            await loadBookings();

            await loadDashboard();
          }
        );

      } catch (error) {
        toast(
          error.message
        );
      }
    }
  );


// =====================================================
// SERVICES
// =====================================================

async function loadServices(
  render = true
) {
  const data =
    await api(
      "/api/admin/services"
    );

  cache.services =
    Array.isArray(
      data.services
    )
      ? data.services
      : [];

  if (!render) {
    return;
  }

  const container =
    $("#servicesAdmin");

  if (!container) {
    return;
  }

  if (
    !cache.services.length
  ) {
    container.innerHTML =
      "<p>لا توجد خدمات.</p>";

    return;
  }

  container.innerHTML =
    cache.services
      .map(service => {
        const id =
          safeId(
            service.id
          );

        const price =
          safeNumber(
            service.price
          );

        const duration =
          safeNumber(
            service.duration_minutes,
            30
          );

        return `
          <article
            data-service-id="${esc(id)}">

            <div
              class="service-admin-head">

              <div>
                <h3>
                  ${esc(
                    service.name_ar
                  )}
                  /
                  ${esc(
                    service.name_he
                  )}
                </h3>

                <strong>
                  ${esc(
                    price.toFixed(0)
                  )}
                  ₪
                </strong>
              </div>

              <span>
                ${
                  service.active
                    ? "فعالة"
                    : "معطلة"
                }
              </span>
            </div>

            <p>
              المدة:
              ${esc(duration)}
              دقيقة
            </p>

            <button
              type="button"
              class="service-action"
              data-action="edit"
              data-id="${esc(id)}">
              تعديل
            </button>

            <button
              type="button"
              class="service-action"
              data-action="toggle"
              data-active="${
                service.active
                  ? "false"
                  : "true"
              }"
              data-id="${esc(id)}">
              ${
                service.active
                  ? "تعطيل"
                  : "تفعيل"
              }
            </button>

            <button
              type="button"
              class="service-action"
              data-action="delete"
              data-id="${esc(id)}">
              حذف
            </button>
          </article>
        `;
      })
      .join("");
}


function serviceFields(
  service = {}
) {
  const price =
    service.price ??
    "";

  const duration =
    safeNumber(
      service.duration_minutes,
      30
    );

  return `
    <label>
      الاسم بالعربي
      <input
        name="name_ar"
        maxlength="100"
        required
        value="${esc(
          service.name_ar ||
          ""
        )}">
    </label>

    <label>
      الاسم بالعبرية
      <input
        name="name_he"
        maxlength="100"
        required
        value="${esc(
          service.name_he ||
          ""
        )}">
    </label>

    <label>
      السعر ₪
      <input
        name="price"
        type="number"
        min="0"
        max="10000"
        step="1"
        required
        value="${esc(price)}">
    </label>

    <label>
      المدة بالدقائق
      <input
        name="duration_minutes"
        type="number"
        min="5"
        max="240"
        step="5"
        value="${esc(duration)}">
    </label>

    <label>
      الأيقونة
      <input
        name="icon"
        maxlength="10"
        value="${esc(
          service.icon ||
          "✂"
        )}">
    </label>
  `;
}


$("#addServiceBtn")
  ?.addEventListener(
    "click",
    () => {
      openModal(
        "خدمة جديدة",
        serviceFields(),
        async formData => {
          const payload =
            Object.fromEntries(
              formData
            );

          payload.price =
            Number(
              payload.price
            );

          payload.duration_minutes =
            Number(
              payload.duration_minutes
            );

          await api(
            "/api/admin/services",
            {
              method: "POST",

              body:
                JSON.stringify(
                  payload
                )
            }
          );

          toast(
            "تمت إضافة الخدمة"
          );

          await loadServices();

          await loadDashboard();
        }
      );
    }
  );


$("#servicesAdmin")
  ?.addEventListener(
    "click",
    async event => {
      const button =
        event.target.closest(
          ".service-action"
        );

      if (!button) {
        return;
      }

      const id =
        safeId(
          button.dataset.id
        );

      const action =
        String(
          button.dataset.action ||
          ""
        );

      if (!id) {
        return;
      }

      const service =
        cache.services.find(
          item =>
            String(item.id) ===
            id
        );

      if (!service) {
        toast(
          "الخدمة غير موجودة."
        );

        return;
      }

      if (
        action ===
        "edit"
      ) {
        editService(
          service
        );

        return;
      }

      button.disabled =
        true;

      try {
        if (
          action ===
          "toggle"
        ) {
          await toggleService(
            id,
            button.dataset.active ===
              "true"
          );

        } else if (
          action ===
          "delete"
        ) {
          await deleteService(
            id
          );
        }

      } finally {
        button.disabled =
          false;
      }
    }
  );


function editService(
  service
) {
  const id =
    safeId(
      service.id
    );

  if (!id) {
    return;
  }

  openModal(
    "تعديل الخدمة",
    serviceFields(
      service
    ),
    async formData => {
      const payload =
        Object.fromEntries(
          formData
        );

      payload.price =
        Number(
          payload.price
        );

      payload.duration_minutes =
        Number(
          payload.duration_minutes
        );

      await api(
        `/api/admin/services/${encodeURIComponent(id)}`,
        {
          method: "PATCH",

          body:
            JSON.stringify(
              payload
            )
        }
      );

      toast(
        "تم التعديل"
      );

      await loadServices();

      await loadDashboard();
    }
  );
}


async function toggleService(
  id,
  active
) {
  try {
    await api(
      `/api/admin/services/${encodeURIComponent(id)}`,
      {
        method: "PATCH",

        body:
          JSON.stringify({
            active:
              Boolean(active)
          })
      }
    );

    await loadServices();

    await loadDashboard();

  } catch (error) {
    toast(
      error.message
    );
  }
}


async function deleteService(
  id
) {
  if (
    !window.confirm(
      "حذف الخدمة؟"
    )
  ) {
    return;
  }

  try {
    await api(
      `/api/admin/services/${encodeURIComponent(id)}`,
      {
        method: "DELETE"
      }
    );

    await loadServices();

    await loadDashboard();

  } catch (error) {
    toast(
      error.message
    );
  }
}


// =====================================================
// WORKING DAYS
// =====================================================

async function loadDays() {
  const data =
    await api(
      "/api/admin/working-days"
    );

  cache.days =
    Array.isArray(
      data.days
    )
      ? data.days
      : [];

  const container =
    $("#daysAdmin");

  if (!container) {
    return;
  }

  container.innerHTML =
    cache.days
      .map(day => {
        const weekday =
          safeWeekday(
            day.weekday
          );

        if (
          weekday === null
        ) {
          return "";
        }

        const openTime =
          safeTime(
            day.open_time
          );

        const closeTime =
          safeTime(
            day.close_time
          );

        const slotMinutes =
          [30, 45, 60]
            .includes(
              Number(
                day.slot_minutes
              )
            )
            ? Number(
                day.slot_minutes
              )
            : 30;

        return `
          <article
            data-weekday="${weekday}">

            <div
              class="day-head">

              <h3>
                ${esc(
                  day.name_ar ||
                  `اليوم ${weekday}`
                )}
              </h3>

              <label
                class="switch">

                <input
                  type="checkbox"
                  class="day-open"
                  ${
                    day.is_open
                      ? "checked"
                      : ""
                  }>

                مفتوح
              </label>
            </div>

            <p>
              من

              <input
                type="time"
                class="day-from"
                value="${esc(
                  openTime
                )}">

              إلى

              <input
                type="time"
                class="day-to"
                value="${esc(
                  closeTime
                )}">
            </p>

            <p>
              كل

              <select
                class="day-slot">

                <option
                  value="30"
                  ${
                    slotMinutes === 30
                      ? "selected"
                      : ""
                  }>
                  30
                </option>

                <option
                  value="45"
                  ${
                    slotMinutes === 45
                      ? "selected"
                      : ""
                  }>
                  45
                </option>

                <option
                  value="60"
                  ${
                    slotMinutes === 60
                      ? "selected"
                      : ""
                  }>
                  60
                </option>
              </select>

              دقيقة
            </p>

            <button
              type="button"
              class="save-day">
              حفظ
            </button>
          </article>
        `;
      })
      .join("");
}


$("#daysAdmin")
  ?.addEventListener(
    "click",
    async event => {
      const button =
        event.target.closest(
          ".save-day"
        );

      if (!button) {
        return;
      }

      const article =
        button.closest(
          "[data-weekday]"
        );

      const weekday =
        safeWeekday(
          article
            ?.dataset
            .weekday
        );

      if (
        weekday === null
      ) {
        return;
      }

      button.disabled =
        true;

      try {
        await saveDay(
          weekday,
          article
        );

      } finally {
        button.disabled =
          false;
      }
    }
  );


$("#daysAdmin")
  ?.addEventListener(
    "change",
    async event => {
      if (
        !event.target
          .matches(
            ".day-open"
          )
      ) {
        return;
      }

      const article =
        event.target.closest(
          "[data-weekday]"
        );

      const weekday =
        safeWeekday(
          article
            ?.dataset
            .weekday
        );

      if (
        weekday === null
      ) {
        return;
      }

      try {
        await saveDay(
          weekday,
          article
        );

      } catch {
        // saveDay already shows toast
      }
    }
  );


async function saveDay(
  weekday,
  article
) {
  try {
    const isOpen =
      $(".day-open", article)
        ?.checked ||
      false;

    const openTime =
      $(".day-from", article)
        ?.value ||
      "";

    const closeTime =
      $(".day-to", article)
        ?.value ||
      "";

    const slotMinutes =
      Number(
        $(".day-slot", article)
          ?.value ||
        30
      );

    await api(
      `/api/admin/working-days/${weekday}`,
      {
        method: "PATCH",

        body:
          JSON.stringify({
            is_open:
              isOpen,

            open_time:
              openTime,

            close_time:
              closeTime,

            slot_minutes:
              slotMinutes
          })
      }
    );

    toast(
      "تم حفظ اليوم"
    );

  } catch (error) {
    toast(
      error.message
    );

    throw error;
  }
}


// =====================================================
// GALLERY
// =====================================================

async function loadGallery() {
  const data =
    await api(
      "/api/admin/gallery"
    );

  cache.gallery =
    Array.isArray(
      data.gallery
    )
      ? data.gallery
      : [];

  const container =
    $("#galleryAdmin");

  if (!container) {
    return;
  }

  if (
    !cache.gallery.length
  ) {
    container.innerHTML =
      "<p>لا توجد صور.</p>";

    return;
  }

  container.innerHTML =
    cache.gallery
      .map(item => {
        const id =
          safeId(
            item.id
          );

        const imageUrl =
          safeImageUrl(
            item.image_url
          );

        const category =
          [
            "adult",
            "kids",
            "shop"
          ].includes(
            item.category
          )
            ? item.category
            : "adult";

        return `
          <article>
            ${
              imageUrl
                ? `
                  <img
                    src="${esc(imageUrl)}"
                    alt="${esc(
                      item.title_ar ||
                      "صورة من المعرض"
                    )}"
                    loading="lazy"
                    decoding="async">
                `
                : ""
            }

            <p>
              ${esc(
                item.title_ar ||
                ""
              )}
            </p>

            <small>
              ${esc(category)}
              —
              ${
                item.active
                  ? "فعال"
                  : "مخفي"
              }
            </small>

            <br>

            <button
              type="button"
              class="gallery-action"
              data-action="toggle"
              data-active="${
                item.active
                  ? "false"
                  : "true"
              }"
              data-id="${esc(id)}">

              ${
                item.active
                  ? "إخفاء"
                  : "إظهار"
              }
            </button>

            <button
              type="button"
              class="gallery-action"
              data-action="delete"
              data-id="${esc(id)}">
              حذف
            </button>
          </article>
        `;
      })
      .join("");
}


$("#galleryAdmin")
  ?.addEventListener(
    "click",
    async event => {
      const button =
        event.target.closest(
          ".gallery-action"
        );

      if (!button) {
        return;
      }

      const id =
        safeId(
          button.dataset.id
        );

      const action =
        String(
          button.dataset.action ||
          ""
        );

      if (!id) {
        return;
      }

      button.disabled =
        true;

      try {
        if (
          action ===
          "toggle"
        ) {
          await toggleGallery(
            id,
            button.dataset.active ===
              "true"
          );

        } else if (
          action ===
          "delete"
        ) {
          await deleteGallery(
            id
          );
        }

      } finally {
        button.disabled =
          false;
      }
    }
  );


async function toggleGallery(
  id,
  active
) {
  try {
    await api(
      `/api/admin/gallery/${encodeURIComponent(id)}`,
      {
        method: "PATCH",

        body:
          JSON.stringify({
            active:
              Boolean(active)
          })
      }
    );

    await loadGallery();

  } catch (error) {
    toast(
      error.message
    );
  }
}


async function deleteGallery(
  id
) {
  if (
    !window.confirm(
      "حذف الصورة من القائمة؟"
    )
  ) {
    return;
  }

  try {
    await api(
      `/api/admin/gallery/${encodeURIComponent(id)}`,
      {
        method: "DELETE"
      }
    );

    await loadGallery();

  } catch (error) {
    toast(
      error.message
    );
  }
}


// =====================================================
// ADD GALLERY URL
// =====================================================

$("#galleryUrlForm")
  ?.addEventListener(
    "submit",
    async event => {
      event.preventDefault();

      const submitButton =
        event.currentTarget
          .querySelector(
            'button[type="submit"]'
          );

      if (submitButton) {
        submitButton.disabled =
          true;
      }

      try {
        const imageUrl =
          $("#galleryUrl")
            ?.value
            .trim() || "";

        if (
          !safeImageUrl(
            imageUrl
          )
        ) {
          throw new Error(
            "رابط الصورة غير صالح. استخدم HTTPS."
          );
        }

        await api(
          "/api/admin/gallery",
          {
            method: "POST",

            body:
              JSON.stringify({
                image_url:
                  imageUrl,

                category:
                  $("#galleryCategory")
                    ?.value ||
                  "adult",

                title_ar:
                  $("#galleryTitleAr")
                    ?.value
                    .trim() ||
                  "",

                title_he:
                  $("#galleryTitleHe")
                    ?.value
                    .trim() ||
                  ""
              })
          }
        );

        event.currentTarget
          .reset();

        toast(
          "تمت إضافة الصورة"
        );

        await loadGallery();

      } catch (error) {
        toast(
          error.message
        );

      } finally {
        if (submitButton) {
          submitButton.disabled =
            false;
        }
      }
    }
  );


// =====================================================
// SECURE GALLERY UPLOAD
// =====================================================

$("#galleryUploadForm")
  ?.addEventListener(
    "submit",
    async event => {
      event.preventDefault();

      const file =
        $("#galleryFile")
          ?.files?.[0];

      if (!file) {
        toast(
          "اختر صورة"
        );

        return;
      }

      const allowedTypes =
        new Set([
          "image/jpeg",
          "image/png",
          "image/webp"
        ]);

      if (
        !allowedTypes.has(
          file.type
        )
      ) {
        toast(
          "نوع الصورة غير مدعوم."
        );

        return;
      }

      if (
        file.size >
        5 * 1024 * 1024
      ) {
        toast(
          "حجم الصورة يجب ألا يتجاوز 5MB."
        );

        return;
      }

      const submitButton =
        event.currentTarget
          .querySelector(
            'button[type="submit"]'
          );

      if (submitButton) {
        submitButton.disabled =
          true;
      }

      const formData =
        new FormData();

      formData.append(
        "image",
        file,
        file.name
      );

      try {
        const uploadResult =
          await api(
            "/api/admin/gallery-upload",
            {
              method: "POST",
              body: formData
            }
          );

        if (
          !safeImageUrl(
            uploadResult.url
          )
        ) {
          throw new Error(
            "الخادم أعاد رابط صورة غير صالح."
          );
        }

        await api(
          "/api/admin/gallery",
          {
            method: "POST",

            body:
              JSON.stringify({
                image_url:
                  uploadResult.url,

                category:
                  $("#galleryCategory")
                    ?.value ||
                  "adult",

                title_ar:
                  $("#galleryTitleAr")
                    ?.value
                    .trim() ||
                  "",

                title_he:
                  $("#galleryTitleHe")
                    ?.value
                    .trim() ||
                  ""
              })
          }
        );

        event.currentTarget
          .reset();

        toast(
          "تم رفع وإضافة الصورة"
        );

        await loadGallery();

      } catch (error) {
        toast(
          error.message
        );

      } finally {
        if (submitButton) {
          submitButton.disabled =
            false;
        }
      }
    }
  );


// =====================================================
// SETTINGS
// =====================================================

async function loadSettings() {
  const data =
    await api(
      "/api/admin/settings"
    );

  cache.settings =
    data.settings || {};

  const form =
    $("#settingsForm");

  if (!form) {
    return;
  }

  Object.entries(
    cache.settings
  )
    .forEach(
      ([key, value]) => {
        const field =
          form.elements[key];

        if (
          field &&
          "value" in field
        ) {
          field.value =
            value ?? "";
        }
      }
    );
}


$("#settingsForm")
  ?.addEventListener(
    "submit",
    async event => {
      event.preventDefault();

      const button =
        event.currentTarget
          .querySelector(
            'button[type="submit"]'
          );

      if (button) {
        button.disabled =
          true;
      }

      try {
        const payload =
          Object.fromEntries(
            new FormData(
              event.currentTarget
            )
          );

        await api(
          "/api/admin/settings",
          {
            method: "PATCH",

            body:
              JSON.stringify(
                payload
              )
          }
        );

        toast(
          "تم حفظ بيانات الموقع"
        );

        await loadSettings();

      } catch (error) {
        toast(
          error.message
        );

      } finally {
        if (button) {
          button.disabled =
            false;
        }
      }
    }
  );


// =====================================================
// INITIAL SESSION CHECK
// =====================================================

async function init() {
  try {
    await api(
      "/api/admin/session"
    );

    showApp();

    await loadDashboard();

  } catch {
    showLogin();
  }
}


init();

// =====================================================
// MODAL CLOSE BUTTONS
// =====================================================

$("#modalClose")
  ?.addEventListener(
    "click",
    () => {
      $("#modal")
        ?.close();
    }
  );


$("#modalCancel")
  ?.addEventListener(
    "click",
    () => {
      $("#modal")
        ?.close();
    }
  );


$("#modal")
  ?.addEventListener(
    "click",
    event => {
      const modal =
        event.currentTarget;

      if (
        event.target === modal
      ) {
        modal.close();
      }
    }
  );