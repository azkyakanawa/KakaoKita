// Animasi landing page (GSAP + ScrollTrigger).
// Layar lebar: tiga slide setinggi layar yang ditumpuk. Halaman "dipaku" (pin) dan setiap gulir
// menggeser satu slide naik (otomatis berhenti pas di slide, jadi 1 gulir = 1 slide).
// Layar kecil / pengguna memilih "kurangi gerakan": halaman biasa yang bisa digulir.
// Di dua mode yang sama: judul muncul per kata, dan elemen muncul satu per satu.

// Judul yang dipecah per kata, per slide (nomor slide dimulai dari 0).
const JUDUL = [
  ['.lp-h1'],
  ['.lp-cara-head h2', '.lp-about-copy .lp-h3'],
  ['.lp-s3-title'],
];

// Elemen yang muncul berurutan ketika slide-nya tampil. Mudah diubah: tambah/hapus selector di sini.
const ITEM = [
  ['.lp-lead', '.lp-hero-actions > *', '.lp-facts > *'],
  ['.lp-cara-head p', '.lp-step', '.lp-about', '.lp-about-copy > .lp-tag', '.lp-about-copy > p', '.lp-about-photo', '.lp-why', '.lp-why-list > li'],
  ['.lp-trio > *', '.lp-fitur-list > li', '.lp-footer-col'],
];

const MODE_SLIDE = '(min-width: 901px) and (min-height: 600px) and (prefers-reduced-motion: no-preference)';

// Pecah teks elemen menjadi per kata tanpa merusak elemen di dalamnya (mis. <span> berwarna, <br>).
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
  const q = (sel) => Array.from(root.querySelectorAll(sel));
  const slides = q('.lp-slide');
  const menu = q('.lp-menu-item[data-slide]');
  const titik = q('.lp-dots button');
  let pindahKe = () => {}; // diisi sesuai mode
  let geser = null;

  // Tandai menu dan titik penunjuk sesuai slide aktif.
  const tandai = (i, itemMenu) => {
    const pilih = itemMenu || menu.find((m) => Number(m.dataset.slide) === i);
    menu.forEach((m) => m.classList.toggle('active', m === pilih));
    titik.forEach((t) => t.classList.toggle('on', Number(t.dataset.slide) === i));
  };

  // Menu, tombol, dan titik: gulir ke slide tujuan.
  const klik = (e) => {
    const a = e.target.closest('[data-slide]');
    if (!a || !root.contains(a)) return;
    e.preventDefault();
    const i = Number(a.dataset.slide);
    pindahKe(i);
    if (a.classList.contains('lp-menu-item')) tandai(i, a);
  };
  root.addEventListener('click', klik);

  // Siapkan satu slide: judul per kata + elemen tersembunyi; kembalikan fungsi "putar" (sekali jalan).
  function siapkan(i) {
    const slide = slides[i];
    if (!slide) return () => {};
    const kata = [];
    (JUDUL[i] || []).forEach((sel) => {
      Array.from(slide.querySelectorAll(sel)).forEach((el) => {
        const { isi, pulihkan } = pecahKata(el);
        pulihan.push(pulihkan);
        if (isi.length) { gsap.set(isi, { yPercent: 115 }); kata.push(isi); }
        // Judul sudah disembunyikan lewat CSS; tampilkan wadahnya, kata-katanya yang masih tertutup topeng.
        gsap.set(el, { autoAlpha: 1 });
      });
    });
    const target = [];
    (ITEM[i] || []).forEach((sel) => {
      Array.from(slide.querySelectorAll(sel)).forEach((el) => { if (!target.includes(el)) target.push(el); });
    });
    if (target.length) gsap.set(target, { autoAlpha: 0, y: 36 });

    let sudah = false;
    return () => {
      if (sudah) return;
      sudah = true;
      const tl = gsap.timeline();
      kata.forEach((isi, n) => tl.to(isi, { yPercent: 0, duration: 0.8, ease: 'power3.out', stagger: 0.09 }, n * 0.25));
      if (target.length) {
        tl.to(target, {
          autoAlpha: 1, y: 0, duration: 0.7, ease: 'power2.out', stagger: 0.12,
          clearProps: 'transform,opacity,visibility',
        }, kata.length ? 0.35 : 0);
      }
    };
  }

  // ===== Layar lebar: tumpukan slide + pin =====
  mm.add(MODE_SLIDE, () => {
    const deck = q('.lp-deck')[0];
    if (!deck || slides.length < 2) { html.classList.remove('lp-anim', 'lp-deck-on'); return undefined; }
    const putar = slides.map((_, i) => siapkan(i));

    // Posisi awal: slide 2 dan seterusnya menunggu di bawah layar.
    slides.forEach((s, i) => gsap.set(s, { yPercent: i === 0 ? 0 : 100, autoAlpha: 1, zIndex: i + 1 }));
    const gambar = q('.lp-hero-img');

    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: deck,
        start: 'top top',
        end: () => `+=${(slides.length - 1) * window.innerHeight}`,
        pin: true,
        scrub: 0.6,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        snap: { snapTo: 'labels', directional: false, duration: { min: 0.25, max: 0.7 }, delay: 0.04, ease: 'power2.inOut' },
        onUpdate: (self) => {
          const p = self.progress * (slides.length - 1);
          const idx = Math.round(p);
          tandai(idx);
          // Putar animasi isi slide begitu slide itu mulai masuk.
          slides.forEach((_, i) => { if (p > i - 0.55) putar[i](); });
        },
      },
    });
    slides.forEach((s, i) => {
      if (i === 0) { tl.addLabel('s0'); return; }
      tl.to(s, { yPercent: 0, duration: 1 }, `s${i - 1}+=0`);
      tl.to(slides[i - 1], { yPercent: -14, duration: 1 }, '<');
      if (i === 1 && gambar.length) tl.to(gambar, { scale: 1.12, duration: 1 }, '<');
      tl.addLabel(`s${i}`);
    });

    const st = tl.scrollTrigger;
    pindahKe = (i) => {
      const dari = st.start;
      const sampai = st.end;
      const y = dari + ((sampai - dari) * i) / (slides.length - 1);
      // Gulir halus ke slide tujuan; dihentikan bila pengguna mulai menggulir sendiri.
      const posisi = { y: window.scrollY };
      geser?.kill();
      geser = gsap.to(posisi, {
        y, duration: 0.9, ease: 'power2.inOut', overwrite: true,
        onUpdate: () => window.scrollTo(0, posisi.y),
      });
    };
    const henti = () => geser?.kill();
    window.addEventListener('wheel', henti, { passive: true });
    window.addEventListener('touchstart', henti, { passive: true });

    putar[0](); // slide pertama langsung tampil
    tandai(0);
    html.classList.remove('lp-anim');

    const segarkan = () => ScrollTrigger.refresh();
    window.addEventListener('load', segarkan);
    const t = setTimeout(segarkan, 1200);
    return () => {
      window.removeEventListener('load', segarkan);
      clearTimeout(t);
      window.removeEventListener('wheel', henti);
      window.removeEventListener('touchstart', henti);
      geser?.kill();
      pindahKe = () => {};
    };
  });

  // ===== Layar kecil / tinggi layar pendek: halaman biasa, elemen muncul saat digulir =====
  mm.add('(prefers-reduced-motion: no-preference) and (max-width: 900px), (prefers-reduced-motion: no-preference) and (max-height: 599px)', () => {
    html.classList.remove('lp-deck-on');
    const putar = slides.map((_, i) => siapkan(i));
    slides.forEach((s, i) => {
      ScrollTrigger.create({
        trigger: s, start: i === 0 ? 'top 92%' : 'top 70%', once: true,
        onEnter: () => putar[i](),
        onToggle: (self) => { if (self.isActive) tandai(i); },
      });
      ScrollTrigger.create({ trigger: s, start: 'top 45%', end: 'bottom 45%', onToggle: (self) => { if (self.isActive) tandai(i); } });
    });
    pindahKe = (i) => slides[i]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    tandai(0);
    html.classList.remove('lp-anim');
    const segarkan = () => ScrollTrigger.refresh();
    window.addEventListener('load', segarkan);
    const t = setTimeout(segarkan, 1200);
    return () => { window.removeEventListener('load', segarkan); clearTimeout(t); pindahKe = () => {}; };
  });

  // ===== Pengguna memilih "kurangi gerakan": semua langsung tampil =====
  mm.add('(prefers-reduced-motion: reduce)', () => {
    html.classList.remove('lp-anim', 'lp-deck-on');
    pindahKe = (i) => slides[i]?.scrollIntoView({ block: 'start' });
  });

  return () => {
    root.removeEventListener('click', klik);
    mm.revert();
    pulihan.forEach((f) => f());
    html.classList.remove('lp-anim', 'lp-deck-on');
  };
}
