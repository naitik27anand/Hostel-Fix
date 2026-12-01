import React, { useEffect, useRef, useState } from 'react';

const NATIVE_TEXT_OR_CONTROL_SELECTOR = [
  'input:not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="file"])',
  'textarea',
  'select',
  'option',
  '[contenteditable="true"]',
  '[contenteditable=""]',
  'iframe',
  '[data-native-cursor]',
  '[data-cursor="native"]',
].join(', ');

const BUTTON_SELECTOR = [
  'button:not(:disabled)',
  '[role="button"]:not([aria-disabled="true"])',
  '.btn-action',
  '.btn-secondary',
  'input[type="submit"]:not(:disabled)',
  'input[type="button"]:not(:disabled)',
  'input[type="reset"]:not(:disabled)',
  '[data-cursor="button"]',
].join(', ');

const CARD_SELECTOR = [
  '.glass-card',
  '.glass-card-hover',
  '.portal-card',
  '.problem-card',
  '.category-card',
  '.dashboard-stat-card',
  '.dashboard-ticket-card',
  '.dashboard-showcase-container',
  '[data-cursor="card"]',
].join(', ');

const CLICKABLE_SELECTOR = [
  'a[href]',
  'summary',
  'label[for]',
  'input[type="checkbox"]:not(:disabled)',
  'input[type="radio"]:not(:disabled)',
  'input[type="file"]:not(:disabled)',
  'input[type="range"]:not(:disabled)',
  '[data-cursor="interactive"]',
].join(', ');

const ACTIVE_HTML_CLASS = 'ai-scanner-cursor-enabled';

/**
 * Resolves the Element at the pointer target safely (handles Text nodes).
 */
const getTargetElement = (target) => {
  if (!target) return null;
  if (target instanceof Element) return target;
  return target.parentElement || null;
};

/**
 * AIRepairCursor
 *
 * Subtle, precision "AI Repair Scanner" custom cursor for HostelFix AI.
 * - Renders only on desktop devices with a fine pointer and no reduced-motion preference.
 * - Uses refs + requestAnimationFrame with idle sleep for zero per-move React re-renders.
 * - Uses delegated events to detect buttons, dashboard cards, clickable links, and native text controls.
 */
const AIRepairCursor = () => {
  const [isEnabled, setIsEnabled] = useState(false);

  const rootRef = useRef(null);
  const ringRef = useRef(null);
  const dotRef = useRef(null);
  const rippleRef = useRef(null);

  const stateRef = useRef({
    visible: false,
    mode: 'default', // 'default' | 'card' | 'button' | 'clickable' | 'hidden'
    pressed: false,
    pointerX: -100,
    pointerY: -100,
    dotX: -100,
    dotY: -100,
    ringX: -100,
    ringY: -100,
    magneticX: 0,
    magneticY: 0,
    activeTarget: null,
    rafId: null,
  });

  // Evaluate environment capabilities (desktop fine pointer, non-touch, no reduced-motion)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }

    const pointerQuery = window.matchMedia('(pointer: fine) and (hover: hover)');
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    let touchOverride = false;

    const evaluate = () => {
      const canEnable = pointerQuery.matches && !motionQuery.matches && !touchOverride;
      setIsEnabled(canEnable);
    };

    const handleTouchStart = () => {
      touchOverride = true;
      evaluate();
    };

    const handlePointerActivity = (e) => {
      if (e.pointerType === 'touch') {
        if (!touchOverride) {
          touchOverride = true;
          evaluate();
        }
      } else if (e.pointerType === 'mouse' && touchOverride) {
        touchOverride = false;
        evaluate();
      }
    };

    evaluate();

    pointerQuery.addEventListener('change', evaluate);
    motionQuery.addEventListener('change', evaluate);
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('pointermove', handlePointerActivity, { passive: true });

    return () => {
      pointerQuery.removeEventListener('change', evaluate);
      motionQuery.removeEventListener('change', evaluate);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('pointermove', handlePointerActivity);
    };
  }, []);

  // Main pointer delegation & GPU-composited RAF tracking loop
  useEffect(() => {
    if (!isEnabled) {
      document.documentElement.classList.remove(ACTIVE_HTML_CLASS);
      return undefined;
    }

    document.documentElement.classList.add(ACTIVE_HTML_CLASS);
    const s = stateRef.current;

    const applyAttributes = () => {
      const rootEl = rootRef.current;
      if (!rootEl) return;
      const effectiveState = !s.visible ? 'hidden' : s.mode;
      if (rootEl.getAttribute('data-state') !== effectiveState) {
        rootEl.setAttribute('data-state', effectiveState);
      }
      const pressedStr = s.pressed ? 'true' : 'false';
      if (rootEl.getAttribute('data-pressed') !== pressedStr) {
        rootEl.setAttribute('data-pressed', pressedStr);
      }
    };

    const updateHoverState = (target, clientX, clientY) => {
      const el = getTargetElement(target);
      if (!el) {
        s.mode = 'default';
        s.activeTarget = null;
        s.magneticX = 0;
        s.magneticY = 0;
        applyAttributes();
        return;
      }

      // 1. Restore native cursor cleanly on text inputs, textareas, selects, editable elements, and iframes
      if (el.isContentEditable || el.closest(NATIVE_TEXT_OR_CONTROL_SELECTOR)) {
        s.mode = 'hidden';
        s.activeTarget = null;
        s.magneticX = 0;
        s.magneticY = 0;
        applyAttributes();
        return;
      }

      // 2. Priority check: explicit buttons and controls inside cards or standalone
      const buttonMatch = el.closest(BUTTON_SELECTOR);
      const cardMatch = el.closest(CARD_SELECTOR);
      const clickableMatch = el.closest(CLICKABLE_SELECTOR);

      if (buttonMatch) {
        const isCardStyled = buttonMatch.matches(CARD_SELECTOR);
        s.mode = isCardStyled ? 'card' : 'button';
        s.activeTarget = buttonMatch;
      } else if (clickableMatch && cardMatch) {
        // If a clickable link/control sits *inside* a card container, prioritize clickable feedback;
        // if the card itself IS the link or is nested inside the link, show card expansion.
        if (cardMatch !== clickableMatch && cardMatch.contains(clickableMatch)) {
          s.mode = 'clickable';
          s.activeTarget = clickableMatch;
        } else {
          s.mode = 'card';
          s.activeTarget = clickableMatch;
        }
      } else if (cardMatch) {
        s.mode = 'card';
        s.activeTarget = cardMatch;
      } else if (clickableMatch) {
        s.mode = 'clickable';
        s.activeTarget = clickableMatch;
      } else {
        s.mode = 'default';
        s.activeTarget = null;
      }

      // Subtle magnetic cursor attraction on compact interactive elements (never shifts DOM layout)
      if (
        s.activeTarget &&
        (s.mode === 'button' || s.mode === 'clickable') &&
        typeof s.activeTarget.getBoundingClientRect === 'function'
      ) {
        const rect = s.activeTarget.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && rect.width <= 360 && rect.height <= 120) {
          const centerX = rect.left + rect.width / 2;
          const centerY = rect.top + rect.height / 2;
          const rawDx = (centerX - clientX) * 0.16;
          const rawDy = (centerY - clientY) * 0.16;
          const maxPull = 5.5;
          s.magneticX = Math.max(-maxPull, Math.min(maxPull, rawDx));
          s.magneticY = Math.max(-maxPull, Math.min(maxPull, rawDy));
        } else {
          s.magneticX = 0;
          s.magneticY = 0;
        }
      } else {
        s.magneticX = 0;
        s.magneticY = 0;
      }

      applyAttributes();
    };

    const tick = () => {
      const targetRingX = s.pointerX + s.magneticX;
      const targetRingY = s.pointerY + s.magneticY;
      const targetDotX = s.pointerX + s.magneticX * 0.35;
      const targetDotY = s.pointerY + s.magneticY * 0.35;

      // Smooth interpolation: crisp dot follow + fluid trailing scanner ring
      s.dotX += (targetDotX - s.dotX) * 0.58;
      s.dotY += (targetDotY - s.dotY) * 0.58;
      s.ringX += (targetRingX - s.ringX) * 0.19;
      s.ringY += (targetRingY - s.ringY) * 0.19;

      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${s.dotX.toFixed(2)}px, ${s.dotY.toFixed(2)}px, 0)`;
      }
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${s.ringX.toFixed(2)}px, ${s.ringY.toFixed(2)}px, 0)`;
      }

      const delta =
        Math.abs(targetRingX - s.ringX) +
        Math.abs(targetRingY - s.ringY) +
        Math.abs(targetDotX - s.dotX) +
        Math.abs(targetDotY - s.dotY);

      if (delta > 0.08 && s.visible) {
        s.rafId = window.requestAnimationFrame(tick);
      } else {
        // Snap final subpixel remainder and sleep RAF loop until next movement
        s.dotX = targetDotX;
        s.dotY = targetDotY;
        s.ringX = targetRingX;
        s.ringY = targetRingY;
        if (dotRef.current) {
          dotRef.current.style.transform = `translate3d(${s.dotX.toFixed(2)}px, ${s.dotY.toFixed(2)}px, 0)`;
        }
        if (ringRef.current) {
          ringRef.current.style.transform = `translate3d(${s.ringX.toFixed(2)}px, ${s.ringY.toFixed(2)}px, 0)`;
        }
        s.rafId = null;
      }
    };

    const ensureRaf = () => {
      if (s.rafId === null) {
        s.rafId = window.requestAnimationFrame(tick);
      }
    };

    const handlePointerMove = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;

      const wasHidden = !s.visible;
      s.pointerX = e.clientX;
      s.pointerY = e.clientY;
      s.visible = true;

      if (wasHidden) {
        // Initialize immediately at pointer coordinates to avoid sweeping in from (-100, -100)
        s.dotX = e.clientX;
        s.dotY = e.clientY;
        s.ringX = e.clientX;
        s.ringY = e.clientY;
      }

      updateHoverState(e.target, e.clientX, e.clientY);
      ensureRaf();
    };

    const handlePointerDown = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;

      s.pointerX = e.clientX;
      s.pointerY = e.clientY;
      s.pressed = true;
      updateHoverState(e.target, e.clientX, e.clientY);

      // Trigger click ripple pulse without React re-renders
      if (s.mode !== 'hidden' && rippleRef.current) {
        const ripple = rippleRef.current;
        ripple.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
        ripple.classList.remove('ai-cursor-ripple-active');
        // Force style flush so rapid consecutive clicks replay cleanly
        void ripple.offsetWidth;
        ripple.classList.add('ai-cursor-ripple-active');
      }

      ensureRaf();
    };

    const handlePointerUp = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      s.pressed = false;
      applyAttributes();
    };

    const handleMouseLeaveDocument = (e) => {
      if (!e.relatedTarget && !e.toElement) {
        s.visible = false;
        s.pressed = false;
        applyAttributes();
      }
    };

    const handleWindowBlur = () => {
      s.visible = false;
      s.pressed = false;
      applyAttributes();
    };

    let scrollRafId = null;
    const handleScrollRefresh = () => {
      if (!s.visible || scrollRafId !== null) return;
      scrollRafId = window.requestAnimationFrame(() => {
        scrollRafId = null;
        if (!s.visible) return;
        const targetAtPoint = document.elementFromPoint(s.pointerX, s.pointerY);
        updateHoverState(targetAtPoint, s.pointerX, s.pointerY);
        ensureRaf();
      });
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('pointerup', handlePointerUp, { passive: true });
    window.addEventListener('scroll', handleScrollRefresh, { passive: true, capture: true });
    document.addEventListener('mouseleave', handleMouseLeaveDocument, { passive: true });
    window.addEventListener('blur', handleWindowBlur, { passive: true });

    return () => {
      document.documentElement.classList.remove(ACTIVE_HTML_CLASS);
      if (s.rafId !== null) {
        window.cancelAnimationFrame(s.rafId);
        s.rafId = null;
      }
      if (scrollRafId !== null) {
        window.cancelAnimationFrame(scrollRafId);
        scrollRafId = null;
      }
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('scroll', handleScrollRefresh, { capture: true });
      document.removeEventListener('mouseleave', handleMouseLeaveDocument);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [isEnabled]);

  if (!isEnabled) {
    return null;
  }

  return (
    <div
      ref={rootRef}
      className="ai-repair-cursor"
      data-state="hidden"
      data-pressed="false"
      aria-hidden="true"
    >
      {/* Click Ripple Pulse */}
      <div ref={rippleRef} className="ai-cursor-ripple-anchor">
        <span className="ai-cursor-ripple-wave" />
      </div>

      {/* Outer AI Scanner Ring */}
      <div ref={ringRef} className="ai-cursor-ring-anchor">
        <div className="ai-cursor-ring">
          {/* Minimal 4-point Precision Scanner Reticle */}
          <svg
            className="ai-cursor-reticle"
            viewBox="0 0 36 36"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M18 1.5V4.5M18 31.5V34.5M1.5 18H4.5M31.5 18H34.5"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeLinecap="round"
            />
          </svg>

          {/* Subtle AI / Repair Micro-Glyph shown on interactive button/link hover */}
          <span className="ai-cursor-glyph">
            <svg
              viewBox="0 0 12 12"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="w-2.5 h-2.5"
            >
              <path
                d="M6 1L7.1 4.2L10.3 5.3L7.1 6.4L6 9.6L4.9 6.4L1.7 5.3L4.9 4.2L6 1Z"
                fill="currentColor"
              />
            </svg>
          </span>
        </div>
      </div>

      {/* Center Precision Dot */}
      <div ref={dotRef} className="ai-cursor-dot-anchor">
        <span className="ai-cursor-dot" />
      </div>
    </div>
  );
};

export default AIRepairCursor;
