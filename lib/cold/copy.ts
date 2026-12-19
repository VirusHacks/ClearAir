/** Every winter sentence, in English and Hindi. No promises of a bed, safety or health. */
import type { ColdLevel } from "./level";
import { SHELTER_STALE_HOURS } from "./config";

export type Lang = "en" | "hi";

const LEVEL: Record<ColdLevel, Record<Lang, string>> = {
  "severe-cold-wave": { en: "Severe cold wave tonight", hi: "आज रात भीषण शीतलहर" },
  "cold-wave": { en: "Cold wave tonight", hi: "आज रात शीतलहर" },
  cold: { en: "Cold tonight", hi: "आज रात ठंड" },
  cool: { en: "Cool tonight", hi: "आज रात हल्की ठंड" },
  unknown: { en: "No cold forecast right now", hi: "अभी ठंड का पूर्वानुमान उपलब्ध नहीं" },
};

const day = (iso: string, lang: Lang) =>
  new Date(`${iso}T12:00:00+05:30`).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", {
    day: "numeric", month: "short", timeZone: "Asia/Kolkata",
  });

export const COLD_TEXT = {
  level: (l: ColdLevel, lang: Lang) => LEVEL[l][lang],
  layers: (lang: Lang) => (lang === "hi" ? "गर्म कपड़ों की परतें पहनें; सिर और हाथ ढकें" : "Wear layers; cover your head and hands"),
  bedsLastNight: (used: number, capacity: number, dateIso: string, lang: Lang) =>
    lang === "hi"
      ? `${day(dateIso, lang)} की रात ${capacity} में से ${used} बिस्तर इस्तेमाल हुए (DUSIB)`
      : `${used} of ${capacity} beds used on the night of ${day(dateIso, lang)} (DUSIB)`,
  noReport: (lang: Lang) => (lang === "hi" ? "इस हफ़्ते की कोई रिपोर्ट नहीं" : "No report this week"),
  callFirst: (lang: Lang) => (lang === "hi" ? "जाने से पहले 14461 पर फ़ोन करें" : "Call 14461 before going"),
  source: (lang: Lang) => (lang === "hi" ? "पूर्वानुमान · Open-Meteo" : "Forecast · Open-Meteo"),
  publicPlace: (lang: Lang) => (lang === "hi" ? "सार्वजनिक जगह · खुलने का समय जाँचें" : "Public place · check opening hours"),
};

export const HELPLINES = [
  { id: "dusib", name: "DUSIB night shelter helpline (24×7, toll-free)", phone: "14461" },
  { id: "dusib-whatsapp", name: "DUSIB WhatsApp", whatsapp: "919871013284" },
  { id: "rain-basera", name: "Rain Basera app (DUSIB)", url: "https://play.google.com/store/search?q=rain%20basera%20dusib&c=apps" },
  { id: "emergency", name: "Emergency", phone: "112" },
] as const;

const DISTRICT_HI: Record<string, string> = {
  "central-delhi": "मध्य दिल्ली", "central-north-delhi": "मध्य उत्तरी दिल्ली", "east-delhi": "पूर्वी दिल्ली",
  "new-delhi": "नई दिल्ली", "north-delhi": "उत्तरी दिल्ली", "north-east-delhi": "उत्तर पूर्वी दिल्ली",
  "north-west-delhi": "उत्तर पश्चिमी दिल्ली", "old-delhi": "पुरानी दिल्ली", "outer-north-delhi": "बाहरी उत्तरी दिल्ली",
  "south-delhi": "दक्षिणी दिल्ली", "south-east-delhi": "दक्षिण पूर्वी दिल्ली", "south-west-delhi": "दक्षिण पश्चिमी दिल्ली",
  "west-delhi": "पश्चिमी दिल्ली",
};

const ago = (min: number, lang: Lang) =>
  min < 1 ? (lang === "hi" ? "अभी" : "just now")
  : min < 60 ? (lang === "hi" ? `${Math.round(min)} मिनट पहले` : `${Math.round(min)} min ago`)
  : lang === "hi" ? `${Math.floor(min / 60)} घंटे पहले` : `${Math.floor(min / 60)} hr ago`;

/** Every sentence on the winter screens, in English and Hindi. */
export function winterCopy(lang: Lang) {
  const hi = lang === "hi";
  return {
    lang,
    entry: {
      question: hi ? "आपको क्या चाहिए?" : "What do you need?",
      delhi: hi ? "दिल्ली" : "Delhi",
      settings: hi ? "सेटिंग्स" : "Settings",
      start: hi ? "शुरुआत पर जाएँ" : "Back to start",
      shelter: hi ? "रैन बसेरा" : "Shelter",
      trip: hi ? "यात्रा" : "Trip",
      map: hi ? "नक्शा" : "Map",
      find: hi ? "रैन बसेरा खोजें" : "Find a shelter",
      findHint: hi ? "रैन बसेरे और गर्म जगहें" : "Night shelters and warm places",
      plan: hi ? "यात्रा की योजना बनाएँ" : "Plan a trip",
      planHint: hi ? "रास्ते में हवा और दृश्यता" : "Air quality and visibility on your route",
      explore: hi ? "दिल्ली देखें" : "Explore Delhi",
      exploreHint: hi ? "नक्शा, सड़कें और 3D नज़ारे" : "City map, streets and 3D views",
      helpline: hi ? "दिल्ली रैन बसेरा हेल्पलाइन" : "Delhi shelter helpline",
      districtSearch: hi ? "ज़िला खोजें" : "Search districts",
      noDistrict: hi ? "कोई ज़िला नहीं मिला। दूसरा नाम आज़माएँ।" : "No district found. Try another name.",
      where: hi ? "कहाँ ढूँढें?" : "Where should we look?",
      around: (name:string) => hi ? name+" के आसपास" : "Around "+name,
      nearby: hi ? "ज़िले के एक तय स्थान से खोज। पास के ज़िले भी शामिल हो सकते हैं।" : "Based on a point in this district. Results may include neighbouring districts.",
      past: hi ? "ये पुरानी रिपोर्ट हैं। खाली बिस्तरों की जानकारी के लिए पहले फ़ोन करें।" : "Past reports only. Call before you go to check availability.",
      warning: hi ? "दिल्ली के कुछ इलाकों में शीतलहर का पूर्वानुमान" : "Cold wave forecast in parts of Delhi",
      affected: hi ? "प्रभावित ज़िले देखें" : "View affected districts",
      outside: hi ? "दिल्ली के बाहर हैं। नीचे कोई ज़िला चुनें।" : "Outside Delhi coverage. Choose a district below.",
      missing: hi ? "रैन बसेरों की रिपोर्ट उपलब्ध नहीं है। मदद के लिए 14461 पर कॉल करें।" : "Shelter reports are unavailable. Call 14461 for help.",
      clear: hi ? "खोज साफ़ करें" : "Clear search",
      change: hi ? "बदलें" : "Change",
      callBefore: hi ? "जाने से पहले फ़ोन करें। बिस्तर बदल सकते हैं।" : "Call before travelling. Beds can change.",
      shelters: hi ? "रैन बसेरे" : "Night shelters",
      saved: hi ? "सहेजी और हाल की जगहें" : "Saved and recent places",
      locating: hi ? "लोकेशन ढूँढ रहे हैं…" : "Finding your location…",
      timeout: hi ? "लोकेशन मिलने में ज़्यादा समय लगा। फिर कोशिश करें या ज़िला चुनें।" : "Location took too long. Try again or choose a district.",
    },
    switchTo: hi ? "English" : "हिंदी",
    districtName: (d: { id: string; name: string }) => (hi ? DISTRICT_HI[d.id] ?? d.name : d.name),
    feels: (c: number) => (hi ? `महसूस ${Math.round(c)}°C` : `Feels like ${Math.round(c)}°C`),
    feelsRange: (a: number, b: number) => (hi ? `महसूस ${Math.round(a)}–${Math.round(b)}°C` : `Feels like ${Math.round(a)}–${Math.round(b)}°C`),
    minutesCold: (m: number) => (hi ? `${m} मिनट ठंड में` : `${m} min in the cold`),
    tonight: (c: number) => (hi ? `आज रात न्यूनतम ${Math.round(c)}°C` : `Tonight's low ${Math.round(c)}°C`),
    forecastNote: (min: number) => (hi ? `पूर्वानुमान · Open-Meteo · ${ago(min, lang)}` : `Forecast · Open-Meteo · ${ago(min, lang)}`),
    layers: COLD_TEXT.layers(lang),
    oldReport: (hours: number) => (hours <= SHELTER_STALE_HOURS ? null : hi ? `आश्रय रिपोर्ट ${Math.round(hours)} घंटे पुरानी है` : `Shelter report is ${Math.round(hours)} hours old`),
    audience: {
      women: hi ? "महिलाओं के लिए" : "Women",
      family: hi ? "परिवारों के लिए" : "Families",
      children: hi ? "बच्चों के लिए" : "Children",
      men: hi ? "पुरुषों के लिए" : "Men",
      general: hi ? "सभी के लिए" : "Everyone",
    },
    section: {
      building: hi ? "भवन" : "Building", "porta-cabin": hi ? "पोर्टा केबिन" : "Porta cabin", "special-drive": hi ? "विशेष अभियान" : "Special drive",
      temporary: hi ? "अस्थायी भवन" : "Temporary building", tent: hi ? "टेंट" : "Tent", summer: hi ? "गर्मी आश्रय" : "Summer shelter", other: hi ? "आश्रय" : "Shelter",
    } as Record<string, string>,
    findWarm: hi ? "पास में गर्म जगह खोजें" : "Find a warm place near me",
    helpSomeone: hi ? "ठंड में किसी की मदद करें" : "Help someone in the cold",
    useLocation: hi ? "मेरी लोकेशन इस्तेमाल करें" : "Use my location",
    locationNote: hi ? "लोकेशन लगभग 100 मीटर तक गोल की जाती है और सहेजी नहीं जाती।" : "Your location is rounded to about 100 m and never saved.",
    locationOff: hi ? "आपकी लोकेशन नहीं मिली। नीचे अपना ज़िला चुनें।" : "We couldn't get your location. Pick your district below.",
    orDistrict: hi ? "या अपना ज़िला चुनें" : "Or choose your district",
    shelters: hi ? "रैन बसेरे (DUSIB)" : "Night shelters (DUSIB)",
    warmPlaces: hi ? "सार्वजनिक गर्म जगहें" : "Public warm places",
    noShelters: hi ? "पास में कोई आश्रय का पता नहीं मिला। 14461 पर फ़ोन करें, वे सबसे नज़दीकी बताएँगे।" : "No shelter with a known location nearby. Call 14461 and they'll tell you the nearest.",
    callFirst: COLD_TEXT.callFirst(lang),
    publicPlace: COLD_TEXT.publicPlace(lang),
    call: (n: string) => (hi ? `${n} पर कॉल करें` : `Call ${n}`),
    whatsapp: hi ? "DUSIB व्हाट्सऐप" : "DUSIB WhatsApp",
    directions: hi ? "रास्ता" : "Directions",
    km: (k: number) => `${k.toFixed(1)} km`,
    loading: hi ? "लोड हो रहा है…" : "Loading…",
    failed: hi ? "जानकारी लोड नहीं हो सकी। फिर कोशिश करें या 14461 पर कॉल करें।" : "Couldn’t load this information. Try again or call 14461.",
    retry: hi ? "फिर कोशिश करें" : "Try again",
    nearYou: hi ? "आपके पास" : "Near you",
    inDistrict: (name: string) => (hi ? `${name} में` : `In ${name}`),
    changeArea: hi ? "जगह बदलें" : "Change area",
    city: {
      aerial:hi?"ऊपर से":"Aerial",street:hi?"सड़क से":"Street", day:hi?"दिन":"Day", night:hi?"रात":"Night",
      zoomIn:hi?"पास लाएँ":"Zoom in",zoomOut:hi?"दूर जाएँ":"Zoom out",rotate:hi?"घुमाएँ":"Rotate view",
      reset:hi?"दृश्य रीसेट करें":"Reset view", search:hi?"सड़क या जगह खोजें":"Search streets and places",
      hint:hi?"नक्शे में जगह चुनें या नीचे खोजें।":"Pick a spot on the map or search below.",
      routeMap:hi?"इलाके का नक्शा":"Area map", streets:hi?"सड़कें":"Streets",
      districtMap:hi?"ज़िले का नक्शा":"District map", noMatches:hi?"कोई जगह नहीं मिली":"No matching places",
      local:hi?"स्थानीय सड़क":"Local street", loading:hi?"3D सड़कें लोड हो रही हैं…":"Loading 3D streets…",
      failed:hi?"3D दृश्य नहीं खुला। नक्शा और सूची उपलब्ध हैं।":"Couldn’t open the 3D view. The map and list are still available.",
      sceneNote:hi?"सड़कें और कई इमारतें नक्शे से हैं। ऊँचाई, कुछ इमारतें और वाहन उदाहरण हैं।":"Mapped streets and footprints. Some buildings, heights and traffic are illustrative.",
      places:hi?"जगहें":"Places", show:hi?"3D में आस-पास देखें":"View nearby street", nearby:hi?"इस ज़िले में":"In this district",
      overviewSource:hi?"OpenStreetMap · AWS Terrain Tiles":"OpenStreetMap · AWS Terrain Tiles",
      shelterMap:hi?"आश्रय के पिन":"Shelter pins", publicMap:hi?"सार्वजनिक जगहों के पिन":"Public place pins",
      reports:hi?"DUSIB की रिपोर्ट उपलब्ध नहीं":"DUSIB report unavailable",
      title: hi ? "आज रात दिल्ली" : "Delhi tonight",
      intro: hi ? "हर ज़िले का आज रात का न्यूनतम तापमान (पूर्वानुमान) और रैन बसेरे। किसी ज़िले को चुनें।" : "Each district's low tonight (forecast) and its night shelters. Choose a district.",
      shelters: (n: number) => (hi ? `${n} रैन बसेरे` : n === 1 ? "1 shelter" : `${n} shelters`),
      beds: (used: number, cap: number) => (hi ? `हाल की रात ${cap} में से ${used} बिस्तर इस्तेमाल हुए (DUSIB)` : `${used} of ${cap} beds used on the latest reported night (DUSIB)`),
      warmHere: hi ? "यहाँ गर्म जगहें" : "Warm places here",
      open3d: hi ? "3D में देखें" : "Open in 3D",
      noDevice3d: hi ? "इस फ़ोन पर 3D नक्शा नहीं चलता। ऊपर का नक्शा और सूची काम करते हैं।" : "This phone can't show the 3D map. The map above and the list still work.",
      no3d: hi ? "इस ज़िले का 3D नक्शा अभी उपलब्ध नहीं।" : "3D isn't available for this district yet.",
      list: hi ? "सभी ज़िले" : "All districts",
      close: hi ? "बंद करें" : "Close",
      back: hi ? "सभी ज़िले" : "All districts",
      mapTitle: hi ? "दिल्ली का नक्शा" : "Delhi map",
      options: hi ? "विकल्प" : "Options",
      searchMap: hi ? "ज़िले और जगहें खोजें" : "Search districts and places",
      layers: hi ? "परतें" : "Layers",
      coldLayer: hi ? "आज रात का तापमान" : "Tonight's low",
      shelterLayer: hi ? "रैन बसेरे" : "Shelters",
      publicLayer: hi ? "सार्वजनिक जगहें" : "Public places",
      sheltersHere: hi ? "इस ज़िले के रैन बसेरे" : "Shelters in this district",
      searchIn: (name: string) => (hi ? `${name} में खोजें` : `Search in ${name}`),
      tools: hi ? "टूल" : "Tools",
      delhi: hi ? "दिल्ली" : "Delhi",
      pilotMaps: hi ? "पायलट इलाकों के नक्शे" : "Pilot area maps",
      pilotHint: hi ? "यात्रा के पूर्वावलोकन वाले पुराने 3D नक्शे।" : "The older 3D maps used for trip previews.",
      previewNote: hi ? "उदाहरण 3D · © OpenStreetMap" : "Illustrative 3D · © OpenStreetMap",
      previewFailed: hi ? "अभी 3D दृश्य उपलब्ध नहीं।" : "The 3D view isn’t available right now.",
      seeStreet: hi ? "सड़क देखें" : "See the street",
      hideStreet: hi ? "सड़क छिपाएँ" : "Hide the street",
      destination: hi ? "आपकी मंज़िल 3D में" : "Your destination in 3D",
      landmark: hi ? "इंडिया गेट" : "India Gate",
      tripPilot: hi ? "मध्य दिल्ली (यात्रा पायलट)" : "Central Delhi (trip pilot)",
      packNote: hi ? "OpenStreetMap से बनी 3D सड़कें और इमारतें। हवा और ठंड की जानकारी ज़िले के पूर्वानुमान से।" : "3D streets and buildings from OpenStreetMap. Cold and shelter details come from the district forecast and DUSIB.",
    },
    contacts: {
      title: hi ? "आपातकालीन संपर्क" : "Emergency contacts",
      intro: hi ? "अगर ठंड में आपकी घड़ी पूछे \"क्या आप ठीक हैं?\" और आप जवाब न दें, तो इन लोगों को समय और आपकी आख़िरी लोकेशन ईमेल होती है।" : "If your watch asks \"Are you OK?\" on a cold trip and you don't answer, these people get an email with the time and your last location.",
      confirmNote: hi ? "हर व्यक्ति को पहले ईमेल में दिए लिंक से पुष्टि करनी होगी। वे कभी भी रोक सकते हैं।" : "Each person confirms with the link in their email first, and can stop at any time.",
      email: hi ? "ईमेल पता" : "Email address",
      name: hi ? "उनका नाम (वैकल्पिक)" : "Their name (optional)",
      yourName: hi ? "आपका नाम (उन्हें दिखेगा)" : "Your name (they'll see it)",
      add: hi ? "जोड़ें और पुष्टि लिंक भेजें" : "Add and send confirm link",
      remove: hi ? "हटाएँ" : "Remove",
      status: { pending: hi ? "पुष्टि बाकी" : "Waiting to confirm", confirmed: hi ? "पुष्टि हो गई" : "Confirmed", stopped: hi ? "अलर्ट बंद किए" : "Stopped alerts" } as Record<string, string>,
      none: hi ? "अभी कोई संपर्क नहीं।" : "No contacts yet.",
      invite: hi ? "ClearAir वाले किसी व्यक्ति को कोड दें" : "Give a code to someone who uses ClearAir",
      haveCode: hi ? "मुझे आमंत्रण कोड मिला है" : "I have an invite code",
      code: hi ? "छह अक्षरों या अंकों का कोड" : "Six-character code",
      joinNote: hi ? "पुष्टि के बाद आपको ईमेल और जुड़े हुए डिवाइस पर अलर्ट मिलेंगे।" : "After you confirm, alerts go to your email and linked ClearAir devices.",
      join: hi ? "पुष्टि लिंक भेजें" : "Send me a confirmation link",
      joined: hi ? "अपने ईमेल में दिए लिंक से पुष्टि करें।" : "Check your email and open the link to confirm.",
      refresh: hi ? "संपर्क फिर से लोड करें" : "Refresh contacts",
      inviteNote: (code: string) => (hi ? `कोड ${code} · 24 घंटे तक मान्य` : `Code ${code} · valid for 24 hours`),
      signIn: hi ? "जारी रखने के लिए साइन इन करें" : "Sign in to continue",
      password: hi ? "पासवर्ड" : "Password",
      offline: hi ? "इस सर्वर पर आपातकालीन अलर्ट अभी सेट नहीं हैं। मदद के लिए 14461 या 112 पर कॉल करें।" : "Emergency alerts aren't set up on this server yet. Call 14461 or 112 if you need help.",
      failed: hi ? "यह नहीं हो सका। फिर कोशिश करें।" : "That didn't work. Try again.",
      watch: hi ? "घड़ी पर अलर्ट उसी खाते से जुड़ते हैं जिससे आपने उसे जोड़ा था।" : "Your watch alerts these contacts for the account you paired it with.",
    },
    help: {
      title: hi ? "ठंड में किसी की मदद करें" : "Help someone in the cold",
      intro: hi ? "दिल्ली सरकार (DUSIB) की बचाव टीमें रात में लोगों को रैन बसेरों तक ले जाती हैं।" : "Delhi's shelter board (DUSIB) runs rescue teams at night that take people to a shelter.",
      call: hi ? "24×7, मुफ़्त" : "24×7, free",
      say: hi ? "बताएँ: जगह, पास का कोई निशान, कितने लोग, और क्या उन्हें तुरंत मदद चाहिए।" : "Tell them: the place, a nearby landmark, how many people, and whether they need help right away.",
      stay: hi ? "अगर सुरक्षित हो तो पास रहें। किसी की फ़ोटो या लोकेशन ClearAir में सहेजी नहीं जाती।" : "Stay nearby if it's safe for you. ClearAir doesn't store anyone's photo or location.",
      app: hi ? "रैन बसेरा ऐप (DUSIB)" : "Rain Basera app (DUSIB)",
      emergency: hi ? "आपात स्थिति" : "Emergency",
    },
  };
}
