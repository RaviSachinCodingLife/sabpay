import { useEffect, useState, FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, NavLink, Link, Navigate, useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { ThemeProvider, createTheme, CssBaseline, Button, TextField, Alert, Stack, MenuItem } from '@mui/material'
import { QRCodeSVG } from 'qrcode.react'
import { Html5QrcodeScanner } from 'html5-qrcode'
import { Logo, WalletCard } from './ui'
import { History, Insights, SplitBill } from './features'
import { api } from './api'
import './style.css'

const theme = createTheme({
  palette: { primary: { main: '#6d28d9' }, background: { default: '#f7f5ff' } },
  typography: { fontFamily: '"Plus Jakarta Sans", sans-serif', button: { textTransform: 'none', fontWeight: 600 } }, shape: { borderRadius: 14 },
})

const SERVICES: Record<string, [icon: string, label: string, target?: string]> = {
  phone: ['📲', 'Send money', 'Mobile number or UPI ID'],
  bank: ['🏦', 'Bank transfer', 'Account number and IFSC'],
  recharge: ['⚡', 'Recharge', 'Mobile number'],
  electricity: ['💡', 'Electricity', 'Consumer number'],
  'credit-card': ['💳', 'Card bill', 'Card last 4 digits'],
  flight: ['✈️', 'Flights'], train: ['🚆', 'Trains'], bus: ['🚌', 'Buses'],
  add: ['➕', 'Add money'],
}
type Props = { user: any; reload: () => Promise<void> }

function useSend(reload: Props['reload']) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>()
  const [busy, setBusy] = useState(false)
  const send = async (path: string, body: object) => {
    setBusy(true); setMsg(undefined)
    try {
      const r = await api(path, body)
      setMsg({ ok: true, text: r.cashback > 0 ? `Payment successful. ₹${r.cashback} cashback added.` : 'Successful' })
      await reload()
    } catch (x: any) { setMsg({ ok: false, text: x.message }) }
    setBusy(false)
  }
  return { send, busy, alert: msg && <Alert severity={msg.ok ? 'success' : 'error'}>{msg.text}</Alert> }
}

function Auth({ done }: { done: () => void }) {
  const [signup, setSignup] = useState(true)
  const [error, setError] = useState('')
  const [v, setV] = useState<Record<string, string>>({})
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    try { const r = await api(signup ? '/api/register' : '/api/login', v); sessionStorage.setItem('token', r.token); done() }
    catch (x: any) {
      setError(x.message)
      if (x.message === 'Phone already registered') { setSignup(false); setError('This number has an account. Log in below.') }
    }
  }
  const fields = ['phone:Mobile number', 'password:Password (8+ characters)', ...(signup ? ['name:Your name', 'pin:4-digit UPI PIN'] : [])]
  return <main className="auth">
    <section className="pitch"><Logo /><h1>Money that moves as fast as you do</h1>
      <p>Send by UPI ID, number or QR. The first 100 members get 50% cashback, up to ₹100 per payment.</p></section>
    <Stack component="form" spacing={2} onSubmit={submit} className="panel">
      <h2>{signup ? 'Create your account' : 'Welcome back'}</h2>
      {error && <Alert severity="error">{error}</Alert>}
      {fields.map(f => { const [k, label] = f.split(':'); return <TextField key={k} label={label} required
        type={k === 'password' || k === 'pin' ? 'password' : 'text'} onChange={e => setV({ ...v, [k]: e.target.value })} /> })}
      <Button type="submit" variant="contained" size="large">{signup ? 'Create account' : 'Log in'}</Button>
      <Button onClick={() => { setSignup(!signup); setError('') }}>{signup ? 'I have an account' : 'Create a new account'}</Button>
    </Stack>
  </main>
}

const Home = ({ user }: Props) => <>
  <div className="hero">
    <div><h1>Hi {user.name}</h1><p>{user.early ? 'Your 50% early member cashback is active.' : 'Pay anyone in a few taps.'}</p>
      <Button component={Link} to="/qr" variant="contained">Scan and pay</Button></div>
    <WalletCard name={user.name} upi={user.upi} balance={user.balance} />
  </div>
  <div className="grid">{Object.entries(SERVICES).map(([k, [icon, label]]) =>
    <Link className="tile" key={k} to={`/pay/${k}`}><i>{icon}</i>{label}</Link>)}</div>
  <History user={user} limit={5} />
</>

function Pay({ user, reload }: Props) {
  const kind = useParams().kind!
  const [query] = useSearchParams()
  const [v, setV] = useState<Record<string, string>>({ target: query.get('to') ?? '' })
  const { send, busy, alert } = useSend(reload)
  const service = SERVICES[kind], trips = user.catalog[kind]
  if (!service) return <Navigate to="/" />
  const input = (k: string, label: string) => <TextField label={label} value={v[k] ?? ''} required
    type={k === 'pin' ? 'password' : 'text'} onChange={e => setV({ ...v, [k]: e.target.value })} />
  const submit = (e: FormEvent) => {
    e.preventDefault()
    kind === 'add' ? send('/api/add-money', { amount: v.amount }) : send('/api/pay', { ...v, amount: v.amount || null, kind })
  }
  return <Stack component="form" spacing={2} onSubmit={submit} className="panel narrow">
    <h2>{service[0]} {service[1]}</h2>{alert}
    {service[2] && input('target', service[2])}
    {trips ? <TextField select required label="Choose a trip" value={v.item ?? ''} onChange={e => setV({ ...v, item: e.target.value })}>
      {Object.entries<any>(trips).map(([id, t]) => <MenuItem key={id} value={id}>{t[0]}, ₹{t[1]}</MenuItem>)}</TextField> : input('amount', 'Amount')}
    {kind !== 'add' && input('pin', 'UPI PIN')}
    <Button type="submit" variant="contained" size="large" disabled={busy}>{kind === 'add' ? 'Add money' : 'Pay securely'}</Button>
  </Stack>
}

function Qr({ user }: Props) {
  const go = useNavigate()
  const [error, setError] = useState('')
  useEffect(() => {
    const s = new Html5QrcodeScanner('reader', { fps: 8, qrbox: 220 }, false)
    s.render(text => {
      const to = text.startsWith('upi://') ? new URL(text).searchParams.get('pa') : null
      to?.endsWith('@sabpay') ? go(`/pay/phone?to=${to}`) : setError('This is not a SabPay QR code')
    }, () => {})
    return () => { s.clear().catch(() => {}) }
  }, [])
  return <div className="two">
    <section className="panel center"><h3>Receive money</h3>
      <QRCodeSVG value={`upi://pay?pa=${user.upi}&pn=${encodeURIComponent(user.name)}`} size={220} fgColor="#4c1d95" marginSize={2} />
      <p><b>{user.upi}</b></p><Button onClick={() => navigator.clipboard.writeText(user.upi)}>Copy UPI ID</Button></section>
    <section className="panel"><h3>Scan to pay</h3>{error && <Alert severity="error">{error}</Alert>}<div id="reader" /></section>
  </div>
}

function Order({ reload }: Props) {
  const { id } = useParams()
  const [order, setOrder] = useState<any>()
  const [pin, setPin] = useState('')
  const { send, busy, alert } = useSend(reload)
  const fetchOrder = () => api(`/api/orders/${id}`).then(setOrder).catch(() => setOrder(null))
  useEffect(() => { fetchOrder() }, [id])
  if (!order) return <p>{order === null ? 'Order not found.' : 'Loading order…'}</p>
  return <Stack spacing={2} className="panel narrow">
    <h2>₹{order.amount} to {order.merchant}</h2><p>{order.note} ({order.status})</p>{alert}
    <TextField label="UPI PIN" type="password" value={pin} onChange={e => setPin(e.target.value)} />
    <Button variant="contained" disabled={busy || order.status === 'PAID'} onClick={async () => { await send(`/api/orders/${id}/pay`, { pin }); fetchOrder() }}>Pay order</Button>
  </Stack>
}

const Developers = ({ user }: Props) => <section className="panel">
  <h2>Accept SabPay in your project</h2>
  <p>Call this from your server. Keep the key secret.</p>
  <pre>{`POST http://localhost:8000/api/merchant/orders
X-API-Key: ${user.api_key}
{"amount": 250, "note": "Course fee"}`}</pre>
  <p>Send your customer to the returned pay_url. Then check GET /api/orders/ORDER_ID until the status is PAID and the amount matches.</p>
</section>

function App() {
  const [logged, setLogged] = useState(!!sessionStorage.getItem('token'))
  const [user, setUser] = useState<any>(null)
  const [error, setError] = useState('')
  const logout = () => { sessionStorage.clear(); setUser(null); setError(''); setLogged(false) }
  const reload = async () => {
    try { setUser(await api('/api/me')) }
    catch (x: any) { x.message === 'Server is not reachable' ? setError(x.message) : logout() }
  }
  useEffect(() => { if (logged) reload() }, [logged])
  if (!logged) return <Auth done={() => setLogged(true)} />
  if (!user) return <p className="app">{error || 'Loading your wallet…'}</p>
  const props = { user, reload }
  return <>
    <header><Link to="/"><Logo /></Link>
      <nav><NavLink to="/">Home</NavLink><NavLink to="/qr">QR</NavLink><NavLink to="/split">Split</NavLink><NavLink to="/insights">Insights</NavLink><NavLink to="/history">History</NavLink><NavLink to="/developers">Developers</NavLink></nav>
      <Button onClick={logout}>Log out</Button></header>
    <main className="app"><Routes>
      <Route path="/" element={<Home {...props} />} />
      <Route path="/pay/:kind" element={<Pay key={location.pathname} {...props} />} />
      <Route path="/qr" element={<Qr {...props} />} />
      <Route path="/split" element={<SplitBill />} />
      <Route path="/insights" element={<Insights user={user} />} />
      <Route path="/history" element={<History user={user} />} />
      <Route path="/developers" element={<Developers {...props} />} />
      <Route path="/order/:id" element={<Order {...props} />} />
      <Route path="*" element={<Navigate to="/" />} />
    </Routes></main>
  </>
}

createRoot(document.getElementById('root')!).render(<ThemeProvider theme={theme}><CssBaseline /><BrowserRouter><App /></BrowserRouter></ThemeProvider>)
