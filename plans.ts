
import { Profession, TrainingPlan } from './types';

export const TRAINING_PLANS: TrainingPlan[] = [
  {
    id: 'tp_re_rookie',
    title: 'Rookie: První Náběry',
    description: 'Základní výcvik pro nováčky. Naučte se zvednout telefon a domluvit schůzku.',
    profession: Profession.RealEstate,
    steps: [
      { scenarioId: 're_fsbo', minScore: 50 },
      { scenarioId: 're_exclusive', minScore: 60 },
    ],
  },
  {
    id: 'tp_re_pro',
    title: 'Top Producer: Těžké Váhy',
    description: 'Pro makléře, kteří chtějí dominovat trhu. Vyjednávání o ceně a expirované smlouvy.',
    profession: Profession.RealEstate,
    steps: [
      { scenarioId: 're_price', minScore: 70 },
      { scenarioId: 're_expired', minScore: 75 },
      { scenarioId: 're_followup', minScore: 80 },
    ],
  },
];
