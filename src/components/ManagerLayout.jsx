import { NavLink, Outlet, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const links = [
  ['/manager', 'Dashboard', true],
  ['/manager/categories', 'Categories'],
  ['/manager/products', 'Products'],
  ['/manager/orders', 'Orders'],
  ['/manager/inventory', 'Inventory'],
  ['/manager/suppliers', 'Suppliers'],
  ['/manager/purchase-orders', 'Purchase Orders'],
]

export default function ManagerLayout() {
  const { profile, signOut } = useAuth()
  return (
    <div className="layout">
      <aside className="sidebar">
        <h3>OASIS HOUSE</h3>
        <small>{profile?.email}</small>
        {links.map(([to, label, end]) => (
          <NavLink key={to} to={to} end={end}>{label}</NavLink>
        ))}
        <Link to="/">View store</Link>
        <button onClick={signOut}>Logout</button>
      </aside>
      <main className="content"><Outlet /></main>
    </div>
  )
}