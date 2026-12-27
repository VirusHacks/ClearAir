import type { Metadata } from "next";
import Link from "next/link";
import styles from "./privacy.module.css";

export const metadata: Metadata = {
  title: "Privacy — ClearAir",
  description: "What ClearAir uses, what it keeps, for how long, and how to remove it. In English and Hindi.",
};

const ISSUES = "https://github.com/VirusHacks/ClearAir/issues";

type Section = { title: string; points: string[] };

/** Each statement matches the code. Change this page whenever what is stored, or for how long, changes. */
const EN: Section[] = [
  { title: "Your location", points: [
    "ClearAir asks before using your location. You can type a place instead.",
    "It is rounded to about 100 metres on your device before it is sent. ClearAir uses it to answer you and doesn't store it.",
    "To work out a route, the rounded start and end may go to Amazon Location Service.",
  ] },
  { title: "Questions and voice", points: [
    "Ask ClearAir sends your question, or the recording if you speak, to Sarvam AI. Google Gemini is used if Sarvam isn't available, and a demo version may use Claude on Amazon Bedrock. They handle it under their own terms.",
    "ClearAir doesn't store your recording, your question or the answer.",
    "Spoken warnings are fixed sentences. Their audio is kept for up to 7 days so it can be reused, and never includes who asked.",
  ] },
  { title: "Kept in this browser", points: [
    "Your trip, saved and recent places, travel mode, leaving time and language stay in this browser. A location from your device's GPS isn't saved.",
    "To delete your trip and places, open Settings and choose to remove device data.",
  ] },
  { title: "If you connect an Apple Watch", points: [
    "You need an account. Amazon Cognito holds your email and sign-in details.",
    "ClearAir keeps the trip you send, your watch settings and your trip history. The areas you pass through on a trip are deleted after 30 days, and so are air alerts.",
    "Disconnecting the watch deletes its trip history from the watch.",
  ] },
  { title: "Emergency contacts", points: [
    "ClearAir keeps each contact's name and email until you remove them. Contacts get nothing until they confirm, and every message has a link to stop.",
    "If your watch sends a check-in alert, your confirmed contacts receive your name, the reason, the time and, if the watch has them, your exact location, how cold it feels and your heart rate.",
    "A record of the alert, with its location, is deleted after about a day.",
  ] },
  { title: "Logs, ads and tracking", points: [
    "Server logs are kept for two weeks to fix faults. They don't include the places in your trip or your questions.",
    "ClearAir has no ads and no tracking tools, and doesn't sell data.",
  ] },
  { title: "Deleting your account", points: [
    "There is no delete-account button in the app yet. Ask through the contact link below. That page is public, so don't include personal details.",
  ] },
];

const HI: Section[] = [
  { title: "आपकी लोकेशन", points: [
    "लोकेशन लेने से पहले ClearAir आपसे पूछता है। आप चाहें तो जगह का नाम लिख सकते हैं।",
    "भेजने से पहले आपके डिवाइस पर ही इसे लगभग 100 मीटर तक गोल कर दिया जाता है। ClearAir इसे जवाब देने के लिए इस्तेमाल करता है, सहेजता नहीं।",
    "रास्ता निकालने के लिए गोल की गई शुरुआत और मंज़िल Amazon Location Service को भेजी जा सकती हैं।",
  ] },
  { title: "सवाल और आवाज़", points: [
    "Ask ClearAir आपका सवाल, या बोलने पर रिकॉर्डिंग, Sarvam AI को भेजता है। वह उपलब्ध न हो तो Google Gemini इस्तेमाल होता है, और डेमो में Amazon Bedrock पर Claude भी हो सकता है। वे इसे अपनी शर्तों के अनुसार संभालते हैं।",
    "ClearAir आपकी रिकॉर्डिंग, सवाल या जवाब नहीं सहेजता।",
    "बोलकर सुनाई जाने वाली चेतावनियाँ तय वाक्य हैं। दोबारा इस्तेमाल के लिए उनका ऑडियो 7 दिन तक रखा जाता है। उसमें यह नहीं होता कि किसने सुना।",
  ] },
  { title: "इस ब्राउज़र में", points: [
    "आपकी यात्रा, सहेजी और हाल की जगहें, साधन, निकलने का समय और भाषा इसी ब्राउज़र में रहते हैं। GPS से मिली लोकेशन नहीं सहेजी जाती।",
    "यात्रा और जगहें मिटाने के लिए सेटिंग्स में डिवाइस का डेटा हटाएँ।",
  ] },
  { title: "Apple Watch जोड़ने पर", points: [
    "इसके लिए खाता चाहिए। आपका ईमेल और साइन-इन की जानकारी Amazon Cognito में रहती है।",
    "ClearAir भेजी गई यात्रा, घड़ी की सेटिंग्स और यात्रा का इतिहास रखता है। यात्रा में आप जिन इलाकों से गुज़रे, वे और हवा की चेतावनियाँ 30 दिन बाद मिटा दी जाती हैं।",
    "घड़ी डिसकनेक्ट करने पर घड़ी से यात्रा का इतिहास मिट जाता है।",
  ] },
  { title: "आपातकालीन संपर्क", points: [
    "संपर्क का नाम और ईमेल तब तक रहता है जब तक आप उसे हटा न दें। पुष्टि करने से पहले उन्हें कोई चेतावनी नहीं जाती, और हर संदेश में उसे रोकने का लिंक होता है।",
    "घड़ी से चेतावनी जाने पर पुष्टि किए हुए संपर्कों को आपका नाम, कारण, समय और, घड़ी के पास हों तो, आपकी सटीक लोकेशन, महसूस होने वाली ठंड और दिल की धड़कन भेजी जाती है।",
    "उस चेतावनी का रिकॉर्ड, लोकेशन सहित, लगभग एक दिन बाद मिटा दिया जाता है।",
  ] },
  { title: "लॉग, विज्ञापन और ट्रैकिंग", points: [
    "गड़बड़ी ठीक करने के लिए सर्वर लॉग दो हफ़्ते रखे जाते हैं। उनमें आपकी यात्रा की जगहें या सवाल नहीं होते।",
    "ClearAir में न विज्ञापन हैं, न ट्रैकिंग, और डेटा बेचा नहीं जाता।",
  ] },
  { title: "खाता हटाना", points: [
    "ऐप में अभी खाता हटाने का बटन नहीं है। नीचे दिए संपर्क लिंक से कहें। वह पेज सार्वजनिक है, इसलिए निजी जानकारी न लिखें।",
  ] },
];

const Sections = ({ of }: { of: Section[] }) => of.map((s) => (
  <section key={s.title}>
    <h2>{s.title}</h2>
    <ul>{s.points.map((p) => <li key={p}>{p}</li>)}</ul>
  </section>
));

export default function PrivacyPage() {
  return (
    <main className={styles.page}>
      <div className={styles.inner}>
        <nav className={styles.nav} aria-label="Privacy">
          <Link href="/app?task=settings">← ClearAir</Link>
          <a href="#hi" lang="hi">हिंदी में पढ़ें</a>
        </nav>
        <article>
          <h1>Privacy</h1>
          <p className={styles.lead}>You can plan trips and find a shelter without an account. For those, your location is used to answer you and isn&apos;t kept. A connected watch works differently, as explained below.</p>
          <Sections of={EN} />
          <h2>Contact</h2>
          <p>Questions or requests: <a href={ISSUES}>ClearAir on GitHub</a>.</p>
        </article>
        <article id="hi" lang="hi" className={styles.hi}>
          <h1>निजता</h1>
          <p className={styles.lead}>यात्रा की योजना बनाने या रैन बसेरा खोजने के लिए खाता ज़रूरी नहीं। इनमें आपकी लोकेशन सिर्फ़ जवाब देने के लिए इस्तेमाल होती है और रखी नहीं जाती। घड़ी जोड़ने पर नियम अलग हैं, जो नीचे लिखे हैं।</p>
          <Sections of={HI} />
          <h2>संपर्क</h2>
          <p>सवाल या अनुरोध: <a href={ISSUES}>GitHub पर ClearAir</a>।</p>
        </article>
        <p className={styles.note}>Updated 27 December 2026 · <span lang="hi">27 दिसंबर 2026 को अपडेट किया गया</span></p>
      </div>
    </main>
  );
}
