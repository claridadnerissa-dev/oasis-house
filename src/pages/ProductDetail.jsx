import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { peso, variantLabel, fmtDate } from '../lib/format'
import { useAuth } from '../context/AuthContext'
import { useCart } from '../context/CartContext'
import Navbar from '../components/Navbar'

export default function ProductDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { session } = useAuth()
  const { addToCart } = useCart()
  const [p, setP] = useState(null)
  const [reviews, setReviews] = useState([])
  const [variantId, setVariantId] = useState('')
  const [qty, setQty] = useState(1)
  const [msg, setMsg] = useState('')
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [revMsg, setRevMsg] = useState('')

  async function load() {
    const { data } = await supabase.from('products')
      .select('*, categories(name), product_variants(*)').eq('id', id).single()
    setP(data)
    if (data && !variantId) {
      const first = data.product_variants.find((v) => v.stock_quantity > 0) || data.product_variants[0]
      if (first) setVariantId(first.id)
    }
    const r = await supabase.from('reviews').select('*').eq('product_id', id)
      .order('created_at', { ascending: false })
    setReviews(r.data || [])
  }
  useEffect(() => { load() }, [id])

  if (!p) return <div><Navbar /><div className="shop">Loading...</div></div>

  const variant = p.product_variants.find((v) => v.id === variantId)
  const price = Number(p.price) + Number(variant?.price_adjustment || 0)
  const avg = reviews.length ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1) : null

  async function add() {
    if (!session) return navigate('/login')
    setMsg('')
    try {
      await addToCart(p.id, variantId, qty)
      setMsg('Added to cart!')
    } catch (e) { setMsg(e.message) }
  }

  async function submitReview(e) {
    e.preventDefault()
    setRevMsg('')
    const { error } = await supabase.from('reviews').insert({
      product_id: id, customer_id: session.user.id, rating: Number(rating), comment,
    })
    if (error) {
      setRevMsg(error.code === '23505'
        ? 'You already reviewed this product.'
        : 'You can only review products from a delivered order.')
      return
    }
    setComment('')
    load()
  }

  return (
    <div>
      <Navbar />
      <div className="shop">
        <div className="detail">
          {p.image_url ? <img src={p.image_url} alt={p.name} /> : <div className="noimg" />}
          <div>
            <small>{p.categories?.name}</small>
            <h1>{p.name}</h1>
            {avg && <div className="stars">★ {avg} ({reviews.length} reviews)</div>}
            <h2>{peso(price)}</h2>
            <p>{p.description}</p>

            <label>Option<br />
              <select value={variantId} onChange={(e) => { setVariantId(e.target.value); setQty(1) }}>
                {p.product_variants.map((v) => (
                  <option key={v.id} value={v.id} disabled={v.stock_quantity === 0}>
                    {variantLabel(v)} {v.stock_quantity === 0 ? '(sold out)' : `(${v.stock_quantity} left)`}
                  </option>
                ))}
              </select>
            </label>
            <div className="qty" style={{ margin: '14px 0' }}>
              <button className="btn small ghost" onClick={() => setQty(Math.max(1, qty - 1))}>-</button>
              <b>{qty}</b>
              <button className="btn small ghost"
                onClick={() => setQty(Math.min(variant?.stock_quantity || 1, qty + 1))}>+</button>
            </div>
            <button className="btn" onClick={add} disabled={!variant || variant.stock_quantity === 0}>Add to cart</button>
            {msg && <p className={msg.startsWith('Added') ? 'success' : 'error'}>{msg}</p>}
          </div>
        </div>

        <h2 style={{ marginTop: 40 }}>Reviews</h2>
        {reviews.length === 0 && <p>No reviews yet.</p>}
        {reviews.map((r) => (
          <div key={r.id} className="card">
            <span className="stars">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span>
            <small> Verified customer · {fmtDate(r.created_at)}</small>
            <p>{r.comment}</p>
          </div>
        ))}
        {session && (
          <form className="card grid-form" onSubmit={submitReview}>
            <h3>Write a review</h3>
            <select value={rating} onChange={(e) => setRating(e.target.value)}>
              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} stars</option>)}
            </select>
            <textarea placeholder="Your feedback" value={comment} onChange={(e) => setComment(e.target.value)} />
            <button className="btn">Submit review</button>
            {revMsg && <p className="error">{revMsg}</p>}
          </form>
        )}
      </div>
    </div>
  )
}