// Halaman utama tiap peran setelah login.
export function rumahPeran(role) {
  if (role === 'pengelola') return '/pengelola';
  if (role === 'admin') return '/admin';
  return '/petani';
}
