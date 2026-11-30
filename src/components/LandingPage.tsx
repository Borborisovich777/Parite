import React from 'react';
import { ArrowRight } from 'lucide-react';
import { LaunchPromoVisual, ProductShowcase } from './LaunchPromoVisual';
import {
  DoodleArrow,
  DoodleCheck,
  DoodleCoins,
  DoodleFriends,
  DoodleGlobe,
  DoodleLock,
  DoodleReceipt,
  DoodleScale,
  DoodleSparkle,
  DoodleSquiggle,
  ParityMark,
} from './NaiveDoodles';

interface LandingPageProps {
  authCard: React.ReactNode;
  onGetStartedClick: () => void;
}

const features = [
  {
    title: 'Private by invitation',
    body: 'Share an invite link, QR, or manual code, review join requests, and keep every trip inside the circle you approve.',
    doodle: DoodleLock,
  },
  {
    title: 'Fair beyond equal',
    body: 'Handle equal or custom splits, optional service fees, and the small details that spreadsheets make painful.',
    doodle: DoodleScale,
  },
  {
    title: 'Multi-currency, on your terms',
    body: 'Set manual exchange rates and let each member view amounts in their preferred supported currency.',
    doodle: DoodleGlobe,
  },
  {
    title: 'A clean record at the end',
    body: 'Track paid settlements and export expenses, balances, or settlement history whenever the group needs it.',
    doodle: DoodleReceipt,
  },
] as const;

const steps = [
  {
    title: 'Create or join a group',
    body: 'Open a private shared space, or join with an invite link, QR, or manual code and admin approval.',
    doodle: DoodleFriends,
    doodleClassName: 'h-20 w-32',
  },
  {
    title: 'Add what happened',
    body: 'Record who paid, the currency, optional service fee, and exactly how the expense should be split.',
    doodle: DoodleReceipt,
    doodleClassName: 'h-20 w-16',
  },
  {
    title: 'See the answer',
    body: 'Review balances, settle in fewer transfers, and export the record when the trip is done.',
    doodle: DoodleCoins,
    doodleClassName: 'h-20 w-24',
  },
] as const;

const faqs = [
  {
    question: 'Does Parité connect to banks or move money?',
    answer: 'No. Parité does not require a bank connection and does not process payments. It helps your group keep the math and the record clear.',
  },
  {
    question: 'How are currencies handled?',
    answer: 'Each group has a base currency. Admins can set manual exchange rates, and members can choose a supported display currency.',
  },
  {
    question: 'Can a group stay private?',
    answer: 'Yes. Invite links, QR codes, and manual codes only start a request; an admin still approves access before someone joins the group.',
  },
  {
    question: 'What can we export?',
    answer: 'You can export expenses, balances, and settlements as CSV files for your own records.',
  },
] as const;

const eyebrowClass = 'font-hand text-[1.9rem] leading-none text-[var(--color-violet-ink)]';
const sectionTitleClass = 'mt-3 font-display text-3xl font-bold leading-[1.05] text-[var(--color-text)] sm:text-5xl';
const outlinedCardClass = 'rounded-3xl border-[1.5px] border-[var(--color-outline)] bg-[var(--color-surface)] shadow-[var(--shadow-card)]';

export const LandingPage: React.FC<LandingPageProps> = ({
  authCard,
  onGetStartedClick,
}) => (
  <div className="parite-shell min-h-screen overflow-x-hidden bg-[var(--color-app-background)] text-[var(--color-text)] font-sans">
    <header className="sticky top-0 z-30 border-b-[1.5px] border-[var(--color-outline)] bg-[var(--color-app-background)]/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3 sm:px-6 lg:px-8">
        <a href="#top" className="flex items-center gap-2.5 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-action)]">
          <ParityMark className="h-10 w-10" />
          <span className="font-display text-2xl font-bold text-[var(--color-text)]">
            Parité
          </span>
        </a>

        <nav aria-label="Landing page navigation" className="hidden items-center gap-7 text-[13px] font-bold text-[var(--color-muted)] md:flex">
          <a className="rounded-lg underline-offset-[6px] hover:text-[var(--color-text)] hover:underline hover:decoration-wavy hover:decoration-[var(--color-action)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-action)]" href="#product">
            Product
          </a>
          <a className="rounded-lg underline-offset-[6px] hover:text-[var(--color-text)] hover:underline hover:decoration-wavy hover:decoration-[var(--color-action)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-action)]" href="#why-parite">
            Why Parité
          </a>
          <a className="rounded-lg underline-offset-[6px] hover:text-[var(--color-text)] hover:underline hover:decoration-wavy hover:decoration-[var(--color-action)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-action)]" href="#how-it-works">
            How it works
          </a>
          <a className="rounded-lg underline-offset-[6px] hover:text-[var(--color-text)] hover:underline hover:decoration-wavy hover:decoration-[var(--color-action)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-action)]" href="#faq">
            FAQ
          </a>
        </nav>

        <button
          type="button"
          onClick={onGetStartedClick}
          aria-controls="auth-card"
          className="min-h-11 rounded-full bg-[var(--color-action)] px-4 text-xs font-bold focus:outline-none sm:px-5 sm:text-sm"
        >
          Get started free
        </button>
      </div>
    </header>

    <main id="top">
      <section className="relative mx-auto max-w-7xl px-5 pb-14 pt-9 sm:px-6 sm:pb-16 sm:pt-14 lg:px-8 lg:pb-24 lg:pt-16">
        <div className="relative grid items-center gap-12 lg:grid-cols-[minmax(0,0.92fr)_minmax(29rem,1.08fr)] lg:gap-14">
          <div className="max-w-3xl">
            <p className={`inline-flex -rotate-2 items-center gap-2 ${eyebrowClass}`}>
              <DoodleSparkle className="h-6 w-6" />
              Parité is live
            </p>

            <h1 className="relative mt-5 max-w-3xl font-display text-[2.9rem] font-bold leading-[1] text-[var(--color-text)] sm:text-6xl xl:text-7xl">
              Shared trips.<br />
              <span className="squiggle-underline text-[var(--color-positive)]">
                Fair splits.
                <DoodleSquiggle />
              </span><br />
              Zero spreadsheets.
              <span className="absolute -bottom-8 left-1 hidden -rotate-6 font-hand text-2xl font-bold leading-none text-[var(--color-violet-ink)] sm:inline-flex sm:items-start sm:gap-1" aria-hidden="true">
                <DoodleArrow className="mt-1 h-7 w-9 -scale-x-100" />
                we promise
              </span>
            </h1>

            <p className="mt-7 max-w-2xl text-base leading-7 text-[var(--color-muted)] sm:mt-12 sm:text-lg sm:leading-8">
              Parité keeps expenses, service fees, balances, and settlements clear across currencies — so the group can focus on the trip, not the math.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={onGetStartedClick}
                aria-controls="auth-card"
                className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[var(--color-action)] px-6 text-sm font-bold focus:outline-none"
              >
                Create your group
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <a
                href="#product"
                className="inline-flex min-h-12 shrink-0 items-center justify-center whitespace-nowrap rounded-full border-[1.5px] border-[var(--color-outline)] bg-[var(--color-surface)] px-6 text-sm font-bold text-[var(--color-text)] transition-transform hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-action)]"
              >
                See Parité in action
              </a>
            </div>

            <p className="mt-6 flex max-w-2xl items-center gap-2 text-xs font-semibold leading-6 text-[var(--color-muted)] sm:text-sm">
              <DoodleCheck className="h-6 w-6 shrink-0" />
              <span>Free to use. No bank connection. No payment processing.</span>
            </p>
          </div>

          <LaunchPromoVisual eager />
        </div>
      </section>

      <section id="product" className="scroll-mt-24 border-y-[1.5px] border-dashed border-[var(--color-outline)]/40 bg-[var(--color-surface)]/70">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <div className="mx-auto mb-10 max-w-3xl text-center lg:mb-14">
            <p className={eyebrowClass}>
              Inside Parité
            </p>
            <h2 className={sectionTitleClass}>
              One shared picture. No awkward math.
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-[var(--color-muted)] sm:text-base">
              Move from the group’s expenses to clear balances and private member access without stitching together a spreadsheet, chat thread, and calculator.
            </p>
          </div>

          <ProductShowcase />
        </div>
      </section>

      <section id="why-parite" className="relative scroll-mt-24 overflow-hidden bg-forest">
        <DoodleSparkle className="absolute right-[8%] top-10 hidden h-10 w-10 opacity-90 lg:block" color="#E0D1B4" />
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-14">
            <div className="max-w-xl">
              <p className="font-hand text-[1.9rem] leading-none text-beige">
                Built for real groups
              </p>
              <h2 className="mt-3 font-display text-3xl font-bold leading-[1.05] text-cream sm:text-5xl">
                The details are the product.
              </h2>
              <p className="mt-5 text-sm leading-7 text-[#e9ddc5] sm:text-base">
                Different payers, different currencies, a service fee, one person joining late — Parité keeps the edge cases visible without making the group learn accounting.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {features.map((feature, index) => {
                const Doodle = feature.doodle;

                return (
                  <article
                    key={feature.title}
                    className={`rounded-3xl border-[1.5px] border-beige/40 bg-forest-soft p-5 sm:p-6 ${index % 2 === 0 ? 'sm:-rotate-[0.6deg]' : 'sm:rotate-[0.6deg]'}`}
                  >
                    <span className="block h-[4.5rem] w-[4.5rem] text-beige">
                      <Doodle className="h-full w-full" />
                    </span>
                    <h3 className="mt-4 font-display text-lg font-bold text-cream">
                      {feature.title}
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-[#e9ddc5]">
                      {feature.body}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-24">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <div className="max-w-2xl">
            <p className={eyebrowClass}>
              Three simple moves
            </p>
            <h2 className={sectionTitleClass}>
              From first expense to final settlement.
            </h2>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {steps.map((step, index) => {
              const Doodle = step.doodle;

              return (
                <article key={step.title} className={`relative overflow-hidden p-6 ${outlinedCardClass}`}>
                  <span className="absolute right-5 top-2 font-hand text-6xl font-bold leading-none text-[var(--color-action)]" aria-hidden="true">
                    {index + 1}
                  </span>
                  <span className={`relative flex items-end ${step.doodleClassName}`}>
                    <Doodle className="h-full w-full" />
                  </span>
                  <h3 className="relative mt-6 font-display text-xl font-bold text-[var(--color-text)]">
                    {step.title}
                  </h3>
                  <p className="relative mt-2 text-sm leading-6 text-[var(--color-muted)]">
                    {step.body}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="border-y-[1.5px] border-dashed border-[var(--color-outline)]/40 bg-[var(--color-wash-beige)]">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-16 sm:px-6 sm:py-20 lg:grid-cols-[minmax(0,0.9fr)_minmax(22rem,0.7fr)] lg:px-8 lg:py-24">
          <div className="max-w-2xl">
            <DoodleFriends className="h-28 w-44 sm:h-32 sm:w-52" />
            <p className={`mt-6 ${eyebrowClass}`}>
              Your next group
            </p>
            <h2 className={sectionTitleClass}>
              Start with a clear balance.
            </h2>
            <p className="mt-5 max-w-xl text-sm leading-7 text-[var(--color-muted)] sm:text-base">
              Create an account, open a private group, and give everyone one trusted place to see the trip’s shared expenses.
            </p>
            <div className="mt-7 flex flex-col gap-3 text-sm font-semibold text-[var(--color-text)] sm:flex-row sm:flex-wrap sm:gap-x-6">
              <span className="flex items-center gap-2"><DoodleCheck className="h-6 w-6" /> Free to use</span>
              <span className="flex items-center gap-2"><DoodleCheck className="h-6 w-6" /> Private groups</span>
              <span className="flex items-center gap-2"><DoodleCheck className="h-6 w-6" /> Exportable records</span>
            </div>
          </div>

          <div className="w-full max-w-md justify-self-center lg:justify-self-end">
            {authCard}
          </div>
        </div>
      </section>

      <section id="faq" className="scroll-mt-24">
        <div className="mx-auto max-w-5xl px-5 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <div className="relative text-center">
            <p className={eyebrowClass}>
              Good to know
            </p>
            <h2 className={sectionTitleClass}>
              Frequently asked questions
            </h2>
            <DoodleSparkle className="absolute -top-2 right-[12%] hidden h-9 w-9 sm:block" />
          </div>

          <div className="mt-10 grid gap-4 md:grid-cols-2">
            {faqs.map(item => (
              <article key={item.question} className={`p-6 ${outlinedCardClass}`}>
                <h3 className="font-display text-lg font-bold leading-snug text-[var(--color-text)]">
                  {item.question}
                </h3>
                <p className="mt-3 text-sm leading-6 text-[var(--color-muted)]">
                  {item.answer}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </main>

    <footer className="border-t-[1.5px] border-[var(--color-outline)] bg-[var(--color-surface)]/70">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-7 text-[var(--color-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <span className="flex items-center gap-2 font-display text-lg font-bold text-[var(--color-text)]">
          <ParityMark className="h-7 w-7" />
          Parité
        </span>
        <span className="font-hand text-xl leading-none">Private group expenses, clear balances, calmer trips.</span>
      </div>
    </footer>
  </div>
);
