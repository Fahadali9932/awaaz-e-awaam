// Deliberately coarse and derived from untrusted User-Agent text. No raw
// fingerprint, IP address or exact location is stored in security activity.
export function describeDevice(header:string|null):string {
  const ua=(header??'').slice(0,512);
  if(!ua)return 'Unknown device';
  const browser=/Edg(?:A|iOS)?\//i.test(ua)?'Edge':/OPR\//i.test(ua)?'Opera':/SamsungBrowser\//i.test(ua)?'Samsung Internet':/(?:Firefox|FxiOS)\//i.test(ua)?'Firefox':/(?:Chrome|CriOS)\//i.test(ua)?'Chrome':/Safari\//i.test(ua)?'Safari':'Unknown browser';
  const os=/Android/i.test(ua)?'Android':/iPhone|iPad|iPod/i.test(ua)?'iOS':/Windows/i.test(ua)?'Windows':/Macintosh|Mac OS/i.test(ua)?'macOS':/CrOS/i.test(ua)?'ChromeOS':/Linux/i.test(ua)?'Linux':'Unknown OS';
  return browser+' · '+os;
}
