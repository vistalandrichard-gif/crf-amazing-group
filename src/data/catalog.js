import catalog from "./projects.json";
import handoverData from "./handover.json";
import { withBase } from "../utils/paths.js";

export const projects = catalog.projects;

export function imgSrc(file) {
  if (!file) return "";
  if (/^(https?:)/i.test(file)) return file;
  if (file.startsWith("/images/") || file.startsWith("/")) return withBase(file);
  return withBase(`/images/projects/${file}`);
}

export function inquireHref(projectName, channel = "whatsapp") {
  const text = `Hi Crystal, I'm inquiring about ${projectName}.`;
  if (channel === "email") {
    const subject = encodeURIComponent(`Inquiry: ${projectName}`);
    return `mailto:crystalflores.rpmmc@gmail.com?subject=${subject}&body=${encodeURIComponent(text)}`;
  }
  return `https://wa.me/639776821438?text=${encodeURIComponent(text)}`;
}

/** Keep only Ready for Occupancy towers; drop pre-selling text. */
export function rfoTowers(status) {
  if (!status) return [];
  return status
    .split(/;/)
    .map((s) => s.trim())
    .filter((s) => /ready for occupancy/i.test(s))
    .map((s) => {
      const m = s.match(/Tower\s+[A-Z0-9]+/i);
      return m ? m[0].replace(/^tower/i, "Tower") : null;
    })
    .filter(Boolean);
}

export function rfoLabel(status) {
  const towers = rfoTowers(status);
  if (towers.length === 0) return "Ready for occupancy";
  if (towers.length === 1) return `${towers[0]}, ready for occupancy`;
  if (towers.length === 2) return `${towers[0]} and ${towers[1]}, ready for occupancy`;
  return `${towers.slice(0, -1).join(", ")}, and ${towers.at(-1)}, ready for occupancy`;
}


export function handoverEntries() {
  const list = handoverData.releases || [];
  return list
    .filter((entry) => entry && (entry.published === true || entry.sample === true))
    .map((entry) => {
      const project = entry.slug ? projects.find((p) => p.slug === entry.slug) : null;
      const photo = entry.photo
        ? imgSrc(entry.photo)
        : project?.hero?.file
          ? imgSrc(project.hero.file)
          : "";
      const body = (entry.body || "").trim();
      const paragraphs = body
        ? body.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean)
        : [entry.note].filter(Boolean);
      return {
        project: entry.project || project?.name || "",
        slug: entry.slug || project?.slug || "",
        tower_or_unit: entry.tower_or_unit || "",
        location: entry.location || project?.city || project?.location || "",
        release_date: entry.release_date || "",
        photo,
        photoWidth: entry.photo ? undefined : project?.hero?.width,
        photoHeight: entry.photo ? undefined : project?.hero?.height,
        caption: entry.caption || "",
        headline: entry.headline || "",
        paragraphs,
        note: entry.note || "",
        sample: Boolean(entry.sample),
        published: entry.published !== false,
      };
    });
}

export function rfoReleases() {
  return projects.filter((p) => p.is_rfo);
}

export const heroSlides = [
  {
    src: withBase("/images/hero/amisa-clubhouse.webp"),
    width: 2200,
    height: 1238,
    alt: "",
  },
  {
    src: withBase("/images/hero/galleria-pool-night.webp"),
    width: 1652,
    height: 825,
    alt: "",
  },
  {
    src: withBase("/images/hero/westin-lobby.webp"),
    width: 1980,
    height: 1532,
    alt: "",
  },
  {
    src: withBase("/images/hero/aurora-lounge.webp"),
    width: 2200,
    height: 1467,
    alt: "",
  },
];

export function cities() {
  return [...new Set(projects.map((p) => p.city).filter(Boolean))].sort();
}

export function featured() {
  const prefer = [
    "aurora-escalades",
    "mira",
    "le-pont-residences",
    "the-trion-towers",
    "galleria-residences-cebu",
    "amisa-private-residences",
  ];
  const map = Object.fromEntries(projects.map((p) => [p.slug, p]));
  return prefer.map((s) => map[s]).filter(Boolean);
}

export function bySlug(slug) {
  return projects.find((p) => p.slug === slug);
}

export function typeLabel(type) {
  return type === "house-and-lot" ? "House and lot" : "Condominium";
}


export function mapEmbedSrc(project) {
  const m = project?.details?.map || {};
  if (m.lat != null && m.lng != null) {
    return `https://www.google.com/maps?q=${m.lat},${m.lng}&hl=en&z=15&output=embed`;
  }
  const q = encodeURIComponent(m.query || `${project.name}, ${project.location}, Philippines`);
  return `https://www.google.com/maps?q=${q}&hl=en&z=15&output=embed`;
}

export function mapOpenHref(project) {
  const m = project?.details?.map || {};
  if (m.lat != null && m.lng != null) {
    return `https://www.google.com/maps/search/?api=1&query=${m.lat},${m.lng}`;
  }
  const q = encodeURIComponent(m.query || `${project.name}, ${project.location}, Philippines`);
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}

export function parsePriceRange(price) {
  if (!price) return { min: null, max: null };
  const nums = [...String(price).matchAll(/([0-9]+(?:\.[0-9]+)?)\s*M/gi)].map((m) =>
    Math.round(parseFloat(m[1]) * 1_000_000)
  );
  if (!nums.length) return { min: null, max: null };
  return { min: Math.min(...nums), max: Math.max(...nums) };
}

export const REGION_BY_CITY = {
  "Pasig City": "metro-manila",
  "Quezon City": "metro-manila",
  "Mandaluyong City": "metro-manila",
  "Taguig City": "metro-manila",
  "Parañaque City": "metro-manila",
  Cainta: "metro-manila",
  "Cebu City": "cebu",
  "Mandaue City": "cebu",
  "Lapu-Lapu City": "cebu",
  "General Santos City": "mindanao",
  "Capas, Tarlac": "north-luzon",
  "Baliwag City": "north-luzon",
  "Lipa City": "south-luzon",
};

export function regionOf(project) {
  return REGION_BY_CITY[project.city] || "other";
}

export function finderTags(project) {
  const tags = new Set();
  const landmarks = project.details?.landmarks || [];
  for (const lm of landmarks) {
    const cat = `${lm.category || ""} ${lm.name || ""}`.toLowerCase();
    if (cat.includes("school")) tags.add("schools");
    if (cat.includes("hospital")) tags.add("hospitals");
    if (cat.includes("commercial") || cat.includes("mall") || cat.includes("estancia") || cat.includes("megamall")) {
      tags.add("malls");
    }
    if (cat.includes("airport")) tags.add("airport");
  }
  const blob = `${project.location || ""} ${project.details?.address || ""} ${project.details?.overview || ""}`.toLowerCase();
  if (blob.includes("bridgetowne") || blob.includes("bgc") || blob.includes("bonifacio global") || blob.includes("ortigas")) {
    tags.add("hotspot");
  }
  return [...tags];
}


export function unitTypesFor(project) {
  const fromDetails = (project?.details?.units || []).map((u) => u?.type).filter(Boolean);
  const fromFacts = project?.facts?.unit_types || [];
  const seen = new Set();
  const out = [];
  for (const typ of [...fromDetails, ...fromFacts]) {
    const key = String(typ).toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(typ);
  }
  return out;
}

export function inquiryProjectData() {
  return Object.fromEntries(
    projects.map((p) => [
      p.name,
      {
        location: p.details?.address || p.location || "",
        units: unitTypesFor(p),
      },
    ])
  );
}


/** Latest launches and available projects for the home hero. SYNC first, then other official pre-selling or mixed-status projects. */
export const HERO_PROJECT_SLUGS = [
  "sync",
  "le-pont-residences",
  "mira",
  "the-sapphire-bloc",
  "woodsville-crest",
  "amisa-private-residences",
  "sierra-valley-gardens",
];

export function heroProjects() {
  const map = Object.fromEntries(projects.map((p) => [p.slug, p]));
  return HERO_PROJECT_SLUGS.map((s) => map[s]).filter(Boolean);
}

export function statusLabel(project) {
  if (project?.details?.turnover_status) return project.details.turnover_status;
  if (project?.is_rfo && project?.is_preselling) return "Ready for occupancy and pre-selling";
  if (project?.is_rfo) return "Ready for occupancy";
  if (project?.is_preselling) return "Pre-selling";
  return "";
}

export function startsAtLabel(project) {
  const price = project?.details?.price_range || project?.facts?.price || "";
  const { min } = parsePriceRange(price);
  if (min == null) return null;
  const m = min / 1_000_000;
  const num = Number.isInteger(m) ? String(m) : (Math.round(m * 10) / 10).toString();
  return `Starts at ₱${num}M`;
}
