# 🧪 TESTOVÁNÍ - ROLE A HIERARCHIE

**Datum:** 12. ledna 2026  
**Cíl:** Otestovat hierarchii rolí, prokliky mezi dashboardy a Security Rules

---

## ✅ PŘED TESTOVÁNÍM

### 1. Zkontroluj nasazení
```bash
# Zkontroluj, že Security Rules jsou nasazené
firebase deploy --only firestore:rules

# Zkontroluj, že Cloud Functions jsou nasazené
firebase deploy --only functions
```

### 2. Spusť aplikaci
```bash
npm run dev
```

### 3. Připrav testovací účty
- **Admin:** Tvůj účet (role: 'admin')
- **Prezident:** Vytvoříš přes AdminDashboard
- **Ředitel:** Vytvoříš přes AdminDashboard
- **VP:** Vytvoříš automaticky při vytvoření pobočky
- **Makléř:** Vytvoříš přes VPDashboard

---

## 📋 TEST 1: HIERARCHIE - Vytváření uživatelů

### 1.1 Admin vytvoří Prezidenta

**Kroky:**
1. Přihlas se jako Admin
2. Otevři AdminDashboard
3. Klikni na "➕ Přidat Prezidenta"
4. Vyplň:
   - Jméno: "Test Prezident"
   - Email: "prezident@test.com"
5. Klikni "Vytvořit"

**Očekávaný výsledek:**
- [ ] Zobrazí se alert: "Prezident Test Prezident byl vytvořen"
- [ ] V Firebase Console → Firestore → users se vytvoří dokument s:
  - `role: 'president'`
  - `email: 'prezident@test.com'`
  - `displayName: 'Test Prezident'`
  - `presidentId: null`
  - `directorId: null`
  - `branchId: null`
  - `isActive: true`

**Kontrola:**
- [ ] Prezident se vytvořil v Firestore
- [ ] Prezident se zobrazí v seznamu v AdminDashboard

---

### 1.2 Admin vytvoří Ředitele

**Kroky:**
1. V AdminDashboard klikni na "➕ Přidat Ředitele"
2. Vyplň:
   - Prezident: Vyber "Test Prezident"
   - Jméno: "Test Ředitel"
   - Email: "reditel@test.com"
3. Klikni "Vytvořit"

**Očekávaný výsledek:**
- [ ] Zobrazí se alert: "Ředitel Test Ředitel byl vytvořen"
- [ ] V Firestore → users se vytvoří dokument s:
  - `role: 'director'`
  - `email: 'reditel@test.com'`
  - `displayName: 'Test Ředitel'`
  - `presidentId: <ID prezidenta>`
  - `directorId: null`
  - `branchId: null`
  - `isActive: true`

**Kontrola:**
- [ ] Ředitel se vytvořil
- [ ] Ředitel je přiřazen k prezidentovi (`presidentId` odpovídá ID prezidenta)
- [ ] Ředitel se zobrazí v seznamu v AdminDashboard

---

### 1.3 Admin vytvoří Pobočku

**Kroky:**
1. V AdminDashboard klikni na "➕ Přidat Pobočku"
2. Vyplň:
   - Ředitel: Vyber "Test Ředitel"
   - Název pobočky: "Praha 1"
   - VP - Jméno: "Test VP"
   - VP - Email: "vp@test.com"
3. Klikni "Vytvořit"

**Očekávaný výsledek:**
- [ ] Zobrazí se alert s pozvánkovým kódem (např. "MM-PRAHA1-2026-123")
- [ ] V Firestore → branches se vytvoří dokument s:
  - `name: 'Praha 1'`
  - `directorId: <ID ředitele>`
  - `inviteCode: 'MM-PRAHA1-2026-XXX'`
  - `inviteCodeUsed: false`
  - `status: 'active'`
- [ ] V Firestore → users se vytvoří dokument pro VP s:
  - `role: 'vp'`
  - `email: 'vp@test.com'`
  - `displayName: 'Test VP'`
  - `presidentId: <ID prezidenta>`
  - `directorId: <ID ředitele>`
  - `branchId: <ID pobočky>`
  - `isActive: true`

**Kontrola:**
- [ ] Pobočka se vytvořila
- [ ] VP se vytvořil
- [ ] VP je přiřazen k pobočce, řediteli a prezidentovi
- [ ] Pobočka se zobrazí v seznamu v AdminDashboard

---

### 1.4 Ředitel vytvoří Pobočku

**Kroky:**
1. V Firebase Console → Firestore → users najdi dokument ředitele
2. Zkopíruj `id` ředitele
3. V aplikaci se odhlas a přihlas se jako ředitel (použij email ředitele přes Google OAuth)
4. Otevři DirectorDashboard
5. Klikni na "➕ Vytvořit Pobočku"
6. Vyplň:
   - Název pobočky: "Praha 2"
   - VP - Jméno: "Test VP 2"
   - VP - Email: "vp2@test.com"
7. Klikni "Vytvořit"

**Očekávaný výsledek:**
- [ ] Zobrazí se alert s pozvánkovým kódem
- [ ] Pobočka se vytvoří s `directorId` = ID ředitele
- [ ] VP se vytvoří s správnými vazbami

**Kontrola:**
- [ ] Ředitel může vytvářet pobočky
- [ ] Pobočka je automaticky přiřazena k řediteli
- [ ] VP má správné `presidentId` a `directorId`

---

### 1.5 VP přidá Makléře

**Kroky:**
1. V aplikaci se odhlas a přihlas se jako VP (použij email VP přes Google OAuth)
2. Otevři VPDashboard
3. Klikni na "➕ Přidat Makléře"
4. Vyplň:
   - Jméno: "Test Makléř"
   - Email: "makler@test.com"
5. Klikni "Přidat"

**Očekávaný výsledek:**
- [ ] Zobrazí se alert: "Makléř Test Makléř byl přidán"
- [ ] V Firestore → users se vytvoří dokument s:
  - `role: 'makler'`
  - `email: 'makler@test.com'`
  - `displayName: 'Test Makléř'`
  - `presidentId: <ID prezidenta>`
  - `directorId: <ID ředitele>`
  - `branchId: <ID pobočky VP>`
  - `isActive: true`

**Kontrola:**
- [ ] Makléř se vytvořil
- [ ] Makléř je přiřazen k pobočce, řediteli a prezidentovi
- [ ] Makléř se zobrazí v seznamu v VPDashboard

---

## 📋 TEST 2: PROKLIKY MEZI DASHBOARDY

### 2.1 Prezident - Proklik na ředitele

**Kroky:**
1. Přihlas se jako Prezident
2. Otevři PresidentDashboard
3. V seznamu ředitelů klikni na ředitele

**Očekávaný výsledek:**
- [ ] Otevře se DirectorDashboard
- [ ] Zobrazí se data ředitele (pobočky, makléři)
- [ ] Zobrazí se tlačítko "← Zpět na můj dashboard"

**Kontrola:**
- [ ] Proklik funguje
- [ ] DirectorDashboard zobrazuje správná data
- [ ] Tlačítko "Zpět" funguje

---

### 2.2 Prezident - Proklik na pobočku

**Kroky:**
1. V PresidentDashboard v seznamu poboček klikni na pobočku

**Očekávaný výsledek:**
- [ ] Otevře se VPDashboard
- [ ] Zobrazí se data pobočky (makléři, statistiky)
- [ ] Zobrazí se tlačítko "← Zpět na můj dashboard"

**Kontrola:**
- [ ] Proklik funguje
- [ ] VPDashboard zobrazuje správná data
- [ ] Tlačítko "Zpět" funguje

---

### 2.3 Prezident - Proklik na makléře

**Kroky:**
1. V PresidentDashboard v seznamu makléřů klikni na makléře

**Očekávaný výsledek:**
- [ ] Otevře se detail makléře
- [ ] Zobrazí se jméno a email makléře
- [ ] Zobrazí se tlačítko "← Zpět"

**Kontrola:**
- [ ] Proklik funguje
- [ ] Detail makléře se zobrazí správně

---

### 2.4 Ředitel - Proklik na pobočku

**Kroky:**
1. Přihlas se jako Ředitel
2. V DirectorDashboard v seznamu poboček klikni na pobočku

**Očekávaný výsledek:**
- [ ] Otevře se VPDashboard
- [ ] Zobrazí se data pobočky
- [ ] Zobrazí se tlačítko "← Zpět na můj dashboard"

**Kontrola:**
- [ ] Proklik funguje
- [ ] VPDashboard zobrazuje správná data

---

### 2.5 Ředitel - Proklik na makléře

**Kroky:**
1. V DirectorDashboard v seznamu makléřů klikni na makléře

**Očekávaný výsledek:**
- [ ] Otevře se detail makléře
- [ ] Zobrazí se jméno a email makléře

**Kontrola:**
- [ ] Proklik funguje
- [ ] Detail makléře se zobrazí správně

---

### 2.6 VP - Proklik na makléře

**Kroky:**
1. Přihlas se jako VP
2. V VPDashboard v seznamu makléřů klikni na makléře

**Očekávaný výsledek:**
- [ ] Otevře se detail makléře
- [ ] Zobrazí se jméno a email makléře

**Kontrola:**
- [ ] Proklik funguje
- [ ] Detail makléře se zobrazí správně

---

## 📋 TEST 3: STATISTIKY

### 3.1 Vytvoř testovací hovory

**Kroky:**
1. Přihlas se jako Makléř
2. Proveď několik testovacích hovorů
3. Po každém hovoru se uloží CallRecord do Firestore

**Kontrola v Firestore:**
- [ ] V kolekci `calls` jsou dokumenty s:
  - `userId: <ID makléře>`
  - `branchId: <ID pobočky>`
  - `score: <číslo 0-100>`
  - `cost: 3.30`

---

### 3.2 VP Dashboard - Statistiky

**Kroky:**
1. Přihlas se jako VP
2. Otevři VPDashboard

**Očekávaný výsledek:**
- [ ] Zobrazí se počet makléřů
- [ ] Zobrazí se počet hovorů (tento měsíc)
- [ ] Zobrazí se celkové náklady
- [ ] Pokud jsou hovory, zobrazí se průměrné skóre

**Kontrola:**
- [ ] Statistiky se načítají z Firestore
- [ ] Čísla jsou správná

---

### 3.3 Ředitel Dashboard - Statistiky

**Kroky:**
1. Přihlas se jako Ředitel
2. Otevři DirectorDashboard

**Očekávaný výsledek:**
- [ ] Zobrazí se počet poboček
- [ ] Zobrazí se počet makléřů (celkem)
- [ ] Zobrazí se počet hovorů (tento měsíc)
- [ ] Pro každou pobočku se zobrazí statistiky (hovory, skóre)

**Kontrola:**
- [ ] Statistiky se načítají z Firestore
- [ ] Čísla jsou správná
- [ ] Statistiky poboček jsou správné

---

### 3.4 Prezident Dashboard - Statistiky

**Kroky:**
1. Přihlas se jako Prezident
2. Otevři PresidentDashboard

**Očekávaný výsledek:**
- [ ] Zobrazí se počet ředitelů
- [ ] Zobrazí se počet poboček (celkem)
- [ ] Zobrazí se počet makléřů (celkem)
- [ ] Pro každého ředitele se zobrazí statistiky (hovory, skóre)

**Kontrola:**
- [ ] Statistiky se načítají z Firestore
- [ ] Čísla jsou správná
- [ ] Statistiky ředitelů jsou správné

---

## 📋 TEST 4: SECURITY RULES

### 4.1 Prezident - Čtení dat

**Kroky:**
1. Přihlas se jako Prezident
2. Otevři PresidentDashboard

**Očekávaný výsledek:**
- [ ] Může vidět všechny ředitele
- [ ] Může vidět všechny pobočky
- [ ] Může vidět všechny makléře
- [ ] Může vidět všechny hovory

**Kontrola v konzoli prohlížeče (F12):**
- [ ] Žádné chyby typu "Permission denied"
- [ ] Queries procházejí bez chyb

---

### 4.2 Ředitel - Čtení dat

**Kroky:**
1. Přihlas se jako Ředitel
2. Otevři DirectorDashboard

**Očekávaný výsledek:**
- [ ] Může vidět své pobočky
- [ ] Může vidět své makléře
- [ ] Může vidět hovory ze svých poboček

**Test negativního scénáře:**
1. V Firebase Console → Firestore zkus přečíst dokument pobočky jiného ředitele
2. Mělo by to selhat (Permission denied)

**Kontrola:**
- [ ] Ředitel vidí jen své data
- [ ] Nemůže číst cizí pobočky

---

### 4.3 VP - Čtení dat

**Kroky:**
1. Přihlas se jako VP
2. Otevři VPDashboard

**Očekávaný výsledek:**
- [ ] Může vidět svou pobočku
- [ ] Může vidět své makléře
- [ ] Může vidět hovory ze své pobočky

**Test negativního scénáře:**
1. V Firebase Console → Firestore zkus přečíst dokument pobočky jiného VP
2. Mělo by to selhat (Permission denied)

**Kontrola:**
- [ ] VP vidí jen svou pobočku
- [ ] Nemůže číst cizí pobočky

---

### 4.4 Makléř - Čtení dat

**Kroky:**
1. Přihlas se jako Makléř
2. Otevři Dashboard

**Očekávaný výsledek:**
- [ ] Může vidět své hovory
- [ ] Může vidět svou pobočku (read-only)

**Test negativního scénáře:**
1. V Firebase Console → Firestore zkus přečíst dokument hovoru jiného makléře
2. Mělo by to selhat (Permission denied)

**Kontrola:**
- [ ] Makléř vidí jen své hovory
- [ ] Nemůže číst cizí hovory

---

### 4.5 Admin - Všechna oprávnění

**Kroky:**
1. Přihlas se jako Admin
2. Otevři AdminDashboard

**Očekávaný výsledek:**
- [ ] Může vidět všechny uživatele
- [ ] Může vidět všechny pobočky
- [ ] Může vytvářet prezidenty, ředitele, pobočky
- [ ] Může upravovat data

**Kontrola:**
- [ ] Admin má všechna oprávnění
- [ ] Může vytvářet a upravovat data

---

## 🐛 ŘEŠENÍ PROBLÉMŮ

### Problém: "Permission denied" při načítání dat

**Možné příčiny:**
1. Security Rules nejsou nasazené
   - **Řešení:** `firebase deploy --only firestore:rules`
2. User nemá správnou roli
   - **Řešení:** Zkontroluj v Firestore → users → {userId} → role
3. User nemá správné vazby (presidentId, directorId, branchId)
   - **Řešení:** Zkontroluj vazby v User dokumentu

---

### Problém: Prokliky nefungují

**Možné příčiny:**
1. Callback funkce nejsou předány do komponent
   - **Řešení:** Zkontroluj App.tsx - měly by být předány onViewDirector, onViewBranch, atd.
2. Viewing mode state není správně nastaven
   - **Řešení:** Zkontroluj console.log v App.tsx

---

### Problém: Statistiky se nezobrazují

**Možné příčiny:**
1. V kolekci `calls` nejsou žádné dokumenty
   - **Řešení:** Vytvoř testovací hovory
2. Queries selhávají kvůli Security Rules
   - **Řešení:** Zkontroluj Security Rules a oprávnění uživatele

---

## ✅ CHECKLIST - Shrnutí

### Hierarchie
- [ ] Admin může vytvářet prezidenty
- [ ] Admin může vytvářet ředitele
- [ ] Admin může vytvářet pobočky
- [ ] Ředitel může vytvářet pobočky
- [ ] VP může přidávat makléře
- [ ] Všechny vazby (presidentId, directorId, branchId) jsou správné

### Prokliky
- [ ] Prezident → Ředitel funguje
- [ ] Prezident → Pobočka funguje
- [ ] Prezident → Makléř funguje
- [ ] Ředitel → Pobočka funguje
- [ ] Ředitel → Makléř funguje
- [ ] VP → Makléř funguje
- [ ] Tlačítko "Zpět" funguje všude

### Statistiky
- [ ] VP Dashboard zobrazuje statistiky
- [ ] Ředitel Dashboard zobrazuje statistiky
- [ ] Prezident Dashboard zobrazuje statistiky
- [ ] Statistiky se načítají z Firestore
- [ ] Průměrné skóre je správně vypočítané

### Security Rules
- [ ] Prezident může číst všechna data
- [ ] Ředitel může číst jen své data
- [ ] VP může číst jen svou pobočku
- [ ] Makléř může číst jen své hovory
- [ ] Admin má všechna oprávnění

---

**Status:** ✅ **TESTOVÁNÍ PŘIPRAVENO** - Postupuj podle tohoto návodu krok po kroku
