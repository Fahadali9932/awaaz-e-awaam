/**
 * V30.1 review-only routing guard. This is not a new classifier and never
 * adds a department to automatic routing. Independent domain mentions can
 * be false positives (e.g. landmarks or consequences), so all additional
 * signals are exclusively for manual triage, not confirmed faults.
 */
export type CivicDepartment = 'kelectric' | 'kwsc' | 'ssgc' | 'kmc' | 'sswmb' | 'sbca';
const allowed = new Set<CivicDepartment>(['kelectric','kwsc','ssgc','kmc','sswmb','sbca']);
const signals: ReadonlyArray<readonly [CivicDepartment, RegExp]> = [
  ['kelectric', /\b(?:bijli|bijlee|bejli|bigli|bjli|bjl|electricity|k[\s-]?electric|power\s*(?:outage|supply|cut)|light|voltage|transform(?:er|r)|trnsfrmr|feeder|load\s*shedding|taar|wire|khamba|current|sparking)\b/i],
  ['kwsc', /\b(?:paani|pani|pni|water|kw&?sc|sewer(?:age)?|sewage|gutter|gatar|gutar|gutr|manhole|tanki|water\s*board|drinking\s*water)\b/i],
  ['ssgc', /\b(?:gas|gass|gaas|gss|ssgc|sui\s*gas|chulh[aeo]|choolh[aeo]|chula|stove|gas\s*meter|regulator)\b/i],
  // A named road alone is usually the location of another complaint.
  ['kmc', /\b(?:potholes?|khadd[aeoy]|khadday|gaddh?[aeoy]|gaddhay|street\s*lights?|footpath|foot\s*path|flyover|underpass|barsati\s*nal[ae]|stormwater|asphalt|(?:road|sarak|sadak|srk|sark|bridge|pul)\s+(?:bhi\s+|bilkul\s+|ka\s+|ki\s+|bohot\s+|bht\s+|pur[ia]\s+|ab\s+|se\s+){0,4}(?:toot\w*|tut\w*|toti|kharab|khrab|damage\w*|dhans\w*|repair|block\w*|gaddh?\w*|khadd\w*|unsafe|crack\w*)|(?:road|sarak|sadak|srk|sark)\s+(?:par|pe|per|mein|me)\s+(?:bohot\s+|bht\s+|bare?\s+|gehre?\s+|kai\s+|bade?\s+|itne\s+|bohat\s+){0,5}(?:gaddh?\w*|khadd\w*|potholes?))\b/i],
  ['sswmb', /\b(?:kachr[aeoy]|kachray|kachrey|kooda|kuda|kura|garbage|trash|waste|sswmb|dust\s*bin|dumpster|dumper|murda\s*janwar|dead\s*animal|safai\s*(?:wala|wal[ae]|gari|gaari|staff)|sweeper|kachra\s*kundi)\b/i],
  ['sbca', /\b(?:sbca|building|bldng|bldg|imarat|emarat|plaza|construction|illegal\s*(?:construction|building|floor)|chhat|roof|deewar|diwar|wall|daraar|darar|draren|cracks?|girne\s*wali)\b/i],
];
export const V30_1_GUARD_POLICY = 'v30_1_review_only_domain_guard';
export type GuardResult = {
  hold: boolean;
  reason: 'THREE_OR_MORE_POSSIBLE_DOMAINS' | 'MULTIPLE_ISSUES_DECLARED' | 'INVALID_CLASSIFIER_OUTPUT' | null;
  selectedDepartments: CivicDepartment[];
  reviewCandidates: CivicDepartment[];
  autoDepartments: CivicDepartment[];
};
function canonicalize(input: string): string {
  return input.normalize('NFKC').toLowerCase()
    .replace(/\b(bijli|bijlee|bejli|bigli|bjl|gas|gass|pani|paani|pni|kachra)(nahi|nhi|nai|ni|band|gayab)\b/g, '$1 $2')
    .replace(/\b(road|sarak|sadak|gutter|transformer|building|imarat)(kharab|khrab|toot|choke|leak)\b/g, '$1 $2')
    .replace(/\b(aur|bhi|alag)(bijli|gas|pani|paani|kachra|road|gutter|building)\b/g,'$1 $2')
    .replace(/\b(street)\s*light\b/g, 'streetlight');
}
export function applyV30_1RoutingGuard(
  rawText: string,
  classifierDepartments: readonly unknown[],
  clarificationDetails?: string,
): GuardResult {
  const selected = [...new Set(classifierDepartments.filter((d): d is CivicDepartment =>
    typeof d === 'string' && allowed.has(d as CivicDepartment)))];
  const invalid = classifierDepartments.some(d => typeof d !== 'string' || !allowed.has(d as CivicDepartment));
  const text = canonicalize(rawText + (clarificationDetails ? '\n' + clarificationDetails : ''));
  const evidence = new Set<CivicDepartment>(selected);
  for (const [department, pattern] of signals) {
    const projection = department === 'kelectric' ? text.replace(/\bstreetlights?\b/g,' ')
      : department === 'kmc' ? text.replace(/\bstreetlights?\b/g,'street lights')
      : text;
    if (pattern.test(projection)) evidence.add(department);
  }
  const explicitCount = /\b(?:teen|3|char|chaar|4|paanch|5|chhe|6)\s+(?:(?:alag|mukhtalif|bare|baray|independent|separate)\s+){0,3}(?:masl[aeoy]|maslay|shikayat(?:ain|en)?|issues?|problems?|faults?|nuqs)\b/i.test(text);
  const reason = invalid ? 'INVALID_CLASSIFIER_OUTPUT' : evidence.size > 2 ? 'THREE_OR_MORE_POSSIBLE_DOMAINS'
    : explicitCount ? 'MULTIPLE_ISSUES_DECLARED' : null;
  const hold = reason !== null;
  return {hold, reason, selectedDepartments:selected, reviewCandidates:[...evidence].sort(),
    autoDepartments: hold ? [] : selected};
}
