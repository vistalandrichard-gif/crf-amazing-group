/** Map an amenity name to a Lucide-style icon key. */
export function amenityIconKey(name) {
  const t = String(name || "").toLowerCase();
  if (/pool|swim|lap pool|kiddie pool/.test(t)) return "pool";
  if (/gym|fitness|yoga|dance|wellness center/.test(t)) return "gym";
  if (/play|playground|playscape|kids|kiddie(?! pool)|day care|daycare/.test(t)) return "playground";
  if (/garden|landscape|park|picnic|sky garden|open landscaped/.test(t)) return "garden";
  if (/lounge|lobby|reception/.test(t)) return "lounge";
  if (/function|meeting room|conference/.test(t)) return "function";
  if (/theatre|theater|cinema/.test(t)) return "theatre";
  if (/jogging|trail|path|track/.test(t)) return "jog";
  if (/gate|guard|security|dropoff|drop-off|drop off/.test(t)) return "security";
  if (/parking|car park/.test(t)) return "parking";
  if (/retail|commercial|shop/.test(t)) return "retail";
  if (/clubhouse/.test(t)) return "clubhouse";
  if (/court|tennis|basketball|badminton/.test(t)) return "court";
  if (/grill|bbq|barbecue/.test(t)) return "grill";
  if (/game room|games/.test(t)) return "games";
  if (/prayer|chapel|church|hall/.test(t) && !/function/.test(t)) return "prayer";
  if (/pet/.test(t)) return "pet";
  if (/elevator|lift/.test(t)) return "lift";
  if (/spa|sauna/.test(t)) return "spa";
  if (/deck|sky deck/.test(t)) return "deck";
  if (/business/.test(t)) return "business";
  return "default";
}
