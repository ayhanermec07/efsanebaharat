import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { formatPrice } from '../../lib/currency'
import { Package, Truck, X, Copy, Check } from 'lucide-react'
import toast from 'react-hot-toast'

interface Siparis {
  id: string
  siparis_no: string
  musteri_id: string
  toplam_tutar: number
  siparis_durumu: string
  kargo_takip_no: string | null
  kargo_firmasi: string | null
  kargo_durumu: string
  kargoya_verilme_tarihi: string | null
  tahmini_teslimat_tarihi: string | null
  olusturma_tarihi: string
  adres: string
}

interface Musteri {
  id: string
  ad_soyad: string
  telefon?: string // 'email' alanı kaldırıldı, 'telefon' eklendi
  siparisler: Siparis[]
}

interface KargoFormData {
  kargo_firmasi: string
  kargo_takip_no: string
  tahmini_teslimat_tarihi: string
}

export default function AdminKargo() {
  const [musteriler, setMusteriler] = useState<Musteri[]>([])
  const [loading, setLoading] = useState(true)
  const [kargoModal, setKargoModal] = useState<Siparis | null>(null)
  const [formData, setFormData] = useState<KargoFormData>({
    kargo_firmasi: '',
    kargo_takip_no: '',
    tahmini_teslimat_tarihi: ''
  })
  const [saving, setSaving] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const kargoFirmalari = [
    { value: 'aras', label: 'Aras Kargo' },
    { value: 'yurtici', label: 'Yurtiçi Kargo' },
    { value: 'ptt', label: 'PTT Kargo' },
    { value: 'ups', label: 'UPS' },
    { value: 'dhl', label: 'DHL' },
    { value: 'mng', label: 'MNG Kargo' },
    { value: 'kargo_turkiye', label: 'Kargo Türkiye' },
    { value: 'hepsijet', label: 'HepsiJet' },
    { value: 'surat', label: 'Sürat Kargo' }
  ]

  const kargoDurumBadge = (durum: string) => {
    const badges: { [key: string]: { text: string; className: string } } = {
      'hazirlaniyor': { text: 'Hazırlanıyor', className: 'bg-yellow-100 text-yellow-800' },
      'kargoda': { text: 'Kargoya Verildi', className: 'bg-blue-100 text-blue-800' },
      'teslim_edildi': { text: 'Teslim Edildi', className: 'bg-green-100 text-green-800' }
    }
    const badge = badges[durum] || badges['hazirlaniyor']
    return (
      <span className={`px-2 py-1 text-xs font-semibold rounded ${badge.className}`}>
        {badge.text}
      </span>
    )
  }

  useEffect(() => {
    loadMusterilerVeSiparisler()
  }, [])

  async function loadMusterilerVeSiparisler() {
    try {
      setLoading(true)

      // Tüm siparişleri çek
      const { data: siparisler, error: siparisError } = await supabase
        .from('siparisler')
        .select('*')
        .in('odeme_durumu', ['odendi', 'onaylandi'])
        .eq('stok_dusuldu', true)
        .neq('siparis_durumu', 'iptal_edildi')
        .order('olusturma_tarihi', { ascending: false })

      if (siparisError) throw siparisError

      if (!siparisler || siparisler.length === 0) {
        setMusteriler([])
        return
      }

      // Müşteri ID'lerini topla
      const musteriIds = [...new Set(siparisler.map(s => s.musteri_id))]

      // Müşteri bilgilerini çek
      const { data: musterilerData, error: musteriError } = await supabase // 'musterilerData' değişken adı kullanıldı
        .from('musteriler')
        .select('id, ad, soyad, telefon') // 'email' yerine 'telefon' çekildi
        .in('id', musteriIds)

      if (musteriError) throw musteriError

      // Müşterileri grupla ve siparişlerini ekle
      const musteriMap = new Map<string, Musteri>()

      musterilerData?.forEach(musteri => {
        musteriMap.set(musteri.id, {
          id: musteri.id,
          ad_soyad: `${musteri.ad} ${musteri.soyad}`,
          telefon: musteri.telefon, // 'email' yerine 'telefon' eklendi
          siparisler: []
        })
      })

      // Siparişleri müşterilere ekle
      siparisler.forEach(siparis => {
        const musteri = musteriMap.get(siparis.musteri_id)
        if (musteri) {
          musteri.siparisler.push(siparis)
        }
      })

      setMusteriler(Array.from(musteriMap.values()))
    } catch (error: any) {
      console.error('Veri yükleme hatası:', error)
      toast.error('Veriler yüklenemedi')
    } finally {
      setLoading(false)
    }
  }

  function openKargoModal(siparis: Siparis) {
    setKargoModal(siparis)
    setFormData({
      kargo_firmasi: siparis.kargo_firmasi || '',
      kargo_takip_no: siparis.kargo_takip_no || '',
      tahmini_teslimat_tarihi: siparis.tahmini_teslimat_tarihi
        ? new Date(siparis.tahmini_teslimat_tarihi).toISOString().split('T')[0]
        : ''
    })
  }

  function closeKargoModal() {
    setKargoModal(null)
    setFormData({
      kargo_firmasi: '',
      kargo_takip_no: '',
      tahmini_teslimat_tarihi: ''
    })
  }

  async function handleKargoKaydet() {
    if (!kargoModal) return

    if (!formData.kargo_firmasi) {
      toast.error('Lütfen kargo firmasını seçin')
      return
    }

    if (!formData.kargo_takip_no || formData.kargo_takip_no.trim().length < 5) {
      toast.error('Takip numarası en az 5 karakter olmalıdır')
      return
    }

    setSaving(true)

    try {
      const { data: shipment, error: shipmentError } = await supabase.functions.invoke('admin-order-shipment', {
        body: {
          orderId: kargoModal.id,
          company: formData.kargo_firmasi,
          trackingNumber: formData.kargo_takip_no.trim(),
          estimatedDeliveryAt: formData.tahmini_teslimat_tarihi
            ? new Date(formData.tahmini_teslimat_tarihi).toISOString()
            : null,
        },
      })
      if (shipmentError) throw shipmentError

      if (shipment?.isNew) {
        try {
          const { error: emailError } = await supabase.functions.invoke('kargo-bildirim', {
            body: { orderId: kargoModal.id }
          })
          if (emailError) console.warn('Email gönderilemedi:', emailError)
        } catch (emailError) {
          console.warn('Email gönderimi başarısız:', emailError)
        }
        toast.success('Kargo bilgisi kaydedildi')
      } else {
        toast.success('Bu kargo geçişi zaten kaydedilmiş')
      }
      closeKargoModal()
      loadMusterilerVeSiparisler()
    } catch (error: any) {
      console.error('Kargo kaydetme hatası:', error)
      toast.error(error.message || 'Kargo bilgisi kaydedilemedi')
    } finally {
      setSaving(false)
    }
  }

  async function copyToClipboard(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      toast.success('Kopyalandı')
      setTimeout(() => setCopiedId(null), 2000)
    } catch (error) {
      toast.error('Kopyalanamadı')
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="w-12 h-12 border-4 border-brand border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 flex items-center gap-3">
          <Truck className="w-8 h-8 text-brand" />
          Kargo Yönetimi
        </h1>
        <p className="text-gray-600 mt-2">
          Siparişlere kargo bilgisi ekleyin ve müşterilerinizi bilgilendirin
        </p>
      </div>

      {musteriler.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-lg shadow">
          <Package className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <p className="text-gray-600">Henüz sipariş bulunmuyor</p>
        </div>
      ) : (
        <div className="space-y-6">
          {musteriler.map(musteri => (
            <div key={musteri.id} className="bg-white rounded-lg shadow-md overflow-hidden">
              <div className="bg-brand text-white p-4">
                <h2 className="text-xl font-bold">{musteri.ad_soyad}</h2>
                {/* 'email' alanı kaldırıldı, 'telefon' eklendi */}
                {musteri.telefon && (
                  <p className="text-orange-100 text-sm">{musteri.telefon}</p>
                )}
                <p className="text-orange-100 text-sm mt-1">
                  Toplam Sipariş: {musteri.siparisler.length}
                </p>
              </div>

              <div className="p-4">
                <div className="space-y-3">
                  {musteri.siparisler.map(siparis => (
                    <div
                      key={siparis.id}
                      className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition"
                    >
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-3 mb-2">
                            <span className="font-semibold text-gray-800">
                              {siparis.siparis_no}
                            </span>
                            {kargoDurumBadge(siparis.kargo_durumu || 'hazirlaniyor')}
                          </div>

                          <div className="text-sm text-gray-600 space-y-1">
                            <p>Tarih: {new Date(siparis.olusturma_tarihi).toLocaleDateString('tr-TR')}</p>
                            <p>Tutar: {formatPrice(Number(siparis.toplam_tutar))}</p>

                            {siparis.kargo_firmasi && (
                              <div className="mt-2 pt-2 border-t border-gray-100">
                                <p className="font-medium text-gray-700">Kargo Bilgileri:</p>
                                <p>Firma: {kargoFirmalari.find(k => k.value === siparis.kargo_firmasi)?.label}</p>
                                <div className="flex items-center gap-2">
                                  <p>Takip No: {siparis.kargo_takip_no}</p>
                                  <button
                                    onClick={() => copyToClipboard(siparis.kargo_takip_no || '', siparis.id)}
                                    className="text-brand hover:text-emerald-800"
                                  >
                                    {copiedId === siparis.id ? (
                                      <Check className="w-4 h-4" />
                                    ) : (
                                      <Copy className="w-4 h-4" />
                                    )}
                                  </button>
                                </div>
                                {siparis.tahmini_teslimat_tarihi && (
                                  <p>Tahmini Teslimat: {new Date(siparis.tahmini_teslimat_tarihi).toLocaleDateString('tr-TR')}</p>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {['beklemede', 'hazirlaniyor'].includes(siparis.siparis_durumu) && <button
                          onClick={() => openKargoModal(siparis)}
                          className="w-full sm:w-auto sm:ml-4 min-h-10 px-4 py-2 bg-brand text-white rounded-lg hover:bg-emerald-800 transition flex items-center justify-center gap-2"
                        >
                          <Truck className="w-4 h-4" />
                          {siparis.kargo_firmasi ? 'Güncelle' : 'Kargo Bilgisi Gir'}
                        </button>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Kargo Bilgisi Modal */}
      {kargoModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-start sm:items-center justify-center z-50 p-0 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-none sm:rounded-lg shadow-xl max-w-md w-full min-h-screen sm:min-h-0 max-h-none sm:max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 p-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-800">
                Kargo Bilgisi Gir
              </h3>
              <button
                onClick={closeKargoModal}
                className="min-h-10 min-w-10 text-gray-500 hover:text-gray-700"
                aria-label="Kargo bilgisini kapat"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-4">
              <div className="bg-gray-50 p-3 rounded-lg">
                <p className="text-sm text-gray-600">Sipariş No:</p>
                <p className="font-semibold text-gray-800">{kargoModal.siparis_no}</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Kargo Firması *
                </label>
                <select
                  value={formData.kargo_firmasi}
                  onChange={(e) => setFormData({ ...formData, kargo_firmasi: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-700 focus:border-transparent"
                  required
                >
                  <option value="">Seçiniz...</option>
                  {kargoFirmalari.map(firma => (
                    <option key={firma.value} value={firma.value}>
                      {firma.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Takip Numarası *
                </label>
                <input
                  type="text"
                  value={formData.kargo_takip_no}
                  onChange={(e) => setFormData({ ...formData, kargo_takip_no: e.target.value })}
                  placeholder="Kargo takip numarasını girin"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-700 focus:border-transparent"
                  minLength={5}
                  required
                />
                <p className="text-xs text-gray-500 mt-1">
                  En az 5 karakter
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Tahmini Teslimat Tarihi
                </label>
                <input
                  type="date"
                  value={formData.tahmini_teslimat_tarihi}
                  onChange={(e) => setFormData({ ...formData, tahmini_teslimat_tarihi: e.target.value })}
                  min={new Date().toISOString().split('T')[0]}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-700 focus:border-transparent"
                />
              </div>

              <div className="pt-4 flex flex-col-reverse sm:flex-row gap-3">
                <button
                  onClick={closeKargoModal}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
                  disabled={saving}
                >
                  İptal
                </button>
                <button
                  onClick={handleKargoKaydet}
                  disabled={saving}
                  className="flex-1 px-4 py-2 bg-brand text-white rounded-lg hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {saving ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Kaydediliyor...
                    </>
                  ) : (
                    'Kaydet ve Email Gönder'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
