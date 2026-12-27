/**
 * The trip screens' sentences in Hindi: the same rules as lib/plan/copy.ts
 * (never promise "safe" or "clean air", always name the basis). Read them
 * through planCopy("hi"), never directly from a component.
 */
import type { AqiCategory } from "../../types/air-quality";
import { CLEAN_DAY_AQI } from "../design/tokens";
import { DENSE_FOG_VISIBILITY_M, FOG_VISIBILITY_M, FORECAST_MAX_AGE_H, HIGH_EVIDENCE, LEAVE_LATER_HOURS, MEDIUM_EVIDENCE, METRO_NEAR_KM, type TripMode } from "./config";
import { clock, type PlanWords } from "./copy";
import type { FogResult } from "./fog";
import type { AqiSummary, EvidenceLevel, FogLevel, RouteProvider, SchoolActivity } from "./types";
import type { WhatIfVerdict } from "./whatif";

export const AQI_NAMES: Record<AqiCategory, string> = {
  Good: "अच्छी", Satisfactory: "संतोषजनक", Moderate: "मध्यम", Poor: "खराब", "Very Poor": "बहुत खराब", Severe: "गंभीर",
};

export const partOfDay = (h24: number) => (h24 < 4 ? "रात" : h24 < 12 ? "सुबह" : h24 < 16 ? "दोपहर" : h24 < 20 ? "शाम" : "रात");

/** `m` whole minutes: "20 मिनट", "1 घंटा 40 मिनट", "2 घंटे". */
export function duration(m: number): string {
  if (m < 60) return `${m} मिनट`;
  const h = Math.floor(m / 60);
  return `${h} ${h === 1 ? "घंटा" : "घंटे"}${m % 60 ? ` ${m % 60} मिनट` : ""}`;
}

export const NO_RELIABLE_READING = "भरोसेमंद रीडिंग नहीं है";

export function headline(category: string | null, forecastFor: string | null): string {
  if (!category) return NO_RELIABLE_READING;
  return forecastFor ? `रास्ते में हवा ${category} रहेगी (${forecastFor} का पूर्वानुमान)` : `रास्ते में हवा ${category} है`;
}

const RIDE: Record<Exclude<TripMode, "metro" | "walk">, string> = { bus: "बस", auto: "ऑटो", twowheeler: "दोपहिया", car: "कार" };

export function mask(minutes: number, mode: TripMode, metroRide: boolean): string {
  if (mode === "metro" && metroRide) return `मेट्रो तक आने-जाने में ${minutes} मिनट पैदल चलते समय N95 मास्क पहनें`;
  if (mode === "metro" || mode === "walk") return `${minutes} मिनट पैदल चलते समय N95 मास्क पहनें`;
  return `${RIDE[mode]} के ${minutes} मिनट के सफ़र में N95 मास्क पहनें`;
}
export const enclosed = (from: string, to: string, km: number) => `मेट्रो से जाएँ: ${from} और ${to} स्टेशन दोनों छोर से ${km} किमी के भीतर हैं`;
export const leaveLater = (at: string, levels: number) => `${at} निकलें? हवा ${levels === 1 ? "एक स्तर" : `${levels} स्तर`} बेहतर हो सकती है (पूर्वानुमान)`;

export function fog(level: FogLevel, until: string | null): string {
  const till = until ? `${until} तक ` : "";
  switch (level) {
    case "dense": return `${till}घना कोहरा: सड़क पार करते समय ध्यान रखें; बसें धीमी हो सकती हैं`;
    case "fog": return `${till}कोहरा: सड़क पर ध्यान रखें`;
    case "clear": return "कोहरे की संभावना नहीं है";
    case "unknown": return "कोहरे का पूर्वानुमान उपलब्ध नहीं है";
  }
}

export function evidence(level: EvidenceLevel, stations: number, age: string, radiusKm: number, dataUnavailable: boolean): string {
  if (level === "high" || level === "medium") return `रास्ते के ${stations} स्टेशन, रीडिंग ${age} पुरानी`;
  if (level === "low") return `रास्ते के कुछ हिस्से के ${radiusKm} किमी के भीतर कोई ताज़ा स्टेशन नहीं`;
  return dataUnavailable ? "हवा का लाइव डेटा अभी उपलब्ध नहीं है" : "आपके रास्ते के लिए कोई रीडिंग नहीं";
}

const SCHOOL: Record<SchoolActivity, string> = {
  ok: "आज बाहर PE: ठीक है",
  "ok-limit-asthma": "आज बाहर PE: ठीक है; दमा वाले बच्चों के लिए कड़ी कसरत कम रखें",
  "hard-indoors": "आज बाहर PE: कड़ी कसरत अंदर कराएँ",
  "all-indoors": "आज बाहर PE: अंदर कराएँ",
};
export const schoolText = (a: SchoolActivity | null) => (a ? SCHOOL[a] : `आज बाहर PE: ${NO_RELIABLE_READING}`);
export const SCHOOL_NOTE = "दिल्ली के GRAP आदेश लागू हों तो वही मान्य हैं।";

const basisHi = { now: "स्टेशन", forecast: "पूर्वानुमान", clean: "उदाहरण" } as const;
export const smog = (pm25: number, basis: keyof typeof basisHi) => `रास्ते में PM2.5 ${pm25} µg/m³ (${basisHi[basis]})`;
export const visibility = (m: number) => `दृश्यता ${m >= 1000 ? `${(m / 1000).toFixed(m >= 10_000 ? 0 : 1)} किमी` : `${m} मी`} (पूर्वानुमान)`;

export const reasons: PlanWords["reasons"] = {
  air(worst: AqiSummary, average: AqiSummary, minutes: number, level: EvidenceLevel, forecastFor: Date | null) {
    const basis = level === "high" ? `${HIGH_EVIDENCE.radiusKm} किमी के भीतर के स्टेशन से` : `${MEDIUM_EVIDENCE.radiusKm} किमी के भीतर के स्टेशनों से`;
    const when = forecastFor ? `, ${clock(forecastFor, "hi")} का पूर्वानुमान` : "";
    return `रास्ते में सबसे ज़्यादा AQI ${worst.aqi} (${AQI_NAMES[worst.category]}); ${duration(Math.round(minutes))} का औसत ${average.aqi}, ${basis}${when}।`;
  },
  open(openMinutes: number, totalMinutes: number) {
    if (openMinutes <= 0) return "पूरी यात्रा बंद जगह में है।";
    if (Math.round(openMinutes) >= Math.round(totalMinutes)) return `पूरे ${duration(Math.round(totalMinutes))} खुली हवा में हैं।`;
    return `${duration(Math.round(totalMinutes))} में से ${duration(Math.max(1, Math.round(openMinutes)))} खुली हवा में हैं।`;
  },
  maskGiven: "N95 मास्क: हवा खराब या उससे बदतर है और यात्रा का कुछ हिस्सा खुले में है।",
  maskEnclosed: "मास्क की सलाह नहीं: पूरी यात्रा बंद जगह में है।",
  maskBelowPoor: "मास्क की सलाह नहीं: रास्ते की हवा 'खराब' स्तर से बेहतर है।",
  enclosedGiven: `मेट्रो का सुझाव: दोनों छोर से ${METRO_NEAR_KM} किमी के भीतर स्टेशन है।`,
  enclosedNoStations: `मेट्रो का सुझाव नहीं: दोनों छोर से ${METRO_NEAR_KM} किमी के भीतर स्टेशन नहीं है।`,
  enclosedAlready: "साधन बदलने की ज़रूरत नहीं: आप पहले से बंद साधन में हैं।",
  leaveLaterGiven: (hours: number, aqi: number, category: AqiCategory) => `${hours} घंटे बाद निकलने पर रास्ते का पूर्वानुमान AQI ${aqi} (${AQI_NAMES[category]}) है।`,
  leaveLaterNone: `अगले ${Math.max(...LEAVE_LATER_HOURS)} घंटे के पूर्वानुमान में निकलने का इससे बेहतर समय नहीं है।`,
  leaveLaterOldForecast: `समय की सलाह नहीं: पूर्वानुमान ${FORECAST_MAX_AGE_H} घंटे से पुराना है या उपलब्ध नहीं है।`,
  noAdvice: (level: EvidenceLevel) =>
    level === "low"
      ? `सलाह नहीं: रास्ते के कुछ हिस्से के ${MEDIUM_EVIDENCE.radiusKm} किमी के भीतर पिछले ${MEDIUM_EVIDENCE.maxAgeMin / 60} घंटे की कोई स्टेशन रीडिंग नहीं है।`
      : "सलाह नहीं: रास्ते के कुछ हिस्से की कोई रीडिंग नहीं है।",
  estimate: (aqi: number, category: AqiCategory, basis: "model" | "far-stations") =>
    basis === "model"
      ? `सिर्फ़ मॉडल का अनुमान: AQI ${aqi} (${AQI_NAMES[category]}), CAMS मॉडल (~45 किमी ग्रिड) से। सलाह में इस्तेमाल नहीं।`
      : `सिर्फ़ अनुमान: AQI ${aqi} (${AQI_NAMES[category]}), ${MEDIUM_EVIDENCE.radiusKm} किमी से दूर के स्टेशनों से। सलाह में इस्तेमाल नहीं।`,
  dataUnavailable: "हवा का लाइव डेटा अभी उपलब्ध नहीं है, इसलिए कोई रीडिंग या सलाह नहीं है।",
  fog: (f: FogResult) =>
    f.level === "unknown"
      ? "कोहरा: यात्रा के समय की दृश्यता का पूर्वानुमान उपलब्ध नहीं है।"
      : `कोहरा: यात्रा के दौरान सबसे कम दृश्यता का पूर्वानुमान ${f.minVisibilityM} मी है (${FOG_VISIBILITY_M} मी से कम कोहरा, ${DENSE_FOG_VISIBILITY_M} मी से कम घना कोहरा)।`,
  fogSeparate: "कोहरा मौसम का पूर्वानुमान है और अलग दिखाया जाता है: इससे AQI नहीं बदलता।",
  route: (provider: RouteProvider) => (provider === "amazon-location" ? "रास्ता और समय Amazon Location Service से।" : "रास्ता सीधी रेखा का अनुमान है; समय लगभग है।"),
  leaveAdjusted: "निकलने का समय बीत चुका है, इसलिए यह अभी निकलने के लिए है।",
  samePlace: "शुरुआत और मंज़िल एक ही जगह हैं।",
  metroWalkOnly: "दोनों छोर एक ही मेट्रो स्टेशन के पास हैं (या स्टेशन पता नहीं), इसलिए यह पैदल यात्रा है।",
};

export const MAP_TEXT: PlanWords["MAP_TEXT"] = {
  unavailable: "इस ब्राउज़र में नक्शा उपलब्ध नहीं है।", heading: "मध्य दिल्ली का नक्शा", from: "से", to: "तक",
  loading: "आपकी यात्रा लोड हो रही है…", failed: "यात्रा लोड नहीं हो सकी", noTrip: "यात्रा देखने के लिए /app?from=lat,lon&to=lat,lon खोलें",
  legendTitle: "नक्शे पर", smog: "धुंध", smogKey: "भूरी धुंध और कण", fog: "कोहरा", fogKey: "हल्का धूसर परदा",
  route: "आपका रास्ता", routeKey: "हर जगह की हवा के रंग में", noReading: "PM2.5 की भरोसेमंद रीडिंग नहीं", fogUnknown: "कोहरे का पूर्वानुमान उपलब्ध नहीं",
  compareLabel: "रास्ते की हवा की तुलना करें", later: "आज बाद में", clean: "साफ़ दिन", today: "आज", now: "अभी",
  cleanValue: `साफ़ दिन (AQI ${CLEAN_DAY_AQI})`, cleanNote: `AQI ${CLEAN_DAY_AQI} का उदाहरण, पूर्वानुमान नहीं`, laterOvernight: "अगले घंटे",
  noComparison: "तुलना के लिए रीडिंग नहीं", illustration: "उदाहरण", stationSource: "स्टेशन", fogSource: "Open-Meteo", airSource: "CAMS + स्टेशन",
  forecast: "पूर्वानुमान", test: "टेस्ट डेटा", unknownAge: "समय उपलब्ध नहीं",
};

export const PHONE: PlanWords["PHONE"] = {
  title: "ClearAir — दिल्ली यात्रा प्लानर", description: "दिल्ली में अपनी यात्रा की हवा और दृश्यता देखें।",
  brand: "ClearAir", city: "मध्य दिल्ली", compare: "तुलना करें", back: "यात्रा पर वापस",
  office: "दफ़्तर", school: "स्कूल", saveOffice: "दफ़्तर सहेजें", saveSchool: "स्कूल सहेजें",
  saveAs: "यह मंज़िल सहेजें", saved: "सहेजी जगहें", change: "सहेजी जगह बदलें",
  from: "शुरुआत की जगह", to: "मंज़िल", gps: "मेरी लोकेशन", pin: "नक्शे का पिन",
  choose: "जगह चुनें", pick: "नक्शे पर चुनें", locate: "मेरी लोकेशन इस्तेमाल करें",
  origin: "आप कहाँ से चल रहे हैं?", destination: "आप कहाँ जा रहे हैं?",
  locating: "लोकेशन ढूँढ रहे हैं…", chooseFrom: "नक्शे पर टैप करें या शुरुआत की जगह चुनें।", chooseTo: "नक्शे पर टैप करें या मंज़िल चुनें।",
  outside: "यह नक्शा मध्य दिल्ली का है। नक्शे के अंदर की जगह चुनें।",
  unknown: "भरोसेमंद रीडिंग नहीं", offline: "हवा का डेटा उपलब्ध नहीं", retry: "फिर कोशिश करें",
  noMap: "नक्शा उपलब्ध नहीं। सूची से चुनें।", why: "विवरण", details: "यात्रा का विवरण", close: "बंद करें", stations: "इस्तेमाल हुए स्टेशन",
  reasons: "यह कैसे निकाला", sources: "स्रोत और श्रेय", forecast: "पूर्वानुमान",
  area: "ये रीडिंग आसपास के इलाके की हैं। हर गली का अलग हाल नहीं बता सकतीं।", none: "इस यात्रा के लिए हाल की कोई स्टेशन रीडिंग नहीं है।",
  mode: "यात्रा का साधन", time: "निकलने का समय", now: "अभी निकलें", set: "समय चुनें", india: "भारत का समय",
  aq: "AQI", schoolHours: "स्कूल का समय", tomorrow: "कल", today: "आज", test: "टेस्ट डेटा",
  locationDenied: "लोकेशन नहीं मिली। नीचे शुरुआत की जगह चुनें।", fallback: "यात्रा के लिए सूची से चुनें।", trip: "आपकी यात्रा",
  fogForecast: "दृश्यता का पूर्वानुमान", airForecast: "हवा का पूर्वानुमान", route: "रास्ते का अनुमान",
  mask: "मास्क", enclosed: "बंद साधन", later: "बाद में निकलें", help: "पहले मंज़िल चुनें, फिर उसे दफ़्तर या स्कूल के नाम से सहेजें।",
  changeFrom: "शुरुआत बदलें", changeTo: "मंज़िल बदलें", cancel: "रद्द करें", estimate: "सीधी रेखा का अनुमान", routeService: "Amazon Location",
};

export const MODE_NAMES: Record<TripMode, string> = { walk: "पैदल", metro: "मेट्रो", bus: "बस", auto: "ऑटो", twowheeler: "दोपहिया", car: "कार" };
export const TRUST: PlanWords["TRUST"] = { high: "ज़्यादा भरोसा", medium: "मध्यम भरोसा", low: "कम भरोसा", unavailable: "उपलब्ध नहीं" };

export const JOURNEY: PlanWords["JOURNEY"] = {
  controls: "नियंत्रण", time: "दूसरे समय की हवा", timeNote: "समय चुनते समय चलना रुक जाता है।",
  winter: "सर्दी की धुंध", mistNote: "धुंध की झलक · 100 मी दृश्यता", preview: "यात्रा की झलक", loading: "नक्शे की सड़कें ढूँढ रहे हैं…", exit: "यात्रा पर वापस",
  error: "यहाँ सड़क की झलक उपलब्ध नहीं। मध्य दिल्ली की दो अलग जगहें चुनें।",
  street: "सड़क", follow: "साथ चलें", above: "ऊपर से", rail: "मेट्रो का नज़ारा", play: "चलाएँ", pause: "रोकें", replay: "फिर चलाएँ", speed: "गति", seek: "यात्रा की प्रगति",
  estimate: "अनुमानित रास्ता", road: "मध्य दिल्ली", view: "कैमरा", sample: "रास्ते की हवा", worst: "सबसे ज़्यादा AQI",
  layers: "हवा कैसे दिखाएँ", natural: "प्राकृतिक", particles: "कण", aqiLayer: "AQI",
  naturalNote: "धुंध आपकी यात्रा के PM2.5 के हिसाब से है। असल में यह रोशनी और मौसम पर निर्भर है।", particlesNote: "ज़्यादा बिंदु यानी ज़्यादा महीन धूल।",
  aqiNote: "रास्ते का रंग हर सड़क के सबसे पास की रीडिंग से है।", gap: "इस सड़क के पास रीडिंग नहीं", noReading: "यहाँ भरोसेमंद रीडिंग नहीं",
  worstHere: "यात्रा का सबसे ज़्यादा · यह सड़क तय रास्ते से दूर है", mode: (name: string) => name, metro: "मेट्रो · अनुमानित रास्ता", back: "पूर्वानुमान पर वापस",
  note: "रास्ता एक अनुमान है। जहाँ रीडिंग नहीं है, वहाँ यात्रा की सबसे खराब हवा दिखाते हैं। रास्ता जानने के लिए नेविगेशन ऐप इस्तेमाल करें।",
};

export const WATCH: PlanWords["WATCH"] = {
  connect: "अपनी घड़ी जोड़ें", code: "पेयरिंग कोड", send: "मंज़ूर करें और यात्रा भेजें",
  help: "घड़ी पर ClearAir खोलें और दिखाया गया कोड डालें। सिर्फ़ अपनी घड़ी मंज़ूर करें।", privacy: "घड़ी सिर्फ़ इस यात्रा के गोल किए पिन और साधन सहेजती है, और कुछ नहीं।",
  steps: ["Apple Watch पर ClearAir खोलें।", "अगर उसमें पहले से यात्रा है: Settings → Replace trip।", "घड़ी पर दिखा कोड नीचे डालें।"],
  manage: "घड़ी पर Settings में रिमाइंडर सेट करें। सारांश के लिए Trip → This week देखें। डिसकनेक्ट करने से यात्रा का इतिहास मिट जाता है।",
  gps: "पहले शुरुआत का पिन चुनें। डिवाइस की लोकेशन घड़ी को नहीं भेजी जा सकती।", choose: "शुरुआत का पिन चुनें", email: "ईमेल", password: "पासवर्ड",
  create: "खाता बनाएँ", confirm: "ईमेल की पुष्टि करें", sendCode: "पुष्टि कोड भेजें", accountCode: "ईमेल में आया कोड", back: "साइन इन पर वापस", resend: "कोड फिर भेजें",
  sent: "ईमेल में आया कोड यहाँ डालें। साइन इन के बाद घड़ी का कोड इस्तेमाल होगा।", verified: "ईमेल की पुष्टि हो गई। साइन इन करें और घड़ी का कोड डालकर यात्रा भेजें।",
  passwordHelp: "कम से कम 10 अक्षर: बड़े और छोटे अंग्रेज़ी अक्षर और एक अंक।", accountError: "यह पूरा नहीं हो सका। कनेक्शन जाँचें और फिर कोशिश करें।",
  done: "मंज़ूर हो गया। घड़ी पर यात्रा देखें।", working: "जुड़ रहा है…", failed: "साइन इन और घड़ी का कोड जाँचें, फिर कोशिश करें।", offline: "घड़ी जोड़ने के लिए ClearAir सर्वर चाहिए। कनेक्शन जाँचें।",
};

export const HOME: PlanWords["HOME"] = {
  navigation: "मुख्य मेनू", plan: "यात्रा की योजना बनाएँ", privacy: "लोकेशन भेजने से पहले गोल की जाती है और कभी सहेजी नहीं जाती।", again: "लोकेशन फिर इस्तेमाल करें या जगह चुनें।",
  outside: "आप दिल्ली के बाहर हैं। सूची से शुरुआत की जगह चुनें।", timeout: "लोकेशन मिलने में ज़्यादा समय लगा। नीचे जगह चुनें या फिर कोशिश करें।", edit: "यात्रा बदलें",
  refresh: "ताज़ा करें", preview: "झलक", recenter: "बीच में लाएँ", list: "जगहें", checked: "जाँचा गया", offline: "आप ऑफ़लाइन हैं", reconnect: "यात्रा जाँचने के लिए इंटरनेट से जुड़ें। योजना अब भी बदल सकते हैं।",
  failure: "यात्रा सेवा से संपर्क नहीं हो सका। कनेक्शन जाँचें और फिर कोशिश करें।", missing: "हवा की सलाह के लिए हाल का डेटा कम है। फिर जाँचें या यात्रा बदलें।",
  local: "इस डिवाइस पर", watch: "Apple Watch", storage: "यह ब्राउज़र आपके पिन, जगहें, साधन और निकलने का समय सहेजता है। खोज, GPS लोकेशन या यात्रा की सलाह नहीं सहेजता।",
  remove: "डिवाइस का डेटा हटाएँ", confirm: "डेटा हटाएँ", removed: "आपकी योजना और सहेजी जगहें हटा दी गईं।",
  warning: "इस ब्राउज़र से योजना, सहेजी और हाल की जगहें हटाएँ? जुड़ी हुई घड़ी या आपातकालीन संपर्क नहीं बदलेंगे।", separate: "घड़ी और आपातकालीन संपर्क आपके खाते से जुड़े रहते हैं।",
  watchHint: "पहले शुरुआत और मंज़िल चुनें। फिर घड़ी जोड़ने के लिए यहाँ लौटें।", loadingMap: "दिल्ली का नक्शा लोड हो रहा है…", savedHint: "अगली बार के लिए सहेजने को मंज़िल चुनें।",
  from: "कहाँ से", to: "कहाँ तक", india: "IST", saveAs: "इस नाम से सहेजें",
};

export const PLACES: PlanWords["PLACES"] = {
  home: "घर", custom: "अपना नाम", saveHome: "घर सहेजें", save: "सहेजें", add: "जगह सहेजें", manage: "संभालें", rename: "नाम बदलें", remove: "हटाएँ", undo: "वापस लाएँ", deleted: "इस डिवाइस से हटा दिया।", label: "जगह का नाम",
  recent: "हाल की जगहें", clearRecent: "हाल की जगहें मिटाएँ", noRecent: "खोज से चुनी जगहें यहाँ दिखेंगी।", hint: "सहेजने के लिए शुरुआत या मंज़िल चुनें।", customHint: "इस जगह को नाम दें",
  duplicate: "हर जगह का अलग नाम रखें।", choose: "कौन सी जगह?", landmark: "मशहूर जगह", metro: "मेट्रो स्टेशन", swap: "जगहें अदला-बदली करें", clear: "खोज साफ़ करें",
  search: "जगह या मेट्रो स्टेशन खोजें", none: "कोई जगह नहीं मिली", try: "कोई मशहूर जगह, मेट्रो स्टेशन या दूसरी वर्तनी आज़माएँ।", pilot: "दिल्ली और पास के मेट्रो स्टेशन शामिल हैं। खोज इसी डिवाइस पर रहती है।",
  outline: "टूटी रेखा के अंदर रहें।", privateSwap: "डिवाइस की लोकेशन मंज़िल नहीं बन सकती। मंज़िल चुनें।", show: "यात्रा दिखाएँ", chooseFrom: "शुरुआत चुनें", chooseTo: "मंज़िल चुनें", expired: "वह समय बीत गया। अभी निकलने की यात्रा दिखा रहे हैं।",
};

export const COMPARE: PlanWords["COMPARE"] = {
  title: "विकल्पों की तुलना", or: " या ", current: "मौजूदा", option: "विकल्प", mode: "यात्रा का साधन", time: "निकलने का समय", modeHint: "उसी समय के लिए दूसरा साधन चुनें।", timeHint: "साधन वही रखें और समय बदलें।",
  check: "समय जाँचें", loading: "विकल्प जाँच रहे हैं…", apply: "लागू करें", retry: "फिर कोशिश करें", error: "यह विकल्प जाँचा नहीं जा सका। आपकी योजना वही है।", expired: "यह समय बीत गया। नया समय चुनें।", same: "दूसरा समय चुनें।",
  total: "यात्रा का समय", open: "खुले में", air: "रास्ते का AQI", fog: "दृश्यता का पूर्वानुमान", evidence: "डेटा का भरोसा", routing: "रास्ता और समय",
  visibility: (m: number) => (m >= 1000 ? `${Number((m / 1000).toFixed(1))} किमी` : `${m} मी`), noForecast: "दृश्यता का पूर्वानुमान नहीं", minutes: (v: number) => `${v} मिनट`,
  checked: (time: string) => `${clock(new Date(time), "hi")} IST पर जाँचा`, change: "विकल्प चुनें", locked: "मौजूदा यात्रा उपलब्ध नहीं। ताज़ा करके फिर कोशिश करें।",
};

export const WHATIF: PlanWords["WHATIF"] = {
  title: "अगर ऐसा करें", intro: "जगहें वही। एक चीज़ बदलें और देखें यात्रा पर क्या असर होगा।", mode: "साधन", time: "समय", modeHint: "हर साधन, उसी समय निकलने पर।", timeHint: "वही साधन, अभी या अगले कुछ घंटों में निकलने पर।",
  current: "आपकी योजना", option: "विकल्प", outdoors: "खुले में", total: "कुल", visibility: "दृश्यता (पूर्वानुमान)", noVisibility: "पूर्वानुमान नहीं", unreliable: "भरोसेमंद रीडिंग नहीं", failed: "जाँच नहीं हो सकी", checking: "जाँच रहे हैं…",
  expired: "समय बीत गया", other: "दूसरा समय", add: "जाँचें", apply: "यह विकल्प चुनें", suggested: "सुझाव",
  basis: "AQI रास्ते का सबसे ज़्यादा है। समय अनुमानित है। दृश्यता अलग पूर्वानुमान है और AQI नहीं बदलती।", retry: "फिर जाँचें", laterBy: (h: number) => (h === 0 ? "अभी" : `${h} घंटे में`),
};

export function whatIfVerdict(v: WhatIfVerdict, label: string, saved: number): string {
  switch (v.kind) {
    case "better":
      return v.reason === "open" ? `${label}: खुले में ${saved} मिनट कम, हवा वैसी ही।` : `${label}: रास्ते की हवा AQI के एक या ज़्यादा स्तर बेहतर (पूर्वानुमान)।`;
    case "tie": return `${label}: हर एक में खुले में ${saved} मिनट कम, हवा वैसी ही। जो ठीक लगे चुनें।`;
    case "current": return "इनमें से कोई आपकी योजना से साफ़ तौर पर बेहतर नहीं है।";
    case "partial": return "जो विकल्प जाँच सके, उनमें कोई बेहतर नहीं है। कुछ की भरोसेमंद रीडिंग नहीं थी, इसलिए पक्का नहीं कह सकते।";
    case "unreliable": return "आपकी मौजूदा योजना की भरोसेमंद रीडिंग नहीं है, इसलिए बेहतर विकल्प नहीं बता सकते।";
    default: return "हर विकल्प जाँच रहे हैं…";
  }
}

export const TRIP: PlanWords["TRIP"] = { coverage: "दिल्ली और पास के मेट्रो स्टेशन", check: "मेरी यात्रा जाँचें", onMap: "नक्शे पर चुनें", edit: "बदलें", compare: "विकल्पों की तुलना करें", forecastMap: "पूर्वानुमान नक्शे पर देखें" };
export const HISTORY: PlanWords["HISTORY"] = { where: "तय की गई यात्रा घड़ी पर भेजें, हवा जाँचें और गर्म होने के रिमाइंडर पाएँ।" };

export const SHARE: PlanWords["SHARE"] = {
  title: "यात्रा की हवा साझा करें", button: "साझा करें", copy: "कॉपी करें", copied: "कॉपी हो गया। जहाँ चाहें पेस्ट करें।", failed: "कॉपी नहीं हो सका। टेक्स्ट चुनकर कॉपी करें।",
  intro: "देख लें क्या साझा होगा। साझा या कॉपी चुनने तक कुछ नहीं भेजा जाता।", privacy: "शामिल नहीं: आपकी लोकेशन, सहेजी जगहें या वे कहाँ हैं, नक्शे के पिन, निर्देशांक या लिंक।",
  start: "दिल्ली में शुरुआत", end: "दिल्ली में एक जगह", heading: (when: string) => `ClearAir · ${when}`, trip: (from: string, to: string, mode: string, leave: string) => `${from} → ${to} · ${mode} · ${leave}`,
  onTheWay: "रास्ते में:", atSchool: "स्कूल में", evidence: (level: string, text: string) => `${level} · ${text}`,
  schoolNote: "स्कूल के समय की सलाह सार्वजनिक पूर्वानुमान से है; यह छुट्टी की आधिकारिक सूचना नहीं। अपने स्कूल की बात मानें।", footer: "सार्वजनिक स्टेशनों और पूर्वानुमान से। रीडिंग इलाके की हैं, हर गली की नहीं।",
};
export const SCHOOL_CARD: PlanWords["SCHOOL_CARD"] = { at: "स्कूल में", way: "रास्ते में", worst: "स्कूल के समय में सबसे ज़्यादा, स्कूल पर", official: "यह पूर्वानुमान पर आधारित सलाह है, छुट्टी की आधिकारिक सूचना नहीं।" };
