import type { PromptDef } from '../game/types.ts';

/**
 * Prompts that are not ready to play. The game never imports this file.
 * Move a prompt into ./prompts once every answer is checked against a public source
 * and each scoring tier has at least two distinct answers.
 */
export interface DraftPrompt extends Partial<PromptDef> {
  id: string;
  prompt: string;
  /** What is missing before this can join the bank. */
  todo: string;
}

export const DRAFTS: readonly DraftPrompt[] = [
  {
    id: 'pom-titles',
    category: 'Athletics',
    prompt: 'Name a category in which BE’s Pom Squad has won a state title.',
    todo: 'The Clubs page names Hip Hop and Game Day only. Expand the scope with verified competition history to support more answers.',
  },
  {
    id: 'student-media',
    category: 'Clubs',
    prompt: 'Name a BE student publication.',
    todo:
      'Wikipedia lists the Miscellany yearbook and the Bishop’s Quarterly newspaper, but neither currently appears on behs.com. Confirm current titles with the school.',
  },
];
