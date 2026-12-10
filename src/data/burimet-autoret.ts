/**
 * "Rreth autorit" for each source page (/burimet/<slug>/): who the author was, why the work matters,
 * and our thanks. Only facts we could check. Where little is known of an author we say less, never guess.
 * Titles (Prof., Dr.) only where a source shows them. Merged into SOURCE_STORIES in burimet-histori.ts.
 */
type T = { sq: string; en: string };
export type AuthorNote = { bio?: T; why?: T; thanks?: T; links?: { label: T; url: string }[] };

const LIBRARIES: T = {
  sq: "Falënderojmë bibliotekat që e ruajtën këtë libër dhe e vunë në internet, që ta lexojë kushdo.",
  en: "We thank the libraries that kept this book and put it online, for anyone to read.",
};

export const AUTHOR_NOTES: Record<string, AuthorNote> = {
  "formula-e-pagezimit-1462": {
    bio: {
      sq: "Pal Engjëlli ishte kryepeshkop i Durrësit dhe një nga bashkëpunëtorët më të afërt të Skënderbeut. Më 1462, gjatë një vizite në dioqezën e tij, shkroi një letër latinisht ku la edhe një fjali shqip, formulën e pagëzimit, që prindërit ta thoshin vetë kur nuk kishte prift.",
      en: "Pal Engjëlli was Archbishop of Durrës and one of Skanderbeg's closest companions. In 1462, during a visit to his diocese, he wrote a Latin letter that also holds one Albanian sentence, the baptismal formula, for parents to say themselves when no priest was at hand.",
    },
    why: {
      sq: "Kjo është fjalia më e vjetër e njohur e shkruar shqip. Letra u gjet më 1915 nga historiani rumun Nicolae Iorga në Bibliotekën Laurentiane të Firences. Ajo tregon se shqipja shkruhej tashmë në shekullin XV, rreth njëqind vjet para librit të parë të shtypur.",
      en: "This is the oldest known sentence written in Albanian. The letter was found in 1915 by the Romanian historian Nicolae Iorga in the Laurentian Library in Florence. It shows that Albanian was already being written in the 15th century, about a hundred years before the first printed book.",
    },
  },
  "harff-1496": {
    bio: {
      sq: "Arnold von Harff ishte kalorës nga Këlni. Në vitet 1496–1499 bëri një shtegtim të gjatë drejt Tokës së Shenjtë dhe gjatë rrugës shënoi fjalë e shprehje nga gjuhët që dëgjonte, mes tyre edhe shqip, në Durrës.",
      en: "Arnold von Harff was a knight from Cologne. In 1496–1499 he made a long pilgrimage to the Holy Land and on the way noted words and phrases of the languages he heard, Albanian among them, in Durrës.",
    },
    why: {
      sq: "Është lista më e vjetër e njohur e fjalëve shqipe. Një i huaj i dëgjoi me vesh dhe i shkroi si mundi, kështu që na tregon si tingëllonte shqipja e Durrësit në fund të shekullit XV.",
      en: "It is the oldest known list of Albanian words. A foreigner heard them and wrote them down as best he could, so it tells us how the Albanian of Durrës sounded at the end of the 15th century.",
    },
  },
  "buzuku-1555": {
    bio: {
      sq: "Gjon Buzuku ishte prift katolik nga Veriu i Shqipërisë. Për jetën e tij dihet vetëm ajo që shkruan vetë në pasthënien e librit, se e nisi punën më 1554 dhe e mbaroi më 1555.",
      en: "Gjon Buzuku was a Catholic priest from northern Albania. All we know of his life is what he writes himself in the afterword of the book, that he began the work in 1554 and finished it in 1555.",
    },
    why: {
      sq: "«Meshari» është libri i parë i shtypur në shqip dhe dokumenti më i gjatë i shqipes së vjetër. Gjuha e tij, një gegërishte e shekullit XVI, ruan fjalë e forma që sot janë zhdukur. Kopja e vetme e njohur ruhet në Bibliotekën e Vatikanit. U gjet më 1740 nga Gjon Nikollë Kazazi dhe u studiua thellë pasi Justin Rrota e rizbuloi më 1909.",
      en: "The «Meshari» is the first printed book in Albanian and the longest document of old Albanian. Its language, a 16th-century Gheg, keeps words and forms that are gone today. The one known copy is kept in the Vatican Library. It was found in 1740 by Gjon Nikollë Kazazi and studied in depth after Justin Rrota rediscovered it in 1909.",
    },
    thanks: LIBRARIES,
  },
  "bardhi-1635": {
    bio: {
      sq: "Frang Bardhi (Franciscus Blancus) lindi më 1606 në Zadrimë dhe studioi në Itali. U bë peshkop i Sapës dhe i Sardës. Më 1635 botoi në Romë fjalorin e tij, kurse më 1636 një vepër latinisht në mbrojtje të Skënderbeut si shqiptar.",
      en: "Frang Bardhi (Franciscus Blancus) was born in 1606 in Zadrima and studied in Italy. He became Bishop of Sapa and Sarda. In 1635 he published his dictionary in Rome, and in 1636 a Latin work defending Skanderbeg as an Albanian.",
    },
    why: {
      sq: "«Dictionarium latino-epiroticum» është fjalori i parë i njohur i shqipes, me rreth 5.000 fjalë. Bardhi shtoi edhe fjalë të urta e shprehje të popullit, kështu që libri është njëkohësisht fjalor dhe dëshmi e të folurit të shekullit XVII.",
      en: "The «Dictionarium latino-epiroticum» is the first known dictionary of Albanian, with about 5,000 words. Bardhi also added the people's proverbs and sayings, so the book is both a dictionary and a record of 17th-century speech.",
    },
    thanks: LIBRARIES,
  },
  "letersia-gege": {
    bio: {
      sq: "Këtu bashkohen disa nga emrat më të mëdhenj të letërsisë gege. Pjetër Bogdani, kryepeshkop i Shkupit, botoi më 1685 në Padova «Çetën e profetëve», veprën e parë të madhe origjinale në shqip. Át Shtjefën Gjeçovi mblodhi Kanunin e Lekë Dukagjinit, të botuar më 1933. Át Gjergj Fishta shkroi «Lahutën e Malcís», eposin kombëtar, në botimin përfundimtar më 1937. Dom Ndre Mjeda ishte poet dhe gjuhëtar, kurse Át Bernardin Palaj dhe Át Donat Kurti mblodhën këngët e kreshnikëve (1937). Ernest Koliqi solli gegërishten në prozën moderne.",
      en: "Here are some of the greatest names of Gheg literature. Pjetër Bogdani, Archbishop of Skopje, published the «Cuneus Prophetarum» in Padua in 1685, the first great original work in Albanian. Father Shtjefën Gjeçovi collected the Kanun of Lekë Dukagjini, published in 1933. Father Gjergj Fishta wrote «Lahuta e Malcís», the national epic, in its final edition of 1937. Dom Ndre Mjeda was a poet and linguist, and Fathers Bernardin Palaj and Donat Kurti collected the songs of the frontier warriors (1937). Ernest Koliqi brought Gheg into modern prose.",
    },
    why: {
      sq: "Këto vepra ruajnë gegërishten në formën e saj më të pasur, me fjalë që përdoren ende në male dhe në qytetet e Veriut, por që shpesh mungojnë në fjalorët e gjuhës standarde.",
      en: "These works keep Gheg in its richest form, with words still used in the mountains and towns of the North but often missing from dictionaries of the standard language.",
    },
  },
  "voskopojari-1802": {
    bio: {
      sq: "Dhanil Voskopojari (Daniel Moschopolites) ishte klerik dhe mësues ortodoks në Voskopojë, një nga qendrat më të ndritura të arsimit në Ballkan në shekullin XVIII.",
      en: "Dhanil Voskopojari (Daniel Moschopolites) was an Orthodox cleric and teacher in Voskopoja, one of the brightest centres of learning in the Balkans in the 18th century.",
    },
    why: {
      sq: "Libri i tij ka një fjalor me katër gjuhë, greqisht, vllahisht, bullgarisht dhe shqip, të shkruar me shkronja greke. Fjalët shqipe tregojnë si flitej toskërishtja e Korçës dhe e rrethinave rreth vitit 1800 dhe sa të lidhura ishin gjuhët e Ballkanit në jetën e përditshme.",
      en: "His book has a dictionary in four languages, Greek, Aromanian, Bulgarian and Albanian, written in Greek letters. The Albanian words show how the Tosk of Korça and its surroundings was spoken around 1800, and how closely the Balkan languages lived together in daily life.",
    },
    thanks: LIBRARIES,
  },
  "leake-1814": {
    bio: {
      sq: "William Martin Leake (1777–1860) ishte oficer, diplomat dhe topograf britanik. Në fillim të shekullit XIX udhëtoi gjatë në Greqi e në Shqipëri dhe takoi edhe Ali Pashë Tepelenën.",
      en: "William Martin Leake (1777–1860) was a British officer, diplomat and topographer. In the early 19th century he travelled widely in Greece and Albania and also met Ali Pasha of Tepelena.",
    },
    why: {
      sq: "Fjalorthi i tij shqip-anglisht është një nga dëshmitë e para të toskërishtes të shkruara nga një i huaj, me fjalë të dëgjuara drejtpërdrejt nga folësit e kohës.",
      en: "His Albanian-English word list is one of the first records of Tosk written by a foreigner, with words heard directly from the speakers of the time.",
    },
    thanks: LIBRARIES,
  },
  "xylander-1835": {
    bio: {
      sq: "Josef von Xylander (1794–1854) ishte oficer bavarez. Shërbeu në Greqi në vitet e para të shtetit grek dhe aty u mor me gjuhët e vendit, mes tyre edhe me shqipen.",
      en: "Josef von Xylander (1794–1854) was a Bavarian officer. He served in Greece in the first years of the Greek state and there took up the languages of the land, Albanian among them.",
    },
    why: {
      sq: "«Die Sprache der Albanesen oder Schkipetaren» (1835) është një nga përshkrimet e para gjermane të shqipes, me gramatikë dhe fjalorth. Ajo hapi rrugën për studimet e mëvonshme të Hahnit e të Meyerit.",
      en: "«Die Sprache der Albanesen oder Schkipetaren» (1835) is one of the first German descriptions of Albanian, with a grammar and a word list. It opened the way for the later studies of Hahn and Meyer.",
    },
    thanks: LIBRARIES,
  },
  "hahn-1854": {
    bio: {
      sq: "Johann Georg von Hahn (1811–1869) ishte diplomat austriak, konsull në Janinë dhe më pas në Siros. Për vite me radhë mblodhi vetë fjalë, këngë, përralla e zakone shqiptare.",
      en: "Johann Georg von Hahn (1811–1869) was an Austrian diplomat, consul in Ioannina and later on Syros. For years he collected Albanian words, songs, tales and customs himself.",
    },
    why: {
      sq: "«Albanesische Studien» (1854) është vepra që hapi studimin shkencor të shqipes. Ka histori, gramatikë, fjalor shqip-gjermanisht dhe shumë fjalë të urta. Prandaj Hahni shpesh quhet babai i albanologjisë.",
      en: "«Albanesische Studien» (1854) is the work that opened the scientific study of Albanian. It has history, grammar, an Albanian-German dictionary and many proverbs. That is why Hahn is often called the father of Albanian studies.",
    },
    thanks: LIBRARIES,
  },
  "reinhold-1855": {
    bio: {
      sq: "Karl Heinrich Theodor Reinhold ishte mjek gjerman që shërbeu në flotën greke. Gjatë viteve në Greqi mblodhi këngë dhe tekste nga arvanitasit, shqiptarët e vjetër të Greqisë.",
      en: "Karl Heinrich Theodor Reinhold was a German physician who served in the Greek navy. During his years in Greece he collected songs and texts from the Arvanites, the old Albanians of Greece.",
    },
    why: {
      sq: "«Noctes Pelasgicae» (Athinë, 1855) është një nga mbledhjet e para të teksteve arvanitase. Arvanitishtja sot flitet gjithnjë e më pak, dhe ky libër ruan fjalë që folësit e sotëm shpesh nuk i njohin më.",
      en: "«Noctes Pelasgicae» (Athens, 1855) is one of the first collections of Arvanitika texts. Arvanitika is spoken less and less today, and this book keeps words that today's speakers often no longer know.",
    },
    thanks: LIBRARIES,
  },
  "libra-te-vjeter": {
    bio: {
      sq: "Këtu bashkohen librat e Rilindjes dhe të dekadave pas saj, nga Naim Frashëri, poeti i Rilindjes, te Andon Zako Çajupi, Spiro Dine, Konstantin Kristoforidhi, Át Shtjefën Gjeçovi e shumë të tjerë që shkruan shqip kur shkollat shqipe ishin të ndaluara ose sapo kishin nisur.",
      en: "Here are the books of the National Awakening and the decades after it, from Naim Frashëri, the poet of the Awakening, to Andon Zako Çajupi, Spiro Dine, Konstantin Kristoforidhi, Father Shtjefën Gjeçovi and many others who wrote in Albanian when Albanian schools were banned or had only just begun.",
    },
    why: {
      sq: "Këta libra ruajnë format toske e gege para gjuhës standarde. Shumë fjalë që sot duken të rralla ishin të zakonshme atëherë, dhe këtu shihet si u shkruan.",
      en: "These books keep the Tosk and Gheg forms from before the standard language. Many words that seem rare today were common then, and here one can see how they were written.",
    },
    thanks: LIBRARIES,
  },
  "rossi-1875": {
    bio: {
      sq: "Francesco Rossi da Montalto ishte misionar italian që punoi gjatë në Shkodër dhe mësoi shqipen nga populli. Botoi në Romë një fjalor italisht-shqip dhe një shqip-italisht.",
      en: "Francesco Rossi da Montalto was an Italian missionary who worked for a long time in Shkodër and learned Albanian from the people. He published in Rome an Italian-Albanian and an Albanian-Italian dictionary.",
    },
    why: {
      sq: "«Vocabolario epirotico-italiano» është një nga fjalorët e parë të mëdhenj të gegërishtes së Shkodrës, me mijëra fjalë e shprehje të përditshme të shekullit XIX.",
      en: "The «Vocabolario epirotico-italiano» is one of the first large dictionaries of the Gheg of Shkodër, with thousands of everyday words and expressions of the 19th century.",
    },
    thanks: LIBRARIES,
  },
  "mitko-1878": {
    bio: {
      sq: "Thimi Mitko (1820–1890) ishte folklorist dhe atdhetar nga Korça. Jetoi e punoi në Egjipt, ku mblodhi për vite me radhë këngë, përralla e fjalë të urta shqiptare me ndihmën e Spiro Dines e të të tjerëve.",
      en: "Thimi Mitko (1820–1890) was a folklorist and patriot from Korça. He lived and worked in Egypt, where for years he collected Albanian songs, tales and proverbs with the help of Spiro Dine and others.",
    },
    why: {
      sq: "«Bleta shqypëtare» (Aleksandri, 1878) është një nga përmbledhjet e para të mëdha të folklorit shqiptar. Ajo ruan gjuhën e gjallë të popullit, me fjalë e shprehje nga të gjitha anët e Jugut.",
      en: "«Bleta shqypëtare» (Alexandria, 1878) is one of the first large collections of Albanian folklore. It keeps the living language of the people, with words and expressions from all over the South.",
    },
    thanks: LIBRARIES,
  },
  "dozon-1879": {
    bio: {
      sq: "Auguste Dozon (1822–1890) ishte diplomat dhe folklorist francez, konsull në disa qytete të Ballkanit, mes tyre në Janinë. Mblodhi këngë e përralla shqipe dhe i përktheu në frëngjisht.",
      en: "Auguste Dozon (1822–1890) was a French diplomat and folklorist, consul in several Balkan cities, Ioannina among them. He collected Albanian songs and tales and translated them into French.",
    },
    why: {
      sq: "«Manuel de la langue chkipe» (Paris, 1879) ishte libri që e solli shqipen te lexuesit frëngjishtfolës, me gramatikë, tekste dhe fjalorth. Ai e njohu Evropën me shqipen si gjuhë më vete.",
      en: "The «Manuel de la langue chkipe» (Paris, 1879) brought Albanian to French readers, with a grammar, texts and a word list. It introduced Europe to Albanian as a language of its own.",
    },
    thanks: LIBRARIES,
  },
  "meyer-1891": {
    bio: {
      sq: "Prof. Gustav Meyer (1850–1900) ishte gjuhëtar, profesor në Universitetin e Gracit. Është një nga themeluesit e albanologjisë shkencore dhe autor i serisë «Albanesische Studien».",
      en: "Prof. Gustav Meyer (1850–1900) was a linguist and professor at the University of Graz. He is one of the founders of scientific Albanian studies and the author of the «Albanesische Studien» series.",
    },
    why: {
      sq: "«Etymologisches Wörterbuch der albanesischen Sprache» (Strasburg, 1891) është fjalori i parë etimologjik i shqipes. Për çdo fjalë jep prejardhjen dhe format në dialekte, edhe tek arbëreshët e arvanitasit, dhe përdoret ende sot nga gjuhëtarët.",
      en: "The «Etymologisches Wörterbuch der albanesischen Sprache» (Strasbourg, 1891) is the first etymological dictionary of Albanian. For each word it gives the origin and the dialect forms, including those of the Arbëresh and the Arvanites, and linguists still use it today.",
    },
    thanks: LIBRARIES,
  },
  "jungg-1895": {
    bio: {
      sq: "Át Jak Jungg (1840–1927) ishte prift jezuit që punoi për dekada në Shkodër. Shkroi edhe një gramatikë të shqipes, «Elementi grammaticali della lingua albanese» (1881).",
      en: "Father Jak Jungg (1840–1927) was a Jesuit priest who worked for decades in Shkodër. He also wrote a grammar of Albanian, «Elementi grammaticali della lingua albanese» (1881).",
    },
    why: {
      sq: "Fjalori i tij i vogël shqip-latinisht ruan gegërishten e Shkodrës të fundit të shekullit XIX, me drejtshkrimin e kohës.",
      en: "His small Albanian-Latin dictionary keeps the Gheg of Shkodër at the end of the 19th century, in the spelling of the time.",
    },
    thanks: LIBRARIES,
  },
  "meyer-1896": {
    bio: {
      sq: "Prof. Gustav Meyer (1850–1900) ishte gjuhëtar, profesor në Universitetin e Gracit dhe një nga themeluesit e albanologjisë shkencore.",
      en: "Prof. Gustav Meyer (1850–1900) was a linguist, professor at the University of Graz and one of the founders of scientific Albanian studies.",
    },
    why: {
      sq: "Vëllimi i pestë i «Albanesische Studien» u kushtohet të folmeve shqipe të Greqisë. Fjalorthi i tij ruan fjalë arvanitase të shekullit XIX, kur arvanitishtja flitej ende gjerësisht.",
      en: "The fifth volume of «Albanesische Studien» is devoted to the Albanian dialects of Greece. Its word list keeps 19th-century Arvanitika words, from a time when Arvanitika was still widely spoken.",
    },
    thanks: LIBRARIES,
  },
  "kristoforidhi-1904": {
    bio: {
      sq: "Konstantin Kristoforidhi ishte gjuhëtar nga Elbasani. Përktheu Dhiatën e Re në gegërisht (1869) dhe në toskërisht (1879), shkroi një gramatikë të shqipes (1882) dhe punoi gjithë jetën për një gjuhë të shkruar që ta kuptonin të gjithë shqiptarët.",
      en: "Konstantin Kristoforidhi was a linguist from Elbasan. He translated the New Testament into Gheg (1869) and into Tosk (1879), wrote a grammar of Albanian (1882) and worked all his life for a written language every Albanian could understand.",
    },
    why: {
      sq: "Fjalori i tij shqip-greqisht, i botuar në Athinë më 1904, nëntë vjet pas vdekjes së autorit, ka fjalë nga të dy dialektet bashkë dhe është një nga fjalorët më të çmuar të shqipes. Shumë fjalë të rralla janë shpjeguar këtu qartë.",
      en: "His Albanian-Greek dictionary, published in Athens in 1904, nine years after the author's death, brings together words from both dialects and is one of the most valued dictionaries of Albanian. Many rare words are clearly explained here.",
    },
    thanks: LIBRARIES,
  },
  "bashkimi-1908": {
    why: {
      sq: "Fjalori i Bashkimit, me rreth dhjetë mijë fjalë, ishte për dekada fjalori kryesor i gegërishtes. Shoqëria e hartoi me qëllim që shqipja të shkruhej njësoj nga të gjithë, dhe alfabeti i saj ndikoi në alfabetin e Kongresit të Manastirit (1908).",
      en: "The Bashkimi dictionary, with about ten thousand words, was for decades the main dictionary of Gheg. The society compiled it so that everyone would write Albanian the same way, and its alphabet influenced the alphabet of the Congress of Manastir (1908).",
    },
    thanks: LIBRARIES,
  },
  "busetti-1911": {
    bio: {
      sq: "Át Antonio Busetti ishte prift jezuit në Shkodër. Shkroi edhe një gramatikë të shqipes dhe, me ndihmën e vëllezërve të tij jezuitë, botoi fjalorin e tij në Shkodër më 1911.",
      en: "Father Antonio Busetti was a Jesuit priest in Shkodër. He also wrote a grammar of Albanian and, with the help of his fellow Jesuits, published his dictionary in Shkodër in 1911.",
    },
    why: {
      sq: "«Vocabolario italiano-albanese», me mbi një mijë faqe, u shtyp në shtypshkronjën e Zojës së Papërlyeme në Shkodër. Ai ruan fjalët gege të qytetit dhe të rrethinave në prag të pavarësisë.",
      en: "The «Vocabolario italiano-albanese», over a thousand pages long, was printed at the Immacolata press in Shkodër. It keeps the Gheg words of the town and its surroundings on the eve of independence.",
    },
    thanks: LIBRARIES,
  },
  "weigand-1914": {
    bio: {
      sq: "Prof. Gustav Weigand (1860–1930) ishte gjuhëtar gjerman, profesor në Universitetin e Lajpcigut dhe studiues i gjuhëve të Ballkanit, sidomos i rumanishtes, i vllahishtes dhe i shqipes.",
      en: "Prof. Gustav Weigand (1860–1930) was a German linguist, professor at the University of Leipzig and a scholar of the Balkan languages, especially Romanian, Aromanian and Albanian.",
    },
    why: {
      sq: "Fjalori i tij shqip-gjermanisht (Lajpcig, 1914) u botua menjëherë pas pavarësisë së Shqipërisë dhe u shërbeu për shumë vite studiuesve gjermanishtfolës të shqipes.",
      en: "His Albanian-German dictionary (Leipzig, 1914) appeared just after Albania's independence and served German-speaking scholars of Albanian for many years.",
    },
    thanks: LIBRARIES,
  },
  "gazulli-1942": {
    bio: {
      sq: "Dom Nikollë Gazulli (1895–1946) ishte prift katolik, mbledhës i fjalëve dhe i folklorit të Veriut. U ekzekutua nga regjimi komunist më 1946.",
      en: "Dom Nikollë Gazulli (1895–1946) was a Catholic priest and a collector of the words and folklore of the North. He was executed by the communist regime in 1946.",
    },
    why: {
      sq: "«Fjalorth i ri» mbledh fjalë të rralla gege nga malet dhe fshatrat e Veriut, secila me vendin ku përdoret. Pa të, shumë prej këtyre fjalëve do të kishin humbur bashkë me brezin që i fliste.",
      en: "«Fjalorth i ri» gathers rare Gheg words from the mountains and villages of the North, each with the place where it is used. Without it, many of these words would have been lost with the generation that spoke them.",
    },
    thanks: LIBRARIES,
  },
  "mann-1948": {
    bio: {
      sq: "Stuart Edward Mann (1905–1986) ishte gjuhëtar britanik. Jetoi disa vite në Shqipëri para Luftës së Dytë Botërore dhe më pas dha mësim në Shkollën e Studimeve Sllave dhe të Evropës Lindore në Londër. Shkroi edhe një gramatikë të shqipes dhe një fjalor etimologjik të gjuhëve indoevropiane.",
      en: "Stuart Edward Mann (1905–1986) was a British linguist. He lived for some years in Albania before the Second World War and later taught at the School of Slavonic and East European Studies in London. He also wrote a grammar of Albanian and an etymological dictionary of the Indo-European languages.",
    },
    why: {
      sq: "«An Historical Albanian-English Dictionary» (1948) mbledh fjalë të vjetra, krahinore e dialektore nga të gjitha anët e shqipes. Për lexuesit anglishtfolës ishte për shumë kohë fjalori më i plotë i shqipes.",
      en: "«An Historical Albanian-English Dictionary» (1948) gathers old, regional and dialect words from every part of the Albanian-speaking world. For English-speaking readers it was for a long time the fullest dictionary of Albanian.",
    },
  },
  "ndreca-1972": {
    why: {
      sq: "Fjalori i Mikel Ndrecës u botua në Prishtinë në kohën kur shqipja po hynte në shkollat, universitetin dhe administratën e Kosovës. Përveç fjalëve të gjuhës standarde, ai ruan edhe fjalë të gegërishtes së Kosovës.",
      en: "Mikel Ndreca's dictionary was published in Prishtina at the time Albanian was entering the schools, the university and the administration of Kosovo. Besides the words of the standard language, it also keeps words of the Gheg of Kosovo.",
    },
    thanks: {
      sq: "Falënderojmë Mikel Ndrecën për këtë fjalor dhe ata që e ruajtën dhe e vunë në internet.",
      en: "We thank Mikel Ndreca for this dictionary, and those who kept it and put it online.",
    },
  },
  "fiorilli-2002": {
    why: {
      sq: "Ururi është një nga fshatrat arbëreshe të Molizes ku arbërishtja flitet ende. Fjalori i Giuseppe Fiorillit ruan fjalët, frazat dhe thëniet e tij, kështu që e folmja e Ururit nuk mbetet vetëm gojë më gojë.",
      en: "Ururi is one of the Arbëresh villages of Molise where Arbëresh is still spoken. Giuseppe Fiorilli's dictionary keeps its words, phrases and sayings, so the speech of Ururi does not live by word of mouth alone.",
    },
    thanks: {
      sq: "Falënderojmë Giuseppe Fiorillin për punën e tij dhe Vatra Arbëreshe që e ndan fjalorin me të gjithë.",
      en: "We thank Giuseppe Fiorilli for his work, and Vatra Arbëreshe for sharing the dictionary with everyone.",
    },
  },
  "bufli-rocchi-2021": {
    bio: {
      sq: "Gjorgji Bufli dhe Prof. Luciano Rocchi janë studiues të huazimeve turke në shqip. Rocchi, nga Universiteti i Triestes, ka studiuar për vite fjalët me prejardhje osmane në gjuhët e Ballkanit e të Mesdheut.",
      en: "Gjorgji Bufli and Prof. Luciano Rocchi are scholars of Turkish loanwords in Albanian. Rocchi, of the University of Trieste, has studied for years the words of Ottoman origin in the languages of the Balkans and the Mediterranean.",
    },
    why: {
      sq: "Fjalori i tyre (EUT, Trieste, 2021) ndjek çdo turqizëm në shqip që nga «Meshari» i Buzukut (1555) deri te fjalori i parë njëgjuhësh i shqipes (1954). Kështu shihet kur u shfaq secila fjalë dhe si ndryshoi. Libri është i hapur për t'u lexuar falas.",
      en: "Their dictionary (EUT, Trieste, 2021) follows every Turkish loanword in Albanian from Buzuku's «Meshari» (1555) to the first monolingual dictionary of Albanian (1954). In this way one can see when each word appeared and how it changed. The book is free to read.",
    },
    thanks: {
      sq: "Falënderojmë Gjorgji Buflin dhe Luciano Rocchin që e bënë këtë vepër të lirë për të gjithë.",
      en: "We thank Gjorgji Bufli and Luciano Rocchi for making this work free for everyone.",
    },
    links: [{ label: { sq: "Libri i plotë në depon e Universitetit të Triestes", en: "The full book in the University of Trieste repository" }, url: "https://www.openstarts.units.it/handle/10077/29132" }],
  },
  "studime-dialektore": {
    bio: {
      sq: "Këto janë punime doktorature e artikuj shkencorë të studiuesve shqiptarë për të folmet e veçanta, si Arjeta Çuka, Edlira Troplini, Asllan Hamiti e të tjerë, të mbrojtura e të botuara në universitetet e Tiranës, të Prishtinës e të Shkupit.",
      en: "These are doctoral theses and scholarly articles by Albanian researchers on particular dialects, such as Arjeta Çuka, Edlira Troplini, Asllan Hamiti and others, defended and published at the universities of Tirana, Prishtina and Skopje.",
    },
    why: {
      sq: "Çdo punim i tillë kërkon vite pune në terren, me folës të moshuar në fshatra si Martaneshi, Çamëria, Karadaku, Zara, Konispoli e Leshnja. Këta studiues ruajtën fjalë që nuk i ka shënuar askush tjetër.",
      en: "Each such work takes years of fieldwork with elderly speakers in villages such as Martanesh, Chameria, Karadak, Zara, Konispol and Leshnja. These researchers kept words that nobody else had written down.",
    },
    thanks: {
      sq: "Falënderojmë studiuesit që i bënë këto punime të lira për t'u lexuar.",
      en: "We thank the researchers who made these works free to read.",
    },
  },
  "revistat-krahinat": {
    why: {
      sq: "Për dekada me radhë, revistat «Studime Filologjike» (Tiranë), «Gjuha Shqipe» dhe «Gjurmime Albanologjike» (Prishtinë) botuan lista fjalësh të mbledhura krahinë për krahinë nga mësues, studentë e studiues. Shumë nga këto fjalë nuk hynë kurrë në fjalorët e mëdhenj.",
      en: "For decades the journals «Studime Filologjike» (Tirana), «Gjuha Shqipe» and «Gjurmime Albanologjike» (Prishtina) published lists of words collected region by region by teachers, students and scholars. Many of these words never made it into the large dictionaries.",
    },
    thanks: {
      sq: "Falënderojmë të gjithë ata që i mblodhën këto fjalë dhe Albanica që i ka vënë revistat në internet.",
      en: "We thank everyone who collected these words, and Albanica for putting the journals online.",
    },
  },
  "studime-arberesh": {
    bio: {
      sq: "Këtu bashkohen studimet e disa gjuhëtarëve për arbërishten e Italisë dhe arvanitishten e Greqisë, mes tyre Carmela Perta, Giuseppina Turano, Vito Matranga dhe Afërdita Picari.",
      en: "Here are the studies of several linguists on the Arbëresh of Italy and the Arvanitika of Greece, among them Carmela Perta, Giuseppina Turano, Vito Matranga and Afërdita Picari.",
    },
    why: {
      sq: "Arbërishtja dhe arvanitishtja janë gjuhë në rrezik. Këta studiues i dokumentuan në fshatra ku gjuha po humbet, dhe fjalët që shënuan janë shpesh të vetmet dëshmi të shkruara të asaj së folmeje.",
      en: "Arbëresh and Arvanitika are endangered languages. These scholars documented them in villages where the language is being lost, and the words they recorded are often the few written records of that speech.",
    },
    thanks: {
      sq: "Falënderojmë këta studiues për punën e tyre në terren dhe për studimet që i ndajnë lirisht.",
      en: "We thank these scholars for their fieldwork and for the studies they share freely.",
    },
  },
  "gallo-sanmarzano": {
    bio: {
      sq: "Giuseppe Gallo është studiues i arbërishtes së San Marzanos, ku ka shkruar edhe «Appunti grammaticali sull'idioma arbëreshë di San Marzano di San Giuseppe» (Oria, 2017).",
      en: "Giuseppe Gallo is a scholar of the Arbëresh of San Marzano, on which he also wrote «Appunti grammaticali sull'idioma arbëreshë di San Marzano di San Giuseppe» (Oria, 2017).",
    },
    why: {
      sq: "San Marzano di San Giuseppe, në provincën e Tarantos, është fshati i fundit ku flitet ende arbërisht nga një grup i vjetër fshatrash arbëreshe në Pulja jugore. Fjalori i Gallos ruan fjalët e tij para se të harrohen.",
      en: "San Marzano di San Giuseppe, in the province of Taranto, is the last village where Arbëresh is still spoken out of an old group of Arbëresh villages in southern Apulia. Gallo's dictionary keeps its words before they are forgotten.",
    },
    thanks: {
      sq: "Falënderojmë Giuseppe Gallon për punën e tij dhe Komunën e San Marzanos që e ndan fjalorin me të gjithë.",
      en: "We thank Giuseppe Gallo for his work, and the Comune of San Marzano for sharing the dictionary with everyone.",
    },
  },
  "molise-arberesh": {
    why: {
      sq: "Fshatrat arbëreshe të Molizes, si Ururi, Montecilfone, Portocannone e Campomarino, ruajnë një arbërishte me tipare të veta. Ky fjalor i vë krah për krah format e fshatrave të ndryshme dhe tregon sa e pasur është kjo e folme.",
      en: "The Arbëresh villages of Molise, such as Ururi, Montecilfone, Portocannone and Campomarino, keep an Arbëresh with features of its own. This dictionary sets the forms of the different villages side by side and shows how rich this speech is.",
    },
    thanks: {
      sq: "Falënderojmë Mnamon dhe ata që mblodhën këto fjalë në fshatrat e Molizes.",
      en: "We thank Mnamon and those who collected these words in the villages of Molise.",
    },
  },
  "fjalor-arberesh": {
    why: {
      sq: "Roberto Basile e ka vënë fjalorin e tij në internet të hapur për të gjithë, me fjalët e Horës së Arbëreshëvet në Sicili dhe të Ururit në Molize. Kështu kushdo mund ta përdorë dhe ta pasurojë.",
      en: "Roberto Basile has put his dictionary online, open to everyone, with the words of Piana degli Albanesi in Sicily and Ururi in Molise. That way anyone can use it and add to it.",
    },
    thanks: {
      sq: "Falënderojmë Roberto Basilen që e bëri fjalorin të hapur.",
      en: "We thank Roberto Basile for making the dictionary open.",
    },
  },
  "arvanitika-living": {
    why: {
      sq: "Living Dictionaries është një platformë e Institutit Living Tongues për gjuhët në rrezik. Fjalori arvanitas mbledh fjalë të regjistruara nga vetë folësit në Greqi, shpesh bashkë me zërin e tyre.",
      en: "Living Dictionaries is a platform of the Living Tongues Institute for endangered languages. The Arvanitika dictionary gathers words recorded by the speakers themselves in Greece, often with their voices.",
    },
    thanks: {
      sq: "Falënderojmë folësit arvanitas që ndanë gjuhën e tyre dhe ata që e mbajnë gjallë këtë fjalor.",
      en: "We thank the Arvanitika speakers who shared their language, and those who keep this dictionary alive.",
    },
  },
  "shqipopedia-arberesh": {
    why: {
      sq: "Kjo listë e shkurtër vë krah për krah fjalë arbëreshe të Sicilisë dhe fjalën e tyre në shqipen standarde, një urë e thjeshtë për ata që duan të kuptojnë njëri-tjetrin.",
      en: "This short list sets Arbëresh words of Sicily beside their standard Albanian word, a simple bridge for those who want to understand each other.",
    },
    thanks: { sq: "Falënderojmë Shqipopedian dhe brinjat.net për këtë listë.", en: "We thank Shqipopedia and brinjat.net for this list." },
  },
  "wikivoyage-arberesh": {
    why: {
      sq: "Ky fjalorth për udhëtarë mbledh fjalë e shprehje të përditshme arbëreshe të Sicilisë, të shkruara nga vullnetarë, për ata që vizitojnë fshatrat arbëreshe.",
      en: "This phrasebook for travellers gathers everyday Arbëresh words and phrases of Sicily, written by volunteers, for those who visit the Arbëresh villages.",
    },
    thanks: { sq: "Falënderojmë vullnetarët që e shkruan.", en: "We thank the volunteers who wrote it." },
  },
  dhora: {
    why: {
      sq: "Emrat popullorë të kafshëve ndryshojnë nga krahina në krahinë dhe rrallë hyjnë në fjalorët e përgjithshëm. Ky fjalor i mbledh bashkë dhe ruan një pjesë të pasur të gjuhës së fshatit.",
      en: "Folk names of animals change from region to region and rarely make it into general dictionaries. This dictionary brings them together and keeps a rich part of village language.",
    },
    thanks: { sq: "Falënderojmë autorin për këtë punë.", en: "We thank the author for this work." },
  },
  "morina-juridik": {
    why: {
      sq: "Një gjuhë e plotë ka nevojë edhe për fjalë të sakta për ligjin dhe shtetin. Ky fjalor i Iset Morinës dhe i bashkautorëve mbledh termat e së drejtës private, publike e penale në shqip.",
      en: "A full language also needs exact words for law and the state. This dictionary by Iset Morina and his co-authors gathers the terms of private, public and criminal law in Albanian.",
    },
    thanks: { sq: "Falënderojmë autorët për këtë fjalor.", en: "We thank the authors for this dictionary." },
  },
  "korpus-dialektor": {
    bio: {
      sq: "Rexhep Shijaku dhe Ercan Canhasi janë studiues të përpunimit kompjuterik të gjuhës shqipe në Kosovë. Korpusin e tyre e botuan të hapur në Zenodo.",
      en: "Rexhep Shijaku and Ercan Canhasi are researchers in computer processing of Albanian in Kosovo. They published their corpus openly on Zenodo.",
    },
    why: {
      sq: "Korpusi mbledh shkrime të njerëzve të zakonshëm në gegërisht, nga Kosova e Maqedonia e Veriut. Kështu shihet si shkruhet gegërishtja sot, jo vetëm në libra.",
      en: "The corpus gathers writing by ordinary people in Gheg, from Kosovo and North Macedonia. In this way one can see how Gheg is written today, not only in books.",
    },
    thanks: { sq: "Falënderojmë autorët që e bënë korpusin të hapur.", en: "We thank the authors for making the corpus open." },
  },
  "korpus-i-folur": {
    why: {
      sq: "Ky korpus regjistron shqipen e folur në Kosovë nga 212 folës, siç flitet me të vërtetë dhe jo siç shkruhet. Është i rrallë sepse shumica e korpuseve mbledhin vetëm tekste të shkruara.",
      en: "This corpus records the Albanian spoken in Kosovo by 212 speakers, as it is really spoken and not as it is written. It is rare because most corpora gather only written texts.",
    },
    thanks: { sq: "Falënderojmë autorët e korpusit dhe CLARIN.SI që e ruan të hapur.", en: "We thank the authors of the corpus, and CLARIN.SI for keeping it open." },
  },
  hplt: {
    why: {
      sq: "HPLT (High Performance Language Technologies) është një projekt evropian i disa universiteteve që mbledh e pastron tekste nga uebi për dhjetëra gjuhë. Pjesa shqipe na tregon cilat fjalë dhe forma dialektore përdorin njerëzit sot kur shkruajnë.",
      en: "HPLT (High Performance Language Technologies) is a European project of several universities that gathers and cleans web texts for dozens of languages. The Albanian part shows us which words and dialect forms people use today when they write.",
    },
    thanks: { sq: "Falënderojmë projektin HPLT që i bëri këto të dhëna të lira.", en: "We thank the HPLT project for making this data free." },
  },
  macocu: {
    why: {
      sq: "MaCoCu është një projekt evropian që ndërtoi korpuse të mëdha uebi për gjuhët më pak të studiuara, mes tyre edhe shqipen. Me 528 milionë fjalë, korpusi shqip na ndihmon të dimë sa përdoret çdo fjalë.",
      en: "MaCoCu is a European project that built large web corpora for less-studied languages, Albanian among them. With 528 million words, the Albanian corpus helps us know how much each word is used.",
    },
    thanks: { sq: "Falënderojmë projektin MaCoCu dhe CLARIN.SI që e ruan korpusin të hapur.", en: "We thank the MaCoCu project, and CLARIN.SI for keeping the corpus open." },
  },
  wiktionary: {
    why: {
      sq: "Wiktionary është fjalor i lirë shumëgjuhësh, i shkruar nga vullnetarë që nga viti 2002. Për shqipen ka mbledhur fjalë, kuptime, lakime e zgjedhime dhe forma dialektore.",
      en: "Wiktionary is a free multilingual dictionary written by volunteers since 2002. For Albanian it has gathered words, meanings, inflections and dialect forms.",
    },
    thanks: { sq: "Falënderojmë vullnetarët që shkruan faqet shqipe.", en: "We thank the volunteers who wrote the Albanian pages." },
  },
  wikifjalor: {
    why: {
      sq: "Wikifjalori është fjalori i lirë në shqip, i shkruar nga folësit vetë. Fjalët e tij vijnë nga njerëz që e duan gjuhën dhe duan ta ndajnë me të tjerët.",
      en: "Wikifjalor is the free dictionary in Albanian, written by the speakers themselves. Its words come from people who love the language and want to share it.",
    },
    thanks: { sq: "Falënderojmë vullnetarët e Wikifjalorit.", en: "We thank the volunteers of Wikifjalor." },
  },
  wikidata: {
    why: {
      sq: "Wikidata është bazë e lirë të dhënash e shkruar nga vullnetarë. Pjesa e saj leksikografike mbledh fjalë të shumë gjuhëve me kuptimet e tyre, gati për t'u përdorur nga kushdo.",
      en: "Wikidata is a free database written by volunteers. Its lexicographical part gathers words of many languages with their meanings, ready for anyone to use.",
    },
    thanks: { sq: "Falënderojmë vullnetarët që shtuan fjalët shqipe.", en: "We thank the volunteers who added the Albanian words." },
  },
  albanet: {
    why: {
      sq: "Albaneti është WordNet-i shqip, një rrjet fjalësh i grupuara sipas kuptimit dhe i lidhur me rrjetet e gjuhëve të tjera përmes Open Multilingual Wordnet. Prej tij vijnë grupet e fjalëve me kuptim të njëjtë.",
      en: "Albanet is the Albanian WordNet, a network of words grouped by meaning and linked to the networks of other languages through the Open Multilingual Wordnet. The groups of words with the same meaning come from it.",
    },
    thanks: { sq: "Falënderojmë Ervin Rucin dhe Open Multilingual Wordnet.", en: "We thank Ervin Ruci and the Open Multilingual Wordnet." },
  },
  uniparser: {
    bio: {
      sq: "Maria Morozova dhe Alexander Rusakov janë gjuhëtarë albanologë nga Shën Petërburgu, autorë të shumë studimeve për shqipen dhe dialektet e saj. Leksiku u ndërtua për analizuesin morfologjik Uniparser.",
      en: "Maria Morozova and Alexander Rusakov are Albanologists from St Petersburg, authors of many studies on Albanian and its dialects. The lexicon was built for the Uniparser morphological analyser.",
    },
    why: {
      sq: "Leksiku i tyre i hapur përmban mijëra fjalë, edhe të rralla, me klasën e fjalës dhe me format e tyre, dhe i ndihmon kompjuterët ta kuptojnë shqipen.",
      en: "Their open lexicon holds thousands of words, rare ones too, with their word class and forms, and helps computers understand Albanian.",
    },
    thanks: { sq: "Falënderojmë autorët që e bënë leksikun të hapur.", en: "We thank the authors for making the lexicon open." },
  },
  tatoeba: {
    why: {
      sq: "Tatoeba është një bashkësi vullnetarësh që mbledh fjali shembull në qindra gjuhë bashkë me përkthimet e tyre. Fjalitë shqipe tregojnë si përdoren fjalët në jetën e përditshme.",
      en: "Tatoeba is a community of volunteers that gathers example sentences in hundreds of languages with their translations. The Albanian sentences show how words are used in daily life.",
    },
    thanks: { sq: "Falënderojmë vullnetarët që shkruan dhe përkthyen fjalitë shqipe.", en: "We thank the volunteers who wrote and translated the Albanian sentences." },
  },
  folesit: {
    why: {
      sq: "Shumë fjalë nuk janë shkruar kurrë në libër. Ato jetojnë në shtëpi, në fshat e në familje. Kur një folës na dërgon një fjalë të vendit të vet, ajo fjalë ruhet për të gjithë.",
      en: "Many words have never been written in a book. They live at home, in the village and in the family. When a speaker sends us a word from their own place, that word is kept for everyone.",
    },
    thanks: { sq: "Falënderojmë çdo folës që na dërgoi një fjalë.", en: "We thank every speaker who sent us a word." },
  },
};
