import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

export function initEditorialMotion() {
  if (typeof window === 'undefined') return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const progressBar = document.getElementById('scroll-gold-progress');

  if (reducedMotion) {
    // Em modo movimento reduzido, garante que todos os elementos e etapas fiquem visíveis
    document.querySelectorAll('[data-booking-step]').forEach((el) => el.classList.add('is-active'));
    if (progressBar) progressBar.style.transform = 'scaleX(0)';
    return;
  }

  // 1. Fio dourado de progresso de leitura no topo da página
  if (progressBar) {
    gsap.fromTo(
      progressBar,
      { scaleX: 0, transformOrigin: 'left center' },
      {
        scaleX: 1,
        ease: 'none',
        scrollTrigger: {
          trigger: document.documentElement,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.35
        }
      }
    );
  }

  // 2. Entrada imediata cinematográfica do Hero (acima da dobra)
  const heroTargets = document.querySelectorAll('[data-hero-enter]');
  if (heroTargets.length) {
    gsap.from(heroTargets, {
      y: 26,
      opacity: 0,
      duration: 0.9,
      stagger: 0.11,
      ease: 'power3.out',
      clearProps: 'transform,opacity'
    });
  }

  // 3. Vetores SVG line-art dourados desenhados ao vivo com o scroll (bidirecional)
  document.querySelectorAll('[data-motion-svg]').forEach((svg) => {
    const paths = svg.querySelectorAll('[data-draw-path]');
    if (!paths.length) return;

    paths.forEach((path) => {
      if (typeof path.getTotalLength !== 'function') return;
      const length = path.getTotalLength();
      gsap.set(path, {
        strokeDasharray: length,
        strokeDashoffset: length
      });
    });

    gsap.to(paths, {
      strokeDashoffset: 0,
      ease: 'none',
      stagger: 0.12,
      scrollTrigger: {
        trigger: svg,
        start: svg.dataset.svgStart || 'top 90%',
        end: svg.dataset.svgEnd || 'bottom 35%',
        scrub: 0.8
      }
    });
  });

  // 4. Micro-guias editoriais de capítulo (bidirecional: sobe recolhe, desce entra)
  document.querySelectorAll('[data-motion-chapter]').forEach((chapter) => {
    const line = chapter.querySelector('[data-chapter-line]');
    const label = chapter.querySelector('[data-chapter-label]');
    const dot = chapter.querySelector('[data-chapter-dot]');

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: chapter,
        start: 'top 90%',
        end: 'bottom 15%',
        toggleActions: 'play none none reverse'
      }
    });

    if (dot) {
      tl.fromTo(dot, { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.35, ease: 'back.out(2)' }, 0);
    }
    if (line) {
      tl.fromTo(
        line,
        { scaleX: 0, transformOrigin: 'left center' },
        { scaleX: 1, duration: 0.55, ease: 'power3.out' },
        0.05
      );
    }
    if (label) {
      tl.fromTo(label, { x: -12, opacity: 0 }, { x: 0, opacity: 1, duration: 0.45, ease: 'power2.out' }, 0.14);
    }
  });

  // 5. Revelação editorial de títulos e textos por máscara (reanima ao subir e descer)
  document.querySelectorAll('[data-motion-reveal]').forEach((el) => {
    const delay = Number(el.dataset.motionDelay || 0);
    gsap.fromTo(
      el,
      {
        y: 30,
        opacity: 0,
        clipPath: 'inset(0 0 18% 0)'
      },
      {
        y: 0,
        opacity: 1,
        clipPath: 'inset(0 0 0% 0)',
        duration: 0.75,
        delay,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: el,
          start: 'top 89%',
          toggleActions: 'play none none reverse'
        }
      }
    );
  });

  // 6. Divisores horizontais finos desenhados da esquerda para a direita (bidirecional)
  document.querySelectorAll('[data-motion-line]').forEach((line) => {
    gsap.fromTo(
      line,
      { scaleX: 0, transformOrigin: 'left center' },
      {
        scaleX: 1,
        duration: 0.75,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: line,
          start: 'top 92%',
          toggleActions: 'play none none reverse'
        }
      }
    );
  });

  // 7. Grupos escalonados (Destaques do Hero, Pilares do Estúdio, Localização, FAQ, Abas)
  document.querySelectorAll('[data-motion-stagger]').forEach((group) => {
    const items = group.querySelectorAll('[data-motion-item]');
    if (!items.length) return;

    gsap.fromTo(
      items,
      { y: 26, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.65,
        stagger: 0.1,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: group,
          start: 'top 87%',
          toggleActions: 'play none none reverse'
        }
      }
    );
  });

  // 8. Parallax suave em fotos (scrub bidirecional)
  document.querySelectorAll('[data-motion-parallax]').forEach((container) => {
    const media = container.querySelector('img') || container;
    gsap.fromTo(
      media,
      { yPercent: -6, scale: 1.12 },
      {
        yPercent: 6,
        scale: 1.12,
        ease: 'none',
        scrollTrigger: {
          trigger: container,
          start: 'top bottom',
          end: 'bottom top',
          scrub: 0.8
        }
      }
    );
  });

  // 9. Jornada "Como Agendar" (01 -> 02 -> 03)
  // Desktop: pin cirúrgico suave enquanto o fio dourado acende cada etapa
  // Mobile: scrub contínuo sem travar o dedo
  const bookingSection = document.getElementById('como-funciona');
  const timelineFill = document.getElementById('booking-timeline-fill');
  const bookingSteps = Array.from(document.querySelectorAll('[data-booking-step]'));
  const bookingArtPaths = Array.from(document.querySelectorAll('#booking-art-svg [data-art-path]'));

  if (bookingSection && timelineFill && bookingSteps.length) {
    bookingArtPaths.forEach((path) => {
      if (typeof path.getTotalLength !== 'function') return;
      const len = path.getTotalLength();
      gsap.set(path, { strokeDasharray: len, strokeDashoffset: len });
    });

    const syncActiveSteps = (progress) => {
      const thresholds = [0.08, 0.42, 0.74];
      bookingSteps.forEach((step, idx) => {
        const isReached = progress >= (thresholds[idx] ?? 0.8);
        const isCurrent =
          idx === bookingSteps.length - 1
            ? progress >= thresholds[idx]
            : progress >= thresholds[idx] && progress < thresholds[idx + 1];
        step.classList.toggle('is-active', isReached);
        step.classList.toggle('is-current', isCurrent);
      });
    };

    const mm = gsap.matchMedia();

    // Desktop (>= 1024px): Pin cirúrgico cinematográfico
    mm.add('(min-width: 1024px)', () => {
      const pinTl = gsap.timeline({
        scrollTrigger: {
          trigger: bookingSection,
          start: 'top 10%',
          end: '+=110%',
          pin: true,
          scrub: 0.8,
          anticipatePin: 1,
          onUpdate: (self) => syncActiveSteps(self.progress)
        }
      });

      pinTl.fromTo(
        timelineFill,
        { scaleY: 0, transformOrigin: 'top center' },
        { scaleY: 1, ease: 'none', duration: 1 },
        0
      );

      if (bookingArtPaths.length) {
        pinTl.to(
          bookingArtPaths,
          { strokeDashoffset: 0, stagger: 0.14, ease: 'none', duration: 0.85 },
          0.05
        );
      }

      syncActiveSteps(0);
      return () => {
        bookingSteps.forEach((s) => s.classList.remove('is-active', 'is-current'));
      };
    });

    // Mobile / Tablet (< 1024px): Scrub livre sem pin (zero atrito no dedo)
    mm.add('(max-width: 1023px)', () => {
      const mobileTl = gsap.timeline({
        scrollTrigger: {
          trigger: '#booking-timeline',
          start: 'top 78%',
          end: 'bottom 52%',
          scrub: 0.8,
          onUpdate: (self) => syncActiveSteps(self.progress)
        }
      });

      mobileTl.fromTo(
        timelineFill,
        { scaleY: 0, transformOrigin: 'top center' },
        { scaleY: 1, ease: 'none', duration: 1 },
        0
      );

      if (bookingArtPaths.length) {
        mobileTl.to(
          bookingArtPaths,
          { strokeDashoffset: 0, stagger: 0.14, ease: 'none', duration: 0.85 },
          0.05
        );
      }

      syncActiveSteps(0);
      return () => {
        bookingSteps.forEach((s) => s.classList.remove('is-active', 'is-current'));
      };
    });
  }

  // 10. Recalcular posições do ScrollTrigger quando conteúdo dinâmico altera altura da página
  let refreshTimer;
  const scheduleRefresh = () => {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => ScrollTrigger.refresh(), 160);
  };

  window.addEventListener('procedures-loaded', scheduleRefresh);
  window.addEventListener('load', scheduleRefresh);
  document.querySelectorAll('#faq details').forEach((details) => {
    details.addEventListener('toggle', scheduleRefresh);
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initEditorialMotion, { once: true });
} else {
  initEditorialMotion();
}
