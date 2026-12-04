#!/usr/bin/env python3
"""Compile Burhan (Amthal + Majaz) and QuranMetaphor datasets into Lenses layers.

Downloads (cached in data/cache/burhan/):
  - Burhan corpus (MIT, NoorBayan):
    similes_data.json, metaphors_data.json, instances.csv, relations.csv
  - QuranMetaphor (MIT, NoorBayan):
    QuranicMetaphor.csv

Compiles:
  - public/data/quran/balagha/001.json .. 114.json (per-surah figurative language layer)
  - public/data/quran/balaghaQuiz.json (curated Spot-the-Qarina & Map-the-Pillars pool)
  - Updates public/data/quran/manifest.json and public/data/NOTICES.txt
"""

from __future__ import annotations

import csv
import json
import re
from collections import defaultdict
from typing import Any

from pipeline import (
    CACHE,
    OUT,
    add_notice,
    edit_manifest,
    fetch_cached,
    strip_tashkeel,
    surah_path,
    upsert_source,
    write_json,
)

TOTAL_SURAHS = 114
BURHAN_RAW = "https://raw.githubusercontent.com/NoorBayan/Burhan/main/corpus"
QM_RAW = "https://raw.githubusercontent.com/NoorBayan/QuranMetaphor/main/data"

FIGURE_TYPE_MAP = {
    "1": "Metaphor",
    "2": "Simile",
    "3": "Metonymy",
    "4": "Figurative Expression",
}

VALENCE_MAP = {
    "1": "Positive",
    "2": "Negative",
    "3": "Neutral",
}

AUDIENCE_MAP = {
    "1": "Believers",
    "2": "Disbelievers",
    "3": "Hypocrites",
    "4": "People of the Book",
    "5": "General",
}

CONCEPT_MAP = {
    "1": "Light",
    "2": "Darkness",
    "3": "Water",
    "4": "Fire",
    "5": "Life & Death",
    "6": "Path",
    "7": "Power",
    "8": "Cognition",
    "9": "Commerce",
    "10": "Creation",
    "11": "Nature",
    "12": "Body",
    "13": "Speech",
    "14": "Time",
    "15": "Space",
    "16": "Purity",
    "17": "Protection",
    "18": "Burden",
    "19": "Bond",
    "20": "Law",
    "21": "Other",
}

RHET_FUNC_MAP = {
    "1": "Promise",
    "2": "Warning",
    "3": "Argumentation",
    "4": "Illustration",
    "5": "Glorification",
    "6": "Gratitude",
    "7": "Condemnation",
    "8": "Guidance",
    "9": "Narrative",
}


def norm_ar(text: str) -> str:
    """Normalize Arabic text for span-to-word-index alignment."""
    s = strip_tashkeel(text)
    s = re.sub(r"[ٱآأإ]", "ا", s)
    s = s.replace("ى", "ي").replace("ة", "ه").replace("ؤ", "و").replace("ئ", "ي")
    s = re.sub(r"[^\u0621-\u064A\s]", "", s)
    return re.sub(r"\s+", " ", s).strip()


def load_surah_words() -> dict[tuple[int, int], list[dict[str, Any]]]:
    """Load word lists for all 6,236 verses from compiled surah JSON files."""
    verse_words: dict[tuple[int, int], list[dict[str, Any]]] = {}
    for sura in range(1, TOTAL_SURAHS + 1):
        path = surah_path("surah", sura)
        if not path.exists():
            continue
        data = json.loads(path.read_text(encoding="utf-8"))
        for v in data.get("verses", []):
            verse_words[(sura, v["v"])] = v.get("w", [])
    return verse_words


def align_span(words: list[dict[str, Any]], span: str) -> list[int]:
    """Return 1-based word numbers matching `span` inside `words`."""
    ns = norm_ar(span)
    if not ns or not words:
        return []
    span_toks = ns.split()
    w_norms = [(int(w["n"]), norm_ar(w["a"])) for w in words]

    if len(span_toks) <= len(w_norms):
        for i in range(len(w_norms) - len(span_toks) + 1):
            if all(w_norms[i + j][1] == span_toks[j] for j in range(len(span_toks))):
                return [w_norms[i + j][0] for j in range(len(span_toks))]

    if len(span_toks) == 1:
        tok = span_toks[0]
        if len(tok) >= 2:
            for n, wn in w_norms:
                if tok in wn or wn in tok:
                    return [n]
    return []


def clean_str(val: Any, max_len: int = 260) -> str:
    if val is None:
        return ""
    s = str(val).strip()
    if s in ("", "Empty", "None", "null"):
        return ""
    if len(s) > max_len:
        return s[: max_len - 1].rstrip() + "…"
    return s


def extract_figure(
    kind: str,
    item: dict[str, Any],
    words: list[dict[str, Any]],
    qm_entry: dict[str, Any] | None,
) -> dict[str, Any]:
    """Convert one Burhan simile or metaphor item into a compact figure object."""
    ident = item.get("simile_identity", {})
    segment = clean_str(ident.get("segment_text"), 320)
    cls = item.get("classification", {})
    comp = item.get("components", {})
    syn = item.get("syntactic_structure", {})

    span_words = align_span(words, segment)
    if not span_words and qm_entry and qm_entry.get("metWords"):
        span_words = qm_entry["metWords"]

    qarina_text = qm_entry["qarina"] if qm_entry else clean_str(comp.get("evidence"), 200)
    qarina_words = qm_entry["qarWords"] if qm_entry else []

    if kind == "simile":
        pillars = {
            "subject": clean_str(comp.get("subject")),
            "image": clean_str(comp.get("image")),
            "tool": clean_str(comp.get("tool")),
            "ground": clean_str(comp.get("point_of_similarity")),
        }
    else:
        pillars = {
            "subject": clean_str(comp.get("subject")),
            "image": clean_str(comp.get("image")),
            "tool": clean_str(comp.get("borrowed_text")),
            "ground": clean_str(comp.get("relation") or comp.get("evidence")),
        }

    types = [
        {
            "label": clean_str(t.get("label"), 100),
            "reason": clean_str(t.get("reason"), 360),
        }
        for t in cls.get("types", [])[:4]
        if t.get("label")
    ]

    functions = [
        {
            "title": clean_str(f.get("title"), 120),
            "tag": clean_str(f.get("pragmatic_function_tage"), 80),
            "speechAct": clean_str(f.get("speech_act"), 60),
        }
        for f in item.get("functions", [])[:3]
        if f.get("title") or f.get("pragmatic_function_tage")
    ]

    scholars_raw = item.get("scholarly_interpretations", {}).get("details", [])
    scholars = [
        {
            "scholar": clean_str(s.get("scholar"), 80),
            "book": clean_str(s.get("book"), 80),
            "insight": clean_str(s.get("insight"), 320),
        }
        for s in scholars_raw[:2]
        if s.get("insight")
    ]

    fig: dict[str, Any] = {
        "kind": kind,
        "segment": segment,
        "mainType": clean_str(cls.get("main_type"), 140),
        "effort": clean_str(cls.get("processing_effort"), 20) or "Medium",
        "pillars": pillars,
    }
    if span_words:
        fig["spanWords"] = span_words
    if qarina_text:
        fig["qarina"] = qarina_text
    if qarina_words:
        fig["qarinaWords"] = qarina_words
    if types:
        fig["types"] = types
    source_dom = clean_str(comp.get("source_domain"), 60)
    target_dom = clean_str(comp.get("target_domain"), 60)
    sensory = clean_str(comp.get("sensory_mode"), 40)
    if source_dom or target_dom or sensory:
        fig["domains"] = {
            "source": source_dom,
            "target": target_dom,
            "sensory": sensory,
        }
    syn_struct = clean_str(syn.get("grammatical_structure"), 60)
    syn_eff = clean_str(syn.get("rhetorical_effect"), 260)
    if syn_struct or syn_eff:
        fig["syntax"] = {"structure": syn_struct, "effect": syn_eff}
    if functions:
        fig["functions"] = functions
    if scholars:
        fig["scholars"] = scholars
    return fig


def _build_spot_qarinah(
    per_surah_verses: dict[int, list[dict[str, Any]]],
    qm_rows: list[dict[str, Any]],
    verse_words: dict[tuple[int, int], list[dict[str, Any]]],
) -> list[dict[str, Any]]:
    fig_by_verse: dict[tuple[int, int], list[dict[str, Any]]] = {
        (sura, vobj["v"]): vobj["figures"]
        for sura, vlist in per_surah_verses.items()
        for vobj in vlist
        if vobj.get("figures")
    }
    spot_qarina: list[dict[str, Any]] = []
    seen: set[tuple[int, int]] = set()
    for r in qm_rows:
        s, a = r["s"], r["a"]
        if (s, a) in seen:
            continue
        met_words, qar_words = r["metWords"], r["qarWords"]
        if not met_words or not qar_words or len(verse_words.get((s, a), [])) < 4:
            continue
        if set(met_words) & set(qar_words):
            continue
        seen.add((s, a))
        figs = fig_by_verse.get((s, a), [])
        met_fig = next((f for f in figs if f["kind"] == "metaphor"), figs[0] if figs else None)
        spot_qarina.append(
            {
                "id": f"bq-q-{s}-{a}",
                "mode": "spot_qarinah",
                "s": s,
                "v": a,
                "metWords": met_words,
                "qarinaWords": qar_words,
                "metSpan": r["metSpan"],
                "qarinaSpan": r["qarina"],
                "metType": r["type"],
                "origin": r["origin"],
                "mainType": met_fig["mainType"] if met_fig else "",
                "effort": met_fig["effort"] if met_fig else "Medium",
                "domains": met_fig.get("domains") if met_fig else None,
            }
        )
        if len(spot_qarina) >= 240:
            break
    return spot_qarina


def _build_map_pillars(
    per_surah_verses: dict[int, list[dict[str, Any]]],
    verse_words: dict[tuple[int, int], list[dict[str, Any]]],
) -> list[dict[str, Any]]:
    map_pillars: list[dict[str, Any]] = []
    for sura in sorted(per_surah_verses):
        for vobj in per_surah_verses[sura]:
            vnum = vobj["v"]
            if not verse_words.get((sura, vnum)):
                continue
            for idx, fig in enumerate(vobj.get("figures", [])):
                p = fig.get("pillars", {})
                vals = [
                    p.get("subject", ""),
                    p.get("image", ""),
                    p.get("tool", ""),
                    p.get("ground", ""),
                ]
                if any(not x or len(x) > 200 for x in vals) or len(set(vals)) < 3:
                    continue
                if not fig.get("mainType"):
                    continue
                map_pillars.append(
                    {
                        "id": f"bq-p-{sura}-{vnum}-{idx}",
                        "mode": "map_pillars",
                        "kind": fig["kind"],
                        "s": sura,
                        "v": vnum,
                        "segment": fig["segment"],
                        "spanWords": fig.get("spanWords", []),
                        "mainType": fig["mainType"],
                        "effort": fig.get("effort", "Medium"),
                        "pillars": p,
                    }
                )
                if len(map_pillars) >= 240:
                    return map_pillars
    return map_pillars


def build_quiz_bank(
    per_surah_verses: dict[int, list[dict[str, Any]]],
    qm_rows: list[dict[str, Any]],
    verse_words: dict[tuple[int, int], list[dict[str, Any]]],
) -> dict[str, Any]:
    """Build curated Spot-the-Qarina and Map-the-Pillars quiz questions."""
    return {
        "spotQarinah": _build_spot_qarinah(per_surah_verses, qm_rows, verse_words),
        "mapPillars": _build_map_pillars(per_surah_verses, verse_words),
    }


def _load_qm(
    qm_p: Any,
    verse_words: dict[tuple[int, int], list[dict[str, Any]]],
) -> tuple[dict[tuple[int, int], list[dict[str, Any]]], list[dict[str, Any]]]:
    qm_by_verse: dict[tuple[int, int], list[dict[str, Any]]] = defaultdict(list)
    qm_all: list[dict[str, Any]] = []
    with qm_p.open("r", encoding="utf-16") as f:
        for row in csv.DictReader(f, delimiter="\t"):
            if row["Qarina_Span"] == "Empty" and row["Metaphor_Span"] == "Empty":
                continue
            s, a = int(row["Surah"]), int(row["Ayah"])
            words = verse_words.get((s, a), [])
            met_span = clean_str(row["Metaphor_Span"], 140)
            qar_span = clean_str(row["Qarina_Span"], 140)
            entry = {
                "s": s,
                "a": a,
                "metSpan": met_span,
                "qarina": qar_span,
                "type": clean_str(row["Type"], 40),
                "origin": clean_str(row["Origin"], 40),
                "metWords": align_span(words, met_span) if met_span else [],
                "qarWords": align_span(words, qar_span) if qar_span else [],
            }
            qm_by_verse[(s, a)].append(entry)
            qm_all.append(entry)
    return qm_by_verse, qm_all


def _load_figures(
    similes_p: Any,
    metaphors_p: Any,
    verse_words: dict[tuple[int, int], list[dict[str, Any]]],
    qm_by_verse: dict[tuple[int, int], list[dict[str, Any]]],
) -> dict[tuple[int, int], list[dict[str, Any]]]:
    figures_by_verse: dict[tuple[int, int], list[dict[str, Any]]] = defaultdict(list)
    for kind, path in [("simile", similes_p), ("metaphor", metaphors_p)]:
        for row in json.loads(path.read_text(encoding="utf-8")):
            meta = row["metadata"]
            s, a = int(meta["chapter_no"]), int(meta["verse_no"])
            words = verse_words.get((s, a), [])
            qm_list = qm_by_verse.get((s, a), [])
            for idx, item in enumerate(row["rhetorical_analysis"]["similes"]):
                qm_entry = qm_list[idx] if kind == "metaphor" and idx < len(qm_list) else None
                figures_by_verse[(s, a)].append(extract_figure(kind, item, words, qm_entry))
    return figures_by_verse


def _load_concepts_and_relations(
    instances_p: Any,
    relations_p: Any,
) -> tuple[
    dict[tuple[int, int], list[dict[str, Any]]], dict[tuple[int, int], list[dict[str, Any]]]
]:
    concepts_by_verse: dict[tuple[int, int], list[dict[str, Any]]] = defaultdict(list)
    inst_to_verse: dict[str, tuple[int, int]] = {}
    with instances_p.open("r", encoding="utf-16") as f:
        for row in csv.DictReader(f, delimiter="\t"):
            s, a = int(row["Sura_No"]), int(row["Aya_No"])
            iid = row["Instance_ID"]
            inst_to_verse[iid] = (s, a)
            concepts_by_verse[(s, a)].append(
                {
                    "id": int(iid),
                    "snippet": clean_str(row["Snippet"], 200),
                    "figureType": FIGURE_TYPE_MAP.get(row["Figure_Type"], row["Figure_Type"]),
                    "dominantConcept": CONCEPT_MAP.get(
                        row["Dominant_Concept"], row["Dominant_Concept"]
                    ),
                    "childConcept": clean_str(row["Child_Concept"], 60),
                    "conceptPair": clean_str(row["Core_Concept_Pair"], 80),
                    "function": RHET_FUNC_MAP.get(
                        row["Rhetorical_Function"], row["Rhetorical_Function"]
                    ),
                    "valence": VALENCE_MAP.get(row["Valence"], row["Valence"]),
                    "audience": AUDIENCE_MAP.get(row["Target_Audience"], row["Target_Audience"]),
                }
            )
    relations_by_verse: dict[tuple[int, int], list[dict[str, Any]]] = defaultdict(list)
    with relations_p.open("r", encoding="utf-16") as f:
        for row in csv.DictReader(f, delimiter="\t"):
            v1 = inst_to_verse.get(row["Instance_ID_1"])
            v2 = inst_to_verse.get(row["Instance_ID_2"])
            if not v1 or v1 != v2:
                continue
            relations_by_verse[v1].append(
                {
                    "type": clean_str(row["Relation_Type"], 40),
                    "nature": clean_str(row["Relation_Nature"], 40),
                    "bridge": clean_str(row["Semantic_Bridge"], 220),
                    "purpose": clean_str(row["Governing_Rhetorical_Purpose"], 220),
                }
            )
    return concepts_by_verse, relations_by_verse


def main() -> None:
    bdir = CACHE / "burhan"
    similes_p = fetch_cached(f"{BURHAN_RAW}/similes_data.json", bdir / "similes_data.json")
    metaphors_p = fetch_cached(f"{BURHAN_RAW}/metaphors_data.json", bdir / "metaphors_data.json")
    instances_p = fetch_cached(f"{BURHAN_RAW}/instances.csv", bdir / "instances.csv")
    relations_p = fetch_cached(f"{BURHAN_RAW}/relations.csv", bdir / "relations.csv")
    qm_p = fetch_cached(f"{QM_RAW}/QuranicMetaphor.csv", bdir / "QuranicMetaphor.csv")

    verse_words = load_surah_words()
    qm_by_verse, qm_all = _load_qm(qm_p, verse_words)
    figures_by_verse = _load_figures(similes_p, metaphors_p, verse_words, qm_by_verse)
    concepts_by_verse, relations_by_verse = _load_concepts_and_relations(instances_p, relations_p)

    all_keys = set(figures_by_verse) | set(concepts_by_verse)
    per_surah: dict[int, list[dict[str, Any]]] = {s: [] for s in range(1, TOTAL_SURAHS + 1)}
    for s, a in sorted(all_keys):
        vobj: dict[str, Any] = {"v": a}
        if figures_by_verse[(s, a)]:
            vobj["figures"] = figures_by_verse[(s, a)]
        if concepts_by_verse[(s, a)]:
            vobj["concepts"] = concepts_by_verse[(s, a)]
        if relations_by_verse[(s, a)]:
            vobj["relations"] = relations_by_verse[(s, a)]
        per_surah[s].append(vobj)

    covered_surahs = sum(1 for s in range(1, TOTAL_SURAHS + 1) if per_surah[s])
    for s in range(1, TOTAL_SURAHS + 1):
        write_json(surah_path("balagha", s), {"surah": s, "verses": per_surah[s]})

    quiz_bank = build_quiz_bank(per_surah, qm_all, verse_words)
    write_json(OUT / "balaghaQuiz.json", quiz_bank)

    total_verses = len(all_keys)
    total_figures = sum(len(v) for v in figures_by_verse.values())
    total_concepts = sum(len(v) for v in concepts_by_verse.values())

    def update_manifest(m: dict[str, Any]) -> None:
        cov = m.setdefault("coverage", {})
        cov["balagha"] = {
            "verses": total_verses,
            "surahs": covered_surahs,
            "figures": total_figures,
            "concepts": total_concepts,
            "quizSpotQarinah": len(quiz_bank["spotQarinah"]),
            "quizMapPillars": len(quiz_bank["mapPillars"]),
        }
        upsert_source(
            m,
            {
                "id": "burhan-balagha",
                "title": "Burhan & QuranMetaphor (NoorBayan)",
                "kind": "balagha",
                "attribution": "NoorBayan Initiative (Burhan, Amthal, QuranMetaphor)",
                "description": (
                    f"{total_figures} rhetorical analyses (similes & metaphors), "
                    f"{total_concepts} conceptual metaphor instances, and Qarina spans "
                    f"across {total_verses} verses in {covered_surahs} surahs."
                ),
                "license": "MIT / CC BY 4.0",
                "url": "https://github.com/NoorBayan/Burhan",
            },
        )

    edit_manifest(update_manifest)
    add_notice(
        "Burhan, Amthal & QuranMetaphor (NoorBayan)",
        "Source: https://github.com/NoorBayan/Burhan, https://github.com/NoorBayan/Amthal, "
        "and https://github.com/NoorBayan/QuranMetaphor\n"
        "License: MIT (Burhan, QuranMetaphor) and CC BY 4.0 (Amthal dataset).\n"
        "Used for the Balaghah (figurative language) reader layer and Balaghah quiz lens.",
    )

    print(
        f"Wrote 114 balagha surah files ({total_verses} verses in {covered_surahs} surahs, "
        f"{total_figures} figures, {total_concepts} concepts) and balaghaQuiz.json "
        f"({len(quiz_bank['spotQarinah'])} spotQarinah, {len(quiz_bank['mapPillars'])} mapPillars)."
    )


if __name__ == "__main__":
    main()
