import { SiteImage } from '../../components/SiteImage'
import MediaTransferStatus from '../../components/admin/MediaTransferStatus'
import { useEffect, useState, useRef } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { useTheme } from '../../contexts/ThemeContext'
import { supabase } from '../../lib/supabase'
import { uploadImage } from '../../utils/imageUpload'
import toast from 'react-hot-toast'
import { Save, RefreshCw, Upload, Shield, Palette, UserPlus, Bell } from 'lucide-react'

import PaymentSettings from '../../components/admin/PaymentSettings'
import CommerceSettings from '../../components/admin/CommerceSettings'
import OrderNotifySettings from '../../components/admin/OrderNotifySettings'

export default function Ayarlar() {
    const { theme, logo, siteInfo, updateTheme, updateLogo, updateSiteInfo } = useTheme()
    const { user } = useAuth()

    const [activeTab, setActiveTab] = useState<'tasarim' | 'yoneticiler' | 'odemeler' | 'satis' | 'bildirimler'>('tasarim')

    // Tasarım form state
    const [primaryColor, setPrimaryColor] = useState(theme.primaryColor)
    const [secondaryColor, setSecondaryColor] = useState(theme.secondaryColor)
    const [backgroundColor, setBackgroundColor] = useState(theme.backgroundColor || '#fffbf2')
    const [logoWidth, setLogoWidth] = useState(logo.width)
    const [siteName, setSiteName] = useState(siteInfo.siteName)
    const [tagline, setTagline] = useState(siteInfo.tagline)
    const [siteDescription, setSiteDescription] = useState(siteInfo.description)
    const [phone, setPhone] = useState(siteInfo.phone)
    const [email, setEmail] = useState(siteInfo.email)
    const [address, setAddress] = useState(siteInfo.address)
    const [loading, setLoading] = useState(false)

    // Ayarlar uzaktan yüklendiğinde form, kaydedilmiş değerleri göstermelidir.
    useEffect(() => {
        setPrimaryColor(theme.primaryColor)
        setSecondaryColor(theme.secondaryColor)
        setBackgroundColor(theme.backgroundColor || '#fffbf2')
    }, [theme])

    useEffect(() => {
        setLogoWidth(logo.width)
    }, [logo.width])

    useEffect(() => {
        setSiteName(siteInfo.siteName)
        setTagline(siteInfo.tagline)
        setSiteDescription(siteInfo.description)
        setPhone(siteInfo.phone)
        setEmail(siteInfo.email)
        setAddress(siteInfo.address)
    }, [siteInfo])

    // Yönetici form state (Mevcut kullanıcı)
    const [adminEmail, setAdminEmail] = useState('')
    const [adminLoading, setAdminLoading] = useState(false)
    const [currentAdminPassword, setCurrentAdminPassword] = useState('')
    const [currentAdminPasswordConfirm, setCurrentAdminPasswordConfirm] = useState('')
    const [passwordUpdateLoading, setPasswordUpdateLoading] = useState(false)

    // Yeni Admin Oluşturma State
    const [newItemEmail, setNewItemEmail] = useState('')
    const [newItemPassword, setNewItemPassword] = useState('')
    const [newItemName, setNewItemName] = useState('')
    const [newItemSurname, setNewItemSurname] = useState('')
    const [newAdminLoading, setNewAdminLoading] = useState(false)

    const fileInputRef = useRef<HTMLInputElement>(null)

    const handleThemeSave = async () => {
        setLoading(true)
        try {
            await updateTheme({
                primaryColor,
                secondaryColor,
                backgroundColor
            })
            toast.success('Tema ayarları kaydedildi')
        } catch (error) {
            toast.error('Ayarlar kaydedilemedi')
        } finally {
            setLoading(false)
        }
    }

    const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return

        setLoading(true)
        try {
            const url = await uploadImage(file, 'site-assets')
            if (url) {
                await updateLogo({
                    url,
                    width: logoWidth
                })
                toast.success('Logo güncellendi')
            } else {
                throw new Error('Logo dosyası depolama alanına yüklenemedi')
            }
        } catch (error) {
            console.error(error)
            toast.error('Logo yüklenemedi')
        } finally {
            setLoading(false)
        }
    }

    const handleLogoWidthChange = async () => {
        setLoading(true)
        try {
            await updateLogo({
                url: logo.url,
                width: logoWidth
            })
            toast.success('Logo boyutu güncellendi')
        } catch (error) {
            toast.error('Hata oluştu')
        } finally {
            setLoading(false)
        }
    }

    const handleSiteInfoSave = async () => {
        setLoading(true)
        try {
            await updateSiteInfo({
                siteName,
                tagline,
                description: siteDescription,
                phone,
                email,
                address,
            })
            toast.success('Site bilgileri kaydedildi')
        } catch (error) {
            console.error(error)
            toast.error('Site bilgileri kaydedilemedi')
        } finally {
            setLoading(false)
        }
    }

    const handleAddAdmin = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!adminEmail) return

        setAdminLoading(true)
        try {
            const { error } = await supabase
                .from('admin_users')
                .insert({ user_id: adminEmail, role: 'admin' }) // adminEmail burada ID olarak kullanılacak

            if (error) throw error

            toast.success('Admin yetkisi verildi')
            setAdminEmail('')
        } catch (error: any) {
            console.error(error)
            toast.error('İşlem başarısız: ' + (error.message || 'Bilinmeyen hata'))
        } finally {
            setAdminLoading(false)
        }
    }

    const handleCurrentAdminPasswordUpdate = async (e: React.FormEvent) => {
        e.preventDefault()

        if (currentAdminPassword.length < 12) {
            toast.error('Şifre en az 12 karakter olmalıdır')
            return
        }

        if (currentAdminPassword !== currentAdminPasswordConfirm) {
            toast.error('Şifre tekrarı eşleşmiyor')
            return
        }

        setPasswordUpdateLoading(true)
        try {
            const { error } = await supabase.auth.updateUser({ password: currentAdminPassword })
            if (error) throw error

            setCurrentAdminPassword('')
            setCurrentAdminPasswordConfirm('')
            toast.success('Yönetici şifreniz güncellendi')
        } catch (error: any) {
            console.error('Yönetici şifre güncelleme hatası:', error)
            toast.error(error.message || 'Şifre güncellenemedi')
        } finally {
            setPasswordUpdateLoading(false)
        }
    }

    const handleCreateNewAdmin = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!newItemEmail || !newItemPassword || !newItemName) {
            toast.error('Lütfen tüm alanları doldurun')
            return
        }
        if (newItemPassword.length < 12) {
            toast.error('Şifre en az 12 karakter olmalıdır')
            return
        }

        setNewAdminLoading(true)
        try {
            const { data, error } = await supabase.functions.invoke('create-admin-user', {
                body: { email: newItemEmail, password: newItemPassword, ad: newItemName, soyad: newItemSurname }
            })
            if (error || !data?.success) throw new Error('Yönetici hesabı oluşturulamadı')

            toast.success('Yeni admin kullanıcısı oluşturuldu!')
            setNewItemEmail('')
            setNewItemPassword('')
            setNewItemName('')
            setNewItemSurname('')

        } catch (error: any) {
            console.error('Yeni admin oluşturma hatası:', error)
            toast.error('Hata: ' + (error.message || 'Bilinmeyen hata'))
        } finally {
            setNewAdminLoading(false)
        }
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-x-6">
                <h1 className="text-2xl font-bold text-gray-900">Ayarlar</h1>
                    <MediaTransferStatus />
            </div>

            <div className="bg-white rounded-lg shadow-sm overflow-hidden">
                <div className="flex flex-wrap border-b">
                    <button
                        onClick={() => setActiveTab('tasarim')}
                        className={`flex items-center gap-2 px-6 py-4 text-sm font-medium transition ${activeTab === 'tasarim'
                            ? 'border-b-2 border-orange-500 text-orange-600 bg-orange-50'
                            : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                            }`}
                    >
                        <Palette className="w-4 h-4" />
                        Tasarım Ayarları
                    </button>
                    <button onClick={() => setActiveTab('odemeler')} className={`px-4 py-4 text-sm font-medium ${activeTab === 'odemeler' ? 'border-b-2 border-orange-500 text-orange-600 bg-orange-50' : 'text-gray-500'}`}>Ödeme Ayarları</button>
                    <button onClick={()=>setActiveTab('satis')} className="min-h-11 px-4 py-4 text-sm font-medium">Satış ve Sözleşme</button>
                    <button onClick={() => setActiveTab('bildirimler')} className={`flex min-h-11 items-center gap-2 px-4 py-4 text-sm font-medium ${activeTab === 'bildirimler' ? 'border-b-2 border-orange-500 text-orange-600 bg-orange-50' : 'text-gray-500'}`}>
                        <Bell className="w-4 h-4" />
                        Bildirimler
                    </button>
                    <button
                        onClick={() => setActiveTab('yoneticiler')}
                        className={`flex items-center gap-2 px-6 py-4 text-sm font-medium transition ${activeTab === 'yoneticiler'
                            ? 'border-b-2 border-orange-500 text-orange-600 bg-orange-50'
                            : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                            }`}
                    >
                        <Shield className="w-4 h-4" />
                        Yönetici Hesapları
                    </button>
                </div>

                <div className="p-4 sm:p-6">
                    {activeTab === 'odemeler' && <PaymentSettings />}
                    {activeTab === 'satis' && <CommerceSettings />}
                    {activeTab === 'bildirimler' && <OrderNotifySettings />}
                    {activeTab === 'tasarim' && (
                        <div className="max-w-xl space-y-8">
                            <div>
                                <h3 className="text-lg font-medium text-gray-900 mb-4">Temel Site Renkleri</h3>
                                <p className="mb-4 text-sm leading-6 text-gray-600">Bu ayarlar değişken kullanan mağaza yüzeyleri ve sayfa zemininde uygulanır. Sabit renkle tasarlanmış düğme ve yönetim alanlarının tümünü değiştirmez.</p>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            Ana Renk (Primary)
                                        </label>
                                        <div className="flex items-center gap-3">
                                            <input
                                                type="color"
                                                value={primaryColor}
                                                onChange={(e) => setPrimaryColor(e.target.value)}
                                                className="h-10 w-20 rounded border border-gray-300 cursor-pointer"
                                            />
                                            <span className="text-sm text-gray-500 font-mono">{primaryColor}</span>
                                        </div>
                                        <p className="mt-1 text-xs text-gray-500">Değişken kullanan vurgu alanları.</p>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            İkincil Renk (Secondary)
                                        </label>
                                        <div className="flex items-center gap-3">
                                            <input
                                                type="color"
                                                value={secondaryColor}
                                                onChange={(e) => setSecondaryColor(e.target.value)}
                                                className="h-10 w-20 rounded border border-gray-300 cursor-pointer"
                                            />
                                            <span className="text-sm text-gray-500 font-mono">{secondaryColor}</span>
                                        </div>
                                        <p className="mt-1 text-xs text-gray-500">Değişken kullanan ikincil alanlar.</p>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            Arka Plan Rengi
                                        </label>
                                        <div className="flex items-center gap-3">
                                            <input
                                                type="color"
                                                value={backgroundColor}
                                                onChange={(e) => setBackgroundColor(e.target.value)}
                                                className="h-10 w-20 rounded border border-gray-300 cursor-pointer"
                                            />
                                            <span className="text-sm text-gray-500 font-mono">{backgroundColor}</span>
                                        </div>
                                        <p className="mt-1 text-xs text-gray-500">Sayfa arka planı.</p>
                                    </div>
                                </div>
                                <div
                                    className="mt-5 rounded-lg border border-gray-200 p-4"
                                    style={{ backgroundColor }}
                                >
                                    <p className="text-sm font-semibold text-zinc-900">Canlı önizleme</p>
                                    <div className="mt-3 flex flex-wrap items-center gap-3">
                                        <span className="rounded-md px-3 py-2 text-sm font-semibold text-white" style={{ backgroundColor: primaryColor }}>Ana renk</span>
                                        <span className="rounded-md px-3 py-2 text-sm font-semibold text-white" style={{ backgroundColor: secondaryColor }}>İkincil renk</span>
                                        <span className="text-sm font-medium text-zinc-700">Arka plan</span>
                                    </div>
                                </div>
                                <div className="mt-4">
                                    <button
                                        onClick={handleThemeSave}
                                        disabled={loading}
                                        className="flex items-center justify-center gap-2 px-4 py-2 bg-brand text-white rounded-lg hover:bg-emerald-800 transition disabled:opacity-50"
                                    >
                                        <Save className="w-4 h-4" />
                                        {loading ? 'Kaydediliyor...' : 'Renkleri Kaydet'}
                                    </button>
                                </div>
                            </div>

                            <div className="border-t pt-8">
                                <h3 className="text-lg font-medium text-gray-900 mb-2">Site Bilgileri</h3>
                                <p className="mb-4 text-sm leading-6 text-gray-600">Bu bilgiler üst menüde ve footer alanında görünür.</p>
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <label className="block sm:col-span-2">
                                        <span className="mb-1.5 block text-sm font-medium text-gray-700">Site adı</span>
                                        <input value={siteName} onChange={(event) => setSiteName(event.target.value)} maxLength={80} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900" />
                                    </label>
                                    <label className="block sm:col-span-2">
                                        <span className="mb-1.5 block text-sm font-medium text-gray-700">Kısa açıklama</span>
                                        <input value={tagline} onChange={(event) => setTagline(event.target.value)} maxLength={120} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900" />
                                    </label>
                                    <label className="block sm:col-span-2">
                                        <span className="mb-1.5 block text-sm font-medium text-gray-700">Footer açıklaması</span>
                                        <textarea value={siteDescription} onChange={(event) => setSiteDescription(event.target.value)} maxLength={300} rows={3} className="w-full resize-y rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900" />
                                    </label>
                                    <label className="block">
                                        <span className="mb-1.5 block text-sm font-medium text-gray-700">Telefon</span>
                                        <input value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={40} inputMode="tel" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900" />
                                    </label>
                                    <label className="block">
                                        <span className="mb-1.5 block text-sm font-medium text-gray-700">E-posta</span>
                                        <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={160} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900" />
                                    </label>
                                    <label className="block sm:col-span-2">
                                        <span className="mb-1.5 block text-sm font-medium text-gray-700">Adres</span>
                                        <input value={address} onChange={(event) => setAddress(event.target.value)} maxLength={200} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900" />
                                    </label>
                                </div>
                                <button onClick={handleSiteInfoSave} disabled={loading} className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-gray-800 disabled:opacity-50">
                                    <Save className="h-4 w-4" />
                                    {loading ? 'Kaydediliyor...' : 'Site Bilgilerini Kaydet'}
                                </button>
                            </div>

                            <div className="border-t pt-8">
                                <h3 className="text-lg font-medium text-gray-900 mb-4">Logo Ayarları</h3>

                                <div className="bg-gray-50 border-2 border-dashed border-gray-300 rounded-lg p-6 text-center">
                                    {logo.url ? (
                                        <div className="mb-4">
                                            <SiteImage variant="thumb"
                                                src={logo.url}
                                                alt="Site Logo"
                                                sizes={`${logoWidth}px`}
                                                style={{ width: logoWidth }}
                                                className="mx-auto h-16 max-w-full object-contain"
                                            />
                                        </div>
                                    ) : (
                                        <div className="mb-4 text-gray-400">
                                            Logo yüklenmemiş
                                        </div>
                                    )}

                                    <input
                                        type="file"
                                        ref={fileInputRef}
                                        onChange={handleLogoUpload}
                                        accept="image/*"
                                        className="hidden"
                                    />

                                    <button
                                        onClick={() => fileInputRef.current?.click()}
                                        disabled={loading}
                                        className="inline-flex items-center gap-2 px-4 py-2 border border-gray-300 bg-white text-gray-700 rounded-lg hover:bg-gray-50 transition"
                                    >
                                        <Upload className="w-4 h-4" />
                                        Logo Yükle
                                    </button>
                                </div>

                                <div className="mt-4">
                                    <label className="block text-sm font-medium text-gray-700 mb-2">
                                        Logo Boyutu
                                    </label>
                                    <div className="flex items-center gap-4">
                                        <input
                                            type="range"
                                            min="50"
                                            max="300"
                                            value={logoWidth}
                                            onChange={(e) => setLogoWidth(parseInt(e.target.value))}
                                            className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                                        />
                                        <span className="text-sm font-medium text-gray-900 w-16 text-right">
                                            {logoWidth}
                                        </span>
                                    </div>
                                    <p className="mt-2 text-xs text-gray-500">Bu ayar, logonun üst menüdeki gerçek görünür boyutunu değiştirir; menü düzeni bozulmaz.</p>
                                </div>

                                <div className="mt-4">
                                    <button
                                        onClick={handleLogoWidthChange}
                                        disabled={loading}
                                        className="flex items-center justify-center gap-2 px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition disabled:opacity-50"
                                    >
                                        <Save className="w-4 h-4" />
                                        {loading ? 'Kaydediliyor...' : 'Boyutu Kaydet'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'yoneticiler' && (
                        <div className="max-w-2xl space-y-12">
                            <section>
                                <h3 className="mb-2 border-b pb-2 text-lg font-medium text-gray-900">Kendi Şifremi Değiştir</h3>
                                <p className="mb-5 text-sm leading-6 text-gray-500">
                                    Oturumu açık yönetici hesabının şifresini buradan güvenli şekilde değiştirebilirsiniz.
                                </p>
                                <form onSubmit={handleCurrentAdminPasswordUpdate} className="space-y-4 rounded-lg border border-gray-200 bg-gray-50 p-4 sm:p-6">
                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                        <label className="block">
                                            <span className="mb-1 block text-sm font-medium text-gray-700">Yeni şifre</span>
                                            <input
                                                type="password"
                                                required
                                                minLength={12}
                                                autoComplete="new-password"
                                                value={currentAdminPassword}
                                                onChange={(event) => setCurrentAdminPassword(event.target.value)}
                                                className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-emerald-700 focus:ring-emerald-700"
                                                placeholder="En az 12 karakter"
                                            />
                                        </label>
                                        <label className="block">
                                            <span className="mb-1 block text-sm font-medium text-gray-700">Yeni şifre tekrarı</span>
                                            <input
                                                type="password"
                                                required
                                                minLength={12}
                                                autoComplete="new-password"
                                                value={currentAdminPasswordConfirm}
                                                onChange={(event) => setCurrentAdminPasswordConfirm(event.target.value)}
                                                className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-emerald-700 focus:ring-emerald-700"
                                                placeholder="Şifreyi tekrar yazın"
                                            />
                                        </label>
                                    </div>
                                    <button
                                        type="submit"
                                        disabled={passwordUpdateLoading}
                                        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-gray-900 px-4 py-2 font-medium text-white transition hover:bg-gray-800 disabled:opacity-50 sm:w-auto"
                                    >
                                        <Shield className="h-4 w-4" />
                                        {passwordUpdateLoading ? 'Güncelleniyor...' : 'Şifremi Güncelle'}
                                    </button>
                                </form>
                            </section>

                            {/* Bölüm 1: Yeni Admin Kullanıcısı Oluşturma */}
                            <div>
                                <h3 className="text-lg font-medium text-gray-900 mb-4 border-b pb-2">Yeni Admin Kullanıcısı Oluştur</h3>
                                <p className="text-sm text-gray-500 mb-6">
                                    Bu bölümden siteye giriş yapmamış, tamamen yeni bir kullanıcı hesabı oluşturup doğrudan admin yetkisi verebilirsiniz.
                                </p>

                                <form onSubmit={handleCreateNewAdmin} className="space-y-4 bg-gray-50 p-6 rounded-lg border border-gray-200">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">Ad <span className="text-red-500">*</span></label>
                                            <input
                                                type="text"
                                                required
                                                value={newItemName}
                                                onChange={e => setNewItemName(e.target.value)}
                                                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-emerald-700 focus:border-emerald-700"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">Soyad</label>
                                            <input
                                                type="text"
                                                value={newItemSurname}
                                                onChange={e => setNewItemSurname(e.target.value)}
                                                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-emerald-700 focus:border-emerald-700"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">E-posta <span className="text-red-500">*</span></label>
                                        <input
                                            type="email"
                                            required
                                            value={newItemEmail}
                                            onChange={e => setNewItemEmail(e.target.value)}
                                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-emerald-700 focus:border-emerald-700"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Şifre <span className="text-red-500">*</span></label>
                                        <input
                                            type="password"
                                            required
                                            minLength={12}
                                            value={newItemPassword}
                                            onChange={e => setNewItemPassword(e.target.value)}
                                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-emerald-700 focus:border-emerald-700"
                                            placeholder="En az 12 karakter"
                                        />
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={newAdminLoading}
                                        className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition disabled:opacity-50"
                                    >
                                        <UserPlus className="w-4 h-4" />
                                        {newAdminLoading ? 'Oluşturuluyor...' : 'Yeni Admin Kullanıcısı Oluştur'}
                                    </button>
                                </form>
                            </div>

                            {/* Bölüm 2: Mevcut Kullanıcıyı Admin Yapma */}
                            <div>
                                <h3 className="text-lg font-medium text-gray-900 mb-4 border-b pb-2">Mevcut Kullanıcıya Yetki Ver</h3>
                                <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mb-4">
                                    <div className="flex">
                                        <div className="flex-shrink-0">
                                            <Shield className="h-5 w-5 text-blue-400" />
                                        </div>
                                        <div className="ml-3">
                                            <p className="text-sm text-blue-700">
                                                Buradan sisteme zaten kayıtlı olan bir kullanıcıya yönetici yetkisi verebilirsiniz.
                                                <br />
                                                <strong>Gereksinim:</strong> Kullanıcının benzersiz ID'sini (UUID) girmeniz gerekir.
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                <form onSubmit={handleAddAdmin} className="space-y-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">
                                            Kullanıcı ID (UUID)
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            placeholder="Örn: a0eebc99-9c0b..."
                                            value={adminEmail}
                                            onChange={(e) => setAdminEmail(e.target.value)}
                                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-700 focus:border-transparent"
                                        />
                                    </div>
                                    <button
                                        type="submit"
                                        disabled={adminLoading}
                                        className="flex items-center justify-center gap-2 px-4 py-2 bg-brand text-white rounded-lg hover:bg-emerald-800 transition disabled:opacity-50 w-full"
                                    >
                                        <UserPlus className="w-4 h-4" />
                                        {adminLoading ? 'İşleniyor...' : 'Mevcut Kullanıcıyı Admin Yap'}
                                    </button>
                                </form>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
