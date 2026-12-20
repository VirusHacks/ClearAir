import { ArrowUpRight, BedDouble, CloudFog, Wind } from "lucide-react";

// Historical context only. Keep these dated figures separate from the live feed.
const facts = [
  {
    icon: Wind,
    value: "88 days",
    detail: "of Very Poor or worse air quality in Delhi between October 2024 and January 2025.",
    source: "Centre for Science and Environment",
    href: "https://www.cseindia.org/cse-releases-2024-25-winter-air-pollution-analysis-for-six-megacities-of-india-12641",
  },
  {
    icon: CloudFog,
    value: "9 hours",
    detail: "of zero visibility in dense fog at Palam Airport overnight on 3–4 January 2025.",
    source: "India Meteorological Department",
    href: "https://mausam.imd.gov.in/Forecast/marquee_data/Press%20Release%2004.01.2025.pdf#page=8",
  },
  {
    icon: BedDouble,
    value: "8,093",
    detail: "people stayed in Delhi’s shelters on an average night in January 2025.",
    source: "Delhi Planning Department",
    href: "https://delhiplanning.delhi.gov.in/sites/default/files/Planning/vol_II/chapter_19_to_21.pdf#page=9",
  },
];

export function WinterContext() {
  return (
    <section className="lp-dark lp-winter-context" data-section="why" data-tone="dark" aria-labelledby="winter-title">
      <div className="lp-container">
        <div className="lp-winter-story">
          <div>
            <p className="lp-place">Why ClearAir · Winter 2024–25</p>
            <h2 className="lp-display lp-h2" id="winter-title">Delhi doesn’t stop for winter.</h2>
          </div>
          <p className="lp-lede">
            The first metro, the last delivery, the night shift. We built ClearAir for people who
            have to head out in the cold, and for anyone helping someone find shelter.
          </p>
        </div>
        <ul className="lp-winter-facts">
          {facts.map(({ icon: Icon, value, detail, source, href }) => (
            <li key={source}>
              <div className="lp-winter-value lp-num"><Icon size={26} aria-hidden />{value}</div>
              <p>{detail}</p>
              <a className="lp-note" href={href} target="_blank" rel="noopener noreferrer">
                {source} <ArrowUpRight size={15} aria-hidden />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
