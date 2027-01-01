import { motion, useSpring } from 'framer-motion'
import type { PointerEvent } from 'react'

export const Logo = () => <div className="logo"><img src="/logo.svg" alt="" width="44" /><div><b>Pay<em>Saathi</em></b><small>Har payment ka saathi</small></div></div>

export function WalletCard({ name, upi, balance }: { name: string; upi: string; balance: number }) {
  const rx = useSpring(8), ry = useSpring(-14)
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    rx.set((0.5 - (e.clientY - r.top) / r.height) * 28); ry.set(((e.clientX - r.left) / r.width - 0.5) * 28)
  }
  return <div className="stage" onPointerMove={move} onPointerLeave={() => { rx.set(8); ry.set(-14) }}>
    <motion.div className="wallet" style={{ rotateX: rx, rotateY: ry }}>
      <span>PaySaathi wallet</span>
      <h2>₹{balance.toLocaleString('en-IN')}</h2>
      <p>{name}<br />{upi}</p>
      <i className="coin">₹</i>
    </motion.div>
  </div>
}

// Aceternity-style 3D card: content lifts and turns toward the pointer
export function Tilt({ children }: { children: React.ReactNode }) {
  const rx = useSpring(0), ry = useSpring(0)
  return <div className="stage"><motion.div className="tilt" style={{ rotateX: rx, rotateY: ry }}
    onPointerMove={e => { const r = e.currentTarget.getBoundingClientRect(); rx.set((0.5 - (e.clientY - r.top) / r.height) * 18); ry.set(((e.clientX - r.left) / r.width - 0.5) * 18) }}
    onPointerLeave={() => { rx.set(0); ry.set(0) }}>{children}</motion.div></div>
}
