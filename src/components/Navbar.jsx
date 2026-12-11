import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useCart } from '../context/CartContext'

export default function Navbar() {
  const { session, profile, isStaff, signOut } = useAuth()
  const { items } = useCart()
  const count = items.reduce((s, i) => s + i.quantity, 0)

  return (
    <nav className="nav">
      <Link to="/" style={{ marginLeft: 0, fontWeight: 700 }}>OASIS HOUSE</Link>
      <div>
        <Link to="/">Shop</Link>
        {session && <Link to="/cart">Cart ({count})</Link>}
        {session && <Link to="/orders">My Orders</Link>}
        {isStaff && <Link to="/manager">Manager</Link>}
        {!session && <Link to="/login">Login</Link>}
        {!session && <Link to="/register">Register</Link>}
        {session && <span>{profile?.full_name || profile?.email}</span>}
        {session && <button onClick={signOut}>Logout</button>}
      </div>
    </nav>
  )
}