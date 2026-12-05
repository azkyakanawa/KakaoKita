// Animasi scroll untuk landing page (GSAP + ScrollTrigger).
// Dipisah dari komponen React agar mudah diuji dan diubah.
//   - Judul: muncul per kata (naik dari balik "topeng" saat di-scroll).
//   - Elemen: muncul satu per satu (berurutan) saat bagian halamannya terlihat.
// Semua animasi hanya berjalan sekali dan dimatikan bila pengguna memilih "kurangi gerakan".

// Judul yang dipecah per kata.
const JUDUL = [
  '.lp-tagline',
  '.lp-about .lp-h2',
  '.lp-why-title span',
  '.lp-contact-head h2',
  '.lp-contact-mob .lp-h2',
];

// Satu grup = satu bagian halaman. `items` muncul berurutan ketika `trigger` terlihat.
// Mudah diubah: tambah/hapus selector di sini.
const GRUP = [
  { trigger: '.lp-hero-inner', start: 'top 92%', items: ['.lp-h1', '.lp-lead', '.lp-hero-actions > *', '.lp-hero-pods'] },
  { trigger: '.lp-stats', items: ['.lp-stats > *'] },
  { trigger: '.lp-about', items: ['.lp-about', '.lp-about-copy > .lp-tag', '.lp-about-copy > p', '.lp-about-copy > .lp-btn', '.lp-about-photo'] },
  { trigger: '.lp-why', items: ['.lp-why', '.lp-why-list > li'] },
  {
    trigger: '.lp-contact',
    items: [
      '.lp-contact-head', '.lp-contact-body > p', '.lp-contact-body li', '.lp-contact-art',
      '.lp-contact-mob-copy > .lp-tag', '.lp-contact-mob-copy > p', '.lp-contact-mob-copy li', '.lp-contact-mob-art',
    ],
  },
];

// Pecah teks elemen menjadi per kata tanpa merusak elemen di dalamnya (mis. <span> berwarna).
function pecahKata(el) {
  const asli = el.innerHTML;
  const label = el.textContent.trim().replace(/\s+/g, ' ');
  const isi = [];
  const jalan = (node) => {
    Array.from(node.childNodes).forEach((n) => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach((s) => {
          if (!s) return;
          if (/^\s+$/.test(s)) { frag.appendChild(document.createTextNode(' ')); return; }
          const luar = document.createElement('span');
          luar.className = 'lp-kata';
          luar.setAttribute('aria-hidden', 'true');
          const dalam = document.createElement('span');
          dalam.className = 'lp-kata-isi';
          dalam.textContent = s;
          luar.appendChild(dalam);
          frag.appendChild(luar);
          isi.push(dalam);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1) jalan(n);
    });
  };
  jalan(el);
  el.setAttribute('aria-label', label); // pembaca layar membaca judul utuh, bukan per kata
  return { isi, pulihkan: () => { el.innerHTML = asli; el.removeAttribute('aria-label'); } };
}

export function jalankanAnimasi({ root, gsap, ScrollTrigger }) {
  gsap.registerPlugin(ScrollTrigger);
  const html = document.documentElement;
  const pulihan = [];
  const mm = gsap.matchMedia();

  mm.add('(prefers-reduced-motion: no-preference)', () => {
    const q = (sel) => Array.from(root.querySelectorAll(sel));

    // 1) Judul per kata
    JUDUL.forEach((sel) => {
      q(sel).forEach((el) => {
        const { isi, pulihkan } = pecahKata(el);
        pulihan.push(pulihkan);
        if (!isi.length) return;
        gsap.set(isi, { yPercent: 115 });
        ScrollTrigger.create({
          trigger: el,
          start: 'top 88%',
          once: true,
          onEnter: () => gsap.to(isi, { yPercent: 0, duration: 0.8, ease: 'power3.out', stagger: 0.09 }),
        });
      });
    });

    // 2) Elemen muncul satu per satu
    GRUP.forEach(({ trigger, items, start = 'top 80%' }) => {
      const pemicu = q(trigger)[0];
      if (!pemicu) return;
      const target = [];
      items.forEach((sel) => q(sel).forEach((el) => { if (!target.includes(el)) target.push(el); }));
      if (!target.length) return;
      gsap.set(target, { autoAlpha: 0, y: 36 });
      ScrollTrigger.create({
        trigger: pemicu,
        start,
        once: true,
        onEnter: () => gsap.to(target, {
          autoAlpha: 1, y: 0, duration: 0.7, ease: 'power2.out', stagger: 0.14, delay: 0.1, clearProps: 'transform,opacity,visibility',
        }),
      });
    });

    // Gambar dan kartu harga bisa mengubah tinggi halaman setelah dimuat.
    const segarkan = () => ScrollTrigger.refresh();
    window.addEventListener('load', segarkan);
    const t = setTimeout(segarkan, 1200);

    // Setelah posisi awal terpasang, lepaskan penyembunyi sementara dari <html>.
    html.classList.remove('lp-anim');
    return () => { window.removeEventListener('load', segarkan); clearTimeout(t); };
  });

  // Pengguna memilih "kurangi gerakan": semua langsung tampil, tanpa animasi.
  mm.add('(prefers-reduced-motion: reduce)', () => { html.classList.remove('lp-anim'); });

  return () => {
    mm.revert();
    pulihan.forEach((f) => f());
    html.classList.remove('lp-anim');
  };
}
