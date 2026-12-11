import { supabase } from './supabaseClient'

export async function uploadProductImage(file) {
  const ext = file.name.split('.').pop()
  const path = `products/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from('product-images').upload(path, file)
  if (error) throw error
  return supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl
}