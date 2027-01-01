import { useState, FormEvent } from 'react'
import { useParams, useSearchParams, Navigate, Link } from 'react-router-dom'
import { Alert, Button, CircularProgress, MenuItem, Stack, Step, StepLabel, Stepper, TextField, ToggleButton, ToggleButtonGroup } from '@mui/material'
import { AccountBalanceWallet, CreditCard, QrCode2, CheckCircle } from '@mui/icons-material'
import { motion } from 'framer-motion'
import { QRCodeSVG } from 'qrcode.react'
import { SERVICES } from './services'
import { api } from './api'

const BOOKINGS = ['flight', 'train', 'bus', 'hotel', 'movie', 'event']

export function Checkout(props: { user: any; reload: () => Promise<void> }) {
  const kind = useParams().kind!
  return SERVICES[kind] ? <Flow key={kind} kind={kind} {...props} /> : <Navigate to="/" />
}

function Flow({ kind, user, reload }: { kind: string; user: any; reload: () => Promise<void> }) {
  const [query] = useSearchParams()
  const [v, setV] = useState<Record<string, string>>({ method: 'wallet', target: query.get('to') ?? '', item: query.get('item') ?? '', date: query.get('date') ?? '' })
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState<any>()
  const [, label, targetLabel] = SERVICES[kind]
  const trips = user.catalog[kind], trip = trips?.[v.item], booking = BOOKINGS.includes(kind), add = kind === 'add'
  const amount = trip ? trip[1] : Number(v.amount || 0)
  const set = (k: string, value: string) => setV(old => ({ ...old, [k]: value }))
  const input = (k: string, text: string, extra: object = {}) => <TextField required label={text} value={v[k] ?? ''} onChange={e => set(k, e.target.value)} {...extra} />
  const select = (k: string, text: string, options: [string, string][]) => <TextField select required label={text} value={v[k] ?? ''} onChange={e => set(k, e.target.value)}>
    {options.map(([id, name]) => <MenuItem key={id} value={id}>{name}</MenuItem>)}</TextField>

  const next = async (e: FormEvent) => {
    e.preventDefault(); setError('')
    if (step < 2) return setStep(step + 1)
    setBusy(true)
    try {
      const r = add ? await api('/api/add-money', { amount: v.amount })
        : await api('/api/pay', { ...v, kind, amount: v.amount || null, target: kind === 'recharge' ? `${v.operator} ${v.target}` : v.target })
      setDone(r); await reload()
    } catch (x: any) { setError(x.message) }
    setBusy(false)
  }

  if (done) return <motion.div className="ticket" initial={{ opacity: 0, y: 40, rotateX: 25 }} animate={{ opacity: 1, y: 0, rotateX: 0 }}>
    <CheckCircle color="success" sx={{ fontSize: 60 }} />
    <h2>{booking ? 'Booking confirmed' : add ? 'Money added' : 'Payment successful'}</h2>
    <h1>₹{amount.toLocaleString('en-IN')}</h1>
    <p>{trip ? trip[0] : label}{v.date && ` · ${v.date}`}{v.passenger && <><br />{v.passenger}</>}</p>
    {done.ref && <><hr /><QRCodeSVG value={done.ref} size={110} fgColor="#4c1d95" /><p>Ref: {done.ref}<br />{new Date().toLocaleString('en-IN')}</p></>}
    {done.cashback > 0 && <Alert severity="success">₹{done.cashback} cashback added to your wallet</Alert>}
    <p><small>Demo receipt. Not valid for travel or entry.</small></p>
    <div className="actions"><Button variant="outlined" onClick={() => window.print()}>Print</Button><Button component={Link} to="/" variant="contained">Done</Button></div>
  </motion.div>

  return <Stack component="form" spacing={2.5} onSubmit={next} className="panel narrow">
    <h2>{label}</h2>
    <Stepper activeStep={step} alternativeLabel>{['Details', 'Payment', 'Confirm'].map(s => <Step key={s}><StepLabel>{s}</StepLabel></Step>)}</Stepper>
    {error && <Alert severity="error">{error}</Alert>}
    {step === 0 && <>
      {kind === 'recharge' && <>{select('operator', 'Operator', ['Jio', 'Airtel', 'Vi', 'BSNL'].map(o => [o, o]))}
        <div>Sample plans: {['199', '299', '666'].map(p => <Button key={p} variant={v.amount === p ? 'contained' : 'outlined'} sx={{ mr: 1 }} onClick={() => set('amount', p)}>₹{p}</Button>)}</div></>}
      {targetLabel && input('target', targetLabel)}
      {trips ? select('item', 'Choose an option', Object.entries<any>(trips).map(([id, t]) => [id, `${t[0]}, ₹${t[1]}`])) : input('amount', 'Amount', { type: 'number', inputProps: { min: 1, step: '0.01' } })}
      {booking && <>{input('date', 'Date', { type: 'date', slotProps: { inputLabel: { shrink: true } }, inputProps: { min: new Date().toLocaleDateString('en-CA') } })}{input('passenger', 'Name on booking')}</>}
    </>}
    {step === 1 && (add ? <Alert severity="info">Test money is added instantly. No bank is charged.</Alert> : <>
      <ToggleButtonGroup exclusive fullWidth color="primary" orientation="vertical" value={v.method} onChange={(_, m) => m && set('method', m)}>
        <ToggleButton value="wallet"><AccountBalanceWallet />&nbsp; Wallet (₹{user.balance})</ToggleButton>
        {kind !== 'phone' && kind !== 'bank' && [<ToggleButton key="upi" value="upi"><QrCode2 />&nbsp; UPI (test)</ToggleButton>,
          <ToggleButton key="card" value="card"><CreditCard />&nbsp; Test card •••• 4242</ToggleButton>]}
      </ToggleButtonGroup>
      {v.method !== 'wallet' && <Alert severity="info">Simulated payment. Never enter real card or bank details.</Alert>}
    </>)}
    {step === 2 && <>
      <div className="row"><span>{trip ? trip[0] : v.target || label}</span><b>₹{amount}</b></div>
      {!add && <><div className="row"><span>Pay using</span><b>{v.method.toUpperCase()}</b></div>
        {input('pin', 'PaySaathi PIN', { type: 'password', autoFocus: true, inputProps: { inputMode: 'numeric', maxLength: 4 } })}</>}
    </>}
    <div className="actions">
      {step > 0 && <Button onClick={() => { setStep(step - 1); setError('') }}>Back</Button>}
      <Button type="submit" variant="contained" size="large" disabled={busy}>{busy ? <CircularProgress size={24} /> : step < 2 ? 'Continue' : add ? 'Add money' : `Pay ₹${amount}`}</Button>
    </div>
  </Stack>
}

export function Bookings({ user }: { user: any }) {
  const list = user.txns.filter((t: any) => t.amount < 0 && /^(Flight|Train|Bus|Hotel|Movie|Event):/.test(t.title))
  return <section><h2>My bookings</h2>
    {!list.length && <p>No bookings yet. <Link to="/pay/flight">Book your first trip</Link></p>}
    <div className="two">{list.map((t: any) => <div className="panel booking" key={t.id}>
      <b>{t.title}</b><p>₹{-t.amount} · booked {new Date(t.at).toLocaleDateString('en-IN')}</p></div>)}</div>
  </section>
}
