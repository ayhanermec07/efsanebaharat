import { SiteImage } from '../../components/SiteImage'
import MediaTransferStatus from '../../components/admin/MediaTransferStatus'
import XmlOrderOptionsPanel from '../../components/admin/XmlOrderOptionsPanel'
import SecondXmlFeedPanel from '../../components/admin/SecondXmlFeedPanel'
import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../../lib/supabase'
import { formatPrice } from '../../lib/currency'
import { FileCode, RefreshCw, Download, Copy, Check, Key, Eye, EyeOff, Package, CheckCircle, XCircle, AlertTriangle, Activity, UploadCloud, Power, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { generateXMLContent, downloadXML, generateSecureToken, copyToClipboard, XMLProduct } from '../../utils/xmlGenerator'
import { fetchInBatches } from '../../utils/supabaseBatch'
import { attachAdminPrices, loadAdminStockPrices } from '../../lib/stock-prices'

interface SelectedProduct {
    id: string
    urun_adi: string
    birim_adedi: number
    birim_turu: string
    fiyat: number
    stok_miktari: number
    stok_birimi: string
    kategori_adi: string
    marka_adi: string
    gorsel_url: string | null
}

interface XMLHealthStatus {
    isHealthy: boolean
    lastCheck: Date | null
    errors: XMLError[]
    warnings: string[]
}

interface XMLError {
    id: string
    message: string
    timestamp: Date
    type: 'error' | 'warning'
}

interface XMLImportRun {
    id: string
    correlation_id: string
    source_key: string
    status: 'staged' | 'applying' | 'completed' | 'completed_with_errors' | 'cancelled' | 'superseded'
    xml_sha256: string
    total_items: number
    plan_summary: { create?: number, update?: number, unchanged?: number, conflict?: number, invalid?: number }
    missing_result?: { status: 'none' | 'closed' | 'blocked' | 'skipped' | 'failed', count?: number, limit?: number, codes?: string[] } | null
    pending_count: number
    applied_count: number
    skipped_count: number
    failed_retryable_count: number
    failed_terminal_count: number
    checkpoint_seq: number
    remaining_count?: number
    created_at: string
    completed_at: string | null
    reused?: boolean
    busy?: boolean
}

interface XMLImportRunItem {
    seq: number
    product_code: string
    status: string
    planned_action: string | null
    reason_code: string | null
    changed_fields: string[]
}

const ACTIVE_RUN_STATUSES = ['staged', 'applying']
const APPLY_BATCH_SIZE = 100

const RUN_STATUS_LABELS: Record<XMLImportRun['status'], string> = {
    staged: 'Önizleme hazır',
    applying: 'Uygulanıyor',
    completed: 'Tamamlandı',
    completed_with_errors: 'Hatalarla tamamlandı',
    cancelled: 'İptal edildi',
    superseded: 'Yeni XML sürümüyle değiştirildi'
}

const REASON_LABELS: Record<string, string> = {
    UNIT_MISSING: 'Birim etiketi yok (Unit/UnitType/Birim)',
    UNIT_UNSUPPORTED: 'Desteklenmeyen birim; yalnız gr veya adet',
    CURRENCY_UNSUPPORTED: 'Desteklenmeyen para birimi',
    PRICE_MISSING: 'Fiyat boş',
    PRICE_ZERO: 'Fiyat sıfır',
    PRICE_NEGATIVE: 'Fiyat negatif',
    PRICE_FORMAT: 'Fiyat sayı değil',
    PRICE_LOCALE_MISMATCH: 'Fiyat biçimi sözleşmeye uymuyor (örn. 1234.56)',
    PRICE_PRECISION: 'Fiyatta 2 ondalıktan fazla hane',
    PRICE_OUT_OF_RANGE: 'Fiyat izin verilen aralık dışında',
    STOCK_MISSING: 'Stok boş',
    STOCK_NEGATIVE: 'Stok negatif',
    STOCK_FORMAT: 'Stok sayı değil',
    STOCK_LOCALE_MISMATCH: 'Stok biçimi sözleşmeye uymuyor (örn. 1234.5)',
    STOCK_FRACTION_ADET: 'Adet stok kesirli olamaz',
    STOCK_PRECISION: 'Stokta 3 ondalıktan fazla hane',
    STOCK_OUT_OF_RANGE: 'Stok izin verilen aralık dışında',
    TAX_INVALID: 'KDV oranı geçersiz',
    DESI_INVALID: 'Desi geçersiz',
    NAME_MISSING: 'Ürün adı boş',
    NAME_TOO_LONG: 'Ürün adı çok uzun',
    PRODUCT_CODE_MISSING: 'Ürün kodu yok',
    PRODUCT_CODE_TOO_LONG: 'Ürün kodu çok uzun',
    DUPLICATE_PRODUCT_CODE: 'XML içinde tekrarlanan ürün kodu',
    DUPLICATE_PRODUCT_ID: 'XML içinde tekrarlanan Product_id',
    IDENTITY_CONFLICT: 'Aynı Product_id başka ürün koduyla kayıtlı; otomatik birleştirilmez',
    CODE_REASSIGNED: 'Ürün kodu başka Product_id ile kayıtlı',
    UNIT_CHANGED: 'Kayıtlı XML stok birimi farklı; otomatik dönüştürülmez',
    STOCK_AMBIGUOUS: 'Birden fazla XML stok satırı var',
    PAYLOAD_INVALID: 'Satır verisi geçersiz',
    UNCHANGED: 'Değişiklik yok',
    RUN_CANCELLED: 'Run iptal edildi',
    RUN_SUPERSEDED: 'Yeni XML sürümü geldi'
}

function reasonLabel(code: string | null) {
    if (!code) return '-'
    if (REASON_LABELS[code]) return REASON_LABELS[code]
    if (code.endsWith('_DUPLICATE_TAG')) return 'Aynı alan birden fazla kez verilmiş'
    if (code.startsWith('DB_')) return 'Veritabanı hatası'
    return code
}

async function functionErrorMessage(error: any) {
    try {
        const body = await error?.context?.json?.()
        if (body?.error?.message) return String(body.error.message)
    } catch {
        // Yanıt gövdesi JSON değil.
    }
    return error?.message || 'XML içe aktarılırken hata oluştu'
}

interface XMLImportSource {
    id: string
    name: string
    url: string
    allowed_hosts: string[]
    update_interval_minutes: number
    is_active: boolean
    last_imported_at: string | null
}

export default function XMLYonetim() {
    const [loading, setLoading] = useState(true)
    const [generating, setGenerating] = useState(false)
    const [xmlSettings, setXmlSettings] = useState<any>(null)
    const [selectedProducts, setSelectedProducts] = useState<SelectedProduct[]>([])
    const [removingIds, setRemovingIds] = useState<string[]>([])
    const [showToken, setShowToken] = useState(false)
    const [copied, setCopied] = useState(false)
    const [lastGeneratedXML, setLastGeneratedXML] = useState<string | null>(null)
    const [healthStatus, setHealthStatus] = useState<XMLHealthStatus>({
        isHealthy: true,
        lastCheck: null,
        errors: [],
        warnings: []
    })
    const [checking, setChecking] = useState(false)
    const [importUrl, setImportUrl] = useState('https://panel.efsanebaharat.com/urunler.xml')
    const [importAllowedHosts, setImportAllowedHosts] = useState('panel.efsanebaharat.com')
    const [importSourceName, setImportSourceName] = useState('Varsayılan kaynak')
    const [updateIntervalMinutes, setUpdateIntervalMinutes] = useState(30)
    const [importSources, setImportSources] = useState<XMLImportSource[]>([])
    const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null)
    const [importing, setImporting] = useState(false)
    const [importRun, setImportRun] = useState<XMLImportRun | null>(null)
    const [runFailures, setRunFailures] = useState<XMLImportRunItem[]>([])
    const [runChanges, setRunChanges] = useState<XMLImportRunItem[]>([])
    const exportUrl = xmlSettings?.xml_token
        ? `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/bayi-xml-feed?token=${encodeURIComponent(xmlSettings.xml_token)}`
        : null
    // Bayilerin gördüğü gerçek XML'i çekip ürün sayısını seçili ürünlerle karşılaştırır.
    const [feedCheck, setFeedCheck] = useState<{ state: 'idle' | 'loading' | 'ok' | 'error'; count?: number; message?: string }>({ state: 'idle' })
    async function checkFeed() {
        if (!exportUrl) return
        setFeedCheck({ state: 'loading' })
        try {
            const response = await fetch(exportUrl, { cache: 'no-store' })
            const text = await response.text()
            if (!response.ok) throw new Error(text.slice(0, 80) || `HTTP ${response.status}`)
            const xml = new DOMParser().parseFromString(text, 'application/xml')
            if (xml.getElementsByTagName('parsererror').length) throw new Error('XML okunamadı')
            setFeedCheck({ state: 'ok', count: xml.getElementsByTagName('Product').length })
        } catch (error) {
            setFeedCheck({ state: 'error', message: error instanceof Error ? error.message : 'XML alınamadı' })
        }
    }

    // Yalnız XML işareti kalkar; ürün sitede satışta kalır.
    async function handleRemoveFromXml(product: SelectedProduct) {
        if (!confirm(`"${product.urun_adi}" bayi XML'inden kaldırılsın mı? Ürün sitede satışta kalır.`)) return

        setRemovingIds(ids => [...ids, product.id])
        const { data, error } = await supabase
            .from('urun_stoklari')
            .update({ xml_export: false })
            .eq('id', product.id)
            .select('id')

        if (error || !data?.length) {
            console.error('XML listesinden kaldırma hatası:', error)
            toast.error('Ürün listeden kaldırılamadı')
        } else {
            setSelectedProducts(products => products.filter(item => item.id !== product.id))
            setFeedCheck({ state: 'idle' })
            toast.success(`${product.urun_adi} XML listesinden kaldırıldı`)
        }
        setRemovingIds(ids => ids.filter(id => id !== product.id))
    }

    const loadData = useCallback(async () => {
        setLoading(true)

        try {
            const { data: settings } = await supabase
                .from('bayi_xml_settings')
                .select('*')
                .limit(1)
                .maybeSingle()

            setXmlSettings(settings)
            if (settings?.import_url) {
                setImportUrl(settings.import_url)
            }
            if (Array.isArray(settings?.import_allowed_hosts)) {
                setImportAllowedHosts(settings.import_allowed_hosts.join(', '))
            }

            const { data: sources, error: sourcesError } = await supabase
                .from('xml_import_sources')
                .select('*')
                .order('created_at', { ascending: true })

            if (!sourcesError && sources) {
                setImportSources(sources)
                const currentSource = sources.find(source => source.id === selectedSourceId) || sources.find(source => source.is_active) || sources[0]
                if (currentSource) {
                    setSelectedSourceId(currentSource.id)
                    setImportSourceName(currentSource.name)
                    setImportUrl(currentSource.url)
                    setImportAllowedHosts(currentSource.allowed_hosts?.join(', ') || '')
                    setUpdateIntervalMinutes(currentSource.update_interval_minutes || 30)
                }
            } else if (settings) {
                setUpdateIntervalMinutes(settings.update_interval_minutes || 30)
            }

            const { data: stokSatirlari } = await supabase
                .from('urun_stoklari')
                .select('id, urun_id, birim_adedi, birim_turu, stok_miktari, stok_birimi')
                .eq('xml_export', true)
                .eq('aktif_durum', true)
            // Ham toptan fiyat yalnız yönetici RPC'sinden okunur.
            const stoklar = stokSatirlari && stokSatirlari.length > 0
                ? attachAdminPrices(stokSatirlari, await loadAdminStockPrices(supabase, [...new Set(stokSatirlari.map(s => s.urun_id))]))
                : []

            if (stoklar && stoklar.length > 0) {
                const urunIds = [...new Set(stoklar.map(s => s.urun_id))]

                const [{ data: urunler }, { data: kategoriler }, { data: markalar }, { data: gorseller }] = await Promise.all([
                    fetchInBatches(urunIds, ids =>
                        supabase.from('urunler').select('id, urun_adi, kategori_id, marka_id').in('id', ids)
                    ),
                    supabase.from('kategoriler').select('id, kategori_adi'),
                    supabase.from('markalar').select('id, marka_adi'),
                    fetchInBatches(urunIds, ids =>
                        supabase.from('urun_gorselleri').select('urun_id, gorsel_url, sira_no').in('urun_id', ids).order('sira_no', { ascending: true })
                    )
                ])

                const products: SelectedProduct[] = stoklar.map(stok => {
                    const urun = urunler?.find(u => u.id === stok.urun_id)
                    const kategori = kategoriler?.find(k => k.id === urun?.kategori_id)
                    const marka = markalar?.find(m => m.id === urun?.marka_id)
                    const gorsel = gorseller?.find(g => g.urun_id === stok.urun_id)

                    return {
                        id: stok.id,
                        urun_adi: urun?.urun_adi || 'Bilinmeyen Ürün',
                        birim_adedi: stok.birim_adedi,
                        birim_turu: stok.birim_turu,
                        fiyat: stok.fiyat,
                        stok_miktari: stok.stok_miktari,
                        stok_birimi: stok.stok_birimi,
                        kategori_adi: kategori?.kategori_adi || '',
                        marka_adi: marka?.marka_adi || '',
                        gorsel_url: gorsel?.gorsel_url || null
                    }
                })

                setSelectedProducts(products)
            } else {
                setSelectedProducts([])
            }
        } catch (error: any) {
            console.error('Veri yükleme hatası:', error)
            toast.error('Veriler yüklenirken hata oluştu')
            addError('Veri yükleme hatası: ' + (error.message || 'Bilinmeyen hata'), 'error')
        }

        setLoading(false)
    }, [selectedSourceId])

    useEffect(() => {
        loadData()
    }, [loadData])

    const loadRunItems = useCallback(async (runId: string) => {
        const [{ data: failures }, { data: changes }] = await Promise.all([
            supabase
                .from('xml_import_run_items')
                .select('seq, product_code, status, planned_action, reason_code, changed_fields')
                .eq('run_id', runId)
                .in('status', ['failed_terminal', 'failed_retryable'])
                .order('seq', { ascending: true })
                .limit(50),
            supabase
                .from('xml_import_run_items')
                .select('seq, product_code, status, planned_action, reason_code, changed_fields')
                .eq('run_id', runId)
                .in('planned_action', ['create', 'update'])
                .order('seq', { ascending: true })
                .limit(20)
        ])
        setRunFailures(failures || [])
        setRunChanges(changes || [])
    }, [])

    const loadLatestRun = useCallback(async (sourceId: string | null) => {
        const { data, error } = await supabase
            .from('xml_import_runs')
            .select('*')
            .eq('source_key', sourceId ? `source:${sourceId}` : 'default')
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()

        if (error) {
            console.warn('XML import run okunamadı:', error.message)
            return
        }
        setImportRun(data)
        if (data) {
            await loadRunItems(data.id)
        } else {
            setRunFailures([])
            setRunChanges([])
        }
    }, [loadRunItems])

    useEffect(() => {
        loadLatestRun(selectedSourceId)
    }, [loadLatestRun, selectedSourceId])

    function addError(message: string, type: 'error' | 'warning') {
        const newError: XMLError = {
            id: Date.now().toString(),
            message,
            timestamp: new Date(),
            type
        }
        setHealthStatus(prev => ({
            ...prev,
            isHealthy: type === 'warning' ? prev.isHealthy : false,
            errors: [newError, ...prev.errors].slice(0, 10) // Son 10 hata
        }))
    }

    function clearErrors() {
        setHealthStatus(prev => ({
            ...prev,
            isHealthy: true,
            errors: []
        }))
        toast.success('Hata geçmişi temizlendi')
    }

    async function runHealthCheck() {
        setChecking(true)
        const warnings: string[] = []
        let hasErrors = false

        try {
            // 1. Veritabanı bağlantısı kontrolü
            const { error: dbError } = await supabase.from('bayi_xml_settings').select('id').limit(1)
            if (dbError) {
                addError('Veritabanı bağlantı hatası: ' + dbError.message, 'error')
                hasErrors = true
            }

            // 2. Token kontrolü
            if (!xmlSettings?.xml_token) {
                warnings.push('Erişim token\'ı henüz oluşturulmamış')
            }

            // 3. Ürün kontrolü
            if (selectedProducts.length === 0) {
                warnings.push('XML\'e dahil edilecek ürün seçilmemiş')
            }

            // 4. Stok kontrolü - 0 stoklu ürünler
            const outOfStock = selectedProducts.filter(p => p.stok_miktari <= 0)
            if (outOfStock.length > 0) {
                warnings.push(`${outOfStock.length} üründe stok yok`)
            }

            // 5. Fiyat kontrolü - 0 fiyatlı ürünler
            const zeroPriceProducts = selectedProducts.filter(p => p.fiyat <= 0)
            if (zeroPriceProducts.length > 0) {
                warnings.push(`${zeroPriceProducts.length} üründe fiyat 0 veya eksik`)
            }

            // 6. Görsel kontrolü
            const noImageProducts = selectedProducts.filter(p => !p.gorsel_url)
            if (noImageProducts.length > 0) {
                warnings.push(`${noImageProducts.length} üründe görsel yok`)
            }

            setHealthStatus(prev => ({
                ...prev,
                isHealthy: !hasErrors,
                lastCheck: new Date(),
                warnings
            }))

            if (!hasErrors && warnings.length === 0) {
                toast.success('Sistem sağlık kontrolü başarılı!')
            } else if (!hasErrors) {
                toast.success(`Kontrol tamamlandı. ${warnings.length} uyarı var.`)
            }

        } catch (error: any) {
            console.error('Sağlık kontrolü hatası:', error)
            addError('Sağlık kontrolü yapılamadı: ' + (error.message || 'Bilinmeyen hata'), 'error')
        }

        setChecking(false)
    }

    async function handleGenerateXML() {
        if (selectedProducts.length === 0) {
            toast.error('XML\'e gönderilecek ürün seçilmemiş!')
            return
        }

        setGenerating(true)

        try {
            // XML ürün listesi oluştur
            const xmlProducts: XMLProduct[] = selectedProducts.map(p => ({
                id: p.id,
                name: `${p.urun_adi} ${p.birim_adedi} ${p.birim_turu.toUpperCase()}`,
                price: p.fiyat,
                stock: p.stok_miktari,
                unit: p.stok_birimi.toUpperCase(),
                unitAmount: p.birim_adedi,
                image: p.gorsel_url || '',
                category: p.kategori_adi,
                brand: p.marka_adi
            }))

            const xmlContent = generateXMLContent(xmlProducts)
            setLastGeneratedXML(xmlContent)

            // Son güncelleme zamanını kaydet
            if (xmlSettings) {
                await supabase
                    .from('bayi_xml_settings')
                    .update({ last_updated_at: new Date().toISOString() })
                    .eq('id', xmlSettings.id)

                setXmlSettings({ ...xmlSettings, last_updated_at: new Date().toISOString() })
            }

            toast.success(`XML başarıyla oluşturuldu! (${xmlProducts.length} ürün)`)
        } catch (error: any) {
            console.error('XML oluşturma hatası:', error)
            toast.error('XML oluşturulurken hata oluştu')
        }

        setGenerating(false)
    }

    function handleDownloadXML() {
        if (!lastGeneratedXML) {
            toast.error('Önce XML oluşturun!')
            return
        }

        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
        downloadXML(lastGeneratedXML, `bayi-urunler-${timestamp}.xml`)
        toast.success('XML dosyası indirildi!')
    }

    function getFeedUrl() {
        return `${window.location.origin}/bayi.xml`
    }

    async function handleGenerateFeedXML() {
        if (selectedProducts.length === 0) {
            toast.error('XML\'e gönderilecek sorti seçilmemiş!')
            return
        }

        setGenerating(true)
        try {
            const response = await fetch(getFeedUrl())
            if (!response.ok) {
                throw new Error('XML feed oluşturulamadı')
            }

            const xmlContent = await response.text()
            setLastGeneratedXML(xmlContent)

            await supabase
                .from('bayi_xml_settings')
                .update({ last_updated_at: new Date().toISOString() })
                .eq('id', xmlSettings.id)

            setXmlSettings({ ...xmlSettings, last_updated_at: new Date().toISOString() })
            toast.success(`XML feed başarıyla hazırlandı! (${selectedProducts.length} sorti)`)
        } catch (error: any) {
            console.error('XML feed oluşturma hatası:', error)
            toast.error(error.message || 'XML feed oluşturulurken hata oluştu')
        } finally {
            setGenerating(false)
        }
    }

    function handleOpenFeedXML() {
        window.open(getFeedUrl(), '_blank', 'noopener,noreferrer')
    }

    async function handleCopyFeedUrl() {
        const success = await copyToClipboard(getFeedUrl())
        if (success) {
            toast.success('XML feed linki kopyalandı')
        }
    }

    async function handleSaveImportSettings() {
        const hosts = importAllowedHosts
            .split(',')
            .map(host => host.trim().toLowerCase())
            .filter(Boolean)

        if (!importUrl.trim()) {
            toast.error('XML kaynağı boş olamaz')
            return
        }

        if (hosts.length === 0) {
            toast.error('En az bir izinli host girin')
            return
        }

        const interval = Number(updateIntervalMinutes)
        if (!Number.isInteger(interval) || interval < 1 || interval > 10080) {
            toast.error('Güncelleme süresi 1 ile 10080 dakika arasında olmalı')
            return
        }

        try {
            const sourcePayload = {
                name: importSourceName.trim() || 'İsimsiz kaynak',
                url: importUrl.trim(),
                allowed_hosts: hosts,
                update_interval_minutes: interval,
                // Kaydetme otomatik güncelleme açık/kapalı durumunu değiştirmez; yeni kaynak açık başlar.
                is_active: importSources.find(source => source.id === selectedSourceId)?.is_active ?? true,
                updated_at: new Date().toISOString()
            }

            const { data: savedSource, error: sourceError } = selectedSourceId
                ? await supabase.from('xml_import_sources').update(sourcePayload).eq('id', selectedSourceId).select().maybeSingle()
                : await supabase.from('xml_import_sources').insert(sourcePayload).select().maybeSingle()

            if (sourceError) throw sourceError
            if (savedSource) {
                setSelectedSourceId(savedSource.id)
                setImportSources(current => {
                    const index = current.findIndex(source => source.id === savedSource.id)
                    return index === -1 ? [...current, savedSource] : current.map(source => source.id === savedSource.id ? savedSource : source)
                })
            }

            if (xmlSettings?.id) {
                const { data, error } = await supabase
                    .from('bayi_xml_settings')
                    .update({
                        import_url: importUrl.trim(),
                        import_allowed_hosts: hosts,
                        update_interval_minutes: interval,
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', xmlSettings.id)
                    .select()
                    .maybeSingle()

                if (error) throw error
                if (data) setXmlSettings(data)
            } else {
                const newToken = generateSecureToken()
                const { data, error } = await supabase
                    .from('bayi_xml_settings')
                    .insert({
                        xml_token: newToken,
                        import_url: importUrl.trim(),
                        import_allowed_hosts: hosts,
                        auto_update_enabled: false,
                        update_interval_minutes: interval
                    })
                    .select()
                    .maybeSingle()

                if (error) throw error
                if (data) setXmlSettings(data)
            }

            toast.success('XML kaynağı ve güncelleme ayarları kaydedildi')
        } catch (error: any) {
            console.error('XML ayarları kaydedilemedi:', error)
            toast.error(error.message || 'XML ayarları kaydedilemedi')
        }
    }

    async function handleToggleAutoUpdate() {
        const source = importSources.find(item => item.id === selectedSourceId)
        if (!source) return
        const next = !source.is_active
        const message = next
            ? `"${source.name}" kaynağı ${source.update_interval_minutes || 30} dakikada bir otomatik içe aktarılacak. Açılsın mı?`
            : `"${source.name}" kaynağının otomatik içe aktarması durdurulacak. Ürünler muhasebe API'si veya elle güncellenmeye devam eder. Kapatılsın mı?`
        if (!confirm(message)) return
        const { data, error } = await supabase
            .from('xml_import_sources')
            .update({ is_active: next, updated_at: new Date().toISOString() })
            .eq('id', source.id)
            .select()
            .maybeSingle()
        if (error || !data) {
            toast.error('Otomatik güncelleme durumu kaydedilemedi')
            return
        }
        setImportSources(current => current.map(item => item.id === data.id ? data : item))
        toast.success(next ? 'Otomatik XML güncellemesi açıldı' : 'Otomatik XML güncellemesi kapatıldı')
    }

    function handleSelectSource(sourceId: string) {
        const source = importSources.find(item => item.id === sourceId)
        if (!source) return

        setSelectedSourceId(source.id)
        setImportSourceName(source.name)
        setImportUrl(source.url)
        setImportAllowedHosts(source.allowed_hosts?.join(', ') || '')
        setUpdateIntervalMinutes(source.update_interval_minutes || 15)
    }

    function handleNewSource() {
        setSelectedSourceId(null)
        setImportSourceName('')
        setImportUrl('')
        setImportAllowedHosts('')
        setUpdateIntervalMinutes(30)
    }

    async function handleGenerateNewToken() {
        if (!confirm('1. XML linkinin adresi değişecek; eski adresi kullananlar XML alamayacak. 2. link değişmez. Devam edilsin mi?')) {
            return
        }

        try {
            const newToken = generateSecureToken()

            if (xmlSettings) {
                await supabase
                    .from('bayi_xml_settings')
                    .update({ xml_token: newToken, updated_at: new Date().toISOString() })
                    .eq('id', xmlSettings.id)

                setXmlSettings({ ...xmlSettings, xml_token: newToken })
                toast.success('Yeni token oluşturuldu!')
            } else {
                // İlk token
                const { data } = await supabase
                    .from('bayi_xml_settings')
                    .insert({
                        xml_token: newToken,
                        auto_update_enabled: false,
                        update_interval_minutes: 30,
                        import_url: importUrl.trim(),
                        import_allowed_hosts: importAllowedHosts.split(',').map(host => host.trim().toLowerCase()).filter(Boolean)
                    })
                    .select()
                    .maybeSingle()

                if (data) {
                    setXmlSettings(data)
                    toast.success('Token oluşturuldu!')
                }
            }
        } catch (error: any) {
            console.error('Token oluşturma hatası:', error)
            toast.error('Token oluşturulurken hata oluştu')
        }
    }

    async function handleCopyToken() {
        if (!xmlSettings?.xml_token) return

        const success = await copyToClipboard(xmlSettings.xml_token)
        if (success) {
            setCopied(true)
            toast.success('Token kopyalandı!')
            setTimeout(() => setCopied(false), 2000)
        }
    }

    async function invokeImport(body: Record<string, unknown>) {
        const { data, error } = await supabase.functions.invoke('xml-product-import', { body })
        if (error) throw new Error(await functionErrorMessage(error))
        return data?.run as XMLImportRun
    }

    // XML bir kez indirilir; snapshot ve dry-run farkı sunucuda run olarak saklanır.
    async function handlePreviewImport() {
        setImporting(true)
        try {
            const run = await invokeImport({ action: 'start', sourceId: selectedSourceId || undefined })
            setImportRun(run)
            await loadRunItems(run.id)
            const plan = run.plan_summary || {}
            toast.success(run.reused
                ? 'Aynı XML için açık run kullanılıyor'
                : `Önizleme hazır: ${plan.create || 0} yeni, ${plan.update || 0} güncelleme, ${(plan.invalid || 0) + (plan.conflict || 0)} hatalı`)
        } catch (error: any) {
            console.error('XML önizleme hatası:', error)
            toast.error(error.message)
            addError('XML önizleme hatası: ' + error.message, 'error')
        }
        setImporting(false)
    }

    // Batch'ler run kimliği ve sunucu checkpoint'i ile ilerler; XML tekrar indirilmez.
    async function handleApplyImport() {
        if (!importRun || !ACTIVE_RUN_STATUSES.includes(importRun.status)) {
            toast.error('Önce önizleme oluşturun')
            return
        }

        setImporting(true)
        let run = importRun
        let stalled = 0
        try {
            while (ACTIVE_RUN_STATUSES.includes(run.status)) {
                const previousRemaining = run.remaining_count ?? run.pending_count + run.failed_retryable_count
                const next = await invokeImport({ action: 'apply', runId: run.id, limit: APPLY_BATCH_SIZE })
                if (next.busy) {
                    toast.error('Bu run için başka bir batch çalışıyor; biraz sonra devam edin')
                    break
                }
                run = next
                setImportRun(run)
                const remaining = run.remaining_count ?? run.pending_count + run.failed_retryable_count
                stalled = remaining >= previousRemaining ? stalled + 1 : 0
                if (stalled >= 3) {
                    toast.error('Kalan satırlar ilerlemiyor; hata nedenlerini kontrol edin')
                    break
                }
            }
            await loadRunItems(run.id)
            if (run.status === 'completed') {
                toast.success(`XML içe aktarıldı: ${run.applied_count} değişiklik, ${run.skipped_count} değişmeyen`)
            } else if (run.status === 'completed_with_errors') {
                toast.error(`XML hatalarla tamamlandı: ${run.failed_terminal_count} satır uygulanmadı`)
            }
            await loadData()
        } catch (error: any) {
            console.error('XML içe aktarma hatası:', error)
            toast.error(error.message)
            addError('XML içe aktarma hatası: ' + error.message, 'error')
            await loadLatestRun(selectedSourceId)
        }
        setImporting(false)
    }

    async function handleCancelImport() {
        if (!importRun || !ACTIVE_RUN_STATUSES.includes(importRun.status)) return
        if (!confirm('Açık XML import run iptal edilsin mi? Uygulanmış satırlar geri alınmaz.')) return

        setImporting(true)
        try {
            const run = await invokeImport({ action: 'cancel', runId: importRun.id })
            setImportRun(run)
            await loadRunItems(run.id)
            toast.success('XML import run iptal edildi')
        } catch (error: any) {
            toast.error(error.message)
        }
        setImporting(false)
    }

    const selectedSource = importSources.find(source => source.id === selectedSourceId)
    const unsavedSourceChanges = selectedSource ? selectedSource.url !== importUrl.trim() : false
    const runActive = importRun ? ACTIVE_RUN_STATUSES.includes(importRun.status) : false
    const runRemaining = importRun ? (importRun.remaining_count ?? importRun.pending_count + importRun.failed_retryable_count) : 0
    const runProcessed = importRun ? importRun.total_items - runRemaining : 0
    const runPercent = importRun && importRun.total_items > 0 ? Math.round((runProcessed / importRun.total_items) * 100) : 0

    if (loading) {
        return (
            <div className="flex items-center justify-center py-12">
                <div className="w-8 h-8 border-4 border-orange-600 border-t-transparent rounded-full animate-spin" />
            </div>
        )
    }

    return (
        <div className="max-w-6xl">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 flex-wrap items-center gap-3">
                    <FileCode className="w-8 h-8 text-orange-600" />
                    <h1 className="text-3xl font-bold text-gray-900">Bayi XML Yönetimi</h1>
                    <MediaTransferStatus />
                </div>
                <button
                    onClick={loadData}
                    className="flex items-center gap-2 px-4 py-2 text-gray-600 hover:text-gray-800 transition"
                >
                    <RefreshCw className="w-4 h-4" />
                    Yenile
                </button>
            </div>

            <XmlOrderOptionsPanel />

            {/* XML İçe Aktarma */}
            <div className="bg-white rounded-lg shadow-sm p-4 sm:p-6 mb-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div>
                        <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                            <UploadCloud className="w-5 h-5 text-orange-600" />
                            XML İçe Aktarma
                        </h2>
                        <p className="text-sm text-gray-500 mt-1">
                            Ürünler, kategoriler, markalar, stoklar ve görseller panel XML yapısına göre güncellenir.
                        </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto">
                        <button
                            type="button"
                            onClick={handlePreviewImport}
                            disabled={importing}
                            className="flex min-h-[44px] items-center justify-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition disabled:opacity-50"
                        >
                            {importing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Activity className="w-4 h-4" />}
                            Önizle (dry-run)
                        </button>
                        <button
                            type="button"
                            onClick={handleApplyImport}
                            disabled={importing || !runActive}
                            className="flex min-h-[44px] items-center justify-center gap-2 px-4 py-2 bg-brand text-white rounded-lg hover:bg-emerald-800 transition disabled:opacity-50"
                        >
                            {importing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
                            {importRun?.status === 'applying' ? 'Devam Et' : 'Uygula'}
                        </button>
                        {runActive && (
                            <button
                                type="button"
                                onClick={handleCancelImport}
                                disabled={importing}
                                className="flex min-h-[44px] items-center justify-center gap-2 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition disabled:opacity-50"
                            >
                                <XCircle className="w-4 h-4" />
                                İptal
                            </button>
                        )}
                    </div>
                </div>

                <div className="mt-4">
                    <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end">
                        <label className="block flex-1 text-sm font-medium text-gray-700">
                            Kayıtlı XML Kaynakları
                            <select
                                value={selectedSourceId || ''}
                                onChange={(e) => handleSelectSource(e.target.value)}
                                className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-orange-100"
                            >
                                <option value="">Yeni XML kaynağı</option>
                                {importSources.map(source => (
                                    <option key={source.id} value={source.id}>{source.name}{source.is_active ? '' : ' (otomatik kapalı)'}</option>
                                ))}
                            </select>
                        </label>
                        <button
                            type="button"
                            onClick={handleNewSource}
                            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
                        >
                            Yeni Kaynak Ekle
                        </button>
                    </div>

                    <label className="block text-sm font-medium text-gray-700 mb-2">
                        Kaynak Adı
                    </label>
                    <input
                        type="text"
                        value={importSourceName}
                        onChange={(e) => setImportSourceName(e.target.value)}
                        placeholder="Örn. Ana tedarikçi"
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-orange-100"
                    />
                </div>

                <div className="mt-4">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                        XML Kaynağı
                    </label>
                    <input
                        type="url"
                        value={importUrl}
                        onChange={(e) => setImportUrl(e.target.value)}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-orange-100"
                    />
                </div>

                <div className="mt-4">
                    <button
                        type="button"
                        onClick={handleSaveImportSettings}
                        className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-gray-800"
                    >
                        Kaynağı Kaydet
                    </button>
                </div>

                <div className="mt-4 max-w-xs">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                        XML Güncelleme Süresi (dakika)
                    </label>
                    <input
                        type="number"
                        min="1"
                        max="10080"
                        step="1"
                        value={updateIntervalMinutes}
                        onChange={(e) => setUpdateIntervalMinutes(Number(e.target.value))}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-orange-100"
                    />
                    <p className="mt-1 text-xs text-gray-500">Her kaynak için ayrı süre belirleyebilirsiniz.</p>
                </div>

                {selectedSource && (
                    <div className={`mt-4 flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between ${selectedSource.is_active ? 'border-emerald-200 bg-emerald-50' : 'border-gray-300 bg-gray-50'}`}>
                        <div className="min-w-0">
                            <p className="text-sm font-semibold text-gray-900">
                                Otomatik güncelleme: {selectedSource.is_active ? 'Açık' : 'Kapalı'}
                            </p>
                            <p className="mt-0.5 break-words text-xs text-gray-600">
                                {selectedSource.is_active
                                    ? `Bu XML ${selectedSource.update_interval_minutes || 30} dakikada bir kendiliğinden içe aktarılır. Ürünleri muhasebe API'si ile gönderen programa geçtiyseniz kapatın; yoksa eski XML yeni verilerin üzerine yazar.`
                                    : 'Bu XML kendiliğinden içe aktarılmaz. İsterseniz aşağıdan elle önizleyip uygulayabilirsiniz.'}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={handleToggleAutoUpdate}
                            className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${selectedSource.is_active ? 'border border-gray-300 bg-white text-gray-800 hover:bg-gray-100' : 'bg-emerald-700 text-white hover:bg-emerald-800'}`}
                        >
                            <Power className="h-4 w-4" />
                            {selectedSource.is_active ? 'Otomatiği kapat' : 'Otomatiği aç'}
                        </button>
                    </div>
                )}

                <p className="mt-4 text-xs text-gray-500 break-words">
                    Önizleme XML'i bir kez indirir, SHA-256 özetiyle sabit bir run oluşturur ve katalogda değişiklik yapmadan farkı gösterir.
                    Uygula, aynı run'ı {APPLY_BATCH_SIZE} satırlık partilerle kaldığı yerden işler.
                    {selectedSource ? '' : ' Kayıtlı kaynak seçilmezse bayi XML ayarındaki adres kullanılır.'}
                </p>
                {unsavedSourceChanges && (
                    <p className="mt-2 flex items-start gap-2 rounded-lg bg-yellow-50 p-3 text-xs text-yellow-800">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span className="min-w-0 break-words">Kaydedilmemiş adres değişikliği var. İçe aktarma yalnız kayıtlı kaynak adresini kullanır; önce Kaynağı Kaydet'e basın.</span>
                    </p>
                )}

                {importRun && (
                    <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 p-3 sm:p-4">
                        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-sm font-semibold text-gray-900">
                                {RUN_STATUS_LABELS[importRun.status] || importRun.status}
                            </p>
                            <p className="min-w-0 truncate font-mono text-xs text-gray-500" title={importRun.correlation_id}>
                                Run {importRun.id.slice(0, 8)} · SHA {importRun.xml_sha256.slice(0, 12)} · {new Date(importRun.created_at).toLocaleString('tr-TR')}
                            </p>
                        </div>

                        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-gray-200" role="progressbar" aria-valuenow={runPercent} aria-valuemin={0} aria-valuemax={100}>
                            <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${runPercent}%` }} />
                        </div>
                        <p className="mt-1 text-xs text-gray-600">
                            {runProcessed} / {importRun.total_items} satır işlendi · kalan {runRemaining} · checkpoint #{importRun.checkpoint_seq}
                        </p>

                        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                            <div>
                                <p className="text-xs text-gray-500">Plan: yeni</p>
                                <p className="text-lg font-semibold text-green-700">{importRun.plan_summary?.create || 0}</p>
                            </div>
                            <div>
                                <p className="text-xs text-gray-500">Plan: güncelleme</p>
                                <p className="text-lg font-semibold text-blue-700">{importRun.plan_summary?.update || 0}</p>
                            </div>
                            <div>
                                <p className="text-xs text-gray-500">Plan: değişmeyen</p>
                                <p className="text-lg font-semibold text-gray-900">{importRun.plan_summary?.unchanged || 0}</p>
                            </div>
                            <div>
                                <p className="text-xs text-gray-500">Uygulanan</p>
                                <p className="text-lg font-semibold text-gray-900">{importRun.applied_count}</p>
                            </div>
                            <div>
                                <p className="text-xs text-gray-500">Tekrar denenecek</p>
                                <p className="text-lg font-semibold text-yellow-700">{importRun.failed_retryable_count}</p>
                            </div>
                            <div>
                                <p className="text-xs text-gray-500">Hatalı (kalıcı)</p>
                                <p className="text-lg font-semibold text-red-700">{importRun.failed_terminal_count}</p>
                            </div>
                        </div>

                        {importRun.missing_result?.status === 'closed' && (
                            <p className="mt-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-900 break-words">
                                Muhasebe XML'inden çıktığı için satışa kapatılan ürün: {importRun.missing_result.count} ({importRun.missing_result.codes?.join(', ')}). XML'e stoklu dönerse otomatik açılır.
                            </p>
                        )}
                        {(importRun.missing_result?.status === 'blocked' || importRun.missing_result?.status === 'failed') && (
                            <p role="alert" className="mt-3 flex items-start gap-2 rounded-lg bg-yellow-50 p-3 text-sm text-yellow-900">
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                                <span className="min-w-0 break-words">
                                    {importRun.missing_result.status === 'blocked'
                                        ? `Muhasebe XML'inde ${importRun.missing_result.count} ürün eksik; güvenlik sınırı ${importRun.missing_result.limit}. Dosya eksik gelmiş olabilir, hiçbir ürün kapatılmadı. Ürünler gerçekten silindiyse Ürün Yönetimi'nden elle kapatın.`
                                        : "Muhasebe XML'inden çıkan ürünler denetlenemedi; ürün ve stok aktarımı etkilenmedi."}
                                </span>
                            </p>
                        )}

                        {runChanges.length > 0 && (
                            <div className="mt-4">
                                <h3 className="text-sm font-semibold text-gray-900">Planlanan değişiklikler (ilk {runChanges.length})</h3>
                                <div className="mt-2 overflow-x-auto">
                                    <table className="w-full min-w-[520px] text-sm">
                                        <thead>
                                            <tr className="text-left text-xs uppercase text-gray-500">
                                                <th className="py-2 pr-3">Sıra</th>
                                                <th className="py-2 pr-3">Kod</th>
                                                <th className="py-2 pr-3">İşlem</th>
                                                <th className="py-2 pr-3">Değişen alanlar</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-200">
                                            {runChanges.map(item => (
                                                <tr key={item.seq}>
                                                    <td className="py-2 pr-3 text-gray-500">{item.seq}</td>
                                                    <td className="py-2 pr-3 font-mono text-xs break-all">{item.product_code}</td>
                                                    <td className="py-2 pr-3">{item.planned_action === 'create' ? 'Yeni' : 'Güncelleme'}</td>
                                                    <td className="py-2 pr-3 text-xs text-gray-600 break-words">{item.changed_fields.join(', ') || '-'}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        {runFailures.length > 0 && (
                            <div className="mt-4">
                                <h3 className="text-sm font-semibold text-red-800">Uygulanmayan satırlar (ilk {runFailures.length})</h3>
                                <div className="mt-2 overflow-x-auto">
                                    <table className="w-full min-w-[520px] text-sm">
                                        <thead>
                                            <tr className="text-left text-xs uppercase text-gray-500">
                                                <th className="py-2 pr-3">Sıra</th>
                                                <th className="py-2 pr-3">Kod</th>
                                                <th className="py-2 pr-3">Durum</th>
                                                <th className="py-2 pr-3">Neden</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-200">
                                            {runFailures.map(item => (
                                                <tr key={item.seq}>
                                                    <td className="py-2 pr-3 text-gray-500">{item.seq}</td>
                                                    <td className="py-2 pr-3 font-mono text-xs break-all">{item.product_code || '-'}</td>
                                                    <td className="py-2 pr-3 text-xs">{item.status === 'failed_retryable' ? 'Tekrar denenecek' : 'Kalıcı hata'}</td>
                                                    <td className="py-2 pr-3 text-xs text-gray-700 break-words" title={item.reason_code || ''}>{reasonLabel(item.reason_code)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Sistem Durum Kontrol Paneli */}
            <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                        <Activity className="w-5 h-5 text-orange-600" />
                        Sistem Durum Paneli
                    </h2>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={runHealthCheck}
                            disabled={checking}
                            className="flex items-center gap-2 px-4 py-2 bg-brand text-white rounded-lg hover:bg-emerald-800 transition disabled:opacity-50"
                        >
                            {checking ? (
                                <RefreshCw className="w-4 h-4 animate-spin" />
                            ) : (
                                <Activity className="w-4 h-4" />
                            )}
                            Kontrol Et
                        </button>
                    </div>
                </div>

                {/* Durum Kartları */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
                    {/* Ana Durum */}
                    <div className={`rounded-lg p-4 ${healthStatus.isHealthy ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'}`}>
                        <div className="flex items-center gap-2 mb-2">
                            {healthStatus.isHealthy ? (
                                <CheckCircle className="w-5 h-5 text-green-600" />
                            ) : (
                                <XCircle className="w-5 h-5 text-red-600" />
                            )}
                            <span className={`font-semibold ${healthStatus.isHealthy ? 'text-green-700' : 'text-red-700'}`}>
                                {healthStatus.isHealthy ? 'Çalışıyor' : 'Hata Var'}
                            </span>
                        </div>
                        <p className="text-sm text-gray-600">
                            {healthStatus.lastCheck
                                ? `Son kontrol: ${healthStatus.lastCheck.toLocaleTimeString('tr-TR')}`
                                : 'Henüz kontrol edilmedi'}
                        </p>
                    </div>

                    {/* Token Durumu */}
                    <div className={`rounded-lg p-4 ${xmlSettings?.xml_token ? 'bg-green-50 border border-green-200' : 'bg-yellow-50 border border-yellow-200'}`}>
                        <div className="flex items-center gap-2 mb-2">
                            {xmlSettings?.xml_token ? (
                                <CheckCircle className="w-5 h-5 text-green-600" />
                            ) : (
                                <AlertTriangle className="w-5 h-5 text-yellow-600" />
                            )}
                            <span className={`font-semibold ${xmlSettings?.xml_token ? 'text-green-700' : 'text-yellow-700'}`}>
                                Token
                            </span>
                        </div>
                        <p className="text-sm text-gray-600">
                            {xmlSettings?.xml_token ? 'Aktif' : 'Oluşturulmamış'}
                        </p>
                    </div>

                    {/* Ürün Sayısı */}
                    <div className={`rounded-lg p-4 ${selectedProducts.length > 0 ? 'bg-green-50 border border-green-200' : 'bg-yellow-50 border border-yellow-200'}`}>
                        <div className="flex items-center gap-2 mb-2">
                            {selectedProducts.length > 0 ? (
                                <CheckCircle className="w-5 h-5 text-green-600" />
                            ) : (
                                <AlertTriangle className="w-5 h-5 text-yellow-600" />
                            )}
                            <span className={`font-semibold ${selectedProducts.length > 0 ? 'text-green-700' : 'text-yellow-700'}`}>
                                Ürünler
                            </span>
                        </div>
                        <p className="text-sm text-gray-600">
                            {selectedProducts.length} ürün seçili
                        </p>
                    </div>

                    {/* Hata Sayısı */}
                    <div className={`rounded-lg p-4 ${healthStatus.errors.length === 0 ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'}`}>
                        <div className="flex items-center gap-2 mb-2">
                            {healthStatus.errors.length === 0 ? (
                                <CheckCircle className="w-5 h-5 text-green-600" />
                            ) : (
                                <XCircle className="w-5 h-5 text-red-600" />
                            )}
                            <span className={`font-semibold ${healthStatus.errors.length === 0 ? 'text-green-700' : 'text-red-700'}`}>
                                Hatalar
                            </span>
                        </div>
                        <p className="text-sm text-gray-600">
                            {healthStatus.errors.length} hata kaydı
                        </p>
                    </div>
                </div>

                {/* Uyarılar */}
                {healthStatus.warnings.length > 0 && (
                    <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
                        <h3 className="font-semibold text-yellow-800 flex items-center gap-2 mb-2">
                            <AlertTriangle className="w-4 h-4" />
                            Uyarılar ({healthStatus.warnings.length})
                        </h3>
                        <ul className="list-disc list-inside text-sm text-yellow-700 space-y-1">
                            {healthStatus.warnings.map((warning, index) => (
                                <li key={index}>{warning}</li>
                            ))}
                        </ul>
                    </div>
                )}

                {/* Hata Geçmişi */}
                {healthStatus.errors.length > 0 && (
                    <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                        <div className="flex items-center justify-between mb-2">
                            <h3 className="font-semibold text-red-800 flex items-center gap-2">
                                <XCircle className="w-4 h-4" />
                                Hata Geçmişi ({healthStatus.errors.length})
                            </h3>
                            <button
                                onClick={clearErrors}
                                className="text-sm text-red-600 hover:text-red-800 transition"
                            >
                                Temizle
                            </button>
                        </div>
                        <div className="space-y-2 max-h-40 overflow-y-auto">
                            {healthStatus.errors.map((error) => (
                                <div key={error.id} className="bg-white rounded p-2 text-sm">
                                    <div className="flex items-center justify-between">
                                        <span className={error.type === 'error' ? 'text-red-700' : 'text-yellow-700'}>
                                            {error.message}
                                        </span>
                                        <span className="text-xs text-gray-500">
                                            {error.timestamp.toLocaleTimeString('tr-TR')}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* XML Dışa Aktarma Bağlantısı */}
            <div className="bg-white rounded-lg shadow-sm p-6 mb-6 border border-gray-200">
                <h2 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    <Download className="w-5 h-5 text-orange-600" />
                    1. XML Linki (toptan fiyat)
                </h2>
                
                <p className="text-sm text-gray-600 mb-4">
                    Seçili ürünler (toplam {selectedProducts.length} adet) yalnızca aşağıdaki güvenli bağlantı ile çekilebilir. Bağlantıyı sadece yetkilendirdiğiniz XML müşterileriyle paylaşın.
                </p>

                <div className="flex flex-wrap items-center gap-3">
                    <div className="w-full min-w-0 bg-gray-100 lg:w-auto lg:flex-1 rounded-lg px-4 py-3 font-mono text-sm text-gray-700 overflow-hidden text-ellipsis whitespace-nowrap border border-gray-200" title={exportUrl || 'Önce XML anahtarı oluşturun'}>
                        {exportUrl || 'Önce XML anahtarı oluşturun'}
                    </div>
                    <button
                        onClick={async () => {
                            if (!exportUrl) {
                                toast.error('Önce XML anahtarı oluşturun')
                                return
                            }
                            const success = await copyToClipboard(exportUrl)
                            if (success) toast.success('XML Bağlantısı kopyalandı!')
                        }}
                        disabled={!exportUrl}
                        className="px-4 py-3 bg-gray-800 text-white rounded-lg hover:bg-gray-900 transition flex items-center gap-2"
                        title="Kopyala"
                    >
                        <Copy className="w-4 h-4" /> Kopyala
                    </button>
                    <button
                        onClick={() => exportUrl && window.open(exportUrl, '_blank')}
                        disabled={!exportUrl}
                        className="px-4 py-3 bg-brand text-white rounded-lg hover:bg-emerald-800 transition flex items-center gap-2"
                    >
                        <Eye className="w-4 h-4" /> Aç
                    </button>
                    <button
                        onClick={() => void checkFeed()}
                        disabled={!exportUrl || feedCheck.state === 'loading'}
                        className="px-4 py-3 border border-gray-300 text-gray-800 rounded-lg hover:bg-gray-50 transition flex items-center gap-2 disabled:opacity-50"
                    >
                        <CheckCircle className="w-4 h-4" /> {feedCheck.state === 'loading' ? 'Kontrol ediliyor…' : "XML'i kontrol et"}
                    </button>
                </div>
                {feedCheck.state === 'ok' && (
                    <p role="status" className={`mt-3 text-sm ${feedCheck.count === selectedProducts.length ? 'text-green-700' : 'text-amber-700'}`}>
                        Bayilerin çektiği XML'de şu an {feedCheck.count} ürün var (seçili: {selectedProducts.length}).
                        {feedCheck.count !== selectedProducts.length && " Eksik olanlar: pasif, fiyatı olmayan ya da yalnız perakende müşteriye açık seçenekler XML'e girmez."}
                    </p>
                )}
                {feedCheck.state === 'error' && (
                    <p role="alert" className="mt-3 text-sm text-red-700">XML alınamadı: {feedCheck.message}</p>
                )}
            </div>

            {xmlSettings?.id && <SecondXmlFeedPanel settings={xmlSettings} selectedCount={selectedProducts.length} onSaved={setXmlSettings} />}

            {/* Seçili Ürünler Listesi */}
            <div className="bg-white rounded-lg shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b bg-gray-50">
                    <h2 className="text-lg font-semibold text-gray-900">
                        XML'e Dahil Edilecek Ürünler ({selectedProducts.length})
                    </h2>
                    <p className="text-sm text-gray-500 mt-1">
                        Ürün Yönetimi sayfasından stok varyasyonlarındaki XML kutucuğunu işaretleyerek ürün ekleyebilirsiniz
                    </p>
                </div>

                {selectedProducts.length === 0 ? (
                    <div className="px-6 py-12 text-center text-gray-500">
                        <Package className="w-12 h-12 mx-auto mb-3 opacity-30" />
                        <p>Henüz XML'e eklenmiş ürün yok</p>
                        <p className="text-sm mt-1">Ürün Yönetimi → Ürün Düzenle → Stok satırındaki XML kutucuğunu işaretleyin</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[800px]">
                            <thead className="bg-gray-50 border-b">
                                <tr>
                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Görsel</th>
                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Ürün</th>
                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Varyasyon</th>
                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Fiyat</th>
                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Stok</th>
                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Kategori</th>
                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Marka</th>
                                    <th className="sticky right-0 bg-gray-50 px-3 py-3 text-right text-xs font-medium text-gray-500 uppercase">İşlem</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {selectedProducts.map((product) => (
                                    <tr key={product.id} className="hover:bg-gray-50">
                                        <td className="px-4 py-3">
                                            {product.gorsel_url ? (
                                                <SiteImage variant="thumb"
                                                    src={product.gorsel_url}
                                                    alt={product.urun_adi}
                                                    className="w-10 h-10 object-cover rounded"
                                                />
                                            ) : (
                                                <div className="w-10 h-10 bg-gray-200 rounded flex items-center justify-center">
                                                    <Package className="w-5 h-5 text-gray-400" />
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-sm font-medium text-gray-900">{product.urun_adi}</td>
                                        <td className="px-4 py-3 text-sm text-gray-600">
                                            {product.birim_adedi} {product.birim_turu.toUpperCase()}
                                        </td>
                                        <td className="px-4 py-3 text-sm text-gray-600">{formatPrice(product.fiyat)}</td>
                                        <td className="px-4 py-3 text-sm text-gray-600">
                                            {product.stok_miktari} {product.stok_birimi.toUpperCase()}
                                        </td>
                                        <td className="px-4 py-3 text-sm text-gray-600">{product.kategori_adi}</td>
                                        <td className="px-4 py-3 text-sm text-gray-600">{product.marka_adi}</td>
                                        <td className="sticky right-0 bg-white px-3 py-3 text-right">
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveFromXml(product)}
                                                disabled={removingIds.includes(product.id)}
                                                aria-label={`${product.urun_adi} ürününü listeden kaldır`}
                                                className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-lg border border-red-200 px-3 text-sm font-medium text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                                            >
                                                <Trash2 className="h-4 w-4 shrink-0" />
                                                <span className="hidden sm:inline">Listeden kaldır</span>
                                                <span className="sm:hidden">Kaldır</span>
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* XML Önizleme */}
            {lastGeneratedXML && (
                <div className="bg-white rounded-lg shadow-sm mt-6 overflow-hidden">
                    <div className="px-6 py-4 border-b bg-gray-50 flex items-center justify-between">
                        <h2 className="text-lg font-semibold text-gray-900">XML Önizleme</h2>
                        <button
                            onClick={() => setLastGeneratedXML(null)}
                            className="text-sm text-gray-500 hover:text-gray-700"
                        >
                            Kapat
                        </button>
                    </div>
                    <div className="p-4 bg-gray-900 overflow-x-auto">
                        <pre className="text-green-400 text-sm font-mono whitespace-pre-wrap">
                            {lastGeneratedXML}
                        </pre>
                    </div>
                </div>
            )}
        </div>
    )
}
