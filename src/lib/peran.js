// Halaman utama tiap peran setelah login. Super admin memakai dashboard admin.
export function rumahPeran(role) {
  if (role === 'admin' || role === 'superadmin') return '/admin';
  return '/petani';
}

// Apakah peran ini boleh membuka halaman untuk peran `halaman`?
export function bolehMasuk(role, halaman) {
  if (halaman === 'admin') return role === 'admin' || role === 'superadmin';
  return role === halaman;
}
