/* Beta applications: local age check, explicit age-only payload, no browser storage. */
(() => {
  "use strict";
  const ACTION = "https://formsubmit.co/ajax/c894b7248d831d0c9b9e10bf133cba89";
  const PUBLIC_PAGE = "https://zackcubed.github.io/pocketwave-vr/beta/";
  const MIN_AGE = 18;
  const MAX_AGE = 120;
  const CHOICES = {
    phonePlatform: ["iPhone", "Android"],
    questHardware: ["Quest Pro", "Quest 2", "Quest 3", "Quest 3S"],
    debugContact: ["Yes", "No"],
    usageFrequency: ["Daily", "Several times a week", "About once a week",
      "A few times a month", "Less often or not sure yet"],
    sessionLength: ["Under 30 minutes", "30–60 minutes", "1–2 hours",
      "More than 2 hours", "It varies or I am not sure"],
  };

  class ValidationError extends Error {
    constructor(field, message) { super(message); this.field = field; }
  }
  function isoDate(date) {
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0")].join("-");
  }
  function ageOnDate(birthDate, today = new Date()) {
    if (typeof birthDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)
        || !(today instanceof Date) || !Number.isFinite(today.getTime())) return null;
    const [year, month, day] = birthDate.split("-").map(Number);
    const parsed = new Date(year, month - 1, day);
    if (year < 1900 || parsed.getFullYear() !== year || parsed.getMonth() !== month - 1
        || parsed.getDate() !== day || birthDate > isoDate(today)) return null;
    let age = today.getFullYear() - year;
    if (today.getMonth() + 1 < month || (today.getMonth() + 1 === month
        && today.getDate() < day)) age--;
    return age >= 0 && age <= MAX_AGE ? age : null;
  }
  function detectPhoneOS(userAgent) {
    if (typeof userAgent !== "string") return null;
    const ios = userAgent.match(/\b(?:iPhone|iPad|iPod)\b[^)]*\bOS (\d+(?:_\d+){0,2})\b/i);
    if (ios) return { platform: "iPhone", version: `iOS ${ios[1].replaceAll("_", ".")}` };
    const android = userAgent.match(/\bAndroid (\d+(?:\.\d+){0,2})\b/i);
    if (android) return { platform: "Android", version: `Android ${android[1]}` };
    return null;
  }
  function clean(values, field, maximum, required = true) {
    const raw = values[field];
    if (raw !== undefined && typeof raw !== "string")
      throw new ValidationError(field, "Please check this answer.");
    const value = (raw || "").trim();
    if ((required && !value) || value.length > maximum)
      throw new ValidationError(field, "Please complete this answer within its length limit.");
    if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(value))
      throw new ValidationError(field, "Please remove unsupported control characters.");
    return value;
  }
  function buildApplication(values, birthDate, today = new Date()) {
    const age = ageOnDate(birthDate, today);
    if (age === null || age < MIN_AGE)
      throw new ValidationError("birthDate", "This beta is for adults aged 18 and older.");
    if (values.agreement !== true)
      throw new ValidationError("agreement", "Please read and accept the application agreement.");
    const answers = {};
    for (const [field, options] of Object.entries(CHOICES)) {
      const value = clean(values, field, 120);
      if (!options.includes(value))
        throw new ValidationError(field, "Please choose one of the available answers.");
      answers[field] = value;
    }
    const email = clean(values, "email", 254);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email))
      throw new ValidationError("email", "Please enter a valid email address.");
    // This whitelist is deliberate. Never serialize the form or copy birthDate.
    return {
      _subject: "PocketWave VR beta application",
      _template: "table",
      _url: PUBLIC_PAGE,
      _honey: clean(values, "honeypot", 200, false),
      first_name: clean(values, "firstName", 80),
      last_name: clean(values, "lastName", 80),
      age: String(age),
      email,
      meta_quest_username: clean(values, "metaUsername", 100),
      phone_platform: answers.phonePlatform,
      phone_model: clean(values, "phoneModel", 120),
      phone_os_version: clean(values, "phoneOS", 120),
      phone_os_version_source: values.phoneOSDetected === true
        ? "Detected from applicant browser" : "Entered by applicant",
      quest_hardware: answers.questHardware,
      quest_os_version: clean(values, "questOS", 120),
      optional_debug_follow_up: answers.debugContact,
      expected_usage: answers.usageFrequency,
      typical_quest_session: answers.sessionLength,
      feature_feedback: clean(values, "featureIdeas", 2000, false),
      application_agreement: "Agreed: honest answers, adult eligibility, beta expectations, access terms and privacy notice.",
      application_terms_version: "beta-v1",
    };
  }
  function serviceAccepted(response, data) {
    return response.ok === true && data !== null && typeof data === "object"
      && !Array.isArray(data) && (data.success === true || data.success === "true");
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { ageOnDate, buildApplication, detectPhoneOS, serviceAccepted, ValidationError, ACTION };
  }
  if (typeof document === "undefined") return;
  const form = document.getElementById("beta-form");
  if (!form) return;
  const byId = id => document.getElementById(id);
  const join = byId("join-beta");
  const application = byId("beta-application");
  const birthday = byId("birth-date");
  const ageStep = byId("age-step");
  const ageError = byId("age-error");
  const fields = byId("applicant-fields");
  const submit = byId("beta-submit");
  const status = byId("form-status");
  const notice = byId("beta-intake-notice");
  const success = byId("beta-success");
  const enabled = form.dataset.enabled === "true"
    && form.dataset.minAge === String(MIN_AGE) && form.action === ACTION;
  let eligible = false;
  let sending = false;
  birthday.max = isoDate(new Date());
  const phoneOS = byId("phone-os");
  const phoneOSHelp = byId("phone-os-help");
  let phoneOSDetected = false;
  function autoDetectPhoneOS() {
    const detected = detectPhoneOS(navigator.userAgent || "");
    phoneOSDetected = detected !== null;
    phoneOS.readOnly = phoneOSDetected;
    if (detected) {
      phoneOS.value = detected.version;
      const platform = form.querySelector(
        `input[name="phonePlatform"][value="${detected.platform}"]`);
      if (platform) platform.checked = true;
      phoneOSHelp.textContent = "Detected from this browser and locked. Apply from the phone you will test with so this matches your device.";
    } else {
      phoneOS.value = "";
      phoneOSHelp.textContent = "Use the version shown in your phone settings. If you open this form on your phone, we may detect and fill it automatically.";
    }
  }
  autoDetectPhoneOS();
  if (!enabled) {
    notice.hidden = false;
    notice.textContent = "Applications are not open for submission yet. You can review the questions and expectations here; no information will be sent.";
  }
  function updateSubmit() { submit.disabled = !enabled || !eligible || sending; }
  function setStatus(message, isError = false) {
    status.textContent = message;
    status.classList.toggle("is-error", isError);
  }
  function showFields(allowed) {
    eligible = allowed;
    fields.hidden = !allowed;
    fields.disabled = !allowed || sending;
    updateSubmit();
  }
  function ageCheck(focus) {
    const age = ageOnDate(birthday.value);
    const valid = age !== null && age >= MIN_AGE;
    ageError.textContent = valid ? "" : age === null
      ? "Please enter a valid date of birth."
      : "This beta is for adults aged 18 and older. No application has been sent.";
    birthday.setAttribute("aria-invalid", valid ? "false" : "true");
    showFields(valid);
    if (focus) {
      if (valid) byId("first-name").focus();
      else birthday.focus();
    }
    return valid;
  }
  join.addEventListener("click", () => {
    application.hidden = false;
    join.setAttribute("aria-expanded", "true");
    byId("beta-application-title").focus();
    birthday.focus();
  });
  byId("age-continue").addEventListener("click", () => ageCheck(true));
  birthday.addEventListener("input", () => {
    ageError.textContent = "";
    birthday.removeAttribute("aria-invalid");
    showFields(false);
  });
  const clear = byId("beta-clear");
  if (clear) clear.addEventListener("click", () => {
    form.reset(); autoDetectPhoneOS(); showFields(false); ageError.textContent = ""; setStatus("");
    birthday.removeAttribute("aria-invalid"); birthday.focus();
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (sending) return;
    if (!enabled) {
      setStatus("Applications are not open for submission yet. Nothing has been sent.", true);
      return;
    }
    if (!ageCheck(false) || !form.reportValidity()) return;
    const values = {};
    for (const name of ["firstName", "lastName", "email", "metaUsername", "phonePlatform",
      "phoneModel", "phoneOS", "questHardware", "questOS", "debugContact", "usageFrequency",
      "sessionLength", "featureIdeas"]) {
      const control = form.elements.namedItem(name);
      values[name] = control ? control.value : "";
    }
    values.phoneOSDetected = phoneOSDetected;
    values.agreement = byId("beta-agreement").checked;
    values.honeypot = byId("company-site").value;
    let payload;
    try { payload = buildApplication(values, birthday.value); }
    catch (error) {
      setStatus(error instanceof ValidationError ? error.message : "Please check your answers.", true);
      status.focus(); return;
    }
    if (payload._honey) {
      setStatus("The application could not be submitted. Please reload the page and try again.", true);
      return;
    }
    sending = true;
    ageStep.disabled = true;
    fields.disabled = true;
    if (clear) clear.disabled = true;
    updateSubmit();
    submit.textContent = "Sending…";
    form.setAttribute("aria-busy", "true");
    setStatus("Sending your application…");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(ACTION, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        credentials: "omit",
        referrerPolicy: "strict-origin",
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const text = await response.text();
      if (text.length > 8192) throw new Error("UNCONFIRMED");
      let data;
      try { data = JSON.parse(text); } catch { throw new Error("UNCONFIRMED"); }
      if (!serviceAccepted(response, data)) throw new Error("UNCONFIRMED");
      form.reset();
      birthday.value = "";
      showFields(false);
      form.hidden = true;
      success.hidden = false;
      join.disabled = true;
      success.focus();
    } catch {
      setStatus("We could not confirm submission. Please wait before trying again, or contact beta support. Your answers remain on this page until you clear or leave it.", true);
      status.focus();
    } finally {
      clearTimeout(timer);
      payload = null;
      sending = false;
      ageStep.disabled = false;
      fields.disabled = !eligible;
      if (clear) clear.disabled = false;
      form.removeAttribute("aria-busy");
      submit.textContent = "Send application";
      updateSubmit();
    }
  });
})();
