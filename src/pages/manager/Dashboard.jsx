import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabaseClient'
import { peso, fmtDate, variantLabel } from '../../lib/format'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const COLORS = ['#a8645a', '#bb9d78', '#e3bdbd', '#a9655c']
const PERIODS = [
  { k: 'today', label: 'Today', days: 1 },
  { k: '7d', label: '7D', days: 7 },
  { k: '30d', label: '30D', days: 30 },
  { k: '90d', label: '90D', days: 90 },
  { k: '1y', label: '1Y', days: 365 },
  { k: 'all', label: 'All', days: null },
]

const short = (n) =>
  n >= 1000000 ? (n / 1000000).toFixed(1) + 'M' : n >= 1000 ? Math.round(n / 1000) + 'k' : String(Math.round(n))
const pk = (n) => '₱' + short(n)

/* ---------- date helpers ---------- */
const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
const keyOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
function mondayOf(d) {
  const x = startOfDay(d)
  const dow = (x.getDay() + 6) % 7
  return addDays(x, -dow)
}
function bucketStart(d, mode) {
  if (mode === 'day') return startOfDay(d)
  if (mode === 'week') return mondayOf(d)
  return new Date(d.getFullYear(), d.getMonth(), 1)
}
function nextBucket(d, mode) {
  if (mode === 'day') return addDays(d, 1)
  if (mode === 'week') return addDays(d, 7)
  return new Date(d.getFullYear(), d.getMonth() + 1, 1)
}
function bucketLabel(d, mode) {
  const m = MONTHS[d.getMonth()]
  if (mode === 'month') return `${m} ${d.getFullYear()}`
  if (mode === 'week') return `Week of ${m} ${d.getDate()}`
  return `${m} ${d.getDate()}`
}
function shortLabel(d, mode) {
  const m = MONTHS[d.getMonth()]
  return mode === 'month' ? `${m} ${String(d.getFullYear()).slice(2)}` : `${m} ${d.getDate()}`
}

/* ---------- number-crunching ---------- */
function computeStats(orders, items, from, to) {
  const inRange = (iso) => { const t = new Date(iso); return t >= from && t < to }
  const ok = orders.filter((o) => o.status !== 'cancelled' && inRange(o.created_at))
  const revenue = ok.reduce((s, o) => s + Number(o.total_amount || 0), 0)
  const customers = new Set(ok.map((o) => o.customer_id)).size
  const units = items
    .filter((i) => i.orders && i.orders.status !== 'cancelled' && inRange(i.orders.created_at))
    .reduce((s, i) => s + Number(i.quantity || 0), 0)
  return { revenue, orders: ok.length, units, customers, aov: ok.length ? revenue / ok.length : 0 }
}
const pct = (cur, prev) => (prev > 0 ? ((cur - prev) / prev) * 100 : null)
function trendNote(cur, prev, hasPrev) {
  if (!hasPrev) return { text: 'All-time view', tone: '' }
  const p = pct(cur, prev)
  if (p === null) return { text: cur > 0 ? 'New this period' : 'No prior data', tone: '' }
  return { text: `${p >= 0 ? '▲' : '▼'} ${Math.abs(p).toFixed(1)}% vs prior period`, tone: p >= 0 ? 'up' : 'down' }
}

function buildSeries(orders, start, end) {
  const spanDays = (end - start) / 86400000
  const mode = spanDays <= 92 ? 'day' : spanDays <= 400 ? 'week' : 'month'
  const map = new Map()
  orders.forEach((o) => {
    if (o.status === 'cancelled') return
    const t = new Date(o.created_at)
    if (t < start || t >= end) return
    const k = keyOf(bucketStart(t, mode))
    const cur = map.get(k) || { value: 0, orders: 0 }
    cur.value += Number(o.total_amount || 0)
    cur.orders += 1
    map.set(k, cur)
  })
  const pts = []
  for (let d = bucketStart(start, mode); d < end; d = nextBucket(d, mode)) {
    const v = map.get(keyOf(d)) || { value: 0, orders: 0 }
    pts.push({ date: new Date(d), label: bucketLabel(d, mode), short: shortLabel(d, mode), ...v })
  }
  return { pts, mode }
}

function topProducts(items, from, to, n = 5) {
  const m = new Map()
  items.forEach((i) => {
    if (!i.orders || i.orders.status === 'cancelled') return
    const t = new Date(i.orders.created_at)
    if (t < from || t >= to) return
    m.set(i.product_name, (m.get(i.product_name) || 0) + Number(i.subtotal || 0))
  })
  return [...m.entries()].map(([name, revenue]) => ({ name, revenue })).sort((a, b) => b.revenue - a.revenue).slice(0, n)
}

async function fetchAll(build) {
  const rows = []
  const size = 1000
  for (let from = 0; ; from += size) {
    const { data, error } = await build().range(from, from + size - 1)
    if (error) throw error
    rows.push(...data)
    if (data.length < size) break
  }
  return rows
}

/* ---------- chart pieces ---------- */
function monotonePath(p) {
  const n = p.length
  if (n === 1) return `M${p[0][0]},${p[0][1]}`
  const dx = [], m = []
  for (let i = 0; i < n - 1; i++) { dx[i] = p[i + 1][0] - p[i][0]; m[i] = (p[i + 1][1] - p[i][1]) / dx[i] }
  const t = [m[0]]
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2
  t[n - 1] = m[n - 2]
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue }
    const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b
    if (s > 9) { const tau = 3 / Math.sqrt(s); t[i] = tau * a * m[i]; t[i + 1] = tau * b * m[i] }
  }
  let d = `M${p[0][0]},${p[0][1]}`
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3
    d += ` C${p[i][0] + h},${p[i][1] + t[i] * h} ${p[i + 1][0] - h},${p[i + 1][1] - t[i + 1] * h} ${p[i + 1][0]},${p[i + 1][1]}`
  }
  return d
}
function niceMax(v) {
  const pow = Math.pow(10, Math.floor(Math.log10(v)))
  const f = v / pow
  const nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10
  return nf * pow
}

function AreaChart({ points, mode }) {
  const [hover, setHover] = useState(null)
  const W = 720, H = 250, padL = 52, padR = 16, padT = 14, padB = 28
  if (!points.length || points.every((p) => p.value === 0)) return <p className="muted">No sales in this period.</p>
  const max = niceMax(Math.max(...points.map((p) => p.value), 1))
  const xs = (i) => padL + (points.length === 1 ? 0.5 : i / (points.length - 1)) * (W - padL - padR)
  const ys = (v) => padT + (1 - v / max) * (H - padT - padB)
  const pts = points.map((p, i) => [xs(i), ys(p.value)])
  const line = monotonePath(pts)
  const area = `${line} L${pts[pts.length - 1][0]},${H - padB} L${pts[0][0]},${H - padB} Z`
  const xl = [...new Set([0, 1, 2, 3, 4].map((k) => Math.round((k * (points.length - 1)) / 4)))]
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * W
    const i = Math.round(((x - padL) / (W - padL - padR)) * (points.length - 1))
    setHover(Math.max(0, Math.min(points.length - 1, i)))
  }
  const hp = hover !== null ? points[hover] : null
  const hx = hover !== null ? pts[hover][0] : 0
  const tipW = 190
  const tipX = Math.max(padL, Math.min(W - padR - tipW, hx - tipW / 2))
  return (
    <svg className="dx-chart" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label="Revenue over the selected period" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
      <defs>
        <linearGradient id="dxFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#a8645a" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#a8645a" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {[0, 1, 2, 3, 4].map((k) => {
        const v = (max * k) / 4
        return (
          <g key={k}>
            <line x1={padL} x2={W - padR} y1={ys(v)} y2={ys(v)} stroke="#e8d6d1" strokeDasharray={k ? '3 4' : '0'} />
            <text x={padL - 8} y={ys(v) + 4} textAnchor="end" className="dx-tick">{short(v)}</text>
          </g>
        )
      })}
      <path d={area} fill="url(#dxFill)" />
      <path d={line} fill="none" stroke="#a8645a" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
      {xl.map((i) => (
        <text key={i} x={xs(i)} y={H - 8} textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'} className="dx-tick">
          {points[i].short}
        </text>
      ))}
      {hp && (
        <g pointerEvents="none">
          <line x1={hx} x2={hx} y1={padT} y2={H - padB} stroke="#a8645a" strokeOpacity="0.35" />
          <circle cx={hx} cy={pts[hover][1]} r="4.5" fill="#fff" stroke="#a8645a" strokeWidth="2.2" />
          <rect x={tipX} y={padT} width={tipW} height="40" rx="8" fill="#3b2a27" />
          <text x={tipX + 10} y={padT + 16} className="dx-tip-a">{hp.label}</text>
          <text x={tipX + 10} y={padT + 32} className="dx-tip-b">{peso(hp.value)} · {hp.orders} order{hp.orders === 1 ? '' : 's'}</text>
        </g>
      )}
    </svg>
  )
}

function Kpi({ icon, label, value, note, tone, noteTone }) {
  return (
    <div className="kpi">
      <div className={`kpi-icon ${tone || ''}`}>{icon}</div>
      <div>
        <div className="kpi-label">{label}</div>
        <div className="kpi-value">{value}</div>
        {note && <div className={`kpi-note ${noteTone || ''}`}>{note}</div>}
      </div>
    </div>
  )
}

function MonthlyChart({ data, year }) {
  const months = MONTHS.map((label, i) => {
    const key = `${year}-${String(i + 1).padStart(2, '0')}`
    const f = data.find((d) => d.month === key)
    return { label, sales: Number(f?.sales || 0), orders: Number(f?.orders || 0) }
  })
  const max = Math.max(...months.map((m) => m.sales), 1)
  return (
    <div className="bars">
      {months.map((m) => (
        <div key={m.label} className="bar-col" title={`${m.label} ${year}: ${peso(m.sales)} (${m.orders} orders)`}>
          <small className="bar-val">{m.sales ? short(m.sales) : ''}</small>
          <div className="bar-area">
            <div className="bar" style={{ height: `${(m.sales / max) * 100}%` }} />
          </div>
          <small className="bar-label">{m.label}</small>
        </div>
      ))}
    </div>
  )
}

function HBars({ rows, labelKey, valueKey, format }) {
  if (!rows || rows.length === 0) return <p className="muted">No data yet.</p>
  const max = Math.max(...rows.map((r) => Number(r[valueKey])), 1)
  return (
    <div className="hbars">
      {rows.map((r) => (
        <div key={r[labelKey]} className="hbar-row">
          <span className="hbar-label" title={r[labelKey]}>{r[labelKey]}</span>
          <div className="hbar-track">
            <div className="hbar-fill" style={{ width: `${(Number(r[valueKey]) / max) * 100}%` }} />
          </div>
          <b className="hbar-num">{format ? format(Number(r[valueKey])) : r[valueKey]}</b>
        </div>
      ))}
    </div>
  )
}

function Donut({ items }) {
  if (!items || items.length === 0) return <p className="muted">No data yet.</p>
  const total = items.reduce((s, i) => s + Number(i.n), 0) || 1
  let acc = 0
  const stops = items.map((it, i) => {
    const start = acc
    acc += (Number(it.n) / total) * 100
    return `${COLORS[i % COLORS.length]} ${start}% ${acc}%`
  }).join(', ')
  return (
    <div className="donut-wrap">
      <div className="donut" style={{ background: `conic-gradient(${stops})` }}>
        <div className="donut-hole">{total}<small>payments</small></div>
      </div>
      <ul className="legend">
        {items.map((it, i) => (
          <li key={it.method}>
            <span className="dot" style={{ background: COLORS[i % COLORS.length] }} />
            {String(it.method).toUpperCase()} · {it.n}
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ---------- page ---------- */
export default function Dashboard() {
  const navigate = useNavigate()
  const [d, setD] = useState(null)
  const [year, setYear] = useState(null)
  const [error, setError] = useState('')
  const [tx, setTx] = useState(null) // { orders, items }
  const [txError, setTxError] = useState('')
  const [periodKey, setPeriodKey] = useState('90d')
  const [name, setName] = useState('')

  async function load() {
    setError('')
    setTxError('')
    const { data, error } = await supabase.rpc('dashboard_stats')
    if (error) return setError(error.message)
    setD(data)
    const ys = (data.yearly || []).map((y) => y.year)
    setYear((cur) => cur || ys[ys.length - 1] || String(new Date().getFullYear()))
    try {
      const [orders, items] = await Promise.all([
        fetchAll(() => supabase.from('orders').select('id,created_at,total_amount,status,customer_id').order('created_at').order('id')),
        fetchAll(() => supabase.from('order_items').select('id,product_name,quantity,subtotal,orders!inner(created_at,status)').order('id')),
      ])
      setTx({ orders, items })
    } catch (e) {
      setTxError(e.message || 'Could not load order details.')
    }
  }
  useEffect(() => { load() }, [])
  useEffect(() => {
    (async () => {
      try {
        const { data: u } = await supabase.auth.getUser()
        const user = u?.user
        if (!user) return
        const { data: p } = await supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle()
        setName((p?.full_name || user.email?.split('@')[0] || '').split(' ')[0])
      } catch { /* greeting is optional */ }
    })()
  }, [])

  const period = PERIODS.find((p) => p.k === periodKey)
  const view = useMemo(() => {
    if (!tx) return null
    const now = new Date()
    const end = new Date(now.getTime() + 1)
    let start, prevStart = null, prevEnd = null
    if (period.days === null) {
      const first = tx.orders.length ? new Date(tx.orders[0].created_at) : now
      start = startOfDay(first)
    } else {
      start = addDays(startOfDay(now), -(period.days - 1))
      prevEnd = start
      prevStart = addDays(start, -period.days)
    }
    const cur = computeStats(tx.orders, tx.items, start, end)
    const prev = prevStart ? computeStats(tx.orders, tx.items, prevStart, prevEnd) : null
    const today = computeStats(tx.orders, tx.items, startOfDay(now), end)
    const { pts, mode } = buildSeries(tx.orders, start, end)
    return { cur, prev, today, series: pts, mode, top: topProducts(tx.items, start, end) }
  }, [tx, period])

  if (error) return <div><h1>Dashboard</h1><p className="error">{error}</p></div>
  if (!d) return <div><h1>Dashboard</h1><p>Loading...</p></div>

  const t = d.totals
  const years = (d.yearly || []).map((y) => y.year)
  const hasPrev = !!(view && view.prev)
  const note = (k) => (view ? trendNote(view.cur[k], hasPrev ? view.prev[k] : 0, hasPrev) : { text: '', tone: '' })
  const hour = new Date().getHours()
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const pending = Number(t.pending || 0)
  const low = Number(t.low_stock || 0)

  return (
    <div>
      <div className="row-between dx-head">
        <div>
          <p className="dx-eyebrow">Oasis House · Accessories overview</p>
          <h1 style={{ margin: 0 }}>{hello}{name ? `, ${name}` : ''}</h1>
          <p className="muted" style={{ margin: '4px 0 0' }}>Sales overview · {fmtDate(new Date())}</p>
        </div>
        <div className="dx-head-right">
          <div className="chips dx-periods" style={{ margin: 0 }}>
            {PERIODS.map((p) => (
              <button key={p.k} className={`chip ${periodKey === p.k ? 'on' : ''}`} onClick={() => setPeriodKey(p.k)}>{p.label}</button>
            ))}
          </div>
          <button className="btn ghost" onClick={load}>Refresh</button>
        </div>
      </div>

      <div className="dx-actions">
        <button className="btn" onClick={() => navigate('/manager/products')}>+ New product</button>
        <button className="btn ghost" onClick={() => navigate('/manager/inventory')}>Stock adjustment</button>
        <button className="btn ghost" onClick={() => navigate('/manager/orders')}>View orders</button>
        <button className="btn ghost" onClick={() => navigate('/manager/purchase-orders')}>Purchase orders</button>
      </div>

      {(pending > 0 || low > 0) && (
        <div className="dx-alert">
          <span>🔔</span>
          <span>
            {pending > 0 && <><b>{pending}</b> order{pending === 1 ? '' : 's'} waiting for action</>}
            {pending > 0 && low > 0 && ' · '}
            {low > 0 && <><b>{low}</b> item{low === 1 ? '' : 's'} low on stock</>}
          </span>
          {pending > 0 && <button className="dx-link" onClick={() => navigate('/manager/orders')}>Review orders</button>}
          {low > 0 && <button className="dx-link" onClick={() => navigate('/manager/purchase-orders')}>Restock</button>}
        </div>
      )}

      {txError && <p className="error">Period charts could not load: {txError}</p>}

      <div className="kpis">
        <Kpi icon="💰" label={`Revenue · ${period.label}`} value={view ? peso(view.cur.revenue) : '…'} note={note('revenue').text} noteTone={note('revenue').tone} />
        <Kpi icon="🛍️" label="Orders" value={view ? view.cur.orders : '…'}
          note={view ? `${view.today.orders} today · ${note('orders').text}` : ''} noteTone={note('orders').tone} />
        <Kpi icon="📦" label="Units sold" value={view ? view.cur.units : '…'} note={note('units').text} noteTone={note('units').tone} />
        <Kpi icon="🧾" label="Avg order value" value={view ? peso(view.cur.aov) : '…'} note={note('aov').text} noteTone={note('aov').tone} />
        <Kpi icon="👥" label="Active customers" value={view ? view.cur.customers : '…'} note={note('customers').text} noteTone={note('customers').tone} />
        <Kpi icon="⚠️" label="Low stock" value={low} note={low > 0 ? 'Needs replenishment' : '5 or fewer left'} tone={low > 0 ? 'down' : ''} noteTone={low > 0 ? 'down' : ''} />
      </div>

      <div className="dash-grid">
        <div className="panel span-2">
          <div className="row-between">
            <h3>Revenue horizon</h3>
            <small className="muted">{view ? (view.mode === 'day' ? 'Daily' : view.mode === 'week' ? 'Weekly' : 'Monthly') : ''} net sales · {period.label}</small>
          </div>
          {view ? <AreaChart points={view.series} mode={view.mode} /> : <p className="muted">Loading chart…</p>}
        </div>

        <div className="panel">
          <h3>Top 5 products</h3>
          <p className="muted" style={{ margin: '0 0 8px' }}>Highest grossing · {period.label}</p>
          {view ? <HBars rows={view.top} labelKey="name" valueKey="revenue" format={pk} /> : <p className="muted">Loading…</p>}
        </div>

        <div className="panel span-2">
          <div className="row-between">
            <h3>Monthly sales</h3>
            <div className="chips" style={{ margin: 0 }}>
              {years.map((y) => (
                <button key={y} className={`chip ${year === y ? 'on' : ''}`} onClick={() => setYear(y)}>{y}</button>
              ))}
            </div>
          </div>
          <MonthlyChart data={d.monthly} year={year} />
        </div>

        <div className="panel">
          <h3>Sales per year</h3>
          <HBars rows={d.yearly} labelKey="year" valueKey="sales" format={pk} />
        </div>

        <div className="panel">
          <h3>Order status</h3>
          <HBars rows={d.status} labelKey="status" valueKey="n" />
        </div>

        <div className="panel">
          <h3>Payment methods</h3>
          <Donut items={d.payments} />
        </div>

        <div className="panel">
          <h3>Sales by category</h3>
          <HBars rows={d.categories} labelKey="name" valueKey="revenue" format={pk} />
        </div>

        <div className="panel span-2">
          <h3>Recent orders</h3>
          <table className="table">
            <thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Total</th><th>Status</th></tr></thead>
            <tbody>
              {d.recent.length === 0 && <tr><td colSpan="5">No orders yet.</td></tr>}
              {d.recent.map((o) => (
                <tr key={o.order_number}>
                  <td>{o.order_number}</td>
                  <td>{o.full_name || '-'}</td>
                  <td>{fmtDate(o.created_at)}</td>
                  <td>{peso(o.total_amount)}</td>
                  <td><span className={`badge ${o.status}`}>{o.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="panel">
          <div className="row-between">
            <h3>Low stock (5 or fewer)</h3>
            {low > 0 && <button className="dx-link" onClick={() => navigate('/manager/purchase-orders')}>Restock</button>}
          </div>
          <table className="table">
            <thead><tr><th>Product</th><th>Variant</th><th>Stock</th></tr></thead>
            <tbody>
              {d.low.length === 0 && <tr><td colSpan="3">All good. Nothing is running low.</td></tr>}
              {d.low.map((v, i) => (
                <tr key={i}>
                  <td>{v.name}</td>
                  <td>{variantLabel(v)}</td>
                  <td><span className={`badge ${v.stock_quantity === 0 ? 'off' : 'pending'}`}>{v.stock_quantity}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
