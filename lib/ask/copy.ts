/** Every sentence on the Ask ClearAir panel, in English and Hindi. */
import type { Lang } from "../cold/copy";

export function askCopy(lang: Lang) {
  const hi = lang === "hi";
  return {
    title: hi ? "ClearAir से पूछें" : "Ask ClearAir",
    hint: hi ? "बोलकर या लिखकर, हिंदी या अंग्रेज़ी में" : "Speak or type, in Hindi or English",
    placeholder: hi ? "जैसे: कश्मीरी गेट के पास रैन बसेरा" : "e.g. Shelter near Kashmere Gate",
    send: hi ? "भेजें" : "Send",
    speak: hi ? "बोलकर पूछें" : "Ask by voice",
    stop: hi ? "रोकें और भेजें" : "Stop and send",
    cancel: hi ? "रद्द करें" : "Cancel",
    listening: (s: number) => (hi ? `सुन रहे हैं… ${s} सेकंड` : `Listening… ${s}s`),
    thinking: hi ? "जवाब तैयार हो रहा है…" : "Getting your answer…",
    heard: (q: string) => (hi ? `आपने कहा: “${q}”` : `You said: “${q}”`),
    replay: hi ? "फिर से सुनें" : "Play again",
    play: hi ? "जवाब सुनें" : "Play answer",
    openTrip: hi ? "पूरी यात्रा देखें" : "Open the trip",
    openShelters: hi ? "रैन बसेरे देखें" : "See shelters",
    openHelp: hi ? "मदद कैसे करें" : "How to help",
    another: hi ? "कुछ और पूछें" : "Ask something else",
    examples: hi
      ? ["कश्मीरी गेट के पास रैन बसेरा", "राजीव चौक से इंडिया गेट, अभी", "दक्षिणी दिल्ली में आज रात कितनी ठंड है?"]
      : ["Shelter near Kashmere Gate", "Rajiv Chowk to India Gate now", "How cold is it tonight in South Delhi?"],
    micOff: hi ? "माइक्रोफ़ोन बंद है। लिखकर पूछें।" : "The microphone is off. Type your question instead.",
    notHeard: hi ? "कुछ सुनाई नहीं दिया। माइक दबाकर बोलें, फिर भेजने के लिए दोबारा दबाएँ।" : "I didn't hear anything. Tap the mic, speak, then tap again to send.",
    noMic: hi ? "इस ब्राउज़र में बोलकर नहीं पूछ सकते। लिखकर पूछें।" : "Voice isn't available in this browser. Type your question instead.",
    failed: hi ? "अभी जवाब नहीं मिल सका। फिर कोशिश करें या नीचे के बटन इस्तेमाल करें।" : "Couldn't get an answer right now. Try again, or use the buttons below.",
    /** Who handles the question: said before the first question, not buried in settings. */
    privacy: hi
      ? "आपका सवाल भारत की Sarvam AI समझती है (व्यस्त होने पर Google Gemini)। हर संख्या ClearAir के डेटा से आती है। आवाज़ या सवाल सहेजे नहीं जाते।"
      : "Sarvam AI in India understands your question (Google Gemini if Sarvam is busy). Every number comes from ClearAir's data. Your voice and words aren't stored.",
    engines: (names: string[]) => (hi ? `जवाब: ${names.join(" · ")}` : `Answered with ${names.join(" · ")}`),
    /** Shown only when AI worded the reply; every other reply is ClearAir's own sentence. */
    aiWorded: hi ? "AI ने ClearAir के डेटा से लिखा, हर संख्या जाँची गई" : "Worded by AI from ClearAir's data, every number checked",
    // The Map tab's panel.
    mapButton: hi ? "इस नक्शे के बारे में ClearAir से पूछें" : "Ask ClearAir about this map",
    mapTitle: hi ? "नक्शे से पूछें" : "Ask about this map",
    mapHint: hi ? "बोलें या लिखें: जगह पर चलें, आसपास, हवा, ठंड" : "Say or type: go somewhere, what's around, air, cold",
    mapPlaceholder: hi ? "जैसे: सबसे पास का पार्क दिखाओ" : "e.g. Take me to the nearest park",
    mapExamples: hi
      ? ["आसपास क्या है?", "पास में सबसे साफ़ हवा कहाँ है?", "सबसे पास के पार्क ले चलो", "क्या यहाँ रुकना ठीक है?"]
      : ["What's around me?", "Where's the cleanest air nearby?", "Take me to the nearest park", "Is it okay to stay here?"],
    tapToSend: hi ? "भेजने के लिए माइक फिर दबाएँ" : "Tap the mic again to send",
    close: hi ? "बंद करें" : "Close",
    goThere: (name: string) => (hi ? `${name} चलें` : `Go to ${name}`),
    mapNote: hi ? "दूरी नक्शे के बीच से है। AQI पास के स्टेशनों से है।" : "Distances are from the map centre. AQI comes from nearby stations.",
  };
}
