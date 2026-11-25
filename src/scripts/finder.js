const RATES = [
  { code: "PHP", perPhp: 1, label: "Philippine peso" },
  { code: "AED", perPhp: 16, label: "UAE dirham" },
  { code: "USD", perPhp: 58, label: "US dollar" },
  { code: "CAD", perPhp: 42, label: "Canadian dollar" },
  { code: "EUR", perPhp: 63, label: "Euro" },
  { code: "SGD", perPhp: 45, label: "Singapore dollar" },
];

const BUDGETS = {
  under5: { min: 0, max: 5_000_000, label: "Under ₱5M" },
  "5to10": { min: 5_000_000, max: 10_000_000, label: "₱5M–₱10M" },
  "10to20": { min: 10_000_000, max: 20_000_000, label: "₱10M–₱20M" },
  "20to40": { min: 20_000_000, max: 40_000_000, label: "₱20M–₱40M" },
  over40: { min: 40_000_000, max: Infinity, label: "₱40M and above" },
  open: { min: 0, max: Infinity, label: "No set budget" },
};

const PURPOSE_LABEL = {
  live: "To live in myself",
  family: "For family",
  rental: "Rental income",
  retirement: "Retirement",
};

const REGION_LABEL = {
  "metro-manila": "Metro Manila",
  cebu: "Cebu",
  mindanao: "Mindanao",
  "north-luzon": "North / Central Luzon",
  "south-luzon": "South Luzon",
  open: "Open to any region",
};

function formatPhp(n) {
  if (!Number.isFinite(n) || n === Infinity) return "";
  if (n >= 1_000_000) {
    const m = n / 1_000_000;
    return `₱${m % 1 === 0 ? m.toFixed(0) : m.toFixed(1)}M`;
  }
  return `₱${n.toLocaleString("en-PH")}`;
}

function selectedValues(form, name) {
  return [...form.querySelectorAll(`[name="${name}"]:checked`)].map((el) => el.value);
}

function selectedValue(form, name) {
  const el = form.querySelector(`[name="${name}"]:checked`) || form.querySelector(`[name="${name}"]`);
  return el ? el.value : "";
}

function rangesOverlap(aMin, aMax, bMin, bMax) {
  if (aMin == null || aMax == null) return null;
  return aMin <= bMax && aMax >= bMin;
}

function scoreProject(project, answers) {
  const why = [];
  let score = 0;
  let excluded = false;

  if (answers.region && answers.region !== "open") {
    if (project.region === answers.region) {
      score += 40;
      why.push(`In ${REGION_LABEL[project.region] || project.city}`);
    } else {
      score -= 25;
    }
  } else {
    score += 8;
  }

  if (answers.type && answers.type !== "open") {
    if (project.type === answers.type) {
      score += 30;
      why.push(project.type === "house-and-lot" ? "House and lot" : "Condominium");
    } else {
      excluded = true;
    }
  }

  const budget = BUDGETS[answers.budget] || BUDGETS.open;
  const overlap = rangesOverlap(project.priceMin, project.priceMax, budget.min, budget.max === Infinity ? 1e12 : budget.max);
  if (answers.budget && answers.budget !== "open") {
    if (overlap) {
      score += 25;
      if (project.price) why.push(`Listed range ${project.price} overlaps your budget`);
    } else if (overlap === false) {
      score -= 10;
      why.push("Listed price range is outside the budget you chose");
    } else {
      why.push("A published price range was not used in this match");
    }
  }

  if (answers.timing === "rfo") {
    if (project.isRfo) {
      score += 20;
      why.push("Developer lists ready-for-occupancy units or towers");
    } else if (project.isPreselling) {
      score -= 8;
      why.push("Currently listed as pre-selling");
    }
  } else if (answers.timing === "preok") {
    if (project.isPreselling || project.isRfo) {
      score += 8;
      if (project.isPreselling) why.push("Pre-selling is listed as available");
      if (project.isRfo) why.push("Ready-for-occupancy options are also listed");
    }
  }

  const priorities = answers.priorities || [];
  for (const pri of priorities) {
    if (project.tags.includes(pri)) {
      score += 8;
      const labels = {
        schools: "Near schools listed on the official page",
        hospitals: "Near hospitals listed on the official page",
        malls: "Near malls or commercial areas listed on the official page",
        airport: "Near an airport listed on the official page",
        hotspot: "In a well-known district or estate named on the official page",
      };
      if (labels[pri]) why.push(labels[pri]);
    }
  }

  if (answers.purpose === "rental" && (project.tags.includes("hotspot") || project.tags.includes("malls"))) {
    score += 4;
  }
  if (answers.purpose === "retirement" && (project.type === "house-and-lot" || project.tags.includes("hospitals"))) {
    score += 4;
  }
  if ((answers.purpose === "family" || answers.purpose === "live") && (project.tags.includes("schools") || project.tags.includes("malls"))) {
    score += 3;
  }

  // Always keep a location line
  if (!why.some((w) => w.startsWith("In "))) {
    why.unshift(`${project.location}`);
  }

  return { project, score, why, excluded };
}

function renderResults(root, ranked, answers, base) {
  const list = root.querySelector("#finder-results");
  const count = root.querySelector("#finder-count");
  const empty = root.querySelector("#finder-empty");
  const matches = ranked.filter((r) => !r.excluded).sort((a, b) => b.score - a.score);
  const others = ranked.filter((r) => r.excluded).sort((a, b) => b.score - a.score);

  count.textContent = matches.length
    ? `${matches.length} ${matches.length === 1 ? "project matches" : "projects match"} your answers`
    : "No exact matches for every filter";

  const card = (item, extraClass = "") => {
    const p = item.project;
    const href = `${base}/projects/${p.slug}`;
    const reasons = item.why
      .slice(0, 4)
      .map((w) => `<li>${w}</li>`)
      .join("");
    return `<article class="finder-card ${extraClass}">
      <h3><a href="${href}">${p.name}</a></h3>
      <p class="dir-meta">${p.location} · ${p.type === "house-and-lot" ? "House and lot" : "Condominium"}${p.price ? ` · ${p.price}` : ""}</p>
      <p class="finder-why-label">Why it matches</p>
      <ul class="finder-why">${reasons}</ul>
      <p class="finder-card-actions">
        <a class="btn btn-line" href="${href}">View details</a>
        <a class="btn" href="${href}#inquire">Inquire this project</a>
      </p>
    </article>`;
  };

  let html = matches.map((r) => card(r)).join("");
  if (others.length && matches.length < 3) {
    html += `<h3 class="finder-other-title">Other projects to browse</h3>`;
    html += others.slice(0, 4).map((r) => card(r, "is-other")).join("");
  }
  list.innerHTML = html;
  empty.hidden = matches.length > 0 || others.length > 0;

  const names = matches.map((r) => r.project.name);
  const msg = root.querySelector("#finder-lead-form-message, #finder-shortlist-form textarea[name='message']")
    || document.querySelector("#finder-lead-form-message");
  if (msg) {
    const loc = answers.base || "not specified";
    const purpose = PURPOSE_LABEL[answers.purpose] || answers.purpose || "";
    msg.value = `Please send me this shortlist from the Find your project tool.\nBased in: ${loc}${purpose ? `\nPurpose: ${purpose}` : ""}\nProjects: ${names.join(", ") || "none yet"}.`;
  }
}

function updateFx(root) {
  const amount = parseFloat(root.querySelector("#fx-amount")?.value || "0");
  const code = root.querySelector("#fx-currency")?.value || "USD";
  const rate = RATES.find((r) => r.code === code);
  const out = root.querySelector("#fx-result");
  if (!out || !rate) return;
  if (!amount || amount <= 0) {
    out.textContent = `Estimate: 1 ${rate.code} ≈ ₱${rate.perPhp}. Rates are approximate, rounded, and not a live quote.`;
    return;
  }
  const php = amount * rate.perPhp;
  out.textContent = `About ${formatPhp(php)} (₱${Math.round(php).toLocaleString("en-PH")}). Based on 1 ${rate.code} ≈ ₱${rate.perPhp}. Estimate only — not a live quote.`;
}

function showStep(root, step) {
  root.querySelectorAll(".finder-step").forEach((el) => {
    const n = Number(el.getAttribute("data-step"));
    el.hidden = n !== step;
  });
  const total = 7;
  const progress = root.querySelector("#finder-progress");
  if (progress) progress.textContent = step <= total ? `Step ${step} of ${total}` : "Your shortlist";
  root.querySelectorAll(".finder-nav-btn").forEach((btn) => {
    const action = btn.getAttribute("data-action");
    if (action === "back") btn.hidden = step <= 1;
    if (action === "next") btn.hidden = step >= 7;
    if (action === "see") btn.hidden = step !== 7;
  });
  const resultsWrap = root.querySelector("#finder-results-wrap");
  if (resultsWrap) resultsWrap.hidden = step !== 8;
}

function answersFrom(form) {
  return {
    base: selectedValue(form, "base"),
    purpose: selectedValue(form, "purpose"),
    region: selectedValue(form, "region"),
    type: selectedValue(form, "type"),
    budget: selectedValue(form, "budget"),
    timing: selectedValue(form, "timing"),
    priorities: selectedValues(form, "priority"),
  };
}

export function initFinder(root, projects, base) {
  const form = root.querySelector("#finder-form");
  if (!form) return;
  let step = 1;
  showStep(root, step);
  updateFx(root);

  root.querySelector("#fx-amount")?.addEventListener("input", () => updateFx(root));
  root.querySelector("#fx-currency")?.addEventListener("change", () => updateFx(root));

  root.querySelectorAll(".finder-nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const action = btn.getAttribute("data-action");
      if (action === "back") {
        step = Math.max(1, step - 1);
        showStep(root, step);
        return;
      }
      if (action === "next") {
        step = Math.min(7, step + 1);
        showStep(root, step);
        return;
      }
      if (action === "see") {
        const answers = answersFrom(form);
        const ranked = projects.map((p) => scoreProject(p, answers));
        renderResults(root, ranked, answers, base);
        step = 8;
        showStep(root, step);
        root.querySelector("#finder-results-wrap")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  });
}
