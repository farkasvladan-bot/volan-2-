# 🔍 KONTROLA SOULADU S BIBLE.md

**Datum:** 12. ledna 2026  
**Cíl:** Ověřit, jestli implementace Volan V2 odpovídá BIBLE.md

---

## ⚠️ NESOULADY - ROZŠÍŘENÁ HIERARCHIE

### 1. ROLE HIERARCHIE

**BIBLE.md (řádek 79-103):**
```
Admin → VP → Makléř
```

**Aktuální implementace:**
```
Admin → Prezident → Ředitel → VP → Makléř
```

**Status:** ⚠️ **ROZŠÍŘENO** - Přidali jsme 2 nové role (Prezident, Ředitel)

**Důvod:** Podle IMPLEMENTACNI_PLAN_ROLE.md jsme implementovali rozšířenou hierarchii pro větší škálovatelnost.

**Dopad:**
- ✅ **Pozitivní:** Lepší škálovatelnost pro větší organizace
- ⚠️ **Pozor:** BIBLE nepočítá s těmito rolemi
- ⚠️ **Pozor:** Security Rules v BIBLE neobsahují prezident/director

**Doporučení:**
- Buď aktualizovat BIBLE.md o tyto role
- Nebo zachovat jednoduchou hierarchii z BIBLE (Admin → VP → Makléř)

---

### 2. USER INTERFACE

**BIBLE.md (řádek 282-300):**
```typescript
interface User {
  role: 'admin' | 'vp' | 'makler';
  tenantId?: string;
  branchId?: string;
  // ...
}
```

**Aktuální implementace (types.ts):**
```typescript
interface User {
  role: 'admin' | 'president' | 'director' | 'vp' | 'makler';
  tenantId?: string | null;
  presidentId?: string | null;      // NOVÉ
  directorId?: string | null;       // NOVÉ
  branchId?: string | null;
  // ...
}
```

**Status:** ⚠️ **ROZŠÍŘENO** - Přidali jsme `presidentId` a `directorId`

**Dopad:**
- ✅ Podporuje rozšířenou hierarchii
- ⚠️ Není v BIBLE

---

### 3. BRANCH INTERFACE

**BIBLE.md (řádek 258-278):**
```typescript
interface Branch {
  tenantId: string;
  name: string;
  inviteCode: string;
  // ...
  // NENÍ directorId
}
```

**Aktuální implementace (types.ts):**
```typescript
interface Branch {
  tenantId: string;
  directorId: string;            // NOVÉ
  name: string;
  inviteCode: string;
  // ...
}
```

**Status:** ⚠️ **ROZŠÍŘENO** - Přidali jsme `directorId`

**Dopad:**
- ✅ Pobočka je přiřazena k řediteli
- ⚠️ Není v BIBLE

---

### 4. SECURITY RULES

**BIBLE.md (řádek 1260-1316):**
```javascript
// Jen Admin, VP, Makléř
function isVP(branchId) { ... }
// NENÍ isPresident(), isDirector()
```

**Aktuální implementace (firestore.rules):**
```javascript
function isPresident() { ... }
function isDirector() { ... }
function isMyDirector(userDirectorId) { ... }
// Rozšířené rules pro prezidenta a ředitele
```

**Status:** ⚠️ **ROZŠÍŘENO** - Přidali jsme rules pro prezidenta a ředitele

**Dopad:**
- ✅ Podporuje rozšířenou hierarchii
- ⚠️ Není v BIBLE

---

### 5. ONBOARDING FLOW

**BIBLE.md (řádek 123-148):**
```
1. Admin vytvoří pobočku
2. VP se registruje pozvánkovým kódem
3. VP přidá makléře
```

**Aktuální implementace:**
```
1. Admin vytvoří Prezidenta
2. Admin vytvoří Ředitele (přiřadí k prezidentovi)
3. Admin/Ředitel vytvoří Pobočku (přiřadí k řediteli)
4. VP se automaticky vytvoří při vytvoření pobočky
5. VP přidá makléře
```

**Status:** ⚠️ **ROZŠÍŘENO** - Přidali jsme kroky pro Prezidenta a Ředitele

**Dopad:**
- ✅ Větší kontrola nad hierarchií
- ⚠️ Složitější onboarding než v BIBLE
- ⚠️ VP se nevytváří přes pozvánkový kód (automaticky při vytvoření pobočky)

---

## ✅ SOULADY - CO SEDÍ

### 1. DATOVÝ MODEL - CALLS

**BIBLE.md (řádek 303-354):**
```typescript
interface CallRecord {
  userId: string;
  branchId: string;
  tenantId: string;
  score: number;
  cost: number; // 3.30
  // ...
}
```

**Aktuální implementace (App.tsx):**
```typescript
const callData = {
  userId: currentUser.uid,
  branchId: appUser.branchId,
  tenantId: appUser.tenantId,
  score: record.score,
  cost: 3.30, // Podle BIBLE
  // ...
}
```

**Status:** ✅ **SOULAD

---

### 2. DASHBOARDY - STRUKTURA

**BIBLE.md (řádek 630-845):**
- Makléř Dashboard ✅
- VP Dashboard ✅
- Admin Dashboard ✅
- Proklikávací navigace ✅

**Aktuální implementace:**
- Dashboard.tsx (Makléř) ✅
- VPDashboard.tsx ✅
- AdminDashboard.tsx ✅
- PresidentDashboard.tsx (NOVÉ - není v BIBLE)
- DirectorDashboard.tsx (NOVÉ - není v BIBLE)
- Prokliky fungují ✅

**Status:** ✅ **SOULAD** + rozšíření

---

### 3. STATISTIKY

**BIBLE.md:**
- VP vidí statistiky pobočky ✅
- Admin vidí statistiky všech poboček ✅
- Průměrné skóre ✅

**Aktuální implementace:**
- VPDashboard načítá statistiky z calls ✅
- DirectorDashboard načítá statistiky ✅
- PresidentDashboard načítá statistiky ✅
- AdminDashboard zobrazuje statistiky ✅

**Status:** ✅ **SOULAD**

---

### 4. CLOUD FUNCTIONS

**BIBLE.md:**
- `onUserCreate` - automatické vytvoření User dokumentu ✅
- `onUserLogin` - aktualizace lastLoginAt ✅

**Aktuální implementace (functions/src/index.ts):**
- `onUserCreate` ✅ (s presidentId a directorId)
- `onUserLogin` ✅

**Status:** ✅ **SOULAD** + rozšíření

---

## 📊 SHRNUTÍ

### Co SEDÍ s BIBLE:
- ✅ Datový model Calls
- ✅ Dashboardy (struktura)
- ✅ Statistiky
- ✅ Cloud Functions
- ✅ Security Rules (základní logika)
- ✅ Onboarding VP → Makléř

### Co NESEDÍ s BIBLE:
- ⚠️ **Role hierarchie** - BIBLE má Admin/VP/Makléř, implementace má Admin/Prezident/Ředitel/VP/Makléř
- ⚠️ **User interface** - přidali jsme presidentId a directorId
- ⚠️ **Branch interface** - přidali jsme directorId
- ⚠️ **Security Rules** - přidali jsme rules pro prezidenta a ředitele
- ⚠️ **Onboarding** - přidali jsme kroky pro Prezidenta a Ředitele

---

## 🎯 DOPORUČENÍ

### Možnost 1: AKTUALIZOVAT BIBLE.md
- Přidat Prezidenta a Ředitele do hierarchie
- Aktualizovat User interface
- Aktualizovat Branch interface
- Aktualizovat Security Rules
- Aktualizovat onboarding flow

**Výhody:**
- ✅ BIBLE bude odpovídat implementaci
- ✅ Dokumentace bude aktuální

**Nevýhody:**
- ⚠️ BIBLE se odchýlí od původní vize (jednoduchá hierarchie)

---

### Možnost 2: VRÁTIT SE K BIBLE (jednoduchá hierarchie)
- Odstranit Prezidenta a Ředitele
- Vrátit se k Admin → VP → Makléř
- Zjednodušit onboarding

**Výhody:**
- ✅ BIBLE zůstane aktuální
- ✅ Jednodušší systém

**Nevýhody:**
- ⚠️ Ztratíme škálovatelnost pro větší organizace
- ⚠️ Musíme přepsat implementaci

---

### Možnost 3: HYBRIDNÍ PŘÍSTUP
- Zachovat jednoduchou hierarchii z BIBLE jako základ
- Prezident a Ředitel jako **volitelné** role (pro větší organizace)
- Pokud není Prezident/Ředitel, funguje to jako v BIBLE

**Výhody:**
- ✅ Kompatibilita s BIBLE
- ✅ Flexibilita pro různé velikosti organizací

**Nevýhody:**
- ⚠️ Složitější logika (podmínky)

---

## ❓ OTÁZKY K ROZHODNUTÍ

1. **Chceš zachovat rozšířenou hierarchii (Prezident/Ředitel)?**
   - Pokud ANO → aktualizovat BIBLE.md
   - Pokud NE → vrátit se k BIBLE (jednoduchá hierarchie)

2. **Je rozšířená hierarchie potřeba pro pilot (5 poboček)?**
   - Pilot má jen 5 poboček → možná stačí Admin → VP → Makléř
   - Pro budoucnost (20+ poboček) → rozšířená hierarchie dává smysl

3. **Jak chceš řešit onboarding VP?**
   - BIBLE: VP se registruje pozvánkovým kódem
   - Implementace: VP se automaticky vytvoří při vytvoření pobočky
   - Který přístup preferuješ?

---

**Status:** ⚠️ **ČÁSTEČNÝ NESOULAD** - Implementace je rozšířená oproti BIBLE

**Doporučení:** Rozhodnout se, jestli chceš:
- A) Aktualizovat BIBLE.md (přidat Prezidenta/Ředitele)
- B) Vrátit se k jednoduché hierarchii z BIBLE
- C) Hybridní přístup (volitelné role)
