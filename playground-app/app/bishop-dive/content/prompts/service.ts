import type { PromptDef } from '../../game/types.ts';
import { SRC, a } from '../helpers.ts';

export const servicePrompts: PromptDef[] = [
  {
    id: 'service-animals',
    category: 'Faith & Traditions',
    prompt: 'Name a local group or cleanup BE suggests for volunteering with animals or outdoors.',
    restrictions: 'An animal or environmental service option from BE’s service guide.',
    explanation: 'Students can help out at animal shelters, join a beach cleanup or pitch in on the water.',
    answers: [
      a(10, 'Charleston Animal Society', ['Animal Society', 'CAS']),
      a(10, 'South Carolina Aquarium', ['SC Aquarium', 'Charleston Aquarium', 'The Aquarium', 'Aquarium']),
      a(15, 'Pet Helpers', ['Pet Helpers Adoption Center']),
      a(15, 'Beach Sweep / River Sweep', ['Beach Sweep', 'River Sweep', 'Beach Sweep River Sweep']),
      a(30, 'Charleston Parks Conservancy', ['Parks Conservancy']),
      a(30, 'Charleston Waterkeeper', ['Charleston Water Keeper', 'Waterkeeper']),
      a(60, 'Dorchester Paws'),
      a(60, 'Audubon South Carolina', ['SC Audubon', 'Audubon']),
      a(60, 'Keep Charleston Beautiful', ['KCB']),
      a(60, 'Charleston Surfrider', ['Surfrider', 'Surfrider Charleston']),
      a(85, 'Berkeley County Animal Center', ['Berkeley Animal Center', 'Berkeley County Animal Shelter']),
      a(85, 'Southern Tails for Precious Paws', ['Southern Tails', 'Precious Paws']),
      a(85, 'Coastal Conservation Association', ['CCA']),
      a(85, 'Wounded Nature–Working Veterans', ['Wounded Nature', 'Wounded Nature Working Veterans']),
      a(100, 'Hallie Hill Animal Sanctuary', ['Hallie Hill']),
      a(100, 'Libby & Mace’s Place', ['Libby and Maces Place', 'Libby and Mace']),
      a(100, 'Francis Marion National Forest Annual Cleanup', ['Francis Marion Cleanup', 'Francis Marion Cleanup Day', 'Francis Marion National Forest']),
    ],
    sources: [SRC.serviceGuide],
  },
];
