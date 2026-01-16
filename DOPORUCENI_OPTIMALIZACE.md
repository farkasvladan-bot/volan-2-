# 📋 Seznam doporučení pro optimalizaci aplikace Volan Robotic

**Datum:** 2026-01-XX  

**Status:** Analýza dokončena

---

## 🔴 Priorita 1: Kritické (vliv na rychlost a bezpečnost)

### 1. Analýza hovoru běží na počítači uživatele

**Problém:**

- Analýza volá Gemini API přímo z prohlížeče (CallAnalysis.tsx, řádek 69)

- API klíč je v localStorage (viditelný v prohlížeči)

- Pomalé (5-15 sekund)

- Každý uživatel potřebuje vlastní API klíč

**Řešení:**

- Vytvořit Cloud Function `analyzeCall` na serveru

- Analýza poběží na serveru (rychlejší)

- API klíč zůstane na serveru (bezpečnější)

- Jeden klíč pro všechny (levnější)

**Návrh implementace:**

// functions/src/index.ts - přidat novou funkci

export const analyzeCall = functions.https.onCall(async (data, context) => {

  const userId = await verifyAuth(context);

  const { transcript, scenarioTitle, config } = data;

  // Použít getGeminiApiKey() ze serveru

  const apiKey = getGeminiApiKey();

  // ... analýza na serveru ...

  return { analysis: result };

});

Soubor: components/CallAnalysis.tsx (řádek 69)

Odhad úspory času: 5-15s → 2-5s

---

### 2. Ukládat výsledky analýzy do databáze

Problém:

- Při každém otevření analýzy se volá API znovu

- I když už byla analýza hotová

- Zbytečné náklady a čekání

Řešení:

- Po první analýze uložit výsledek do Firestore (do calls dokumentu)

- Při dalším otevření zobrazit uložený výsledek

- Rychlejší (bez čekání)

- Levnější (jedna analýza na hovor)

Návrh implementace:

- V endCall Cloud Function uložit analysis do CallRecord

- V CallAnalysis.tsx nejdřív zkontrolovat, jestli už existuje record.analysis

- Pokud ano, zobrazit hned (bez volání API)

Soubor: components/CallAnalysis.tsx, functions/src/index.ts

Odhad úspory času: 5-15s → 0s (okamžitě)

---

### 3. Dashboardy načítají všechna data najednou

Problém:

- AdminDashboard načte všechny hovory bez limitu (řádek 101)

- VPDashboard načte všechny hovory pobočky bez limitu

- Při 10 000 hovorech = pomalé a drahé

Řešení:

- Přidat limit(100) na queries

- Nebo přesunout výpočet statistik do Cloud Functions

Návrh implementace:

// AdminDashboard.tsx - řádek 101

const callsQuery = query(

    collection(db, 'calls'),

    orderBy('datetime', 'desc'),

    limit(100) // ⚠️ DŮLEŽITÉ!

);

Soubor: components/AdminDashboard.tsx (řádek 101), components/VPDashboard.tsx (řádek 101)

Odhad úspory času: 10s → 1s

---

## 🟡 Priorita 2: Důležité (vliv na výkon)

### 4. Chybí Firestore indexy

Problém:

- Queries s where() potřebují indexy

- Bez indexů může být dotaz pomalý nebo selhat

Řešení:

- Vytvořit indexy v Firebase Console

- Nebo použít firestore.indexes.json

Návrh implementace:

// firestore.indexes.json

{

  "indexes": [

    {

      "collectionGroup": "calls",

      "queryScope": "COLLECTION",

      "fields": [

        { "fieldPath": "branchId", "order": "ASCENDING" },

        { "fieldPath": "datetime", "order": "DESCENDING" }

      ]

    },

    {

      "collectionGroup": "calls",

      "queryScope": "COLLECTION",

      "fields": [

        { "fieldPath": "userId", "order": "ASCENDING" },

        { "fieldPath": "datetime", "order": "DESCENDING" }

      ]

    }

  ]

}

Soubor: Vytvořit nový firestore.indexes.json

Odhad úspory času: 5s → 0.5s

---

### 5. Statistiky se počítají na frontendu

Problém:

- AdminDashboard počítá statistiky v prohlížeči (řádek 110-123)

- Stahuje všechna data, pak počítá

- Pomalé a drahé

Řešení:

- Přesunout výpočet do Cloud Function

- Vytvořit getBranchStats Cloud Function

- Vracet jen výsledky, ne všechna data

Návrh implementace:

// functions/src/index.ts

export const getBranchStats = functions.https.onCall(async (data, context) => {

  const { branchId } = data;

  // Počítat na serveru

  const stats = await calculateStats(branchId);

  return stats; // Jen výsledky, ne všechna data

});

Soubor: components/AdminDashboard.tsx, functions/src/index.ts

Odhad úspory času: 10s → 1s

---

### 6. Žádné caching

Problém:

- Každé otevření dashboardu = nové načtení z Firestore

- I když se data nezměnila

Řešení:

- Použít React Query nebo SWR pro caching

- Nebo ukládat do localStorage s časovou značkou

Návrh implementace:

- Přidat React Query

- Cache na 5 minut

- Automatické refresh při změnách

Soubor: Všechny dashboard komponenty

Odhad úspory času: 5s → 0s (cache)

---

## 🟢 Priorita 3: Nice-to-have (vylepšení)

### 7. Pricing model není podle BIBLE

Problém:

- BIBLE: 3.30 Kč/hovor (fixní)

- Kód: 3.75 Kč/minuta (proměnný)

- Rozdíl při 2min hovoru: 3.30 vs 7.50 Kč

Řešení:

- Rozhodnout, který model chcete

- Upravit fakturaci podle zvoleného modelu

Návrh implementace:

- Pokud fixní: změnit endCall na pricePerCall = 3.30

- Pokud proměnný: nechat jak je, ale aktualizovat BIBLE

Soubor: functions/src/index.ts (endCall), BIBLE.md

Priorita: Nízká (funkční, jen jiný model)

---

### 8. localStorage místo IndexedDB pro nahrávky

Problém:

- BIBLE chce IndexedDB

- Kód používá localStorage (limit ~5-10MB)

- IndexedDB zvládne stovky MB

Řešení:

- Migrovat na IndexedDB

- Lepší pro větší soubory

Návrh implementace:

- Vytvořit utils/indexedDB.ts

- Ukládat audio blob do IndexedDB

- Max 5 nahrávek (jak v BIBLE)

Soubor: App.tsx, components/CallScreen.tsx, vytvořit utils/indexedDB.ts

Priorita: Nízká (funguje, jen menší kapacita)

---

### 9. Export JSON místo CSV

Problém:

- BIBLE chce CSV export

- Kód exportuje JSON

Řešení:

- Přidat CSV export

- Nebo oba formáty

Návrh implementace:

// Dashboard.tsx - přidat funkci

const exportToCSV = () => {

  const csv = convertToCSV(history);

  downloadFile(csv, 'volan-history.csv');

};

Soubor: components/Dashboard.tsx

Priorita: Nízká (JSON funguje)

---

### 10. Chybí in-app notifikace pro limity

Problém:

- BIBLE chce upozornění při 70%, 90%, 100% limitu

- Kód má jen progress bar

Řešení:

- Přidat toast notifikace

- Email notifikace už jsou (Cloud Functions)

Návrh implementace:

- Použít react-hot-toast nebo podobné

- Zobrazit při 70%, 90%, 100%

Soubor: components/Dashboard.tsx

Priorita: Střední (email notifikace už fungují)

---

### 11. Chybí gamifikace (achievementy)

Problém:

- BIBLE má achievementy (Perfect Week, Rising Star...)

- Kód má jen zmínku "Perfect Week"

Řešení:

- Vytvořit systém achievementů

- Ukládat do Firestore

- Zobrazit v dashboardu

Návrh implementace:

- Collection achievements v Firestore

- Cloud Function kontroluje podmínky

- Zobrazit badge v dashboardu

Soubor: Vytvořit nové komponenty + Cloud Function

Priorita: Nízká (nice-to-have)

---

### 12. Chybí GDPR funkce

Problém:

- BIBLE chce smazání účtu

- Kód to nemá

Řešení:

- Vytvořit Cloud Function deleteAccount

- Anonymizovat data (ne smazat statistiky)

Návrh implementace:

export const deleteAccount = functions.https.onCall(async (data, context) => {

  // Anonymizovat osobní údaje

  // Smazat auth účet

  // Statistiky zůstanou anonymní

});

Soubor: functions/src/index.ts

Priorita: Střední (GDPR požadavek)

---

## 📊 Shrnutí priorit

|Priorita|Co|Proč|Úspora času|
|---|---|---|---|
|🔴 1|Analýza na serveru|Bezpečnost + rychlost|5-15s → 2-5s|
|🔴 2|Ukládat analýzy|Bez opakování|0s (okamžitě)|
|🔴 3|Limity na queries|Rychlost dashboardů|10s → 1s|
|🟡 4|Indexy Firestore|Rychlost dotazů|5s → 0.5s|
|🟡 5|Statistiky na serveru|Rychlost dashboardů|10s → 1s|
|🟡 6|Caching|Méně dotazů|5s → 0s (cache)|

---

## 🎯 Doporučený postup implementace

### Týden 1: Priorita 1 (kritické)

1. ✅ Přesunout analýzu na server (Cloud Function)

2. ✅ Ukládat výsledky analýzy do Firestore

3. ✅ Přidat limity na queries v dashboardech

### Týden 2: Priorita 2 (důležité)

1. ✅ Vytvořit Firestore indexy

2. ✅ Přesunout výpočet statistik na server

3. ✅ Přidat caching (React Query)

### Týden 3: Priorita 3 (vylepšení)

1. ⚠️ Rozhodnout pricing model

2. ⚠️ Migrovat na IndexedDB

3. ⚠️ Přidat CSV export

4. ⚠️ In-app notifikace

5. ⚠️ Gamifikace

6. ⚠️ GDPR smazání účtu

---

## 📝 Poznámky

- Pricing model: Potřebujete rozhodnout, jestli fixní (3.30 Kč/hovor) nebo proměnný (3.75 Kč/min)

- API náklady: Otestovat reálné náklady Gemini API na pár hovorech

- Performance: Po implementaci priorit 1-2 by měla být aplikace výrazně rychlejší

---

Vytvořeno: 2026-01-XX

Autor: Analýza aplikace podle BIBLE