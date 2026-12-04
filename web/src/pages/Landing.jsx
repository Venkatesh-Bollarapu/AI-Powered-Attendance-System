import { ArrowRight, EyeOff, Images, Sun, ClipboardList, ShieldCheck, Server, ScanFace } from 'lucide-react'
import HeroVisual from '../components/HeroVisual.jsx'
import AugmentDemo from '../components/AugmentDemo.jsx'
import BeforeAfter from '../components/BeforeAfter.jsx'
import { btn } from '../components/ui.jsx'
import { REPO_URL, AUTHOR, APP_NAME } from '../config.js'

function GithubIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.18 1.83 1.18 3.09 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  )
}

export function Brand({ className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-tight ${className}`}>
      <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="#2339b3" />
        <circle cx="16" cy="13" r="5" fill="#fff" />
        <path d="M7 26c1-5 5-7.5 9-7.5s8 2.5 9 7.5" fill="#fff" />
        <path d="M21 6.5l2.2 2.2 4-4" fill="none" stroke="#6ee7a8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {APP_NAME}
    </span>
  )
}

function Nav() {
  const link = 'hidden rounded-lg px-3 py-2 text-sm text-mute transition hover:text-ink md:inline-block'
  return (
    <header className="sticky top-0 z-30 border-b border-rule bg-paper/85 backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <a href="#/" aria-label={`${APP_NAME} home`}><Brand /></a>
        <nav className="flex items-center gap-1" aria-label="Main">
          <a className={link} href="#how">How it works</a>
          <a className={link} href="#one-photo">One photo</a>
          <a className={link} href="#lowlight">Dim light</a>
          <a className={link} href="#privacy">Privacy</a>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="ml-1 hidden rounded-lg p-2 text-mute transition hover:text-ink sm:block" aria-label="Source code on GitHub"><GithubIcon /></a>
          <a href="#/app" className={`${btn.primary} ml-2 !py-2`}>Open the app</a>
        </nav>
      </div>
    </header>
  )
}

function Hero() {
  return (
    <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-14 pb-20 lg:grid-cols-[1fr_1.15fr] lg:pt-24 lg:pb-28">
      <div>
        <h1 className="font-display text-[2.5rem] leading-[1.04] font-bold sm:text-6xl lg:text-[4rem]">Attendance that starts with one photo.</h1>
        <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-mute">
          Add each person once from a single picture. {APP_NAME}’s Python engine makes a dozen variations of it, then recognises faces from your webcam and adds up how long each person stays in view during the class, even in a dim classroom. It runs on your own computer, so photos are not sent to the cloud.
        </p>
        <div className="mt-9 flex flex-wrap gap-3">
          <a href="#/app" className={btn.primary}>Open the app <ArrowRight size={18} /></a>
          <a href="#how" className={btn.ghost}>See how it works</a>
        </div>
        <p className="mt-6 flex items-center gap-2 text-sm text-mute"><EyeOff size={16} className="text-brand" /> No account and no cloud. Python runs on your computer.</p>
      </div>
      <HeroVisual />
    </section>
  )
}

const FEATURES = [
  { icon: ScanFace, title: 'One photo is enough to start', text: 'Upload a clear, front-facing picture or take one with the camera. No long enrolment session.' },
  { icon: Images, title: 'Twelve variations per photo', text: 'Brightness, grain, soft focus, small tilts and zoom are added to your photo, so the system has seen the person in slightly different conditions.' },
  { icon: Sun, title: 'Built for dim rooms', text: 'OpenCV can brighten dark camera pictures, and averaging a few frames removes grain first. The dim-light lab tests on your own camera whether that actually helps.' },
  { icon: ClipboardList, title: 'Timed attendance', text: 'Set the class length and how long a person must be seen. At the end, everyone who stayed long enough is present and the rest are absent. Download it as a CSV.' },
  { icon: ShieldCheck, title: 'Guards against false ticks', text: 'Time only counts after a person is recognised in consecutive checks, and a strictness slider controls how close a match must be.' },
  { icon: Server, title: 'Python does the work', text: 'This page is the screen. A Python server (OpenCV, MediaPipe, dlib) finds and recognises the faces on your own computer, and can save results to MongoDB.' },
]

function Features() {
  return (
    <section className="border-y border-rule bg-card">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 lg:grid-cols-[0.8fr_1.4fr]">
        <div>
          <h2 className="font-display text-3xl font-bold sm:text-4xl">A roll call that needs only a webcam</h2>
          <p className="mt-4 max-w-sm text-mute">For classrooms, labs, workshops and small teams that want a quick register without buying hardware.</p>
        </div>
        <ul className="grid gap-x-10 sm:grid-cols-2">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-4 border-t border-rule py-6">
              <Icon size={22} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
              <div><h3 className="font-semibold">{title}</h3><p className="mt-1.5 text-[15px] leading-relaxed text-mute">{text}</p></div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

const STEPS = [
  { title: 'Add a person', text: 'Enter a name, add one photo, and confirm the person agreed to be enrolled.' },
  { title: 'Make variations', text: 'The Python server finds the face in the photo and in each variation, and keeps a 128-number description of every one.' },
  { title: 'Start the class', text: 'Set the class length and the time a person must be seen, then start. Each face in view is compared with the stored descriptions, and the closest match adds to that person’s time.' },
  { title: 'Get the register', text: 'When the time is up, anyone seen for long enough is present and the rest are absent, with the seconds each was seen. Download it as a CSV.' },
]

function How() {
  return (
    <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-24">
      <h2 className="font-display max-w-xl text-3xl font-bold sm:text-4xl">From photo to register in four steps</h2>
      <ol className="mt-12 grid gap-8 md:grid-cols-4">
        {STEPS.map((s, i) => (
          <li key={s.title}>
            <div className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-full bg-brand-soft font-display text-sm font-bold text-brand">{i + 1}</span>
              {i < STEPS.length - 1 && <span className="hidden h-px flex-1 bg-rule md:block" aria-hidden="true" />}
            </div>
            <h3 className="mt-5 font-semibold">{s.title}</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-mute">{s.text}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}

function OnePhoto() {
  return (
    <section id="one-photo" className="scroll-mt-20 border-y border-rule bg-card">
      <div className="mx-auto grid max-w-6xl items-start gap-12 px-5 py-24 lg:grid-cols-[0.85fr_1.15fr]">
        <div>
          <h2 className="font-display text-3xl font-bold sm:text-4xl">What “one photo is enough” really means</h2>
          <p className="mt-5 max-w-md leading-relaxed text-mute">The Python server makes copies like these the moment you add a person (the faces here are a small drawn example). They teach the system that the same face can look darker, grainier, softer or slightly tilted.</p>
          <p className="mt-4 max-w-md leading-relaxed text-mute"><strong className="font-semibold text-ink">What it cannot do:</strong> invent a new head angle or a new expression. For best results use a sharp, front-facing, evenly lit photo, and add a second photo for anyone who is not recognised.</p>
        </div>
        <AugmentDemo />
      </div>
    </section>
  )
}

function LowLight() {
  return (
    <section id="lowlight" className="mx-auto grid max-w-6xl scroll-mt-20 items-center gap-12 px-5 py-24 lg:grid-cols-[0.9fr_1.1fr]">
      <div>
        <h2 className="font-display text-3xl font-bold sm:text-4xl">Dim classroom? Test it, don’t guess</h2>
        <p className="mt-5 max-w-md leading-relaxed text-mute">A dark webcam picture is full of grain. Brightening it can help face detection, but it also makes the grain louder, so it does not always help.</p>
        <p className="mt-4 max-w-md leading-relaxed text-mute">The dim-light lab records a few seconds of one enrolled person, darkens those frames in steps, and counts how often that person is still recognised with no boost, with the OpenCV boost, and with a stacked boost that averages several frames to remove grain. Then it recommends a setting, including “leave it off”.</p>
        <a href="#/app?tab=lab" className={`${btn.ghost} mt-8`}>Run the dim-light lab <ArrowRight size={18} /></a>
      </div>
      <BeforeAfter />
    </section>
  )
}

function Privacy() {
  return (
    <section id="privacy" className="scroll-mt-20 border-y border-rule bg-card">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-24 lg:grid-cols-[0.8fr_1.4fr]">
        <div>
          <h2 className="font-display text-3xl font-bold sm:text-4xl">Privacy and responsible use</h2>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className={`${btn.ghost} mt-8`}><GithubIcon size={18} /> View the code</a>
        </div>
        <dl>
          {[
            ['Stays on your computer', 'Camera pictures go only to the Python server running on your computer. It stores each person as numbers plus a small thumbnail in its own folder, and you can delete anyone at any time.'],
            ['Consent first', 'Enrol only people who agreed. The app asks you to confirm this for every person you add.'],
            ['Not a security system', 'Faces can be mistaken, especially in poor light or with look-alikes. Use it for convenience, such as a class register, and let a person check anything that matters.'],
            ['Open source', 'The recognition code is Python (OpenCV, MediaPipe, dlib) with a Node and MongoDB backend, all in the repository.'],
          ].map(([k, v]) => (
            <div key={k} className="grid gap-1 border-t border-rule py-5 sm:grid-cols-[12rem_1fr] sm:gap-6">
              <dt className="font-semibold">{k}</dt><dd className="text-[15px] leading-relaxed text-mute">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

function Closing() {
  return (
    <section className="mx-auto max-w-6xl px-5 py-24 text-center">
      <h2 className="font-display mx-auto max-w-2xl text-3xl font-bold sm:text-5xl">Take the first roll call in a few minutes</h2>
      <p className="mx-auto mt-4 max-w-md text-mute">Start the Python server, add a person, allow the camera, and look at it.</p>
      <a href="#/app" className={`${btn.primary} mt-8`}>Open the app <ArrowRight size={18} /></a>
    </section>
  )
}

export default function Landing() {
  return (
    <div className="min-h-screen">
      <a href="#how" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-brand focus:px-3 focus:py-2 focus:text-white">Skip to content</a>
      <Nav />
      <main><Hero /><Features /><How /><OnePhoto /><LowLight /><Privacy /><Closing /></main>
      <footer className="border-t border-rule">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-5 py-8 text-sm text-mute sm:flex-row sm:items-center">
          <Brand className="text-base" />
          <p>Built by <a className="text-ink underline decoration-rule underline-offset-4 hover:decoration-mute" href={AUTHOR.url} target="_blank" rel="noreferrer">{AUTHOR.name}</a>. Face recognition by OpenCV, MediaPipe and dlib in Python. Photos stay on your computer.</p>
        </div>
      </footer>
    </div>
  )
}
