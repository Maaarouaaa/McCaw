import ImageOrb from "@/components/ImageOrb";

const NAV_LINKS = ["Stories", "Scholars", "Resources", "Community"] as const;

export default function Home() {
  return (
    <div className="relative flex min-h-screen flex-col">
      <div
        aria-hidden
        className="pointer-events-none absolute left-8 top-0 h-20 w-px bg-cardinal/25 sm:left-12"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute bottom-10 left-8 h-px w-24 bg-cardinal/20 sm:left-12"
      />

      <header className="absolute left-8 top-8 z-10 sm:left-12 sm:top-10">
        <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-cardinal sm:text-[11px]">
          Stanford University
        </p>
        <h1 className="mt-3 text-2xl font-normal tracking-tight text-cardinal sm:text-[30px]">
          McCaw Scholars
        </h1>
        <a
          href="#"
          className="mt-5 inline-block border border-cardinal/40 px-4 py-2 text-xs tracking-[0.08em] text-cardinal transition-colors duration-300 hover:border-cardinal hover:bg-cardinal/[0.04]"
        >
          Explore stories
        </a>
      </header>

      <main className="relative flex flex-1 flex-col items-center justify-center gap-16 px-6 py-24 lg:gap-0">
        <ImageOrb className="scale-[0.74] sm:scale-[0.94] md:scale-[1.1] lg:scale-[1.44] xl:scale-[1.46]" />

        <div className="flex items-stretch gap-5 sm:gap-6 lg:absolute lg:right-16 lg:top-1/2 lg:-translate-y-1/2 lg:gap-7 xl:right-20">
          <div aria-hidden className="w-px shrink-0 bg-cardinal/30" />
          <nav aria-label="Primary" className="flex flex-col items-start gap-5 lg:items-end lg:gap-6">
            {NAV_LINKS.map((label) => (
              <a
                key={label}
                href="#"
                className="origin-left text-sm font-normal tracking-[0.02em] text-neutral-600 transition-all duration-300 hover:scale-125 hover:text-cardinal hover:underline sm:text-[15px] lg:origin-right lg:text-right"
              >
                {label}
              </a>
            ))}
          </nav>
        </div>
      </main>
    </div>
  );
}
