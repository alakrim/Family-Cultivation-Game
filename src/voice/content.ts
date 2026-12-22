// Template & style guide loader for data/content/voice.json. Plain text, zero invented lore.
// Browser-safe JSON import (no node:fs) so the voice layer runs directly in browsers and WebViews.

import voiceJson from '../../data/content/voice.json' with { type: 'json' };
import type { Stance } from './types.ts';

export interface VoiceContent {
  styleGuide: string;
  openings: Record<Stance, string>;
  refusals: Record<Stance, string>;
  nothingKnown: Record<Stance, string>;
  wants: Record<string, string>;
  fears: Record<string, string>;
}

export const VOICE_CONTENT: VoiceContent = voiceJson as VoiceContent;
