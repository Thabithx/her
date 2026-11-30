import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ROMANTIC_QUOTES } from '../../data/memories';

interface RomanticMessagesOverlayProps {
  visible: boolean;
  dimmed: boolean;
}

interface FloatingQuoteInstance {
  uid: number;
  text: string;
  startX: number; // %
  startY: number; // %
  driftX: number; // px
  driftY: number; // px
  swayX: number; // px
  swayY: number; // px
  rotStart: number; // deg
  rotEnd: number; // deg
  scale: number;
  peakOpacity: number;
  durationSec: number;
}

const MAX_ACTIVE_QUOTES = 6;
const SPAWN_INTERVAL_MS = 1850;

function pickNonCrowdedPoint(
  existing: FloatingQuoteInstance[],
  isMobile: boolean,
): { x: number; y: number } {
  const minX = isMobile ? 16 : 11;
  const maxX = isMobile ? 84 : 89;
  const minY = isMobile ? 12 : 11;
  const maxY = isMobile ? 88 : 89;

  let best = {
    x: minX + Math.random() * (maxX - minX),
    y: minY + Math.random() * (maxY - minY),
  };
  let bestDist = -1;

  for (let attempt = 0; attempt < 14; attempt++) {
    const cx = minX + Math.random() * (maxX - minX);
    const cy = minY + Math.random() * (maxY - minY);
    let nearest = 999;
    for (const q of existing) {
      const d = Math.hypot(cx - q.startX, cy - q.startY);
      if (d < nearest) nearest = d;
    }
    if (nearest > bestDist) {
      bestDist = nearest;
      best = { x: cx, y: cy };
    }
    if (nearest >= 24) break;
  }

  return best;
}

export const RomanticMessagesOverlay: React.FC<RomanticMessagesOverlayProps> = ({
  visible,
  dimmed,
}) => {
  const [quotes, setQuotes] = useState<FloatingQuoteInstance[]>([]);
  const uidRef = useRef(1);
  const quoteIdxRef = useRef(0);
  const quotesRef = useRef<FloatingQuoteInstance[]>([]);
  quotesRef.current = quotes;

  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!visible) {
      setQuotes([]);
      return undefined;
    }

    const spawnQuote = () => {
      const cur = quotesRef.current;
      if (cur.length >= MAX_ACTIVE_QUOTES) return;

      const text = ROMANTIC_QUOTES[quoteIdxRef.current % ROMANTIC_QUOTES.length];
      quoteIdxRef.current += 1;

      const pos = pickNonCrowdedPoint(cur, isMobile);
      const upwardBias = Math.random() < 0.55;
      const sideDir = Math.random() < 0.5 ? -1 : 1;

      const driftX = upwardBias
        ? (Math.random() - 0.5) * 44
        : sideDir * (42 + Math.random() * 52);
      const driftY = upwardBias
        ? -(48 + Math.random() * 56)
        : (Math.random() - 0.5) * 34;

      const rotStart = (Math.random() - 0.5) * 7;
      const rotEnd = rotStart + (Math.random() - 0.5) * 4;

      const durationSec = 7.8 + Math.random() * 3.8;
      const uid = uidRef.current++;

      const nextQuote: FloatingQuoteInstance = {
        uid,
        text,
        startX: pos.x,
        startY: pos.y,
        driftX,
        driftY,
        swayX: (Math.random() - 0.5) * 20,
        swayY: (Math.random() - 0.5) * 16,
        rotStart,
        rotEnd,
        scale: (isMobile ? 0.86 : 0.92) + Math.random() * 0.22,
        peakOpacity: 0.66 + Math.random() * 0.26,
        durationSec,
      };

      setQuotes((prev) => [...prev, nextQuote]);

      window.setTimeout(() => {
        setQuotes((prev) => prev.filter((item) => item.uid !== uid));
      }, durationSec * 1000 + 250);
    };

    // Stagger initial trio gently, then introduce new quotes continuously
    const t0 = window.setTimeout(spawnQuote, 350);
    const t1 = window.setTimeout(spawnQuote, 1250);
    const interval = window.setInterval(spawnQuote, SPAWN_INTERVAL_MS);

    return () => {
      window.clearTimeout(t0);
      window.clearTimeout(t1);
      window.clearInterval(interval);
    };
  }, [visible, isMobile]);

  return (
    <div
      aria-hidden={!visible}
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        overflow: 'hidden',
        opacity: dimmed ? 0.16 : 1,
        transition: 'opacity 0.55s ease',
      }}
    >
      <AnimatePresence>
        {visible &&
          quotes.map((q) => (
            <motion.div
              key={q.uid}
              initial={{
                opacity: 0,
                x: 0,
                y: 10,
                scale: q.scale * 0.92,
                rotate: q.rotStart,
              }}
              animate={{
                opacity: [0, q.peakOpacity, q.peakOpacity * 0.92, 0],
                x: [0, q.driftX * 0.45 + q.swayX, q.driftX * 0.82 - q.swayX * 0.5, q.driftX],
                y: [10, q.driftY * 0.35 + q.swayY, q.driftY * 0.72 - q.swayY * 0.4, q.driftY],
                scale: [q.scale * 0.92, q.scale, q.scale * 1.02, q.scale * 0.98],
                rotate: [q.rotStart, (q.rotStart + q.rotEnd) * 0.5, q.rotEnd],
              }}
              transition={{
                duration: q.durationSec,
                times: [0, 0.24, 0.76, 1],
                ease: 'easeInOut',
              }}
              style={{
                position: 'absolute',
                left: `${q.startX}%`,
                top: `${q.startY}%`,
                transform: 'translate(-50%, -50%)',
                maxWidth: isMobile ? '66vw' : '26ch',
              }}
            >
              <p className="romantic-quote-text">{q.text}</p>
            </motion.div>
          ))}
      </AnimatePresence>
    </div>
  );
};
