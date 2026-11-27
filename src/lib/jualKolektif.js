// Perhitungan Jual Kolektif (sama dengan fungsi harga_bersih_jual di supabase/jual_kolektif.sql):
//   harga bersih/kg = (harga jual x (1 - susut%) - ongkir - biaya lain) x (1 - potongan koperasi%)
//   bagian petani   = harga bersih/kg x berat setoran
const n = (v) => Number(v) || 0;

export const STATUS = {
  dibuka: { label: 'Dibuka', kelas: 'buka', ket: 'Menerima setoran petani' },
  dikirim: { label: 'Dikirim', kelas: 'kirim', ket: 'Kakao sedang dikirim ke pembeli' },
  selesai: { label: 'Selesai', kelas: 'selesai', ket: 'Penjualan selesai' },
  batal: { label: 'Batal', kelas: 'batal', ket: 'Penjualan dibatalkan' },
};

export function hargaBersih(s) {
  if (!s) return 0;
  const sebelumPotongan = n(s.harga_jual_per_kg) * (1 - n(s.susut_persen) / 100)
    - n(s.ongkir_per_kg) - n(s.biaya_lain_per_kg);
  return Math.max(sebelumPotongan * (1 - n(s.potongan_persen) / 100), 0);
}

// Ringkasan satu batch beserta bagian tiap petani.
export function hitungBatch(s, items = []) {
  const bersih = hargaBersih(s);
  const totalKg = items.reduce((a, i) => a + n(i.berat_kg), 0);
  const bruto = n(s?.harga_jual_per_kg) * totalKg;
  const potonganKoperasi = (() => {
    const sebelum = n(s?.harga_jual_per_kg) * (1 - n(s?.susut_persen) / 100) - n(s?.ongkir_per_kg) - n(s?.biaya_lain_per_kg);
    return Math.max(sebelum, 0) * (n(s?.potongan_persen) / 100) * totalKg;
  })();
  const rincian = items.map((i) => ({
    ...i,
    bagian: bersih * n(i.berat_kg),
    persen: totalKg > 0 ? (n(i.berat_kg) / totalKg) * 100 : 0,
  }));
  const totalPetani = bersih * totalKg;
  const lokal = s?.harga_lokal_per_kg == null || s.harga_lokal_per_kg === '' ? null : n(s.harga_lokal_per_kg);
  return {
    bersih,
    totalKg,
    bruto,
    potonganKoperasi,
    totalPetani,
    sudahDibayar: rincian.filter((r) => r.dibayar).reduce((a, r) => a + r.bagian, 0),
    rincian,
    lokal,
    selisihPerKg: lokal == null ? null : bersih - lokal,
    tambahanTotal: lokal == null ? null : (bersih - lokal) * totalKg,
  };
}
