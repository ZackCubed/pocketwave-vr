/* Support form: explicit payload only, no browser storage. */
(() => {
  "use strict";
  const ACTION = "https://formsubmit.co/ajax/c894b7248d831d0c9b9e10bf133cba89";
  const PUBLIC_PAGE = "https://zackcubed.github.io/pocketwave-vr/support/";
  const CATEGORIES = ["Support request", "Beta tester feedback"];
  const HEADSETS = ["Quest Pro", "Quest 2", "Quest 3", "Quest 3S", "Other / not sure"];

  function ageOnDate(birthDate, today = new Date()) {
    if (typeof birthDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
    const [year, month, day] = birthDate.split("-").map(Number);
    const parsed = new Date(year, month - 1, day);
    if (year < 1900 || parsed.getFullYear() !== year || parsed.getMonth() !== month - 1
        || parsed.getDate() !== day || parsed > today) return null;
    let age = today.getFullYear() - year;
    if (today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)) age--;
    return age >= 0 && age <= 120 ? age : null;
  }

  function clean(values, field, maximum, required = true) {
    const raw = values[field];
    if (raw !== undefined && typeof raw !== "string") throw new Error(field);
    const value = (raw || "").trim();
    if ((required && !value) || value.length > maximum) throw new Error(field);
    if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(value)) throw new Error(field);
    return value;
  }

  function buildSupportRequest(values, birthDate, today = new Date()) {
    const age = ageOnDate(birthDate, today);
    if (age === null || age < 18) throw new Error("birthDate");
    const category = clean(values, "category", 40);
    if (!CATEGORIES.includes(category)) throw new Error("category");
    const headset = clean(values, "headset", 40);
    if (!HEADSETS.includes(headset)) throw new Error("headset");
    const replyEmail = clean(values, "replyEmail", 254);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(replyEmail)) throw new Error("replyEmail");
    return {
      _subject: category === "Beta tester feedback"
        ? "PocketWave VR beta tester feedback" : "PocketWave VR support request",
      _template: "table",
      _url: PUBLIC_PAGE,
      _honey: clean(values, "honeypot", 200, false),
      category,
      age: String(age),
      adult_confirmed: "Yes — 18 or older",
      reply_email: replyEmail,
      email: replyEmail,
      phone_type: clean(values, "phoneType", 120),
      phone_os_version: clean(values, "phoneOS", 120),
      headset,
      headset_os_version: clean(values, "headsetOS", 120),
      app_version: clean(values, "appVersion", 80, false),
      issue: clean(values, "issue", 4000),
    };
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { buildSupportRequest, ageOnDate, ACTION };
  }
  if (typeof document === "undefined") return;
  const form = document.getElementById("support-form");
  if (!form) return;
  const status = document.getElementById("support-form-status");
  const submit = document.getElementById("support-submit");
  const birthday = document.getElementById("support-birth-date");
  const ageError = document.getElementById("support-age-error");
  const fields = document.getElementById("support-fields");
  const emailEl = document.getElementById("support-email");
  const supportEmail = ["aonemanproductionstudio", "support"].join(".") + "@" + "gmail.com";
  let sending = false;
  birthday.max = new Date().toISOString().slice(0, 10);
  function ageCheck() {
    const age = ageOnDate(birthday.value);
    const valid = age !== null && age >= 18;
    fields.hidden = !valid;
    fields.disabled = !valid;
    if (emailEl) {
      emailEl.hidden = !valid;
      emailEl.innerHTML = valid ? '<a href="mailto:' + supportEmail + '">' + supportEmail + "</a>" : "";
    }
    ageError.textContent = valid ? ""
      : age === null ? "Please enter your date of birth."
      : "Support is for adults aged 18 and older. No request has been sent.";
    return valid;
  }
  document.getElementById("support-age-continue").addEventListener("click", ageCheck);
  birthday.addEventListener("input", () => { fields.hidden = true; fields.disabled = true; if (emailEl) { emailEl.hidden = true; emailEl.innerHTML = ""; } ageError.textContent = ""; });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (sending || !ageCheck() || !form.reportValidity()) return;
    const data = new FormData(form);
    let payload;
    try {
      payload = buildSupportRequest({
        category: data.get("category"), replyEmail: data.get("replyEmail"),
        phoneType: data.get("phoneType"), phoneOS: data.get("phoneOS"),
        headset: data.get("headset"), headsetOS: data.get("headsetOS"),
        appVersion: data.get("appVersion"), issue: data.get("issue"),
        honeypot: data.get("_honey"),
      }, birthday.value);
    } catch {
      status.textContent = "Please check your answers and try again.";
      status.classList.add("is-error");
      return;
    }
    sending = true;
    submit.disabled = true;
    status.classList.remove("is-error");
    status.textContent = "Sending…";
    try {
      const response = await fetch(ACTION, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result || !(result.success === true || result.success === "true")) {
        throw new Error("delivery");
      }
      form.reset();
      fields.hidden = true;
      fields.disabled = true;
      if (emailEl) { emailEl.hidden = true; emailEl.innerHTML = ""; }
      status.textContent = "Support request sent. We’ll reply to the email address you entered. Please email back if the issue persists after any troubleshooting we suggest; if we don’t hear back within 72 hours of our reply, we’ll mark the issue resolved.";
    } catch {
      status.textContent = "The request could not be sent. Please try again, or email " + supportEmail + " directly.";
      status.classList.add("is-error");
    } finally {
      sending = false;
      submit.disabled = false;
    }
  });
})();
