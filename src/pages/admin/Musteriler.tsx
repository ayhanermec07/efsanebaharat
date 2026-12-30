import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { CheckCircle2, Clock3, Eye, Edit, X } from 'lucide-react'
import toast from 'react-hot-toast'
import AdminSearchBar from '../../components/AdminSearchBar'
import { validateCustomerUpdate, type CustomerUpdateInput } from '../../lib/customer-management'
import AccessibleModal from '../../components/admin/AccessibleModal'

export default function Musteriler() {
  const [musteriler, setMusteriler] = useState<any[]>([])
  const [filteredMusteriler, setFilteredMusteriler] = useState<any[]>([])
  const [fiyatGruplari, setFiyatGruplari] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [detayModalOpen, setDetayModalOpen] = useState(false)
  const [duzenlemeModalOpen, setDuzenlemeModalOpen] = useState(false)
  const [secilenMusteri, setSecilenMusteri] = useState<any>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [formData, setFormData] = useState<CustomerUpdateInput>({
    fiyat_grubu_id: '',
    musteri_tipi: 'musteri',
    ozel_iskonto_orani: 0,
    aktif_durum: false
  })
  // XML müşterisi bu kümede değilse 2. listededir (toptan + %).
  const [birinciListe, setBirinciListe] = useState<Set<string>>(new Set())
  const [ikinciYuzde, setIkinciYuzde] = useState<number | null>(null)
  const [xmlListesi, setXmlListesi] = useState<'1' | '2'>('2')
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    loadData()
  }, [])

  async function loadData() {
    setLoading(true)

    // Müşterileri ve fiyat gruplarını çek
    const [{ data: musteriData }, { data: fiyatData }, { data: listeData }, { data: xmlAyar }] = await Promise.all([
      supabase.from('musteriler').select('*').order('created_at', { ascending: false }),
      supabase.from('fiyat_gruplari').select('*'),
      supabase.from('xml_birinci_liste_musterileri').select('musteri_id'),
      supabase.from('bayi_xml_settings').select('ikinci_xml_yuzde').limit(1).maybeSingle()
    ])

    setBirinciListe(new Set((listeData || []).map(row => row.musteri_id)))
    setIkinciYuzde(xmlAyar?.ikinci_xml_yuzde == null ? null : Number(xmlAyar.ikinci_xml_yuzde))

    if (musteriData && fiyatData) {
      // Müşterilere fiyat grubu bilgilerini ekle
      const musterilerWithFiyat = musteriData.map(musteri => ({
        ...musteri,
        fiyat_grubu: fiyatData.find(fg => fg.id === musteri.fiyat_grubu_id)
      }))

      setMusteriler(musterilerWithFiyat)
      setFilteredMusteriler(musterilerWithFiyat)
      setFiyatGruplari(fiyatData)
    }

    setLoading(false)
  }

  function handleSearch(query: string) {
    setSearchQuery(query)

    if (!query.trim()) {
      setFilteredMusteriler(musteriler)
      return
    }

    const lowerQuery = query.toLowerCase()
    const filtered = musteriler.filter(musteri => {
      const fullName = `${musteri.ad} ${musteri.soyad}`.toLowerCase()
      const telefon = (musteri.telefon || '').toLowerCase()
      const adres = (musteri.adres || '').toLowerCase()
      const email = (musteri.email || '').toLowerCase()
      const fiyatGrubu = (musteri.fiyat_grubu?.grup_adi || '').toLowerCase()
      const musteriTipi = (musteri.musteri_tipi || '').toLowerCase()

      return (
        fullName.includes(lowerQuery) ||
        telefon.includes(lowerQuery) ||
        email.includes(lowerQuery) ||
        adres.includes(lowerQuery) ||
        fiyatGrubu.includes(lowerQuery) ||
        musteriTipi.includes(lowerQuery)
      )
    })

    setFilteredMusteriler(filtered)
  }

  function handleClearSearch() {
    setSearchQuery('')
    setFilteredMusteriler(musteriler)
  }

  const suggestions = musteriler.map(m => `${m.ad} ${m.soyad}`)

  async function handleDuzenle(musteri: any) {
    setSecilenMusteri(musteri)
    setFormErrors({})
    setFormData({
      fiyat_grubu_id: musteri.fiyat_grubu_id || '',
      musteri_tipi: musteri.aktif_durum === false && ['bayi', 'xml_musteri'].includes(musteri.basvuru_tipi)
        ? musteri.basvuru_tipi : musteri.musteri_tipi || 'musteri',
      ozel_iskonto_orani: musteri.ozel_iskonto_orani || 0,
      aktif_durum: musteri.aktif_durum !== false
    })
    setXmlListesi(birinciListe.has(musteri.id) ? '1' : '2')
    setDuzenlemeModalOpen(true)
  }

  async function handleGuncelle(e: React.FormEvent) {
    e.preventDefault()
    if (saving || !secilenMusteri) return

    const result = validateCustomerUpdate(formData)
    setFormErrors(result.errors)
    if (!result.data) return

    setSaving(true)
    try {
      // Fiyat listesi onaydan önce yazılır; müşteri yanlış listeyle açılmaz.
      const birinci = xmlListesi === '1'
      if (result.data.musteri_tipi === 'xml_musteri' && birinci !== birinciListe.has(secilenMusteri.id)) {
        const liste = supabase.from('xml_birinci_liste_musterileri')
        const { error: listeError } = birinci
          ? await liste.insert({ musteri_id: secilenMusteri.id })
          : await liste.delete().eq('musteri_id', secilenMusteri.id)
        if (listeError) throw listeError
      }

      const { error } = await supabase
        .from('musteriler')
        .update(result.data)
        .eq('id', secilenMusteri.id)

      if (error) throw error

      toast.success('Müşteri bilgileri güncellendi!')
      const yeniOnaylandi = secilenMusteri.aktif_durum === false && result.data.aktif_durum
        && ['bayi', 'xml_musteri'].includes(result.data.musteri_tipi)
      if (yeniOnaylandi) {
        const { data, error: mailError } = await supabase.functions.invoke('musteri-onay-email', {
          body: { musteri_id: secilenMusteri.id }
        })
        if (mailError || data?.data?.action !== 'sent') {
          toast.error('Müşteri onaylandı ancak onay e-postası gönderilemedi.')
        } else {
          toast.success('Müşteriye onay e-postası gönderildi.')
        }
      }
      setDuzenlemeModalOpen(false)
      await loadData()
    } catch (error: any) {
      console.error('Güncelleme hatası:', error)
      toast.error('Hata: ' + (error.message || 'Bilinmeyen hata'))
    } finally {
      setSaving(false)
    }
  }

  function handleDetayGor(musteri: any) {
    setSecilenMusteri(musteri)
    setDetayModalOpen(true)
  }

  const pendingCount = musteriler.filter((musteri) => musteri.aktif_durum === false).length

  return (
    <div>
      <div className="mb-4 sm:mb-6 lg:mb-8">
        <div className="mb-4 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-gray-900">Müşteri Yönetimi</h1>
            <p className="mt-1 text-sm text-gray-600">Bayi ve XML başvurularını buradan inceleyip onaylayın; perakende kayıtları hemen aktiftir.</p>
          </div>
          {pendingCount > 0 && <div className="inline-flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900"><Clock3 className="h-4 w-4" /> {pendingCount} onay bekleyen başvuru</div>}
        </div>
        <AdminSearchBar
          placeholder="Müşteri adı, e-posta, telefon veya adres ile ara..."
          onSearch={handleSearch}
          onClear={handleClearSearch}
          suggestions={suggestions}
        />
      </div>

      {loading ? (
        <div className="text-center py-12">
          <div className="inline-block w-8 h-8 border-4 border-brand border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filteredMusteriler.length === 0 ? (
        <div className="bg-white rounded-lg shadow-sm p-12 text-center">
          <p className="text-gray-500">
            {searchQuery ? 'Arama sonucu bulunamadı' : 'Henüz müşteri bulunmuyor'}
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow-sm overflow-x-auto">
          <div className="px-4 sm:px-6 py-3 bg-gray-50 border-b">
            <p className="text-sm text-gray-600">
              {filteredMusteriler.length} müşteri gösteriliyor
            </p>
          </div>
          <table className="w-full min-w-[720px]">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Ad Soyad</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Telefon</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Müşteri Tipi</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Durum</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Fiyat Grubu</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredMusteriler.map((musteri) => (
                <tr key={musteri.id}>
                  <td className="px-6 py-4 text-sm font-medium text-gray-900">
                    {musteri.ad} {musteri.soyad}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600">{musteri.telefon || '-'}</td>
                  <td className="px-6 py-4 text-sm">
                    <span className={`px-2 py-1 rounded-full text-xs ${
                      musteri.musteri_tipi === 'bayi'
                        ? 'bg-blue-100 text-blue-800'
                        : musteri.musteri_tipi === 'xml_musteri'
                          ? 'bg-violet-100 text-violet-800'
                          : 'bg-gray-100 text-gray-800'
                    }`}>
                      {musteri.aktif_durum === false && musteri.basvuru_tipi && musteri.basvuru_tipi !== 'musteri'
                        ? `${musteri.basvuru_tipi === 'bayi' ? 'Bayi' : 'XML müşteri'} başvurusu`
                        : musteri.musteri_tipi === 'bayi'
                        ? 'Bayi'
                        : musteri.musteri_tipi === 'xml_musteri'
                          ? `XML Müşteri · ${birinciListe.has(musteri.id) ? '1' : '2'}. liste`
                          : 'Müşteri'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm">
                    {musteri.aktif_durum === false
                      ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-1 text-xs font-medium text-amber-800"><Clock3 className="h-3.5 w-3.5" /> Onay bekliyor</span>
                      : <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-1 text-xs font-medium text-emerald-800"><CheckCircle2 className="h-3.5 w-3.5" /> Aktif</span>}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600">
                    {musteri.fiyat_grubu?.grup_adi || 'Atanmamış'}
                  </td>
                  <td className="px-6 py-4 text-sm space-x-2">
                    <button
                      onClick={() => handleDetayGor(musteri)}
                      className="text-blue-600 hover:text-blue-700"
                    >
                      <Eye className="w-4 h-4 inline" /> Detay
                    </button>
                    <button
                      onClick={() => handleDuzenle(musteri)}
                      className="text-brand hover:text-emerald-800"
                    >
                      <Edit className="w-4 h-4 inline" /> Düzenle
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Detay Modal */}
      {detayModalOpen && secilenMusteri && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-start sm:items-center justify-center p-0 sm:p-4 z-50 overflow-y-auto">
          <div className="bg-white sm:rounded-lg w-full max-w-2xl min-h-screen sm:min-h-0 my-0 sm:my-8">
            <div className="p-4 sm:p-6 sm:max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold text-gray-900">Müşteri Detayı</h2>
                <button onClick={() => setDetayModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium text-gray-500">Ad</label>
                    <p className="text-gray-900">{secilenMusteri.ad}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">Soyad</label>
                    <p className="text-gray-900">{secilenMusteri.soyad}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">Telefon</label>
                    <p className="text-gray-900">{secilenMusteri.telefon || '-'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">E-posta</label>
                    <p className="break-all text-gray-900">{secilenMusteri.email || '-'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">Müşteri Tipi</label>
                    <p className="text-gray-900">
                      {secilenMusteri.musteri_tipi === 'bayi'
                        ? 'Bayi'
                        : secilenMusteri.musteri_tipi === 'xml_musteri'
                          ? 'XML Müşteri'
                          : 'Müşteri'}
                    </p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">Onay durumu</label>
                    <p className="text-gray-900">{secilenMusteri.aktif_durum === false ? 'Onay bekliyor' : 'Aktif'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">Başvuru türü</label>
                    <p className="text-gray-900">{secilenMusteri.basvuru_tipi === 'bayi' ? 'Bayi' : secilenMusteri.basvuru_tipi === 'xml_musteri' ? 'XML müşteri' : secilenMusteri.basvuru_tipi === 'musteri' ? 'Perakende' : 'Eski kayıt / belirtilmemiş'}</p>
                  </div>
                  <div className="col-span-2">
                    <label className="text-sm font-medium text-gray-500">Adres</label>
                    <p className="text-gray-900">{secilenMusteri.adres || '-'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">Fiyat Grubu</label>
                    <p className="text-gray-900">{secilenMusteri.fiyat_grubu?.grup_adi || 'Atanmamış'}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">İndirim Oranı</label>
                    <p className="text-gray-900">%{secilenMusteri.fiyat_grubu?.indirim_orani || 0}</p>
                  </div>
                </div>
              </div>

              <div className="mt-6">
                <button
                  onClick={() => setDetayModalOpen(false)}
                  className="w-full bg-gray-200 text-gray-700 py-2 rounded-lg hover:bg-gray-300 transition"
                >
                  Kapat
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Düzenleme Modal */}
      {secilenMusteri && <AccessibleModal open={duzenlemeModalOpen} onClose={() => { if (!saving) setDuzenlemeModalOpen(false) }} title={`Müşteri Düzenle: ${secilenMusteri.ad} ${secilenMusteri.soyad}`} className="max-w-lg">

              <form onSubmit={handleGuncelle} className="space-y-4">
                <div className={`rounded-lg border p-4 ${formData.aktif_durum ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
                  <div className="flex items-start gap-3">
                    {formData.aktif_durum ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" /> : <Clock3 className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />}
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-gray-900">{formData.aktif_durum ? 'Başvuru onaylandı' : 'Başvuru onay bekliyor'}</p>
                      <p className="mt-1 text-sm text-gray-700">Onay verirken aşağıdan müşteri türünü ve fiyat grubunu seçin.</p>
                    </div>
                    <button type="button" onClick={() => setFormData({ ...formData, aktif_durum: !formData.aktif_durum })} disabled={saving} className="shrink-0 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-gray-800 shadow-sm ring-1 ring-black/5 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50">
                      {formData.aktif_durum ? 'Onayı geri al' : 'Onayla'}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Müşteri Tipi</label>
                  <select
                    value={formData.musteri_tipi}
                    onChange={(e) => {
                      setFormData({ ...formData, musteri_tipi: e.target.value })
                      setFormErrors((errors) => ({ ...errors, musteri_tipi: '' }))
                    }}
                    disabled={saving}
                    className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-700"
                  >
                    <option value="musteri">Müşteri</option>
                    <option value="bayi">Toptan Müşteri</option>
                    <option value="xml_musteri">XML Müşteri</option>
                  </select>
                </div>

                {formData.musteri_tipi === 'xml_musteri' && (
                  <div>
                    <label htmlFor="xml-fiyat-listesi" className="block text-sm font-medium text-gray-700 mb-2">XML Fiyat Listesi</label>
                    <select
                      id="xml-fiyat-listesi"
                      value={xmlListesi}
                      onChange={(e) => setXmlListesi(e.target.value === '1' ? '1' : '2')}
                      disabled={saving}
                      className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-700"
                    >
                      <option value="1">1. liste: toptan fiyat</option>
                      <option value="2">2. liste: toptan + %{ikinciYuzde ?? '…'}</option>
                    </select>
                    {xmlListesi === '2' && ikinciYuzde === null
                      ? <p role="alert" className="mt-1 text-xs text-amber-700">2. listenin yüzdesi girilmemiş. XML Yönetim sayfasında yüzde kaydedilene kadar bu müşteri fiyat göremez.</p>
                      : <p className="mt-1 text-xs text-gray-500">Müşterinin sitede gördüğü ve sipariş verdiği fiyat</p>}
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">İskonto Grubu</label>
                  <select
                    value={formData.fiyat_grubu_id}
                    onChange={(e) => {
                      setFormData({ ...formData, fiyat_grubu_id: e.target.value })
                      setFormErrors((errors) => ({ ...errors, fiyat_grubu_id: '' }))
                    }}
                    disabled={saving}
                    aria-invalid={Boolean(formErrors.fiyat_grubu_id)}
                    aria-describedby={formErrors.fiyat_grubu_id ? 'fiyat-grubu-hatasi' : undefined}
                    className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-700 ${formErrors.fiyat_grubu_id ? 'border-red-500' : ''}`}
                  >
                    <option value="">Atanmamış</option>
                    {fiyatGruplari.map(fg => (
                      <option key={fg.id} value={fg.id}>
                        {fg.grup_adi} (İndirim: %{fg.indirim_orani})
                      </option>
                    ))}
                  </select>
                  {formErrors.fiyat_grubu_id ? <p id="fiyat-grubu-hatasi" className="mt-1 text-xs text-brand-secondary">{formErrors.fiyat_grubu_id}</p> : <p className="text-xs text-gray-500 mt-1">Müşterinin iskonto grubu (atanmamış bırakılabilir)</p>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Kişiye Özel Ek İskonto (%)
                  </label>
                  <input
                    type="number"
                    value={formData.ozel_iskonto_orani}
                    onChange={(e) => {
                      setFormData({ ...formData, ozel_iskonto_orani: e.target.value })
                      setFormErrors((errors) => ({ ...errors, ozel_iskonto_orani: '' }))
                    }}
                    min="0"
                    max="100"
                    step="0.01"
                    disabled={saving}
                    aria-invalid={Boolean(formErrors.ozel_iskonto_orani)}
                    aria-describedby={formErrors.ozel_iskonto_orani ? 'ozel-iskonto-hatasi' : undefined}
                    className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-700 ${formErrors.ozel_iskonto_orani ? 'border-red-500' : ''}`}
                  />
                  {formErrors.ozel_iskonto_orani ? <p id="ozel-iskonto-hatasi" className="mt-1 text-xs text-brand-secondary">{formErrors.ozel_iskonto_orani}</p> : <p className="text-xs text-gray-500 mt-1">
                    Grup iskontosuna ek olarak uygulanır (0 = ek iskonto yok)
                  </p>}
                </div>

                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <p className="text-sm text-blue-800 font-medium mb-2">Kademeli İskonto Hesaplama:</p>
                  <div className="text-xs text-blue-700 space-y-1">
                    {(() => {
                      const grupIskonto = fiyatGruplari.find(fg => fg.id === formData.fiyat_grubu_id)?.indirim_orani || 0
                      const ozelIskonto = Number(formData.ozel_iskonto_orani) || 0

                      // Örnek hesaplama: 100 TL üzerinden
                      const ornekFiyat = 100
                      let mevcutFiyat = ornekFiyat

                      // 1. Grup iskontosunu uygula
                      const grupIndirim = (mevcutFiyat * grupIskonto) / 100
                      mevcutFiyat -= grupIndirim

                      // 2. Özel iskontonu uygula
                      const ozelIndirim = (mevcutFiyat * ozelIskonto) / 100
                      mevcutFiyat -= ozelIndirim

                      const toplamIndirim = ornekFiyat - mevcutFiyat
                      const toplamIskontoOrani = (toplamIndirim / ornekFiyat) * 100

                      return (
                        <>
                          <p>1. Grup İskontosu: %{grupIskonto} → {grupIndirim.toFixed(2)} TL indirim</p>
                          {ozelIskonto > 0 && (
                            <p>2. Özel İskonto: %{ozelIskonto} → {ozelIndirim.toFixed(2)} TL ek indirim</p>
                          )}
                          <p className="text-sm text-blue-900 font-bold mt-2 pt-2 border-t border-blue-300">
                            Toplam İskonto: %{toplamIskontoOrani.toFixed(2)} ({toplamIndirim.toFixed(2)} TL / 100 TL)
                          </p>
                          <p className="text-xs text-blue-600 mt-1">
                            Örnek: 100 TL → {mevcutFiyat.toFixed(2)} TL
                          </p>
                        </>
                      )
                    })()}
                  </div>
                </div>

                <div className="flex space-x-4 pt-4">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 bg-brand text-white py-2 rounded-lg hover:bg-emerald-800 transition disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving ? 'Kaydediliyor...' : formData.aktif_durum ? 'Kaydet ve Onayla' : 'Taslak Olarak Kaydet'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDuzenlemeModalOpen(false)}
                    disabled={saving}
                    className="flex-1 bg-gray-200 text-gray-700 py-2 rounded-lg hover:bg-gray-300 transition disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    İptal
                  </button>
                </div>
              </form>
      </AccessibleModal>}
    </div>
  )
}
