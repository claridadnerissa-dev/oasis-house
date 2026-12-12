import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'

const empty = { id: null, supplier_name: '', contact_person: '', email: '', phone: '', address: '' }

export default function Suppliers() {
  const [rows, setRows] = useState([])
  const [form, setForm] = useState(empty)
  const [error, setError] = useState('')

  async function load() {
    const { data } = await supabase.from('suppliers').select('*').order('supplier_name')
    setRows(data || [])
  }
  useEffect(() => { load() }, [])

  async function save(e) {
    e.preventDefault()
    setError('')
    const { id, ...payload } = form
    const { error } = id
      ? await supabase.from('suppliers').update(payload).eq('id', id)
      : await supabase.from('suppliers').insert(payload)
    if (error) return setError(error.message)
    setForm(empty)
    load()
  }

  async function remove(s) {
    if (!confirm(`Delete ${s.supplier_name}?`)) return
    const { error } = await supabase.from('suppliers').delete().eq('id', s.id)
    if (error) alert(error.message)
    load()
  }

  const f = (key, placeholder, required) => (
    <input placeholder={placeholder} required={required} value={form[key] || ''}
      onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
  )

  return (
    <div>
      <h1>Suppliers</h1>
      <form className="card form-row" onSubmit={save}>
        {f('supplier_name', 'Supplier name', true)}
        {f('contact_person', 'Contact person')}
        {f('email', 'Email')}
        {f('phone', 'Phone')}
        {f('address', 'Address')}
        <button className="btn">{form.id ? 'Update' : 'Add supplier'}</button>
        {form.id && <button type="button" className="btn ghost" onClick={() => setForm(empty)}>Cancel</button>}
      </form>
      {error && <p className="error">{error}</p>}
      <table className="table">
        <thead><tr><th>Name</th><th>Contact</th><th>Email</th><th>Phone</th><th></th></tr></thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.id}>
              <td>{s.supplier_name}</td><td>{s.contact_person}</td><td>{s.email}</td><td>{s.phone}</td>
              <td className="actions">
                <button className="btn small" onClick={() => setForm(s)}>Edit</button>
                <button className="btn small danger" onClick={() => remove(s)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}