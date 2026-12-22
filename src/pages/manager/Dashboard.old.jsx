import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { peso, fmtDate, variantLabel } from '../../lib/format'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const COLORS = ['#a8645a', '#bb9d78', '#e3bdbd', '#a9655c']

const short = (n) =>
  n >= 1000000 ? (n / 1000000).toFixed(1) + 'M' : n >= 1000 ? Math.round(n / 1000) + 'k' : String(Math.round(n))
const pk = (n) => '₱' + short(n)

function Kpi({ icon, label, value, note, tone }) {
  return (
    <div className="kpi">
      <div className={`kpi-icon ${tone || ''}`}>{icon}</div>
      <div>
        <div className="kpi-label">{label}</div>
        <div className="kpi-value">{value}</div>
        {note && <div className="kpi-note">{note}</div>}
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
export default function Dashboard() {
  const [d, setD] = useState(null)
  const [year, setYear] = useState(null)
  const [error, setError] = useState('')

  async function load() {
    setError('')
    const { data, error } = await supabase.rpc('dashboard_stats')
    if (error) return setError(error.message)
    setD(data)
    const ys = (data.yearly || []).map((y) => y.year)
    setYear((cur) => cur || ys[ys.length - 1] || String(new Date().getFullYear()))
  }
  useEffect(() => { load() }, [])

  if (error) return <div><h1>Dashboard</h1><p className="error">{error}</p></div>
  if (!d) return <div><h1>Dashboard</h1><p>Loading...</p></div>

  const t = d.totals
  const growth = Number(t.last_month) > 0
    ? ((Number(t.this_month) - Number(t.last_month)) / Number(t.last_month)) * 100
    : null
  const years = (d.yearly || []).map((y) => y.year)

  return (
    <div>
      <div className="row-between">
        <div>
          <h1 style={{ margin: 0 }}>Dashboard</h1>
          <p className="muted" style={{ margin: '4px 0 0' }}>Sales overview · {fmtDate(new Date())}</p>
        </div>
        <button className="btn ghost" onClick={load}>Refresh</button>
      </div>

      <div className="kpis">
        <Kpi icon="💰" label="Total sales" value={peso(t.revenue)} note="All time, excluding cancelled" />
        <Kpi icon="📈" label="This month" value={peso(t.this_month)}
          note={growth === null ? 'No sales last month' : `${growth >= 0 ? '▲' : '▼'} ${Math.abs(growth).toFixed(0)}% vs last month`}
          tone={growth !== null && growth < 0 ? 'down' : ''} />
        <Kpi icon="🛍️" label="Orders" value={t.orders} note={`${t.cancelled} cancelled`} />
        <Kpi icon="⏳" label="Pending orders" value={t.pending} note="Need your attention" />
        <Kpi icon="👥" label="Customers" value={t.customers} />
        <Kpi icon="⚠️" label="Low stock" value={t.low_stock} note="5 or fewer left" tone={t.low_stock > 0 ? 'down' : ''} />
      </div>

      <div className="dash-grid">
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
          <h3>Top products</h3>
          <HBars rows={d.top_products} labelKey="name" valueKey="revenue" format={pk} />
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

        <div className="panel span-3">
          <h3>Low stock (5 or fewer)</h3>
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