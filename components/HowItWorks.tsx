'use client';

import { useEffect, type ReactNode } from 'react';
import Icon, { type IconName } from './Icon';
import { pageTitle } from './ui';
import { DAILY_FIVE_ENABLED } from '../lib/filmmatch/dailyFive';

// Vragen en antwoorden over FilmMatch: op de losse pagina /hoe-werkt-het en als pagina binnen de app.

interface Question { id: string; icon: IconName; question: string; answer: ReactNode }

export const QUESTIONS: Question[] = [
  {
    id: 'matchpercentage',
    icon: 'target',
    question: 'Hoe komt mijn matchpercentage tot stand?',
    answer: (
      <>
        <p>Het percentage laat zien hoe goed een film bij jou past. We kijken naar drie dingen:</p>
        <ul>
          <li><strong>Jouw smaak:</strong> lijkt de film op films die jij een hoog (of juist laag) cijfer gaf? We kijken naar genre, regisseur en acteurs.</li>
          <li><strong>Tips van vergelijkbare films:</strong> films die vaak worden aangeraden bij films die jij goed vond, scoren hoger.</li>
          <li><strong>Kwaliteit:</strong> het IMDb-cijfer telt een beetje mee.</li>
        </ul>
        <p>Genres die je hebt uitgesloten, halen het percentage flink omlaag. Heb je nog maar weinig films beoordeeld, dan liggen de percentages dichter bij elkaar. Hoe meer je beoordeelt, hoe beter het klopt.</p>
      </>
    ),
  },
  {
    id: 'betere-tips',
    icon: 'trend',
    question: 'Hoe worden mijn tips beter?',
    answer: (
      <>
        <ul>
          <li><strong>Geef cijfers</strong> aan films die je gezien hebt. Dit helpt het meest, ook bij films die je niks vond.</li>
          {DAILY_FIVE_ENABLED && <li><strong>Doe je 5 van vandaag.</strong> Elke dag vijf films op Aanbevolen: ken je ze, geef dan een ❤️ of 💔 met een cijfer.</li>}
          <li><strong>Sluit genres uit</strong> die je nooit wilt zien, bij Profiel → Instellingen.</li>
          <li><strong>Kies je streamingdiensten</strong>, zodat je alleen films ziet die je echt kunt kijken.</li>
        </ul>
      </>
    ),
  },
  ...(DAILY_FIVE_ENABLED ? [{
    id: 'vijf-van-vandaag',
    icon: 'target' as const,
    question: 'Wat is Jouw 5 van vandaag?',
    answer: (
      <p>Elke dag staan er na middernacht vijf nieuwe films voor je klaar, allemaal op jouw streamingdiensten. Eerst drie bekende films: ken je ze, kies dan ❤️ of 💔 en geef een cijfer. Daarna twee nieuwe tips: kies Wil ik zien (dan komt hij op je watchlist) of Niks voor mij. Van al die keuzes leren je tips. Weet je het niet? Sla de film gerust over, dan komt hij een maand niet terug. Aan het eind krijg je een tip voor vanavond. Je voortgang zie je ook bij Profiel → Filmprofiel.</p>
    ),
  }] : []),
  {
    id: 'watchlist-gezien',
    icon: 'bookmark',
    question: 'Wat is het verschil tussen Watchlist en Gezien?',
    answer: (
      <p>Op je <strong>watchlist</strong> zet je films die je nog wilt zien. Bij <strong>Gezien</strong> staan films die je al gekeken hebt, met jouw cijfer. Geef je een film van je watchlist een cijfer, dan verhuist hij vanzelf naar Gezien.</p>
    ),
  },
  {
    id: 'top-50',
    icon: 'trophy',
    question: 'Hoe werkt de FilmMatch Top 50?',
    answer: (
      <p>In de Top 50 staan de films met de beste cijfers van alle gebruikers samen. Een film heeft minstens twee stemmen en gemiddeld een 7 nodig, en films met meer stemmen wegen zwaarder. Je ziet alleen gemiddelden, nooit wie welk cijfer gaf.</p>
    ),
  },
  {
    id: 'samen-kijken',
    icon: 'screen',
    question: 'Hoe werkt Samen kijken?',
    answer: (
      <p>Ga naar <strong>Vrienden</strong> en tik op het tabje <strong>Samen kijken</strong>. Kies daar met wie je kijkt, met maximaal drie vrienden tegelijk. FilmMatch zoekt films die jullie allemaal nog niet gezien hebben en die bij jullie allebei passen, op de streamingdiensten die jullie hebben. Films die jullie allebei op je watchlist hebben, krijgen een plek bovenaan.</p>
    ),
  },
  {
    id: 'gesprekken',
    icon: 'chat',
    question: 'Hoe praat ik met een vriend over een film?',
    answer: (
      <>
        <p>Tik bij <strong>Vrienden</strong> op <strong>Reageer</strong> onder een film die een vriend een cijfer gaf. Jullie krijgen dan een gesprek over die film. Alle gesprekken vind je terug bij het tabje <strong>Gesprekken</strong>.</p>
        <p>Houd een bericht ingedrukt om met een emoji te reageren, of tik er twee keer op voor een ❤️. Op de computer staat er een knopje naast het bericht.</p>
        <p>Andere gebruikers kunnen niet meelezen. Met de drie puntjes in een gesprek zet je de meldingen uit, verwijder je het gesprek of blokkeer je iemand.</p>
      </>
    ),
  },
  {
    id: 'vrienden',
    icon: 'friends',
    question: 'Wat zien mijn vrienden van mij?',
    answer: (
      <>
        <p>Alleen mensen die je als vriend hebt geaccepteerd, zien iets van je:</p>
        <ul>
          <li>je naam, je avatar en je streamingdiensten;</li>
          <li>de cijfers die je films geeft.</li>
        </ul>
        <p>Je watchlist zien ze niet. Bij Samen kijken ziet FilmMatch alleen welke films jullie <em>allebei</em> op je watchlist hebben. Je e-mailadres is nooit zichtbaar voor anderen.</p>
      </>
    ),
  },
  {
    id: 'streamingdiensten',
    icon: 'film',
    question: 'Waarom staat een film niet (meer) op mijn dienst?',
    answer: (
      <p>Waar je een film kunt kijken, komt van TMDB en JustWatch en wordt elke dag bijgewerkt. Streamingdiensten halen regelmatig films weg of voegen ze toe, dus het kan een dag achterlopen. In het menu tik je op een logo om een dienst aan of uit te zetten. Met Openen ernaast ga je naar de dienst zelf. Bij een film staat naast het logo een driehoekje als je direct naar de film gaat, en een vergrootglas als je hem daar nog moet zoeken.</p>
    ),
  },
  {
    id: 'imdb',
    icon: 'star',
    question: 'Waar komen de IMDb-cijfers vandaan?',
    answer: (
      <p>De cijfers komen van IMDb en worden elke dag ververst. Staat er &ldquo;nog weinig stemmen&rdquo; bij, dan is de film nieuw en kan het cijfer de komende tijd nog flink veranderen.</p>
    ),
  },
  {
    id: 'meldingen',
    icon: 'bell',
    question: 'Hoe zet ik meldingen aan?',
    answer: (
      <p>Ga naar Profiel → Instellingen → Meldingen en tik op Meldingen aanzetten. Je kiest zelf welke meldingen je wilt: vriendverzoeken en berichten, als een film van je watchlist op jouw dienst komt, en elke vrijdag één filmtip voor die avond. Op een iPhone werken meldingen alleen als FilmMatch op je beginscherm staat.</p>
    ),
  },
  {
    id: 'beginscherm',
    icon: 'phone',
    question: 'Hoe zet ik FilmMatch op mijn beginscherm?',
    answer: (
      <>
        <p><strong>iPhone (Safari):</strong> tik op het deel-icoon onderin en kies Zet op beginscherm.</p>
        <p><strong>Android (Chrome):</strong> tik op de drie puntjes rechtsboven en kies App installeren of Toevoegen aan startscherm.</p>
      </>
    ),
  },
];

interface HowItWorksContentProps {
  // Deze vraag openklappen en ernaartoe scrollen (bijv. via "Meer uitleg" bij het matchpercentage).
  openId?: string | null;
}

export default function HowItWorksContent({ openId }: HowItWorksContentProps) {
  useEffect(() => {
    const open = (id: string | null | undefined) => {
      const target = id ? document.getElementById(id) : null;
      if (target instanceof HTMLDetailsElement) {
        target.open = true;
        // Even wachten: bij het wisselen van pagina scrolt de app eerst naar boven.
        window.setTimeout(() => target.scrollIntoView({ block: 'start', behavior: 'smooth' }), 80);
      }
    };
    open(openId || decodeURIComponent(window.location.hash.slice(1)));
    const onHash = () => open(decodeURIComponent(window.location.hash.slice(1)));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [openId]);

  return (
    <div className="grid w-full max-w-6xl gap-x-12 gap-y-6 text-sky-50 lg:grid-cols-[minmax(0,2fr)_minmax(0,5fr)]">
      <header>
        <h1 className={pageTitle}>Hoe werkt FilmMatch?</h1>
        <p className="mt-2 text-sm leading-relaxed text-sky-100/85 sm:text-base">De antwoorden op de meest gestelde vragen. Tik op een vraag om hem open te klappen.</p>
      </header>

      <ul className="min-w-0 divide-y divide-white/10">
        {QUESTIONS.map((item) => (
          <li key={item.id}>
            <details id={item.id} className="group scroll-mt-24">
              <summary className="flex cursor-pointer list-none items-center gap-3.5 rounded-lg py-4 transition hover:text-white focus-visible:outline-2 focus-visible:outline-sky-300 [&::-webkit-details-marker]:hidden">
                <Icon name={item.icon} className="h-6 w-6 text-rose-300" />
                <span className="flex-1 font-bold text-white">{item.question}</span>
                <Icon name="down" className="h-5 w-5 text-sky-100/75 transition group-open:rotate-180" />
              </summary>
              <div className="max-w-[68ch] space-y-3 pb-6 pl-[2.375rem] text-[15px] leading-relaxed text-sky-100/90 [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-white [&_ul]:space-y-1.5">
                {item.answer}
              </div>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}
