// Template & style guide loader for data/content/voice.json. Plain text, zero invented lore.

import { readFileSync } from 'node:fs';
import type { Stance } from './types.ts';

export interface VoiceContent {
  styleGuide: string;
  openings: Record<Stance, string>;
  refusals: Record<Stance, string>;
  nothingKnown: Record<Stance, string>;
  wants: Record<string, string>;
  fears: Record<string, string>;
}

export const VOICE_CONTENT: VoiceContent = JSON.parse(
  readFileSync(new URL('../../data/content/voice.json', import.meta.url), 'utf8'),
);
