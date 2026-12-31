// Aceternity-style effects (spotlight card, 3D tilt) and the logo
import { motion, useMotionTemplate, useMotionValue, useSpring } from 'framer-motion'
import type { ReactNode, MouseEvent } from 'react'

export function GlowCard({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  const x = useMotionValue(0), y = useMotionValue(0), rx = useSpring(0), ry = useSpring(0)
  const bg = useMotionTemplate`radial-gradient(160px at ${x}px ${y}px, #ffb22e55, transparent 70%), #2a1a3a`
  const move = (e: MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    x.set(e.clientX - r.left); y.set(e.clientY - r.top)
    rx.set((0.5 - (e.clientY - r.top) / r.height) * 12); ry.set(((e.clientX - r.left) / r.width - 0.5) * 12)
  }
  return <motion.button className="card" onClick={onClick} onMouseMove={move}
    onMouseLeave={() => { rx.set(0); ry.set(0) }} style={{ background: bg, rotateX: rx, rotateY: ry }}>{children}</motion.button>
}

export const Logo = () => (
  <div className="logo">
    <svg width="52" height="52" viewBox="0 0 64 64" role="img" aria-label="SabPay logo">
      <rect width="64" height="64" rx="18" fill="#ffb22e" />
      <circle cx="27" cy="20" r="9" fill="#1b1026" />
      <path d="M11 54c0-28 32-28 32 0M36 36l10-14" stroke="#1b1026" strokeWidth="7" fill="none" strokeLinecap="round" />
      <circle cx="49" cy="17" r="10" fill="#3df5b0" />
      <text x="49" y="22" textAnchor="middle" fontSize="14" fontWeight="800" fill="#1b1026">₹</text>
    </svg>
    <div><b>SabPay</b><small>Every payment, one app</small></div>
  </div>
)
