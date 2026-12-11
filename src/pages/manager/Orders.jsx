import { Fragment, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { peso, fmtDate } from '../../lib/format'

const STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled']

export default function Orders() {
  const [orders, setOrders] = useState([])
  const [filter, setFilter] = useState('all')
  const [open, setOpen] = useState(null)
  const [error, setError] = useState('')

  async function load() {
    const { data, error } = await supabase.from('orders')
      .select('*, profiles(full_name, email), order_items(*), payments(*)')
      .order('created_at', { ascending: false })
    if (error) setError(error.message)
    setOrders(data || [])
  }
  useEffect(() => { load() }, [])

  async function change(id, status) {
    const { error } = await supabase.rpc('set_order_status', { p_order_id: id, p_status: status })
    if (error) alert(error.message)
    load()
  }

  const shown = orders.filter((o) => filter === 'all' || o.status === filter)

  return (
    <div>
      <h1>Orders</h1>
      {error && <p className="error">{error}</p>}
      <div className="chips">
        {['all', ...STATUSES].map((s) => (
          <button key={s} className={`chip ${filter === s ? 'on' : ''}`} onClick={() => setFilter(s)}>{s}</button>
        ))}
      </div>
      <table className="table">
        <thead>
          <tr><th>Order</th><th>Customer</th><th>Date</th><th>Total</th><th>Payment</th><th>Status</th></tr>
        </thead>
        <tbody>
          {shown.length === 0 && <tr><td colSpan="6">No orders found.</td></tr>}
          {shown.map((o) => (
            <Fragment key={o.id}>
              <tr>
                <td>
                  <button className="btn small ghost" onClick={() => setOpen(open === o.id ? null : o.id)}>
                    {o.order_number}
                  </button>
                </td>
                <td>{o.profiles?.full_name}<br /><small>{o.profiles?.email}</small></td>
                <td>{fmtDate(o.created_at)}</td>
                <td>{peso(o.total_amount)}</td>
                <td>
                  {o.payments?.[0] && (
                    <span className={`badge ${o.payments[0].payment_status}`}>
                      {o.payments[0].payment_method} · {o.payments[0].payment_status}
                    </span>
                  )}
                </td>
                <td>
                  <select value={o.status} onChange={(e) => change(o.id, e.target.value)}
                    disabled={['delivered', 'cancelled'].includes(o.status)}>
                    {STATUSES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </td>
              </tr>
              {open === o.id && (
                <tr>
                  <td colSpan="6">
                    <b>Ship to:</b> {o.shipping_address}
                    {o.customer_notes && <p><b>Notes:</b> {o.customer_notes}</p>}
                    <ul>
                      {o.order_items.map((i) => (
                        <li key={i.id}>{i.quantity} x {i.product_name}
                          {i.variant_details ? ` (${i.variant_details})` : ''} - {peso(i.subtotal)}</li>
                      ))}
                    </ul>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}