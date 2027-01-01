/**
 * Every game asset has one name relative to public/. The portable build
 * stores the same bytes in inert script tags. Decode each one only at first
 * use, discard the encoded body and reuse its object URL for later sorties.
 */
const addresses = new Map<string, string>()
export function asset(name: string) {
  let url = addresses.get(name)
  if (url) return url
  const tag = document.getElementById('asset:' + name)
  if (!tag) return import.meta.env.BASE_URL + name
  const bin = atob(tag.textContent || '')
  const data = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i)
  url = URL.createObjectURL(new Blob([data], { type: tag.dataset.mime }))
  addresses.set(name, url)
  tag.remove()
  return url
}
