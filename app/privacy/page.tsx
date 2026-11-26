import type { Metadata } from 'next';
import Link from 'next/link';
import SiteFooter from '../../components/SiteFooter';

export const metadata: Metadata = {
  title: 'Privacyverklaring | FilmMatch.nl',
  description: 'Welke gegevens FilmMatch.nl gebruikt, waarom, en wat je rechten zijn.',
};

// TODO: vul de velden tussen [vierkante haken] in en laat de tekst zo nodig nakijken.
const CONTACT_NAME = 'Nick Hartjes';
const CONTACT_EMAIL = 'nickhartjes11@hotmail.com';
const LAST_UPDATED = '26 november 2026';

export default function PrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#173553] text-sky-50">
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-10 sm:py-14">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-sky-100 underline-offset-4 hover:text-white hover:underline">
          ← Terug naar FilmMatch.nl
        </Link>

        <h1 className="mt-6 text-3xl font-black tracking-tight text-white sm:text-4xl">Privacyverklaring</h1>
        <p className="mt-2 text-sm text-sky-100/80">Laatst bijgewerkt: {LAST_UPDATED}</p>

        <div className="mt-8 space-y-8 text-[15px] leading-relaxed [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-white [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">
          <section>
            <h2>Wie zijn wij?</h2>
            <p>
              FilmMatch.nl wordt gemaakt door {CONTACT_NAME}. Wij zijn verantwoordelijk voor de verwerking van je
              persoonsgegevens zoals beschreven in deze verklaring. Vragen? Mail naar {CONTACT_EMAIL}.
            </p>
          </section>

          <section>
            <h2>Welke gegevens gebruiken we?</h2>
            <ul>
              <li>Je naam (weergavenaam) en e-mailadres, om je account aan te maken en je te laten inloggen.</li>
              <li>Je wachtwoord. Dit wordt versleuteld opgeslagen; wij kunnen het niet inzien.</li>
              <li>Je streamingdiensten, filmvoorkeuren, beoordelingen, watchlist en gekeken films, om je passende films aan te raden.</li>
              <li>Je vrienden op FilmMatch en wat je met hen deelt, zoals je beoordelingen.</li>
              <li>Technische gegevens zoals je IP-adres, die nodig zijn om de website te laten werken en te beveiligen.</li>
            </ul>
          </section>

          <section>
            <h2>Waarom gebruiken we die gegevens?</h2>
            <p>
              We gebruiken je gegevens alleen om FilmMatch te laten werken: je account beheren, persoonlijke filmtips geven
              en de functies met vrienden mogelijk maken. Dat is nodig om de dienst te leveren die je afneemt als je een
              account aanmaakt. We verkopen je gegevens niet en gebruiken ze niet voor advertenties.
            </p>
          </section>

          <section>
            <h2>Wie helpen ons daarbij?</h2>
            <p>We werken met een paar externe partijen die gegevens namens ons verwerken of ontvangen:</p>
            <ul>
              <li><strong>Supabase</strong>: opslag van accounts en je FilmMatch-gegevens.</li>
              <li><strong>Vercel</strong>: hosting van de website.</li>
              <li>
                <strong>TMDB</strong>: filmgegevens en afbeeldingen. Afbeeldingen worden rechtstreeks van de servers van TMDB
                geladen, waardoor TMDB je IP-adres ziet.
              </li>
              <li><strong>OMDb</strong>: IMDb-cijfers van films. Hierbij worden geen persoonsgegevens van jou gedeeld.</li>
            </ul>
            <p className="mt-2">
              Sommige van deze partijen kunnen gegevens buiten de EU verwerken. Zij doen dat op basis van de
              standaardcontractbepalingen van de Europese Commissie of een vergelijkbare waarborg.
            </p>
          </section>

          <section>
            <h2>Cookies en lokale opslag</h2>
            <p>
              We gebruiken alleen functionele cookies om je ingelogd te houden. Je browser bewaart daarnaast een paar
              voorkeuren, zoals films die je hebt verborgen. We gebruiken geen tracking- of advertentiecookies.
            </p>
          </section>

          <section>
            <h2>Hoe lang bewaren we je gegevens?</h2>
            <p>
              Zolang je een account hebt. Wil je je account laten verwijderen? Mail naar {CONTACT_EMAIL}, dan
              verwijderen we je gegevens binnen 30 dagen.
            </p>
          </section>

          <section>
            <h2>Jouw rechten</h2>
            <p>
              Je mag je gegevens inzien, laten corrigeren, laten verwijderen of laten overdragen, en je kunt bezwaar maken
              tegen het gebruik ervan. Stuur hiervoor een mail naar {CONTACT_EMAIL}. We reageren binnen een maand. Ben je
              het niet eens met hoe we met je gegevens omgaan? Dan kun je een klacht indienen bij de Autoriteit
              Persoonsgegevens.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
 