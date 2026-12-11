import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { peso } from '../lib/format'
import Navbar from '../components/Navbar'

export default function Home() {
  const [products, setProducts] = useState([])
  const [cats, setCats] = useState([])
  const [cat, setCat] = useState('all')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('new')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      const [p, c] = await Promise.all([
        supabase.from('products').select('*, categories(name), product_variants(stock_quantity)')
          .eq('is_active', true),
        supabase.from('categories').select('id, name').eq('is_active', true).order('name'),
      ])
      setProducts(p.data || [])
      setCats(c.data || [])
      setLoading(false)
    }
    load()
  }, [])

  let shown = products.filter((p) =>
    (cat === 'all' || p.category_id === cat) &&
    p.name.toLowerCase().includes(search.toLowerCase()))
  if (sort === 'low') shown = [...shown].sort((a, b) => a.price - b.price)
  if (sort === 'high') shown = [...shown].sort((a, b) => b.price - a.price)
  if (sort === 'new') shown = [...shown].sort((a, b) => b.created_at.localeCompare(a.created_at))

  return (
    <div>
      <Navbar />
      <div className="shop">
        <div className="hero">
  <img className="hero-photo" src="/hero.jpg" alt=""
    onError={(e) => { e.currentTarget.style.display = 'none' }} />
  <div className="hero-text">
    <h1>Aesthetic Accessories</h1>
    <p>Oasis House Collection</p>
  </div>
</div>
        <div className="form-row">
          <input placeholder="Search accessories..." value={search}
            onChange={(e) => setSearch(e.target.value)} />
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="new">Newest</option>
            <option value="low">Price: low to high</option>
            <option value="high">Price: high to low</option>
          </select>
        </div>
        <div className="chips">
          <button className={`chip ${cat === 'all' ? 'on' : ''}`} onClick={() => setCat('all')}>All</button>
          {cats.map((c) => (
            <button key={c.id} className={`chip ${cat === c.id ? 'on' : ''}`} onClick={() => setCat(c.id)}>{c.name}</button>
          ))}
        </div>
        {loading ? <p>Loading...</p> : shown.length === 0 ? <p>No products found.</p> : (
          <div className="products">
            {shown.map((p) => {
              const stock = p.product_variants.reduce((s, v) => s + v.stock_quantity, 0)
              return (
                <Link key={p.id} to={`/product/${p.id}`} className="pcard">
                  {p.image_url ? <img src={p.image_url} alt={p.name} /> : <div className="noimg" />}
                  <div>
                    <strong>{p.name}</strong>
                    <div>{peso(p.price)}</div>
                    {stock === 0 && <span className="badge off">Sold out</span>}
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}