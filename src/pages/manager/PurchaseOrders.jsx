import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { peso, variantLabel } from '../../lib/format'

export default function PurchaseOrders() {
  const [pos, setPos] = useState([])
  const [suppliers, setSuppliers] = useState([])
  const [variants, setVariants] = useState([])
  const [supplierId, setSupplierId] = useState('')
  const [expected, setExpected] = useState('')
  const [lines, setLines] = useState([{ variant_id: '', quantity: 1, unit_cost: 0 }])
  const [error, setError] = useState('')

  async function load() {
    const [p, s, v] = await Promise.all([
      supabase.from('purchase_orders')
        .select('*, suppliers(supplier_name), purchase_order_items(quantity, unit_cost, product_variants(color, size, products(name)))')
        .order('created_at', { ascending: false }),
      supabase.from('suppliers').select('id, supplier_name').order('supplier_name'),
      supabase.from('product_variants').select('id, color, size, products(name)'),
    ])
    setPos(p.data || [])
    setSuppliers(s.data || [])
    setVariants(v.data || [])
  }
  useEffect(() => { load() }, [])

  const setLine = (i, key, val) => setLines(lines.map((l, idx) => (idx === i ? { ...l, [key]: val } : l)))
  const total = lines.reduce((s, l) => s + Number(l.quantity) * Number(l.unit_cost), 0)

  async function create(e) {
    e.preventDefault()
    setError('')
    const valid = lines.filter((l) => l.variant_id && Number(l.quantity) > 0)
    if (!supplierId || valid.length === 0) return setError('Choose a supplier and at least one item.')

    const { data: po, error: e1 } = await supabase.from('purchase_orders').insert({
      supplier_id: supplierId,
      purchase_order_number: 'PO-' + Date.now().toString().slice(-8),
      expected_date: expected || null,
      total_amount: total,
    }).select().single()
    if (e1) return setError(e1.message)

    const { error: e2 } = await supabase.from('purchase_order_items').insert(
      valid.map((l) => ({
        purchase_order_id: po.id, variant_id: l.variant_id,
        quantity: Number(l.quantity), unit_cost: Number(l.unit_cost),
        subtotal: Number(l.quantity) * Number(l.unit_cost),
      })))
    if (e2) return setError(e2.message)

    setLines([{ variant_id: '', quantity: 1, unit_cost: 0 }])
    setExpected('')
    load()
  }

  async function setStatus(id, status) {
    const { error } = await supabase.from('purchase_orders').update({ status }).eq('id', id)
    if (error) alert(error.message)
    load()
  }

  async function receive(id) {
    if (!confirm('Mark as received and add this stock to inventory?')) return
    const { error } = await supabase.rpc('receive_purchase_order', { p_po_id: id })
    if (error) alert(error.message)
    load()
  }

  return (
    <div>
      <h1>Purchase orders</h1>
      <form className="card grid-form" onSubmit={create}>
        <h3>New purchase order</h3>
        <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
          <option value="">Choose supplier...</option>
          {suppliers.map((s) => <option key={s.id} value={s.id}>{s.supplier_name}</option>)}
        </select>
        <label>Expected delivery <input type="date" value={expected} onChange={(e) => setExpected(e.target.value)} /></label>
        {lines.map((l, i) => (
          <div key={i} className="form-row">
            <select value={l.variant_id} onChange={(e) => setLine(i, 'variant_id', e.target.value)}>
              <option value="">Choose item...</option>
              {variants.map((v) => <option key={v.id} value={v.id}>{v.products?.name} - {variantLabel(v)}</option>)}
            </select>
            <input type="number" min="1" value={l.quantity} onChange={(e) => setLine(i, 'quantity', e.target.value)} />
            <input type="number" min="0" step="0.01" placeholder="Unit cost" value={l.unit_cost}
              onChange={(e) => setLine(i, 'unit_cost', e.target.value)} />
            <button type="button" className="btn small danger"
              onClick={() => setLines(lines.filter((_, idx) => idx !== i))}>x</button>
          </div>
        ))}
        <div>
          <button type="button" className="btn small ghost"
            onClick={() => setLines([...lines, { variant_id: '', quantity: 1, unit_cost: 0 }])}>+ Add item</button>
          <b style={{ marginLeft: 16 }}>Total: {peso(total)}</b>
        </div>
        {error && <p className="error">{error}</p>}
        <div><button className="btn">Create purchase order</button></div>
      </form>

      <table className="table">
        <thead><tr><th>PO #</th><th>Supplier</th><th>Items</th><th>Total</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {pos.map((p) => (
            <tr key={p.id}>
              <td>{p.purchase_order_number}<br /><small>{p.order_date}</small></td>
              <td>{p.suppliers?.supplier_name}</td>
              <td>{p.purchase_order_items.map((i, k) => (
                <div key={k}>{i.quantity} x {i.product_variants?.products?.name} ({variantLabel(i.product_variants)})</div>
              ))}</td>
              <td>{peso(p.total_amount)}</td>
              <td><span className={`badge ${p.status}`}>{p.status}</span></td>
              <td className="actions">
                {p.status === 'pending' && <button className="btn small ghost" onClick={() => setStatus(p.id, 'ordered')}>Mark ordered</button>}
                {['pending', 'ordered'].includes(p.status) && <button className="btn small" onClick={() => receive(p.id)}>Receive stock</button>}
                {['pending', 'ordered'].includes(p.status) && <button className="btn small danger" onClick={() => setStatus(p.id, 'cancelled')}>Cancel</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}