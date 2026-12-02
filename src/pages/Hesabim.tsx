import { ArtDecoration } from '../components/ArtDecoration'
import { paymentStatusLabel } from '../lib/payment-methods'
import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { customerDisplayName, namePart } from '../lib/customer-name'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { User as UserIcon, Truck, Copy, Check, ExternalLink, Pencil, X, Clock3, LayoutDashboard, LogOut } from 'lucide-react'
import toast from 'react-hot-toast'
import { loadCustomerOrders } from '../lib/account-orders'
import { formatPrice } from '../lib/currency'
import { SiteImage } from '../components/SiteImage'
import OrderDocument from '../components/OrderDocument'
import OrderReturn from '../components/OrderReturn'

export default function Hesabim() {
  const { user, musteriData, loading: authLoading, updateUser, isAdmin, signOut } = useAuth()
  const navigate = useNavigate()
  const [siparisler, setSiparisler] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const [isEditing, setIsEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formData, setFormData] = useState({
    ad: '',
    soyad: '',
    telefon: '',
    adres: ''
  })

  const kargoFirmalari: { [key: string]: { label: string; url: string } } = {
    'aras': {
      label: 'Aras Kargo',
      url: 'https://kargotakip.araskargo.com.tr/mainpage.aspx?code='
    },
    'yurtici': {
      label: 'Yurtiçi Kargo',
      url: 'https://www.yurticikargo.com/tr/online-servisler/gonderi-sorgula?code='
    },
    'ptt': {
      label: 'PTT Kargo',
      url: 'https://gonderitakip.ptt.gov.tr/Track/Verify?q='
    },
    'ups': {
      label: 'UPS',
      url: 'https://www.ups.com/track?loc=tr_TR&tracknum='
    },
    'dhl': {
      label: 'DHL',
      url: 'https://www.dhl.com/tr-tr/home/tracking.html?tracking-id='
    },
    'mng': {
      label: 'MNG Kargo',
      url: 'https://www.mngkargo.com.tr/track/'
    },
    'kargo_turkiye': {
      label: 'Kargo Türkiye',
      url: 'https://www.kargoturkiye.net/kargo-sorgulama/'
    },
    'hepsijet': {
      label: 'HepsiJet',
      url: 'https://hepsijet.com/kargo-takip?code='
    },
    'surat': {
      label: 'Sürat Kargo',
      url: 'https://suratkargo.com.tr/KargoTakip/?kargotakipno='
    }
  }

  const kargoDurumBadge = (durum: string) => {
    const badges: { [key: string]: { text: string; className: string } } = {
      'hazirlaniyor': { text: 'Hazırlanıyor', className: 'bg-yellow-100 text-yellow-800' },
      'kargoda': { text: 'Kargoya Verildi', className: 'bg-blue-100 text-blue-800' },
      'teslim_edildi': { text: 'Teslim Edildi', className: 'bg-green-100 text-green-800' }
    }
    const badge = badges[durum] || badges['hazirlaniyor']
    return (
      <span className={`inline-block px-3 py-1 rounded-full text-sm font-medium ${badge.className}`}>
        {badge.text}
      </span>
    )
  }

  const loadSiparisler = useCallback(async () => {
    if (!musteriData?.id) {
      console.log('Müşteri ID bulunamadı:', musteriData)
      return
    }

    setLoading(true)

    try {
      setSiparisler(await loadCustomerOrders(supabase, musteriData.id))
    } catch (error) {
      console.error('Siparişler yüklenirken hata:', error)
      toast.error('Siparişler yüklenemedi')
    } finally {
      setLoading(false)
    }
  }, [musteriData])

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/giris')
    } else if (user && musteriData) {
      loadSiparisler()
    }
  }, [user, authLoading, musteriData, navigate, loadSiparisler])

  async function copyToClipboard(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      toast.success('Takip numarası kopyalandı')
      setTimeout(() => setCopiedId(null), 2000)
    } catch (error) {
      toast.error('Kopyalanamadı')
    }
  }

  if (authLoading || loading) {
    return (
      <div className="container mx-auto px-4 py-12 text-center">
        <div className="inline-block w-8 h-8 border-4 border-orange-600 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="support-account container mx-auto min-w-0 px-4 py-8">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-3xl font-bold text-gray-900">Hesabım</h1>
        <div className="flex flex-col gap-2 sm:flex-row">
          {isAdmin && (
            <Link to="/admin" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 transition hover:bg-amber-100">
              <LayoutDashboard className="h-4 w-4" />
              Yönetim Paneli
            </Link>
          )}
          <button
            type="button"
            onClick={async () => {
              await signOut()
              navigate('/')
            }}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-800 transition hover:bg-zinc-50"
          >
            <LogOut className="h-4 w-4" />
            Çıkış Yap
          </button>
        </div>
      </div>

      {musteriData?.aktif_durum === false && (
        <div className="mb-6 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-amber-900">
          <Clock3 className="mt-0.5 h-5 w-5 shrink-0" />
          <div><p className="font-semibold">Başvurunuz onay bekliyor</p><p className="mt-1 text-sm">Yönetici müşteri türünüzü belirleyip hesabınızı onayladığında sipariş verebilirsiniz.</p></div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Profil Bilgileri */}
        <div className="min-w-0 lg:col-span-1">
          <div className="support-account-panel rounded-lg">
            <div className="support-profile-heading flex justify-between items-start mb-6">
              <div className="support-profile-person flex items-center">
                <div className="w-16 h-16 bg-brand rounded-full flex items-center justify-center">
                  <UserIcon className="w-8 h-8 text-white" />
                </div>
                {!isEditing && (
                  <div>
                    <h2 className="text-xl font-bold text-gray-900">
                      {musteriData?.ad_soyad || customerDisplayName(musteriData) || 'Ad soyad girilmemiş'}
                    </h2>
                    <p className="break-all text-gray-600">{user?.email}</p>
                  </div>
                )}
              </div>
              {!isEditing ? (
                  <button
                  type="button"
                  onClick={() => {
                    setFormData({
                      ad: namePart(musteriData?.ad),
                      soyad: namePart(musteriData?.soyad),
                      telefon: musteriData?.telefon || '',
                      adres: musteriData?.adres || ''
                    })
                    setIsEditing(true)
                  }}
                  aria-label="Profili düzenle"
                  className="inline-flex min-h-11 min-w-11 items-center justify-center text-gray-400 hover:text-orange-600 transition"
                  title="Profili Düzenle"
                >
                  <Pencil className="w-5 h-5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  aria-label="Profil düzenlemeyi iptal et"
                  className="inline-flex min-h-11 min-w-11 items-center justify-center text-gray-400 hover:text-red-600 transition"
                  title="İptal"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>

            {isEditing ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="profil-ad" className="block text-sm font-medium text-gray-700 mb-1">Ad</label>
                    <input
                      id="profil-ad"
                      type="text"
                      value={formData.ad}
                      onChange={(e) => setFormData({ ...formData, ad: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-700 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label htmlFor="profil-soyad" className="block text-sm font-medium text-gray-700 mb-1">Soyad</label>
                    <input
                      id="profil-soyad"
                      type="text"
                      value={formData.soyad}
                      onChange={(e) => setFormData({ ...formData, soyad: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-700 focus:border-transparent"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="profil-telefon" className="block text-sm font-medium text-gray-700 mb-1">Telefon</label>
                  <input
                    id="profil-telefon"
                    type="tel"
                    value={formData.telefon}
                    onChange={(e) => setFormData({ ...formData, telefon: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-700 focus:border-transparent"
                  />
                </div>

                <div>
                  <label htmlFor="profil-adres" className="block text-sm font-medium text-gray-700 mb-1">Adres</label>
                  <textarea
                    id="profil-adres"
                    rows={3}
                    value={formData.adres}
                    onChange={(e) => setFormData({ ...formData, adres: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-700 focus:border-transparent resize-none"
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    onClick={async () => {
                      if (!formData.ad || !formData.soyad) {
                        toast.error('Ad ve soyad zorunludur')
                        return
                      }

                      setSaving(true)
                      try {
                        await updateUser(formData)
                        setIsEditing(false)
                        toast.success('Profil güncellendi')
                      } catch (error) {
                        console.error(error)
                        toast.error('Güncelleme başarısız oldu')
                      } finally {
                        setSaving(false)
                      }
                    }}
                    disabled={saving}
                    className="bg-brand text-white px-4 py-2 rounded-lg hover:bg-emerald-800 transition disabled:opacity-50 flex items-center gap-2"
                  >
                    {saving ? (
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Check className="w-4 h-4" />
                    )}
                    Kaydet
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="text-sm text-gray-600">Müşteri Tipi</label>
                  <p className="font-medium">
                    {musteriData?.musteri_tipi === 'bayi'
                      ? 'Bayi'
                      : musteriData?.musteri_tipi === 'xml_musteri'
                        ? 'XML Müşteri'
                        : 'Bireysel Müşteri'}
                  </p>
                </div>
                {musteriData?.telefon && (
                  <div>
                    <label className="text-sm text-gray-600">Telefon</label>
                    <p className="font-medium">{musteriData.telefon}</p>
                  </div>
                )}
                {musteriData?.adres && (
                  <div>
                    <label className="text-sm text-gray-600">Adres</label>
                    <p className="font-medium">{musteriData.adres}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Siparişler */}
        <div className="min-w-0 lg:col-span-2">
          <div className="support-account-panel rounded-lg">
            <div className="support-orders-heading"><div><h2>Siparişlerim</h2><p>Siparişlerinizi ve teslimat durumlarını buradan takip edebilirsiniz.</p></div><ArtDecoration kind="parcel" className="support-parcel" /></div>

            {siparisler.length === 0 ? (
              <p className="text-gray-500 text-center py-8">Henüz siparişiniz bulunmuyor</p>
            ) : (
              <div className="space-y-4">
                {siparisler.map((siparis) => (
                  <div key={siparis.id} className="support-order">
                    <div className="support-order-heading flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
                      <div>
                        <p className="break-all font-semibold text-gray-900">
                          Sipariş No: {siparis.siparis_no}
                        </p>
                        <p className="text-sm text-gray-600">
                          {new Date(siparis.olusturma_tarihi).toLocaleDateString('tr-TR')}
                        </p>
                      </div>
                      <div className="text-right">
                        {siparis.payment_method === 'havale' && siparis.odeme_durumu === 'bekliyor' ? <span className="text-sm text-amber-800">{siparis.siparis_durumu === 'iptal_edildi' ? 'İptal edildi' : 'Havale bekleniyor'}</span> : kargoDurumBadge(siparis.kargo_durumu || 'hazirlaniyor')}
                      </div>
                    </div>

                    {siparis.payment_method === 'havale' && <div className="mb-4 rounded-lg bg-amber-50 p-3 text-sm">
                      <p>{siparis.siparis_durumu === 'iptal_edildi' ? 'Sipariş iptal edildi' : paymentStatusLabel(siparis.payment_method, siparis.odeme_durumu)}</p>
                      {siparis.siparis_durumu !== 'iptal_edildi' && siparis.odeme_durumu === 'bekliyor' && <Link className="mt-2 inline-flex min-h-10 items-center font-bold text-brand underline" to={`/odeme-basarili?order_id=${encodeURIComponent(siparis.id)}`}>Havale bilgilerini görüntüle</Link>}
                    </div>}
                    {/* Kargo Bilgileri */}
                    {siparis.kargo_firmasi && siparis.kargo_takip_no && (
                      <div className="mb-4 p-3 bg-blue-50 rounded-lg border border-blue-100">
                        <div className="flex items-center gap-2 mb-2">
                          <Truck className="w-5 h-5 text-blue-600" />
                          <span className="font-semibold text-blue-900">Kargo Bilgileri</span>
                        </div>
                        <div className="space-y-2 text-sm">
                          <div className="support-shipping-row flex items-center justify-between">
                            <span className="text-gray-700">Kargo Firması:</span>
                            <span className="font-medium text-gray-900">
                              {kargoFirmalari[siparis.kargo_firmasi]?.label || siparis.kargo_firmasi}
                            </span>
                          </div>
                          <div className="support-shipping-row flex items-center justify-between">
                            <span className="text-gray-700">Takip No:</span>
                            <div className="support-tracking-number flex items-center gap-2">
                              <span className="font-medium text-gray-900 font-mono">
                                {siparis.kargo_takip_no}
                              </span>
                              <button
                                type="button"
                                onClick={() => copyToClipboard(siparis.kargo_takip_no, siparis.id)}
                                aria-label="Takip numarasını kopyala"
                                className="inline-flex min-h-11 min-w-11 items-center justify-center text-blue-600 hover:text-blue-700 transition"
                                title="Takip numarasını kopyala"
                              >
                                {copiedId === siparis.id ? (
                                  <Check className="w-4 h-4" />
                                ) : (
                                  <Copy className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                          </div>
                          {siparis.tahmini_teslimat_tarihi && (
                            <div className="support-shipping-row flex items-center justify-between">
                              <span className="text-gray-700">Tahmini Teslimat:</span>
                              <span className="font-medium text-gray-900">
                                {new Date(siparis.tahmini_teslimat_tarihi).toLocaleDateString('tr-TR')}
                              </span>
                            </div>
                          )}
                          {kargoFirmalari[siparis.kargo_firmasi] && (
                            <a
                              href={`${kargoFirmalari[siparis.kargo_firmasi].url}${siparis.kargo_takip_no}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-2 mt-2 px-3 py-1.5 bg-brand text-white text-sm rounded-lg hover:bg-emerald-800 transition"
                            >
                              <ExternalLink className="w-4 h-4" />
                              Kargonu Takip Et
                            </a>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="space-y-2 mb-4">
                      {siparis.siparis_urunleri?.map((item: any) => (
                        <div key={item.id} className="support-order-line flex items-center justify-between gap-3 text-sm">
                          {item.gorsel_url && <SiteImage src={item.gorsel_url} variant="thumb" alt="" className="support-order-photo" />}
                          <span className="min-w-0 break-words text-gray-700">
                            {item.urun_adi} ({item.birim_turu}) x {item.miktar}
                          </span>
                          <span className="shrink-0 font-medium">{formatPrice(item.toplam_fiyat == null ? null : Number(item.toplam_fiyat))}</span>
                        </div>
                      ))}
                    </div>

                    <div className="support-order-total pt-4 flex justify-between items-center">
                      <span className="font-semibold text-gray-900">Toplam</span>
                      <span className="text-xl font-bold text-orange-600">
                        {formatPrice(siparis.toplam_tutar == null ? null : Number(siparis.toplam_tutar))}
                      </span>
                    </div>
                    <div className="support-order-actions"><OrderDocument orderId={siparis.id} orderNumber={siparis.siparis_no} /><OrderReturn orderId={siparis.id}/></div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
