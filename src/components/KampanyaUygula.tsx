import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Tag, X } from 'lucide-react';
import { formatPrice } from '../lib/currency';
import { kampanyaSonucu, kapsamlariYukle, type Kampanya, type KampanyaSatiri } from '../lib/campaign-discount';

interface KampanyaUygulaProps {
  satirlar: KampanyaSatiri[];
  kampanya: Kampanya | null;
  onKampanyaSec: (kampanya: Kampanya | null) => void;
}

export default function KampanyaUygula({ satirlar, kampanya: uygulananKampanya, onKampanyaSec }: KampanyaUygulaProps) {
  const { musteriData } = useAuth();
  const [kampanyaKodu, setKampanyaKodu] = useState('');
  const [yukleniyor, setYukleniyor] = useState(false);
  const [hata, setHata] = useState('');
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
        const uygunKampanyalar = data.filter(k => !k.tek_kullanimlik &&
          (!k.kullanim_limiti || k.kullanim_sayisi < k.kullanim_limiti)
        );
        setAktifKampanyalar(await kapsamlariYukle(supabase, uygunKampanyalar));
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

      if (kodData && kodData.length > 0) {
        // Tek kullanımlık kod bulundu
        const kodBilgisi = kodData[0];
        if (kodBilgisi.kullanildi) {
          setHata('Bu kod daha önce kullanılmış veya tamamlanmamış bir ödeme için ayrılmış');
          setYukleniyor(false);
          return;
        }
        // Siparişe kampanyanın ana kodu değil, müşterinin girdiği kod gider.
        kampanya = { ...kodBilgisi.kampanya_data, kod: kodBilgisi.kod };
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
        // Ana kod listede görünmez, yalnız yönetici okuyabilir; müşteri kodu değildir.
        kampanya = normalKampanya.tek_kullanimlik ? null : normalKampanya;
      }

      if (!kampanya?.aktif) {
        setHata('Bu kod şu anda geçerli değil');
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

      const [kapsamli] = await kapsamlariYukle(supabase, [kampanya]);
      const { eksik, urunVar } = kampanyaSonucu(kapsamli, satirlar);
      if (!urunVar) {
        setHata('Sepetinizde bu kampanyaya giren ürün yok');
        return;
      }
      if (eksik > 0) {
        setHata(`Bu kampanya için sepetinize ${formatPrice(eksik)} daha ekleyin`);
        return;
      }
      onKampanyaSec(kapsamli);

    } catch (error) {
      console.error('Kampanya kontrol hatası:', error);
      setHata('Kampanya kontrol edilirken bir hata oluştu');
    } finally {
      setYukleniyor(false);
    }
  };

  const kampanyaKaldir = () => {
    setKampanyaKodu('');
    setHata('');
    onKampanyaSec(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (kampanyaKodu.trim()) {
      kampanyaKontrol(kampanyaKodu.trim());
    }
  };

  const uygulananIndirim = uygulananKampanya ? kampanyaSonucu(uygulananKampanya, satirlar).indirim : 0;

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
          <span><b>{uygulananKampanya.kod || uygulananKampanya.ad}</b> {uygulananIndirim > 0 ? <>uygulandı: <span className="whitespace-nowrap">−{formatPrice(uygulananIndirim)}</span></> : 'sepetinizin son hâlinde geçerli değil, indirim uygulanmadı.'}</span>
          <button onClick={kampanyaKaldir} type="button" aria-label="Kampanyayı kaldır" className="icon"><X size={18} aria-hidden="true" /></button>
        </div>
      ) : gosterimModu === 'liste' ? (
        kampanyalarYukleniyor ? <p className="hint" role="status">Kampanyalar yükleniyor…</p>
          : aktifKampanyalar.length === 0 ? <p className="hint">Şu anda aktif kampanya bulunmuyor.</p>
          : <>
            <p className="hint">Bir kampanya seçebilirsiniz.</p>
            {aktifKampanyalar.map((kampanya) => {
              const { indirim, eksik, urunVar } = kampanyaSonucu(kampanya, satirlar);
              return <button key={kampanya.id} type="button" className="couponPick" disabled={indirim <= 0} onClick={() => { setHata(''); onKampanyaSec(kampanya); }}>
                <span><b>{kampanya.ad || kampanya.kod}</b><small>{kampanya.min_sepet_tutari > 0 && `En az ${formatPrice(kampanya.min_sepet_tutari)} sepet`}</small></span>
                <em>{!urunVar ? 'Sepette uygun ürün yok' : eksik > 0 ? `${formatPrice(eksik)} daha ekleyin` : `−${formatPrice(indirim)}`}</em>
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
