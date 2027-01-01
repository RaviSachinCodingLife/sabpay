import { useEffect, useState, FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Button, Stack, TextField } from '@mui/material'
import { api } from './api'

export function History({ user, limit }: { user: any; limit?: number }) {
  const [q, setQ] = useState('')
  const rows = user.txns.filter((t: any) => t.title.toLowerCase().includes(q.toLowerCase())).slice(0, limit)
  const download = () => {
    const safe = (s: string) => `"${s.replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`
    const csv = 'Details,Amount\n' + rows.map((t: any) => `${safe(t.title)},${t.amount}`).join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'sabpay-statement.csv'; a.click()
  }
  return <section className="panel">
    <h3>Transactions</h3>
    {!limit && <Stack direction="row" spacing={1}><TextField size="small" fullWidth label="Search" value={q} onChange={e => setQ(e.target.value)} />
      <Button variant="outlined" onClick={download}>Download CSV</Button></Stack>}
    {!rows.length && <p>No transactions found.</p>}
    {rows.map((t: any) => <div className="row" key={t.id}><span>{t.title}<small className="date">{new Date(t.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</small></span>
      <b className={t.amount > 0 ? 'in' : ''}>{t.amount > 0 ? '+' : '-'}₹{Math.abs(t.amount)}</b></div>)}
  </section>
}

export function Insights({ user }: { user: any }) {
  const totals: Record<string, number> = {}
  let cashback = 0
  for (const t of user.txns) {
    if (t.title === 'Early bird cashback') cashback += t.amount
    if (t.amount >= 0) continue
    const kind = t.title.startsWith('Paid') ? 'Payments to people and orders' : t.title.split(/:| to /)[0]
    totals[kind] = (totals[kind] ?? 0) - t.amount
  }
  const list = Object.entries(totals).sort((a, b) => b[1] - a[1])
  return <section className="panel">
    <h2>Where your money goes</h2><p>Based on your last 200 transactions. Cashback earned: ₹{cashback.toFixed(2)}</p>
    {!list.length && <p>Make a payment to see your spending.</p>}
    {list.map(([name, sum]) => <div key={name}><div>{name}: <b>₹{sum.toFixed(2)}</b></div><div className="bar" style={{ width: `${(sum / list[0][1]) * 100}%` }} /></div>)}
  </section>
}

export function SplitBill() {
  const [v, setV] = useState({ amount: '', people: '', note: '' })
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>()
  const [requests, setRequests] = useState<any[]>([])
  useEffect(() => { api('/api/requests').then(setRequests).catch(() => {}) }, [])
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    try { const r = await api('/api/split', v); setMsg({ ok: true, text: `Requested ₹${r.share} from each person.` }) }
    catch (x: any) { setMsg({ ok: false, text: x.message }) }
  }
  const input = (k: keyof typeof v, label: string) => <TextField required label={label} value={v[k]} onChange={e => setV({ ...v, [k]: e.target.value })} />
  return <div className="two">
    <Stack component="form" spacing={2} onSubmit={submit} className="panel">
      <h3>Split a bill</h3>{msg && <Alert severity={msg.ok ? 'success' : 'error'}>{msg.text}</Alert>}
      {input('note', 'What was it for?')}{input('amount', 'Total amount')}{input('people', 'Friends (numbers or UPI IDs, with commas)')}
      <Button type="submit" variant="contained">Send requests</Button>
    </Stack>
    <section className="panel"><h3>Requests for you</h3>
      {!requests.length && <p>Nothing to pay right now.</p>}
      {requests.map(r => <div className="row" key={r.id}><span>{r.from}: {r.note}</span><Button component={Link} to={`/order/${r.id}`}>Pay ₹{r.amount}</Button></div>)}
    </section>
  </div>
}
