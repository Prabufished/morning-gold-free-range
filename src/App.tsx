import { useMemo, useRef, useState } from 'react'
import LifelikeMeadow from './components/originkit/ui/lifelike-meadow'
import ChickenLayer from './components/ChickenLayer'
import RangeFlight from './components/RangeFlight'
import Photo from './components/Photo'
import TiltCard from './components/TiltCard'
import { useEffect } from 'react'

const FARM = 'Tui Valley Free-range Egg Farm'
const WA_NUMBER = '64274495717'
const PHONE = '+64 27 449 5717'
const ADDRESS = '46 Ryall Road, Paeroa'
const MAP_Q = encodeURIComponent('46 Ryall Road, Paeroa, New Zealand')
const MAP_URL = `https://www.google.com/maps/search/?api=1&query=${MAP_Q}`
const waLink = (msg: string) => `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(msg)}`
console.assert(waLink('a b') === 'https://wa.me/64274495717?text=a%20b', 'waLink format')

const btn = 'inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold tracking-wide transition active:scale-[.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yolk'
const eyebrow = 'font-mono text-[11px] uppercase tracking-[.22em]'

const SHOP = [
  { k: 'eggs', photo: 'shop-eggs', t: 'Free-range eggs', d: 'Brown eggs by the dozen or by the 30-egg tray. Pick up at the farm gate or ask about delivery near you.', cta: 'Build an egg order', href: '#order' },
  { k: 'hens', photo: 'shop-hens', t: 'Point-of-lay hens', d: 'Young hens just about to start laying, raised on the range. The quickest way to fresh eggs at home.', cta: 'Ask about hens', wa: `Hi ${FARM}, I'm interested in point-of-lay hens. How many are available and when?` },
  { k: 'chicks', photo: 'shop-chicks', t: 'Chicks', d: 'Day-old and started chicks when a hatch is on. Message to go on the list for the next one.', cta: 'Ask about chicks', wa: `Hi ${FARM}, please add me to the list for the next batch of chicks.` },
  { k: 'chicken', photo: 'shop-chicken', t: 'Free-range chicken', d: 'Whole birds and portions in limited numbers, from hens that lived outdoors. Ask what is available this week.', cta: 'Ask about chicken', wa: `Hi ${FARM}, do you have any free-range chicken available this week?` },
]

const FAQ = [
  ['Are the hens really free-range?', 'Yes. They spend their days outside on open pasture and come back into their house at night to roost and lay. They are never caged.'],
  ['How do I pay?', 'We confirm your order and the price on WhatsApp, then agree on payment at pick-up or before delivery.'],
  ['Do you deliver?', 'Tell us your suburb or town when you order and we will let you know if we can deliver there and on which day.'],
  ['How fresh are the eggs?', 'They are collected every morning and packed the same day. Keep them in the fridge once they reach your kitchen.'],
  ['Can I bring the kids to visit?', 'Yes, family and school visits are welcome by booking. Wear closed shoes and come ready to collect an egg or two.'],
  ['Why are some eggs different sizes?', 'Young hens lay smaller eggs and older hens lay larger ones. Every carton is a mix from the same flock.'],
]

/* ─────────────────────────────── hero ─────────────────────────────── */
function Hero() {
  const stage = useRef<HTMLDivElement>(null)
  const [eggs, setEggs] = useState(0)
  const [hint, setHint] = useState(true)
  const label = eggs === 0 ? 'Tap a hen. Tap an egg to collect it.'
    : eggs < 12 ? `${eggs} egg${eggs > 1 ? 's' : ''} collected. ${12 - eggs} to a dozen.`
    : `A full dozen! Want real ones?`

  return (
    <section id="top" className="relative h-[100svh] min-h-[560px] w-full overflow-hidden bg-black">
      <div ref={stage} className="absolute inset-0" onClick={() => setHint(false)}>
        <LifelikeMeadow
          look={{ glow: 4, rays: 4, focus: 5, grain: 3, vignette: 3 }}
          meadow={{ grass: 7, trees: 6, flowers: 6, butterflies: 5 }}
          palette={{ sky: 'day', grass: 'spring', flowers: 'blush' }}
          pointer={{ brush: 5, swarm: true, spring: 5 }}
          advanced={{ fov: 38, haze: 1, seed: 27, focusAt: 5, quality: 'auto', shadows: true, sunTurn: 0, exposure: 1, sunHeight: 0, pixelRatio: 1.5, saturation: 1.05 }}
          placement={{ x: 0, y: 0, tilt: 0, angle: 0 }}
          style={{ aspectRatio: 'auto' }}
        />
        <ChickenLayer host={stage} onCollect={() => setEggs(n => n + 1)} />
      </div>
      {/* Bright sky: darken the top so the cream headline stays readable. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[70%] bg-gradient-to-b from-black/55 via-black/25 to-transparent" />

      {/* Overlay never blocks the meadow; only its controls take pointer events. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col items-center px-6 pt-28 text-center [text-shadow:0_2px_12px_rgba(0,0,0,.6)] sm:pt-32">
        <p className={`${eyebrow} text-gold/80`}>Free-range hens · Paeroa, New Zealand</p>
        <h1 className="mt-5 max-w-4xl font-serif text-5xl leading-[1.02] font-light text-cream sm:text-7xl">
          Eggs from hens <em className="text-yolk">who roam all day.</em>
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-cream/70 sm:text-lg">
          Our flock lives out on open pasture: scratching, dust-bathing and laying in their own good time. Fresh eggs, hens, chicks and farm visits.
        </p>
        <div className="pointer-events-auto mt-8 flex flex-wrap justify-center gap-3">
          <a href="#order" className={`${btn} bg-yolk text-night hover:bg-gold`}>Order eggs</a>
          <a href={waLink(`Hi ${FARM}, I have a question.`)} target="_blank" rel="noopener" className={`${btn} border border-cream/30 text-cream hover:bg-cream/10`}>Message on WhatsApp</a>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center px-4">
        <div aria-live="polite" className="pointer-events-auto flex items-center gap-3 rounded-full border border-cream/15 bg-black/55 py-2 pr-2 pl-5 font-mono text-xs text-cream/85 backdrop-blur-md">
          <span className={hint && eggs === 0 ? 'animate-pulse' : ''}>{label}</span>
          {eggs >= 12
            ? <a href="#order" className="rounded-full bg-yolk px-4 py-1.5 font-semibold text-night">Order a dozen</a>
            : <span className="rounded-full bg-cream/10 px-3 py-1.5 tabular-nums text-yolk">{eggs}/12</span>}
        </div>
      </div>
    </section>
  )
}

/* ─────────────────────────────── order ─────────────────────────────── */
function nextDays() {
  const nz = new Intl.DateTimeFormat('en-NZ', { timeZone: 'Pacific/Auckland', weekday: 'short', day: 'numeric', month: 'short' })
  const long = new Intl.DateTimeFormat('en-NZ', { timeZone: 'Pacific/Auckland', weekday: 'long', day: 'numeric', month: 'long' })
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() + (i + 1) * 864e5)
    return { short: nz.format(d), long: long.format(d) }
  })
}

function Order() {
  const days = useMemo(nextDays, [])
  const [pack, setPack] = useState<'dozen' | 'tray'>('dozen')
  const [qty, setQty] = useState(2)
  const [mode, setMode] = useState<'pickup' | 'delivery'>('pickup')
  const [day, setDay] = useState(0)
  const [name, setName] = useState('')
  const [sub, setSub] = useState('')
  const [err, setErr] = useState('')

  const per = pack === 'dozen' ? 12 : 30
  const unit = pack === 'dozen' ? 'dozen' : qty > 1 ? 'trays' : 'tray'
  const summary = `${qty} ${unit} (${qty * per} eggs)`
  const shown = Math.min(qty, 12)

  const send = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setErr('Please add your name.')
    if (mode === 'delivery' && !sub.trim()) return setErr('Please add your suburb or town for delivery.')
    setErr('')
    const where = mode === 'pickup' ? `Pick-up from the farm (${ADDRESS}), ${days[day].long}.` : `Delivery to ${sub.trim()}, ${days[day].long}.`
    window.open(waLink(`Hi ${FARM}, I'd like to order ${summary}.\n${where}\nName: ${name.trim()}`), '_blank', 'noopener')
  }

  const seg = (on: boolean) => `rounded-2xl border px-4 py-3 text-left transition ${on ? 'border-night bg-night text-cream' : 'border-night/15 bg-white hover:border-night/40'}`

  return (
    <section id="order" className="bg-paper px-6 py-24 text-night sm:py-32">
      <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-[1fr_1.1fr]">
        <div className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <p className={`${eyebrow} text-pasture/70`}>Egg order</p>
          <h2 className="mt-4 font-serif text-4xl leading-tight font-light sm:text-5xl">Fill your basket. <em>We'll confirm on WhatsApp.</em></h2>
          <p className="mt-4 max-w-md text-night/70">Pick a pack and a day. We reply with the price and pick-up details, usually the same day.</p>
          {/* the basket: one glyph egg per egg, capped so a big order still fits */}
          <div aria-hidden="true" className="relative mt-10 overflow-hidden rounded-3xl bg-pasture p-6 pt-40 shadow-[0_30px_60px_-35px_rgba(0,0,0,.6)]">
            <Photo name="range-nest" alt="" className="!absolute inset-0" imgClass="object-[50%_60%]" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />
            <div className="relative">
            <div className="flex flex-wrap gap-3">
              {Array.from({ length: shown }, (_, i) => (
                <div key={`${pack}-${i}`} className="grid grid-cols-6 gap-[3px] rounded-lg bg-[#c9b48a] p-2 shadow" style={{ animation: 'drop .45s cubic-bezier(.3,1.4,.6,1) both', animationDelay: `${i * 30}ms` }}>
                  {Array.from({ length: per === 12 ? 12 : 30 }, (_, j) => (
                    <span key={j} className="block h-2.5 w-2 rounded-[50%_50%_45%_45%/60%_60%_40%_40%] bg-[#d9925a]" />
                  ))}
                </div>
              ))}
              {qty > 12 && <span className="self-center font-mono text-sm text-gold">+{qty - 12}</span>}
            </div>
            <p className="mt-5 font-serif text-2xl text-cream">{summary}</p>
            </div>
          </div>
        </div>

        <form onSubmit={send} noValidate className="min-w-0 rounded-[28px] bg-white p-6 shadow-[0_20px_60px_-30px_rgba(0,0,0,.35)] sm:p-8">
          <fieldset>
            <legend className={`${eyebrow} text-night/55`}>Pack</legend>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {(['dozen', 'tray'] as const).map(p => (
                <button key={p} type="button" aria-pressed={pack === p} onClick={() => setPack(p)} className={seg(pack === p)}>
                  <span className="block font-serif text-xl capitalize">{p}</span>
                  <span className="font-mono text-xs opacity-70">{p === 'dozen' ? '12 eggs' : '30 eggs'}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="mt-7">
            <legend className={`${eyebrow} text-night/55`}>How many</legend>
            <div className="mt-3 flex items-center gap-4">
              <button type="button" aria-label="One less" onClick={() => setQty(q => Math.max(1, q - 1))} className="size-11 rounded-full border border-night/20 text-xl hover:bg-night/5">−</button>
              <output aria-live="polite" className="w-10 text-center font-serif text-3xl tabular-nums">{qty}</output>
              <button type="button" aria-label="One more" onClick={() => setQty(q => Math.min(40, q + 1))} className="size-11 rounded-full border border-night/20 text-xl hover:bg-night/5">+</button>
              <span className="text-sm text-night/60">{pack === 'dozen' ? 'dozens' : 'trays'}</span>
            </div>
          </fieldset>

          <fieldset className="mt-7">
            <legend className={`${eyebrow} text-night/55`}>Pick-up or delivery</legend>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <button type="button" aria-pressed={mode === 'pickup'} onClick={() => setMode('pickup')} className={seg(mode === 'pickup')}>
                <span className="block font-serif text-xl">Pick up</span><span className="font-mono text-xs opacity-70">{ADDRESS}</span>
              </button>
              <button type="button" aria-pressed={mode === 'delivery'} onClick={() => setMode('delivery')} className={seg(mode === 'delivery')}>
                <span className="block font-serif text-xl">Delivery</span><span className="font-mono text-xs opacity-70">tell us your suburb</span>
              </button>
            </div>
          </fieldset>

          <fieldset className="mt-7">
            <legend className={`${eyebrow} text-night/55`}>Day</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {days.map((d, i) => (
                <button key={d.short} type="button" aria-pressed={day === i} onClick={() => setDay(i)}
                  className={`rounded-full border px-3.5 py-2 font-mono text-xs transition ${day === i ? 'border-yolk bg-yolk text-night' : 'border-night/15 hover:border-night/40'}`}>{d.short}</button>
              ))}
            </div>
          </fieldset>

          <div className="mt-7 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className={`${eyebrow} text-night/55`}>Your name</span>
              <input value={name} onChange={e => setName(e.target.value)} autoComplete="name" className="mt-2 w-full rounded-xl border border-night/15 px-4 py-3 outline-none focus:border-night" />
            </label>
            {mode === 'delivery' && (
              <label className="block">
                <span className={`${eyebrow} text-night/55`}>Suburb or town</span>
                <input value={sub} onChange={e => setSub(e.target.value)} autoComplete="address-level2" className="mt-2 w-full rounded-xl border border-night/15 px-4 py-3 outline-none focus:border-night" />
              </label>
            )}
          </div>

          {err && <p role="alert" className="mt-4 text-sm font-medium text-red-700">{err}</p>}
          <button type="submit" className={`${btn} mt-7 w-full bg-wa py-4 text-white hover:brightness-110`}>Send order on WhatsApp</button>
          <p className="mt-3 text-center text-xs text-night/50">Nothing is charged here. We confirm price and timing with you first.</p>
        </form>
      </div>
    </section>
  )
}

/* ─────────────────────────────── visit ─────────────────────────────── */
function Visit() {
  const [date, setDate] = useState('')
  const [group, setGroup] = useState('Family')
  const [people, setPeople] = useState(4)
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const min = new Date(Date.now() + 864e5).toLocaleDateString('en-CA', { timeZone: 'Pacific/Auckland' })

  const send = (e: React.FormEvent) => {
    e.preventDefault()
    if (!date) return setErr('Please pick a date.')
    if (!name.trim()) return setErr('Please add your name.')
    setErr('')
    const nice = new Date(date + 'T12:00').toLocaleDateString('en-NZ', { weekday: 'long', day: 'numeric', month: 'long' })
    window.open(waLink(`Hi ${FARM}, I'd like to book a farm visit.\n${group}, ${people} people, ${nice}.\nName: ${name.trim()}`), '_blank', 'noopener')
  }
  const field = 'mt-2 w-full rounded-xl border border-cream/20 bg-white/5 px-4 py-3 text-cream outline-none focus:border-yolk [color-scheme:dark]'

  return (
    <section id="visit" className="relative overflow-hidden bg-pasture px-6 py-24 text-cream sm:py-32">
      <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2">
        <div className="min-w-0">
          <p className={`${eyebrow} text-gold/80`}>Farm visits</p>
          <h2 className="mt-4 font-serif text-4xl leading-tight font-light sm:text-5xl">Come and meet the flock.</h2>
          <p className="mt-4 max-w-md text-cream/70">Walk the range, scatter some grain, find a warm egg in the nest boxes and take a dozen home. Families, schools and small groups, by booking.</p>
          <ul className="mt-8 space-y-3 font-mono text-sm text-cream/80">
            <li>— Closed shoes, please</li>
            <li>— Hands washed before and after</li>
            <li>— Dogs stay home; the hens get nervous</li>
          </ul>
          <a href={MAP_URL} target="_blank" rel="noopener" className="mt-8 block overflow-hidden rounded-2xl border border-cream/10 transition hover:border-yolk/60">
            <iframe title={`Map: ${ADDRESS}`} src={`https://maps.google.com/maps?q=${MAP_Q}&z=14&output=embed`} loading="lazy" className="pointer-events-none h-56 w-full grayscale invert-[.9] hue-rotate-180" />
            <span className="flex items-center justify-between bg-black/30 px-4 py-3 font-mono text-xs text-cream/80">{ADDRESS}<span className="text-yolk">Open in Maps →</span></span>
          </a>
        </div>
        <div className="min-w-0">
        <Photo name="visit-family" alt="A child holding a fresh egg among the hens" className="mb-6 aspect-[3/2] rounded-[28px]" />
        <form onSubmit={send} noValidate className="rounded-[28px] border border-cream/10 bg-black/25 p-6 sm:p-8">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className={`${eyebrow} text-cream/60`}>Date</span>
              <input type="date" min={min} value={date} onChange={e => setDate(e.target.value)} className={field} /></label>
            <label className="block"><span className={`${eyebrow} text-cream/60`}>Group</span>
              <select value={group} onChange={e => setGroup(e.target.value)} className={field}>
                {['Family', 'School or kindy', 'Community group', 'Other'].map(g => <option key={g} className="text-night">{g}</option>)}
              </select></label>
            <label className="block"><span className={`${eyebrow} text-cream/60`}>People</span>
              <input type="number" min={1} max={60} value={people} onChange={e => setPeople(Math.max(1, Math.min(60, +e.target.value || 1)))} className={field} /></label>
            <label className="block"><span className={`${eyebrow} text-cream/60`}>Your name</span>
              <input value={name} onChange={e => setName(e.target.value)} autoComplete="name" className={field} /></label>
          </div>
          {err && <p role="alert" className="mt-4 text-sm font-medium text-yolk">{err}</p>}
          <button type="submit" className={`${btn} mt-6 w-full bg-yolk py-4 text-night hover:bg-gold`}>Request a visit on WhatsApp</button>
        </form>
        </div>
      </div>
    </section>
  )
}

/* ───────────────────────────── hills banner ───────────────────────────── */
function Hills() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const img = ref.current!
    const on = () => {
      const r = img.parentElement!.getBoundingClientRect()
      const t = (r.top + r.height / 2 - innerHeight / 2) / innerHeight
      img.style.transform = `translateY(${t * -14}%) scale(1.25)`
    }
    on(); addEventListener('scroll', on, { passive: true })
    return () => removeEventListener('scroll', on)
  }, [])
  return (
    <section aria-label="The farm in Paeroa" className="relative h-[80svh] overflow-hidden bg-pasture">
      <div ref={ref} className="absolute inset-0 will-change-transform" style={{ transform: 'scale(1.25)' }}>
        <Photo name="farm-hills" alt="Hens across a green paddock with hills behind" className="h-full w-full" />
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-black/30" />
      <div data-reveal className="absolute inset-x-0 bottom-0 mx-auto max-w-6xl px-6 pb-14 text-cream">
        <p className={`${eyebrow} text-gold`}>{ADDRESS}</p>
        <p className="mt-3 max-w-3xl font-serif text-4xl leading-tight font-light sm:text-6xl">Grass under their feet, <em className="text-yolk">sky over their heads.</em></p>
      </div>
    </section>
  )
}

/* ─────────────────────────────── page ─────────────────────────────── */
export default function App() {
  useEffect(() => {
    const els = document.querySelectorAll('[data-reveal]')
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) } }), { rootMargin: '0px 0px -12% 0px' })
    els.forEach(el => io.observe(el))
    return () => io.disconnect()
  }, [])
  return (
    <>
      <style>{`[data-reveal]{opacity:0;transform:translateY(40px);transition:opacity .9s ease,transform .9s cubic-bezier(.2,.7,.2,1)}[data-reveal].in{opacity:1;transform:none}
        @media (prefers-reduced-motion: reduce){[data-reveal]{opacity:1;transform:none}}
        @keyframes drop{from{transform:translateY(-18px) scale(.9);opacity:0}to{transform:none;opacity:1}}
        @media (prefers-reduced-motion: reduce){*{animation:none!important;transition:none!important}}`}</style>

      <header className="fixed inset-x-0 top-0 z-40 flex items-center justify-between bg-black/45 px-5 py-3 backdrop-blur-md sm:px-8">
        <a href="#top" className="flex items-center gap-2 font-serif text-lg text-cream drop-shadow"><span className="font-mono text-yolk">0</span><span className="sm:hidden">Tui Valley</span><span className="hidden sm:inline">{FARM}</span></a>
        <nav className="flex items-center gap-1 text-sm text-cream/80">
          {[['#range', 'The range'], ['#shop', 'Shop'], ['#visit', 'Visit'], ['#faq', 'FAQ']].map(([h, t]) => (
            <a key={h} href={h} className="hidden rounded-full px-3 py-2 hover:bg-white/10 md:block">{t}</a>
          ))}
          <a href={waLink(`Hi ${FARM}, I have a question.`)} target="_blank" rel="noopener" className="ml-2 rounded-full bg-wa px-4 py-2 font-semibold text-white">WhatsApp</a>
        </nav>
      </header>

      <main>
        <Hero />

        <RangeFlight />

        <section id="shop" className="bg-cream px-6 py-24 text-night sm:py-32">
          <div className="mx-auto max-w-6xl">
            <div data-reveal className="flex flex-wrap items-end justify-between gap-6">
              <div>
                <p className={`${eyebrow} text-pasture/70`}>From the farm</p>
                <h2 className="mt-4 font-serif text-4xl leading-tight font-light sm:text-6xl">Eggs, hens, chicks <em className="text-pasture">and chicken.</em></h2>
              </div>
              <p className="max-w-sm text-night/65">Everything is raised here on the range. Message us and we will tell you what is ready this week.</p>
            </div>
            <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {SHOP.map((s, i) => (
                <div key={s.k} data-reveal style={{ transitionDelay: `${i * 90}ms` }}>
                  <TiltCard className="flex h-full flex-col overflow-hidden rounded-[26px] bg-white shadow-[0_30px_60px_-40px_rgba(0,0,0,.5)]">
                    <Photo name={s.photo} alt={s.t} className="aspect-[4/5]" imgClass="transition-transform duration-700 group-hover:scale-105" />
                    <div className="flex flex-1 flex-col p-6 [transform:translateZ(30px)]">
                      <h3 className="font-serif text-2xl">{s.t}</h3>
                      <p className="mt-2 flex-1 text-sm leading-relaxed text-night/65">{s.d}</p>
                      <a href={s.href ?? waLink(s.wa!)} {...(s.wa ? { target: '_blank', rel: 'noopener' } : {})}
                        className={`${btn} mt-5 ${s.wa ? 'bg-wa text-white hover:brightness-110' : 'bg-yolk text-night hover:bg-gold'}`}>{s.cta}</a>
                    </div>
                  </TiltCard>
                </div>
              ))}
            </div>
          </div>
        </section>

        <Hills />

        <Order />
        <Visit />

        <section id="faq" className="bg-paper px-6 py-24 text-night sm:py-32">
          <div className="mx-auto max-w-3xl">
            <p className={`${eyebrow} text-pasture/70`}>Questions</p>
            <h2 className="mt-4 font-serif text-4xl font-light sm:text-5xl">Good to know.</h2>
            <div className="mt-10 divide-y divide-night/10 border-y border-night/10">
              {FAQ.map(([q, a]) => (
                <details key={q} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 font-serif text-xl">
                    {q}<span aria-hidden="true" className="font-mono text-yolk transition group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-3 leading-relaxed text-night/70">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-night px-6 py-16 text-cream/70">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-serif text-3xl text-cream">{FARM}</p>
            <p className="mt-2 text-sm">Free-range hens on open pasture in Paeroa, New Zealand.</p>
            <a href={MAP_URL} target="_blank" rel="noopener" className="mt-1 block text-sm hover:text-yolk">{ADDRESS} · Directions</a>
          </div>
          <div className="flex flex-col gap-2 text-sm sm:items-end">
            <a href={waLink(`Hi ${FARM}, I have a question.`)} target="_blank" rel="noopener" className="font-semibold text-cream hover:text-yolk">WhatsApp {PHONE}</a>
            <a href={`tel:+${WA_NUMBER}`} className="hover:text-yolk">Call {PHONE}</a>
            <p className="font-mono text-xs text-cream/40">Meadow by Originkit</p>
          </div>
        </div>
      </footer>
    </>
  )
}
