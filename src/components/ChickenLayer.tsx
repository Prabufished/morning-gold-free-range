import { useEffect, useRef } from 'react'

/**
 * Hens drawn as smooth, shaded birds on a canvas over the meadow.
 *
 * Shapes are drawn in "units" (UNIT px, scaled by depth) so hens nearer the
 * camera are bigger. The layer never takes pointer events itself, so the
 * meadow's own hover and tap still work; clicks are hit-tested from the
 * parent element instead.
 */

type State = 'pop' | 'walk' | 'peck' | 'idle' | 'lay'
type Hen = {
  x: number; y: number; tx: number; ty: number; dir: 1 | -1
  state: State; t: number; dur: number; step: number
  body: string; wing: string; speed: number; bok: number
}
type Egg = { x: number; y: number; born: number; taken: number }

const CELL = 5                       // px per drawing unit, before depth scaling
const HORIZON = 0.55, NEAR = 0.96    // ground band, as fractions of the layer height
const MAX_EGGS = 16
const PLUMAGE = [
  ['#c9742e', '#8c4a1d'], ['#e3a65a', '#b8752f'], ['#f1e7d4', '#cdbfa6'],
  ['#9a5424', '#6a3412'], ['#d98b3a', '#a45a20'], ['#2c2a28', '#15130f'],
]
const rand = (a: number, b: number) => a + Math.random() * (b - a)
// Lighten (k > 0) or darken (k < 0) a #rrggbb colour.
const shade = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16)
  const f = (c: number) => Math.round(k > 0 ? c + (255 - c) * k : c * (1 + k))
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`
}

export default function ChickenLayer({ host, onCollect, onLay }: {
  host: React.RefObject<HTMLElement | null>
  onCollect: () => void
  onLay?: () => void
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const cb = useRef({ onCollect, onLay })
  cb.current = { onCollect, onLay }

  useEffect(() => {
    const cv = ref.current!, root = host.current!
    const ctx = cv.getContext('2d')!
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    let W = 0, H = 0, dpr = 1

    const groundY = (k: number) => H * (HORIZON + (NEAR - HORIZON) * k)
    const depth = (y: number) => Math.min(1, Math.max(0, (y - H * HORIZON) / (H * (NEAR - HORIZON))))
    const size = (y: number) => 1.3 + depth(y) * 1.7          // hen scale in units
    const pickTarget = (h: Hen) => {
      h.tx = rand(W * 0.04, W * 0.96)
      h.ty = groundY(Math.pow(Math.random(), 0.8))
      h.dir = h.tx > h.x ? 1 : -1
    }

    let hens: Hen[] = []
    const eggs: Egg[] = []
    const spawn = () => {
      const n = W < 700 ? 5 : 8
      hens = Array.from({ length: n }, (_, i) => {
        const [body, wing] = PLUMAGE[i % PLUMAGE.length]
        const h: Hen = { x: rand(W * 0.06, W * 0.94), y: groundY(rand(0.08, 1)), tx: 0, ty: 0, dir: 1,
          state: 'pop', t: -i * 0.35, dur: 0.6, step: rand(0, 6), body, wing, speed: rand(26, 44), bok: 0 }
        pickTarget(h)
        return h
      })
      if (reduced) hens.forEach(h => { h.state = 'peck'; h.t = 0; h.dur = 1e9 })
    }

    const resize = () => {
      const r = root.getBoundingClientRect()
      const oldW = W, oldH = H
      W = r.width; H = r.height; dpr = Math.min(devicePixelRatio || 1, 2)
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr)
      if (!hens.length) spawn()
      else if (oldW && oldH) {
        const fx = W / oldW, fy = H / oldH
        for (const o of [...hens, ...eggs]) { o.x *= fx; o.y *= fy }
        hens.forEach(h => { h.tx *= fx; h.ty *= fy })
      }
      if (reduced) draw(performance.now() / 1000)
    }

    /* ── behaviour ── */
    const next = (h: Hen) => {
      const r = Math.random(), live = eggs.filter(e => !e.taken).length
      h.t = 0
      if (r < 0.18 && live < MAX_EGGS) { h.state = 'lay'; h.dur = 1.8 }
      else if (r < 0.62) { h.state = 'peck'; h.dur = rand(1.2, 2.6) }
      else if (r < 0.75) { h.state = 'idle'; h.dur = rand(0.8, 2) }
      else { h.state = 'walk'; pickTarget(h) }
    }
    const layEgg = (h: Hen, now: number) => {
      const s = size(h.y)
      eggs.push({ x: h.x - h.dir * s * CELL * 3.2, y: h.y, born: now, taken: 0 })
      if (eggs.length > MAX_EGGS * 2) eggs.splice(0, eggs.length - MAX_EGGS * 2)
      cb.current.onLay?.()
    }
    const update = (dt: number, now: number) => {
      for (const h of hens) {
        h.t += dt
        if (h.bok > 0) h.bok -= dt
        if (h.state === 'pop') { if (h.t >= h.dur) { h.state = 'walk'; h.t = 0 } continue }
        if (h.state === 'walk') {
          const dx = h.tx - h.x, dy = h.ty - h.y, d = Math.hypot(dx, dy)
          const v = h.speed * (0.6 + size(h.y) * 0.5)
          if (d < 4) next(h)
          else { h.x += dx / d * v * dt; h.y += dy / d * v * dt; h.dir = dx > 0 ? 1 : -1; h.step += dt * 9 }
          continue
        }
        if (h.t >= h.dur) {
          if (h.state === 'lay') { layEgg(h, now); h.state = 'walk'; h.t = 0; pickTarget(h) }
          else next(h)
        }
      }
      for (let i = eggs.length - 1; i >= 0; i--) if (eggs[i].taken && now - eggs[i].taken > 0.9) eggs.splice(i, 1)
    }

    /* ── drawing ── */
    const henShape = (h: Hen) => {
      const s = size(h.y)
      let pop = 1
      if (h.state === 'pop') { const k = h.t / h.dur; if (k <= 0) return; pop = 1 + Math.sin(k * Math.PI) * 0.25 * (1 - k) }
      const sit = h.state === 'lay' ? Math.min(1, h.t / 0.35) * (h.t > h.dur - 0.25 ? (h.dur - h.t) / 0.25 : 1) : 0
      const peck = h.state === 'peck' ? Math.max(0, Math.sin(h.t * 7)) : 0
      const bob = h.state === 'walk' ? Math.abs(Math.sin(h.step)) * 0.3 : 0
      const u = s * CELL * pop
      const c = ctx
      c.save()
      c.translate(h.x, h.y)
      // soft ground shadow (not mirrored, not bobbing)
      c.fillStyle = 'rgba(20,28,8,.32)'
      c.beginPath(); c.ellipse(0, 0, 3.6 * u, 0.7 * u, 0, 0, Math.PI * 2); c.fill()
      c.scale(h.dir * u, u)
      const by = -3.7 + sit * 1.6 - bob
      const dark = shade(h.wing, -0.25), light = shade(h.body, 0.3)

      // legs + toes
      if (sit < 0.9) {
        c.strokeStyle = '#d9962f'; c.lineWidth = 0.36; c.lineCap = 'round'
        const sw = h.state === 'walk' ? Math.sin(h.step) * 0.7 : 0
        for (const [lx, sg] of [[-0.5, 1], [0.7, -1]]) {
          const fx = lx + sw * sg, top = -1.9 + sit * 1.9
          c.beginPath(); c.moveTo(lx, by + 1.6); c.lineTo(lx, top); c.lineTo(fx, 0)
          c.moveTo(fx, 0); c.lineTo(fx + 0.8, 0.05); c.moveTo(fx, 0); c.lineTo(fx + 0.55, 0.35); c.moveTo(fx, 0); c.lineTo(fx - 0.45, 0.1)
          c.stroke()
        }
      }

      // tail: three layered sickle feathers
      for (const [ex, ey, w] of [[-4.6, -3.9, 0.9], [-4.9, -3.0, 1.0], [-4.4, -1.9, 0.9]]) {
        const gr = c.createLinearGradient(-2.4, by, -2.4 + ex * 0.5, by + ey)
        gr.addColorStop(0, h.wing); gr.addColorStop(1, dark)
        c.fillStyle = gr
        c.beginPath(); c.moveTo(-2.2, by - 0.9)
        c.quadraticCurveTo(-2.6 + ex * 0.35, by + ey - w, -1.8 + ex * 0.55, by + ey)
        c.quadraticCurveTo(-2.4 + ex * 0.3, by + ey * 0.4, -2.2, by + 0.8)
        c.closePath(); c.fill()
      }

      // body: plump teardrop, lit from the upper front
      const bg = c.createRadialGradient(0.9, by - 1.3, 0.2, 0, by, 3.8)
      bg.addColorStop(0, light); bg.addColorStop(0.55, h.body); bg.addColorStop(1, shade(h.body, -0.35))
      c.fillStyle = bg
      c.beginPath()
      c.moveTo(1.7, by - 2.0)
      c.bezierCurveTo(3.4, by - 1.2, 3.3, by + 1.9, 1.0, by + 2.2)
      c.bezierCurveTo(-1.2, by + 2.5, -3.0, by + 1.6, -3.0, by + 0.1)
      c.bezierCurveTo(-3.0, by - 1.6, -1.2, by - 2.4, 0.2, by - 2.3)
      c.closePath(); c.fill()

      // wing with feather scallops
      const wg = c.createLinearGradient(0, by - 1.3, 0, by + 1.3)
      wg.addColorStop(0, h.wing); wg.addColorStop(1, dark)
      c.fillStyle = wg
      c.beginPath()
      c.moveTo(1.3, by - 0.9)
      c.bezierCurveTo(0.6, by - 1.7, -2.0, by - 1.3, -2.8, by + 0.4)
      c.bezierCurveTo(-1.6, by + 1.4, 0.6, by + 1.2, 1.3, by - 0.9)
      c.fill()
      c.strokeStyle = shade(h.wing, -0.4); c.lineWidth = 0.12
      for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(-0.6 - i * 0.75, by + 0.35 + i * 0.12, 0.55, 0.2, Math.PI - 0.2); c.stroke() }

      // neck (follows the head down when pecking) + head
      const hx = 2.5 + peck * 1.3, hy = by - 2.6 + peck * 3.4
      c.fillStyle = h.body
      c.beginPath()
      c.moveTo(0.7, by - 2.1)
      c.quadraticCurveTo(hx - 1.0, hy - 0.2, hx - 0.4, hy - 0.9)
      c.lineTo(hx + 0.8, hy + 0.3)
      c.quadraticCurveTo(hx + 0.2, by - 0.6, 2.9, by - 0.4)
      c.closePath(); c.fill()
      const hg = c.createRadialGradient(hx + 0.3, hy - 0.4, 0.1, hx, hy, 1.3)
      hg.addColorStop(0, light); hg.addColorStop(1, h.body)
      c.fillStyle = hg
      c.beginPath(); c.arc(hx, hy, 1.15, 0, Math.PI * 2); c.fill()

      // comb (three lobes), wattle, beak, eye
      c.fillStyle = '#d8331f'
      c.beginPath()
      c.moveTo(hx - 0.9, hy - 0.7)
      c.arc(hx - 0.55, hy - 1.15, 0.42, Math.PI * 0.9, Math.PI * 1.9)
      c.arc(hx + 0.1, hy - 1.35, 0.48, Math.PI * 1.0, Math.PI * 2.0)
      c.arc(hx + 0.75, hy - 1.05, 0.38, Math.PI * 1.1, Math.PI * 2.2)
      c.lineTo(hx + 0.8, hy - 0.6); c.closePath(); c.fill()
      c.beginPath(); c.ellipse(hx + 0.85, hy + 0.95, 0.32, 0.5, -0.2, 0, Math.PI * 2); c.fill()
      c.fillStyle = '#f2b13a'
      c.beginPath(); c.moveTo(hx + 0.95, hy - 0.35); c.quadraticCurveTo(hx + 1.9, hy - 0.1, hx + 2.05, hy + 0.2); c.lineTo(hx + 0.95, hy + 0.35); c.closePath(); c.fill()
      c.fillStyle = '#c98422'
      c.beginPath(); c.moveTo(hx + 0.95, hy + 0.08); c.lineTo(hx + 2.0, hy + 0.2); c.lineTo(hx + 0.95, hy + 0.35); c.closePath(); c.fill()
      c.fillStyle = '#f4d27a'; c.beginPath(); c.arc(hx + 0.35, hy - 0.2, 0.3, 0, Math.PI * 2); c.fill()
      c.fillStyle = '#120d08'; c.beginPath(); c.arc(hx + 0.4, hy - 0.2, 0.19, 0, Math.PI * 2); c.fill()
      c.fillStyle = '#fff'; c.beginPath(); c.arc(hx + 0.46, hy - 0.27, 0.07, 0, Math.PI * 2); c.fill()
      c.restore()
    }

    const eggShape = (e: Egg, now: number) => {
      const s = size(e.y), age = now - e.born
      const up = e.taken ? (now - e.taken) / 0.9 : 0
      const k = s * CELL * Math.min(1, age / 0.35) * (1 + up * 0.6)
      if (k < 0.5) return
      const c = ctx
      c.save()
      c.globalAlpha = 1 - up
      c.translate(e.x, e.y - up * 60)
      c.fillStyle = 'rgba(20,28,8,.3)'
      c.beginPath(); c.ellipse(0, 0, 0.9 * k, 0.25 * k, 0, 0, Math.PI * 2); c.fill()
      // fresh eggs glow softly so they're easy to spot in the grass
      c.shadowColor = 'rgba(255,225,150,.9)'
      c.shadowBlur = Math.max(0, 6 - age) * 3 * (0.5 + 0.5 * Math.sin(now * 4)) + 6
      const gr = c.createRadialGradient(-0.25 * k, -1.3 * k, 0.1 * k, 0, -0.9 * k, 1.1 * k)
      gr.addColorStop(0, '#fffaf0'); gr.addColorStop(0.6, '#f3dfbf'); gr.addColorStop(1, '#c9a578')
      c.fillStyle = gr
      c.beginPath()
      c.moveTo(0, -1.9 * k)
      c.bezierCurveTo(0.75 * k, -1.9 * k, 0.95 * k, -0.6 * k, 0.85 * k, -0.35 * k)
      c.bezierCurveTo(0.7 * k, 0.05 * k, -0.7 * k, 0.05 * k, -0.85 * k, -0.35 * k)
      c.bezierCurveTo(-0.95 * k, -0.6 * k, -0.75 * k, -1.9 * k, 0, -1.9 * k)
      c.fill()
      c.restore()
    }

    const draw = (now: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, W, H)
      // back to front, so nearer hens and eggs overlap farther ones
      const all: (Hen | Egg)[] = [...hens, ...eggs].sort((a, b) => a.y - b.y)
      for (const o of all) 'state' in o ? henShape(o) : eggShape(o, now)
      // "bok!" when tapped
      for (const h of hens) if (h.bok > 0) {
        const s = size(h.y)
        ctx.globalAlpha = Math.min(1, h.bok * 2)
        ctx.font = `600 ${Math.round(11 + s * 5)}px 'Instrument Sans', system-ui, sans-serif`
        ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'
        ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 6
        ctx.fillStyle = '#fff3d0'
        ctx.fillText('bok!', h.x + h.dir * s * CELL * 2, h.y - s * CELL * 8 - (1 - h.bok) * 14)
        ctx.shadowBlur = 0; ctx.globalAlpha = 1; ctx.textAlign = 'left'
      }
    }

    /* ── input, hit-tested from the host so the meadow keeps its own events ── */
    const local = (e: PointerEvent | MouseEvent) => { const r = root.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
    const eggAt = (x: number, y: number) => eggs.find(e => !e.taken && Math.hypot(e.x - x, (e.y - CELL * size(e.y)) - y) < CELL * 2.6 * size(e.y) + 8)
    const henAt = (x: number, y: number) => [...hens].sort((a, b) => b.y - a.y)
      .find(h => h.state !== 'pop' && Math.abs(h.x - x) < CELL * 4.2 * size(h.y) && y < h.y + 4 && y > h.y - CELL * 8 * size(h.y))
    const onClick = (e: MouseEvent) => {
      const [x, y] = local(e), now = performance.now() / 1000
      const egg = eggAt(x, y)
      if (egg) { egg.taken = now; cb.current.onCollect(); if (reduced) draw(now); return }
      const h = henAt(x, y)
      if (h) {
        h.bok = 1.1
        if (h.state !== 'lay' && eggs.filter(e => !e.taken).length < MAX_EGGS) { h.state = 'lay'; h.t = 0; h.dur = reduced ? 0 : 1.1 }
        if (reduced) { layEgg(h, now); h.state = 'peck'; h.dur = 1e9; draw(now) }
      }
    }
    const onMove = (e: PointerEvent) => {
      const [x, y] = local(e)
      root.style.cursor = eggAt(x, y) || henAt(x, y) ? 'pointer' : ''
    }
    root.addEventListener('click', onClick)
    root.addEventListener('pointermove', onMove)

    const ro = new ResizeObserver(resize)
    ro.observe(root)
    resize()

    let raf = 0, last = performance.now() / 1000, visible = true
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting })
    io.observe(root)
    const loop = (ms: number) => {
      const now = ms / 1000, dt = Math.min(0.05, now - last); last = now
      if (visible && !document.hidden) { update(dt, now); draw(now) }
      raf = requestAnimationFrame(loop)
    }
    if (!reduced) raf = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect()
      root.removeEventListener('click', onClick); root.removeEventListener('pointermove', onMove)
    }
  }, [host])

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />
}
