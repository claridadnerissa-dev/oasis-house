import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { useCart } from '../context/CartContext'
import { peso, variantLabel } from '../lib/format'
import { linePrice, shippingFor } from './Cart'
import Navbar from '../components/Navbar'

export default function Checkout() {
  const navigate = useNavigate()
  const { profile, session } = useAuth()
  const { items, refresh } = useCart()
  const [address, setAddress] = useState(profile?.address || '')
  const [phone, setPhone] = useState(profile?.phone || '')
  const [method, setMethod] = useState('cod')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const subtotal = items.reduce((s, i) => s + linePrice(i) * i.quantity, 0)
  const shipping = shippingFor(subtotal)

  async function placeOrder(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    await supabase.from('profiles').update({ address, phone }).eq('id', session.user.id)
    const { error } = await supabase.rpc('place_order', {
      p_shipping_address: `${address} (Phone: ${phone})`,
      p_payment_method: method,
      p_notes: notes || null,
    })
    if (error) { setError(error.message); setBusy(false); return }
    await refresh()
    navigate('/orders')
  }

  if (items.length === 0) return <div><Navbar /><div className="shop"><p>Your cart is empty.</p></div></div>

  return (
    <div>
      <Navbar />
      <div className="shop">
        <h1>Checkout</h1>
        <div className="detail">
          <form className="card grid-form" onSubmit={placeOrder}>
            <h3>Delivery details</h3>
            <textarea placeholder="Full shipping address" required value={address}
              onChange={(e) => setAddress(e.target.value)} />
            <input placeholder="Phone number" required value={phone}
              onChange={(e) => setPhone(e.target.value)} />
            <h3>Payment (simulated)</h3>
            <select value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="cod">Cash on Delivery</option>
              <option value="gcash">GCash (simulated)</option>
              <option value="card">Credit/Debit Card (simulated)</option>
            </select>
            <textarea placeholder="Notes for the seller (optional)" value={notes}
              onChange={(e) => setNotes(e.target.value)} />
            {error && <p className="error">{error}</p>}
            <button className="btn" disabled={busy}>{busy ? 'Placing order...' : 'Place order'}</button>
          </form>
          <div className="card">
            <h3>Order summary</h3>
            {items.map((i) => (
              <p key={i.id}>{i.quantity} x {i.products.name} <small>({variantLabel(i.product_variants)})</small>
                <br />{peso(linePrice(i) * i.quantity)}</p>
            ))}
            <hr />
            <p>Subtotal: {peso(subtotal)}</p>
            <p>Shipping: {shipping === 0 ? 'FREE' : peso(shipping)}</p>
            <h3>Total: {peso(subtotal + shipping)}</h3>
          </div>
        </div>
      </div>
    </div>
  )
}