/** Format an optional Date as a reader-facing day, or empty if missing. */
export function formatDate(value) {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Manila",
  }).format(d);
}

export function publishedOnly(entries) {
  return (entries || []).filter((e) => e.data?.published === true);
}

export function byDateThenTitle(a, b) {
  const ad = a.data.date ? a.data.date.getTime() : 0;
  const bd = b.data.date ? b.data.date.getTime() : 0;
  if (bd !== ad) return bd - ad;
  return String(a.data.title || "").localeCompare(String(b.data.title || ""));
}

export function sortTeam(entries) {
  return [...entries].sort((a, b) => {
    const o = (a.data.order ?? 100) - (b.data.order ?? 100);
    if (o !== 0) return o;
    return String(a.data.name || "").localeCompare(String(b.data.name || ""));
  });
}
