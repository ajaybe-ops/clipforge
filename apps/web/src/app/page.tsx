import { Hero } from "@/components/landing/hero";
import { Features } from "@/components/landing/features";
import { Comparison } from "@/components/landing/comparison";
import { HowItWorks } from "@/components/landing/how-it-works";
import { FAQ } from "@/components/landing/faq";
import { LandingCTA } from "@/components/landing/cta";
import { SiteFooter } from "@/components/landing/footer";

export default function HomePage() {
  return (
    <>
      <Hero />
      <Features />
      <Comparison />
      <HowItWorks />
      <FAQ />
      <LandingCTA />
      <SiteFooter />
    </>
  );
}
