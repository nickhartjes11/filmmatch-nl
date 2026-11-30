'use client';

import type { MouseEvent } from 'react';
import Image from 'next/image';
import StreamingLogo from './StreamingLogo';
import SiteFooter from './SiteFooter';
import type { StreamingPlatform } from './types';

interface LandingViewProps {
  platforms: StreamingPlatform[];
  onOpenRegister: () => void;
  onOpenLogin: () => void;
}

const STEPS = [
  {
    title: 'Kies je streamingdiensten',
    text: 'Geef aan welke abonnementen je hebt. Je ziet alleen films die je daar nu kunt kijken.',
  },
  {
    title: 'Vertel wat je leuk vindt',
    text: 'Geef een paar bekende films een hartje of een kruis. Zo leert FilmMatch jouw smaak kennen.',
  },
  {
    title: 'Krijg jouw persoonlijke matchscore',
    text: 'Bij elke film zie je hoe goed hij bij jou past, en op welke dienst je hem vanavond kunt kijken.',
  },
];

// Echte links: deelbaar, te openen in een nieuw tabblad en te volgen door Google.
// Een gewone klik opent het scherm direct in de app, zonder de pagina te herladen.
function openInApp(event: MouseEvent<HTMLAnchorElement>, open: () => void) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  open();
}

export default function LandingView({ platforms, onOpenRegister, onOpenLogin }: LandingViewProps) {
  return (
    <div className="relative isolate flex min-h-screen flex-col bg-[#173553] text-slate-100 selection:bg-rose-500 selection:text-white">
      {/* Zelfde bioscoopachtergrond als het inlogscherm, iets donkerder voor leesbaarheid */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <picture className="block h-full w-full">
          <source media="(max-width: 639px)" srcSet="/auth/cinema-mobile.webp" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/auth/cinema-desktop.webp" alt="" fetchPriority="high" decoding="async" className="h-full w-full object-cover object-center" />
        </picture>
        <div className="absolute inset-0 bg-[#0f2a41]/55" />
      </div>

      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-5 sm:px-8">
        <div className="flex items-center gap-2">
          <span className="text-3xl leading-none" aria-hidden="true">🍿</span>
          <span className="text-lg font-black tracking-tight text-white sm:text-xl">
            Film<span className="text-rose-400">Match</span>.nl
          </span>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/inloggen"
            onClick={(event) => openInApp(event, onOpenLogin)}
            className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold text-sky-50 transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-300"
          >
            Inloggen
          </a>
          <a
            href="/aanmelden"
            onClick={(event) => openInApp(event, onOpenRegister)}
            className="hidden min-h-11 items-center rounded-full bg-rose-500 px-5 text-sm font-bold text-white shadow-lg shadow-rose-950/20 transition hover:bg-rose-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-200 sm:inline-flex"
          >
            Account aanmaken
          </a>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-10 sm:px-8">
        <section className="grid items-center gap-10 py-8 lg:grid-cols-2 lg:py-16">
          <div className="text-center lg:text-left">
            <h1 className="text-4xl font-black leading-[1.05] tracking-tight text-white sm:text-6xl">
              De juiste film
              <br />
              <span className="text-rose-400">voor vanavond.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-lg text-base leading-relaxed text-sky-50 lg:mx-0 sm:text-lg">
              Geen avond meer scrollen. FilmMatch kiest films die passen bij jouw smaak en die je nu kunt kijken op jouw Nederlandse streamingdiensten.
            </p>

            <div className="mt-7 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start">
              <a
                href="/aanmelden"
                onClick={(event) => openInApp(event, onOpenRegister)}
                className="flex min-h-12 w-full items-center justify-center gap-3 rounded-full bg-rose-500 px-7 text-base font-bold text-white shadow-lg shadow-rose-950/25 transition hover:bg-rose-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-200 sm:w-auto"
              >
                <span>Gratis account aanmaken</span>
                <span aria-hidden="true">→</span>
              </a>
              <a
                href="/inloggen"
                onClick={(event) => openInApp(event, onOpenLogin)}
                className="flex min-h-12 w-full items-center justify-center rounded-full border border-sky-200/60 px-6 text-sm font-semibold text-white transition hover:border-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300 sm:w-auto"
              >
                Ik heb al een account
              </a>
            </div>

            <div className="mt-8">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-sky-100">Werkt met</p>
              <ul className="flex flex-wrap items-center justify-center gap-2 lg:justify-start">
                {platforms.map((platform) => (
                  <li
                    key={platform.name}
                    className="flex items-center gap-2 rounded-full border border-sky-200/25 bg-[#133650]/70 py-1.5 pl-1.5 pr-3 text-sm text-sky-50 backdrop-blur-sm"
                  >
                    <StreamingLogo name={platform.name} logoPath={platform.logo_path} mark={platform.mark} color={platform.color} className="h-6 w-6 rounded-full" />
                    <span>{platform.name}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Voorbeeld van een aanbeveling */}
          <div className="mx-auto w-full max-w-md">
            <figure className="relative rounded-[24px] border border-sky-200/25 bg-[#244d6d]/75 p-4 shadow-[0_20px_70px_rgba(5,24,42,.35)] backdrop-blur-md sm:p-5">
              <span className="absolute -top-3 left-5 rounded-full bg-sky-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#173553]">
                Voorbeeld
              </span>
              <div className="flex gap-4">
                <div className="relative aspect-[2/3] w-28 shrink-0 overflow-hidden rounded-xl bg-[#133650] sm:w-32">
                  <Image
                    src="https://image.tmdb.org/t/p/w342/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg"
                    alt="Filmposter van Interstellar"
                    fill
                    unoptimized
                    className="object-cover"
                  />
                </div>
                <div className="min-w-0 pt-1">
                  <span className="inline-block rounded-md bg-rose-500 px-2 py-1 text-xs font-extrabold text-white">98% match</span>
                  <h2 className="mt-2 text-2xl font-black leading-tight text-white">Interstellar</h2>
                  <p className="mt-1 text-sm text-sky-100">2014 · Sciencefiction · 2u 49m</p>
                  <p className="mt-2 flex items-center gap-1.5 text-sm">
                    <span className="rounded-sm bg-[#f5c518] px-1 text-[10px] font-black text-black">IMDb</span>
                    <span className="font-bold text-white">8.7</span>
                  </p>
                </div>
              </div>
              <figcaption className="mt-4 rounded-xl bg-[#133650]/80 p-3 text-sm leading-relaxed text-sky-50">
                <span className="font-semibold text-white">Waarom deze film?</span> Je gaf Inception en Arrival een hoog cijfer, en je houdt van grote verhalen met een emotionele kern.
              </figcaption>
            </figure>
          </div>
        </section>

        <section aria-labelledby="hoe-werkt-het" className="py-8">
          <h2 id="hoe-werkt-het" className="text-center text-2xl font-black tracking-tight text-white sm:text-3xl">
            Zo werkt het
          </h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step.title} className="rounded-[20px] border border-sky-200/25 bg-[#244d6d]/70 p-5 backdrop-blur-md">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-500 text-sm font-black text-white" aria-hidden="true">
                  {index + 1}
                </span>
                <h3 className="mt-4 text-lg font-bold text-white">{step.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-sky-50">{step.text}</p>
              </li>
            ))}
          </ol>
          <div className="mt-8 text-center">
            <a
              href="/aanmelden"
              onClick={(event) => openInApp(event, onOpenRegister)}
              className="inline-flex min-h-12 items-center gap-3 rounded-full bg-rose-500 px-7 text-base font-bold text-white shadow-lg shadow-rose-950/25 transition hover:bg-rose-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-200"
            >
              <span>Begin gratis</span>
              <span aria-hidden="true">→</span>
            </a>
          </div>
        </section>
      </main>

      <SiteFooter className="bg-[#0f2a41]/60 backdrop-blur-sm" />
    </div>
  );
}
 