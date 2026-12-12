import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { peso, variantLabel, fmtDate } from '../../lib/format'

export default function Dashboard() {
  const [orders, setOrders] = useState([])
  const [low, setLow] = useState([])
  const [productCount, setProductCount] = useState(0)

  useEffect(() => {
    async function load() {
      const [o, l, p] = await Promise.all([
        supabase.from('orders').select('id, order_number, status, total_amount, created_at')
          .order('created_at', { ascending: false }),
        supabase.from('product_variants').select('id, color, size, stock_quantity, products(name)')
          .lte('stock_quantity', 5).order('stock_quantity'),
        supabase.from('products').select('id', { count: 'exact', head: true }),
      ])
      setOrders(o.data || [])
      setLow(l.data || [])
      setProductCount(p.count || 0)
    }
    load()
  }, [])

  const valid = orders.filter((o) => o.status !== 'cancelled')
  const revenue = valid.reduce((s, o) => s + Number(o.total_amount), 0)
  const pending = orders.filter((o) => o.status === 'pending').length

  const byDay = {}
  valid.forEach((o) => {
    const d = o.created_at.slice(0, 10)
    byDay[d] = (byDay[d] || 0) + Number(o.total_amount)
  })
  const days = Object.entries(byDay).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 7)

  return (
    <div>
      <h1>Dashboard</h1>
      <div className="stats">
        <div className="stat">Total sales<b>{peso(revenue)}</b></div>
        <div className="stat">Orders<b>{orders.length}</b></div>
        <div className="stat">Pending orders<b>{pending}</b></div>
        <div className="stat">Products<b>{productCount}</b></div>
        <div className="stat">Low stock items<b>{low.length}</b></div>
      </div>

      <h2>Low stock (5 or fewer)</h2>
      <table className="table">
        <thead><tr><th>Product</th><th>Variant</th><th>Stock</th></tr></thead>
        <tbody>
          {low.length === 0 && <tr><td colSpan="3">All good.</td></tr>}
          {low.map((v) => (
            <tr key={v.id}>
              <td>{v.products?.name}</td>
              <td>{variantLabel(v)}</td>
              <td><span className={`badge ${v.stock_quantity === 0 ? 'off' : 'pending'}`}>{v.stock_quantity}</span></td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Sales, last 7 days with orders</h2>
      <table className="table">
        <thead><tr><th>Date</th><th>Sales</th></tr></thead>
        <tbody>
          {days.length === 0 && <tr><td colSpan="2">No sales yet.</td></tr>}
          {days.map(([d, t]) => <tr key={d}><td>{d}</td><td>{peso(t)}</td></tr>)}
        </tbody>
      </table>

      <h2>Recent orders</h2>
      <table className="table">
        <thead><tr><th>Order</th><th>Date</th><th>Total</th><th>Status</th></tr></thead>
        <tbody>
          {orders.length === 0 && <tr><td colSpan="4">No orders yet.</td></tr>}
          {orders.slice(0, 5).map((o) => (
            <tr key={o.id}>
              <td>{o.order_number}</td>
              <td>{fmtDate(o.created_at)}</td>
              <td>{peso(o.total_amount)}</td>
                            <td><span className={`badge ${o.status}`}>{o.status}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}