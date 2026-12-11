import { Link, useNavigate } from 'react-router-dom'
import { useCart } from '../context/CartContext'
import { peso, variantLabel } from '../lib/format'
import Navbar from '../components/Navbar'

export const shippingFor = (subtotal) => (subtotal === 0 || subtotal >= 1500 ? 0 : 100)

export const linePrice = (i) =>
  Number(i.products.price) + Number(i.product_variants?.price_adjustment || 0)

export default function Cart() {
  const { items, setQuantity, removeItem } = useCart()
  const navigate = useNavigate()
  const subtotal = items.reduce((s, i) => s + linePrice(i) * i.quantity, 0)
  const shipping = shippingFor(subtotal)

  return (
    <div>
      <Navbar />
      <div className="shop">
        <h1>Your cart</h1>
        {items.length === 0 ? (
          <p>Your cart is empty. <Link to="/">Start shopping</Link></p>
        ) : (
          <>
            <table className="table">
              <thead><tr><th></th><th>Item</th><th>Price</th><th>Qty</th><th>Total</th><th></th></tr></thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id}>
                    <td>{i.products.image_url && <img className="thumb small" src={i.products.image_url} alt="" />}</td>
                    <td>{i.products.name}<br /><small>{variantLabel(i.product_variants)}</small></td>
                    <td>{peso(linePrice(i))}</td>
                    <td>
                      <div className="qty">
                        <button className="btn small ghost" onClick={() => setQuantity(i.id, i.quantity - 1)}>-</button>
                        {i.quantity}
                        <button className="btn small ghost" disabled={i.quantity >= i.product_variants.stock_quantity}
                          onClick={() => setQuantity(i.id, i.quantity + 1)}>+</button>
                      </div>
                      {i.quantity > i.product_variants.stock_quantity && <small className="error">Only {i.product_variants.stock_quantity} left</small>}
                    </td>
                    <td>{peso(linePrice(i) * i.quantity)}</td>
                    <td><button className="btn small danger" onClick={() => removeItem(i.id)}>Remove</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="card" style={{ maxWidth: 360, marginLeft: 'auto', marginTop: 18 }}>
              <p>Subtotal: <b>{peso(subtotal)}</b></p>
              <p>Shipping: <b>{shipping === 0 ? 'FREE' : peso(shipping)}</b> <small>(free over ₱1,500)</small></p>
              <h3>Total: {peso(subtotal + shipping)}</h3>
              <button className="btn" onClick={() => navigate('/checkout')}>Proceed to checkout</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}