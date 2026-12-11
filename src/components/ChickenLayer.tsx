import { useEffect, useRef } from 'react'

/**
 * Hens drawn in the same glowing-glyph style as the meadow under them.
 *
 * Each frame the hens and eggs are painted as soft shapes into a tiny buffer
 * (one pixel per glyph cell), and every filled cell is then printed as a
 * monospace glyph picked by brightness, in that cell's colour, with a glow.
 * The layer never takes pointer events itself, so the meadow's own hover and
 * tap still work; clicks are hit-tested from the parent element instead.
 */

type State = 'pop' | 'walk' | 'peck' | 'idle' | 'lay'
type Hen = {
  x: number; y: number; tx: number; ty: number; dir: 1 | -1
  state: State; t: number; dur: number; step: number
  body: string; wing: string; speed: number; bok: number
}
type Egg = { x: number; y: number; born: number; taken: number }

const CELL = 5                       // px per glyph cell
const HORIZON = 0.55, NEAR = 0.96    // ground band, as fractions of the layer height
const RAMP = '.:-=+*#%@'
const MAX_EGGS = 16
const PLUMAGE = [
  ['#c9742e', '#8c4a1d'], ['#e3a65a', '#b8752f'], ['#f1e7d4', '#cdbfa6'],
  ['#9a5424', '#6a3412'], ['#d98b3a', '#a45a20'], ['#2c2a28', '#15130f'],
]
const rand = (a: number, b: number) => a + Math.random() * (b - a)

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
    const buf = document.createElement('canvas')
    const g = buf.getContext('2d', { willReadFrequently: true })!
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    let W = 0, H = 0, dpr = 1, cols = 0, rows = 0

    const groundY = (k: number) => H * (HORIZON + (NEAR - HORIZON) * k)
    const depth = (y: number) => Math.min(1, Math.max(0, (y - H * HORIZON) / (H * (NEAR - HORIZON))))
    const size = (y: number) => 1.3 + depth(y) * 1.7          // hen scale in cells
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
      cols = Math.ceil(W / CELL); rows = Math.ceil(H / CELL)
      buf.width = cols; buf.height = rows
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
    const henShape = (h: Hen, now: number) => {
      const s = size(h.y)
      let pop = 1
      if (h.state === 'pop') { const k = Math.max(0, h.t / h.dur); pop = k <= 0 ? 0 : 1 + Math.sin(k * Math.PI) * 0.25 * (1 - k) ; if (k <= 0) return }
      const sit = h.state === 'lay' ? Math.min(1, h.t / 0.35) * (h.t > h.dur - 0.25 ? (h.dur - h.t) / 0.25 : 1) : 0
      const peck = h.state === 'peck' ? Math.max(0, Math.sin(h.t * 7)) : 0
      const bob = h.state === 'walk' ? Math.abs(Math.sin(h.step)) * 0.35 : 0
      g.save()
      g.translate(h.x / CELL, h.y / CELL)
      g.scale(h.dir * s * pop, s * pop)
      // legs
      if (sit < 0.9) {
        g.strokeStyle = '#f0b341'; g.lineWidth = 0.55
        const sw = h.state === 'walk' ? Math.sin(h.step) * 0.7 : 0
        g.beginPath(); g.moveTo(-0.5, -2 + sit * 2); g.lineTo(-0.5 + sw, 0); g.moveTo(0.7, -2 + sit * 2); g.lineTo(0.7 - sw, 0); g.stroke()
      }
      const by = -3.6 + sit * 1.5 - bob
      // tail
      g.fillStyle = h.wing
      g.beginPath(); g.moveTo(-2.4, by - 0.4); g.lineTo(-4.3, by - 3.3); g.lineTo(-3.4, by + 0.9); g.closePath(); g.fill()
      // body
      g.fillStyle = h.body
      g.beginPath(); g.ellipse(0, by, 3.1, 2.3, 0, 0, Math.PI * 2); g.fill()
      // wing
      g.fillStyle = h.wing
      g.beginPath(); g.ellipse(-0.4, by - 0.1, 1.9, 1.15, -0.15, 0, Math.PI * 2); g.fill()
      // neck + head (head drops to the ground when pecking)
      const hx = 2.5 + peck * 1.3, hy = by - 2.5 + peck * 3.4
      g.fillStyle = h.body
      g.beginPath(); g.moveTo(1.4, by - 1.4); g.lineTo(hx - 0.6, hy); g.lineTo(hx + 0.7, hy + 0.4); g.lineTo(2.6, by + 0.2); g.closePath(); g.fill()
      g.beginPath(); g.arc(hx, hy, 1.25, 0, Math.PI * 2); g.fill()
      // comb, wattle, beak
      g.fillStyle = '#e0412c'
      g.beginPath(); g.arc(hx - 0.3, hy - 1.2, 0.55, 0, Math.PI * 2); g.arc(hx + 0.4, hy - 1.15, 0.5, 0, Math.PI * 2); g.fill()
      g.beginPath(); g.arc(hx + 0.9, hy + 1, 0.4, 0, Math.PI * 2); g.fill()
      g.fillStyle = '#f6b23c'
      g.beginPath(); g.moveTo(hx + 1, hy - 0.35); g.lineTo(hx + 2.2, hy + 0.15); g.lineTo(hx + 1, hy + 0.5); g.closePath(); g.fill()
      g.restore()
      void now
    }

    const draw = (now: number) => {
      g.clearRect(0, 0, cols, rows)
      const sorted = [...hens].sort((a, b) => a.y - b.y)
      for (const h of sorted) henShape(h, now)
      const img = g.getImageData(0, 0, cols, rows).data

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, W, H)
      ctx.font = `700 ${CELL + 2}px ui-monospace, Menlo, Consolas, monospace`
      ctx.textBaseline = 'top'
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const i = (r * cols + c) * 4, a = img[i + 3]
        if (a < 50) continue
        const R = img[i], G = img[i + 1], B = img[i + 2]
        const lum = (0.3 * R + 0.59 * G + 0.11 * B) / 255
        const ch = RAMP[Math.min(RAMP.length - 1, Math.floor((0.25 + lum * 0.75) * (a / 255) * RAMP.length))]
        ctx.fillStyle = `rgb(${Math.min(255, R + 30)},${Math.min(255, G + 22)},${Math.min(255, B + 12)})`
        ctx.fillText(ch, c * CELL, r * CELL)
      }

      // eggs: a glowing glyph, fresh ones pulse
      for (const e of eggs) {
        const s = size(e.y), age = now - e.born
        const up = e.taken ? (now - e.taken) / 0.9 : 0
        const grow = Math.min(1, age / 0.35)
        const fs = CELL * 2.3 * s * grow * (1 + up * 0.6)
        if (fs < 1) continue
        ctx.globalAlpha = 1 - up
        ctx.font = `700 ${fs}px ui-monospace, Menlo, Consolas, monospace`
        ctx.textBaseline = 'bottom'; ctx.textAlign = 'center'
        ctx.shadowColor = '#ffd98a'; ctx.shadowBlur = 10 + Math.max(0, 6 - age) * 3 * (0.5 + 0.5 * Math.sin(now * 4))
        ctx.fillStyle = '#fff3d6'
        ctx.fillText('0', e.x, e.y - up * 60)
        ctx.shadowBlur = 0; ctx.globalAlpha = 1; ctx.textAlign = 'left'
      }
      // "bok!" when tapped
      for (const h of hens) if (h.bok > 0) {
        const s = size(h.y)
        ctx.globalAlpha = Math.min(1, h.bok * 2)
        ctx.font = `600 ${Math.round(11 + s * 5)}px ui-monospace, Menlo, Consolas, monospace`
        ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'
        ctx.fillStyle = '#ffe7a8'
        ctx.fillText('bok!', h.x + h.dir * s * CELL * 2, h.y - s * CELL * 8 - (1 - h.bok) * 14)
        ctx.globalAlpha = 1; ctx.textAlign = 'left'
      }

      // glow: a blurred copy of everything added on top
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalCompositeOperation = 'lighter'
      ctx.globalAlpha = 0.45
      ctx.filter = `blur(${5 * dpr}px)`
      ctx.drawImage(cv, 0, 0)
      ctx.restore()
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
