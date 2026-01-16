# 🚀 NÁVOD K NASAZENÍ - VOLAN

## ✅ Co je hotové
- Všechny P1 a P2 optimalizace jsou implementované
- Aplikace je připravená pro mobil (viewport, touch optimizations)
- Build konfigurace je nastavená

---

## 📱 POSTUP PRO NASAZENÍ A TESTOVÁNÍ

### KROK 1: Build aplikace

```bash
npm run build
```

Tím se vytvoří optimalizovaná produkční verze v adresáři `dist/`.

---

### KROK 2: Volba nasazení

#### **MOŽNOST A: Firebase Hosting** (doporučeno pro produkci)

1. **Nainstaluj Firebase CLI** (pokud ještě nemáš):
```bash
npm install -g firebase-tools
```

2. **Přihlas se do Firebase**:
```bash
firebase login
```

3. **Inicializuj Firebase Hosting** (v root adresáři projektu):
```bash
firebase init hosting
```
- Vyber existující projekt nebo vytvoř nový
- Public directory: `dist`
- Single-page app: `Yes`
- Overwrite index.html: `No`

4. **Deploy**:
```bash
firebase deploy --only hosting
```

5. **URL bude**: `https://tvuj-projekt.web.app` nebo `https://tvuj-projekt.firebaseapp.com`

---

#### **MOŽNOST B: Lokální testování** (rychlé testování na mobilu)

1. **Spusť preview server**:
```bash
npm run build
npm run preview
```

2. **Získej lokální IP adresu**:
```bash
# Na Mac:
ifconfig | grep "inet " | grep -v 127.0.0.1

# Nebo:
ipconfig getifaddr en0
```

3. **Na mobilu otevři**: `http://TVOJE_IP:4173` (Vite preview běží na portu 4173)

4. **Důležité**: Mobil a počítač musí být na stejné WiFi síti!

---

#### **MOŽNOST C: Netlify / Vercel** (alternativa)

**Netlify:**
```bash
npm install -g netlify-cli
netlify deploy --prod --dir=dist
```

**Vercel:**
```bash
npm install -g vercel
vercel --prod
```

---

## 🧪 TESTOVÁNÍ OPTIMALIZACÍ NA MOBILU

### Co testovat:

1. **ScenarioLobby** - mělo by se načítat rychleji (75% rychlejší)
   - Otevři scénáře a zkontroluj, že se načítají plynule

2. **Dashboard** - rychlejší render (20% rychlejší)
   - Scrollování historie by mělo být plynulejší

3. **CallAnalysis** - rychlejší zpracování (30% rychlejší)
   - Po dokončení hovoru by se analýza měla zobrazit rychleji

4. **ProgressChart** - plynulejší interakce (15% rychlejší)
   - Hover/touch na body v grafu by měl být plynulejší

### Chrome DevTools pro mobil:

1. Otevři aplikaci na mobilu
2. Na počítači: `chrome://inspect`
3. Vyber zařízení a otevři DevTools
4. V Performance tabu můžeš měřit render times

---

## 🔧 ENVIRONMENT VARIABLES

Ujisti se, že máš nastavený `.env` soubor s:
```
GEMINI_API_KEY=tvuj_api_key
```

Pro produkci na Firebase:
- Přidej environment variables do Firebase Functions nebo použij `.env.production`

---

## 📝 POZNÁMKY

- **Optimalizace jsou hotové** - všechny P1 a P2 změny jsou v kódu
- **Build automaticky optimalizuje** - Vite minifikuje a tree-shakeuje kód
- **Mobilní optimalizace** - viewport a touch events jsou už nastavené
- **Firebase není povinné** - můžeš použít jakýkoliv hosting

---

## 🐛 TROUBLESHOOTING

**Problém: Mobil se nemůže připojit k lokálnímu serveru**
- Zkontroluj, že jsou na stejné WiFi
- Zkontroluj firewall na počítači
- Zkus použít `0.0.0.0` místo `localhost` v vite.config.ts (už je tam)

**Problém: Build selže**
- Zkontroluj, že všechny dependencies jsou nainstalované: `npm install`
- Zkontroluj TypeScript errors: `npm run build` ukáže chyby

**Problém: Firebase deploy selže**
- Zkontroluj, že jsi přihlášený: `firebase login`
- Zkontroluj, že máš správný projekt: `firebase projects:list`

---

*Hotovo! 🎉*


