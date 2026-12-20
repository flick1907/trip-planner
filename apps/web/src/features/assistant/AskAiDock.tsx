import { Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useDestinations } from '@/features/destinations/api';
import { useItinerary } from '@/features/itinerary/api';
import { useAssistant } from './api';
import { AssistantPanel } from './AssistantPanel';

/** Floating AI Planner on every trip page (same private thread and per-user credits as the itinerary panel). */
export function AskAiDock({ tripId }: { tripId: string }) {
  const [open, setOpen] = useState(false);
  const thread = useAssistant(tripId);
  const it = useItinerary(tripId);
  const dests = useDestinations(tripId);
  const credits = thread.data?.credits;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (thread.data && !thread.data.available) return null;
  return (
    <>
      <motion.button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        whileHover={{ y: -3 }}
        whileTap={{ scale: 0.95 }}
        transition={{ type: 'spring', stiffness: 400, damping: 26, delay: 0.6 }}
        className="fixed right-5 bottom-5 z-40 inline-flex h-12 items-center gap-2 rounded-full bg-ink pr-4 pl-2 text-[14px] font-medium text-white shadow-lift"
      >
        <span className="relative grid size-8 place-items-center">
          <motion.span
            aria-hidden
            className="absolute inset-0 rounded-full"
            style={{
              background: 'conic-gradient(from 0deg, #c98b5e, #5f7d6b, #4b6a88, #f3d7c2, #c98b5e)',
            }}
            animate={{ rotate: 360 }}
            transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
          />
          <span className="absolute inset-[3px] rounded-full bg-ink" />
          <Sparkles className="relative size-4 text-[#f3d7c2]" aria-hidden />
        </span>
        Ask AI
        {credits && (
          <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] tabular-nums">
            {credits.remaining} left
          </span>
        )}
      </motion.button>

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              key="scrim"
              className="fixed inset-0 z-40 bg-ink/40 backdrop-blur-[2px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
            />
            <motion.div
              key="sheet"
              role="dialog"
              aria-modal="true"
              aria-label="AI Planner"
              initial={{ y: '100%', opacity: 0.6 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0.6 }}
              transition={{ type: 'spring', stiffness: 320, damping: 34 }}
              className="fixed inset-x-0 bottom-0 z-50 h-[86vh] p-2 sm:inset-x-auto sm:top-2 sm:right-2 sm:bottom-2 sm:h-auto sm:w-[440px]"
            >
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close AI Planner"
                className="absolute top-4 right-4 z-10 grid size-8 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25 sm:top-[18px] sm:right-[18px]"
              >
                <X className="size-4" aria-hidden />
              </button>
              <AssistantPanel
                tripId={tripId}
                days={it.data?.days ?? []}
                destinations={(dests.data ?? [])
                  .filter((d) => d.status !== 'rejected')
                  .map((d) => d.title)}
                className="h-full [&>header]:pr-14"
              />
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
