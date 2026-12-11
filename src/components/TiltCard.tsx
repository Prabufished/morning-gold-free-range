import { useRef } from 'react'
import type { ReactNode } from 'react'

/** Card that leans toward the pointer in 3D, with a soft light glare. */
export default function TiltCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  const el = useRef<HTMLDivElement>(null)
  const move = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    const r = el.current!.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5
    el.current!.style.transform = `rotateX(${-y * 10}deg) rotateY(${x * 12}deg) translateZ(0)`
    el.current!.style.setProperty('--gx', `${(x + 0.5) * 100}%`)
    el.current!.style.setProperty('--gy', `${(y + 0.5) * 100}%`)
  }
  const leave = () => { el.current!.style.transform = '' }
  return (
    <div className="[perspective:900px]">
      <div ref={el} onPointerMove={move} onPointerLeave={leave}
        className={`group relative transition-transform duration-300 ease-out [transform-style:preserve-3d] ${className}`}>
        {children}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{ background: 'radial-gradient(circle at var(--gx,50%) var(--gy,50%), rgba(255,255,255,.22), transparent 55%)' }} />
      </div>
    </div>
  )
}
