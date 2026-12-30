import { Landmark } from 'lucide-react'
import type { BankDetails } from '../lib/payment-methods'
import { CopyButton } from './OrderStatus'

export default function BankTransferDetails({ details, reference, hint }: { details: BankDetails; reference?: string; hint?: string }) {
  const rows = [['Banka', details.bank_name], ['Hesap sahibi', details.account_name], ['IBAN', details.iban], ['Hesap no', details.account_no], ['Transfer açıklaması', reference]].filter(([, value]) => value)
  return <div className="bank">
    <b><Landmark size={18} aria-hidden="true" />Havale / EFT hesap bilgileri</b>
    <dl>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd className="select-all">{value}</dd></div>)}</dl>
    {details.iban && <CopyButton text={details.iban} label="IBAN’ı kopyala" />}
    <p className="hint">{hint ?? `${reference ? 'Açıklamaya sipariş numaranızı yazın. ' : ''}Ödemeniz hesabımıza ulaşıp onaylandıktan sonra siparişiniz hazırlanır.`}</p>
  </div>
}
