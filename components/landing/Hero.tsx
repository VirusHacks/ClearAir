"use client";

import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ArrowRight, Route, BedDouble, Snowflake } from "lucide-react";
import { SimulationLink } from "./SimulationLink";
import { motion, useInView, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useAirData } from "./AirData";
import { AqiReadout } from "./AqiReadout";

const DioramaCanvas = dynamic(() => import("./scene/DioramaCanvas"), { ssr: false });

const EASE = [0.2, 0.7, 0.2, 1] as const;

export function Hero() {
  const { readings } = useAirData();
  const reduce = useReducedMotion() ?? false;
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref);
  const [ready, setReady] = useState(false);

  // Restrained parallax: the city sinks a little slower than the page scrolls.
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const sceneY = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 140]);
  const textY = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -50]);

  return (
    <section ref={ref} id="top" className="lp-hero" aria-labelledby="hero-title">
      <motion.div className="lp-hero__scene" style={{ y: sceneY }}>
        <div className="lp-hero__canvas" data-ready={ready}>
          <DioramaCanvas
            mode="hero"
            readings={readings}
            reducedMotion={reduce}
            active={inView}
            fallback={null}
            onReady={() => setReady(true)}
          />
        </div>
        <div className="lp-hero__scrim" />
      </motion.div>

      <motion.div className="lp-container lp-hero__content" style={{ y: textY }}>
        <p className="lp-place"><Snowflake size={17} aria-hidden /> Winter in Delhi</p>
        <h1 id="hero-title" className="lp-display lp-hero__title">
          <motion.span
            className="lp-hero__line lp-hero__line--air"
            initial={{ opacity: 0, filter: "blur(16px)" }}
            animate={{ opacity: 1, filter: "blur(0px)" }}
            transition={{ duration: reduce ? 0 : 0.85, ease: EASE }}
          >
            Heading out
          </motion.span>
          <span className="lp-hero__mask">
            <motion.span
              className="lp-hero__line lp-hero__line--impact"
              initial={{ y: "105%" }}
              animate={{ y: 0 }}
              transition={{ duration: reduce ? 0 : 0.8, delay: reduce ? 0 : 0.25, ease: EASE }}
            >
              in the cold?
            </motion.span>
          </span>
        </h1>

        <motion.div
          className="lp-hero__foot"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: reduce ? 0 : 0.35, ease: EASE }}
        >
          <p className="lp-lede">
            Check the air, fog and temperature on your route before you leave.
          </p>
          <div className="lp-hero__ctas">
            <SimulationLink className="lp-btn lp-btn--primary">
              Explore Delhi <ArrowRight size={18} aria-hidden />
            </SimulationLink>
            <a className="lp-btn lp-btn--ghost" href="#trips">
              <Route size={18} aria-hidden /> Plan my trip
            </a>
          </div>
        </motion.div>
        <a className="lp-help" href="/app?task=shelter"><BedDouble size={18} aria-hidden /> Find a night shelter <ArrowRight size={15} aria-hidden /></a>
      </motion.div>

      <motion.div
        className="lp-container lp-hero__readout"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6, delay: reduce ? 0 : 0.35 }}
      >
        <AqiReadout />
      </motion.div>
    </section>
  );
}
