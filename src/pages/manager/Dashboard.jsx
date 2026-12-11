import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'

export default function Dashboard() {
  const { profile, signOut } = useAuth()

  return (
    <div>
      <nav className="nav">
        <strong>OASIS HOUSE: Manager</strong>
        <div>
          <Link to="/">View store</Link>
          <button onClick={signOut}>Logout</button>
        </div>
      </nav>
      <main style={{ padding: 24 }}>
        <h1>Manager Dashboard</h1>
        <p>Signed in as {profile?.email} (role: {profile?.role})</p>
        <p>Products, inventory and orders will be added in the next phases.</p>
      </main>
    </div>
  )
}