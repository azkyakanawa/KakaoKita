// Mesin sinkronisasi: mengunggah draft offline ke Supabase, satu per satu.
// Dibuat tanpa ketergantungan ke tampilan agar mudah diuji (db, supabase, dll. diberikan dari luar).
//
// Bentuk satu item antrean:
//   { id, tipe: 'panen' | 'petani' | 'lahan', userId, dibuat, status: 'menunggu' | 'gagal',
//     pesan, data, foto?, userIdBaru? }
//   - id dibuat di perangkat (UUID) dan dipakai sebagai id baris di database, sehingga
//     mengunggah ulang draft yang sama tidak membuat data ganda.
//   - panen dan lahan boleh menunjuk petani yang masih draft lewat data.petani_ref (id item petani);
//     setelah petani itu terunggah, referensinya diganti dengan id akun yang sebenarnya.
import { errorJaringan } from './offline';

let berjalan = false;

const SUDAH_ADA = '23505'; // duplicate key: draft ini sebenarnya sudah pernah terunggah

class Tunda extends Error {}      // menunggu draft lain (mis. petani) selesai dulu
class Permanen extends Error {}   // ditolak server: tidak akan berhasil bila dicoba lagi apa adanya

export function klasifikasi(e) {
  const pesan = String(e?.message || e || 'Terjadi kesalahan.');
  const status = Number(e?.status ?? e?.statusCode) || 0;
  if (e instanceof Tunda) return { jenis: 'tunda', pesan };
  if (e instanceof Permanen) return { jenis: 'permanen', pesan };
  if (errorJaringan(e)) return { jenis: 'jaringan', pesan: 'Tidak ada koneksi internet.' };
  if (status === 401 || e?.code === 'PGRST301' || /jwt expired|invalid jwt|not authenticated/i.test(pesan)) {
    return { jenis: 'sesi', pesan: 'Sesi login berakhir. Masuk ulang agar draft bisa diunggah.' };
  }
  if (status === 429 || status >= 500) return { jenis: 'sementara', pesan: 'Server sedang sibuk. Akan dicoba lagi otomatis.' };
  if (e?.code === '42501' || /row-level security|permission denied/i.test(pesan)) {
    return { jenis: 'permanen', pesan: 'Ditolak: akun tidak punya izin untuk data ini (atau petaninya bukan anggota koperasi ini).' };
  }
  if (/already registered|already been registered/i.test(pesan)) {
    return { jenis: 'permanen', pesan: 'Email ini sudah terdaftar. Hapus draft ini, lalu cari petaninya di daftar anggota.' };
  }
  return { jenis: 'permanen', pesan };
}

async function petaniId(item, db) {
  const d = item.data;
  if (d.petani_id) return d.petani_id;
  if (!d.petani_ref) throw new Permanen('Petani untuk draft ini tidak diketahui.');
  const induk = (await db.semua()).find((x) => x.id === d.petani_ref);
  if (!induk) throw new Permanen('Draft petani untuk data ini sudah dihapus.');
  if (induk.userIdBaru && induk.status !== 'gagal') {
    // petani sudah dibuat tetapi langkah terakhirnya belum selesai: tunggu
    throw new Tunda('Menunggu petani selesai diunggah.');
  }
  throw new Tunda(induk.status === 'gagal' ? 'Draft petaninya gagal diunggah. Perbaiki atau hapus dulu.' : 'Menunggu petani selesai diunggah.');
}

const PENANGAN = {
  async panen(item, { db, supabase }) {
    const d = item.data;
    const { error } = await supabase.from('harvests').insert({
      id: item.id,
      petani_id: await petaniId(item, db),
      tanggal: d.tanggal,
      berat_kg: Number(d.berat_kg),
      kualitas: d.kualitas,
      sumber: d.sumber || 'admin',
    });
    if (error && error.code !== SUDAH_ADA) throw error;
  },

  async lahan(item, { db, supabase }) {
    const d = item.data;
    const pid = await petaniId(item, db);
    let foto_url = null;
    let foto_path = null;
    if (item.foto) {
      // Nama file memakai id draft, jadi mengunggah ulang menimpa file yang sama (tidak dobel).
      const path = `${pid}/${item.id}.jpg`;
      const up = await supabase.storage.from('lahan').upload(path, item.foto, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: true });
      if (up.error) throw up.error;
      foto_path = path;
      foto_url = supabase.storage.from('lahan').getPublicUrl(path).data.publicUrl;
    }
    const { error } = await supabase.from('lands').insert({
      id: item.id,
      petani_id: pid,
      nama: d.nama,
      desa: d.desa || null,
      kecamatan: d.kecamatan || null,
      luas_ha: Number(d.luas_ha),
      status: d.status || 'aktif',
      jenis_dokumen: d.jenis_dokumen || null,
      nomor_dokumen: d.nomor_dokumen || null,
      catatan: d.catatan || null,
      foto_url,
      foto_path,
    });
    if (error && error.code !== SUDAH_ADA) {
      // ditolak server (bukan putus jaringan): buang foto yang sudah terlanjur terunggah
      if (foto_path && !errorJaringan(error)) await supabase.storage.from('lahan').remove([foto_path]).catch(() => {});
      throw error;
    }
  },

  async petani(item, { db, supabase, buatKlienSementara }) {
    const d = item.data;
    let uid = item.userIdBaru;
    if (!uid) {
      // Akun dibuat lewat klien sementara agar sesi admin tidak tertimpa.
      const { data, error } = await buatKlienSementara().auth.signUp({
        email: d.email,
        password: d.password,
        options: { data: { nama: d.nama, kontak: d.kontak || '', koperasi_id: d.koperasi_id } },
      });
      if (error) throw error;
      if (!data.user || (data.user.identities && data.user.identities.length === 0)) {
        throw new Permanen('Email ini sudah terdaftar. Hapus draft ini, lalu cari petaninya di daftar anggota.');
      }
      uid = data.user.id;
      await db.ubah(item.id, { userIdBaru: uid }); // ingat: jangan membuat akun yang sama dua kali
    }
    const { error } = await supabase.from('profiles')
      .update({ sapaan: d.sapaan || null, alamat: d.alamat || null, is_active: true, menunggu: false })
      .eq('id', uid);
    if (error) throw error;
    // sambungkan draft panen/lahan yang menunjuk petani ini
    for (const x of await db.semua()) {
      if (x.data?.petani_ref === item.id) await db.ubah(x.id, { data: { ...x.data, petani_id: uid, petani_ref: null } });
    }
  },
};

const dikunci = new Set(); // id item yang sedang diproses (mencegah pengiriman ganda)

// Memproses satu item. Hasil: 'ok' | 'dilewati' | 'permanen' | 'tunda' | 'jaringan' | 'sesi' | 'sementara'
async function proses(item, ctx) {
  if (dikunci.has(item.id)) return { hasil: 'dilewati' };
  dikunci.add(item.id);
  try {
    const penangan = PENANGAN[item.tipe];
    if (!penangan) throw new Permanen('Jenis draft tidak dikenal.');
    await penangan(item, ctx);
    await ctx.db.hapus(item.id);
    return { hasil: 'ok' };
  } catch (e) {
    const k = klasifikasi(e);
    return { hasil: k.jenis, pesan: k.pesan };
  } finally {
    dikunci.delete(item.id);
  }
}

// Dipakai form: simpan sebagai draft dulu (aman bila sinyal putus), lalu coba kirim langsung bila online.
//   'terkirim' : sudah masuk database
//   'draft'    : tersimpan di perangkat, akan diunggah otomatis saat online
//   'ditolak'  : ditolak server (mis. data tidak valid); draft dibuang dan pesannya ditampilkan di form
export async function kirimSatu({ db, supabase, buatKlienSementara, item }) {
  await db.tambah(item);
  const online = typeof navigator === 'undefined' || navigator.onLine !== false;
  if (!online) return { status: 'draft' };
  const r = await proses(item, { db, supabase, buatKlienSementara });
  if (r.hasil === 'ok') return { status: 'terkirim' };
  if (r.hasil === 'permanen') {
    const segar = (await db.semua()).find((x) => x.id === item.id);
    if (segar?.userIdBaru) {
      // akun petani sudah terlanjur dibuat: simpan sebagai gagal agar tidak hilang
      await db.ubah(item.id, { status: 'gagal', pesan: r.pesan });
      return { status: 'draft', pesan: r.pesan };
    }
    await db.hapus(item.id);
    return { status: 'ditolak', pesan: r.pesan };
  }
  return { status: 'draft', pesan: r.pesan };
}

// Mengunggah semua draft milik userId. Berhenti di kesalahan jaringan/sesi/server sibuk,
// draft yang ditolak server ditandai 'gagal' (tidak dicoba ulang otomatis).
export async function jalankanSinkron({ db, supabase, buatKlienSementara, userId, kemajuan }) {
  const hasil = { berhasil: 0, gagal: 0, menunggu: 0, berhenti: null };
  if (berjalan) return { ...hasil, sibuk: true };
  berjalan = true;
  const ctx = { db, supabase, buatKlienSementara };
  try {
    for (const tahap of ['petani', 'lainnya']) {
      const daftar = (await db.semua()).filter((i) => i.userId === userId && i.status !== 'gagal'
        && (tahap === 'petani' ? i.tipe === 'petani' : i.tipe !== 'petani'));
      for (const item of daftar) {
        const r = await proses(item, ctx);
        if (r.hasil === 'ok') { hasil.berhasil += 1; kemajuan?.(hasil); }
        else if (r.hasil === 'permanen') { await db.ubah(item.id, { status: 'gagal', pesan: r.pesan }); hasil.gagal += 1; }
        else if (r.hasil === 'tunda') { await db.ubah(item.id, { pesan: r.pesan }); hasil.menunggu += 1; }
        else if (r.hasil !== 'dilewati') { hasil.berhenti = { jenis: r.hasil, pesan: r.pesan }; return hasil; }
      }
    }
    return hasil;
  } finally {
    berjalan = false;
  }
}
