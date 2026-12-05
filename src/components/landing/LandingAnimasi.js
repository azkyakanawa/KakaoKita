'use client';
import { useEffect, useLayoutEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { jalankanAnimasi } from '@/lib/animasiLanding';

// Sebelum browser menggambar (saat pindah halaman lewat tautan) agar elemen tidak sempat berkedip.
const useAwal = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

// Tidak menampilkan apa pun; hanya memasang animasi scroll pada landing page.
export default function LandingAnimasi() {
  useAwal(() => {
    const root = document.querySelector('.lp-page');
    if (!root) return undefined;
    try {
      return jalankanAnimasi({ root, gsap, ScrollTrigger });
    } catch {
      // Bila animasi gagal, konten tetap tampil seperti biasa.
      document.documentElement.classList.remove('lp-anim');
      return undefined;
    }
  }, []);
  return null;
}
