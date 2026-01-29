# Build Kniha (Build Book) - Volání App v2

Tento dokument slouží jako přehled aktuálního stavu aplikace, nedávných změn a procesů nasazení.

**Aktuální Stav**: `President 2.0 & Audit Log Implemented` (Ready for Deploy) **Poslední Úprava**: Přidán Audit Log systém (backend hooks + UI) a rozšířeny pravomoci Prezidenta (Create Director, Read-Only Drill-down). **Verze**: 2.1.0

IMPORTANT

**PRAVIDLA SPOLUPRÁCE (Rules of Engagement)**

1. **Dvakrát měř, jednou řež:** Před každou změnou v kódu musí AI popsat:
    - **Problém:** Co přesně nefunguje a proč.
    - **Navrhované řešení:** Co přesně chce udělat.
    - **Dopad:** Co to může ovlivnit nebo rozbít (komplexní analýza).
2. **Souhlas:** Změna může být provedena AŽ PO výslovném odsouhlasení uživatelem.
3. **Automatická Dokumentace:** AI Assistent má povinnost do tohoto "Build Knihy" automaticky zapisovat každou provedenou změnu, nasazení opravy nebo novou funkcionalitu.

## 📍 Umístění Projektu

- **Lokální složka:** `/Users/farkyfarkas/Desktop/pracovni/techguru/volan/cursor/volan-v2`
- **Webová adresa (Produkce):** [https://volan-app.web.app](https://volan-app.web.app/)
- **Firebase Konsole:** [https://console.firebase.google.com/project/volan-app/overview](https://console.firebase.google.com/project/volan-app/overview)

## 🔄 Nedávné Změny (Refactoring Branch/VP Workflow)

V reakci na zpětnou vazbu a logické nesrovnalosti ("Pobočka není člověk") jsme provedli zásadní změny v procesu vytváření poboček a přiřazování vedoucích (VP).

### Co to dělá jinak?

Dříve se pobočka a VP vytvářeli v jednom kroku. To vedlo k chybám a zmatkům v generování pozvánkových kódů. Nový proces je **dvoukrokový**:

1. **Krok 1: Vytvoření Pobočky**
    
    - Uživatel (Admin/Ředitel) zadá pouze **Název pobočky**.
    - Vytvoří se "prázdná" pobočka.
    - **Změna:** V tomto kroku se _negeneruje_ ani _nezobrazuje_ žádný pozvánkový kód (pobočka sama o sobě se do aplikace nepřihlašuje).
2. **Krok 2: Přiřazení VP (Vedoucího)**
    
    - Uživatel klikne na tlačítko **"+ Přidat VP"** u existující pobočky.
    - Zadá Jméno a Email VP.
    - Systém vytvoří uživatele VP a přiřadí ho k pobočce.
    - **Změna:** Teprve v tomto kroku se vygeneruje **Zvací kód** a zobrazí se uživateli.

### Další Vylepšení

- **Editor Pobočky:** Možnost změnit název pobočky kdykoliv.
- **Editor VP:** Možnost upravit jméno/email VP nebo ho úplně odebrat (a tím deaktivovat).
- **Pozvánky:** Přidáno tlačítko `✉️` (obálka) do Admin i Ředitelského dashboardu. Toto tlačítko otevře emailový klient s předvyplněnou pozvánkou pro VP, což dříve chybělo.

## 🔧 Oprava Synchronizace Dat a UI (18.1. 2026)

Řešili jsme problém, kdy VP viděl svůj dashboard, ale **viděl 0 makléřů**, zatímco Admin (v Impersonation módu) viděl správně 1 makléře.

### Příčina (Bug)

Chyba byla v **bezpečnostních pravidlech databáze (Firestore Security Rules)**. Pravidlo pro VP (`isVP`) používalo funkci `get()`, která se snažila načíst data uživatele pro ověření.

- Při hromadném načítání (list makléřů) databáze tento způsob vyhodnotila jako příliš náročný ("too many reads") nebo neefektivní a zablokovala přístup.
- Admin to viděl správně, protože má pravidlo "Admin vidí vše", které tuto kontrolu přeskakuje.

### Řešení

Upravili jsme `firestore.rules`, aby se kontrola dívala přímo na **data v dokumentu** (`resource.data.branchId`), což je standardní a rychlý způsob.

### Nasazení opravy

Pro tuto změnu stačilo nasadit pouze pravidla databáze (bez nutnosti buildu celého webu):

npx firebase deploy --only firestore:rules

## ✨ Navigace na Detail Pobočky (18.1. 2026)

Ředitel neměl možnost "vstoupit" do pobočky a vidět její detailní statistiky a seznam makléřů (stejný pohled jako má VP).

- **Změna:** V `DirectorDashboard` jsme udělali kartičky poboček klikací.
- **Jak:** Přidán `onClick` handler, který aktivuje "viewing mód" pro danou pobočku.
- **Výsledek:** Ředitel klikne na pobočku a vidí detailní dashboard této pobočky.

## 🛠️ Jak Nasazujeme Opravy (Deployment)

Proces nasazení změn z lokálního počítače na Firebase Hosting zahrnuje dva hlavní kroky. Vše se spouští z terminálu v kořenové složce projektu.

### Příkaz:

npm run build && npx firebase deploy

### Co se děje na pozadí:

1. **`npm run build` (Build Aplikace)**
    
    - Využívá nástroj **Vite**.
    - Převede veškerý TypeScript (`.tsx`, `.ts`) kód na optimalizovaný JavaScript, HTML a CSS, kterému rozumí prohlížeče.
    - Výsledné soubory se uloží do složky `dist/`.
    - Zkontroluje chyby v kódu (kompilace). Pokud zde nastane chyba, proces se zastaví a nic se nenasadí.
2. **`npx firebase deploy` (Odeslání na Google Cloud)**
    
    - Vezme obsah složky `dist/` a nahraje ho na **Firebase Hosting**.
    - Zkontroluje a nasadí **Cloud Functions** (backend logika v `functions/src/index.ts`).
    - Aktualizuje bezpečnostní pravidla databáze (**Firestore Rules**).
    - Jakmile tento proces skončí ("Deploy complete!"), změny jsou okamžitě viditelné na webu pro všechny uživatele (doporučujeme tvrdý refresh `Cmd+Shift+R`).

## 🚨 Řešení Problémů s Nasazením (18.1. 2026)

### blocking function error (onUserLogin)

Během nasazování Audit Logu jsme narazili na chybu týkající se `onUserLogin`, která byla omylem nakonfigurována jako _blocking trigger_ (`beforeSignIn`). Tento typ triggeru vyžaduje aktivovanou službu **Google Cloud Identity Platform** (placená služba), což způsobilo selhání deploymentu.

**Řešení:**

1. Funkce `onUserLogin` byla v kódu přepsána na standardní callable funkci `logUserLogin`.
2. Původní (a nyní rozbitá) funkce musela být smazána ručně příkazem: `npx firebase functions:delete onUserLogin --region us-central1 --force`
3. V `App.tsx` bylo přidáno volání nové funkce `logUserLogin` do `onAuthStateChanged`.

Tím jsme zachovali funkcionalitu logování přihlášení (lastLoginAt + Audit Log) bez nutnosti platit za GCIP.

## 🛠️ Opravy Admin Dashboardu a Zvacích Kódů (18.1. 2026)

Řešili jsme nahlášené problémy s **neklikacími statistikami** na Admin dashboardu a **mizením zvacích kódů**.

### Problémy
1. **Admin Dashboard Stats:** Statistiky (počet prezidentů, ředitelů, poboček) byly pouze informativní, nešlo na ně kliknout pro rychlý posun na příslušnou sekci.
2. **Nekonzistentní Zvací Kódy:** Uživatel nahlásil, že "u jednoho VP kód vidí, u druhého ne". Zjistili jsme, že kód zmizel z UI, jakmile byl označen jako použitý (`inviteCodeUsed: true`), což mátlo adminy, kteří si chtěli ověřit stav.

### Řešení
- **Scroll & Click:** Přidány `onClick` handlery na statistické karty, které plynule odscrollují (`scrollIntoView`) na příslušnou sekci (Prezidenti, Ředitelé, Pobočky).
- **Zobrazení Kódů:** Sjednocena logika zobrazení pro všechny role (Prezident, Ředitel, VP). Zvací kód se nyní zobrazuje **vždy** (pokud existuje).
    - Pokud je aktivní -> zobrazí se standardně.
    - Pokud je použitý -> zobrazí se **přeškrtnutý** s ikonou ✅.
    - Tím je jasně vidět historie i stav.
- **Prezidenti:** Přidána vizuální sekce "Prezidenti" do dashboardu (dříve chyběla, byly tam jen statistiky).

## 👑 Vylepšení Role Prezident (18.1. 2026 - Odpoledne)

Na základě testování a zpětné vazby jsme doručili "plnotučnou" zkušenost pro roli Prezidenta Sítě.

### Nové Funkce
1.  **Impersonation pro Prezidenta:** Admin nyní může kliknout na ikonu 👁️ "Pohled Prezidenta" a uvidí Dashboard přesně tak, jak ho vidí daný Prezident (vidí všechny ředitele v síti).
2.  **Pozvánky:** Na kartu Prezidenta v Admin Dashboardu bylo přidáno tlačítko ✉️ pro rychlé odeslání zvacího kódu emailem.
3.  **Interaktivní Statistiky:** V Dashboardu Prezidenta jsou nyní statistické karty ("5 Ředitelů", "20 Poboček") klikatelné. Po kliknutí stránka plynule odscrolluje na příslušnou sekci.

### Opravy
- **Prezident Scope:** Byla odstraněna chyba v logice, kdy Prezident viděl jen "své" ředitele. Nyní vidí **všechny ředitele** v systému, což odpovídá jeho roli jako hlavy celé sítě.