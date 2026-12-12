# Bundled fonts and their licences

Every Arabic typeface below ships with the app as a static file in
`assets/fonts/`. All of them are licensed under the **SIL Open Font License 1.1**
(OFL-1.1), which allows bundling and redistribution inside an application.

| App option | Family | Files | Source | Licence |
|---|---|---|---|---|
| الافتراضي (default) | IBM Plex Sans Arabic | `IBMPlexSansArabic-Regular.ttf`, `-Medium.ttf`, `-SemiBold.ttf` | IBM, via Google Fonts | OFL-1.1 |
| Cairo | Cairo (variable) | `Cairo.ttf` | Google Fonts, `ofl/cairo` | OFL-1.1 |
| أميري (reading) | Amiri | `Amiri-Regular.ttf`, `Amiri-Bold.ttf` | aliftype, via Google Fonts | OFL-1.1 |
| رقعة (display) | Aref Ruqaa | `ArefRuqaa-Regular.ttf`, `ArefRuqaa-Bold.ttf` | Google Fonts, `ofl/arefruqaa` | OFL-1.1 |
| نص قرآني ١ | KFGQPC Uthmanic Hafs | `UthmanicHafs_V22.ttf` | bundled with the app before this change | see note |
| نص قرآني ٢ | Amiri Quran | `AmiriQuran.ttf` | aliftype, via Google Fonts | OFL-1.1 |

Notes
- No font was added whose licence is unclear. A decorative option named
  "Khalid Art" was requested by the product owner but has no public, verifiable
  licence, so **Aref Ruqaa** (OFL-1.1) is used as the display alternative, and
  the reason is recorded here rather than guessing.
- Cairo ships as a variable font upstream; only the default instance is used,
  so all weights render with the same face. This is noted in the picker.
- The Quran text keeps its own dedicated font setting so the diacritics are not
  broken by a UI typeface.
- The OFL requires that the font not be sold on its own and that this notice
  travel with the files; this file is that notice.
