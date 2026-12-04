# Spike Learnings: CamelTB (Hadith, Odes & Quran) Evaluation

**Date:** 2026-12-04  
**Outcome:** Local evaluation spike succeeded technically, then reverted to `HEAD` due to upstream licensing restrictions.

---

## 1. License Gate & Decision

- **CamelTB v1.1** (Habash et al., LREC 2022) ships with an NYU Abu Dhabi license granting use _"solely for your internal research and evaluation purposes"_ with **no rights to modify or redistribute**.
- This conflicts with Lenses's open-redistribution standard (`PRODUCT.md`, `public/data/NOTICES.txt`).
- **Decision:** Do not ship or redistribute CamelTB data in Lenses unless written redistribution permission is obtained from NYU Abu Dhabi's Office of Industrial Liaison / CAMeL Lab (or an openly licensed treebank alternative is adopted).

---

## 2. Corpus Audit Summary

| Subcorpus  |                                                                                                Size | Fit with Lenses                                                                                                                                                                                  |
| ---------- | --------------------------------------------------------------------------------------------------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Quran**  |                                                                 17 surahs (1–3, 101–114; 572 ayahs) | **Skip.** Lenses already covers 100% of the Quran (114 surahs / 6,236 verses) with richer NoorBayan dependency + constituent trees, QAC 0.4 morphology, and Tafsir Center _iʿrāb_.               |
| **Hadith** | 134 _Ṣaḥīḥ al-Bukhārī_ hadiths (Books 1–3; 1,190 sents / 15,745 tokens; 100% vocalized in `# text`) | **High value** once paired with deterministic _isnād_ filtering and terminology mapping.                                                                                                         |
| **Odes**   |                        10 _Muʿallaqāt_ (784 lines / 10,170 tokens; 751/784 vocalized with _taṭwīl_) | **Strong grammar yield**, but lacks open line-aligned English/Indonesian JSON translations (F. E. Johnson 1893 is public-domain OCR for 7/10 poems in English only; no open Indonesian dataset). |

---

## 3. Reusable Technical Patterns Validated

If Lenses later adds an openly licensed Classical Arabic or Hadith treebank, the following deterministic (zero-LLM) patterns were proven end-to-end:

### A. Deterministic CATiB → Lenses/NoorBayan Terminology Mapping

- Mapping coarse CATiB tags (6 CPOS, 8 DEPREL) using head/dependent POS + closed-class Arabic particles achieved **93.8%** deterministic coverage on full Hadith (**92.7%** on _matn_, **88.0%** on Odes):
  - `SBJ` → `فاعل` (`Subj`), `نائب فاعل` (`Pass` under `VRB-PASS`), `اسم كان` (`subj <<kan>>`), `اسم إن` (`subj<<in>>`), `مبتدأ` (`subj`)
  - `OBJ` → `مجرور` (`gen` under preposition), `مفعول به` (`Obj` under verb), `معطوف` (`conj`, re-attached directly to the first conjunct to match NoorBayan's coordination topology), `منادى` (`voc`), `مستثنى` (`exc`), `مصدر مؤول` (`sub`)
  - `IDF` → `مضاف إليه` (`Poss`), `PRD` → `خبر` / `خبر إن` / `خبر كان`, `TMZ` → `تمييز` (`spec`), `PROP --- PROP` → `بدل` (`App`)
  - `MOD` particles → `متعلق` (`link`), `نفي` (`neg`), `شرط` (`cond`), `تحقيق` (`cert`), `استفهام` (`intg`), `صلة` (`sub` under relative pronouns); `PNX` & conjunctions → `NonRel` (eliminates noisy arrows).
  - Remaining genuinely ambiguous `MOD` edges (~6–12%) stay honestly labeled `تابع` (`mod`) and are excluded from quiz generation.
- `NoorBayanTree.tsx` + `noorBayan.ts` rendered mapped trees with zero layout-engine changes (only parameterizing the badge & `aria-label`).

### B. Deterministic _Isnād_ vs. _Matn_ Separation

- Leading transmission-chain sentences matching classical _isnād_ openers (`حدثنا`, `حدثني`, `أخبرنا`, `أخبرني`, `أنبأنا`, `تابعه`, `رواه`, `عن ...`) cleanly separated **340 _isnād_ sentences** from **850 _matn_ sentences** across all 134 Bukhārī hadiths (zero hadiths emptied).
- Omitting _isnād_ from trees, Examples Search, and quizzes (while optionally keeping it in a collapsed `<details>`) dramatically improves learner signal.

### C. Zero-LLM 4-Step Naḥw Quiz Verification

- Restricting targets to nominal words (`اسم`, `اسم علم`, `لفظ الجلالة`, `ضمير`, `اسم إشارة`, `اسم موصول`), aligning each token uniquely to its vocalized word in `# text =`, and cross-checking the vocalized ending against the role-implied grammatical case (`NOM`/`ACC`/`GEN`) produced:
  - **1,006** verified 4-step Hadith _matn_ questions (`Role` + `Governor` + `Case` + `Sign`)
  - **1,157** verified 4-step Odes questions
- **Important edge case:** Check dual/plural endings (`ِينَ`, `َيْنِ`, `ُونَ`, `َانِ`) **before** falling back to final vowels, and reject ambiguous unvocalized-yāʾ `-ينِ` forms (e.g., `السَّجْفينِ`) so duals are never misclassified as `kasra`.
- Hiding _tashkīl_ during the question and revealing vocalization on submission prevents learners from reading the case ending off the prompt.

### D. Deterministic Quran-Lexicon Word Lookup Fallback

- No open word-for-word Hadith gloss dataset (analogous to QAC 0.4) exists today.
- Matching non-clitic Hadith _matn_ tokens against Lenses's existing `public/data/quran/words.json` (normalized exact surface form, then lemma) yielded **74.3% coverage (5,462 / 7,347 tokens)**—unlocking vocalized lemmas, roots, English glosses, Quran Examples cross-links, and `<WordLexicon />` (Ibn Fāris, al-Rāghib, Lane's Lexicon) with zero external downloads.

### E. Translations Provenance Note

- For Bukhārī Books 1–3, `fawazahmed0/hadith-api` (`eng-bukhari` & `ind-bukhari`) aligned 1-to-1 by `(book, hadith)` (134/134 EN, 131/134 ID), though underlying translation copyrights are not explicitly CC-licensed.
- For any future public Hadith feature, **HadeethEnc.com API** (sister project to QuranEnc) explicitly permits offline redistribution with attribution as long as translations remain free and unmodified.
