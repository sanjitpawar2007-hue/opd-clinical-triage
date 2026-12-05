"""Multilingual complaint language detection and safe clinical normalization.

IMPORTANT:
- Always preserves `original_complaint` verbatim.
- Normalization adds standardized English clinical descriptors alongside preserved original text
  so clinical meaning is never silently altered or lost.
"""

from dataclasses import dataclass
import re


@dataclass
class MultilingualResult:
    original_complaint: str
    detected_language: str
    normalized_complaint: str
    matched_concepts: list[str]
    translation_notes: str
    is_ambiguous_or_unintelligible: bool


# Unicode script ranges
_DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")
_TAMIL_RE = re.compile(r"[\u0B80-\u0BFF]")
_TELUGU_RE = re.compile(r"[\u0C00-\u0C7F]")
_BENGALI_RE = re.compile(r"[\u0980-\u09FF]")

# Multilingual & transliterated clinical lexicon -> normalized English concepts
# Explicitly preserves original tokens while extracting standardized clinical terms.
MULTILINGUAL_LEXICON: list[tuple[str, str, str]] = [
    # Hindi / Hinglish (Devanagari & transliterated)
    (r"(?:सीने में (?:तेज )?दर्द|seene me(?:in)? (?:tez )?dard|chhati me(?:in)? dard)", "hi-translit", "severe chest pain"),
    (r"(?:सांस फूलना|साँस लेने में तकलीफ|saans phool|sans phool|saans lene me(?:in)? dikkat|dam ghutna)", "hi-translit", "shortness of breath dyspnea"),
    (r"(?:चक्कर आना|बेहोशी|chakkar|behoshi|behosh)", "hi-translit", "dizziness syncope fainting"),
    (r"(?:तेज बुखार|बुखार|tez bukhar|bukhar)", "hi-translit", "high fever pyrexia"),
    (r"(?:सिर दर्द|सर दर्द|sir dard|sar dard)", "hi-translit", "headache"),
    (r"(?:पेट दर्द|pet dard|pet me(?:in)? dard)", "hi-translit", "abdominal pain"),
    (r"(?:खून बहना|खून आना|khoon beh|khoon aa|raktasrav)", "hi-translit", "active bleeding hemorrhage"),
    (r"(?:उल्टी|ulti|qay)", "hi-translit", "vomiting"),
    (r"(?:खांसी|khansi|khasi)", "hi-translit", "cough"),
    (r"(?:बोलने में दिक्कत|हाथ पैर सुन्न|bolne me(?:in)? dikkat|hath pair sunn|lakwa)", "hi-translit", "slurred speech limb numbness stroke suspicion"),
    (r"(?:बाएं हाथ में दर्द|bayein hath me(?:in)? dard)", "hi-translit", "left arm radiating pain"),
    (r"(?:पसीना आना|pasina|paseena)", "hi-translit", "diaphoresis sweating"),
    # Tamil / Tanglish
    (r"(?:நெஞ்சு வலி|nenju vali)", "ta-translit", "chest pain"),
    (r"(?:மூச்சு திணறல்|moochu thinaral|moochu vida mudiyala)", "ta-translit", "shortness of breath dyspnea"),
    (r"(?:காய்ச்சல்|kaichal|kaaychal)", "ta-translit", "fever"),
    (r"(?:தலைவலி|thalai vali)", "ta-translit", "headache"),
    (r"(?:வயிற்று வலி|vayiru vali)", "ta-translit", "abdominal pain"),
    (r"(?:மயக்கம்|mayakkam)", "ta-translit", "dizziness syncope"),
    # Telugu / Bengali / Marathi common phrases
    (r"(?:ఛాతీ నొప్పి|chathi noppi)", "te-translit", "chest pain"),
    (r"(?:శ్వాస తీసుకోవడంలో ఇబ్బంది|swasa ibbandi)", "te-translit", "shortness of breath"),
    (r"(?:বুকে ব্যথা|buke byatha)", "bn-translit", "chest pain"),
    (r"(?:শ্বাসকষ্ট|shashkosto)", "bn-translit", "shortness of breath"),
    (r"(?:छातीत दुखणे|छातीत दुखते|chhatit dukhne|chhatit dukhte)", "mr-translit", "severe chest pain"),
    (r"(?:श्वास घेण्यास त्रास|दम लागणे|shwas ghenyas tras|dam lagne)", "mr-translit", "shortness of breath dyspnea"),
    (r"(?:खूप ताप|ताप येत आहे|khup tap|taap yet aahe|taap)", "mr-translit", "high fever pyrexia"),
    (r"(?:चक्कर येत आहे|भोवळ|chakkar yet aahe|bhoval)", "mr-translit", "dizziness syncope"),
    (r"(?:पोट दुखणे|पोटात दुखते|pot dukhne|potat dukhte)", "mr-translit", "abdominal pain"),
    (r"(?:डोके दुखणे|डोकेदुखी|doke dukhne|dokedukhi)", "mr-translit", "headache"),
    (r"(?:कमरेत दुखणे|कंबर दुखी|kamret dukhne|kambar dukhi)", "mr-translit", "lower back waist pain"),
    (r"(?:खोकला|khokla)", "mr-translit", "cough"),
    (r"(?:रक्तस्त्राव|raktasrav)", "mr-translit", "active bleeding hemorrhage"),
    # Spanish
    (r"(?:dolor de pecho|dolor tor[aá]cico)", "es", "chest pain"),
    (r"(?:dificultad para respirar|falta de aire)", "es", "shortness of breath dyspnea"),
    (r"(?:fiebre alta|fiebre)", "es", "fever"),
    (r"(?:desmayo|mareos)", "es", "syncope dizziness"),
    (r"(?:dolor de cabeza)", "es", "headache"),
    (r"(?:sangrado abundante)", "es", "severe bleeding"),
]

# Known English clinical anchor words to detect whether text has interpretable clinical signal
_CLINICAL_TERMS_RE = re.compile(
    r"\b(pain|ache|chest|breath|breathing|dyspnea|shortness|fever|cough|cold|headache|"
    r"dizz(?:y|iness)|faint(?:ing|ed)?|syncope|bleed(?:ing)?|vomit(?:ing)?|nausea|diarrhea|"
    r"abdominal|stomach|fracture|injury|trauma|burn|rash|allergy|swelling|throat|ear|"
    r"weakness|numbness|speech|stroke|seizure|palpitation|bp|sugar|diabetes|asthma|"
    r"wheezing|unconscious|collapse|radiating|sweating|vision|blur|urine|uti|back|joint|"
    r"sprain|cut|wound|laceration|pregnant|pregnancy|labor|cramp|refill|checkup|followup|follow-up)\b",
    re.IGNORECASE,
)


def detect_language_and_normalize(text: str, declared_language: str = "auto") -> MultilingualResult:
    original = (text or "").strip()
    lowered = original.lower()

    detected = "en"
    if _DEVANAGARI_RE.search(original):
        detected = "hi"
    elif _TAMIL_RE.search(original):
        detected = "ta"
    elif _TELUGU_RE.search(original):
        detected = "te"
    elif _BENGALI_RE.search(original):
        detected = "bn"

    matched_concepts: list[str] = []
    matched_langs: list[str] = []

    for pattern, lang_code, english_concept in MULTILINGUAL_LEXICON:
        if re.search(pattern, lowered, flags=re.IGNORECASE):
            matched_concepts.append(english_concept)
            matched_langs.append(lang_code)

    if matched_langs and detected == "en":
        detected = matched_langs[0]
    elif declared_language and declared_language != "auto" and detected == "en":
        # Respect declared non-English language if script wasn't non-Latin
        if declared_language != "en":
            detected = declared_language

    # Check if text is ambiguous / too short / gibberish
    alpha_tokens = re.findall(r"[A-Za-z\u0900-\u097F\u0B80-\u0BFF\u0C00-\u0C7F\u0980-\u09FF]+", original)
    has_english_clinical = bool(_CLINICAL_TERMS_RE.search(original))
    is_gibberish = False
    if len(original) < 4 or len(alpha_tokens) == 0:
        is_gibberish = True
    elif not has_english_clinical and not matched_concepts:
        # E.g. non-clinical random string like "asdfghjkl" or vague "not well" / "something happened"
        if len(alpha_tokens) <= 2 or all(len(t) > 14 for t in alpha_tokens):
            is_gibberish = True
        elif any(phrase in lowered for phrase in ("not feeling well", "something wrong", "check me", "problem", "issue", "help")) and len(alpha_tokens) <= 5:
            is_gibberish = True
        elif detected not in ("en",):
            # Unmapped non-English complaint: preserve original, require nurse review!
            is_gibberish = True

    unique_concepts = list(dict.fromkeys(matched_concepts))
    if unique_concepts:
        normalized = f"{original} | [Normalized concepts ({detected}): {'; '.join(unique_concepts)}]"
        notes = (
            f"Detected language '{detected}'. Original complaint preserved verbatim; "
            f"mapped {len(unique_concepts)} clinical term(s) for triage review without altering source text."
        )
    else:
        normalized = original
        if detected != "en":
            notes = (
                f"Detected non-English language '{detected}' without confident lexicon match; "
                "original complaint preserved verbatim and flagged for clinician review."
            )
        else:
            notes = "English complaint preserved verbatim."

    return MultilingualResult(
        original_complaint=original,
        detected_language=detected,
        normalized_complaint=normalized,
        matched_concepts=unique_concepts,
        translation_notes=notes,
        is_ambiguous_or_unintelligible=is_gibberish,
    )
