/** Plain names for Search Console's codes. Unknown codes are shown as Google sends them. */
const DEVICES: Record<string, string> = { DESKTOP: "Computer", MOBILE: "Phone", TABLET: "Tablet" };
export const deviceName = (code: string) => DEVICES[code.toUpperCase()] ?? code;

const APPEARANCE: Record<string, string> = {
  AMP_BLUE_LINK: "Fast mobile page (AMP)",
  AMP_TOP_STORIES: "Top stories (AMP)",
  BREADCRUMB: "Page path under the title",
  EVENT: "Event details",
  FAQ_RICH_RESULT: "Questions and answers",
  JOB_LISTING: "Job listing",
  MERCHANT_LISTINGS: "Product listing",
  PRODUCT_SNIPPETS: "Product details",
  RECIPE_RICH_RESULT: "Recipe",
  REVIEW_SNIPPET: "Star rating",
  SITELINKS: "Extra links under the result",
  TRANSLATED_RESULT: "Translated result",
  VIDEO: "Video",
  WEBLITE: "Light page",
};
export const appearanceName = (code: string) =>
  APPEARANCE[code] ?? code.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

/** Search Console uses three-letter country codes. The common ones get their English name. */
const ISO3_TO_2: Record<string, string> = {
  usa: "US", can: "CA", mex: "MX", gbr: "GB", irl: "IE", aus: "AU", nzl: "NZ", ind: "IN", pak: "PK", bgd: "BD",
  phl: "PH", idn: "ID", mys: "MY", sgp: "SG", tha: "TH", vnm: "VN", chn: "CN", hkg: "HK", twn: "TW", jpn: "JP",
  kor: "KR", deu: "DE", fra: "FR", esp: "ES", prt: "PT", ita: "IT", nld: "NL", bel: "BE", che: "CH", aut: "AT",
  swe: "SE", nor: "NO", dnk: "DK", fin: "FI", pol: "PL", cze: "CZ", rou: "RO", hun: "HU", grc: "GR", tur: "TR",
  rus: "RU", ukr: "UA", isr: "IL", are: "AE", sau: "SA", qat: "QA", egy: "EG", mar: "MA", nga: "NG", ken: "KE",
  zaf: "ZA", gha: "GH", bra: "BR", arg: "AR", chl: "CL", col: "CO", per: "PE", ven: "VE", dom: "DO", pri: "PR",
  jam: "JM", cub: "CU", gtm: "GT", hnd: "HN", slv: "SV", cri: "CR", pan: "PA", afg: "AF", irn: "IR", irq: "IQ",
};
const regions = new Intl.DisplayNames(["en"], { type: "region" });
export function countryName(code: string) {
  const iso2 = ISO3_TO_2[code.toLowerCase()];
  if (!iso2) return code.toUpperCase();
  try { return regions.of(iso2) ?? code.toUpperCase(); } catch { return code.toUpperCase(); }
}
