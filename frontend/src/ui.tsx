import { motion, useSpring } from 'framer-motion'
import type { PointerEvent } from 'react'

export const Logo = () => <div className="logo"><img src="/logo.svg" alt="" width="44" /><div><b>SabPay</b><small>Every payment, one app</small></div></div>

export function WalletCard({ name, upi, balance }: { name: string; upi: string; balance: number }) {
  const rx = useSpring(8), ry = useSpring(-14)
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    rx.set((0.5 - (e.clientY - r.top) / r.height) * 28); ry.set(((e.clientX - r.left) / r.width - 0.5) * 28)
  }
  return <div className="stage" onPointerMove={move} onPointerLeave={() => { rx.set(8); ry.set(-14) }}>
    <motion.div className="wallet" style={{ rotateX: rx, rotateY: ry }}>
      <span>SabPay wallet</span>
      <h2>₹{balance.toLocaleString('en-IN')}</h2>
      <p>{name}<br />{upi}</p>
      <i className="coin">₹</i>
    </motion.div>
  </div>
}
