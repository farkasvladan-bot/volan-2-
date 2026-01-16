# 📖 VOLAN ROBOTIC - BIBLE
## Product Requirements Document v1.1
### AI Trenér Cold Callingu

**Verze:** 1.1 (aktualizováno 12. ledna 2026 - přidána rozšířená hierarchie: Prezident, Ředitel)  
**Datum:** 7. ledna 2026 (původní), 12. ledna 2026 (aktualizace)  
**Autor:** Farky + Claude  

---

## 📋 OBSAH

1. [Vize a cíle](#1-vize-a-cíle)
2. [Uživatelské role](#2-uživatelské-role)
3. [Funkční požadavky](#3-funkční-požadavky)
4. [Datový model](#4-datový-model)
5. [Architektura](#5-architektura)
6. [Dashboardy](#6-dashboardy)
7. [Limity a gamifikace](#7-limity-a-gamifikace)
8. [Fakturace](#8-fakturace)
9. [Notifikace](#9-notifikace)
10. [Bezpečnost a podpora](#10-bezpečnost-a-podpora)
11. [Technický stack](#11-technický-stack)
12. [Fáze implementace](#12-fáze-implementace)
13. [Co zachovat z existující aplikace](#13-co-zachovat-z-existující-aplikace)
14. [Přílohy](#14-přílohy)
15. [Závěr](#15-závěr)

---

## 1. VIZE A CÍLE

### 1.1 Co je Volan Robotic?

AI trenér pro cold calling. Simuluje realistické telefonní hovory s potenciálními klienty. Makléř trénuje své dovednosti, AI vyhodnocuje a dává zpětnou vazbu.

### 1.2 Pro koho?

**PILOT (fáze 1):**
- 5 poboček MM Reality
- Realitní makléři - nováčci

**BUDOUCNOST (fáze 2+):**
- Celá síť MM Reality
- Pojišťovny
- Banky
- Telco
- Jakýkoliv obor s cold callingem

### 1.3 Klíčové cíle

| Cíl | Metrika |
|-----|---------|
| Zlepšit dovednosti makléřů | Průměrné skóre roste o 20% za měsíc |
| Snížit náklady na školení | Nahradit drahé live tréninky |
| Škálovatelnost | Jeden systém pro neomezeně poboček |
| Ziskovost | Marže 65% na každém hovoru |

### 1.4 Business model

```
NÁKLAD (Google API):     ~2,00 Kč/hovor
PRODEJNÍ CENA:            3,30 Kč/hovor
MARŽE:                    1,30 Kč/hovor (65%)
```

**Příklad měsíčního výnosu (5 poboček):**
```
5 poboček × 5 makléřů × 50 hovorů/měsíc = 1,250 hovorů
1,250 × 3,30 Kč = 4,125 Kč příjem
1,250 × 2,00 Kč = 2,500 Kč náklad
ZISK = 1,625 Kč/měsíc (pilot)
```

---

## 2. UŽIVATELSKÉ ROLE

### 2.1 Hierarchie

```
┌─────────────────────────────────────────────────────┐
│  ADMIN (Provozovatel - Ty)                          │
│  └── Vytváří: Prezidenty, Ředitele, Pobočky        │
│  └── Vidí: VŠECHNO                                  │
│  └── Spravuje faktury                               │
│  └── Nastavuje limity                               │
│  └── Vidí svůj zisk                                 │
├─────────────────────────────────────────────────────┤
│  PREZIDENT                                          │
│  └── Vidí: Všechny ředitele → pobočky → VP → makléře│
│  └── Proklik: Prezident → Ředitel → Pobočka → VP   │
│  └── Statistiky celé sítě                           │
├─────────────────────────────────────────────────────┤
│  ŘEDITEL                                            │
│  └── Vidí: Své pobočky → VP → makléře              │
│  └── Vytváří pobočky                                │
│  └── Proklik: Ředitel → Pobočka → VP → Makléř      │
│  └── Statistiky svých poboček                       │
├─────────────────────────────────────────────────────┤
│  VP (Vedoucí Pobočky)                               │
│  └── Vytváří se automaticky při vytvoření pobočky   │
│  └── Přidává makléře (jméno + email)                │
│  └── Vidí statistiky své pobočky                    │
│  └── Vidí náklady své pobočky                       │
│  └── Dostává faktury                                │
├─────────────────────────────────────────────────────┤
│  MAKLÉŘ                                             │
│  └── Trénuje hovory                                 │
│  └── Vidí své statistiky                            │
│  └── Vidí své náklady                               │
│  └── Má lokálně 5 posledních nahrávek               │
└─────────────────────────────────────────────────────┘
```

### 2.2 Práva

| Akce | Admin | Prezident | Ředitel | VP | Makléř |
|------|-------|-----------|---------|-----|--------|
| Vytvořit prezidenta | ✅ | ❌ | ❌ | ❌ | ❌ |
| Vytvořit ředitele | ✅ | ❌ | ❌ | ❌ | ❌ |
| Vytvořit pobočku | ✅ | ❌ | ✅ | ❌ | ❌ |
| Přidat makléře | ✅ | ❌ | ❌ | ✅ | ❌ |
| Trénovat hovory | ✅ | ✅ | ✅ | ✅ | ✅ |
| Vidět své statistiky | ✅ | ✅ | ✅ | ✅ | ✅ |
| Vidět statistiky pobočky | ✅ | ✅ | ✅ | ✅ | ❌ |
| Vidět statistiky všech poboček | ✅ | ✅ | ✅ (své) | ❌ | ❌ |
| Vidět statistiky celé sítě | ✅ | ✅ | ❌ | ❌ | ❌ |
| Vidět své náklady | ✅ | ✅ | ✅ | ✅ | ✅ |
| Vidět náklady pobočky | ✅ | ✅ | ✅ | ✅ | ❌ |
| Vidět zisk (Admin marži) | ✅ | ❌ | ❌ | ❌ | ❌ |
| Nastavit limity | ✅ | ❌ | ❌ | ❌ | ❌ |
| Exportovat data | ✅ | ✅ | ✅ | ✅ | ❌ |

### 2.3 Onboarding flow

**Admin vytvoří Prezidenta:**
```
1. Admin klikne "Přidat Prezidenta"
2. Zadá: Jméno, Email
3. Systém vytvoří User dokument (role: 'president')
4. Prezident se přihlásí přes Google OAuth
5. Automaticky přiřazen jako prezident
```

**Admin vytvoří Ředitele:**
```
1. Admin klikne "Přidat Ředitele"
2. Vybere Prezidenta (dropdown)
3. Zadá: Jméno, Email
4. Systém vytvoří User dokument (role: 'director', presidentId: '...')
5. Ředitel se přihlásí přes Google OAuth
6. Automaticky přiřazen k prezidentovi
```

**Admin nebo Ředitel vytvoří pobočku:**
```
1. Admin/Ředitel klikne "Přidat Pobočku"
2. Admin vybere Ředitele (dropdown), Ředitel má automaticky svůj ID
3. Zadá: Název pobočky, Email VP, Jméno VP
4. Systém vygeneruje pozvánkový kód (např. "MM-PRAHA1-2026")
5. Systém automaticky vytvoří VP uživatele (role: 'vp', branchId: '...', directorId: '...', presidentId: '...')
6. VP se přihlásí přes Google OAuth
7. Automaticky přiřazen k pobočce
```

**VP přidá makléře:**
```
1. VP klikne "Přidat Makléře"
2. Zadá: Jméno, Email
3. Systém vytvoří User dokument (role: 'makler', branchId: VP pobočka, directorId: VP ředitel, presidentId: VP prezident)
4. Makléř se přihlásí přes Google OAuth
5. Automaticky přiřazen k pobočce
```

### 2.4 Změna VP

Když VP odejde z firmy (vždy musí být někdo VP):

```
1. Admin v nastavení pobočky klikne "Změnit VP"
2. Možnosti:
   a) Vybere existujícího makléře z pobočky
   b) Zadá email nového člověka
3. Nový VP dostane email s potvrzením
4. Starý VP:
   a) Se stane běžným makléřem, NEBO
   b) Se smaže (pokud odchází z firmy)
5. Statistiky pobočky zůstávají (kontinuita dat)
```

### 2.5 Smazání účtu (GDPR)

Makléř nebo VP může požádat o smazání účtu:

```
1. V nastavení klikne "Smazat můj účet"
2. Potvrzovací dialog: "Opravdu chceš smazat účet?"
3. Potvrdí emailem (odkaz)
4. Co se stane:
   ├── Osobní údaje (jméno, email) → SMAZÁNY
   ├── Statistiky hovoru → ANONYMIZOVÁNY (zůstávají pro firmu)
   └── Lokální nahrávky → Smazány s účtem
5. Admin dostane notifikaci o smazání
```

**Poznámka:** VP nemůže smazat účet, dokud není nahrazen jiným VP.

---

## 3. FUNKČNÍ POŽADAVKY

### 3.1 Core funkce (MVP)

| ID | Funkce | Popis | Priorita |
|----|--------|-------|----------|
| F01 | Google Login | Přihlášení přes Google OAuth | 🔴 MUST |
| F02 | Role systém | Admin/Prezident/Ředitel/VP/Makléř s právy | 🔴 MUST |
| F03 | Voice trénink | Hovor s AI (Gemini Live) | 🔴 MUST |
| F04 | AI analýza | Skóre + silné/slabé stránky | 🔴 MUST |
| F05 | Dashboard | Proklikávací statistiky | 🔴 MUST |
| F06 | Limity | Týdenní stop, denní monitoring | 🔴 MUST |
| F07 | Fakturace | Auto PDF, email, 3 dny splatnost | 🔴 MUST |
| F08 | Degradace | 10 hov/týden při neplacení | 🔴 MUST |

### 3.2 Sekundární funkce

| ID | Funkce | Popis | Priorita |
|----|--------|-------|----------|
| F09 | Scénáře | 6 základních + custom | 🟡 SHOULD |
| F10 | Námitková palba | Dril námitek (120s) | 🟡 SHOULD |
| F11 | Znalostní báze | Metodika + námitky | 🟡 SHOULD |
| F12 | Export CSV | Tlačítko v dashboardu | 🟡 SHOULD |
| F13 | Týdenní report | Email VP pondělí | 🟡 SHOULD |
| F14 | Lokální nahrávky | 5 posledních | 🟡 SHOULD |
| F15 | Nahlásit problém | In-app formulář → email Admin | 🟡 SHOULD |
| F16 | Smazání účtu | GDPR právo na výmaz | 🟡 SHOULD |

### 3.3 Nice-to-have (budoucnost)

| ID | Funkce | Popis | Priorita |
|----|--------|-------|----------|
| F17 | Multi-industry | Pojišťovny, banky | 🟢 COULD |
| F18 | Custom scénáře VP | VP tvoří vlastní | 🟢 COULD |
| F19 | Leaderboard | Soutěž mezi pobočkami | 🟢 COULD |
| F20 | AI doporučení | "Zaměř se na uzavírání" | 🟢 COULD |
| F21 | Audio Akademie | Podcast lekce | 🟢 COULD |



---

## 4. DATOVÝ MODEL

### 4.1 Entity Relationship

```
TENANT (firma - pro budoucí multi-tenancy)
│
├── BRANCH (pobočka)
│   │
│   ├── USER (VP nebo Makléř)
│   │   │
│   │   └── CALL_RECORD (záznam hovoru)
│   │
│   └── INVOICE (faktura)
│
└── SCENARIO (scénáře - systémové nebo custom)
```

### 4.2 Firestore Collections

#### 4.2.1 `tenants` (firmy)
```typescript
interface Tenant {
  id: string;                    // auto-generated
  name: string;                  // "MM Reality"
  industry: string;              // "real_estate"
  createdAt: Timestamp;
  isActive: boolean;
}
```

#### 4.2.2 `branches` (pobočky)
```typescript
interface Branch {
  id: string;                    // auto-generated
  tenantId: string;              // FK -> tenants
  directorId: string;            // FK -> users (ředitel) - NOVÉ
  name: string;                  // "Praha 1"
  inviteCode: string;            // "MM-PRAHA1-2026"
  inviteCodeUsed: boolean;       // true po registraci VP
  vpUserId?: string;             // FK -> users (VP této pobočky)
  createdAt: Timestamp;
  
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
```

#### 4.2.3 `users` (uživatelé)
```typescript
interface User {
  id: string;                    // = Firebase Auth UID
  email: string;
  displayName: string;
  photoURL?: string;
  
  // Role
  role: 'admin' | 'president' | 'director' | 'vp' | 'makler';
  
  // Hierarchie (null pro admin)
  tenantId?: string | null;        // "MM Reality" (všichni)
  presidentId?: string | null;      // Prezident (jen pro ředitele, VP, makléře)
  directorId?: string | null;       // Ředitel (jen pro VP a makléře)
  branchId?: string | null;         // Pobočka (jen pro VP a makléře)
  
  // Metadata
  createdAt: Timestamp;
  lastLoginAt: Timestamp;
  isActive: boolean;
}
```

#### 4.2.4 `calls` (záznamy hovorů)
```typescript
interface CallRecord {
  id: string;                    // auto-generated
  
  // Identifikace
  userId: string;                // FK -> users
  branchId: string;              // FK -> branches
  tenantId: string;              // FK -> tenants
  
  // Hovor
  scenarioId: string;            // FK -> scenarios
  scenarioTitle: string;         // denormalizováno pro rychlost
  datetime: Timestamp;
  duration: number;              // sekundy
  
  // Konfigurace hovoru
  config: {
    difficulty: 1 | 2 | 3 | 4 | 5;
    voice: string;               // "Zephyr", "Puck", etc.
    personality: string;         // "Friendly", "Skeptical", etc.
  };
  
  // Výsledky
  score: number;                 // 0-100
  grade: 'S' | 'A' | 'B' | 'C' | 'F';
  
  // Analýza
  strengths: string[];           // ["Dobrý rapport", "Jasná nabídka"]
  weaknesses: string[];          // ["Mluvení přes klienta", "Slabé uzavření"]
  summary: string;               // AI shrnutí
  actionableTip: string;         // Konkrétní tip
  
  // Transkript (pro AI analýzu)
  transcript: TranscriptEntry[];
  
  // Metriky
  talkRatio: number;             // % kdy mluvil user
  interruptionCount: number;     // kolikrát skočil do řeči
  
  // Cena
  cost: number;                  // 3.30 Kč
  
  // NENÍ: audioUrl - nahrávky jsou jen lokálně
}

interface TranscriptEntry {
  speaker: 'user' | 'ai';
  text: string;
  timestamp: number;             // ms od začátku hovoru
}
```

#### 4.2.5 `invoices` (faktury)
```typescript
interface Invoice {
  id: string;                    // auto-generated
  branchId: string;              // FK -> branches
  tenantId: string;              // FK -> tenants
  
  // Období
  periodStart: Timestamp;        // 1.1.2026
  periodEnd: Timestamp;          // 31.1.2026
  
  // Položky
  callCount: number;             // 312
  totalMinutes: number;          // 936
  pricePerCall: number;          // 3.30
  totalAmount: number;           // 1029.60
  
  // Status
  status: 'draft' | 'sent' | 'paid' | 'overdue';
  
  // Datumy
  createdAt: Timestamp;
  sentAt?: Timestamp;
  dueDate: Timestamp;            // +3 dny od sent
  paidAt?: Timestamp;
  
  // PDF
  pdfUrl?: string;               // Firebase Storage URL
}
```

#### 4.2.6 `scenarios` (scénáře)
```typescript
interface Scenario {
  id: string;
  tenantId?: string;             // null = systémový, jinak custom
  branchId?: string;             // null = celá firma, jinak jen pobočka
  
  // Základní info
  title: string;                 // "Studený hovor: FSBO"
  subtitle: string;              // "Majitel prodává sám"
  description: string;
  
  // Mission briefing
  missionBriefing: {
    situation: string;
    objective: string;
    strategy: string;
    opening: string;
  };
  
  // Klient
  clientName: string;            // "Pan Novák"
  clientPersona: string;         // Popis osobnosti
  gender: 'male' | 'female';
  
  // Metadata
  difficulty: 1 | 2 | 3 | 4 | 5;
  tags: string[];
  industry: string;              // "real_estate"
  
  // Status
  isActive: boolean;
  isBeta: boolean;
  displayOrder: number;
}
```

#### 4.2.7 `weeklyStats` (týdenní statistiky - pro limity)
```typescript
interface WeeklyStats {
  id: string;                    // `${userId}_${weekStart}`
  userId: string;
  branchId: string;
  
  weekStart: Timestamp;          // Pondělí 00:00
  weekEnd: Timestamp;            // Neděle 23:59
  
  callCount: number;
  totalMinutes: number;
  totalCost: number;
  
  // Limit status
  limitReached: boolean;
  limitReachedAt?: Timestamp;
}
```

### 4.3 Lokální storage (IndexedDB)

```typescript
// Jen u makléře, jen posledních 5 nahrávek
interface LocalRecording {
  callId: string;                // Reference na CallRecord
  audioBlob: Blob;               // Nahrávka
  createdAt: number;             // timestamp
}

// Automaticky maže 6. a starší
const MAX_LOCAL_RECORDINGS = 5;
```

---

## 5. ARCHITEKTURA

### 5.1 High-level overview

```
┌─────────────────────────────────────────────────────────────┐
│                         KLIENT                               │
│                                                              │
│   ┌──────────────────┐    ┌──────────────────┐              │
│   │   React SPA      │    │   IndexedDB      │              │
│   │   (Frontend)     │    │   (Nahrávky)     │              │
│   └────────┬─────────┘    └──────────────────┘              │
│            │                                                 │
└────────────┼─────────────────────────────────────────────────┘
             │
             │ HTTPS
             ▼
┌─────────────────────────────────────────────────────────────┐
│                       GOOGLE CLOUD                           │
│                                                              │
│   ┌──────────────────┐    ┌──────────────────┐              │
│   │   Cloud Run      │    │   Firebase       │              │
│   │   (API Proxy)    │    │   Auth           │              │
│   └────────┬─────────┘    └──────────────────┘              │
│            │                                                 │
│            │              ┌──────────────────┐              │
│            │              │   Firestore      │              │
│            │              │   (Database)     │              │
│            │              └──────────────────┘              │
│            │                                                 │
│            │              ┌──────────────────┐              │
│            │              │   Cloud Storage  │              │
│            │              │   (PDF faktury)  │              │
│            │              └──────────────────┘              │
│            │                                                 │
│            ▼                                                 │
│   ┌──────────────────┐                                      │
│   │   Gemini Live    │                                      │
│   │   API            │                                      │
│   └──────────────────┘                                      │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

### 5.2 API Proxy (Cloud Run)

**Proč proxy:**
- ✅ API klíč nikdy neopustí server
- ✅ Logging každého hovoru (pro fakturaci)
- ✅ Enforcement limitů
- ✅ Rate limiting
- ✅ Kill switch

**Endpoints:**

```
POST /api/call/start
├── Input: { scenarioId, difficulty }
├── Auth: Firebase token
├── Logic:
│   1. Ověř token
│   2. Zkontroluj týdenní limit
│   3. Vytvoř CallRecord (draft)
│   4. Vrať session credentials
└── Output: { sessionId, credentials }

POST /api/call/end
├── Input: { sessionId, duration, transcript }
├── Auth: Firebase token
├── Logic:
│   1. Aktualizuj CallRecord
│   2. Spusť AI analýzu
│   3. Aktualizuj weeklyStats
│   4. Spočítej náklad
└── Output: { callId, analysis }

GET /api/stats/me
├── Auth: Firebase token
├── Logic: Vrať statistiky pro aktuálního uživatele
└── Output: { calls, avgScore, weeklyProgress, ... }

GET /api/stats/branch/:branchId
├── Auth: Firebase token (VP nebo Admin)
├── Logic: Vrať statistiky pobočky
└── Output: { users, calls, avgScore, costs, ... }

GET /api/admin/overview
├── Auth: Firebase token (Admin only)
├── Logic: Vrať přehled všech poboček
└── Output: { branches, totalCalls, totalCost, profit, ... }
```

### 5.3 Frontend struktura

```
src/
├── components/
│   ├── common/
│   │   ├── Button.tsx
│   │   ├── Card.tsx
│   │   ├── StatBox.tsx          # Proklikávací stat box
│   │   └── ...
│   │
│   ├── dashboard/
│   │   ├── MaklerDashboard.tsx
│   │   ├── VPDashboard.tsx
│   │   ├── AdminDashboard.tsx
│   │   └── StatDetail.tsx       # Proklik z dashboardu
│   │
│   ├── training/
│   │   ├── ScenarioLobby.tsx
│   │   ├── CallSetupModal.tsx
│   │   ├── CallScreen.tsx       # LION ENGINE
│   │   ├── CallAnalysis.tsx
│   │   └── ObjectionGauntlet.tsx
│   │
│   ├── knowledge/
│   │   ├── Library.tsx
│   │   ├── Manual.tsx
│   │   └── Objections.tsx
│   │
│   └── admin/
│       ├── BranchList.tsx
│       ├── BranchDetail.tsx
│       ├── InvoiceList.tsx
│       └── Settings.tsx
│
├── hooks/
│   ├── useAuth.ts
│   ├── useStats.ts
│   ├── useCall.ts
│   └── useLimits.ts
│
├── services/
│   ├── api.ts                   # Cloud Run calls
│   ├── firebase.ts
│   └── localStorage.ts          # IndexedDB pro nahrávky
│
├── types/
│   └── index.ts
│
└── App.tsx
```

### 5.4 Offline handling

**Princip:** KISS (Keep It Simple)

Pokud vypadne internet během hovoru:

```
1. Hovor se automaticky ukončí
2. Uživatel vidí chybovou hlášku:
   "Spojení ztraceno. Zkus to znovu."
3. Částečná data se NEUKLÁDAJÍ
4. Uživatel musí začít nový hovor

Důvod: Složitá offline synchronizace není potřeba.
Hovory trvají max 3-5 minut, lepší začít znovu.
```

**Detekce offline:**
- WebSocket disconnect → okamžité ukončení
- Timeout 10s bez odpovědi → ukončení
- Browser `navigator.onLine` event



---

## 6. DASHBOARDY

### 6.1 Princip: ČÍSLO → PROKLIK → DETAIL

Každý dashboard má stejnou logiku:
- Každé číslo je klikatelné
- Klik vede na detail nebo akci
- Konzistentní UX napříč rolemi

### 6.2 Prezident Dashboard

```
┌─────────────────────────────────────────────────────────────┐
│  👑 Prezident Sítě                                          │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌───────────────┐  ┌───────────────┐  ┌───────────────┐    │
│  │       3       │  │       8       │  │       X       │    │
│  │   ředitelů    │  │   poboček     │  │   makléřů     │    │
│  └───────┬───────┘  └───────┬───────┘  └───────┬───────┘    │
│          ↓ klik            ↓ klik            ↓ klik         │
│     [ředitelé]        [pobočky]         [makléři]            │
│                                                             │
│  ───────────────────────────────────────────────────────    │
│                                                             │
│  📊 ŘEDITELÉ                                                │
│  ┌─────────────────────────────────────────────────────┐    │
│  │  Ředitel 1      3 pobočky • 25 makléřů        →   │    │
│  │  Ředitel 2      3 pobočky • 22 makléřů        →   │    │
│  │  Ředitel 3      2 pobočky • 18 makléřů        →   │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

**Proklik akce:**
- Klik na ředitele → DirectorDashboard
- Klik na pobočku → VPDashboard
- Klik na makléře → Detail makléře

### 6.3 Ředitel Dashboard

```
┌─────────────────────────────────────────────────────────────┐
│  🏢 Ředitel                                                  │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌───────────────┐  ┌───────────────┐  ┌───────────────┐    │
│  │       3       │  │      25       │  │     312       │    │
│  │   poboček     │  │   makléřů     │  │    hovorů     │    │
│  │   [aktivní]   │  │  [celkem]     │  │  [tento měs.] │    │
│  └───────┬───────┘  └───────┬───────┘  └───────┬───────┘    │
│          ↓ klik            ↓ klik            ↓ klik         │
│    [pobočky]         [makléři]          [přehled]            │
│                                                             │
│  ───────────────────────────────────────────────────────    │
│                                                             │
│  🏢 POBOČKY                                   [tento měsíc] │
│  ┌─────────────────────────────────────────────────────┐    │
│  │  Praha 1      VP: Jan Novák • 8 makléřů      →   │    │
│  │  Praha 2      VP: Eva Svobodová • 9 makléřů  →   │    │
│  │  Brno         VP: Petr Dvořák • 8 makléřů    →   │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐    │
│  │              ➕ VYTVOŘIT POBOČKU                     │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

**Proklik akce:**
- Klik na pobočku → VPDashboard
- Klik na makléře → Detail makléře
- Vytvořit pobočku → Modal (název, VP email, VP jméno)

### 6.4 Makléř Dashboard

```
┌─────────────────────────────────────────────────────────────┐
│  👋 Ahoj [Jméno]                                            │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌───────────────┐  ┌───────────────┐  ┌───────────────┐    │
│  │      72       │  │      45       │  │   148,50 Kč   │    │
│  │   Ø skóre     │  │    hovorů     │  │    náklad     │    │
│  │  [tento měs.] │  │  [tento měs.] │  │  [tento měs.] │    │
│  └───────┬───────┘  └───────┬───────┘  └───────┬───────┘    │
│          ↓ klik            ↓ klik            ↓ klik         │
│     [graf vývoje]    [historie]       [přehled]             │
│                                                             │
│  ───────────────────────────────────────────────────────    │
│                                                             │
│  TENTO TÝDEN                                                │
│  ████████░░░░░░░░░░░░░░░░  32/80 hovorů (40%)               │
│                                                             │
│  ───────────────────────────────────────────────────────    │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐    │
│  │              ▶️  ZAČÍT TRÉNINK                      │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                             │
│  🎧 POSLEDNÍ NAHRÁVKY (5)                      [všechny →]  │
│  ┌─────────────────────────────────────────────────────┐    │
│  │  Dnes 14:32   FSBO hovor       78b    [▶️ přehrát]  │    │
│  │  Dnes 11:15   Exkluzivita      65b    [▶️ přehrát]  │    │
│  │  Včera 16:40  Follow-up        82b    [▶️ přehrát]  │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                             │
│  ⚠️ TVÉ ČASTÉ CHYBY                            [detail →]   │
│  ├── Mluvení přes klienta (12×)                             │
│  ├── Příliš rychlá řeč (8×)                                 │
│  └── Slabé uzavření (6×)                                    │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

**Proklik akce:**

| Element | Klik → |
|---------|--------|
| Ø skóre | Graf vývoje skóre |
| Počet hovorů | Historie všech hovorů |
| Náklad | Přehled nákladů po dnech |
| Progress bar | Detail týdenního postupu |
| ZAČÍT TRÉNINK | Výběr scénáře |
| Nahrávka | Přehrání + detail hovoru |
| Časté chyby | Seznam s tipy na zlepšení |

### 6.5 VP Dashboard

```
┌─────────────────────────────────────────────────────────────┐
│  📊 Pobočka [Název]                                         │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌───────────────┐  ┌───────────────┐  ┌───────────────┐    │
│  │       5       │  │     312       │  │      68       │    │
│  │   makléřů     │  │    hovorů     │  │   Ø skóre     │    │
│  │   [aktivní]   │  │  [tento měs.] │  │  [tento měs.] │    │
│  └───────┬───────┘  └───────┬───────┘  └───────┬───────┘    │
│          ↓ klik            ↓ klik            ↓ klik         │
│    [seznam]          [přehled]         [vývoj]              │
│                                                             │
│  ┌───────────────┐                                          │
│  │  1 029,60 Kč  │                                          │
│  │    náklad     │                                          │
│  │  [tento měs.] │                                          │
│  └───────┬───────┘                                          │
│          ↓ klik                                             │
│     [detail po makléřích]                                   │
│                                                             │
│  ───────────────────────────────────────────────────────    │
│                                                             │
│  🏆 ŽEBŘÍČEK TÝMU                            [tento týden]  │
│  ┌─────────────────────────────────────────────────────┐    │
│  │  🥇 Petr Novák        89 hov.   78 skóre       →   │    │
│  │  🥈 Eva Svobodová     76 hov.   72 skóre       →   │    │
│  │  🥉 Jan Dvořák        68 hov.   65 skóre       →   │    │
│  │     Marie Černá       45 hov.   62 skóre       →   │    │
│  │     Tomáš Veselý      34 hov.   58 skóre       →   │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                             │
│  ⚠️ ČASTÉ CHYBY NA POBOČCE                     [detail →]   │
│  ├── Mluvení přes klienta (45×)                             │
│  ├── Slabé uzavření (38×)                                   │
│  └── Příliš rychlá řeč (24×)                                │
│                                                             │
│  ───────────────────────────────────────────────────────    │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐    │
│  │              ▶️  ZAČÍT TRÉNINK                      │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐    │
│  │              ➕ PŘIDAT MAKLÉŘE                      │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

**Proklik akce:**

| Element | Klik → |
|---------|--------|
| Počet makléřů | Seznam makléřů |
| Počet hovorů | Přehled hovorů po dnech/makléřích |
| Ø skóre | Graf vývoje skóre pobočky |
| Náklad | Detail nákladů po makléřích |
| Makléř v žebříčku | Detail makléře |
| Časté chyby | Agregované chyby + tipy |
| Přidat makléře | Modal (jméno + email) |

### 6.6 VP → Detail makléře

```
┌─────────────────────────────────────────────────────────────┐
│  ← Zpět na pobočku                                          │
│                                                             │
│  👤 [Jméno makléře]                                         │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌───────────────┐  ┌───────────────┐  ┌───────────────┐    │
│  │      58       │  │      34       │  │   112,20 Kč   │    │
│  │   Ø skóre     │  │    hovorů     │  │    náklad     │    │
│  └───────┬───────┘  └───────┬───────┘  └───────┬───────┘    │
│          ↓                 ↓                  ↓              │
│     [vývoj]          [historie]         [přehled]           │
│                                                             │
│  ───────────────────────────────────────────────────────    │
│                                                             │
│  📈 VÝVOJ SKÓRE                                             │
│  Týden 1: ██████░░░░  52                                    │
│  Týden 2: ███████░░░  56                                    │
│  Týden 3: ████████░░  61                                    │
│  Týden 4: ████████░░  63  📈 +11 bodů za měsíc              │
│                                                             │
│  ───────────────────────────────────────────────────────    │
│                                                             │
│  ⚠️ JEHO ČASTÉ CHYBY                                        │
│  ├── Mluvení přes klienta (18×) ← HLAVNÍ PROBLÉM            │
│  ├── Nejistá intonace (12×)                                 │
│  └── Nezvládá námitky na cenu (9×)                          │
│                                                             │
│  ───────────────────────────────────────────────────────    │
│                                                             │
│  📋 AI DOPORUČENÍ                                           │
│  "Tomáš zlepšuje skóre (+11 bodů), ale potřebuje            │
│   pracovat na aktivním naslouchání. Doporučuji              │
│   1:1 meeting zaměřený na techniku práce s námitkami."      │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### 6.7 Admin Dashboard

```
┌─────────────────────────────────────────────────────────────┐
│  💼 Admin Dashboard                                         │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌───────────────┐  ┌───────────────┐  ┌───────────────┐    │
│  │       5       │  │    1 087      │  │      68       │    │
│  │   poboček     │  │    hovorů     │  │   Ø skóre     │    │
│  │   [aktivní]   │  │  [tento měs.] │  │  [tento měs.] │    │
│  └───────┬───────┘  └───────┬───────┘  └───────┬───────┘    │
│          ↓                 ↓                  ↓              │
│    [seznam]          [přehled]          [vývoj]             │
│                                                             │
│  ───────────────────────────────────────────────────────    │
│                                                             │
│  💰 FINANCE                                                 │
│  ┌───────────────┐  ┌───────────────┐  ┌───────────────┐    │
│  │  2 174,00 Kč  │  │  3 587,10 Kč  │  │  1 413,10 Kč  │    │
│  │   náklad      │  │  fakturace    │  │    ZISK       │    │
│  │   [Google]    │  │  [klienti]    │  │    [65%]      │    │
│  └───────┬───────┘  └───────┬───────┘  └───────────────┘    │
│          ↓                 ↓                                │
│     [API usage]      [faktury]                              │
│                                                             │
│  ───────────────────────────────────────────────────────    │
│                                                             │
│  🏢 POBOČKY                                   [tento měsíc] │
│  ┌─────────────────────────────────────────────────────┐    │
│  │  MM Praha 1     312 hov.   1 029,60 Kč   ✅    →   │    │
│  │  MM Praha 2     287 hov.     947,10 Kč   ✅    →   │    │
│  │  MM Brno        198 hov.     653,40 Kč   🟡    →   │    │
│  │  MM Ostrava     156 hov.     514,80 Kč   ✅    →   │    │
│  │  MM Plzeň       134 hov.     442,20 Kč   ✅    →   │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                             │
│  ⚠️ ALERTY                                                  │
│  🟡 MM Brno - 78% týdenního limitu                          │
│  🔴 MM Praha 2 - faktura po splatnosti (2 dny)              │
│                                                             │
│  ───────────────────────────────────────────────────────    │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐    │
│  │              ➕ PŘIDAT POBOČKU                      │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

**Proklik akce:**

| Element | Klik → |
|---------|--------|
| Počet poboček | Seznam poboček |
| Počet hovorů | Přehled po pobočkách/dnech |
| Ø skóre | Graf vývoje všech poboček |
| Náklad Google | Detail API usage |
| Fakturace | Seznam faktur + status |
| Pobočka v seznamu | Detail pobočky |
| Alert | Detail problému + akce |
| Přidat pobočku | Modal + generování kódu |

### 6.8 Admin → Detail pobočky

Stejný layout jako VP Dashboard + navíc:

```
│  ───────────────────────────────────────────────────────    │
│                                                             │
│  💰 FINANCE POBOČKY                                         │
│  ├── Náklad: 624,00 Kč (312 × 2,00 Kč)                      │
│  ├── Fakturace: 1 029,60 Kč (312 × 3,30 Kč)                 │
│  └── Tvůj zisk: 405,60 Kč                                   │
│                                                             │
│  📄 FAKTURY                                                 │
│  ├── Leden 2026: 1 029,60 Kč  [Zaplaceno ✅]  [PDF]         │
│  ├── Únor 2026:    947,10 Kč  [Čeká 🟡]       [PDF]         │
│                                                             │
│  ⚙️ NASTAVENÍ                                               │
│  ├── Týdenní limit: 80 hovorů/makléř        [změnit]        │
│  ├── Degradační limit: 10 hov/týden         [změnit]        │
│  └── Status: Aktivní                        [deaktivovat]   │
│                                                             │
```



---

## 7. LIMITY A GAMIFIKACE

### 7.1 Systém limitů

```
┌─────────────────────────────────────────────────────────────┐
│                                                             │
│  DEN        →  Monitoring + upozornění (NEZASTAVUJE)        │
│  TÝDEN      →  Hard limit (ZASTAVUJE)                       │
│  MĚSÍC      →  Fakturace                                    │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### 7.2 Defaultní limity

| Úroveň | Limit | Účel |
|--------|-------|------|
| **Den** | ∞ (bez limitu) | Monitoring |
| **Týden** | 80 hovorů / 240 min | Kontrola nákladů |
| **Degradovaný** | 10 hovorů / 30 min | Při neplacení |

### 7.3 Upozornění

**Denní (in-app, nezastavuje):**

| Stav | Zpráva |
|------|--------|
| 80% denního průměru | 🟡 "Dnes už 16 hovorů - super tempo!" |
| 100%+ denního průměru | 🟠 "Dnes 20+ hovorů! Paráda, šetři síly na zbytek týdne." |

**Týdenní (in-app + email, zastavuje):**

| Stav | Akce |
|------|------|
| 70% | 🟡 In-app upozornění makléř |
| 90% | 🟠 In-app + Email VP + Email Admin |
| 100% | 🔴 **STOP** - makléř nemůže volat do pondělí |

### 7.4 Gamifikace místo limitů

Makléř NEVIDÍ "limit", vidí "skóre/cíl":

```
❌ ŠPATNĚ:  "Zbývá ti 8 hovorů do limitu"
✅ DOBŘE:   "72/80 - ještě 8 a máš PERFECT WEEK! 🏆"
```

**Achievementy:**

| Achievement | Podmínka |
|-------------|----------|
| 🏆 Perfect Week | 80/80 hovorů v týdnu |
| 📈 Rising Star | +20 bodů skóre za měsíc |
| 🎯 Sharpshooter | 5× po sobě skóre 80+ |
| 🔥 On Fire | 10 hovorů v jednom dni |
| 👂 Good Listener | Talk ratio pod 40% |

### 7.5 UI při dosažení limitu

```
┌─────────────────────────────────────────────────────────────┐
│                                                             │
│               🏆 PERFECT WEEK! 🏆                            │
│                                                             │
│               80/80 hovorů                                  │
│                                                             │
│       Dosáhl jsi maxima pro tento týden.                    │
│       Odpočiň si - zasloužíš to!                            │
│                                                             │
│       Nový týden začíná: pondělí 00:00                      │
│       (za 2 dny 14 hodin)                                   │
│                                                             │
│       ┌───────────────────────────────────────┐             │
│       │    📚 Studovat znalostní bázi         │             │
│       └───────────────────────────────────────┘             │
│                                                             │
│       ┌───────────────────────────────────────┐             │
│       │    📊 Zobrazit týdenní statistiky     │             │
│       └───────────────────────────────────────┘             │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

## 8. FAKTURACE

### 8.1 Parametry

| Parametr | Hodnota |
|----------|---------|
| Cena/hovor | 3,30 Kč |
| Generování | Automaticky 1. den měsíce |
| Odeslání | Email s PDF |
| Splatnost | 3 dny od odeslání |
| Degradace | Po 7 dnech po splatnosti |

### 8.2 Flow

```
1. KONEC MĚSÍCE (1. den nového měsíce, 00:00)
   │
   ├── Cloud Function spočítá:
   │   └── Počet hovorů × 3,30 Kč
   │
   ├── Vygeneruje PDF fakturu
   │
   ├── Uloží do Firebase Storage
   │
   ├── Vytvoří Invoice record (status: 'sent')
   │
   └── Pošle email VP:
       "Faktura za leden: 1 029,60 Kč
        Splatnost: 4.2.2026
        [Stáhnout PDF]"

2. VP VIDÍ V APPCE
   │
   └── 📄 Nová faktura: 1 029,60 Kč
       [Stáhnout PDF] [Označit jako zaplacenou]

3. SPLATNOST (+3 dny)
   │
   ├── Zaplaceno (VP klikne nebo Admin označí)
   │   └── Status: 'paid' ✅
   │
   └── Nezaplaceno
       ├── Status: 'overdue'
       ├── Email VP: "Faktura po splatnosti"
       └── Email Admin: Alert

4. +7 DNÍ PO SPLATNOSTI
   │
   ├── Status pobočky: 'degraded'
   ├── Limit: 10 hovorů/týden
   ├── Email VP: "Omezený režim - uhraďte fakturu"
   └── Email Admin: Alert

5. PO ZAPLACENÍ
   │
   ├── Admin označí jako zaplacenou
   ├── Status pobočky: 'active'
   └── Limity obnoveny
```

### 8.3 PDF faktura - obsah

```
┌─────────────────────────────────────────────────────────────┐
│                                                             │
│  VOLAN ROBOTIC                                              │
│  AI Trenér cold callingu                                    │
│                                                             │
│  ─────────────────────────────────────────────────────────  │
│                                                             │
│  FAKTURA č. 2026-01-001                                     │
│  Datum vystavení: 1.2.2026                                  │
│  Datum splatnosti: 4.2.2026                                 │
│                                                             │
│  ─────────────────────────────────────────────────────────  │
│                                                             │
│  Odběratel:                                                 │
│  MM Reality - Praha 1                                       │
│  Kontakt: Jan Novák (jan.novak@mmreality.cz)                │
│                                                             │
│  ─────────────────────────────────────────────────────────  │
│                                                             │
│  POLOŽKY                                                    │
│                                                             │
│  Období: 1.1.2026 - 31.1.2026                               │
│                                                             │
│  Tréninkové hovory          312 ks × 3,30 Kč   1 029,60 Kč  │
│                                                             │
│  ─────────────────────────────────────────────────────────  │
│                                                             │
│  CELKEM K ÚHRADĚ:                           1 029,60 Kč     │
│                                                             │
│  ─────────────────────────────────────────────────────────  │
│                                                             │
│  Platební údaje:                                            │
│  Číslo účtu: XXXX / XXXX                                    │
│  Variabilní symbol: 202601001                               │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

## 9. NOTIFIKACE

### 9.1 Přehled kanálů

| Kanál | Makléř | VP | Admin |
|-------|--------|-----|-------|
| In-app | ✅ | ✅ | ✅ |
| Email | ❌ (žádné) | ✅ | ✅ |

### 9.2 Notifikace makléř (jen in-app)

| Událost | Zpráva |
|---------|--------|
| 70% týdenního limitu | "56/80 hovorů - skvělé tempo!" |
| 90% týdenního limitu | "72/80 - už jen 8 do Perfect Week!" |
| 100% limitu | "🏆 Perfect Week! Nový týden v pondělí." |
| Nový achievement | "🎯 Získal jsi achievement: Rising Star!" |

### 9.3 Notifikace VP (in-app + email)

| Událost | Kanál | Zpráva |
|---------|-------|--------|
| Makléř 90% limitu | Email | "Petr Novák dosáhl 90% týdenního limitu" |
| Makléř 100% limitu | Email | "Petr Novák - týden dokončen (80/80)" |
| Nová faktura | Email + In-app | "Faktura za leden: 1 029,60 Kč" |
| Faktura po splatnosti | Email | "⚠️ Faktura po splatnosti" |
| Degradace aktivována | Email + In-app | "🔴 Omezený režim aktivován" |
| Týdenní report | Email (pondělí 8:00) | Viz 9.5 |
| Měsíční report | Email (1. den měsíce) | Souhrn měsíce + faktura |

### 9.4 Notifikace Admin (in-app + email)

| Událost | Kanál | Zpráva |
|---------|-------|--------|
| Pobočka 90% limitu | Email | "MM Brno - 90% týdenního limitu" |
| Faktura po splatnosti | Email | "⚠️ MM Praha 2 - faktura po splatnosti" |
| Degradace aktivována | Email | "🔴 MM Praha 2 - degradace" |
| Nová registrace VP | Email | "Nový VP: Jan Novák (MM Praha 1)" |
| Týdenní report | Email (pondělí 8:00) | Viz 9.6 |
| Měsíční report | Email (1. den měsíce) | Souhrn + zisk + faktury |

### 9.5 Týdenní report VP (pondělí 8:00)

```
Předmět: 📊 VOLAN: Týdenní přehled - MM Praha 1

Dobrý den,

Přehled za minulý týden (1.1. - 7.1.2026):

SOUHRN
├── Celkem hovorů: 187
├── Průměrné skóre: 71 (+3 oproti minulému týdnu)
├── Náklad: 617,10 Kč
└── Nejaktivnější: Petr Novák (45 hovorů)

TOP 3 MAKLÉŘI
1. Petr Novák - 45 hov. / 78 skóre
2. Eva Svobodová - 38 hov. / 72 skóre
3. Jan Dvořák - 34 hov. / 68 skóre

OBLASTI KE ZLEPŠENÍ
├── Mluvení přes klienta (23×)
└── Slabé uzavření (18×)

TIP NA PORADU
"Zaměřte se na techniku aktivního naslouchání."

---
Volan Robotic
```

### 9.6 Týdenní report Admin (pondělí 8:00)

```
Předmět: 📊 VOLAN Admin: Týdenní přehled

SOUHRN VŠECH POBOČEK (1.1. - 7.1.2026)

├── Celkem hovorů: 542
├── Náklad Google: 1 084,00 Kč
├── Fakturace: 1 788,60 Kč
└── ZISK: 704,60 Kč

POBOČKY
1. MM Praha 1:  187 hov. / 617,10 Kč ✅
2. MM Praha 2:  134 hov. / 442,20 Kč ✅
3. MM Brno:      98 hov. / 323,40 Kč ✅
4. MM Ostrava:   78 hov. / 257,40 Kč ✅
5. MM Plzeň:     45 hov. / 148,50 Kč ✅

ALERTY
🟡 MM Brno - blízko limitu (78%)
✅ Ostatní v normě

FAKTURY
├── Zaplacené: 4
├── Čekající: 1 (MM Brno)
└── Po splatnosti: 0

---
Volan Robotic Admin
```

### 9.7 Měsíční report VP (1. den měsíce)

```
Předmět: 📊 VOLAN: Měsíční souhrn - Leden 2026

Dobrý den,

Přehled za leden 2026:

SOUHRN MĚSÍCE
├── Celkem hovorů: 312
├── Průměrné skóre: 71 (+5 oproti prosinci)
├── Celkový čas: 15h 36min
└── Náklad: 1 029,60 Kč

TOP MAKLÉŘ MĚSÍCE
🏆 Petr Novák - 89 hovorů, skóre 78

NEJVĚTŠÍ ZLEPŠENÍ
📈 Tomáš Veselý - +15 bodů skóre

FAKTURA
├── Číslo: 2026-01-001
├── Částka: 1 029,60 Kč
├── Splatnost: 4.2.2026
└── [Stáhnout PDF]

---
Volan Robotic
```

### 9.8 Měsíční report Admin (1. den měsíce)

```
Předmět: 📊 VOLAN Admin: Měsíční souhrn - Leden 2026

FINANČNÍ SOUHRN

├── Celkem hovorů: 1 087
├── Náklad Google: 2 174,00 Kč
├── Fakturováno: 3 587,10 Kč
└── ČISTÝ ZISK: 1 413,10 Kč (65%)

POBOČKY
1. MM Praha 1:  312 hov. / 1 029,60 Kč ✅ Zaplaceno
2. MM Praha 2:  287 hov. /   947,10 Kč ✅ Zaplaceno
3. MM Brno:     198 hov. /   653,40 Kč 🟡 Čeká
4. MM Ostrava:  156 hov. /   514,80 Kč ✅ Zaplaceno
5. MM Plzeň:    134 hov. /   442,20 Kč ✅ Zaplaceno

FAKTURY TENTO MĚSÍC
├── Odesláno: 5
├── Zaplaceno: 4
├── Čeká: 1
└── Po splatnosti: 0

ROK 2026 CELKEM (YTD)
├── Hovorů: 1 087
├── Zisk: 1 413,10 Kč
└── Průměr/měsíc: 1 413,10 Kč

---
Volan Robotic Admin
```

---

## 10. BEZPEČNOST

### 10.1 Autentizace

| Metoda | Implementace |
|--------|--------------|
| Login | Google OAuth (Firebase Auth) |
| 2FA | Ne (Google to řeší) |
| Session | Firebase Auth tokens |
| Expirace | 1 hodina (auto-refresh) |

### 10.2 Autorizace (Firebase Security Rules)

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    
    // Helper funkce
    function isAuth() {
      return request.auth != null;
    }
    
    function isAdmin() {
      return isAuth() && 
        get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin';
    }
    
    function isPresident() {
      return isAuth() && 
        get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'president';
    }
    
    function isDirector() {
      return isAuth() && 
        get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'director';
    }
    
    function isMyDirector(userDirectorId) {
      return isDirector() && userDirectorId == request.auth.uid;
    }
    
    function isVP(branchId) {
      return isAuth() && 
        get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'vp' &&
        get(/databases/$(database)/documents/users/$(request.auth.uid)).data.branchId == branchId;
    }
    
    function isBranchMember(branchId) {
      return isAuth() && 
        get(/databases/$(database)/documents/users/$(request.auth.uid)).data.branchId == branchId;
    }
    
    // Users
    match /users/{userId} {
      allow read: if isAuth() && (
        request.auth.uid == userId ||           // Vlastní
        isAdmin() ||                            // Admin vše
        isPresident() ||                        // Prezident vše
        isMyDirector(get(/databases/$(database)/documents/users/$(userId)).data.directorId) ||  // Ředitel své
        (isVP(get(/databases/$(database)/documents/users/$(userId)).data.branchId))            // VP své pobočky
      );
      allow write: if isAdmin();
    }
    
    // Branches
    match /branches/{branchId} {
      allow read: if isAuth() && (
        isAdmin() ||                            // Admin vše
        isPresident() ||                        // Prezident vše
        isMyDirector(resource.data.directorId) || // Ředitel své
        isVP(branchId) ||                       // VP své pobočky
        isBranchMember(branchId)                // Makléř své pobočky
      );
      allow write: if isAdmin() || isMyDirector(resource.data.directorId);  // Admin nebo Ředitel
    }
    
    // Calls
    match /calls/{callId} {
      allow read: if isAuth() && (
        resource.data.userId == request.auth.uid ||  // Vlastní
        isAdmin() ||                                 // Admin vše
        isPresident() ||                             // Prezident vše
        isMyDirector(get(/databases/$(database)/documents/users/$(resource.data.userId)).data.directorId) ||  // Ředitel své pobočky
        isVP(resource.data.branchId)                 // VP své pobočky
      );
      allow create: if isAuth() && request.resource.data.userId == request.auth.uid;
      allow update, delete: if isAdmin();
    }
    
    // Invoices - fakturuje se VP (pobočce)
    match /invoices/{invoiceId} {
      allow read: if isAuth() && (
        isAdmin() ||                                 // Admin vše
        isPresident() ||                             // Prezident vše
        isMyDirector(get(/databases/$(database)/documents/branches/$(resource.data.branchId)).data.directorId) ||  // Ředitel své pobočky
        isVP(resource.data.branchId)                 // VP své pobočky (fakturuje se jemu)
      );
      allow write: if isAdmin();
    }
  }
}
```

### 10.3 Rate limiting (Cloud Run)

| Endpoint | Limit |
|----------|-------|
| /api/call/start | 100/den/user |
| /api/call/end | 100/den/user |
| /api/stats/* | 1000/den/user |

### 10.4 Audit log

```typescript
interface AuditLog {
  id: string;
  timestamp: Timestamp;
  userId: string;
  action: 'login' | 'call_start' | 'call_end' | 'user_create' | 'settings_change';
  details: object;
  ip?: string;
}
```

**Logujeme:**
- ✅ Login/logout
- ✅ Zahájení/ukončení hovoru
- ✅ Vytvoření/smazání uživatele
- ✅ Změna nastavení

**NELOGUJEME:**
- ❌ Obsah hovorů (žádné nahrávky na serveru)
- ❌ Transkript (privacy)

### 10.5 Podpora (Tier 2)

| Kanál | Popis |
|-------|-------|
| FAQ stránka | Nejčastější otázky v appce |
| "Jak začít" tutoriál | Onboarding průvodce |
| Email podpora | podpora@volanrobotic.cz (Admin odpovídá) |
| In-app "Nahlásit problém" | Formulář → email Admin |

**Response time:** Do 24 hodin (pracovní dny)

**In-app "Nahlásit problém" formulář:**
```
┌─────────────────────────────────────────────────────────────┐
│  🐛 Nahlásit problém                                        │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  Typ problému: [▼ Vyberte]                                  │
│  ├── Technický problém                                      │
│  ├── Problém s hovorem                                      │
│  ├── Problém s fakturací                                    │
│  └── Jiné                                                   │
│                                                             │
│  Popis:                                                     │
│  ┌─────────────────────────────────────────────────────┐    │
│  │                                                     │    │
│  │                                                     │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐    │
│  │              📤 Odeslat                             │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

Automaticky se přiloží:
- User ID, Branch ID
- Verze aplikace
- Poslední 3 chybové logy

---

## 11. TECHNICKÝ STACK

### 11.1 Frontend

| Technologie | Verze | Účel |
|-------------|-------|------|
| React | 19.x | UI framework |
| TypeScript | 5.x | Type safety |
| Vite | 6.x | Build tool |
| TailwindCSS | 3.x | Styling |
| Firebase SDK | 10.x | Auth, Firestore |

### 11.2 Backend

| Technologie | Účel |
|-------------|------|
| Cloud Run | API proxy server |
| Node.js 20 | Runtime |
| Express | HTTP framework |
| Firebase Admin SDK | Server-side Firebase |

### 11.3 Infrastructure

| Služba | Účel |
|--------|------|
| Firebase Auth | Autentizace |
| Firestore | Databáze |
| Cloud Storage | PDF faktury |
| Cloud Run | API server |
| Cloud Scheduler | Cron jobs (faktury, reporty) |
| Cloud Functions | Triggered events |

### 11.4 External APIs

| API | Účel |
|-----|------|
| Gemini Live API | Voice AI |
| Gemini Flash API | Analýza hovorů |

### 11.5 Náklady infrastruktury (odhad)

| Služba | Free tier | Odhad po pilotu |
|--------|-----------|-----------------|
| Firebase Auth | 50k MAU | Zdarma |
| Firestore | 1GB + 50k reads/day | ~$5/měsíc |
| Cloud Storage | 5GB | ~$1/měsíc |
| Cloud Run | 2M requests/month | ~$5/měsíc |
| **Celkem infra** | | **~$11/měsíc** |
| **Gemini API** | | **~$50-100/měsíc** (podle usage) |



---

## 12. FÁZE IMPLEMENTACE

### 12.1 Přehled fází

```
┌─────────────────────────────────────────────────────────────┐
│  FÁZE 0: Příprava (1 týden)                                 │
│  └── Firebase projekt, Cloud Run setup, cleanup kódu        │
├─────────────────────────────────────────────────────────────┤
│  FÁZE 1: Core MVP (2-3 týdny)                               │
│  └── Auth, role, dashboard, trénink, limity                 │
├─────────────────────────────────────────────────────────────┤
│  FÁZE 2: Business (1-2 týdny)                               │
│  └── Fakturace, degradace, notifikace, export               │
├─────────────────────────────────────────────────────────────┤
│  FÁZE 3: Polish (1 týden)                                   │
│  └── Testování, UX vylepšení, dokumentace                   │
├─────────────────────────────────────────────────────────────┤
│  FÁZE 4: Pilot (ongoing)                                    │
│  └── 5 poboček MM Reality, feedback, iterace                │
└─────────────────────────────────────────────────────────────┘
```

### 12.2 FÁZE 0: Příprava (1 týden)

**Cíl:** Připravit infrastrukturu a vyčistit existující kód.

| Task | Popis | Priorita |
|------|-------|----------|
| 0.1 | Vytvořit nový Firebase projekt | 🔴 |
| 0.2 | Nastavit Cloud Run projekt | 🔴 |
| 0.3 | Nastavit Firestore collections | 🔴 |
| 0.4 | Cleanup existujícího kódu (smazat dead code) | 🔴 |
| 0.5 | Opravit API klíč bug (Library, ObjectionGauntlet) | 🔴 |
| 0.6 | Vytvořit novou project strukturu | 🔴 |

**Deliverables:**
- [ ] Firebase projekt s Firestore + Auth
- [ ] Cloud Run service (prázdný skeleton)
- [ ] Čistý codebase bez dead code
- [ ] Nová folder struktura

### 12.3 FÁZE 1: Core MVP (2-3 týdny)

**Cíl:** Základní funkční aplikace s rolemi a tréninkem.

#### Týden 1: Auth + Role

| Task | Popis | Priorita |
|------|-------|----------|
| 1.1 | Google OAuth login | 🔴 |
| 1.2 | Role systém (admin/president/director/vp/makler) | 🔴 |
| 1.3 | Onboarding Prezidenta a Ředitele | 🔴 |
| 1.4 | Onboarding VP (automaticky při vytvoření pobočky) | 🔴 |
| 1.5 | Přidání makléře VP | 🔴 |
| 1.6 | Firebase Security Rules | 🔴 |

#### Týden 2: Dashboardy

| Task | Popis | Priorita |
|------|-------|----------|
| 1.7 | Prezident dashboard | 🔴 |
| 1.8 | Ředitel dashboard | 🔴 |
| 1.9 | Makléř dashboard | 🔴 |
| 1.10 | VP dashboard | 🔴 |
| 1.11 | Admin dashboard | 🔴 |
| 1.12 | Proklikávací navigace | 🔴 |
| 1.13 | Detail makléře (pro VP/Ředitel/Prezident) | 🔴 |
| 1.14 | Detail pobočky (pro Admin/Ředitel/Prezident) | 🔴 |

#### Týden 3: Trénink + Limity

| Task | Popis | Priorita |
|------|-------|----------|
| 1.15 | Cloud Run API proxy | 🔴 |
| 1.16 | Voice trénink (přenos LION ENGINE) | 🔴 |
| 1.17 | AI analýza (přenos z existujícího) | 🔴 |
| 1.18 | Ukládání CallRecord do Firestore | 🔴 |
| 1.19 | Týdenní limity + enforcement | 🔴 |
| 1.20 | Lokální nahrávky (IndexedDB, 5 posledních) | 🟡 |

**Deliverables:**
- [ ] Funkční login s rolemi
- [ ] 5 dashboardů (prezident/ředitel/makléř/VP/admin)
- [ ] Voice trénink funguje
- [ ] Data se ukládají do Firestore
- [ ] Limity fungují

### 12.4 FÁZE 2: Business (1-2 týdny)

**Cíl:** Fakturace, notifikace a business logika.

#### Týden 4: Fakturace

| Task | Popis | Priorita |
|------|-------|----------|
| 2.1 | Generování PDF faktury | 🔴 |
| 2.2 | Cloud Scheduler pro měsíční faktury | 🔴 |
| 2.3 | Email s fakturou (SendGrid/Firebase) | 🔴 |
| 2.4 | Invoice management v admin | 🔴 |
| 2.5 | Degradace při neplacení | 🔴 |

#### Týden 5: Notifikace + Export

| Task | Popis | Priorita |
|------|-------|----------|
| 2.6 | In-app notifikace (limit warnings) | 🔴 |
| 2.7 | Email notifikace VP | 🔴 |
| 2.8 | Email notifikace Admin | 🔴 |
| 2.9 | Týdenní report (pondělí) | 🟡 |
| 2.10 | Export CSV | 🟡 |

**Deliverables:**
- [ ] Automatické faktury PDF
- [ ] Email notifikace fungují
- [ ] Degradace funguje
- [ ] Export dat

### 12.5 FÁZE 3: Polish (1 týden)

**Cíl:** Testování, UX vylepšení, příprava na pilot.

| Task | Popis | Priorita |
|------|-------|----------|
| 3.1 | End-to-end testování | 🔴 |
| 3.2 | Mobile responsive check | 🔴 |
| 3.3 | Error handling + fallbacks | 🔴 |
| 3.4 | Loading states | 🟡 |
| 3.5 | Onboarding tutorial | 🟡 |
| 3.6 | FAQ / Help stránka | 🟡 |
| 3.7 | Privacy policy stránka | 🔴 |
| 3.8 | Nahlásit problém (in-app) | 🟡 |
| 3.9 | Smazání účtu (GDPR) | 🟡 |

**Deliverables:**
- [ ] Otestovaná aplikace
- [ ] Responsive na mobilu
- [ ] Dokumentace pro VP

### 12.6 FÁZE 4: Pilot

**Cíl:** Spuštění s 5 pobočkami MM Reality.

**Týden 1:**
- Onboarding 5 VP
- Monitoring
- Hotfix případných bugů

**Týden 2-4:**
- Sběr feedbacku
- Iterace na základě reálného použití
- První faktury

**Metriky úspěchu:**
| Metrika | Cíl |
|---------|-----|
| Aktivní makléři | 25+ (5 VP × 5 makléřů) |
| Hovorů/týden | 200+ |
| Průměrné skóre | Roste o 10% měsíčně |
| Zaplacené faktury | 100% |
| NPS od VP | 7+ |

---

## 13. CO ZACHOVAT Z EXISTUJÍCÍ APLIKACE

### 13.1 Přenést beze změny

| Komponenta | Soubor | Důvod |
|------------|--------|-------|
| LION ENGINE | CallScreen.tsx (audio processing) | Funguje skvěle |
| AI Analýza prompt | CallAnalysis.tsx | Dobrá tolerance ASR chyb |
| Scénáře | types.ts (CORE_SCENARIOS) | Hotový obsah |
| Námitky DB | tips.ts (OBJECTIONS_DB) | 30 námítek hotovo |
| Metodika | tips.ts (MANUAL_*) | Hotový obsah |
| Difficulty systém | CallScreen.tsx | 5 levelů funguje |
| Grade systém | CallAnalysis.tsx | S/A/B/C/F funguje |

### 13.2 Refaktorovat

| Komponenta | Co změnit |
|------------|-----------|
| App.tsx | Přidat routing, role-based views |
| Dashboard.tsx | Rozdělit na 3 (Makléř/VP/Admin) |
| ScenarioLobby.tsx | Připojit na Firestore |
| CallSetupModal.tsx | Přidat check limitů |

### 13.3 Smazat (dead code)

| Soubor | Řádků |
|--------|-------|
| ProfiDashboard.tsx | 186 |
| TrainingPlans.tsx | 147 |
| ProgressChart.tsx | 134 |
| DevPanel.tsx | 33 |
| AdviceCenter.tsx | 22 |
| Avatar.tsx | 76 |
| robot-image.ts | 1 (obří base64) |
| **CELKEM** | **~600 řádků** |

### 13.4 Opravit bugy

| Bug | Soubor | Oprava |
|-----|--------|--------|
| API klíč `process.env` | Library.tsx | Změnit na `import.meta.env.VITE_*` |
| API klíč `process.env` | ObjectionGauntletScreen.tsx | Změnit na `import.meta.env.VITE_*` |
| Audio URL blob | CallScreen.tsx | Ukládat do IndexedDB |

---

## 14. PŘÍLOHY

### 14.1 Wireframes

Viz sekce 6 (Dashboardy) - ASCII wireframes.

### 14.2 API dokumentace

Viz sekce 5.2 (API Proxy endpoints).

### 14.3 Datový slovník

Viz sekce 4.2 (Firestore Collections).

---

## 15. ZÁVĚR

### 15.1 Klíčové metriky úspěchu

| Metrika | Pilot (3 měsíce) | Rok 1 |
|---------|------------------|-------|
| Pobočky | 5 | 20+ |
| Aktivní makléři | 25 | 100+ |
| Hovorů/měsíc | 1,000 | 5,000+ |
| MRR | 3,300 Kč | 16,500 Kč+ |
| Zisk | 1,300 Kč/měs | 6,500 Kč+/měs |

### 15.2 Rizika

| Riziko | Pravděpodobnost | Dopad | Mitigace |
|--------|-----------------|-------|----------|
| VP neplatí | Střední | Střední | Degradace, ne hard block |
| Gemini API zdraží | Nízká | Vysoký | Možnost přejít na jiný model |
| Makléři netrénují | Střední | Vysoký | Gamifikace, VP tlak |
| Technické problémy | Nízká | Střední | Monitoring, alerting |

### 15.3 Další kroky

1. ✅ Bible dokument (HOTOVO - verze 1.1)
2. ✅ Tech Spec - rozšířená hierarchie (HOTOVO - IMPLEMENTACNI_PLAN_ROLE.md)
3. ✅ FÁZE 0: Příprava infrastruktury (HOTOVO)
4. ✅ FÁZE 1: Core MVP - rozšířené role (HOTOVO)
5. ⬜ FÁZE 2: Business logika
6. ⬜ FÁZE 3: Polish
7. ⬜ FÁZE 4: Pilot

---

**Dokument vytvořen:** 7. ledna 2026  
**Aktualizováno:** 12. ledna 2026 (přidána rozšířená hierarchie: Prezident, Ředitel)  
**Autoři:** Farky + Claude  
**Verze:** 1.1  

---

*"Každý expert byl jednou začátečník. Trénink dělá mistra."*  
— Volan Robotic

