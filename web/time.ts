// Wall-clock values stay local. Server timestamps with a Z remain explicitly UTC.
export function displayTime(value = "") {
  const match =
    /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d:\d\d)(?::\d\d(?:\.\d+)?)?(Z|[+-]\d\d:\d\d)?)?$/.exec(
      value,
    );
  if (!match) return value;
  const [, year, month, day, time, zone] = match;
  return [day + "/" + month + "/" + year, time, zone === "Z" ? "UTC" : zone]
    .filter(Boolean)
    .join(" ");
}
export function parseTime(input: string) {
  const match = /^(\d\d)[/ ](\d\d)[/ ](\d{4})\s+(\d\d):(\d\d)$/.exec(
    input.trim(),
  );
  if (!match) return null;
  const [, day, month, year, hour, minute] = match;
  const value = year + "-" + month + "-" + day + "T" + hour + ":" + minute;
  const date = new Date(value);
  if (
    date.getFullYear() !== Number(year) ||
    date.getMonth() + 1 !== Number(month) ||
    date.getDate() !== Number(day) ||
    date.getHours() !== Number(hour) ||
    date.getMinutes() !== Number(minute)
  )
    return null;
  return value;
}
