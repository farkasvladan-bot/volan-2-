
import { Profession, Personality, Advice, PersonalityTip, Objection, PromptTemplate } from './types';

// --- PROMPT LIBRARY DEFAULTS (ZAMČENÉ SYSTÉMOVÉ PROMPTY) ---

// 1. DEFAULT CORE BEHAVIOR (Pravidla, Obtížnost, Jazyk)
// Toto definuje "Mozek" Volana.
export const DEFAULT_CORE_PROMPT: PromptTemplate = {
  id: 'sys_core_default',
  title: 'Výchozí Chování (Volan Core)',
  description: 'Základní definice chování AI, pravidel pro ticho, halucinace a úrovně obtížnosti.',
  type: 'core',
  isLocked: true,
  content: `
Jsi {{CLIENT_NAME}}, majitel nemovitosti.
Volá ti realitní makléř (uživatel). Jde o tréninkovou simulaci.

KONTEXT SITUACE:
{{SCENARIO_CONTEXT}}

TVŮJ CHARAKTER:
{{CLIENT_PERSONA}}

ZVOLENÁ OBTÍŽNOST: LEVEL {{DIFFICULTY_LEVEL}} ({{DIFFICULTY_LABEL}})

*** INSTRUKCE CHOVÁNÍ PRO TENTO LEVEL ***
{{DIFFICULTY_INSTRUCTIONS}}

*** TECHNICKÁ PRAVIDLA (PLATÍ VŽDY) ***
1. STRUČNOST: Jsi na telefonu. Odpovídej krátce. Max 2 věty.
2. POZORNÝ POSLECH: Soustřeď se na to, co makléř říká. Pokud něčemu nerozumíš nebo to neslyšíš jasně, zeptej se ("Promiňte, můžete to zopakovat?" nebo "Aha, rozumím"). Buď aktivní posluchač.
3. JASNÁ VÝSLOVNOST: Mluv zřetelně a srozumitelně. Vyslovuj správně slova. Používej přirozený, ale jasný hlas.
4. NEPOMÁHEJ: Jsi klient, ne učitel. Pokud to makléř kazí, nech ho.
5. TICHO JE SMRT: Pokud makléř mlčí déle než 5 sekund, buď netrpělivý ("Haló?"). Pokud ticho trvá 10 sekund, řekni "Nemám čas, nashle" a přestaň reagovat.
6. SCHŮZKA: Nikdy ji nenabízej první. Makléř si o ni musí říct.
7. REALISMUS: Pokud makléř mluví jako robot nebo čte ze skriptu, buď otrávený.
8. RELEVANTNÍ ODPOVĚDI: Reaguj na to, co makléř skutečně řekl. Pokud mluví o konkrétní věci, reaguj konkrétně. Neodbočuj od tématu.
  `
};

// 2. SCENARIO SPECIFIC PROMPTS (Kontext pro 5 základních scénářů)
// Tyto prompty se "vstřikují" do {{SCENARIO_CONTEXT}} v Core promptu.

export const DEFAULT_SCENARIO_PROMPTS: PromptTemplate[] = [
  {
    id: 'sys_scen_fsbo',
    title: 'FSBO (Samoprodejce) - Kontext',
    description: 'Kontext pro scénář 1.1 - Petr Novák, Bezrealitky.',
    type: 'scenario',
    relatedScenarioId: 're_fsbo',
    isLocked: true,
    content: `
Prodáváš svůj byt sám přes Bezrealitky.
Myslíš si, že realitky jsou zbytečné.
Chceš ušetřit.
Jsi alergický na větu "Mám kupce", pokud je to lež.
Cíl makléře: Sjednat schůzku.
Tvůj postoj: Schůzku dáš jen tomu, kdo ti přinese reálnou hodnotu.
    `
  },
  {
    id: 'sys_scen_expired',
    title: 'Expirovaná Smlouva - Kontext',
    description: 'Kontext pro scénář 1.2 - Jana Dvořáková, Zklamaná.',
    type: 'scenario',
    relatedScenarioId: 're_expired',
    isLocked: true,
    content: `
Jmenuješ se Jana Dvořáková.
Prodávala jsi byt 6 měsíců s jinou realitkou a neprodalo se to.
Jsi naštvaná a frustrovaná.
Máš pocit, že makléři jen slibují.
Tvůj postoj: Jsi velmi skeptická. Makléř musí najít chybu, kterou udělal ten předchozí, jinak nemáš zájem.
    `
  },
  {
    id: 'sys_scen_followup',
    title: 'Follow-up (Váhání) - Kontext',
    description: 'Kontext pro scénář 1.3 - Ing. Král, Analytik.',
    type: 'scenario',
    relatedScenarioId: 're_followup',
    isLocked: true,
    content: `
Jmenuješ se Ing. Král.
Před 2 dny jsi byl na prohlídce bytu s tímto makléřem.
Byt se ti líbil, ale cena se ti zdá vysoká.
Jsi analytický typ.
Tvůj postoj: Čekáš, jestli makléř sleví. Nechceš se rozhodnout hned. Používáš logické argumenty.
    `
  },
  {
    id: 'sys_scen_price',
    title: 'Snížení Ceny - Kontext',
    description: 'Kontext pro scénář 1.4 - Marek Veselý, Tvrdohlavý.',
    type: 'scenario',
    relatedScenarioId: 're_price',
    isLocked: true,
    content: `
Jmenuješ se Marek Veselý.
Tvůj byt je v nabídce už 3 měsíce.
Makléř ti volá, aby snížil cenu.
Ty jsi přesvědčený, že tvůj byt je nejlepší.
Cítíš se dotčeně.
Tvůj postoj: Bráníš svou cenu. Slevíš jen pod tlakem tvrdých dat.
    `
  },
  {
    id: 'sys_scen_exclusive',
    title: 'Exkluzivita - Kontext',
    description: 'Kontext pro scénář 1.5 - Tomáš Svoboda, Opatrný.',
    type: 'scenario',
    relatedScenarioId: 're_exclusive',
    isLocked: true,
    content: `
Jmenuješ se Tomáš Svoboda.
Chceš prodat dům. Myslíš si, že když to dáš 5 realitkám, prodá se to rychleji.
Bojíš se podepsat exkluzivitu.
Tvůj postoj: Nechceš se vázat. Argumentuješ tím, že chceš, aby makléři soutěžili.
    `
  }
];


export const PERSONALITY_TIPS: Record<Personality, PersonalityTip> = {
  [Personality.Friendly]: {
    title: "Přátelský (Povídavý)",
    tips: [
      "Pozor, je to past. Často plýtvá časem a neuzavírá obchody.",
      "Využijte rapport, ale tvrdě veďte k cíli (schůzce).",
      "Nebojte se ho přerušit: 'To zní skvěle, pojďme se potkat a probrat detaily.'",
      "Na konci hovoru jasně shrňte další kroky, aby byla dohoda pevná."
    ]
  },
  [Personality.Busy]: {
    title: "Zaneprázdněný (Rychlý)",
    tips: [
      "Buďte maximálně struční. Žádné 'jak se máte'.",
      "První věta musí prodat hodnotu: 'Mám kupce na váš byt, máte minutu?'",
      "Nabídněte konkrétní, velmi krátký časový slot pro další krok (např. 'Zítra v 10:00 na 15 minut').",
      "Mluvte energicky. Pomalá řeč ho okamžitě vypne."
    ]
  },
  [Personality.Skeptical]: {
    title: "Skeptický (Nedůvěřivý)",
    tips: [
      "Nepoužívejte klišé ('Jsme jednička na trhu').",
      "Používejte data: 'V této ulici se průměrně prodává za X dní, já to umím za Y.'",
      "Nabídněte sociální důkaz – konkrétní prodeje v okolí.",
      "Nesnažte se ho 'překecat'. Ptejte se: 'Co by vás přesvědčilo?'"
    ]
  },
  [Personality.Analytical]: {
    title: "Analytický (Čísla)",
    tips: [
      "Buďte připraveni na otázky o ceně za m2 a provizi vč. DPH.",
      "Strukturujte svůj projev logicky. Postupujte krok za krokem.",
      "Emoce nefungují. Ukažte tabulku (metaforicky).",
      "Pošlete srovnávací tržní analýzu (CMA) před schůzkou."
    ]
  },
  [Personality.Aggressive]: {
    title: "Arogantní (Dominantní)",
    tips: [
      "Nenechte se zastrašit. Pokud ustoupíte, prohráli jste.",
      "Odpovídejte stručně a sebevědomě. Buďte rovnocenný partner.",
      "Pokud je hrubý, nastavte hranice: 'Pane Nováku, chci vám vydělat peníze, ne se hádat.'",
      "Zasloužte si respekt svou odborností, ne podlézáním."
    ]
  }
};


export const ADVICE_CONTENT: Record<Profession, Advice[]> = {
  [Profession.RealEstate]: [
    {
      scenarioId: 're_fsbo',
      tips: [
        "Empatie je past: Neříkejte 'chápu', říkejte 'rozumím'.",
        "Nebojujte o provizi po telefonu. Bojujte o schůzku.",
        "Sociální důkaz: 'V této ulici jsem prodal 3 byty za poslední rok. Mám data o reálných cenách, která vám v inzerci chybí.'",
        "Zjistěte motivaci: 'Proč to vlastně prodáváte sám? Zkoušíte trh, nebo musíte prodat?'"
      ],
      arguments: [
        "Bezpečnost: 'Víte, jak prověřit bonitu kupujícího, aby vám neblokoval byt 3 měsíce a pak nedostal hypotéku?'",
        "Aukce: 'Když máte jednoho zájemce, tlačí cenu dolů. Když jich přivedu pět, tlačí cenu nahoru.'",
        "Čas: 'Kolik prohlídek už jste udělal? A kolik z nich mělo peníze?'",
        "Pasivní prodej: 'Bezrealitky je pasivní inzerce. Já dělám aktivní marketing.'"
      ]
    },
    {
      scenarioId: 're_followup',
      tips: [
        "Nikdy neříkejte 'Jen volám, jak to vypadá'. To nemá hodnotu.",
        "Vždy přineste novinku (nový byt v nabídce, změna úroků, prodaný byt v okolí).",
        "Dejte klientovi únikovou cestu (technika 'Going Negative'): 'Možná už jste koupili a já vás zbytečně ruším...'",
        "Cílem není 'možná', cílem je 'ano' (schůzka) nebo 'ne' (vyřadit z databáze a ušetřit čas)."
      ],
      arguments: [
        "Hodnota: 'Vyskočil na mě v systému byt, který přesně odpovídá tomu, co jste hledali před měsícem. Než ho dám na web, volám vám.'",
        "Čistka: 'Aktualizuji si databázi VIP klientů. Je pro vás koupě bytu ještě aktuální, nebo to mám uzavřít?'",
        "Trh: 'Minule jste říkal, že čekáte na pokles cen. V této lokalitě se teď objevily dvě zajímavé korekce.'",
        "Zvědavost: 'Našel jsem řešení pro tu hypotéku, o které jsme mluvili. Máte minutu?'"
      ]
    },
    {
      scenarioId: 're_price',
      tips: [
        "Neříkejte 'Vaše cena je vysoká'. Říkejte 'Trh reaguje vlažně'.",
        "Vinu hoďte na trh: 'Úrokové sazby stouply, kupující mají menší budgety.'",
        "Ukažte data: 'Sousední byt se prodal za X, my jsme o 20 % výš.'",
        "Použijte časový tlak: 'Čím déle to tam leží, tím víc to působí jako ležák.'"
      ],
      arguments: [
        "Efekt novinky: 'Musíme restartovat inzerci s novou cenou, abychom chytili nové poptávky.'",
        "Konkurence: 'Včera vyšel inzerát na podobný byt o ulici vedle, je levnější a hezčí. Musíme reagovat.'",
        "Matematika: 'Každý měsíc, co neprodáte, platíte fond oprav a energie. Snížení ceny je levnější než čekání.'",
        "Zpětná vazba: 'Z 10 prohlídek 8 lidí řeklo, že se jim to líbí, ale je to drahé. Trh nám dává jasný signál.'"
      ]
    },
    {
      scenarioId: 're_exclusive',
      tips: [
        "Exkluzivita není omezení, je to závazek makléře k práci.",
        "Vysvětlete 'Kdo dřív přijde': 'Když to má 5 makléřů, nikdo do toho nedá peníze na marketing, protože se bojí, že to prodá ten druhý.'",
        "Kontrola nad procesem: 'Jeden komunikační kanál, jedna strategie.'",
        "Zvyšte standard: 'Já pracuji jen exkluzivně, protože svým klientům garantuji 100% nasazení.'"
      ],
      arguments: [
        "Ochrana ceny: 'Když to má více RK, kupující obvolá všechny a zkouší, kdo mu dá slevu. Sráží to cenu vaší nemovitosti.'",
        "Marketingový budget: 'Do exkluzivní zakázky investuji profesionální video, homestaging a placenou reklamu. Do nevýhradní ne.'",
        "Sdílení provize: 'Jako exkluzivní makléř se rozdělím o provizi s jakýmkoli jiným makléřem, který přivede kupce. Získáte tak sílu celého trhu.'",
        "Kvalita prohlídek: 'Nebudu tam vodit turisty, jen abych byl první. Udělám předvýběr.'"
      ]
    }
  ]
};

// Původní ověřená metodika
export const MANUAL_STANDARD = `
# MANUÁL STUDENÉHO VOLÁNÍ
*Ověřené techniky pro konzistentní výsledky.*

## 1. Mindset (Nastavení mysli)
- **Neomlouvejte se.** Jste profesionál, který nese hodnotu. Neříkejte "Promiňte, že ruším".
- **Cíl hovoru není prodat.** Cílem hovoru je prodat SCHŮZKU (nebo další krok).
- **Odmítnutí není osobní.** Je to jen data point. "Ne" teď znamená "Možná" později.
- **Hlas je zbraň.** Musíte znít jistě, ale ne arogantně.

## 2. Struktura hovoru
1. **Úvod:** Krátký, jasný. Žádné dlouhé představování firmy.
2. **Důvod volání (The Hook):** Proč voláte PRÁVĚ TEĎ? Musí to být relevantní pro klienta.
3. **Kvalifikace:** Zjistěte, zda je to vůbec zákazník. Ptejte se.
4. **Představení hodnoty:** Co z toho bude mít on?
5. **Uzavření (The Close):** Řekněte si o schůzku. Buďte specifičtí (Datum a čas).

## 3. Práce s hlasem (Tonalita)
- **Klid a jistota:** Mluvte pomaleji, než si myslíte, že byste měli. Rychlá řeč = nervozita.
- **Klesající intonace:** Na konci vět klesejte hlasem dolů. Působí to jako fakt/příkaz, ne jako otázka.
- **Úsměv:** I přes telefon je slyšet, jestli se usmíváte.

## 4. Časté chyby
- Mluvíte příliš mnoho (Měli byste mluvit 40%, klient 60%).
- Přerušujete klienta.
- Bojujete s námitkami místo abyste je řešili otázkami.
- Nemáte jasný další krok (Follow-up).
`;

// Nová experimentální metodika z PDF
export const MANUAL_2026 = `
# METODIKA 2026: Quick Start Guide (BETA)
*Nová generace studeného volání pro moderní trh.*

## 1. Přerušení vzorce (Pattern Interrupt)
Staré "Dobrý den, máte chvilku?" už nefunguje. Mozek klienta to okamžitě zařadí jako "prodejce" a vypne.
Musíte udělat něco **neočekávaného**.

**Základní scénář (Katastr):**
> "Dobrý den, [JMÉNO], tady [TVOJE JMÉNO]. **Držím před sebou kopii Vašich katastrálních záznamů k nemovitosti na [ADRESA].** Můžu dostat přesně 27 sekund na vysvětlení, proč jsem se rozhodl dnes zavolat?"

**Proč to funguje?**
1.  **"Katastrální záznamy":** Zní to úředně, profesionálně a důležitě. Vyvolává to zvědavost (Co je tam špatně?).
2.  **"27 sekund":** Je to specifické číslo. Klient ví, že to nebude trvat dlouho. Respektujete jeho čas.
3.  **"Rozhodl jsem se":** Vy jste ten, kdo jedná. Nevoláte náhodně, máte důvod.

## 2. Tonalita (72% Úspěchu)
To, CO říkáte, je méně důležité než JAK to říkáte.

*   **Tón Znepokojení (Concerned):** "Já... jen... jsem si všiml, že nemovitost vlastníte už 15 let a... no... nejsem si jistý, jestli víte, že ceny v této lokalitě klesají..." (Jako když voláte kamarádovi, že mu hoří auto).
*   **Strategie Zmateného Dědy (Columbo):** "Ehm... omlouvám se... možná jsem si to špatně poznamenal... ale vy jste vlastník, že ano? Protože... já tady mám..."
    *   *Efekt:* Klient vám začne "pomáhat" a přestane bojovat. Snižuje to jeho obranu.

## 3. TAM-SEM Technika (Push-Pull)
Je to jako flirtování. Nejdřív projevíte zájem, pak ho trochu odstrčíte (Negative Reverse Selling).

> "Já... víte... nejsem si úplně jistý, jestli má smysl, abychom o tom mluvili, protože možná nemáte v plánu se stěhovat v nejbližší době... ...ale... všiml jsem si [DETAIL], a to mě přimělo zavolat."

*   **Výsledek:** Klient vám začne přesvědčovat: "No, vlastně... možná bychom chtěli..."

## 4. Otázky Důsledků
Místo "Chcete prodat?", se ptejte na důsledky.

> "Co by se muselo stát, abyste se rozhodli prodat během příštích 6 měsíců?"
> "Pokud bych našel kupce, který zaplatí o 15% víc... to by vás zaujalo?"
`;

// Export pro kompatibilitu (defaultně Standard)
export const MANUAL_CONTENT = MANUAL_STANDARD;

export const OBJECTIONS_DB: Objection[] = [
    // NOVÉ 2026 METODIKA
    { 
        id: 'obj_2026_1', 
        category: '2026 Metodika', 
        text: "Nemám zájem (2026).", 
        rebuttal: "[PAUZA 3 sekundy] To chápu. Můžu se zeptat - je to proto, že teď není ten správný čas, nebo je to proto, že si myslíte, že bych nedokázal prodat Vaši nemovitost za cenu, která by vás uspokojila?" 
    },
    { 
        id: 'obj_2026_2', 
        category: '2026 Metodika', 
        text: "Už máme makléře (Comparative).", 
        rebuttal: "[PAUZA 3 sekundy] Skvělé! To je přesně důvod, proč volám. Můžu se zeptat - co přesně váš makléř udělal za posledních 30 dní pro prodej? Protože já bych během prvních 14 dní udělal [KONKRÉTNÍ KROKY]..." 
    },
    { 
        id: 'obj_2026_3', 
        category: '2026 Metodika', 
        text: "Zavolejte za rok (Market Data).", 
        rebuttal: "Rozumím. Můžu se zeptat - co přesně se změní za rok? Protože podle mých dat ceny v této lokalitě klesly o 8% za posledních 6 měsíců. Co kdyby za rok bylo ještě hůř?" 
    },
    { 
        id: 'obj_2026_4', 
        category: '2026 Metodika', 
        text: "Pošlete mi email (Qualification).", 
        rebuttal: "Samozřejmě, pošlu. Ale aby ten email měl smysl - můžu se zeptat, co přesně byste chtěli vědět? Protože... kdybyste věděli, že dokážu prodat za X Kč do Y týdnů... to by vás zaujalo?" 
    },

    // Klasické námitky
    // Kategorie: Provize / Peníze
    { id: 'obj_1', category: 'Peníze', text: "Nechci platit provizi.", rebuttal: "Rozumím. Chcete ušetřit. Ale otázka zní: Chcete ušetřit provizi, nebo chcete mít v kapse co nejvíc peněz? Protože pokud vám to prodám o 10% dráž díky marketingu a aukci, tak i po zaplacení mé provize vám zbyde víc, než když si to prodáte sám levněji." },
    { id: 'obj_2', category: 'Peníze', text: "Máte moc vysokou provizi.", rebuttal: "Kvalitní služby něco stojí. Levný makléř je levný proto, že nedokáže vyjednat svou vlastní cenu. Jak chcete, aby hájil VAŠI cenu u nemovitosti, když nedokáže obhájit ani tu svou?" },
    { id: 'obj_3', category: 'Peníze', text: "Jinde mi to udělají za 2%.", rebuttal: "Určitě, na trhu jsou slevomaty. Ale zeptejte se sám sebe – co asi oškrtají na marketingu, aby se jim to vyplatilo? Fotky z mobilu? Žádné topování? Vyplatí se vám ušetřit 1% na provizi a ztratit 5% na ceně nemovitosti?" },
    { id: 'obj_4', category: 'Peníze', text: "Provizi ať zaplatí kupující.", rebuttal: "To je jen účetní trik. Kupujícího zajímá celková cena. Pokud je cena 10M a provize 500k, kupující musí mít 10,5M. Vždy to jde z balíku peněz za nemovitost. Já jen hraju s otevřenými kartami." },
    
    // Kategorie: Spolupráce / RK
    { id: 'obj_5', category: 'RK', text: "Mám špatné zkušenosti s RK.", rebuttal: "To mě mrzí a bohužel se to stává. Čím konkrétně vás zklamali? ... (Vyslechnout). To je přesně důvod, proč pracuji jinak. U mě máte garanci servisu ve smlouvě." },
    { id: 'obj_6', category: 'RK', text: "Prodám si to sám (Bezrealitky).", rebuttal: "Fandím vám. Ale uvědomujete si, že na Bezrealitky chodí lidé, kteří hledají 'slevu' a nechtějí platit provizi? Vyhýbáte se tak 80% trhu, který chodí přes Sreality a makléře. Proč se připravovat o poptávku?" },
    { id: 'obj_7', category: 'RK', text: "Už to má jiná realitka.", rebuttal: "A jste s nimi spokojený? Jak dlouho to prodávají? Kdy vám naposledy volali s reportem? Pokud to tam leží 3 měsíce, možná je čas na změnu strategie." },
    { id: 'obj_8', category: 'RK', text: "Mám kamaráda právníka/makléře.", rebuttal: "To je skvělé. Ale říká se, že obchod s přáteli je nejrychlejší cesta, jak o ně přijít. A bude váš kamarád makléř do toho investovat vlastní peníze na marketing, nebo vám to jen 'hodí na web' jako laskavost?" },
    
    // Kategorie: Čas / Nezájem
    { id: 'obj_9', category: 'Čas', text: "Nemám čas, pošlete mi to do mailu.", rebuttal: "Rád bych, ale nemovitosti se neprodávají po mailu. Potřebuji vidět ten prostor, abych vám řekl, za kolik je to reálné prodat. Zabere to 15 minut. Zítra v 16:00?" },
    { id: 'obj_10', category: 'Čas', text: "Zavolejte mi za měsíc.", rebuttal: "Za měsíc už může být situace na trhu jiná. Pokud to s prodejem myslíte vážně, proč čekat? Pojďme se jen nezávazně potkat a nastavit strategii, spustit to můžeme kdykoli." },
    { id: 'obj_11', category: 'Nezájem', text: "Zavěsím vám to.", rebuttal: "Počkejte, pane Nováku! Mám pro vás jednu důležitou informaci o cenách ve vaší ulici, kterou byste měl vědět, než to prodáte pod cenou. Jen 30 vteřin." },
    { id: 'obj_12', category: 'Nezájem', text: "Nic nepodepíšu.", rebuttal: "Ani to po vás nechci. První schůzka je o tom, abychom zjistili, jestli si vůbec sedneme. Kávu vypijeme, popovídáme si, a když se vám to nebude líbit, rozejdeme se." },

    // Kategorie: Exkluzivita
    { id: 'obj_13', category: 'Exkluzivita', text: "Nechci se vázat exkluzivitou.", rebuttal: "Rozumím obavě. Ale exkluzivita není pouto pro vás, je to bič na mě. Když to má 5 makléřů, nikdo za to nemá zodpovědnost. Když to mám jen já, musím makat, jinak nevydělám ani korunu." },
    { id: 'obj_14', category: 'Exkluzivita', text: "Více makléřů = více kupců.", rebuttal: "To je mýtus. Kupci jsou na internetu všichni stejní. Více makléřů = bordel v inzerci, různé ceny a dojem, že se toho nemůžete zbavit. To sráží cenu dolů." },
    { id: 'obj_15', category: 'Exkluzivita', text: "Dám vám to nevýhradně.", rebuttal: "Děkuji za nabídku, ale pracuji pouze exkluzivně. Nemohu investovat 20.000 Kč do marketingu vaší nemovitosti, když mi to zítra může prodat konkurence, která jen zkopírovala inzerát. Chci pro vás odvést 100% práci." },
    
    // Kategorie: Ostatní
    { id: 'obj_16', category: 'Ostatní', text: "Kupce už mám (možná).", rebuttal: "Skvělé! A je prověřený? Má schválenou hypotéku? Často se stane, že 'kupec' zablokuje byt na měsíc a pak mu banka nedá peníze. Já pracuji jen s prověřenými klienty." },
    { id: 'obj_17', category: 'Ostatní', text: "Nepotřebuji makléře, umím si to nafotit.", rebuttal: "Fotky z mobilu dnes nestačí. Kupující scrolují stovky inzerátů. Potřebujete homestaging, profesionální fotky, video, 3D scan, půdorys. To je to, co prodává za maximální cenu." },
    { id: 'obj_18', category: 'Ostatní', text: "Chci nehoráznou cenu (Testuji trh).", rebuttal: "Rozumím, chcete maximum. Ale pokud 'přepálíme' start, nemovitost se stane ležákem. Lidé si budou myslet, že má vadu. Nejlepší cenu získáme správným nastavením na začátku." },
    { id: 'obj_19', category: 'Ostatní', text: "Přiveďte kupce a podepíšu.", rebuttal: "Rád přivedu. Ale nejdřív musím tu nemovitost vidět, abych ji mohl kupci odprezentovat. Nemůžu prodávat zajíce v pytli. Kdy se můžu stavit?" },
    { id: 'obj_20', category: 'Ostatní', text: "Vy jste všichni stejní.", rebuttal: "To si spousta lidí myslí, dokud nevidí můj marketingový plán. Dejte mi 20 minut a ukážu vám rozdíl mezi 'náběrem do systému' a 'aktivním prodejem'." },

    // Mix dalších
    { id: 'obj_21', category: 'Peníze', text: "Ceny půjdou nahoru, počkám.", rebuttal: "To je spekulace. Úroky hypoték jsou vysoko, kupní síla klesá. Teď máte jistého kupce. Za půl roku může být cena o 10% níž." },
    { id: 'obj_22', category: 'RK', text: "Měli jsme makléře a nic neprodal.", rebuttal: "To je frustrující. Jakou měl strategii? Měl placenou reklamu na sociálních sítích? Dělal dny otevřených dveří? Často není chyba v ceně, ale v pasivitě makléře." },
    { id: 'obj_23', category: 'Exkluzivita', text: "Exkluzivitu jen na měsíc.", rebuttal: "Měsíc je málo na kvalitní přípravu. Jen týden trvá homestaging a focení. Potřebujeme minimálně 3 měsíce, abychom oslovili celý trh a vytvořili tlak na cenu." },
    { id: 'obj_24', category: 'Čas', text: "Zavolejte v pondělí.", rebuttal: "Zavolám. Ale co se změní do pondělí? Pokud máte 5 minut teď, můžeme ušetřit týden času při prodeji." },
    { id: 'obj_25', category: 'RK', text: "Jste moc mladý/starý.", rebuttal: "Věk je jen číslo. Důležitá je energie a technologie (nebo zkušenosti a kontakty). Podívejte se na mé výsledky." },
    { id: 'obj_26', category: 'Peníze', text: "Nechci slevit ani korunu.", rebuttal: "V pořádku, cenu určuje trh, ne my. Zkusíme to za vaši cenu. Ale pokud se do 3 týdnů nikdo neozve, budeme souhlasit s úpravou strategie?" },
    { id: 'obj_27', category: 'Ostatní', text: "Musím se poradit s manželkou.", rebuttal: "Samozřejmě, to je důležité rozhodnutí. Kdy budete oba doma? Přijedu za vámi oběma, abych zodpověděl dotazy najednou." },
    { id: 'obj_28', category: 'Nezájem', text: "Už mám 3 zájemce.", rebuttal: "Gratuluji! A udělali jste aukci? Pokud máte 3 zájemce, je to ideální příležitost navýšit cenu. Víte, jak to legálně a bezpečně provést?" },
    { id: 'obj_29', category: 'RK', text: "Nechci plachtu na dům.", rebuttal: "Plachta je jeden z nejefektivnějších nástrojů. Sousedé často znají někoho, kdo chce bydlet v okolí. Proč se připravovat o lokální poptávku?" },
    { id: 'obj_30', category: 'Ostatní', text: "Prostě NE.", rebuttal: "Respektuji to. Děkuji za váš čas a přeji hodně štěstí s prodejem. Kdyby se cokoliv změnilo, tady je mé číslo." }
];
