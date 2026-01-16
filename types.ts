
export enum Profession {
  RealEstate = 'Realitní makléř',
}

export enum AppView {
  Dashboard = 'dashboard',
  Simulator = 'simulator',
  InCall = 'in_call',
  Analysis = 'analysis',
  Knowledge = 'knowledge',
  ProfiDashboard = 'profi_dashboard',
  ObjectionGauntlet = 'objection_gauntlet',
  Finance = 'finance'
}

export enum Difficulty {
  Easy = 'Easy (Novice)',
  Medium = 'Medium (Standard)',
  Hard = 'Hard (Pro)',
  Hell = 'Hell (Expert)',
  Level1 = 'Level 1 (Novice)',
  Level2 = 'Level 2 (Easy)',
  Level3 = 'Level 3 (Standard)',
  Level4 = 'Level 4 (Hard)',
  Level5 = 'Level 5 (Expert)',
}

export enum Voice {
  Zephyr = 'Zephyr', 
  Puck = 'Puck',     
  Charon = 'Charon', 
  Fenrir = 'Fenrir',  
  Kore = 'Kore',
}

export enum Personality {
  Friendly = 'Friendly',
  Busy = 'Busy',
  Skeptical = 'Skeptical',
  Analytical = 'Analytical',
  Aggressive = 'Aggressive',
}

export enum UserTier {
  Free = 'Free',
  Pro = 'Pro',
  Team = 'Team',
}

// User Role podle BIBLE (rozšířeno o president a director)
export type UserRole = 'admin' | 'president' | 'director' | 'vp' | 'makler';

// User interface podle BIBLE (Firestore dokument)
export interface User {
  id: string;                    // = Firebase Auth UID
  email: string;
  displayName: string;
  photoURL?: string;
  
  // Role
  role: UserRole;
  
  // Hierarchie (null pro admin)
  tenantId?: string | null;        // "MM Reality" (všichni)
  presidentId?: string | null;      // Prezident (jen pro ředitele, VP, makléře)
  directorId?: string | null;       // Ředitel (jen pro VP a makléře)
  branchId?: string | null;         // Pobočka (jen pro VP a makléře)
  
  // Identity Linking
  inviteCode?: string;
  inviteCodeUsed?: boolean;
  authUid?: string;          // Propojené Firebase UID
  linkedEmail?: string;      // Email, kterým se uživatel přihlásil (pokud se liší)

  // Metadata
  createdAt: any;               // Firestore Timestamp
  lastLoginAt: any;              // Firestore Timestamp
  isActive: boolean;
}

export interface MissionBriefing {
    situation: string;
    objective: string;
    strategy: string;
    opening: string;
}

export interface Scenario {
  id: string;
  displayNumber?: string;
  title: string;
  subtitle?: string;
  description: string;
  clientName: string;
  clientPersona: string;
  gender: 'male' | 'female';
  difficulty: Difficulty;
  tags: string[];
  propertyDetails?: string;
  price?: string;
  location?: string;
  isCustom?: boolean;
  isBeta?: boolean;
  relatedScenarioId?: string; // Links to prompt template ID
  missionBriefing?: MissionBriefing;
}

export interface CallConfig {
  scenario: Scenario;
  difficulty: Difficulty;
  voice: Voice;
  personality: Personality;
  profession?: Profession;
  customInstructions?: string;
}

export interface TranscriptEntry {
  speaker: 'user' | 'ai';
  text: string;
  timestamp: number;
}

export type CallTranscriptEntry = TranscriptEntry;

export interface CriterionScore {
  name: string;
  score: number; // 0-2
  note: string;
}

export interface AnalysisResult {
  score: number; // 0-10 (sum of criteria scores + potential penalty)
  criteria: CriterionScore[];
  ethicsViolation: boolean;
  summary: string;
  strengths: string[];
  weaknesses: string[];
  actionableTip: string;
}

export interface CallRecord {
  id: string;
  date: string;
  scenarioTitle: string;
  duration: number;
  transcript: TranscriptEntry[];
  analysis?: AnalysisResult;
  audioUrl?: string;
  config: CallConfig;
  score: number;
  talkRatio?: number; // Percentage of time user was speaking (0-100)
  interruptionCount?: number;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  tier: UserTier;
  callCount: number;
  totalDuration: number;
  avgScore: number;
  }

export interface UserProfile {
  name: string;
  email: string;
  tier: UserTier;
  profession: Profession;
  teamName?: string;
  teamMembers?: TeamMember[];
}

export interface PersonalityTip {
  title: string;
  tips: string[];
}

export interface Advice {
  scenarioId: string;
  tips: string[];
  arguments: string[];
}

export interface Objection {
  id: string;
  category: string;
  text: string;
  rebuttal: string;
}

export interface TrainingStep {
  scenarioId: string;
  minScore: number;
}

export interface TrainingPlan {
  id: string;
  title: string;
  description: string;
  profession: Profession;
  steps: TrainingStep[];
}

// NEW INTERFACE FOR PROMPT LIBRARY
export interface PromptTemplate {
  id: string;
  title: string;
  description?: string;
  type: 'core' | 'scenario'; // 'core' = global behavior, 'scenario' = specific scenario context
  relatedScenarioId?: string; // If type is 'scenario'
  content: string;
  isLocked: boolean; // True for system defaults
  isActive?: boolean; // If true, this prompt overrides the default
}

export interface StoredPrompt {
  id: string;          // e.g. 'sys_core_default'
  text: string;        // Text promptu (buď celý nový, nebo jen dodatek)
  type: 'override' | 'append'; // JAK se má text použít
  isActive: boolean;
  updatedAt: any;      // Firestore Timestamp
  updatedBy: string;   // Admin ID
}

export const CORE_SCENARIOS: Scenario[] = [
  {
    id: 're_fsbo',
    displayNumber: '1.1',
    title: 'Studený hovor: Majitel (FSBO)',
    subtitle: 'Náběr nemovitosti',
    description: 'Majitel prodává byt sám na inzertním serveru. Vaším cílem je sjednat schůzku nabídkou hodnoty, ne lhaním.',
    clientName: 'Petr Novák',
    clientPersona: 'Skeptický, šetřivý, alergický na makléře, kteří lžou, že mají kupce.',
    gender: 'male',
    difficulty: Difficulty.Medium,
    tags: ['Náběr', 'Etika'],
    missionBriefing: {
        situation: "Majitel si podal inzerát na Bezrealitky. Myslí si, že ušetří provizi. Telefon mu zvoní celý den s nabídkami služeb nebo lživými triky 'mám kupce'.",
        objective: "Odlišit se od 'šmejdů'. Neprodávejte službu, prodejte ochranu a data. Cílem je schůzka, kde ukážete bezpečnostní rizika samoprodeje.",
        strategy: "HODNOTA > SLUŽBA. Nelžete, že máte kupce, pokud ho nemáte. Nabídněte tržní analýzu, právní rámec nebo data z okolí. Budujte důvěru, ne iluze.",
        opening: "Dobrý den, pane Nováku. Volám ohledně vašeho bytu. Nechci vám nabízet služby, jen jsem si všiml jedné věci v inzerci, která vás může stát peníze..."
    }
  },
  {
    id: 're_expired',
    displayNumber: '1.2',
    title: 'Expirovaná smlouva',
    subtitle: 'Frustrovaný klient',
    description: 'Klientovi skončila smlouva u konkurence. Je frustrovaný, že se to neprodalo.',
    clientName: 'Jana Dvořáková',
    clientPersona: 'Zklamaná, naštvaná, vyžaduje výsledky.',
    gender: 'female',
    difficulty: Difficulty.Hard,
    tags: ['Empatie', 'Strategie'],
    missionBriefing: {
        situation: "Paní Dvořáková prodávala byt 6 měsíců s jinou RK a neprodala. Je naštvaná a ztratila důvěru v makléře.",
        objective: "Obnovit důvěru. Musíte se odlišit od předchozího makléře. Zjistěte, co bylo špatně (cena? marketing?).",
        strategy: "Nehanťe konkurenci. Ptejte se: 'Proč si myslíte, že se to neprodalo?' Ukažte, že máte jiný, aktivní plán.",
        opening: "Dobrý den, paní Dvořáková. Všiml jsem si, že vaše nemovitost zmizela z nabídky. Už se vám to podařilo prodat, nebo jste to stáhli z trhu?"
    }
  },
  {
    id: 're_followup',
    displayNumber: '1.3',
    title: 'Follow-up po prohlídce',
    subtitle: 'Rozhodovací fáze',
    description: 'Klient byl na prohlídce před 2 dny. Voláte mu, abyste zjistili zájem a posunuli obchod.',
    clientName: 'Ing. Král',
    clientPersona: 'Věcný, analytický, má více možností, rozhoduje se.',
    gender: 'male',
    difficulty: Difficulty.Hard,
    tags: ['Closing', 'Psychologie'],
    missionBriefing: {
        situation: "Ing. Král viděl byt před 48 hodinami. Je to analytický typ, který srovnává více nabídek. Pokud nezavoláte vy, koupí jinde.",
        objective: "Získat jasné ANO (rezervace) nebo jasné NE (důvod odmítnutí). Eliminujte 'možná'.",
        strategy: "Připomeňte emoci z prohlídky. Pokud váhá, izolujte námitku: 'Je to jen o ceně, nebo vám nesedí lokalita?'",
        opening: "Dobrý den, pane Králi. Přemýšlel jsem o tom, co jste říkal o té prostorné kuchyni, a napadlo mě..."
    }
  },
  {
    id: 're_price',
    displayNumber: '1.4',
    title: 'Snížení ceny',
    subtitle: 'Vyjednávání',
    description: 'Nemovitost leží na trhu 3 měsíce. Musíte klienta přesvědčit ke zlevnění.',
    clientName: 'Marek Veselý',
    clientPersona: 'Tvrdohlavý, má k nemovitosti citový vztah.',
    gender: 'male',
    difficulty: Difficulty.Medium,
    tags: ['Vyjednávání', 'Realita'],
    missionBriefing: {
        situation: "Byt je na trhu 90 dní. Málo prohlídek. Cena je evidentně mimo, ale majitel si myslí, že má 'zlaté cihly'.",
        objective: "Získat souhlas s úpravou ceny o 10-15%, aby se inzerát 'restartoval' a oslovil nové kupce.",
        strategy: "Neútočte na jeho byt. Útočte na trh ('Trh nám dává zpětnou vazbu'). Použijte data z okolí.",
        opening: "Zdravím vás, pane Veselý. Dělal jsem si analýzu naší inzerce za poslední týden a musíme si otevřeně promluvit o číslech."
    }
  },
  {
    id: 're_exclusive',
    displayNumber: '1.5',
    title: 'Exkluzivita',
    subtitle: 'Podpis smlouvy',
    description: 'Klient nechce podepsat exkluzivitu. Vysvětlete výhody.',
    clientName: 'Tomáš Svoboda',
    clientPersona: 'Opatrný, bojí se závazku.',
    gender: 'male',
    difficulty: Difficulty.Level2,
    tags: ['Smlouva', 'Argumentace'],
    missionBriefing: {
        situation: "Pan Svoboda věří mýtu, že 'více makléřů = více kupců'. Bojí se podepsat jednu smlouvu, aby se neuvázal.",
        objective: "Vysvětlit, že exkluzivita chrání JEHO cenu. Přesvědčit ho, že potřebuje jednoho silného partnera, ne 5 chaotických.",
        strategy: "Použijte analogii: 'Když vás bolí zub, jdete k 5 zubařům najednou?' Vysvětlete, že do exkluzivní zakázky investujete peníze.",
        opening: "Pane Svobodo, rozumím vaší opatrnosti. Ale dovolte mi otázku: Chcete, aby makléři soutěžili o to, kdo srazí cenu níž, nebo aby soutěžili kupci o váš byt?"
    }
  },
  {
    id: 're_2026_master',
    displayNumber: '1.6',
    title: 'Metodika 2026 (Beta)',
    subtitle: 'Experimentální',
    description: 'Testovací scénář pro novou metodiku (Katastr, 27 sekund, Zmatený děda). Určeno pro ověření funkčnosti konceptu.',
    clientName: 'Ing. Radim Sýkora',
    clientPersona: 'Inteligentní, pragmatický. Reaguje dobře na "Zmateného dědu", ale nesnáší nátlak.',
    gender: 'male',
    difficulty: Difficulty.Level4,
    tags: ['BETA', '2026', 'Katastr'],
    isBeta: true,
    missionBriefing: {
        situation: "Toto je test nové generace cold callingu. Žádné 'máte chvilku'. Jdeme rovnou na věc s využitím veřejných dat.",
        objective: "Udržet hovor déle než 27 sekund a získat 'povolení' pokračovat v konverzaci.",
        strategy: "Použijte 'Pattern Interrupt' (přerušení vzorce). Znějte mírně zmateně nebo ustaraně, ne jako nadšený obchodník.",
        opening: "Dobrý den... držím tady před sebou výpis z katastru k vaší nemovitosti a... nejsem si jistý, jestli to čtu správně..."
    }
  }
];

export const SCENARIOS: Record<Profession, Scenario[]> = {
    [Profession.RealEstate]: CORE_SCENARIOS
};

// Branch interface podle BIBLE (Firestore dokument)
export interface Branch {
  id: string;                    // auto-generated
  tenantId: string;              // FK -> tenants ("MM Reality")
  directorId: string;            // FK -> users (ředitel) - NOVÉ
  name: string;                  // "Praha 1"
  inviteCode: string;            // "MM-PRAHA1-2026"
  inviteCodeUsed: boolean;       // true po registraci VP
  vpUserId?: string;             // FK -> users (VP této pobočky)
  createdAt: any;                // Firestore Timestamp
  
  // Nastavení
  settings: {
    weeklyLimitCalls: number;    // 80
    weeklyLimitMinutes: number;  // 240
    degradedLimitCalls: number;  // 10
  };
  
  // Status
  status: 'active' | 'degraded' | 'suspended';
  degradedReason?: string;       // "unpaid_invoice"
}

// WeeklyStats interface podle BIBLE (Firestore dokument)
export interface WeeklyStats {
  id: string;                    // `${userId}_${weekStart}`
  userId: string;
  branchId: string | null;
  weekStart: any;                // Firestore Timestamp (Pondělí 00:00)
  weekEnd: any;                  // Firestore Timestamp (Neděle 23:59)
  callCount: number;
  totalMinutes: number;
  totalCost: number;
  limitReached: boolean;
  limitReachedAt?: any;          // Firestore Timestamp
}

// Invoice interface podle BIBLE (Firestore dokument)
export interface Invoice {
  id: string;
  branchId: string;
  tenantId: string;
  periodStart: any;              // Firestore Timestamp
  periodEnd: any;                // Firestore Timestamp
  callCount: number;
  totalMinutes: number;
  pricePerCall: number;          // 3.30
  totalAmount: number;
  status: 'draft' | 'sent' | 'paid' | 'overdue';
  createdAt: any;                // Firestore Timestamp
  sentAt?: any;                   // Firestore Timestamp
  dueDate: any;                   // Firestore Timestamp
  paidAt?: any;                   // Firestore Timestamp
  pdfUrl?: string;
}