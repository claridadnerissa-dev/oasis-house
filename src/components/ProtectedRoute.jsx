import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function ProtectedRoute({ children, staffOnly = false }) {
  const { session, profile, isStaff, loading } = useAuth()

  if (loading) return <p style={{ padding: 20 }}>Loading...</p>
  if (!session) return <Navigate to="/login" replace />
  if (staffOnly && !profile) return <p style={{ padding: 20 }}>Loading...</p>
  if (staffOnly && !isStaff) return <Navigate to="/" replace />
  return children
}