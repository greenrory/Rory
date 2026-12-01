import { tierForPoints } from '../game/tiers.ts';
import type { AnswerDef, Points, Source } from '../game/types.ts';

/**
 * Authoring helper for one accepted answer.
 *   a(30, 'Model United Nations', ['Model UN', 'MUN'])
 * The tier is derived from the points, so the two can never disagree.
 */
export function a(points: Points, canonical: string, aliases: readonly string[] = [], note?: string): AnswerDef {
  const answer: AnswerDef = { canonical, aliases, points, tier: tierForPoints(points).id };
  return note ? { ...answer, note } : answer;
}

/** Date the sources below were last checked against the live pages. */
export const VERIFIED = '2026-11-30';

const source = (title: string, url: Source['url'], verified = VERIFIED): Source => ({ title, url, verified });

export const SRC = {
  clubs: source('BEHS · Clubs', 'https://www.behs.com/school-life/clubs'),
  staff: source('BEHS · Faculty & Staff Directory', 'https://www.behs.com/our-story/staff-directory'),
  about: source('BEHS · About BE (Our History)', 'https://www.behs.com/our-story'),
  numbers: source('BEHS · BE by the Numbers', 'https://www.behs.com/our-story/be-by-the-numbers'),
  directions: source('BEHS · Contact & Directions', 'https://www.behs.com/our-story/contact'),
  counseling: source('BEHS · School & College Counseling', 'https://www.behs.com/school-life/counseling'),
  scholarships: source('BEHS · Scholarships & Awards', 'https://www.behs.com/giving/give-tuition-assistance'),
  alumniEvents: source('BEHS · Alumni Events', 'https://www.behs.com/alumni/alumni-events'),
  parentConnection: source('BEHS · Parent Connection', 'https://www.behs.com/our-story/parent-connection'),
  bricks: source('BEHS · Commemorative Bricks', 'https://www.behs.com/giving/commemorative-bricks'),
  dioceseHistory: source('Diocese of Charleston · Our History', 'https://charlestondiocese.org/about/our-history/'),
  swimHallOfFame: source(
    'BEHS · Rose Van Metre Hall of Fame',
    'https://www.behs.com/default-board-post-page/~board/be-news/post/di-swim-coach-rose-van-metre-inducted-into-coaches-hall-of-fame',
  ),
  centennial: source(
    'Diocese of Charleston Archives · BEHS Centennial',
    'https://dioceseofcharleston.omeka.net/exhibits/show/bishop_england_high_school',
  ),
  founders: source(
    'Diocese of Charleston Archives · BE Founders',
    'https://dioceseofcharleston.omeka.net/exhibits/show/bishop_england_high_school/founders',
  ),
  timeCapsule: source(
    'Diocese of Charleston Archives · BE Time Capsule',
    'https://dioceseofcharleston.omeka.net/exhibits/show/bishop_england_high_school/history/time_capsule',
  ),
  historicBuildings: source(
    'Diocese of Charleston Archives · BE Buildings',
    'https://dioceseofcharleston.omeka.net/exhibits/show/bishop_england_high_school/history/buildings',
  ),
  nhs: source(
    'BEHS · National Honor Society, Father O’Brien Chapter',
    'https://www.behs.com/school-life/welcome-from-academic-dean/national-honor-society',
  ),
  academics: source(
    'BEHS · Academic Overview',
    'https://www.behs.com/school-life/welcome-from-academic-dean/academic-profile',
  ),
  options: source(
    'BEHS · Options Program',
    'https://www.behs.com/school-life/welcome-from-academic-dean/options-program',
  ),
  fineArts: source(
    'BEHS · Fine Arts at Bishop England',
    'https://www.behs.com/school-life/arts/fine-arts-at-bishop-england',
  ),
  artsOrgs: source(
    'BEHS · Fine Arts Organizations',
    'https://www.behs.com/school-life/arts/fine-arts-organizations',
  ),
  theatre: source('BEHS · Theatre Program', 'https://www.behs.com/school-life/arts/theatre'),
  visualArts: source('BEHS · Visual Arts', 'https://www.behs.com/school-life/arts/visual-arts'),
  holiness: source('BEHS · Seek Holiness', 'https://www.behs.com/faith-and-service/faith-in-action'),
  sacraments: source(
    'BEHS · Sacramental Life',
    'https://www.behs.com/faith-and-service/sacraments-and-prayer-life',
  ),
  mercy: source('BEHS · Works of Mercy', 'https://www.behs.com/faith-and-service/works-of-mercy'),
  sisters: source(
    'BEHS · Sisters of Charity of Our Lady of Mercy',
    'https://www.behs.com/our-story/sisters-of-charity-of-our-lady-of-mercy',
  ),
  athletics: source('BE Athletics · Home', 'https://www.bishopenglandathletics.com/'),
  championships: source('BE Athletics · Championships', 'https://www.bishopenglandathletics.com/championships'),
  coaches: source('BE Athletics · Staff Directory', 'https://www.bishopenglandathletics.com/directory'),
  athleticDirector: source('BE Athletics · Athletic Director', 'https://www.bishopenglandathletics.com/athletic-director'),
  assistantDirectors: source(
    'BE Athletics · Assistant Athletic Directors',
    'https://www.bishopenglandathletics.com/assistant-athletic-director',
  ),
  fallTryouts: source('BE Athletics · Fall Tryouts', 'https://www.bishopenglandathletics.com/fall-tryouts'),
  winterTryouts: source('BE Athletics · Winter Tryouts', 'https://www.bishopenglandathletics.com/winter-tryouts'),
  springTryouts: source('BE Athletics · Spring Tryouts', 'https://www.bishopenglandathletics.com/spring-tryouts'),
  collegeFall: source(
    'BE Athletics · College Bishops, Fall Sports',
    'https://www.bishopenglandathletics.com/college-bishops---fall-sports',
  ),
  collegeWinter: source(
    'BE Athletics · College Bishops, Winter Sports',
    'https://www.bishopenglandathletics.com/college-bishops---winter-sports',
  ),
  collegeSpring: source(
    'BE Athletics · College Bishops, Spring Sports',
    'https://www.bishopenglandathletics.com/college-bishops---spring-sports',
  ),
  wikipedia: source('Wikipedia · Bishop England High School', 'https://en.wikipedia.org/wiki/Bishop_England_High_School'),
} as const;
