import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Tag, X } from 'lucide-react';
import { formatPrice } from '../lib/currency';

interface Kampanya {
  id: string;
  kod: string;
  ad: string;
  aciklama: string;
  indirim_tipi: 'yuzde' | 'tutar';
  indirim_degeri: number;
  min_sepet_tutari: number;
  max_indirim_tutari: number | null;
  hedef_grup: 'musteri' | 'bayi' | 'hepsi';
  baslangic_tarihi: string;
  bitis_tarihi: string;
  kullanim_limiti: number | null;
  kullanim_sayisi: number;
  aktif: boolean;
}

interface KampanyaUygulaProps {
  sepetTutari: number;
  onKampanyaUygula: (kampanya: Kampanya | null, indirimTutari: number, tekKullanimlikKodId?: string | null) => void;
}

export default function KampanyaUygula({ sepetTutari, onKampanyaUygula }: KampanyaUygulaProps) {
  const { musteriData } = useAuth();
  const [kampanyaKodu, setKampanyaKodu] = useState('');
  const [yukleniyor, setYukleniyor] = useState(false);
  const [hata, setHata] = useState('');
  const [uygulananKampanya, setUygulananKampanya] = useState<Kampanya | null>(null);
  const [indirimTutari, setIndirimTutari] = useState(0);
  const [aktifKampanyalar, setAktifKampanyalar] = useState<Kampanya[]>([]);
  const [kampanyalarYukleniyor, setKampanyalarYukleniyor] = useState(true);
  const [gosterimModu, setGosterimModu] = useState<'liste' | 'kod'>('liste');

  const aktifKampanyalariYukle = useCallback(async () => {
    try {
      setKampanyalarYukleniyor(true);

      const simdi = new Date().toISOString();

      let query = supabase
        .from('kampanyalar')
        .select('*')
        .eq('aktif', true)
        .lte('baslangic_tarihi', simdi)
        .gte('bitis_tarihi', simdi);

      if (musteriData) {
        if (musteriData.musteri_tipi === 'bayi') {
          query = query.in('hedef_grup', ['bayi', 'hepsi']);
        } else {
          query = query.in('hedef_grup', ['musteri', 'hepsi']);
        }
      } else {
        query = query.eq('hedef_grup', 'hepsi');
      }

      const { data, error } = await query;

      if (!error && data) {
        const uygunKampanyalar = data.filter(k =>
          !k.kullanim_limiti || k.kullanim_sayisi < k.kullanim_limiti
        );
        setAktifKampanyalar(uygunKampanyalar);
      }
    } catch (error) {
      console.error('Kampanyalar yüklenirken hata:', error);
    } finally {
      setKampanyalarYukleniyor(false);
    }
  }, [musteriData]);

  useEffect(() => {
    aktifKampanyalariYukle();
  }, [aktifKampanyalariYukle]);

  const kampanyaKontrol = async (kod: string) => {
    try {
      setYukleniyor(true);
      setHata('');

      // Kampanya kodu kontrolü (önce tek kullanımlık kodları kontrol et)
      const { data: kodData, error: kodError } = await supabase
        .rpc('validate_campaign_code', { p_kod: kod });

      if (kodError) throw kodError;

      let kampanya = null;
      let tekKullanimlikKodId = null;

      if (kodData && kodData.length > 0) {
        // Tek kullanımlık kod bulundu
        const kodBilgisi = kodData[0];
        if (kodBilgisi.kullanildi) {
          setHata('Bu kampanya kodu daha önce kullanılmış');
          setYukleniyor(false);
          return;
        }
        kampanya = kodBilgisi.kampanya_data;
        tekKullanimlikKodId = kodBilgisi.kod; // Kodun kendisini saklıyoruz
      } else {
        // Normal kampanya kodu kontrolü
        const { data: normalKampanya, error: kampanyaError } = await supabase
          .from('kampanyalar')
          .select('*')
          .eq('kod', kod.toUpperCase())
          .eq('aktif', true)
          .single();

        if (kampanyaError) {
          if (kampanyaError.code === 'PGRST116') {
            setHata('Geçersiz kampanya kodu');
          } else {
            console.error('Kampanya sorgulama hatası:', kampanyaError);
            setHata('Kampanya kontrol edilirken hata oluştu');
          }
          setYukleniyor(false);
          return;
        }
        kampanya = normalKampanya;
      }

      if (!kampanya) {
        setHata('Kampanya bulunamadı');
        setYukleniyor(false);
        return;
      }

      // Tarih kontrolü
      const simdi = new Date();
      if (new Date(kampanya.baslangic_tarihi) > simdi || new Date(kampanya.bitis_tarihi) < simdi) {
        setHata('Bu kampanyanın süresi dolmuş veya henüz başlamamış');
        setYukleniyor(false);
        return;
      }

      // Kullanım limiti kontrolü
      if (kampanya.kullanim_limiti && kampanya.kullanim_sayisi >= kampanya.kullanim_limiti) {
        setHata('Bu kampanya kullanım limitine ulaşmış');
        setYukleniyor(false);
        return;
      }

      // Hedef grup kontrolü
      if (kampanya.hedef_grup !== 'hepsi') {
        if (!musteriData) {
          setHata('Bu kampanyayı kullanmak için giriş yapmalısınız');
          setYukleniyor(false);
          return;
        }

        if (kampanya.hedef_grup === 'bayi' && musteriData.musteri_tipi !== 'bayi') {
          setHata('Bu kampanya sadece bayiler için geçerlidir');
          setYukleniyor(false);
          return;
        }

        if (kampanya.hedef_grup === 'musteri' && musteriData.musteri_tipi !== 'musteri') {
          setHata('Bu kampanya sadece müşteriler için geçerlidir');
          setYukleniyor(false);
          return;
        }
      }

      // Minimum sepet tutarı kontrolü
      if (sepetTutari < kampanya.min_sepet_tutari) {
        setHata(`Bu kampanya için minimum sepet tutarı ${kampanya.min_sepet_tutari} TL olmalıdır`);
        setYukleniyor(false);
        return;
      }

      // İndirim hesapla
      let indirim = 0;
      if (kampanya.indirim_tipi === 'yuzde') {
        indirim = (sepetTutari * kampanya.indirim_degeri) / 100;
        if (kampanya.max_indirim_tutari && indirim > kampanya.max_indirim_tutari) {
          indirim = kampanya.max_indirim_tutari;
        }
      } else {
        indirim = kampanya.indirim_degeri;
      }

      setUygulananKampanya(kampanya);
      setIndirimTutari(indirim);
      onKampanyaUygula(kampanya, indirim, tekKullanimlikKodId);

    } catch (error) {
      console.error('Kampanya kontrol hatası:', error);
      setHata('Kampanya kontrol edilirken bir hata oluştu');
    } finally {
      setYukleniyor(false);
    }
  };

  const kampanyaKaldir = () => {
    setUygulananKampanya(null);
    setIndirimTutari(0);
    setKampanyaKodu('');
    setHata('');
    onKampanyaUygula(null, 0);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (kampanyaKodu.trim()) {
      kampanyaKontrol(kampanyaKodu.trim());
    }
  };

  const kampanyaSecVeUygula = (kampanya: Kampanya) => {
    // Minimum sepet tutarı kontrolü
    if (sepetTutari < kampanya.min_sepet_tutari) {
      setHata(`Bu kampanya için minimum sepet tutarı ${kampanya.min_sepet_tutari} TL olmalıdır`);
      return;
    }

    // İndirim hesapla
    let indirim = 0;
    if (kampanya.indirim_tipi === 'yuzde') {
      indirim = (sepetTutari * kampanya.indirim_degeri) / 100;
      if (kampanya.max_indirim_tutari && indirim > kampanya.max_indirim_tutari) {
        indirim = kampanya.max_indirim_tutari;
      }
    } else {
      indirim = kampanya.indirim_degeri;
    }

    setUygulananKampanya(kampanya);
    setIndirimTutari(indirim);
    setHata('');
    onKampanyaUygula(kampanya, indirim);
  };

  const indirimHesapla = (kampanya: Kampanya) => {
    let indirim = 0;
    if (kampanya.indirim_tipi === 'yuzde') {
      indirim = (sepetTutari * kampanya.indirim_degeri) / 100;
      if (kampanya.max_indirim_tutari && indirim > kampanya.max_indirim_tutari) {
        indirim = kampanya.max_indirim_tutari;
      }
    } else {
      indirim = kampanya.indirim_degeri;
    }
    return indirim;
  };

  return (
    <div className="couponBox">
      <div className="couponHead">
        <h3><Tag size={18} aria-hidden="true" />Kampanya</h3>
        {!uygulananKampanya && (
          <div className="segment">
            <button type="button" aria-pressed={gosterimModu === 'liste'} onClick={() => { setGosterimModu('liste'); setHata(''); }} className={gosterimModu === 'liste' ? 'on' : ''}>Kampanyalar</button>
            <button type="button" aria-pressed={gosterimModu === 'kod'} onClick={() => { setGosterimModu('kod'); setHata(''); }} className={gosterimModu === 'kod' ? 'on' : ''}>Kod gir</button>
          </div>
        )}
      </div>

      {uygulananKampanya ? (
        <div className="notice" role="status">
          <span><b>{uygulananKampanya.kod || uygulananKampanya.ad}</b> uygulandı: −{formatPrice(indirimTutari)}</span>
          <button onClick={kampanyaKaldir} type="button" aria-label="Kampanyayı kaldır" className="icon"><X size={18} aria-hidden="true" /></button>
        </div>
      ) : gosterimModu === 'liste' ? (
        kampanyalarYukleniyor ? <p className="hint" role="status">Kampanyalar yükleniyor…</p>
          : aktifKampanyalar.length === 0 ? <p className="hint">Şu anda aktif kampanya bulunmuyor.</p>
          : <>
            <p className="hint">Bir kampanya seçebilirsiniz.</p>
            {aktifKampanyalar.map((kampanya) => {
              const uygunMu = sepetTutari >= kampanya.min_sepet_tutari;
              return <button key={kampanya.id} type="button" className="couponPick" disabled={!uygunMu} onClick={() => kampanyaSecVeUygula(kampanya)}>
                <span><b>{kampanya.ad || kampanya.kod}</b><small>{kampanya.min_sepet_tutari > 0 && `En az ${formatPrice(kampanya.min_sepet_tutari)} sepet`}</small></span>
                <em>{uygunMu ? `−${formatPrice(indirimHesapla(kampanya))}` : `${formatPrice(kampanya.min_sepet_tutari - sepetTutari)} daha ekleyin`}</em>
              </button>;
            })}
          </>
      ) : (
        <form onSubmit={handleSubmit} className="coupon">
          <input type="text" value={kampanyaKodu} onChange={(e) => setKampanyaKodu(e.target.value.toUpperCase())} placeholder="Kampanya kodu" aria-label="Kampanya kodu" disabled={yukleniyor} />
          <button type="submit" disabled={yukleniyor || !kampanyaKodu.trim()}>{yukleniyor ? 'Bekleyin…' : 'Uygula'}</button>
        </form>
      )}
      {hata && <p className="error" role="alert">{hata}</p>}
    </div>
  );
}
