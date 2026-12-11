import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { peso, variantLabel, slugify } from '../../lib/format'
import { uploadProductImage } from '../../lib/storage'

const empty = { id: null, name: '', category_id: '', price: '', description: '', image_url: '', is_active: true }

function Variants({ productId }) {
  const blank = { color: '', size: '', sku: '', stock_quantity: 0, price_adjustment: 0 }
  const [rows, setRows] = useState([])
  const [v, setV] = useState(blank)
  const [error, setError] = useState('')

  async function load() {
    const { data } = await supabase.from('product_variants').select('*')
      .eq('product_id', productId).order('created_at')
    setRows(data || [])
  }
  useEffect(() => { load() }, [productId])

  async function add(e) {
    e.preventDefault()
    setError('')
    const stock = Number(v.stock_quantity) || 0
    const { data, error } = await supabase.from('product_variants').insert({
      product_id: productId,
      color: v.color.trim() || null,
      size: v.size.trim() || null,
      sku: v.sku.trim() || null,
      stock_quantity: stock,
      price_adjustment: Number(v.price_adjustment) || 0,
    }).select().single()
    if (error) return setError(error.message)
    if (stock > 0) {
      await supabase.from('inventory_transactions').insert({
        variant_id: data.id, transaction_type: 'stock_in', quantity: stock, notes: 'Initial stock',
      })
    }
    setV(blank)
    load()
  }

  async function remove(id) {
    if (!confirm('Delete this variant?')) return
    const { error } = await supabase.from('product_variants').delete().eq('id', id)
    if (error) alert(error.message)
    load()
  }

  return (
    <div className="card">
      <h3>Variants (color / size / stock)</h3>
      <p className="muted">Every product needs at least one variant. Leave color and size empty for a single "Standard" item.</p>
      <table className="table">
        <thead><tr><th>Variant</th><th>SKU</th><th>Stock</th><th>Price +/-</th><th></th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{variantLabel(r)}</td><td>{r.sku}</td><td>{r.stock_quantity}</td>
              <td>{peso(r.price_adjustment)}</td>
              <td><button className="btn small danger" onClick={() => remove(r.id)}>Delete</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <form className="form-row" onSubmit={add}>
        <input placeholder="Color" value={v.color} onChange={(e) => setV({ ...v, color: e.target.value })} />
        <input placeholder="Size" value={v.size} onChange={(e) => setV({ ...v, size: e.target.value })} />
        <input placeholder="SKU (optional)" value={v.sku} onChange={(e) => setV({ ...v, sku: e.target.value })} />
        <input type="number" min="0" placeholder="Stock" value={v.stock_quantity}
          onChange={(e) => setV({ ...v, stock_quantity: e.target.value })} />
        <input type="number" step="0.01" placeholder="Price +/-" value={v.price_adjustment}
          onChange={(e) => setV({ ...v, price_adjustment: e.target.value })} />
        <button className="btn">Add variant</button>
      </form>
      {error && <p className="error">{error}</p>}
    </div>
  )
}

export default function Products() {
  const [rows, setRows] = useState([])
  const [cats, setCats] = useState([])
  const [form, setForm] = useState(null)
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  async function load() {
    const [p, c] = await Promise.all([
      supabase.from('products').select('*, categories(name), product_variants(stock_quantity)')
        .order('created_at', { ascending: false }),
      supabase.from('categories').select('id, name').order('name'),
    ])
    setRows(p.data || [])
    setCats(c.data || [])
  }
  useEffect(() => { load() }, [])

  async function onFile(e) {
    const file = e.target.files[0]
    if (!file) return
    setBusy(true)
    setMsg('')
    try {
      const url = await uploadProductImage(file)
      setForm((f) => ({ ...f, image_url: url }))
    } catch (err) {
      setMsg('Upload failed: ' + err.message)
    }
    setBusy(false)
  }

  async function save(e) {
    e.preventDefault()
    setMsg('')
    const payload = {
      name: form.name.trim(),
      category_id: form.category_id || null,
      price: Number(form.price),
      description: form.description,
      image_url: form.image_url || null,
      is_active: form.is_active,
      updated_at: new Date().toISOString(),
    }
    const res = form.id
      ? await supabase.from('products').update(payload).eq('id', form.id).select().single()
      : await supabase.from('products').insert({ ...payload, slug: slugify(payload.name) }).select().single()
    if (res.error) return setMsg(res.error.message)
    setForm({ ...form, id: res.data.id })
    setMsg('Saved. You can add variants below.')
    load()
  }

  async function remove(p) {
    if (!confirm(`Delete "${p.name}"? Consider Hide instead.`)) return
    const { error } = await supabase.from('products').delete().eq('id', p.id)
    if (error) alert(error.message)
    load()
  }

  async function toggle(p) {
    await supabase.from('products').update({ is_active: !p.is_active }).eq('id', p.id)
    load()
  }

  const shown = rows.filter((p) => p.name.toLowerCase().includes(search.toLowerCase()))

  return (
    <div>
      <div className="row-between">
        <h1>Products</h1>
        <button className="btn" onClick={() => { setForm(empty); setMsg('') }}>+ New product</button>
      </div>

      {form && (
        <>
          <form className="card grid-form" onSubmit={save}>
            <h3>{form.id ? 'Edit product' : 'New product'}</h3>
            <input placeholder="Product name" required value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <select value={form.category_id || ''}
              onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
              <option value="">No category</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input type="number" step="0.01" min="0" placeholder="Base price (₱)" required value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })} />
            <textarea placeholder="Description" rows="3" value={form.description || ''}
              onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <div>
              <input type="file" accept="image/*" onChange={onFile} />
              {busy && <span> Uploading...</span>}
              {form.image_url && <img className="thumb" src={form.image_url} alt="preview" />}
            </div>
            <label><input type="checkbox" checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Visible in store</label>
            <div>
              <button className="btn">Save product</button>{' '}
              <button type="button" className="btn ghost" onClick={() => setForm(null)}>Close</button>
            </div>
            {msg && <p className={msg.startsWith('Saved') ? 'success' : 'error'}>{msg}</p>}
          </form>
          {form.id && <Variants productId={form.id} />}
        </>
      )}

      <input className="search" placeholder="Search products..." value={search}
        onChange={(e) => setSearch(e.target.value)} />

      <table className="table">
        <thead><tr><th></th><th>Name</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {shown.map((p) => (
            <tr key={p.id}>
              <td>{p.image_url && <img className="thumb small" src={p.image_url} alt="" />}</td>
              <td>{p.name}</td>
              <td>{p.categories?.name || '-'}</td>
              <td>{peso(p.price)}</td>
              <td>{p.product_variants.reduce((s, v) => s + v.stock_quantity, 0)}</td>
              <td><span className={`badge ${p.is_active ? 'ok' : 'off'}`}>{p.is_active ? 'Visible' : 'Hidden'}</span></td>
              <td className="actions">
                <button className="btn small" onClick={() => { setForm(p); setMsg(''); window.scrollTo(0, 0) }}>Edit</button>
                <button className="btn small ghost" onClick={() => toggle(p)}>{p.is_active ? 'Hide' : 'Show'}</button>
                <button className="btn small danger" onClick={() => remove(p)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}