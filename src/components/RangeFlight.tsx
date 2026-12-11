import { useEffect, useRef } from 'react'
import Photo from './Photo'

const STOPS = [
  { name: 'range-dawn', when: 'Sunrise', title: 'Doors open.', text: 'The henhouse opens and the flock steps down the ramp onto wet, dewy grass.', sky: ['#1d2340', '#c9784a'] },
  { name: 'range-nest', when: 'Morning', title: 'Eggs collected by hand.', text: 'Nest boxes are checked and the eggs gathered, candled and packed the same day.', sky: ['#56799c', '#e6cfa0'] },
  { name: 'range-forage', when: 'Midday', title: 'Out on the pasture.', text: 'Scratching through clover, chasing bugs and grazing grass, wherever they like.', sky: ['#3f78ab', '#cfe0c4'] },
  { name: 'range-dustbath', when: 'Afternoon', title: 'Dust bath, then a nap.', text: 'A warm patch of earth, wings fluffed. It keeps their feathers clean and healthy.', sky: ['#5c84aa', '#e7bd73'] },
  { name: 'range-dusk', when: 'Dusk', title: 'Home to roost.', text: 'As the light goes they walk themselves home, and the doors close for the night.', sky: ['#121731', '#b0546a'] },
]
const GAP = 1500 // px of depth between photos

const mix = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
  const x = p(a), y = p(b)
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`
}

/** "A day on the range": scrolling flies the camera forward through the day's
 *  photos, hung at different depths, while the sky moves from sunrise to dusk. */
export default function RangeFlight() {
  const sec = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const cards = useRef<(HTMLDivElement | null)[]>([])
  const caps = useRef<(HTMLDivElement | null)[]>([])
  const intro = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    const frame = () => {
      raf = 0
      const s = sec.current!, r = s.getBoundingClientRect(), vh = innerHeight
      const p = Math.min(1, Math.max(0, -r.top / (r.height - vh)))
      const last = STOPS.length - 1, cam = p * last * GAP
      const narrow = innerWidth < 768
      cards.current.forEach((el, i) => {
        if (!el) return
        const back = narrow ? 120 : 450, z = cam - i * GAP - back // the photo in focus hangs a little back from the camera, fully in view
        const x = (i % 2 ? 1 : -1) * (narrow ? 3 : 10)
        const fade = z > -back ? Math.max(0, 1 - (z + back) / 600) : Math.max(0, 1 + (z + GAP) / (GAP * 2.2))
        el.style.transform = `translate3d(calc(-50% + ${x}vw), -62%, ${z}px) rotateY(${(i % 2 ? -1 : 1) * 8}deg)`
        el.style.opacity = String(Math.min(1, fade))
        el.style.visibility = fade <= 0.01 ? 'hidden' : 'visible'
      })
      const at = p * last, i0 = Math.floor(at), t = at - i0
      const a = STOPS[i0], b = STOPS[Math.min(last, i0 + 1)]
      stage.current!.style.background = `linear-gradient(${mix(a.sky[0], b.sky[0], t)}, ${mix(a.sky[1], b.sky[1], t)})`
      caps.current.forEach((el, i) => {
        if (!el) return
        const on = Math.max(0, 1 - Math.abs(at - i) * 2.2)
        el.style.opacity = String(on)
        el.style.transform = `translateY(${(1 - on) * 24}px)`
      })
      intro.current!.style.opacity = String(Math.max(0, 1 - p * 10))
      bar.current!.style.transform = `scaleX(${p})`
    }
    const kick = () => { if (!raf) raf = requestAnimationFrame(frame) }
    frame()
    addEventListener('scroll', kick, { passive: true })
    addEventListener('resize', kick)
    return () => { removeEventListener('scroll', kick); removeEventListener('resize', kick); cancelAnimationFrame(raf) }
  }, [])

  return (
    <section id="range" ref={sec} className="relative motion-safe:h-[600vh]">
      {/* Reduced motion: the same story as a plain list, no flight. */}
      <div className="hidden bg-night px-6 py-24 text-cream motion-reduce:block">
        <h2 className="font-serif text-4xl font-light">A day on the range</h2>
        <div className="mt-10 grid gap-10 md:grid-cols-2">
          {STOPS.map(s => (
            <div key={s.name}><Photo name={s.name} alt={s.title} className="aspect-[3/2] rounded-2xl" />
              <p className="mt-4 font-mono text-xs tracking-[.2em] text-yolk uppercase">{s.when}</p>
              <h3 className="mt-1 font-serif text-2xl">{s.title}</h3><p className="mt-1 text-cream/70">{s.text}</p></div>
          ))}
        </div>
      </div>

      <div ref={stage} className="sticky top-0 h-[100svh] overflow-hidden motion-reduce:hidden" style={{ perspective: '1100px', background: '#1d2340' }}>
        <div className="absolute inset-0 [transform-style:preserve-3d]">
          {STOPS.map((s, i) => (
            <div key={s.name} ref={el => { cards.current[i] = el }}
              className="absolute top-1/2 left-1/2 w-[84vw] max-w-[780px] rounded-[22px] bg-white/90 p-2 shadow-[0_40px_120px_-30px_rgba(0,0,0,.7)] will-change-transform md:w-[56vw]">
              <Photo name={s.name} alt={s.title} eager className="aspect-[3/2] rounded-[16px]" />
            </div>
          ))}
        </div>

        <div ref={intro} className="pointer-events-none absolute inset-x-0 top-[14vh] text-center text-cream">
          <p className="font-mono text-[11px] tracking-[.22em] text-gold uppercase">Scroll through</p>
          <h2 className="mt-3 font-serif text-5xl font-light sm:text-6xl">A day on the range</h2>
        </div>

        {STOPS.map((s, i) => (
          <div key={s.name} ref={el => { caps.current[i] = el }} style={{ opacity: i ? 0 : 1 }}
            className="pointer-events-none absolute bottom-[7vh] left-1/2 w-[min(88vw,560px)] -translate-x-1/2 rounded-2xl bg-black/45 p-5 text-center text-cream backdrop-blur-md sm:p-6">
            <p className="font-mono text-[11px] tracking-[.22em] text-yolk uppercase">{String(i + 1).padStart(2, '0')} · {s.when}</p>
            <h3 className="mt-2 font-serif text-3xl leading-tight">{s.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-cream/80 sm:text-base">{s.text}</p>
          </div>
        ))}

        <div className="absolute inset-x-0 bottom-0 h-1 bg-white/10"><div ref={bar} className="h-full origin-left bg-yolk" style={{ transform: 'scaleX(0)' }} /></div>
      </div>
    </section>
  )
}
