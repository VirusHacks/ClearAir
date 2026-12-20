"use client";

import { MotionConfig } from "motion/react";
import { AirDataProvider } from "./AirData";
import { Closing, Footer } from "./Closing";
import { Hero } from "./Hero";
import { WinterContext } from "./WinterContext";
import { HowItWorks } from "./HowItWorks";
import { ProblemSection } from "./ProblemSection";
import { SimulationTransition } from "./SimulationLink";
import { SiteNav } from "./SiteNav";
import "./landing.css";

export function LandingPage() {
  return (
    <MotionConfig reducedMotion="user">
      <AirDataProvider>
        <SimulationTransition>
          <div className="lp">
            <a href="#main" className="lp-skip">
              Skip to content
            </a>
            <SiteNav />
            <main id="main">
              <Hero />
              <WinterContext />
              <ProblemSection />
              <HowItWorks />
              <Closing />
            </main>
            <Footer />
          </div>
        </SimulationTransition>
      </AirDataProvider>
    </MotionConfig>
  );
}
