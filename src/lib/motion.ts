import gsap from 'gsap';

export function isReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function isFinePointer(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

/**
 * 1. Stagger In entrance (GSAP Demo style)
 */
export function animateStaggerIn(
  targets: gsap.TweenTarget,
  options?: gsap.TweenVars
) {
  if (isReducedMotion()) {
    gsap.set(targets, { opacity: 1, y: 0 });
    return;
  }
  return gsap.fromTo(
    targets,
    { opacity: 0, y: 16, scale: 0.98, ...options?.from },
    {
      opacity: 1,
      y: 0,
      scale: 1,
      duration: 0.45,
      stagger: 0.05,
      ease: 'power3.out',
      ...options,
    }
  );
}

/**
 * 2. Magnetic Button effect (GSAP UI component showcase)
 * Pulls the button subtly towards cursor coordinates
 */
export function initMagneticEffect(element: HTMLElement, strength = 0.3) {
  if (isReducedMotion() || !isFinePointer()) return () => {};

  const onMouseMove = (e: MouseEvent) => {
    const rect = element.getBoundingClientRect();
    const x = e.clientX - (rect.left + rect.width / 2);
    const y = e.clientY - (rect.top + rect.height / 2);

    gsap.to(element, {
      x: x * strength,
      y: y * strength,
      duration: 0.4,
      ease: 'power2.out',
    });
  };

  const onMouseLeave = () => {
    gsap.to(element, {
      x: 0,
      y: 0,
      duration: 0.7,
      ease: 'elastic.out(1, 0.3)',
    });
  };

  element.addEventListener('mousemove', onMouseMove);
  element.addEventListener('mouseleave', onMouseLeave);

  return () => {
    element.removeEventListener('mousemove', onMouseMove);
    element.removeEventListener('mouseleave', onMouseLeave);
    gsap.killTweensOf(element);
  };
}

/**
 * 3. 3D Tilt effect for cards
 * Dynamically rotates card based on mouse position over it
 */
export function initTiltEffect(element: HTMLElement, maxTilt = 8) {
  if (isReducedMotion() || !isFinePointer()) return () => {};

  // Set transform perspective context
  element.style.transformStyle = 'preserve-3d';

  const onMouseMove = (e: MouseEvent) => {
    element.style.willChange = 'transform';
    const rect = element.getBoundingClientRect();
    // Calculate normalized position (-1 to 1)
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;

    // Calculate rotation
    const tiltX = (y - 0.5) * maxTilt * -1; // invert Y for natural tilt
    const tiltY = (x - 0.5) * maxTilt;

    gsap.to(element, {
      rotationX: tiltX,
      rotationY: tiltY,
      scale: 1.02,
      duration: 0.4,
      ease: 'power2.out',
    });
  };

  const onMouseLeave = () => {
    gsap.to(element, {
      rotationX: 0,
      rotationY: 0,
      scale: 1,
      duration: 0.6,
      ease: 'power3.out',
      onComplete: () => {
        element.style.willChange = '';
      },
    });
  };

  element.addEventListener('mousemove', onMouseMove);
  element.addEventListener('mouseleave', onMouseLeave);

  return () => {
    element.removeEventListener('mousemove', onMouseMove);
    element.removeEventListener('mouseleave', onMouseLeave);
    gsap.killTweensOf(element);
    element.style.willChange = '';
  };
}
