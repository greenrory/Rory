import type { PromptDef } from '../game/types.ts';
import { academicPrompts } from './prompts/academics.ts';
import { artsPrompts } from './prompts/arts.ts';
import { athleticsPrompts } from './prompts/athletics.ts';
import { campusPrompts } from './prompts/campus.ts';
import { clubPrompts } from './prompts/clubs.ts';
import { coursePrompts } from './prompts/courses.ts';
import { faithPrompts } from './prompts/faith.ts';
import { historyPrompts } from './prompts/history.ts';
import { peoplePrompts } from './prompts/people.ts';
import { servicePrompts } from './prompts/service.ts';

/**
 * The playable question bank. Add a prompt to one of the files in ./prompts (or a new
 * file imported here) and it joins the rotation; `npm test` validates the whole bank.
 * Unfinished prompts belong in ./drafts.ts, which the game never imports.
 */
export const BANK: readonly PromptDef[] = [
  ...clubPrompts,
  ...peoplePrompts,
  ...athleticsPrompts,
  ...historyPrompts,
  ...campusPrompts,
  ...faithPrompts,
  ...servicePrompts,
  ...academicPrompts,
  ...coursePrompts,
  ...artsPrompts,
];

const BY_ID = new Map(BANK.map((prompt) => [prompt.id, prompt]));

export function getPrompt(id: string): PromptDef | undefined {
  return BY_ID.get(id);
}

export const BANK_IDS: readonly string[] = BANK.map((prompt) => prompt.id);
