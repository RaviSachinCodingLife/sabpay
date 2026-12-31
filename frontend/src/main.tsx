import { useEffect, useState, FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { ThemeProvider, createTheme, CssBaseline, Button, TextField, Dialog, DialogTitle, DialogContent, Alert, Stack, MenuItem } from '@mui/material'
import { QRCodeSVG } from 'qrcode.react'
import { Html5QrcodeScanner } from 'html5-qrcode'
import { GlowCard, Logo } from './ui'
import './style.css'

const theme = createTheme({
  palette: { mode: 'dark', primary: { main: '#ffb22e' }, secondary: { main: '#3df5b0' }, background: { default: '#1b1026', paper: '#2a1a3a' } },
  typography: { fontFamily: '"Bricolage Grotesque", sans-serif' }, shape: { borderRadius: 14 },
})
const BASE = (import.meta as any).env.VITE_API_URL ?? ''

async function api(path: string, body?: object) {
  const res = await fetch(BASE + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionStorage.getItem('token')}` },
    body: body && JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok && res.status >= 500) throw new Error('Server is not reachable. Check the backend terminal.')
  if (!res.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Check the details and try again')
  return data
}

const ACTIONS: Record<string, [icon: string, label: string, ...fields: string[]]> = {
  phone: ['📱', 'Pay phone number', 'Mobile number', 'Amount'],
  scan: ['📷', 'Scan QR'], myqr: ['🔳', 'My QR'],
  bank: ['🏦', 'Bank transfer', 'Account number and IFSC', 'Amount'],
  recharge: ['⚡', 'Recharge', 'Mobile number', 'Plan amount'],
  electricity: ['💡', 'Electricity', 'Consumer number', 'Bill amount'],
  'credit-card': ['💳', 'Card bill', 'Card last 4 digits', 'Amount'],
  flight: ['✈️', 'Flights'], train: ['🚆', 'Trains'], bus: ['🚌', 'Buses'],
  add: ['➕', 'Add money'],
}

function Scanner({ onScan }: { onScan: (text: string) => void }) {
  useEffect(() => {
    const s = new Html5QrcodeScanner('reader', { fps: 8, qrbox: 220 }, false)
    s.render(t => { s.clear(); onScan(t) }, () => {})
    return () => { s.clear().catch(() => {}) }
  }, [])
  return <div id="reader" />
}

function Auth({ done }: { done: () => void }) {
  const [signup, setSignup] = useState(true)
  const [v, setV] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    try { const r = await api(signup ? '/api/register' : '/api/login', v); sessionStorage.setItem('token', r.token); done() }
    catch (x: any) { setError(x.message); if (x.message === 'Phone already registered') { setSignup(false); setError('This number already has an account. Log in below.') } }
  }
  const fields = signup ? ['name:Your name', 'phone:Mobile number', 'password:Password (8+ characters)', 'pin:4-digit UPI PIN']
    : ['phone:Mobile number', 'password:Password']
  return <main className="auth">
    <section><Logo /><h1>Sabka Paisa, Sabka App</h1>
      <p>First 100 sign-ups get 50% cashback, up to ₹100 per payment.</p></section>
    <Stack component="form" spacing={2} onSubmit={submit}>
      {error && <Alert severity="error">{error}</Alert>}
      {fields.map(f => { const [k, label] = f.split(':'); return <TextField key={k} label={label} required
        type={k === 'password' || k === 'pin' ? 'password' : 'text'} onChange={e => setV({ ...v, [k]: e.target.value })} /> })}
      <Button type="submit" variant="contained" size="large">{signup ? 'Create account' : 'Log in'}</Button>
      <Button onClick={() => setSignup(!signup)}>{signup ? 'I have an account' : 'Create a new account'}</Button>
    </Stack>
  </main>
}

function App() {
  const [logged, setLogged] = useState(!!sessionStorage.getItem('token'))
  const [user, setUser] = useState<any>(null)
  const [open, setOpen] = useState('')
  const [v, setV] = useState<Record<string, string>>({})
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [order, setOrder] = useState<any>(null)
  const [busy, setBusy] = useState(false)
  const orderId = new URLSearchParams(location.search).get('order')
  const logout = () => { sessionStorage.clear(); setUser(null); setLogged(false) }
  const load = async () => {
    try {
      setUser(await api('/api/me'))
      if (orderId) setOrder(await api(`/api/orders/${orderId}`))
    } catch (x: any) { setMsg({ ok: false, text: x.message }); if (!user) logout() }
  }
  useEffect(() => { if (logged) load() }, [logged])

  if (!logged) return <Auth done={() => setLogged(true)} />
  if (!user) return <p className="auth">Loading your wallet…</p>

  const show = (key: string) => { setOpen(key); setV({}); setMsg(null) }
  const scanned = (text: string) => {
    if (text.startsWith('sabpay:')) { show('phone'); setV({ target: text.slice(7) }) }
    else setMsg({ ok: false, text: 'This is not a SabPay QR code' })
  }
  const send = async (path: string, body: object) => {
    setBusy(true)
    try {
      const r = await api(path, body)
      setMsg({ ok: true, text: r.cashback > 0 ? `Done. You got ₹${r.cashback} cashback.` : 'Done.' })
      await load()
    } catch (x: any) { setMsg({ ok: false, text: x.message }) }
    setBusy(false)
  }
  const input = (k: string, label: string) => <TextField key={k} label={label} value={v[k] ?? ''}
    type={k === 'pin' ? 'password' : 'text'} onChange={e => setV({ ...v, [k]: e.target.value })} />
  const action = ACTIONS[open]
  const trips = user.catalog[open]
  const alert = msg && <Alert severity={msg.ok ? 'success' : 'error'}>{msg.text}</Alert>

  return <main className="app">
    <header><Logo /><Button onClick={logout}>Log out</Button></header>
    <section className="hero">
      <p>Hi {user.name}, your wallet has</p>
      <h2>₹{Number(user.balance).toLocaleString('en-IN')}</h2>
      {user.early && <span>Early bird: 50% cashback is on</span>}
    </section>

    {order && <section className="order">
      {!open && alert}
      <p>{order.merchant} asks ₹{order.amount} for {order.note} ({order.status})</p>
      {input('pin', 'UPI PIN')}
      <Button variant="contained" disabled={busy || order.status === 'PAID'} onClick={() => send(`/api/orders/${orderId}/pay`, { pin: v.pin })}>Pay order</Button>
    </section>}

    <div className="grid">{Object.entries(ACTIONS).map(([k, [icon, label]]) =>
      <GlowCard key={k} onClick={() => show(k)}><i>{icon}</i>{label}</GlowCard>)}</div>

    <h3>Recent activity</h3>
    {user.txns.length === 0 && <p>No payments yet. Add money to start.</p>}
    {user.txns.map((t: any) => <div className="row" key={t.id}><span>{t.title}</span><b className={t.amount > 0 ? 'in' : ''}>₹{t.amount}</b></div>)}

    <h3>Use SabPay in your other projects</h3>
    <p className="key">Your secret API key: <code>{user.api_key}</code></p>

    <Dialog open={!!open} onClose={() => setOpen('')} fullWidth maxWidth="xs">
      <DialogTitle>{action?.[1]}</DialogTitle>
      <DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
        {alert}
        {open === 'myqr' && <div className="qr"><QRCodeSVG value={`sabpay:${user.phone}`} size={220} marginSize={2} /></div>}
        {open === 'scan' && <Scanner onScan={scanned} />}
        {trips && <TextField select label="Choose a trip" value={v.item ?? ''} onChange={e => setV({ ...v, item: e.target.value })}>
          {Object.entries<any>(trips).map(([id, t]) => <MenuItem key={id} value={id}>{t[0]}, ₹{t[1]}</MenuItem>)}</TextField>}
        {action?.slice(2).map((label, i) => input(i === 0 && action.length > 3 ? 'target' : 'amount', label))}
        {open === 'add' && input('amount', 'Amount')}
        {open !== 'myqr' && open !== 'scan' && <>
          {open !== 'add' && input('pin', 'UPI PIN')}
          <Button variant="contained" disabled={busy} onClick={() => open === 'add'
            ? send('/api/add-money', { amount: v.amount })
            : send('/api/pay', { ...v, amount: v.amount || null, kind: open })}>{open === 'add' ? 'Add money' : trips ? 'Book and pay' : 'Pay'}</Button>
        </>}
      </Stack></DialogContent>
    </Dialog>
  </main>
}

createRoot(document.getElementById('root')!).render(<ThemeProvider theme={theme}><CssBaseline /><App /></ThemeProvider>)
