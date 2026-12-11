import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'

const empty = { id: null, name: '', description: '' }

export default function Categories() {
  const [rows, setRows] = useState([])
  const [form, setForm] = useState(empty)
  const [error, setError] = useState('')

  async function load() {
    const { data } = await supabase.from('categories').select('*').order('name')
    setRows(data || [])
  }
  useEffect(() => { load() }, [])

  async function save(e) {
    e.preventDefault()
    setError('')
    const payload = { name: form.name.trim(), description: form.description }
    const { error } = form.id
      ? await supabase.from('categories').update(payload).eq('id', form.id)
      : await supabase.from('categories').insert(payload)
    if (error) return setError(error.message)
    setForm(empty)
    load()
  }

  async function toggle(c) {
    await supabase.from('categories').update({ is_active: !c.is_active }).eq('id', c.id)
    load()
  }

  async function remove(c) {
    if (!confirm(`Delete category "${c.name}"? Its products stay but become uncategorized.`)) return
    const { error } = await supabase.from('categories').delete().eq('id', c.id)
    if (error) alert(error.message)
    load()
  }

  return (
    <div>
      <h1>Categories</h1>
      <form className="card form-row" onSubmit={save}>
        <input placeholder="Category name" value={form.name} required
          onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input placeholder="Description (optional)" value={form.description || ''}
          onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <button className="btn">{form.id ? 'Update' : 'Add category'}</button>
        {form.id && <button type="button" className="btn ghost" onClick={() => setForm(empty)}>Cancel</button>}
      </form>
      {error && <p className="error">{error}</p>}

      <table className="table">
        <thead><tr><th>Name</th><th>Description</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id}>
              <td>{c.name}</td>
              <td>{c.description}</td>
              <td><span className={`badge ${c.is_active ? 'ok' : 'off'}`}>{c.is_active ? 'Visible' : 'Hidden'}</span></td>
              <td className="actions">
                <button className="btn small" onClick={() => setForm(c)}>Edit</button>
                <button className="btn small ghost" onClick={() => toggle(c)}>{c.is_active ? 'Hide' : 'Show'}</button>
                <button className="btn small danger" onClick={() => remove(c)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}