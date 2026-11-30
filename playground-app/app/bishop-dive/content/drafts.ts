import type { PromptDef } from '../game/types.ts';

/**
 * Prompts that are not ready to play. The game never imports this file.
 * Move a prompt into ./prompts once every answer is checked against a public source
 * and it has at least one 100-point answer.
 */
export interface DraftPrompt extends Partial<PromptDef> {
  id: string;
  prompt: string;
  /** What is missing before this can join the bank. */
  todo: string;
}

export const DRAFTS: readonly DraftPrompt[] = [
  {
    id: 'theatre-productions',
    category: 'Arts',
    prompt: 'Name a musical or play staged by BE theatre.',
    todo:
      'The Theatre Program page names only the Fall 2026 show (Cinderella). Past productions appear as photo slides without titles, so the answer set needs another source, such as playbills.',
  },
  {
    id: 'pom-titles',
    category: 'Athletics',
    prompt: 'Name a category in which BE’s Pom Squad has won a state title.',
    todo: 'The Clubs page names Hip Hop and Game Day only. Needs more categories, or a 100-point answer, before it works as a rarity prompt.',
  },
  {
    id: 'student-media',
    category: 'Clubs',
    prompt: 'Name a BE student publication.',
    todo:
      'Wikipedia lists the Miscellany yearbook and the Bishop’s Quarterly newspaper, but neither currently appears on behs.com. Confirm current titles with the school.',
  },
];
