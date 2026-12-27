import Image from "next/image";
import { ArrowRight, BedDouble, Phone, Snowflake, Watch } from "lucide-react";
import cityShot from "@/public/landing/delhi-street.png";
import { Reveal } from "./Reveal";
import { NAV_LINKS, Wordmark } from "./SiteNav";
import { SimulationLink } from "./SimulationLink";

export function Closing() {
  return <>
    <section id="explore" data-section="explore" className="lp-section" aria-labelledby="close-title">
      <div className="lp-container">
        <Reveal>
          <p className="lp-place">The city map</p>
          <h2 id="close-title" className="lp-display lp-close__title">Delhi comes alive.</h2>
          <p className="lp-lede lp-map-intro">The twist? As you move through Delhi, the map shows how cold it feels and what the air is like nearby.</p>
        </Reveal>
        <Reveal delay={0.1}>
          <SimulationLink className="lp-preview" aria-label="Open the map">
            <Image src={cityShot} alt="Simulated traffic and trees along Benito Juarez Marg in ClearAir" fill sizes="(min-width: 1360px) 1264px, 100vw"/>
            <span className="lp-preview__cta lp-btn lp-btn--primary" aria-hidden>Open the map <ArrowRight size={18} /></span>
          </SimulationLink>
        </Reveal>
        <p className="lp-body lp-map-tip">Tap a street to move. Pick a park, landmark or metro stop to check conditions there.</p>
      </div>
    </section>
    <section id="watch" data-section="watch" data-tone="dark" className="lp-section lp-dark lp-winter-watch" aria-labelledby="watch-title">
      <div className="lp-container lp-travel">
        <Reveal>
          <p className="lp-place"><Watch size={18} aria-hidden /> Apple Watch</p>
          <h2 id="watch-title" className="lp-display lp-h2">Keep your gloves on.</h2>
          <p className="lp-lede">Send a trip to your watch. Check the air on your wrist, set a reminder to leave and get a nudge to warm up on cold walks.</p>
          <a href="/app?task=settings" className="lp-btn lp-btn--light">Set up Apple Watch <ArrowRight size={18} aria-hidden /></a>
        </Reveal>
        <figure className="lp-wrist">
          <div className="lp-watch" aria-hidden>
            <div className="lp-watch__screen">
              <div className="lp-watch__top"><span>ClearAir</span><span>8:20</span></div>
              <Snowflake size={36} />
              <strong>Warm up nearby?</strong>
              <span className="lp-watch__muted">20 min in the cold</span>
            </div>
          </div>
          <figcaption className="lp-note">Example reminder</figcaption>
        </figure>
      </div>
    </section>
    <section className="lp-shelter" id="shelters" data-section="shelters">
      <div className="lp-container lp-travel">
        <h2 className="lp-display lp-h2">Need shelter tonight?</h2>
        <div>
          <p className="lp-lede">Find a nearby night shelter and get directions. Call ahead to check for a bed.</p>
          <div className="lp-hero__ctas">
            <a className="lp-btn lp-btn--primary" href="/app?task=shelter"><BedDouble size={19}/> Find a shelter</a>
            <a className="lp-btn lp-btn--ghost" href="tel:14461"><Phone size={17}/> Call 14461</a>
          </div>
        </div>
      </div>
    </section>
  </>;
}

export function Footer() {
  return <footer className="lp-footer">
    <div className="lp-container">
      <div className="lp-footer__grid">
        <div><Wordmark /><p className="lp-note" style={{marginTop:12}}>Delhi, India</p></div>
        <nav aria-label="Footer" className="lp-footer__nav">
          {NAV_LINKS.map(l => <a key={l.id} href={"#"+l.id}>{l.label}</a>)}
          <a href="/app">Open ClearAir</a>
          <a href="/privacy">Privacy</a>
        </nav>
        <p className="lp-note">Air quality from stations and CAMS. Weather by Open-Meteo. Shelters from DUSIB. Map © OpenStreetMap contributors.</p>
      </div>
      <div className="lp-footer__base lp-note"><span>ClearAir</span><a href="#top">Back to top ↑</a></div>
    </div>
  </footer>;
}
