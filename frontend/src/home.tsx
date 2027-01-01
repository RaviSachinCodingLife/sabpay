import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Tabs, Tab, TextField, MenuItem } from '@mui/material'
import { QrCodeScanner, Lock, PersonAdd, Verified, CheckCircle } from '@mui/icons-material'
import { SERVICES } from './services'
import { History } from './features'
import { WalletCard, Tilt } from './ui'

const Tiles = ({ keys }: { keys: string[] }) => <div className="grid">{keys.map(k =>
  <Link className="tile" key={k} to={`/pay/${k}`}><i>{SERVICES[k][0]}</i>{SERVICES[k][1]}</Link>)}</div>

function Travel({ catalog }: { catalog: any }) {
  const [kind, setKind] = useState('flight')
  const [from, setFrom] = useState(''), [to, setTo] = useState(''), [date, setDate] = useState('')
  const trips = Object.entries<any>(catalog[kind]).map(([id, [name, price]]) => {
    const [a, b] = name.split(',')[0].split(' to ')
    return { id, name, price, a, b }
  })
  const pick = (label: string, value: string, set: (v: string) => void, list: string[]) =>
    <TextField select label={label} value={value} onChange={e => set(e.target.value)}>
      <MenuItem value="">Any city</MenuItem>{[...new Set(list)].map(c => <MenuItem key={c} value={c}>{c}</MenuItem>)}</TextField>
  return <section className="panel">
    <Tabs value={kind} onChange={(_, k) => { setKind(k); setFrom(''); setTo('') }}>
      {['flight', 'bus', 'train'].map(k => <Tab key={k} value={k} label={SERVICES[k][1]} icon={SERVICES[k][0] as any} iconPosition="start" />)}</Tabs>
    <div className="search">{pick('From', from, setFrom, trips.map(t => t.a))}{pick('To', to, setTo, trips.map(t => t.b))}
      <TextField type="date" label="Travel date" value={date} onChange={e => setDate(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} /></div>
    {trips.filter(t => (!from || t.a === from) && (!to || t.b === to)).map(t => <div className="row" key={t.id}>
      <span>{t.name}</span><Button component={Link} to={`/pay/${kind}?item=${t.id}&date=${date}`} variant="outlined">Book ₹{t.price}</Button></div>)}
  </section>
}

export function Home({ user }: { user: any }) {
  return <>
    <div className="hero">
      <div><h1>Hello, {user.name}</h1><p>Pay, recharge and book travel from one wallet.</p>
        <Button component={Link} to="/qr" variant="contained" size="large" startIcon={<QrCodeScanner />}>Scan any PaySaathi QR</Button></div>
      <WalletCard name={user.name} upi={user.upi} balance={user.balance} />
    </div>
    <section className="panel"><h3>Money transfer</h3><Tiles keys={['phone', 'bank', 'add']} /></section>
    <Travel catalog={user.catalog} />
    <section className="panel"><h3>Recharges and bill payments</h3><Tiles keys={['recharge', 'electricity', 'fastag', 'dth', 'broadband', 'landline', 'gas', 'water', 'metro', 'credit-card', 'insurance', 'loan']} /></section>
    <section className="panel"><h3>Book tickets and stays</h3><Tiles keys={['flight', 'train', 'bus', 'hotel', 'movie', 'event']} /></section>
    <div className="promos">{[['Track every rupee', 'See spending by category', '/insights'], ['Split the bill', 'Request money from friends', '/split'], ['Invite and earn', 'You both get ₹50 test money', '/refer']].map(([h, p, to]) =>
      <Tilt key={to}><Link to={to}><h3>{h}</h3><p>{p}</p></Link></Tilt>)}</div>
    <section className="showcase">
      <div><h2>Pay anyone in seconds</h2><p>Use a UPI ID, mobile number or QR code. Every payment is protected by your PIN.</p>
        <Button component={Link} to="/pay/phone" variant="contained">Send money</Button></div>
      <Tilt><div className="phone"><CheckCircle color="success" sx={{ fontSize: 64 }} /><h2>₹250</h2><p>Sample payment successful</p></div></Tilt>
    </section>
    <section className="showcase dark"><div><h2>Payments for your business</h2><p>Add PaySaathi checkout to your own project with one API key.</p>
      <Button component={Link} to="/developers" variant="contained" color="inherit" sx={{ color: '#4c1d95' }}>Get your API key</Button></div></section>
    <section className="panel center"><h2>How it works</h2><div className="grid">
      {[[<PersonAdd />, 'Create your account'], [<Lock />, 'Set your UPI PIN'], [<Verified />, 'Pay securely']].map(([icon, text], i) => <div key={i} className="tile"><i>{icon}</i>{text}</div>)}</div></section>
    <History user={user} limit={5} />
  </>
}

export const Footer = () => <footer>
  {[['Pay', ['Send money', '/pay/phone'], ['Scan QR', '/qr'], ['Split bill', '/split']],
    ['Services', ['Recharge', '/pay/recharge'], ['Flights', '/pay/flight'], ['Hotels', '/pay/hotel'], ['Movies', '/pay/movie']],
    ['Account', ['History', '/history'], ['Refer and earn', '/refer'], ['Developers', '/developers']]].map(([title, ...links]: any) =>
    <div key={title}><b>{title}</b>{links.map(([text, to]: string[]) => <Link key={to} to={to}>{text}</Link>)}</div>)}
  <p>© {new Date().getFullYear()} PaySaathi. Demo project: all money and bookings are simulated.</p>
</footer>
