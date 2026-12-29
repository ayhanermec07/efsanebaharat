const TINTS = ['#f3dcc9', '#e4e9c9', '#f6dfe2', '#f5e3b8', '#dfe7d6', '#efdccb', '#e9ddea']

// Ürün çerçevesinin zemin tonu kategoriye göre sabittir; aynı kategori her sayfada aynı renkte görünür.
export function productTint(category?: string | null) {
  let hash = 0
  for (const char of category || '') hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return TINTS[hash % TINTS.length]
}
