const ENDPOINT = "https://formsubmit.co/ajax/vistaland.richard@gmail.com";
const CC = "crystalflores.rpmmc@gmail.com";

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function isValidPhone(value) {
  const cleaned = String(value).trim();
  if (!cleaned) return false;
  const digits = cleaned.replace(/[^\d]/g, "");
  if (/^09\d{9}$/.test(digits)) return true;
  if (/^639\d{9}$/.test(digits)) return true;
  if (cleaned.trim().startsWith("+") && digits.length >= 8 && digits.length <= 15) return true;
  if (digits.length >= 10 && digits.length <= 15) return true;
  return false;
}

function setError(field, message) {
  const wrap = field.closest(".field") || field.closest("fieldset") || field.parentElement;
  field.setAttribute("aria-invalid", "true");
  const err = wrap?.querySelector(".field-error");
  if (err) {
    err.textContent = message;
    err.classList.add("is-visible");
    const id = err.id || `${field.id || field.name}-error`;
    err.id = id;
    field.setAttribute("aria-describedby", id);
  }
}

function clearError(field) {
  const wrap = field.closest(".field") || field.closest("fieldset") || field.parentElement;
  field.removeAttribute("aria-invalid");
  const err = wrap?.querySelector(".field-error");
  if (err) err.classList.remove("is-visible");
}

function valueOf(form, name) {
  const fd = new FormData(form);
  return String(fd.get(name) || "").trim();
}

function validateIdentity(form) {
  let ok = true;
  const name = form.elements.namedItem("name");
  const email = form.elements.namedItem("email");
  const phone = form.elements.namedItem("phone");
  const message = form.elements.namedItem("message");
  [name, email, phone, message].forEach((el) => el && clearError(el));

  if (!name || String(name.value).trim().length < 2) {
    setError(name, "Please enter your full name.");
    ok = false;
  }
  if (!email || !isValidEmail(String(email.value).trim())) {
    setError(email, "Please enter a valid email address.");
    ok = false;
  }
  if (!phone || !isValidPhone(String(phone.value))) {
    setError(phone, "Please enter a Philippine or international number.");
    ok = false;
  }
  return ok;
}

function validateInquiry(form) {
  let ok = validateIdentity(form);
  const messenger = valueOf(form, "messenger");
  const messengerSet = form.querySelector(".messenger-set");
  if (messengerSet) {
    const err = messengerSet.querySelector(".field-error");
    if (err) err.classList.remove("is-visible");
  }
  if (!messenger) {
    const first = form.querySelector('input[name="messenger"]');
    if (first) setError(first, "Please choose Viber, WhatsApp, or both.");
    ok = false;
  }
  return ok;
}

function validateCareers(form) {
  let ok = validateIdentity(form);
  const location = form.elements.namedItem("location");
  const role = form.elements.namedItem("role");
  const experience = form.elements.namedItem("experience");
  [location, role, experience].forEach((el) => el && clearError(el));
  if (!location || String(location.value).trim().length < 2) {
    setError(location, "Please tell us your current country or city.");
    ok = false;
  }
  if (!role || !String(role.value).trim()) {
    setError(role, "Please choose a role.");
    ok = false;
  }
  if (!experience || !String(experience.value).trim()) {
    setError(experience, "Please choose your experience.");
    ok = false;
  }
  const profile = form.elements.namedItem("profile");
  if (profile) clearError(profile);
  const profileVal = profile ? String(profile.value).trim() : "";
  if (profileVal && !/^https?:\/\//i.test(profileVal)) {
    setError(profile, "Please paste a full link, starting with https://");
    ok = false;
  }
  return ok;
}

function show(el, on) {
  if (!el) return;
  el.classList.toggle("is-visible", on);
  if (on) el.removeAttribute("hidden");
  else el.setAttribute("hidden", "");
}

function payloadFromForm(form, { subject }) {
  const data = {};
  new FormData(form).forEach((value, key) => {
    if (key === "_honey") return;
    data[key] = value;
  });
  data._subject = subject;
  data._template = "table";
  data._captcha = "false";
  data._cc = CC;
  data._replyto = String(data.email || "").trim();
  return data;
}

export function enhanceForm(form, options) {
  if (!form) return;
  const root = form.closest(".form-wrap") || form.parentElement;
  const success = root?.querySelector(".form-success");
  const errorBox = root?.querySelector(".form-error");
  const submitBtn = form.querySelector('button[type="submit"]');
  const kind = options.kind || "inquiry";

  form.setAttribute("novalidate", "");

  form.addEventListener("input", (e) => {
    const t = e.target;
    if (t && t.name && t.name !== "_honey") clearError(t);
  });
  form.addEventListener("change", (e) => {
    const t = e.target;
    if (t && t.name && t.name !== "_honey") clearError(t);
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    show(errorBox, false);

    const honey = valueOf(form, "_honey");
    if (honey) {
      if (root) root.classList.add("is-sent");
      show(success, true);
      return;
    }

    const ok = kind === "careers" ? validateCareers(form) : validateInquiry(form);
    if (!ok) {
      const first = form.querySelector('[aria-invalid="true"]');
      first?.focus();
      return;
    }

    let subject = options.subject || "New website inquiry";
    if (kind === "careers") {
      const role = valueOf(form, "role") || "Other";
      subject = `New careers application – ${role}`;
    } else {
      const project = valueOf(form, "project") || "Not sure yet / Other";
      const unit = valueOf(form, "unit_type");
      subject =
        unit && unit !== "Not sure yet"
          ? `New website inquiry – ${project} – ${unit}`
          : `New website inquiry – ${project}`;
    }

    const data = payloadFromForm(form, { subject });
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.dataset.label = submitBtn.textContent;
      submitBtn.textContent = "Sending…";
    }

    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(data),
      });
      let body = null;
      try {
        body = await res.json();
      } catch {
        body = null;
      }
      const succeeded = res.ok && body && String(body.success) !== "false";
      if (!succeeded) throw new Error((body && body.message) || "Request failed");
      if (root) root.classList.add("is-sent");
      show(success, true);
      success?.focus?.();
    } catch {
      show(errorBox, true);
      errorBox?.focus?.();
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = submitBtn.dataset.label || "Send inquiry";
      }
    }
  });
}


function composeInquiryMessage(project, location, unit) {
  if (!project || project === "Not sure yet / Other") return "";
  let text = location
    ? `I would like to inquire about ${project} in ${location}.`
    : `I would like to inquire about ${project}.`;
  if (unit && unit !== "Not sure yet") {
    text += ` I'm interested in the ${unit}.`;
  }
  return text;
}

export function setInquiryUnit(form, unit) {
  if (!form) return;
  const select = form.querySelector('select[name="unit_type"]');
  if (!select) return;
  if (unit && ![...select.options].some((o) => o.value === unit)) {
    const opt = document.createElement("option");
    opt.value = unit;
    opt.textContent = unit;
    select.appendChild(opt);
  }
  if (unit) select.value = unit;
  else select.value = "Not sure yet";
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

export function initInquiryFields(form) {
  if (!form) return;
  const jsonEl = form.querySelector("[data-project-units]");
  let data = {};
  if (jsonEl) {
    try {
      data = JSON.parse(jsonEl.textContent || "{}");
    } catch {
      data = {};
    }
  }
  const projectSelect = form.querySelector('select[name="project"]');
  const unitSelect = form.querySelector('select[name="unit_type"]');
  const unitField = form.querySelector(".unit-type-field");
  const locInput = form.querySelector('input[name="project_location"]');
  const message = form.querySelector('textarea[name="message"]');

  const fillMessage = () => {
    if (!message) return;
    const auto = message.getAttribute("data-autotext") === "true";
    const project = projectSelect?.value || "";
    const loc = locInput?.value || data[project]?.location || "";
    const unit = unitSelect?.value || "";
    const next = composeInquiryMessage(project, loc, unit);
    if (auto || !String(message.value || "").trim()) {
      message.value = next;
      message.setAttribute("data-autotext", "true");
    }
  };

  const syncUnits = () => {
    if (!unitSelect) return;
    const project = projectSelect?.value || "";
    const info = data[project] || { units: [], location: "" };
    if (locInput) locInput.value = info.location || "";
    const current = unitSelect.value;
    unitSelect.innerHTML = "";
    const unsure = document.createElement("option");
    unsure.value = "Not sure yet";
    unsure.textContent = "Not sure yet";
    unitSelect.appendChild(unsure);
    for (const typ of info.units || []) {
      const opt = document.createElement("option");
      opt.value = typ;
      opt.textContent = typ;
      unitSelect.appendChild(opt);
    }
    if (current && [...unitSelect.options].some((o) => o.value === current)) {
      unitSelect.value = current;
    } else {
      unitSelect.value = "Not sure yet";
    }
    if (unitField) unitField.hidden = (info.units || []).length === 0;
    fillMessage();
  };

  projectSelect?.addEventListener("change", () => {
    if (message) message.setAttribute("data-autotext", "true");
    syncUnits();
  });
  unitSelect?.addEventListener("change", fillMessage);
  message?.addEventListener("input", () => {
    message.setAttribute("data-autotext", "false");
  });
}
