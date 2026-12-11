import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { peso, fmtDate } from '../lib/format'
import Navbar from '../components/Navbar'

export default function MyOrders() {
  const { session } = useAuth()
  const [orders, setOrders] = useState([])

  async function load() {
    const { data } = await supabase.from('orders')
      .select('*, order_items(*), payments(*)')
      .eq('customer_id', session.user.id)
      .order('created_at', { ascending: false })
    setOrders(data || [])
  }
  useEffect(() => { load() }, [])

  async function cancel(id) {
    if (!confirm('Cancel this order?')) return
    const { error } = await supabase.rpc('set_order_status', { p_order_id: id, p_status: 'cancelled' })
    if (error) alert(error.message)
    load()
  }

  return (
    <div>
      <Navbar />
      <div className="shop">
        <h1>My orders</h1>
        {orders.length === 0 && <p>No orders yet. <Link to="/">Start shopping</Link></p>}
        {orders.map((o) => (
          <div key={o.id} className="card">
            <div className="row-between">
              <b>{o.order_number}</b>
              <span className={`badge ${o.status}`}>{o.status}</span>
            </div>
            <small>{fmtDate(o.created_at)}</small>
            <ul>
              {o.order_items.map((i) => (
                <li key={i.id}>{i.quantity} x {i.product_name}
                  {i.variant_details ? ` (${i.variant_details})` : ''} - {peso(i.subtotal)}</li>
              ))}
            </ul>
            <p>Shipping: {peso(o.shipping_fee)} · <b>Total: {peso(o.total_amount)}</b></p>
            {o.payments[0] && (
              <p>Payment: {o.payments[0].payment_method.toUpperCase()}{' '}
                <span className={`badge ${o.payments[0].payment_status}`}>{o.payments[0].payment_status}</span>
                {o.payments[0].reference_number && <small> Ref: {o.payments[0].reference_number}</small>}</p>
            )}
            {o.status === 'pending' && (
              <button className="btn small danger" onClick={() => cancel(o.id)}>Cancel order</button>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}