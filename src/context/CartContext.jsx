import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from './AuthContext'

const CartContext = createContext(null)
export const useCart = () => useContext(CartContext)

export function CartProvider({ children }) {
  const { session } = useAuth()
  const uid = session?.user?.id
  const [items, setItems] = useState([])

  const refresh = useCallback(async () => {
    if (!uid) { setItems([]); return }
    const { data: cart } = await supabase.from('carts').select('id').eq('customer_id', uid).maybeSingle()
    if (!cart) { setItems([]); return }
    const { data } = await supabase.from('cart_items')
      .select('id, quantity, variant_id, product_id, products(name, price, image_url, is_active), product_variants(color, size, stock_quantity, price_adjustment)')
      .eq('cart_id', cart.id).order('created_at')
    setItems(data || [])
  }, [uid])

  useEffect(() => { refresh() }, [refresh])

  async function getCartId() {
    const { data: cart } = await supabase.from('carts').select('id').eq('customer_id', uid).maybeSingle()
    if (cart) return cart.id
    const { data, error } = await supabase.from('carts').insert({ customer_id: uid }).select('id').single()
    if (error) throw error
    return data.id
  }

  async function addToCart(productId, variantId, qty = 1) {
    const cartId = await getCartId()
    const { data: existing } = await supabase.from('cart_items').select('id, quantity')
      .eq('cart_id', cartId).eq('variant_id', variantId).maybeSingle()
    const { error } = existing
      ? await supabase.from('cart_items').update({ quantity: existing.quantity + qty }).eq('id', existing.id)
      : await supabase.from('cart_items').insert({ cart_id: cartId, product_id: productId, variant_id: variantId, quantity: qty })
    if (error) throw error
    await refresh()
  }

  async function setQuantity(itemId, qty) {
    if (qty < 1) return removeItem(itemId)
    await supabase.from('cart_items').update({ quantity: qty }).eq('id', itemId)
    await refresh()
  }

  async function removeItem(itemId) {
    await supabase.from('cart_items').delete().eq('id', itemId)
    await refresh()
  }

  return (
    <CartContext.Provider value={{ items, addToCart, setQuantity, removeItem, refresh }}>
      {children}
    </CartContext.Provider>
  )
}