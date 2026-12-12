import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { variantLabel, fmtDate } from '../../lib/format'

export default function Inventory() {
  const [variants, setVariants] = useState([])
  const [history, setHistory] = useState([])
  const [form, setForm] = useState({ variant_id: '', type: 'stock_in', qty: 1, notes: '' })
  const [msg, setMsg] = useState('')

  async function load() {
    const [v, h] = await Promise.all([
      supabase.from('product_variants').select('id, color, size, sku, stock_quantity, products(name)').order('stock_quantity'),
      supabase.from('inventory_transactions')
        .select('*, product_variants(color, size, products(name))')
        .order('created_at', { ascending: false }).limit(50),
    ])
    setVariants(v.data || [])
    setHistory(h.data || [])
  }
  useEffect(() => { load() }, [])

  async function submit(e) {
    e.preventDefault()
    setMsg('')
    const { error } = await supabase.rpc('adjust_stock', {
      p_variant_id: form.variant_id, p_type: form.type,
      p_qty: Number(form.qty), p_notes: form.notes || null,
    })
    if (error) return setMsg(error.message)
    setMsg('Stock updated.')
    setForm({ ...form, qty: 1, notes: '' })
    load()
  }
    return (
    <div>
      <h1>Inventory</h1>
      <form className="card form-row" onSubmit={submit}>
        <select required value={form.variant_id} onChange={(e) => setForm({ ...form, variant_id: e.target.value })}>
          <option value="">Choose item...</option>
          {variants.map((v) => (
            <option key={v.id} value={v.id}>{v.products?.name} - {variantLabel(v)} ({v.stock_quantity})</option>
          ))}
        </select>
        <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
          <option value="stock_in">Stock in (add)</option>
          <option value="return">Customer return (add)</option>
          <option value="stock_out">Stock out (remove)</option>
          <option value="adjustment">Adjustment: damaged/lost (remove)</option>
        </select>
        <input type="number" min="1" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} />
        <input placeholder="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        <button className="btn">Apply</button>
        {msg && <span className={msg === 'Stock updated.' ? 'success' : 'error'}>{msg}</span>}
      </form>

      <h2>Current stock (lowest first)</h2>
      <table className="table">
        <thead><tr><th>Product</th><th>Variant</th><th>SKU</th><th>Stock</th></tr></thead>
        <tbody>
          {variants.map((v) => (
            <tr key={v.id}>
              <td>{v.products?.name}</td>
              <td>{variantLabel(v)}</td>
              <td>{v.sku}</td>
              <td><span className={`badge ${v.stock_quantity === 0 ? 'off' : v.stock_quantity <= 5 ? 'pending' : 'ok'}`}>
                {v.stock_quantity}</span></td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Recent stock movements</h2>
      <table className="table">
        <thead><tr><th>Date</th><th>Item</th><th>Type</th><th>Qty</th><th>Notes</th></tr></thead>
        <tbody>
          {history.map((h) => (
            <tr key={h.id}>
              <td>{fmtDate(h.created_at)}</td>
              <td>{h.product_variants?.products?.name} - {variantLabel(h.product_variants)}</td>
              <td>{h.transaction_type}</td>
              <td>{h.quantity}</td>
              <td>{h.notes}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}