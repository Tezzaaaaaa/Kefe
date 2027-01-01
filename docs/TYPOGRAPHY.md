# Typography

## Source policy

**Google Fonts is the default source for new Kefe typefaces.** Two open-source foundries are
added on top of it for faces Google does not carry:

- **Google Fonts** — <https://fonts.google.com/> (default)
- **Velvetyne Type Foundry** — <https://velvetyne.fr/>
- **The League of Moveable Type** — <https://www.theleagueofmoveabletype.com/>
- **Typodermic Fonts** — <https://typodermicfonts.com/public-domain/> (CC0 1.0)

Faces designed by Collletttivo (<https://collletttivo.it/>) and Open Foundry
(<https://open-foundry.com/>) are already in the catalogue through their Google Fonts / Fontsource
builds, so they need no separate pipeline.

Only **SIL Open Font License 1.1**, **Apache-2.0** and **CC0 1.0** families are accepted. A face
that is personal-use only, a demo cut, a trial, or "free but closed source" is rejected — that is
why the Fontshare families (ITF Free Font License) are no longer shipped; see
[`FONTS.md`](./FONTS.md) for the replacements and their licences.

Typodermic's 311 public-domain faces are CC0 1.0: Raymond Larabie waived copyright, so nothing is
reserved and no attribution is required. They are the most permissive option in the catalogue and
they cover the retro, techno, pixel and dot-matrix corners that Google Fonts barely serves.

### How a typeface is added

1. Add an entry to `scripts/font-sources.json` (`family`, `slug`, `generic`, `subsets`, `kind`,
   `weights`, `picker`, `foundry`).
2. Run `npm run fonts:sync`. It vendors the Latin `.woff2` files and the upstream licence text into
   `src/assets/fonts/<slug>/`, then regenerates `src/design/fonts.css`,
   `src/features/typography/fontFaceData.ts` and `docs/FONTS.md`.
3. If the face should be selectable, add it to the `PICKER` list in
   `src/features/typography/fonts.ts`.
4. Run `npm run fonts:audit` — it fails on a non-commercial licence, a missing file, a duplicate
   `@font-face`, or any family a renderer uses that is not bundled.

Fonts are **declared once and downloaded on demand**: `@font-face` rules cost a few kilobytes of
CSS, and a `.woff2` is only fetched when text or a canvas draw uses that family. Every family also
gets a metric-matched `<Family> Fallback` face so a swap never moves a line.

## Catalogue index (288 items)

The [Awwwards Free Fonts](https://www.awwwards.com/awwwards/collections/free-fonts/) collection
below is kept as a **discovery index only**: "free" there does not always allow commercial use or
redistribution, so check the foundry licence before adding a file. Nothing is added to the bundle
without an OFL/Apache licence and an entry in `scripts/font-sources.json`.


Includes the collection's non-font entries (foundry sites, articles).

### Page 1

- [projekt-blackbird-free-sans-serif-font](https://www.awwwards.com/inspiration/projekt-blackbird-free-sans-serif-font)
- [remboy-typeface](https://www.awwwards.com/inspiration/remboy-typeface)
- [black-sansa-thin-free-retro-display-font](https://www.awwwards.com/inspiration/black-sansa-thin-free-retro-display-font)
- [heming-a-free-variable-monotype-font](https://www.awwwards.com/inspiration/heming-a-free-variable-monotype-font)
- [dx-sitrus-display-font](https://www.awwwards.com/inspiration/dx-sitrus-display-font)
- [magilio-free-serif-font](https://www.awwwards.com/inspiration/magilio-free-serif-font)
- [fornite-light-free-serif-font](https://www.awwwards.com/inspiration/fornite-light-free-serif-font)
- [resist-sans-neo-grotesque-font](https://www.awwwards.com/inspiration/resist-sans-neo-grotesque-font)
- [comic-cat](https://www.awwwards.com/inspiration/comic-cat)
- [gavency](https://www.awwwards.com/inspiration/gavency)
- [chillax](https://www.awwwards.com/inspiration/chillax)
- [cotta-free-elegant-serif-font](https://www.awwwards.com/inspiration/cotta-free-elegant-serif-font)
- [clash-display](https://www.awwwards.com/inspiration/clash-display)
- [cabinet-grotesk-variable-font](https://www.awwwards.com/inspiration/cabinet-grotesk-variable-font)
- [sao-torpes-free-display-font](https://www.awwwards.com/inspiration/sao-torpes-free-display-font)
- [goku](https://www.awwwards.com/inspiration/goku)
- [migha-free-font](https://www.awwwards.com/inspiration/migha-free-font)
- [satoshi-variable-font](https://www.awwwards.com/inspiration/satoshi-variable-font)
- [branch-modern-ligature](https://www.awwwards.com/inspiration/branch-modern-ligature)
- [rayken-stylish-serif-font](https://www.awwwards.com/inspiration/rayken-stylish-serif-font)
- [meshed-display](https://www.awwwards.com/inspiration/meshed-display)
- [baunk-font](https://www.awwwards.com/inspiration/baunk-font)
- [rockstar-display](https://www.awwwards.com/inspiration/rockstar-display)
- [otf-glusp-free-display-font](https://www.awwwards.com/inspiration/otf-glusp-free-display-font)
- [hk-grotesk-regular](https://www.awwwards.com/inspiration/hk-grotesk-regular)
- [thunder-typeface](https://www.awwwards.com/inspiration/thunder-typeface)
- [bigilla-a-display-serif-typeface-with-ligatures-and-alternates](https://www.awwwards.com/inspiration/bigilla-a-display-serif-typeface-with-ligatures-and-alternates)
- [calfine-free-font](https://www.awwwards.com/inspiration/calfine-free-font)
- [avenue-mono](https://www.awwwards.com/inspiration/avenue-mono)
- [mersad-free-variable-typeface](https://www.awwwards.com/inspiration/mersad-free-variable-typeface)
- [maghfirea-free-font](https://www.awwwards.com/inspiration/maghfirea-free-font)
- [newake-sans-serif-font](https://www.awwwards.com/inspiration/newake-sans-serif-font)

### Page 2

- [galgo-condensed](https://www.awwwards.com/inspiration/galgo-condensed)
- [aalto-display-font](https://www.awwwards.com/inspiration/aalto-display-font)
- [unique-typeface](https://www.awwwards.com/inspiration/unique-typeface)
- [geist-by-vercel](https://www.awwwards.com/inspiration/geist-by-vercel)
- [round-8-by-atipo](https://www.awwwards.com/inspiration/round-8-by-atipo)
- [nohemi-typeface](https://www.awwwards.com/inspiration/nohemi-typeface)
- [absans-font](https://www.awwwards.com/inspiration/absans-font)
- [dirtyline-36daysoftype-2022](https://www.awwwards.com/inspiration/dirtyline-36daysoftype-2022)
- [humane](https://www.awwwards.com/inspiration/humane)
- [pangram-sans-free-font](https://www.awwwards.com/inspiration/pangram-sans-free-font)
- [junicode-bold-condensed](https://www.awwwards.com/inspiration/junicode-bold-condensed)
- [pp-mori](https://www.awwwards.com/inspiration/pp-mori)
- [saint-regus-free-display-typeface](https://www.awwwards.com/inspiration/saint-regus-free-display-typeface)
- [manuscribe-free](https://www.awwwards.com/inspiration/manuscribe-free)
- [harmond-free-display-typeface](https://www.awwwards.com/inspiration/harmond-free-display-typeface)
- [wagon-display-typeface](https://www.awwwards.com/inspiration/wagon-display-typeface)
- [milky-walky](https://www.awwwards.com/inspiration/milky-walky)
- [ranade](https://www.awwwards.com/inspiration/ranade)
- [bigilla-display-serif-typeface](https://www.awwwards.com/inspiration/bigilla-display-serif-typeface)
- [mamen-chisa](https://www.awwwards.com/inspiration/mamen-chisa)
- [mango-grotesque-variable-font](https://www.awwwards.com/inspiration/mango-grotesque-variable-font)
- [vegawanty-font](https://www.awwwards.com/inspiration/vegawanty-font)
- [bosch-display-free-font](https://www.awwwards.com/inspiration/bosch-display-free-font)
- [neue-metana-next](https://www.awwwards.com/inspiration/neue-metana-next)
- [flaviotte-font](https://www.awwwards.com/inspiration/flaviotte-font)
- [canobis-psychedelic-typeface](https://www.awwwards.com/inspiration/canobis-psychedelic-typeface)
- [if-durer-font](https://www.awwwards.com/inspiration/if-durer-font)
- [hk-grotesk-wide](https://www.awwwards.com/inspiration/hk-grotesk-wide)
- [offbit-free-font](https://www.awwwards.com/inspiration/offbit-free-font)
- [vercetti-regular-font](https://www.awwwards.com/inspiration/vercetti-regular-font)
- [wriggle-free-font](https://www.awwwards.com/inspiration/wriggle-free-font)
- [moniqa-typeface-by-rajesh-rajput](https://www.awwwards.com/inspiration/moniqa-typeface-by-rajesh-rajput)

### Page 3

- [neutral-face-sans-serif-free-font](https://www.awwwards.com/inspiration/neutral-face-sans-serif-free-font)
- [triakis-free-regular-weight-font](https://www.awwwards.com/inspiration/triakis-free-regular-weight-font)
- [super-duper-free-font](https://www.awwwards.com/inspiration/super-duper-free-font)
- [harmony-free-serif-typeface](https://www.awwwards.com/inspiration/harmony-free-serif-typeface)
- [nighty-free-font](https://www.awwwards.com/inspiration/nighty-free-font)
- [creme-espana-free-calligraphy-font](https://www.awwwards.com/inspiration/creme-espana-free-calligraphy-font)
- [kenoky-coffekan-free-fonts](https://www.awwwards.com/inspiration/kenoky-coffekan-free-fonts)
- [eskool-free-display-typeface](https://www.awwwards.com/inspiration/eskool-free-display-typeface)
- [wild-word-bold-free-font](https://www.awwwards.com/inspiration/wild-word-bold-free-font)
- [rebeqa-free-font](https://www.awwwards.com/inspiration/rebeqa-free-font)
- [subjectivity-free-display-font](https://www.awwwards.com/inspiration/subjectivity-free-display-font)
- [luthon-southard-font-duo](https://www.awwwards.com/inspiration/luthon-southard-font-duo)
- [neue-metana-font-by-dirtyline-studio](https://www.awwwards.com/inspiration/neue-metana-font-by-dirtyline-studio)
- [sonder-regular-free-font](https://www.awwwards.com/inspiration/sonder-regular-free-font)
- [fogtwo-no5-by-gluk](https://www.awwwards.com/inspiration/fogtwo-no5-by-gluk)
- [free-faces-free-typefaces-collection](https://www.awwwards.com/inspiration/free-faces-free-typefaces-collection)
- [kate-typeface](https://www.awwwards.com/inspiration/kate-typeface)
- [fontshare](https://www.awwwards.com/sites/fontshare)
- [karen-funny-cartoon-font](https://www.awwwards.com/inspiration/karen-funny-cartoon-font)
- [tropikal-typeface-font](https://www.awwwards.com/inspiration/tropikal-typeface-font)
- [archia-regular-font](https://www.awwwards.com/inspiration/archia-regular-font)
- [sk-falcon-typeface](https://www.awwwards.com/inspiration/sk-falcon-typeface)
- [dx-rigraf-font-by-dirtyline-studio](https://www.awwwards.com/inspiration/dx-rigraf-font-by-dirtyline-studio)
- [disket-mono-display-monospaced-grid-based-typeface](https://www.awwwards.com/inspiration/disket-mono-display-monospaced-grid-based-typeface)
- [fontshare-type-foundry](https://www.awwwards.com/inspiration/fontshare-type-foundry)
- [the-polite-type-educational-free-font](https://www.awwwards.com/inspiration/the-polite-type-educational-free-font)
- [elanor-font](https://www.awwwards.com/inspiration/elanor-font)
- [archivo-narrow-regular-free-font](https://www.awwwards.com/inspiration/archivo-narrow-regular-free-font)
- [intro-script-font](https://www.awwwards.com/inspiration/intro-script-font)
- [kalmansk-free-font](https://www.awwwards.com/inspiration/kalmansk-free-font)
- [casta-font](https://www.awwwards.com/inspiration/casta-font)
- [scalter-free-typeface](https://www.awwwards.com/inspiration/scalter-free-typeface)

### Page 4

- [shrimp-free-sans-serif-font](https://www.awwwards.com/inspiration/shrimp-free-sans-serif-font)
- [vinson-free-font](https://www.awwwards.com/inspiration/vinson-free-font)
- [nafta-free-font-by-krisjanis-mezulis](https://www.awwwards.com/inspiration/nafta-free-font-by-krisjanis-mezulis)
- [sk-modernist-a-geometric-avant-garde-like-typeface](https://www.awwwards.com/inspiration/sk-modernist-a-geometric-avant-garde-like-typeface)
- [rolest-script-font](https://www.awwwards.com/inspiration/rolest-script-font)
- [pulchella-free-font](https://www.awwwards.com/inspiration/pulchella-free-font)
- [resin-free-font](https://www.awwwards.com/inspiration/resin-free-font)
- [tribes-free-font](https://www.awwwards.com/inspiration/tribes-free-font)
- [lincoln-mitre-retro-computer-font](https://www.awwwards.com/inspiration/lincoln-mitre-retro-computer-font)
- [ramona-free-display-font](https://www.awwwards.com/inspiration/ramona-free-display-font)
- [lezerno-free-font](https://www.awwwards.com/inspiration/lezerno-free-font)
- [maragsa-display-typeface](https://www.awwwards.com/inspiration/maragsa-display-typeface)
- [mak-free-font](https://www.awwwards.com/inspiration/mak-free-font)
- [longline-quart-display-font](https://www.awwwards.com/inspiration/longline-quart-display-font)
- [leiko-free-font](https://www.awwwards.com/inspiration/leiko-free-font)
- [voklea-free-display-font](https://www.awwwards.com/inspiration/voklea-free-display-font)
- [faune-typeface-family](https://www.awwwards.com/inspiration/faune-typeface-family)
- [bagnard-sans](https://www.awwwards.com/inspiration/bagnard-sans)
- [le-super-serif-typeface](https://www.awwwards.com/inspiration/le-super-serif-typeface)
- [nimbus-sans-the-real-free-helvetica](https://www.awwwards.com/inspiration/nimbus-sans-the-real-free-helvetica)
- [supremacy-free-display-typeface](https://www.awwwards.com/inspiration/supremacy-free-display-typeface)
- [mak](https://www.awwwards.com/inspiration/mak)
- [variablefonts-io-how-to-start-with-variable-fonts](https://www.awwwards.com/inspiration/variablefonts-io-how-to-start-with-variable-fonts)
- [restora-old-style-serif-font](https://www.awwwards.com/inspiration/restora-old-style-serif-font)
- [obrazec](https://www.awwwards.com/inspiration/obrazec)
- [bagnard-regular-free-font](https://www.awwwards.com/inspiration/bagnard-regular-free-font)
- [okta-neue](https://www.awwwards.com/inspiration/okta-neue)
- [centrion-free-font](https://www.awwwards.com/inspiration/centrion-free-font)
- [moustique-serif-typeface](https://www.awwwards.com/inspiration/moustique-serif-typeface)
- [elegant-display-typeface-stanley](https://www.awwwards.com/inspiration/elegant-display-typeface-stanley)
- [dx-gaster-free-serif-font](https://www.awwwards.com/inspiration/dx-gaster-free-serif-font)
- [westfalia-free-font](https://www.awwwards.com/inspiration/westfalia-free-font)

### Page 5

- [getting-the-most-out-of-variable-fonts-on-google-fonts](https://www.awwwards.com/inspiration/getting-the-most-out-of-variable-fonts-on-google-fonts)
- [hagrid-font](https://www.awwwards.com/inspiration/hagrid-font)
- [emberly-typeface](https://www.awwwards.com/inspiration/emberly-typeface)
- [basier-mono](https://www.awwwards.com/inspiration/basier-mono)
- [escucha-consuela-font-duo](https://www.awwwards.com/inspiration/escucha-consuela-font-duo)
- [telegraf-free-font](https://www.awwwards.com/inspiration/telegraf-free-font)
- [kenfolg-serif-typeface](https://www.awwwards.com/inspiration/kenfolg-serif-typeface)
- [fat-font](https://www.awwwards.com/inspiration/fat-font)
- [calama](https://www.awwwards.com/inspiration/calama)
- [loki-sans-serif-brush](https://www.awwwards.com/inspiration/loki-sans-serif-brush)
- [fibre-free-vintage-font](https://www.awwwards.com/inspiration/fibre-free-vintage-font)
- [borsok](https://www.awwwards.com/inspiration/borsok)
- [nimitz](https://www.awwwards.com/inspiration/nimitz)
- [recollet-retro-bold-script-font](https://www.awwwards.com/inspiration/recollet-retro-bold-script-font)
- [salsa-bt-by-bastarda-design-studio](https://www.awwwards.com/inspiration/salsa-bt-by-bastarda-design-studio)
- [argesta-hairline-with-cool-discretionary-ligatures](https://www.awwwards.com/inspiration/argesta-hairline-with-cool-discretionary-ligatures)
- [vtf-lack](https://www.awwwards.com/inspiration/vtf-lack)
- [barcelony-font](https://www.awwwards.com/inspiration/barcelony-font)
- [made-saonara-font](https://www.awwwards.com/inspiration/made-saonara-font)
- [inter-typeface-family](https://www.awwwards.com/inspiration/inter-typeface-family)
- [labour-union](https://www.awwwards.com/inspiration/labour-union)
- [cervanttis](https://www.awwwards.com/inspiration/cervanttis)
- [blaze-type-typefaces-foundry](https://www.awwwards.com/inspiration/blaze-type-typefaces-foundry)
- [orche-script](https://www.awwwards.com/inspiration/orche-script)
- [technique-sans-free-font](https://www.awwwards.com/inspiration/technique-sans-free-font)
- [zoika](https://www.awwwards.com/inspiration/zoika)
- [soulcraft](https://www.awwwards.com/inspiration/soulcraft)
- [free-font-skyscapers-by-fuadhasan](https://www.awwwards.com/inspiration/free-font-skyscapers-by-fuadhasan)
- [fontshare-free-fonts-type-foundry](https://www.awwwards.com/inspiration/fontshare-free-fonts-type-foundry)
- [trispace](https://www.awwwards.com/inspiration/trispace)
- [monument-extended-font](https://www.awwwards.com/inspiration/monument-extended-font)
- [mattone-font](https://www.awwwards.com/inspiration/mattone-font)

### Page 6

- [allyca-script-font-family](https://www.awwwards.com/inspiration/allyca-script-font-family)
- [stella-display-font](https://www.awwwards.com/inspiration/stella-display-font)
- [benzol-regular](https://www.awwwards.com/inspiration/benzol-regular)
- [sango-font](https://www.awwwards.com/inspiration/sango-font)
- [misto-font](https://www.awwwards.com/inspiration/misto-font)
- [tomato-soup](https://www.awwwards.com/inspiration/tomato-soup)
- [berman-bold](https://www.awwwards.com/inspiration/berman-bold)
- [rousseau-deco](https://www.awwwards.com/inspiration/rousseau-deco)
- [bimbo](https://www.awwwards.com/inspiration/bimbo)
- [rude-free-font](https://www.awwwards.com/inspiration/rude-free-font)
- [noah](https://www.awwwards.com/inspiration/noah)
- [rhythmic-font](https://www.awwwards.com/inspiration/rhythmic-font)
- [free-handwriting-fonts-gallery](https://www.awwwards.com/inspiration/free-handwriting-fonts-gallery)
- [type-with-pride](https://www.awwwards.com/inspiration/type-with-pride)
- [archia-regular-by-atipo](https://www.awwwards.com/inspiration/archia-regular-by-atipo)
- [big-john](https://www.awwwards.com/inspiration/big-john)
- [syke-font](https://www.awwwards.com/inspiration/syke-font)
- [herbert-font](https://www.awwwards.com/inspiration/herbert-font)
- [miratrix-brutalist-font](https://www.awwwards.com/inspiration/miratrix-brutalist-font)
- [bondi](https://www.awwwards.com/inspiration/bondi)
- [reglo-font](https://www.awwwards.com/inspiration/reglo-font)
- [foerte](https://www.awwwards.com/inspiration/foerte)
- [good-hood-font](https://www.awwwards.com/inspiration/good-hood-font)
- [saint-george-stencil-font](https://www.awwwards.com/inspiration/saint-george-stencil-font)
- [omega-sans](https://www.awwwards.com/inspiration/omega-sans)
- [azonix](https://www.awwwards.com/inspiration/azonix)
- [circus-display-font](https://www.awwwards.com/inspiration/circus-display-font)
- [arkipelago](https://www.awwwards.com/inspiration/arkipelago)
- [morganite](https://www.awwwards.com/inspiration/morganite)
- [yeager](https://www.awwwards.com/inspiration/yeager)
- [kensmark](https://www.awwwards.com/inspiration/kensmark)
- [serico](https://www.awwwards.com/inspiration/serico)

### Page 7

- [codec-pro](https://www.awwwards.com/inspiration/codec-pro)
- [anodina-free-font](https://www.awwwards.com/inspiration/anodina-free-font)
- [acrylic](https://www.awwwards.com/inspiration/acrylic)
- [understock](https://www.awwwards.com/inspiration/understock)
- [finland](https://www.awwwards.com/inspiration/finland)
- [horizon](https://www.awwwards.com/inspiration/horizon)
- [tradesmith](https://www.awwwards.com/inspiration/tradesmith)
- [buckwheat](https://www.awwwards.com/inspiration/buckwheat)
- [ladi-based-on-liquid-forms-free-font](https://www.awwwards.com/inspiration/ladi-based-on-liquid-forms-free-font)
- [agnes-display-font](https://www.awwwards.com/inspiration/agnes-display-font)
- [half-free-font-family](https://www.awwwards.com/inspiration/half-free-font-family)
- [gilam](https://www.awwwards.com/inspiration/gilam)
- [leira](https://www.awwwards.com/inspiration/leira)
- [colus](https://www.awwwards.com/inspiration/colus)
- [colortube](https://www.awwwards.com/inspiration/colortube)
- [briberra](https://www.awwwards.com/inspiration/briberra)
- [america](https://www.awwwards.com/inspiration/america)
- [cunia](https://www.awwwards.com/inspiration/cunia)
- [aloja-handwriting-font](https://www.awwwards.com/inspiration/aloja-handwriting-font)
- [range](https://www.awwwards.com/inspiration/range)
- [neon](https://www.awwwards.com/inspiration/neon)
- [fivo-sans](https://www.awwwards.com/inspiration/fivo-sans)
- [bunday-slab-bold-light-italic](https://www.awwwards.com/inspiration/bunday-slab-bold-light-italic)
- [manoyri](https://www.awwwards.com/inspiration/manoyri)
- [belda-regular](https://www.awwwards.com/inspiration/belda-regular)
- [black-animal](https://www.awwwards.com/inspiration/black-animal)
- [spectral-7-weights](https://www.awwwards.com/inspiration/spectral-7-weights)
- [monky](https://www.awwwards.com/inspiration/monky)
- [monotonia](https://www.awwwards.com/inspiration/monotonia)
- [novar](https://www.awwwards.com/inspiration/novar)
- [grodna](https://www.awwwards.com/inspiration/grodna)
- [chlakh](https://www.awwwards.com/inspiration/chlakh)

### Page 8

- [wesley-gothic](https://www.awwwards.com/inspiration/wesley-gothic)
- [olegos](https://www.awwwards.com/inspiration/olegos)
- [wavehaus-sans-typeface](https://www.awwwards.com/inspiration/wavehaus-sans-typeface)
- [elisabeth-font](https://www.awwwards.com/inspiration/elisabeth-font)
- [noway-free-font](https://www.awwwards.com/inspiration/noway-free-font)
- [cast-iron](https://www.awwwards.com/inspiration/cast-iron)
- [playlist-free-font](https://www.awwwards.com/inspiration/playlist-free-font)
- [bohem-free-font](https://www.awwwards.com/inspiration/bohem-free-font)
- [simplifica-free-font](https://www.awwwards.com/inspiration/simplifica-free-font)
- [big-john-free-font](https://www.awwwards.com/inspiration/big-john-free-font)
- [ginebra-free-font](https://www.awwwards.com/inspiration/ginebra-free-font)
- [free-font-new-day](https://www.awwwards.com/inspiration/free-font-new-day)
- [muller](https://www.awwwards.com/inspiration/muller)
- [carosello](https://www.awwwards.com/inspiration/carosello)
- [borg](https://www.awwwards.com/inspiration/borg)
- [brela](https://www.awwwards.com/inspiration/brela)
- [poetesen-one](https://www.awwwards.com/inspiration/poetesen-one)
- [hello-stockholm](https://www.awwwards.com/inspiration/hello-stockholm)
- [aleo](https://www.awwwards.com/inspiration/aleo)
- [klinic-slab](https://www.awwwards.com/inspiration/klinic-slab)
- [medio](https://www.awwwards.com/inspiration/medio)
- [margot](https://www.awwwards.com/inspiration/margot)
- [mapta](https://www.awwwards.com/inspiration/mapta)
- [bitter-ht](https://www.awwwards.com/inspiration/bitter-ht)
- [blenda-script](https://www.awwwards.com/inspiration/blenda-script)
- [farray](https://www.awwwards.com/inspiration/farray)
- [bariol](https://www.awwwards.com/inspiration/bariol)
- [gandhi-sans](https://www.awwwards.com/inspiration/gandhi-sans)
- [campton-typefamily](https://www.awwwards.com/inspiration/campton-typefamily)
- [cylburn](https://www.awwwards.com/inspiration/cylburn)
- [passero](https://www.awwwards.com/inspiration/passero)
- [simplifica](https://www.awwwards.com/inspiration/simplifica)

### Page 9

- [tracks-type](https://www.awwwards.com/inspiration/tracks-type)
- [linotte](https://www.awwwards.com/inspiration/linotte)
- [pilsner-gutenberg](https://www.awwwards.com/inspiration/pilsner-gutenberg)
- [fairview](https://www.awwwards.com/inspiration/fairview)
- [fvriosa](https://www.awwwards.com/inspiration/fvriosa)
- [redressed](https://www.awwwards.com/inspiration/redressed)
- [parker](https://www.awwwards.com/inspiration/parker)
- [grandhotel](https://www.awwwards.com/inspiration/grandhotel)
- [fabfelt](https://www.awwwards.com/inspiration/fabfelt)
- [cutepunk](https://www.awwwards.com/inspiration/cutepunk)
- [bizon](https://www.awwwards.com/inspiration/bizon)
- [tryst](https://www.awwwards.com/inspiration/tryst)
- [fonarto-1](https://www.awwwards.com/inspiration/fonarto-1)
- [choplin](https://www.awwwards.com/inspiration/choplin)
- [dual](https://www.awwwards.com/inspiration/dual)
- [arenq](https://www.awwwards.com/inspiration/arenq)
- [ailerons](https://www.awwwards.com/inspiration/ailerons)
- [ahamono](https://www.awwwards.com/inspiration/ahamono)
- [shihan](https://www.awwwards.com/inspiration/shihan)
- [oranienbaum](https://www.awwwards.com/inspiration/oranienbaum)
- [norwester](https://www.awwwards.com/inspiration/norwester)
- [makhina](https://www.awwwards.com/inspiration/makhina)
- [building](https://www.awwwards.com/inspiration/building)
- [somatic-rounded](https://www.awwwards.com/inspiration/somatic-rounded)
- [bebas-neue](https://www.awwwards.com/inspiration/bebas-neue)
- [bauchaomaicha](https://www.awwwards.com/inspiration/bauchaomaicha)
- [linux-libertine](https://www.awwwards.com/inspiration/linux-libertine)
- [buffalo](https://www.awwwards.com/inspiration/buffalo)
- [wild-youth](https://www.awwwards.com/inspiration/wild-youth)
- [silverfake](https://www.awwwards.com/inspiration/silverfake)
- [wolf-in-the-city](https://www.awwwards.com/inspiration/wolf-in-the-city)
- [lifestyle-handwritten-font](https://www.awwwards.com/inspiration/lifestyle-handwritten-font)
