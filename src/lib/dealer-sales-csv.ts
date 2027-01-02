import type { BayiSatisi } from './bayi-satis'

const money = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function cell(value: unknown): string {
  let text = String(value ?? '')
  if (/^\s*[=+\-@]/u.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

export function dealerSalesCsv(rows: BayiSatisi[]): string {
  const data = [
    ['Tarih', 'Bayi Kodu', 'Bayi Adı', 'Sipariş No', 'Ürün Çeşidi', 'Toplam Tutar'],
    ...rows.map(sale => [
      new Date(sale.satis_tarihi).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' }),
      sale.bayii_kodu || '-',
      sale.bayi_adi || '-',
      sale.siparis_no,
      sale.urun_cesidi,
      money.format(Number(sale.toplam_tutar))
    ])
  ]
  return '\uFEFF' + data.map(row => row.map(cell).join(';')).join('\r\n') + '\r\n'
}
