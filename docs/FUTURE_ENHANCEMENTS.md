# Future Enhancements (not MVP)

Each item needs a DECISIONS.md entry before work starts.

1. **AI itinerary assistant** (optional, later): retrieval strictly over the group's saved destinations, confirmed itinerary, budget limits, member preferences and uploaded travel documents. Requirements: answers cite which trip record or external source each factual claim comes from; marks anything not grounded as "suggestion"; **never writes to confirmed itinerary silently** — it produces *proposed* items a human accepts; per-trip opt-in; no RAG/vector store until document volume justifies it (start with plain SQL retrieval + context window).
2. Optional **3D destination exploration** module (`features/explore3d`) consuming existing Place/Destination APIs.
3. Multi-currency expenses with stored FX rate per expense.
4. Public read-only itinerary share link (revocable, unlisted token).
5. Server-side PDF; calendar (ICS) export.
6. Email/push notifications, digest.
7. Attachments (tickets, bookings) with signed URLs.
8. Multi-choice and ranked-choice polls.
9. Booking-link storage (links only; no booking engine).
10. Presence indicators and comments on items. (Presence done in D-035; comments still open.)
11. Native/PWA offline itinerary.
12. Real payment rails (e.g., UPI/Stripe) — requires compliance review.
