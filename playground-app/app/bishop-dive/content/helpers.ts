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
  interimHead: source(
    'BEHS · Bishop England Welcomes Wanda Jaraczewski',
    'https://www.behs.com/default-board-post-page/~board/be-news/post/bishop-england-high-school-welcomes-wanda-jaraczewski-as-interim-head-of-school',
  ),
  awards: source('BEHS · Scholarships & Awards', 'https://www.behs.com/giving/give-tuition-assistance'),
  charlestonBishops: source(
    'Diocese of Charleston · The Bishops of Charleston',
    'https://charlestondiocese.org/wp-content/uploads/2022/05/JFJ_Vespers_Ordination_program_final.pdf#page=9',
  ),
  centennial: source(
    'Diocese of Charleston Archives · BEHS Centennial',
    'https://dioceseofcharleston.omeka.net/exhibits/show/bishop_england_high_school',
  ),
  centennialProgram: source(
    'BEHS Centennial Program · The Daniel Island News',
    'https://www.thedanielislandnews.com/news/be-turns-benjamin-happy-100th-birthday-bishop-england',
  ),
  founders: source(
    'Diocese of Charleston Archives · BE Founders',
    'https://dioceseofcharleston.omeka.net/exhibits/show/bishop_england_high_school/founders',
  ),
  timeCapsule: source(
    'Diocese of Charleston Archives · BE Time Capsule',
    'https://dioceseofcharleston.omeka.net/exhibits/show/bishop_england_high_school/history/time_capsule',
  ),
  nhs: source(
    'BEHS · National Honor Society, Father O’Brien Chapter',
    'https://www.behs.com/school-life/welcome-from-academic-dean/national-honor-society',
  ),
  academics: source(
    'BEHS · Academic Overview',
    'https://www.behs.com/school-life/welcome-from-academic-dean/academic-profile',
  ),
  courses: source(
    'BEHS · 2026–27 Course Offerings',
    'https://www.behs.com/fs/resource-manager/view/3dbafe29-6e12-4507-97be-fb08bae8920f',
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
  serviceGuide: source(
    'BEHS · Service Opportunities Guide',
    'https://www.behs.com/fs/resource-manager/view/0156de4e-2c55-4af8-9836-4ef7ba2a1c09',
  ),
  sisters: source(
    'BEHS · Sisters of Charity of Our Lady of Mercy',
    'https://www.behs.com/our-story/sisters-of-charity-of-our-lady-of-mercy',
  ),
  athletics: source('BE Athletics · Home', 'https://www.bishopenglandathletics.com/'),
  championships: source('BE Athletics · Championships', 'https://www.bishopenglandathletics.com/championships'),
  football: source('BE Athletics · Varsity Football', 'https://www.bishopenglandathletics.com/sport/football/boys/'),
  girlsVolleyball: source('BE Athletics · Girls Varsity Volleyball', 'https://www.bishopenglandathletics.com/sport/volleyball/girls/?tab=schedule'),
  boysVolleyball: source('BE Athletics · Boys Varsity Volleyball', 'https://www.bishopenglandathletics.com/sport/volleyball/boys/'),
  woodlandGame: source('BE Athletics · Bishops Survive Woodland', 'https://www.bishopenglandathletics.com/news/6850'),
  coaches: source('BE Athletics · Staff Directory', 'https://www.bishopenglandathletics.com/directory'),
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
