#!/usr/bin/env python3
"""Build compact per-surah JSON for Lenses from openly licensed sources.

Downloads (cached in data/cache/):
  - Quranic Arabic Corpus morphology 0.4 (GPL, Kais Dukes)
  - NoorBayan treebank dump (Quranpedia), for each word's syntactic relations
  - Tanzil Uthmani text, CC BY-ND 3.0, as distributed with the corpus
  - Indonesian and English Al-Mukhtasar (QuranEnc indonesian_mokhtasar and english_mokhtasar)
  - Lemma glosses shipped with the corpus API
  - Corpus word-by-word English glosses, stored verbatim on each word
  - Tafsir Center linguistic database, CC BY 4.0 (word iʿrāb, ṣarf, gloss, verse iʿrāb)

Does not scrape corpus.quran.com or tafsir.app.
"""

from __future__ import annotations

import hashlib
import json
import re
import sqlite3
import sys
import unicodedata
from collections import defaultdict
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any

from pipeline import (
    CACHE,
    OUT,
    add_notice,
    drop_source,
    edit_manifest,
    fetch_cached,
    load_noorbayan,
    remove_notice,
    surah_path,
    upsert_source,
    word_relations,
    write_json,
)

MORPH_URL = "https://raw.githubusercontent.com/cltk/arabic_morphology_quranic-corpus/master/quranic-corpus-morphology-0.4.txt"
API = "https://raw.githubusercontent.com/kaisdukes/quranic-corpus-api/main/src/main/resources/data"
UTHMANI_URL = f"{API}/quran-uthmani.xml"
QURANENC_URL = "https://quranenc.com/api/v1/translation/sura/{key}/{sura}"
MOKHTASAR_VERSION = "V1.0.0"
MOKHTASAR_DATE = "23 January 2017"
LEMMAS_URL = f"{API}/lemmas.txt"
CHAPTERS_URL = f"{API}/chapters.json"
WORD_BY_WORD_URL = f"{API}/translation/word-by-word.txt"
DB_URL = "https://huggingface.co/datasets/tafsircenter/tafsir-mcp-data/resolve/main/quran.db"
DB_SHA256 = "10e61f615ab5e6a3440e8ecc8ba1dc2273d12cd9048752760fe53a44d191cc27"

BUCK = {
    "'": "\u0621",
    ">": "\u0623",
    "&": "\u0624",
    "<": "\u0625",
    "}": "\u0626",
    "A": "\u0627",
    "b": "\u0628",
    "p": "\u0629",
    "t": "\u062a",
    "v": "\u062b",
    "j": "\u062c",
    "H": "\u062d",
    "x": "\u062e",
    "d": "\u062f",
    "*": "\u0630",
    "r": "\u0631",
    "z": "\u0632",
    "s": "\u0633",
    "$": "\u0634",
    "S": "\u0635",
    "D": "\u0636",
    "T": "\u0637",
    "Z": "\u0638",
    "E": "\u0639",
    "g": "\u063a",
    "_": "\u0640",
    "f": "\u0641",
    "q": "\u0642",
    "k": "\u0643",
    "l": "\u0644",
    "m": "\u0645",
    "n": "\u0646",
    "h": "\u0647",
    "w": "\u0648",
    "Y": "\u0649",
    "y": "\u064a",
    "F": "\u064b",
    "N": "\u064c",
    "K": "\u064d",
    "a": "\u064e",
    "u": "\u064f",
    "i": "\u0650",
    "~": "\u0651",
    "o": "\u0652",
    "^": "\u0653",
    "#": "\u0654",
    "`": "\u0670",
    "{": "\u0671",
    ":": "\u06dc",
    "@": "\u06df",
    '"': "\u06e0",
    "[": "\u06e2",
    ";": "\u06e3",
    ",": "\u06e5",
    ".": "\u06e6",
    "!": "\u06e8",
    "-": "\u06ea",
    "+": "\u06eb",
    "%": "\u06ec",
    "]": "\u06ed",
    "|": "\u0622",
    "/": "",
}

PREFIX_LEMMA = {
    "w:CONJ+": "w",
    "w:REM+": "w",
    "w:CIRC+": "w",
    "w:SUP+": "w",
    "w:COM+": "w",
    "w:P+": "w",
    "f:CONJ+": "f",
    "f:REM+": "f",
    "f:RSLT+": "f",
    "f:CAUS+": "f",
    "f:SUP+": "f",
    "bi+": "b",
    "ka+": "k",
    "ta+": "t",
    "l:P+": "l",
    "sa+": "s",
    "ya+": "yaA",
    "ha+": "haA",
    "+n:EMPH": "n",
    "+VOC": "hum~a",
}

FORMS = {"I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"}
DIACRITICS = re.compile("[\u064b-\u0652\u0670\u0653-\u065f\u06d6-\u06ed\u0640]")
ALEF = str.maketrans(
    {
        "أ": "ا",
        "إ": "ا",
        "آ": "ا",
        "ٱ": "ا",
        "ى": "ي",
        "ة": "ه",
        "ؤ": "و",
        "ئ": "ي",
    }
)


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def buckwalter(text: str) -> str:
    return "".join(BUCK.get(ch, ch) for ch in text)


def lemma_arabic(key: str) -> str:
    core = key[:-1] if key and key[-1].isdigit() else key
    return buckwalter(core)


def is_base(ch: str) -> bool:
    if ch == "\u0640":
        return False
    return unicodedata.category(ch) not in ("Mn", "Me", "Cf")


def letter_groups(text: str) -> list[str]:
    groups: list[str] = []
    current = ""
    for ch in text:
        if is_base(ch):
            if current:
                groups.append(current)
            current = ch
        elif current:
            current += ch
        elif groups:
            groups[-1] += ch
        else:
            current = ch
    if current:
        groups.append(current)
    return groups


def slice_segments(word: str, decoded: list[str]) -> list[str] | None:
    whole = letter_groups(word)
    parts = [letter_groups(piece) for piece in decoded]
    if sum(len(p) for p in parts) != len(whole):
        return None
    out: list[str] = []
    index = 0
    for part in parts:
        take = len(part)
        out.append("".join(whole[index : index + take]))
        index += take
    return out


def norm_ar(text: str) -> str:
    return DIACRITICS.sub("", text).translate(ALEF)


def parse_pgn(token: str, feat: dict) -> None:
    i = 0
    if i < len(token) and token[i] in "123":
        feat["per"] = int(token[i])
        i += 1
    if i < len(token) and token[i] in "MF":
        feat["gen"] = token[i]
        i += 1
    if i < len(token) and token[i] in "SDP":
        feat["num"] = token[i]
        i += 1
    if i != len(token):
        raise ValueError(f"bad person/gender/number tag {token}")


def parse_segment(tag: str, features: str, form: str) -> dict:
    parts = features.split("|")
    kind_name = parts[0]
    kind = {"PREFIX": "p", "STEM": "m", "SUFFIX": "s"}.get(kind_name)
    if kind is None:
        raise ValueError(f"unknown segment kind {kind_name}")
    pos = tag
    feat: dict = {}
    lemma = None
    root = None
    marker = None
    i = 1
    while i < len(parts):
        token = parts[i]
        if token.startswith("POS:"):
            pos = token[4:]
        elif token.startswith("LEM:"):
            lemma = token[4:]
        elif token.startswith("ROOT:"):
            root = token[5:]
        elif token.startswith("PRON:"):
            parse_pgn(token[5:], feat)
        elif token.startswith("SP:"):
            feat["sp"] = token[3:]
        elif token.startswith("MOOD:"):
            feat["mood"] = token[5:]
        elif token in ("NOM", "GEN", "ACC"):
            feat["case"] = token
        elif token == "ACT" and i + 1 < len(parts) and parts[i + 1] == "PCPL":
            feat["deriv"] = "ACT-PCPL"
            i += 1
        elif token == "PASS" and i + 1 < len(parts) and parts[i + 1] == "PCPL":
            feat["deriv"] = "PASS-PCPL"
            i += 1
        elif token == "ACT":
            feat["voice"] = "ACT"
        elif token == "PASS":
            feat["voice"] = "PASS"
        elif token == "VN":
            feat["deriv"] = "VN"
        elif token in ("PERF", "IMPF", "IMPV"):
            feat["asp"] = token
        elif token.startswith("(") and token.endswith(")") and token[1:-1] in FORMS:
            feat["form"] = token[1:-1]
        elif token in ("DEF", "INDEF"):
            feat["state"] = token
        elif re.fullmatch(r"[123]?[MF]?[SDP]?", token):
            parse_pgn(token, feat)
        elif token.endswith("+") or token.startswith("+"):
            marker = token
        else:
            raise ValueError(f"unparsed feature {token} in {features}")
        i += 1
    if lemma is None and marker in PREFIX_LEMMA:
        lemma = PREFIX_LEMMA[marker]
    seg: dict[str, Any] = {"k": kind, "p": pos, "bw": form}
    if lemma:
        seg["l"] = lemma
        seg["la"] = lemma_arabic(lemma)
    if root:
        seg["r"] = root
        seg["ra"] = buckwalter(root)
    if feat:
        seg["f"] = feat
    return seg


def tokenize(sura: int, verse: int, text: str) -> list[str]:
    parts = text.split(" ")
    # Corpus tokenization keeps إل ياسين as one word (Quran 37:130).
    if sura == 37 and verse == 130 and len(parts) == 4:
        parts = parts[:2] + [" ".join(parts[2:])]
    return parts


def load_morphology(path: Path) -> tuple[str, dict]:
    header: list[str] = []
    words: dict[tuple[int, int, int], list[dict]] = defaultdict(list)
    with path.open(encoding="utf-8") as handle:
        for line in handle:
            if not line.startswith("("):
                if line.startswith("#") or line.startswith("\n") or "====" in line:
                    header.append(line)
                continue
            loc, form, tag, features = line.rstrip("\n").split("\t")
            match = re.match(r"\((\d+):(\d+):(\d+):(\d+)\)", loc)
            if not match:
                raise ValueError(loc)
            sura, verse, word, _seg = (int(match.group(i)) for i in range(1, 5))
            words[(sura, verse, word)].append(parse_segment(tag, features, form))
    return "".join(header), words


def load_uthmani(path: Path) -> tuple[str, list[dict]]:
    xml = path.read_text(encoding="utf-8")
    header = xml.split("<quran>", 1)[0]
    surahs = []
    for sura_match in re.finditer(r'<sura index="(\d+)" name="([^"]+)">(.*?)</sura>', xml, re.S):
        sura = int(sura_match.group(1))
        verses = []
        for aya in re.finditer(r'<aya index="(\d+)" text="([^"]*)"', sura_match.group(3)):
            verses.append(
                {
                    "v": int(aya.group(1)),
                    "ar": aya.group(2),
                    "tokens": tokenize(sura, int(aya.group(1)), aya.group(2)),
                }
            )
        surahs.append({"n": sura, "name": sura_match.group(2), "verses": verses})
    return header, surahs


def load_quranenc(
    key: str,
    cache_name: str,
    text_key: str,
    note_key: str,
    expected: dict[int, int],
) -> dict[tuple[int, int], dict[str, str]]:
    """Verse paragraphs from QuranEnc, stored verbatim. Missing or extra ayahs fail the build."""
    folder = CACHE / cache_name
    folder.mkdir(parents=True, exist_ok=True)
    found: dict[tuple[int, int], dict[str, str]] = {}
    for sura, count in expected.items():
        dest = folder / f"{sura:03d}.json"
        fetch_cached(QURANENC_URL.format(key=key, sura=sura), dest)
        payload = json.loads(dest.read_text(encoding="utf-8"))
        rows = payload.get("result")
        if not isinstance(rows, list):
            raise SystemExit(f"{key} surah {sura} has no result list")
        ayas: dict[int, dict] = {}
        for row in rows:
            aya = int(row["aya"])
            if aya in ayas:
                raise SystemExit(f"duplicate {key} {sura}:{aya}")
            text = row.get("translation")
            if not isinstance(text, str) or not text.strip():
                raise SystemExit(f"empty {key} {sura}:{aya}")
            entry = {text_key: text}
            notes = row.get("footnotes")
            if isinstance(notes, str) and notes.strip():
                entry[note_key] = notes
            elif notes not in (None, ""):
                raise SystemExit(f"unexpected {key} footnotes at {sura}:{aya}")
            ayas[aya] = entry
        if set(ayas) != set(range(1, count + 1)):
            raise SystemExit(f"{key} surah {sura} covers {sorted(ayas)} not 1..{count}")
        for aya, entry in ayas.items():
            found[(sura, aya)] = entry
    if len(found) != 6236:
        raise SystemExit(f"expected 6236 {key} verses, got {len(found)}")
    return found


def load_lemmas(path: Path) -> dict[str, str]:
    glosses = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        parts = line.split("\t")
        glosses[parts[0]] = parts[1]
    return glosses


def load_word_by_word(path: Path, expected: int) -> list[str]:
    """One English gloss per corpus word, in corpus order, kept byte-for-byte."""
    glosses = path.read_text(encoding="utf-8").split("\n")
    if glosses and glosses[-1] == "":
        glosses.pop()
    if len(glosses) != expected:
        raise SystemExit(f"word-by-word has {len(glosses)} lines, corpus has {expected} words")
    return glosses


def word_stats(
    rows: list[list[Any]], roots: list[dict[str, str]], lemmas: list[dict[str, str]]
) -> dict[str, dict[str, list[int]]]:
    """Per root and per lemma: [occurrences, distinct verses, distinct surahs].

    Counts the same rows the example search filters, so a count shown in the
    word sheet equals the hits of a search on that root or lemma.
    """
    out: dict[str, dict[str, list[int]]] = {}
    for kind, column, lexemes in (("roots", 4, roots), ("lemmas", 5, lemmas)):
        hits: dict[str, int] = defaultdict(int)
        verses: dict[str, set[tuple[int, int]]] = defaultdict(set)
        surahs: dict[str, set[int]] = defaultdict(set)
        for row in rows:
            key = lexemes[row[column]]["b"]
            hits[key] += 1
            verses[key].add((row[0], row[1]))
            surahs[key].add(row[0])
        out[kind] = {key: [hits[key], len(verses[key]), len(surahs[key])] for key in hits if key}
    return out


def load_center(path: Path) -> dict:
    digest = sha256(path)
    if digest != DB_SHA256:
        raise SystemExit(f"quran.db sha256 mismatch: {digest}")
    con = sqlite3.connect(path)
    irab = {
        (s, a, w): text
        for s, a, w, text in con.execute(
            "SELECT surahNo, ayahNo, wordNo, irabMushakkal FROM word_content_irab"
        )
    }
    sarf = {
        (s, a, w): text
        for s, a, w, text in con.execute(
            "SELECT surahNo, ayahNo, wordNo, sarf FROM word_content_sarf"
        )
    }
    meaning = {
        (s, a, w): text
        for s, a, w, text in con.execute(
            "SELECT surahNo, ayahNo, wordNo, meaning FROM word_content_meaning"
        )
    }
    rasm: dict[tuple[int, int], list[str]] = defaultdict(list)
    for s, a, _w, text in con.execute(
        "SELECT surahNo, ayahNo, wordNo, word FROM word_content_rasm ORDER BY surahNo, ayahNo, wordNo"
    ):
        rasm[(s, a)].append(text)
    verse_irab = {
        (s, a): text
        for s, a, text in con.execute("SELECT surahNo, ayahNo, irabAyah1 FROM ayah_content_irab")
    }
    con.close()
    return {"irab": irab, "sarf": sarf, "meaning": meaning, "rasm": rasm, "verse": verse_irab}


def align_center(corpus: list[str], center: list[str]) -> list[int | None]:
    a = [norm_ar(w) for w in corpus]
    b = [norm_ar(w) for w in center]
    if len(a) == len(b) and sum(x == y for x, y in zip(a, b, strict=False)) >= max(
        1, int(0.6 * len(a))
    ):
        return list(range(len(a)))
    mapping: list[int | None] = [None] * len(a)
    matcher = SequenceMatcher(a=a, b=b, autojunk=False)
    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal" or (tag == "replace" and (i2 - i1) == (j2 - j1)):
            for offset in range(i2 - i1):
                mapping[i1 + offset] = j1 + offset
    return mapping


def compact_segment(seg: dict, arabic: str, glosses: dict[str, str]) -> dict:
    out = {"k": seg["k"], "a": arabic, "p": seg["p"]}
    if "l" in seg:
        out["l"] = seg["l"]
        out["la"] = seg["la"]
        gloss = glosses.get(seg["l"])
        if gloss:
            out["g"] = gloss
    if "r" in seg:
        out["r"] = seg["r"]
        out["ra"] = seg["ra"]
    if "f" in seg:
        out["f"] = seg["f"]
    return out


def primary_stem(segments: list[dict]) -> dict | None:
    stems = [seg for seg in segments if seg["k"] == "m"]
    for seg in stems:
        if "r" in seg:
            return seg
    return stems[0] if stems else None


def feat_string(seg: dict | None) -> str:
    if not seg or "f" not in seg:
        return ""
    order = ["form", "asp", "voice", "mood", "per", "gen", "num", "case", "state", "deriv", "sp"]
    return " ".join(f"{key}={seg['f'][key]}" for key in order if key in seg["f"])


def load_surah_meta(db: Path) -> dict[int, dict[str, Any]]:
    """Surah goal (maqṣad), revelation order, and class from the Tafsir Center database."""
    con = sqlite3.connect(db)
    try:
        rows = con.execute(
            """
            SELECT sc.surahNo, sc.surahGoals, ss.revelationSeq, ss.surahClass
            FROM surah_content sc
            JOIN surah_stats ss ON sc.surahNo = ss.surahNo
            ORDER BY sc.surahNo
            """
        ).fetchall()
    finally:
        con.close()
    meta: dict[int, dict[str, Any]] = {}
    for sura, goal, rev_seq, s_class in rows:
        entry: dict[str, Any] = {}
        if goal and goal.strip():
            entry["goal"] = goal.strip()
        if rev_seq:
            entry["revSeq"] = rev_seq
        if s_class and s_class.strip():
            entry["surahClass"] = s_class.strip()
        meta[sura] = entry
    return meta


# Layers removed from the app (balāghah studio and reader layer, munāsabāt and
# surah structure). Merging keeps whatever earlier builds wrote, so their
# manifest entries and notices are dropped explicitly.
RETIRED_SOURCES = (
    "rhetoric-tashbih",
    "rhetoric-hadhf",
    "classical-balagha",
    "maraya-ring-composition",
    "suyuti-tanasuq-al-durar",
)
RETIRED_STATS = ("structureSurahs", "structureBlocks", "munasabatTransitions")
RETIRED_UNIT_FIELDS = ("structure",)
RETIRED_NOTICES = (
    "Quranic Similes Dataset (Tashbīh & Tamthīl)",
    "Elliptical Eloquence Dataset (Ḥadhf & Iʿjāz)",
    "Classical Quranic Balāghah Masterpieces",
    "Maraya Ring Composition Corpus",
    "Tanāsuq al-Durar fī Tanāsub al-Suwar (Asrār Tartīb al-Qurʾān)",
)


def retire_layers(manifest: dict[str, Any]) -> None:
    """Drop the manifest entries of removed layers."""
    for source_id in RETIRED_SOURCES:
        drop_source(manifest, source_id)
    stats = manifest.get("stats", {})
    for key in RETIRED_STATS:
        stats.pop(key, None)
    for unit in manifest.get("units", []):
        for field in RETIRED_UNIT_FIELDS:
            unit.pop(field, None)


def retire_notices() -> None:
    """Drop the NOTICES.txt sections of removed layers."""
    for title in RETIRED_NOTICES:
        remove_notice(title)


def merge_units(manifest: dict[str, Any], units: list[dict[str, Any]]) -> None:
    """Refresh this script's unit fields, keeping fields other scripts attached."""
    existing = {u["n"]: u for u in manifest.get("units", [])}
    manifest["units"] = [{**existing.get(u["n"], {}), **u} for u in units]


def build_sources() -> list[dict[str, Any]]:
    """Manifest sources this script owns; other scripts add their own."""
    return [
        {
            "id": "qac-morphology",
            "title": "Quranic Arabic Corpus morphology 0.4",
            "kind": "morphology",
            "attribution": "Kais Dukes and the Quranic Arabic Corpus",
            "description": "Morphological segments, roots, lemmas, and grammatical features for all words.",
            "license": "GPL, with permission to use the annotation in an application if the corpus is credited",
            "url": "https://corpus.quran.com/download/",
        },
        {
            "id": "qac-word-by-word",
            "title": "Quranic Arabic Corpus word-by-word English",
            "kind": "word-translation",
            "attribution": (
                "Kais Dukes and the Quranic Arabic Corpus, from work compiled by "
                "Shehnaz Shaikh and Kausar Khatri"
            ),
            "description": "An English gloss for each word of the Qur'an, shown verbatim in the word sheet.",
            "license": "GPL, with the corpus terms of use: verbatim copies, and the corpus is credited",
            "url": "https://corpus.quran.com/wordbyword.jsp",
        },
        {
            "id": "noorbayan-syntax",
            "title": "The Quranic Treebank (NoorBayan)",
            "kind": "syntax",
            "attribution": (
                "NoorBayan, building on the Quranic Arabic Corpus of Dr. Kais Dukes "
                "(may Allah have mercy on him), verified by Quranpedia"
            ),
            "description": "Full-Quran dependency and constituency treebank covering all 6,236 verses across 114 surahs, powering syntax graphs, relation search, and the iʿrāb quiz.",
            "license": "MIT",
            "url": "https://github.com/NoorBayan/Quranic",
        },
        {
            "id": "tanzil",
            "title": "Tanzil Uthmani Quran text",
            "kind": "text",
            "attribution": "Tanzil Project",
            "description": "Arabic text from Tanzil, CC BY-ND 3.0, unchanged.",
            "license": "CC BY-ND 3.0.",
            "url": "https://tanzil.net/",
        },
        {
            "id": "english-mokhtasar",
            "title": "Al-Mukhtasar in Interpreting the Noble Quran (English)",
            "kind": "tafsir",
            "attribution": "Tafsir Center for Quranic Studies, English text via QuranEnc.com",
            "description": "English translation and commentary of Al-Mukhtasar via QuranEnc.com.",
            "license": "QuranEnc republication terms: verbatim text, and credit the publisher and QuranEnc.com.",
            "url": "https://quranenc.com/api/v1/translation/sura/english_mokhtasar/1",
        },
        {
            "id": "tafsir-center",
            "title": "Tafsir Center linguistic analysis",
            "kind": "classical-irab",
            "attribution": "Tafsir Center for Quranic Studies",
            "description": "Word-level classical iʿrāb, morphological description (ṣarf), concise word meanings, verse-level sentence syntax, and surah maqāṣid & classification from the Tafsir Center database.",
            "license": "CC BY 4.0",
            "url": "https://tafsir.net/",
        },
        {
            "id": "indonesian-mokhtasar",
            "title": "Al-Mukhtasar in Interpreting the Noble Quran (Indonesian)",
            "kind": "tafsir",
            "attribution": "Tafsir Center for Quranic Studies, Indonesian text via QuranEnc.com",
            "description": f"Indonesian translation and commentary of Al-Mukhtasar via QuranEnc.com, edition {MOKHTASAR_VERSION} ({MOKHTASAR_DATE}).",
            "license": f"QuranEnc republication terms: verbatim text, credit the publisher and QuranEnc.com, and name edition {MOKHTASAR_VERSION} ({MOKHTASAR_DATE}).",
            "url": "https://quranenc.com/en/browse/indonesian_mokhtasar",
        },
        {
            "id": "arabic-mokhtasar",
            "title": "Al-Mukhtasar in Interpreting the Noble Quran (Arabic)",
            "kind": "tafsir",
            "attribution": "Tafsir Center for Quranic Studies, Arabic text via QuranEnc.com",
            "description": "Arabic commentary text of Al-Mukhtasar via QuranEnc.com.",
            "license": "QuranEnc republication terms: verbatim text, and credit the publisher and QuranEnc.com. The edition key is arabic_mokhtasar.",
            "url": "https://quranenc.com/api/v1/translation/sura/arabic_mokhtasar/1",
        },
        {
            "id": "saheeh-international",
            "title": "Saheeh International English Translation",
            "kind": "translation",
            "attribution": "Saheeh International (Emily Assami, Mary Kennedy, Amatullah Bantley), via QuranEnc.com (english_saheeh)",
            "description": "Literal and syntax-aligned English translation of the Quran, shown in the reader's meaning layer beside the Arabic text.",
            "license": "Public domain / Open educational distribution with attribution to Saheeh International.",
            "url": "https://quranenc.com/en/browse/english_saheeh",
        },
        {
            "id": "indonesian-sabiq",
            "title": "Indonesian translation of the Qur'an (PT. Sabiq)",
            "kind": "translation",
            "attribution": "PT. Sabiq (supervised by the Rowwad Translation Center), via QuranEnc.com (indonesian_sabiq)",
            "description": "A concise, plain Indonesian translation of the meanings of the Qur'an, revised periodically.",
            "license": "QuranEnc republication terms: verbatim text with attribution.",
            "url": "https://quranenc.com/en/browse/indonesian_sabiq",
        },
    ]


NOTICE_SECTIONS: list[list[str]] = [
    [
        "Quranic Arabic Corpus word-by-word English",
        "Source: Quranic Arabic Corpus (Kais Dukes), https://corpus.quran.com/wordbyword.jsp",
        f"File: {WORD_BY_WORD_URL}",
        "Derived from work compiled by Shehnaz Shaikh and Kausar Khatri, revised",
        "by the corpus against standard English translations.",
        "License: GNU General Public License, with the corpus terms of use.",
        "Each gloss is stored verbatim on its word; none is edited, added, or trimmed.",
    ],
    [
        "English Al-Mukhtasar",
        "Title: Al-Mukhtasar in Interpreting the Noble Quran",
        "Publisher: Tafsir Center for Quranic Studies",
        "Source: QuranEnc.com, key english_mokhtasar",
        "https://quranenc.com/api/v1/translation/sura/english_mokhtasar/{sura}",
        "QuranEnc’s public edition list does not publish a separate version",
        "number for this key. The text is the edition that endpoint returns,",
        "stored verbatim. Republication follows the QuranEnc terms listed",
        "with the Indonesian Al-Mukhtasar below.",
    ],
    [
        "Tafsir Center linguistic database (quran.db)",
        "Copyright: Tafsir Center for Quranic Studies (مركز تفسير للدراسات القرآنية)",
        "License: Creative Commons Attribution 4.0 International (CC BY 4.0)",
        "https://creativecommons.org/licenses/by/4.0/",
        "Credit: Tafsir Center for Quranic Studies (https://tafsir.net)",
        "This app uses word-level iʿrāb (irabMushakkal), ṣarf, word meanings,",
        "verse-level iʿrāb (irabAyah1), and surah maqāṣid & classification.",
        "It does not redistribute the tafsir book texts stored in the same database.",
        "Dataset: https://huggingface.co/datasets/tafsircenter/tafsir-mcp-data",
    ],
    [
        "Indonesian Al-Mukhtasar",
        "Title: Al-Mukhtasar in Interpreting the Noble Quran",
        "Publisher: Tafsir Center for Quranic Studies",
        f"Edition: {MOKHTASAR_VERSION} ({MOKHTASAR_DATE})",
        "Source: QuranEnc.com, key indonesian_mokhtasar",
        "https://quranenc.com/en/browse/indonesian_mokhtasar",
        "Republication terms from QuranEnc:",
        "1. No modification, addition, or deletion of the content.",
        "2. Clearly refer to the publisher and the source (QuranEnc.com).",
        "3. Mention the version number when re-publishing.",
        "4. Keep the transcript information inside the document.",
        "5. Notify QuranEnc.com of any note on the translation.",
        "6. Update the translation to the latest version issued by QuranEnc.com.",
        "7. Do not include inappropriate advertisements when displaying it.",
        "This app stores each verse paragraph verbatim and does not add to or trim the text.",
    ],
    [
        "Arabic Al-Mukhtasar",
        "Title: Al-Mukhtasar in Interpreting the Noble Quran",
        "Publisher: Tafsir Center for Quranic Studies",
        "Source: QuranEnc.com, key arabic_mokhtasar",
        "https://quranenc.com/api/v1/translation/sura/arabic_mokhtasar/{sura}",
        "License: QuranEnc republication terms: retain verbatim text and attribution.",
    ],
    [
        "Saheeh International English Translation",
        "Title: The Qur'an: English Meanings",
        "Translators: Saheeh International (Emily Assami, Mary Kennedy, Amatullah Bantley)",
        "Source: QuranEnc.com, key english_saheeh",
        "https://quranenc.com/en/browse/english_saheeh",
        "License / Terms: Verbatim text retained with clear attribution to Saheeh International.",
        "Used in Lenses as the literal syntax-aligned translation in the reader's meaning layer.",
    ],
    [
        "Terjemahan Al-Qur'an Bahasa Indonesia (PT. Sabiq)",
        "Title: Terjemahan Al-Qur'an Al-Karim Bahasa Indonesia",
        "Publisher: PT. Sabiq (di bawah pengawasan Pusat Penerjemahan Rowwad)",
        "Source: QuranEnc.com, key indonesian_sabiq",
        "https://quranenc.com/en/browse/indonesian_sabiq",
        "License / Terms: Verbatim text retained with clear attribution to PT. Sabiq dan Rowwad Translation Center.",
    ],
]


def write_notices(morph_header: str, uthmani_header: str) -> None:
    # Older builds wrote both verbatim blocks untitled (the morphology header at the top, the
    # Uthmani XML header as the first section) and a corpus graphs notice.
    remove_notice("# PLEASE DO NOT REMOVE OR CHANGE THIS COPYRIGHT BLOCK")
    remove_notice('<?xml version="1.0" encoding="utf-8" ?>')
    remove_notice("Syntactic dependency graphs")
    add_notice("Quranic Arabic Corpus morphology 0.4 (verbatim notice)", morph_header)
    add_notice("Tanzil Uthmani Quran text (verbatim notice)", uthmani_header)
    retire_notices()
    for title, *body in NOTICE_SECTIONS:
        add_notice(title, "\n".join(body))
    add_notice(
        "The Quranic Treebank (NoorBayan)",
        "\n".join(
            [
                "Project: The Quranic Treebank",
                "Authors: NoorBayan, building on the Quranic Arabic Corpus of Dr. Kais Dukes (may Allah have mercy on him)",
                "URL: https://github.com/NoorBayan/Quranic",
                "Verification & Clean Export: Quranpedia.net (https://quranpedia.net/dumps/syntax.json.gz)",
                "License: MIT License",
                "Used in Lenses for full-Quran dependency tree graphs, constituent phrase analysis, word relations in search, and the iʿrāb quiz.",
            ]
        ),
    )


def main() -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    files = {
        "morph": CACHE / "quranic-corpus-morphology-0.4.txt",
        "uthmani": CACHE / "quran-uthmani.xml",
        "lemmas": CACHE / "lemmas.txt",
        "chapters": CACHE / "chapters.json",
        "db": CACHE / "quran.db",
        "wbw": CACHE / "qac-word-by-word.txt",
    }
    fetch_cached(MORPH_URL, files["morph"])
    fetch_cached(UTHMANI_URL, files["uthmani"])
    fetch_cached(LEMMAS_URL, files["lemmas"])
    fetch_cached(CHAPTERS_URL, files["chapters"])
    fetch_cached(DB_URL, files["db"])
    fetch_cached(WORD_BY_WORD_URL, files["wbw"])

    morph_header, morphology = load_morphology(files["morph"])
    uthmani_header, surahs = load_uthmani(files["uthmani"])
    glosses = load_lemmas(files["lemmas"])
    word_glosses = load_word_by_word(files["wbw"], len(morphology))
    chapters = {item["chapterNumber"]: item for item in json.loads(files["chapters"].read_text())}
    center = load_center(files["db"])
    expected = {surah["n"]: len(surah["verses"]) for surah in surahs}
    english = load_quranenc("english_mokhtasar", "english_mokhtasar", "en", "ef", expected)
    indonesian = load_quranenc("indonesian_mokhtasar", "mokhtasar", "mk", "mf", expected)
    arabic_mokhtasar = load_quranenc("arabic_mokhtasar", "arabic_mokhtasar", "ma", "af", expected)
    surah_meta = load_surah_meta(files["db"])
    treebank = load_noorbayan()
    relations = word_relations(treebank)
    treebank_verses = {
        (row["surah"], row["ayah"]): len(row.get("syntax", {}).get("sentences", []))
        for row in treebank
    }

    slice_fail = 0
    slice_ok = 0
    align_miss = 0
    units = []
    verse_rows = []
    # Indonesian Al-Mukhtasar per verse, for search in ID mode; same order as verse_rows.
    verse_id_rows = []
    root_ids: dict[str, int] = {}
    lemma_ids: dict[str, int] = {}
    word_rows = []
    syntax_verse_count = 0
    coverage: dict[int, int] = defaultdict(int)

    for surah in surahs:
        sura = surah["n"]
        built_verses = []
        for verse in surah["verses"]:
            number = verse["v"]
            tokens = verse["tokens"]
            morph_count = max(
                (w for (s, v, w) in morphology if s == sura and v == number), default=0
            )
            if morph_count != len(tokens):
                raise SystemExit(
                    f"token mismatch {sura}:{number}: text {len(tokens)} morph {morph_count}"
                )
            center_words = center["rasm"].get((sura, number), [])
            mapping = align_center(tokens, center_words)
            if any(item is None for item in mapping):
                align_miss += 1
            words_out = []
            for index, arabic in enumerate(tokens, start=1):
                segments = morphology[(sura, number, index)]
                decoded = [buckwalter(seg["bw"]) for seg in segments]
                sliced = slice_segments(arabic, decoded)
                if sliced is None:
                    slice_fail += 1
                    sliced = decoded
                else:
                    slice_ok += 1
                compact = [
                    compact_segment(seg, piece, glosses)
                    for seg, piece in zip(segments, sliced, strict=False)
                ]
                word = {"n": index, "a": arabic, "s": compact, "e": word_glosses[len(word_rows)]}
                center_index = mapping[index - 1]
                if center_index is not None:
                    key = (sura, number, center_index + 1)
                    if key in center["irab"] and center["irab"][key]:
                        word["i"] = center["irab"][key]
                    if key in center["sarf"] and center["sarf"][key]:
                        word["sf"] = center["sarf"][key]
                    if key in center["meaning"] and center["meaning"][key]:
                        word["m"] = center["meaning"][key]
                words_out.append(word)

                stem = primary_stem(compact)
                root_key = stem.get("r", "") if stem else ""
                lemma_key = stem.get("l", "") if stem else ""
                if root_key not in root_ids:
                    root_ids[root_key] = len(root_ids)
                if lemma_key not in lemma_ids:
                    lemma_ids[lemma_key] = len(lemma_ids)
                poses = []
                for seg in compact:
                    if seg["p"] not in poses:
                        poses.append(seg["p"])
                rels = relations.get((sura, number, index), [])
                word_rows.append(
                    [
                        sura,
                        number,
                        index,
                        arabic,
                        root_ids[root_key],
                        lemma_ids[lemma_key],
                        stem["p"] if stem else (compact[0]["p"] if compact else ""),
                        ",".join(poses),
                        feat_string(stem),
                        ",".join(rels),
                    ]
                )

            if treebank_verses.get((sura, number)):
                syntax_verse_count += 1
                coverage[sura] += 1
            built = {
                "v": number,
                "ar": verse["ar"],
                "en": english[(sura, number)]["en"],
                "w": words_out,
            }
            if "ef" in english[(sura, number)]:
                built["ef"] = english[(sura, number)]["ef"]
            verse_irab = center["verse"].get((sura, number))
            if verse_irab:
                built["ir"] = verse_irab
            note = indonesian[(sura, number)]
            built["mk"] = note["mk"]
            if "mf" in note:
                built["mf"] = note["mf"]
            ar_note = arabic_mokhtasar[(sura, number)]
            built["ma"] = ar_note["ma"]
            if "af" in ar_note:
                built["af"] = ar_note["af"]
            built_verses.append(built)
            verse_rows.append([sura, number, norm_ar(verse["ar"]), built["en"]])
            verse_id_rows.append([sura, number, built["mk"]])

        meta = chapters[sura]
        unit = {
            "n": sura,
            "name": surah["name"],
            "phonetic": meta["phonetic"],
            "title": meta.get("translation") or meta["phonetic"],
            "rev": meta["city"],
            "verses": len(built_verses),
            "syntax": coverage[sura],
            **surah_meta.get(sura, {}),
        }
        units.append(unit)
        payload = {
            "n": sura,
            "name": surah["name"],
            "phonetic": meta["phonetic"],
            "title": meta.get("translation") or meta["phonetic"],
            "rev": meta["city"],
            "verses": built_verses,
            **surah_meta.get(sura, {}),
        }
        dest = surah_path("surah", sura)
        write_json(dest, payload)
        if dest.stat().st_size > 12 * 1024 * 1024:
            raise SystemExit(f"{dest.name} exceeds the 12 MB precache limit")
        print(
            f"surah {sura:03d} {dest.stat().st_size / 1e6:.2f} MB syntax {coverage[sura]}/{len(built_verses)}"
        )

    roots: list[Any] = [None] * len(root_ids)
    for key, index in root_ids.items():
        roots[index] = {"b": key, "a": buckwalter(key) if key else ""}
    lemmas: list[Any] = [None] * len(lemma_ids)
    for key, index in lemma_ids.items():
        lemmas[index] = {
            "b": key,
            "a": lemma_arabic(key) if key else "",
            "g": glosses.get(key, ""),
        }
    write_json(OUT / "words.json", {"roots": roots, "lemmas": lemmas, "rows": word_rows})
    write_json(OUT / "wordStats.json", word_stats(word_rows, roots, lemmas))
    write_json(OUT / "verses.json", verse_rows)
    write_json(OUT / "versesId.json", verse_id_rows)
    partial = [u for u in units if 0 < u["syntax"] < u["verses"]]
    missing = [u["n"] for u in units if u["syntax"] == 0]
    sentence_total = sum(treebank_verses.values())

    def edit(manifest: dict[str, Any]) -> None:
        manifest.update({"id": "quran", "title": "The Quran", "language": "ar"})
        merge_units(manifest, units)
        manifest.setdefault("stats", {}).update(
            {
                "verses": 6236,
                "words": len(word_rows),
                "syntaxVerses": syntax_verse_count,
                "syntaxGraphs": sentence_total,
                "partialChapters": [
                    {"n": u["n"], "syntax": u["syntax"], "verses": u["verses"]} for u in partial
                ],
                "chaptersWithoutSyntax": missing,
            }
        )
        drop_source(manifest, "qac-syntax")
        retire_layers(manifest)
        for source in build_sources():
            upsert_source(manifest, source)

    edit_manifest(edit)
    write_notices(morph_header, uthmani_header)
    verify(OUT)
    print(f"slice ok {slice_ok} fail {slice_fail} align-miss verses {align_miss}")
    print(f"syntax verses {syntax_verse_count} sentences {sentence_total} words {len(word_rows)}")
    print("partial", [(u["n"], u["syntax"], u["verses"]) for u in partial])
    print("no syntax", missing)


def verify(out: Path) -> None:
    surah = json.loads((out / "surah" / "002.json").read_text(encoding="utf-8"))
    verse = next(item for item in surah["verses"] if item["v"] == 31)
    words = verse["w"]
    if len(words) != 15:
        raise SystemExit(f"2:31 word count {len(words)}")
    first = words[0]
    if [seg["p"] for seg in first["s"]] != ["REM", "V"]:
        raise SystemExit(f"2:31:1 pos {[seg['p'] for seg in first['s']]}")
    stem = first["s"][1]
    if stem["r"] != "Elm" or stem["f"].get("form") != "II" or stem["f"].get("asp") != "PERF":
        raise SystemExit(f"2:31:1 stem {stem}")
    if stem["f"].get("per") != 3 or stem["f"].get("gen") != "M" or stem["f"].get("num") != "S":
        raise SystemExit(f"2:31:1 agreement {stem['f']}")
    if "".join(seg["a"] for seg in first["s"]) != first["a"]:
        raise SystemExit(f"2:31:1 slices {first['s']} vs {first['a']}")
    adam = words[1]
    if adam["s"][0]["p"] != "PN" or adam["s"][0]["f"].get("case") != "ACC":
        raise SystemExit(f"2:31:2 {adam['s'][0]}")
    inform = words[9]
    stem = next(seg for seg in inform["s"] if seg["k"] == "m")
    if stem["f"].get("form") != "IV" or stem["f"].get("asp") != "IMPV":
        raise SystemExit(f"2:31:10 {stem}")
    if not any(seg["p"] == "PRON" for seg in inform["s"]):
        raise SystemExit("2:31:10 missing pronoun suffix")
    if "g" in verse:
        raise SystemExit("2:31 still carries corpus graphs (g)")
    if not surah.get("goal") or not surah.get("revSeq"):
        raise SystemExit("002 missing surah goal / revelation order")
    rows = json.loads((out / "words.json").read_text(encoding="utf-8"))["rows"]
    adam_row = next(r for r in rows if r[:3] == [2, 31, 2])
    if "obj" not in adam_row[9].split(","):
        raise SystemExit(f"2:31:2 relations {adam_row[9]!r}")
    if not verse["en"].startswith("31. To reveal the position of Adam"):
        raise SystemExit(verse["en"][:120])
    if not verse.get("ma"):
        raise SystemExit("2:31 missing Arabic Mukhtasar (ma)")
    if not verse.get("mk"):
        raise SystemExit("2:31 missing mukhtasar")
    fatiha = json.loads((out / "surah" / "001.json").read_text(encoding="utf-8"))
    opening = fatiha["verses"][0].get("mk", "")
    if not opening.startswith("Aku mulai membaca"):
        raise SystemExit(f"1:1 mukhtasar {opening[:80]}")
    english_opening = fatiha["verses"][0].get("en", "")
    if not english_opening.startswith("1. I begin by calling on Allah"):
        raise SystemExit(f"1:1 english mukhtasar {english_opening[:80]}")
    if not verse.get("ir") or not words[0].get("i"):
        raise SystemExit("2:31 missing classical i'rab")
    print("verified 2:31")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"build failed: {exc}", file=sys.stderr)
        raise
