import { z } from 'zod';

// D-028 AI planning chat (Gemini). Private per user per trip; limited credits per rolling window.
export const sendAssistantMessageSchema = z.strictObject({
  message: z.string().trim().min(1).max(500),
});

export interface AssistantSuggestion {
  title: string;
  dayNumber: number | null;
  startTime: string | null; // HH:MM
  endTime: string | null;
  notes: string | null;
}
export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  suggestions: AssistantSuggestion[];
  createdAt: string;
}
export interface AssistantCredits {
  limit: number;
  used: number;
  remaining: number;
  /** When the oldest counted message leaves the window (a credit comes back). */
  resetsAt: string | null;
}
export interface AssistantThread {
  available: boolean;
  messages: AssistantMessage[];
  credits: AssistantCredits;
}
