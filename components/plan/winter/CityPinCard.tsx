import { BedDouble, Building2, MessageCircle, Navigation, Phone, Box } from "lucide-react";
import { useWinter } from "@/store/winter";
import { COLD_TEXT, HELPLINES, winterCopy } from "@/lib/cold/copy";
import type { CityPin } from "@/lib/cold/city-places";
import { directions } from "@/lib/cold/winter-ui";
import { placeLabel } from "@/lib/cold/journey";
import { WARM_SOURCE } from "@/lib/cold/warm";
import { Sheet } from "../Sheet";

export function CityPinCard({
  pin,
  close,
  show,
  age,
  test,
  reading,
}: {
  pin: CityPin;
  close: () => void;
  show?: () => void;
  age: number | null;
  test?: string;
  reading?: React.ReactNode;
}) {
  const lang = useWinter((s) => s.lang),
    t = winterCopy(lang),
    s = pin.shelter;
  const url = directions(pin.location);
  return (
    <Sheet title={placeLabel(pin, lang)} close={close}>
      <div className="ca-warm" lang={lang}>
        {test && <strong>{test}</strong>}
        <h3 className="ca-place-name">
          {s ? <BedDouble size={19} /> : <Building2 size={19} />}
          {pin.name}
        </h3>
        {reading}
        {s ? (
          <>
            <p className="ca-note">
              {t.section[s.section]} · {t.audience[s.for]}
            </p>
            <p>
              {s.lastNight
                ? COLD_TEXT.bedsLastNight(s.lastNight.used, s.capacity, s.lastNight.date, lang)
                : COLD_TEXT.noReport(lang)}
            </p>
            {age !== null && t.oldReport(age) && <p className="ca-note">{t.oldReport(age)}</p>}
            <p>{t.callFirst}</p>
          </>
        ) : ["park", "landmark", "culture"].includes(pin.kind ?? "") ? null : (
          <>
            <p>{t.publicPlace}</p>
            <p className="ca-note">
              {WARM_SOURCE.attribution} · {WARM_SOURCE.downloadedAt}
            </p>
          </>
        )}
        <div className="ca-place-actions">
          {s && <a className="ca-primary" href="tel:14461">
            <Phone size={16} />
            {t.call("14461")}
          </a>}
          {url && !(test && s) && (
            <a className="ca-chip" href={url} target="_blank" rel="noopener noreferrer">
              <Navigation size={16} />
              {t.directions}
            </a>
          )}
        </div>
        {s && <a className="ca-chip" href={"https://wa.me/" + HELPLINES[1].whatsapp} target="_blank" rel="noopener noreferrer">
          <MessageCircle size={17} />
          {t.whatsapp}
        </a>}
        {show && (
          <button className="ca-chip" onClick={show}>
            <Box size={17} />
            {t.city.show}
          </button>
        )}
      </div>
    </Sheet>
  );
}
