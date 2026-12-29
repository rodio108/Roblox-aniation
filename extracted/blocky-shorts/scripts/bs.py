#!/usr/bin/env python3
"""Blocky Shorts v6.0 — emotion-aware script, alignment, audio & assembly CLI.

  bs.py init     <project>                       scaffold folders + starter v6 story.json
  bs.py script   <project>                       export tagged, v3, v2-break, clean transcript & emotion metadata
  bs.py estimate <project> [--speed 1.0]         timing without VO (build/timing.json)
  bs.py align    <project> [--audio audio/vo.mp3] [--alignment el.json | --srt subs.srt]
                                                 timing from the real voice-over (build/timing.json)
  bs.py mix      <project> [--music FILE] [--no-music] [--music-db -20] [--sfx-db 0] [--vo-db 0] [--no-sfx]
                                                 build/mix.wav from VO + sound events + looped, ducked music
                                                 (--no-music > --music > audio/music.mp3 > assets/music/)
                                                 (uses numpy when available, pure-stdlib wave/array fallback otherwise)
  bs.py encode   <project> [--out out/final.mp4] [--crf 18] [--no-audio]
                                                 frames + mix -> MP4
  bs.py sfx-pack [--out DIR]                     (re)generate the default synthesized SFX pack
"""
import array, json, math, os, random, re, shutil, subprocess, sys, wave

SKILL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SR = 44100

# ------------------------------------------------------------------ emotion / pause tag processor
PAUSE_TAGS = {
    'micro pause': 0.25,
    'short pause': 0.45,
    'pause': 0.65,
    'beat': 0.55,
    'dramatic pause': 0.90,
    'long pause': 1.15,
    'silence': 1.00,
}

# Match bracketed delivery/emotion/pause tags such as [mysterious], [whispers], [short pause]
TAG_RE = re.compile(r'\[([^\[\]]{1,36})\]')

# Unicode-safe word tokenizer that preserves Devanagari vowel signs (matras), virama, nukta, chandrabindu
# so Hindi words like "क्लासरूम", "दरवाज़ा", "घुटनों", "बैटरी" stay intact instead of splitting mid-glyph.
WORD_CHAR = r'[\w\u0900-\u097F\u0980-\u09FF\u0A00-\u0A7F\u0A80-\u0AFF\u0B00-\u0B7F\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F\'’]'
TOKEN_RE = re.compile(rf'{WORD_CHAR}+(?:[.,!?।…]+|\.\.\.)?')

BOOL_FLAGS = {'no-music', 'no-sfx', 'no-vo', 'no-audio'}

def args_of(argv):
    pos, opt = [], {}
    i = 0
    while i < len(argv):
        a = argv[i]
        if a.startswith('--'):
            k = a[2:]
            if k not in BOOL_FLAGS and i + 1 < len(argv) and not argv[i + 1].startswith('--'):
                opt[k] = argv[i + 1]; i += 1
            else:
                opt[k] = True
        else:
            pos.append(a)
        i += 1
    return pos, opt

def load_story(proj):
    with open(os.path.join(proj, 'story.json'), encoding='utf-8') as f:
        return json.load(f)

def parse_emotion_text(raw_text):
    """Separate emotion/pause tags from spoken text without losing tag metadata."""
    src = str(raw_text or '')
    emotions, pauses, all_tags = [], [], []
    for m in TAG_RE.finditer(src):
        label = m.group(1).strip().lower()
        all_tags.append({'raw': m.group(0), 'label': label, 'start': m.start(), 'end': m.end()})
        if label in PAUSE_TAGS:
            pauses.append({'tag': label, 'dur': PAUSE_TAGS[label], 'offset': m.start()})
        else:
            emotions.append(label)
    spoken = TAG_RE.sub(' ', src)
    spoken = re.sub(r'[ \t]{2,}', ' ', spoken).strip()
    return {
        'raw': src,
        'spoken': spoken,
        'emotions': emotions,
        'pauses': pauses,
        'tags': all_tags,
    }

def plain(t):
    """Clean spoken text free of caption highlight asterisks and emotion/pause tags."""
    s = parse_emotion_text(t)['spoken']
    return s.replace('*', '').strip()

def tagged_plain(t):
    """Keep emotion/pause tags intact while stripping only caption highlight asterisks."""
    return re.sub(r'[ \t]{2,}', ' ', str(t or '').replace('*', '')).strip()

def to_v2_breaks(raw_text):
    """Convert pause tags to SSML <break> tags and strip non-SSML emotion tags for v2/Flash models."""
    def repl(m):
        label = m.group(1).strip().lower()
        if label in PAUSE_TAGS:
            return f' <break time="{PAUSE_TAGS[label]:.2f}s" /> '
        return ' '
    s = TAG_RE.sub(repl, str(raw_text or '').replace('*', ''))
    return re.sub(r'[ \t]{2,}', ' ', s).strip()

def lines_of(story):
    out = []
    for si, sh in enumerate(story['shots']):
        shot_emo = sh.get('emotion')
        for l in sh.get('lines', []):
            o = {'text': l} if isinstance(l, str) else dict(l)
            raw = o.get('text', '')
            if o.get('taggedText'):
                raw = o['taggedText']
            parsed = parse_emotion_text(raw)
            # Explicit structured emotion field(s) preserved alongside inline tags
            explicit_emo = o.get('emotion')
            emos = list(parsed['emotions'])
            if explicit_emo and explicit_emo.lower() not in emos:
                emos.insert(0, explicit_emo.lower())
            if not emos and shot_emo:
                emos.append(str(shot_emo).lower())
            o['rawText'] = raw
            o['spokenText'] = parsed['spoken']
            o['captionText'] = plain(parsed['spoken'])
            o['emotionTags'] = emos
            o['pauseTags'] = parsed['pauses']
            o['shot'] = si
            # Preserve exact tagged line if explicitly provided, else keep o['text']
            if 'text' not in o:
                o['text'] = raw
            out.append(o)
    return out

def has_numpy():
    try:
        import numpy as _np  # noqa: F401
        return True
    except ImportError:
        return False

def need_numpy():
    try:
        import numpy as np
        return np
    except ImportError:
        sys.exit('numpy is required for energy-based audio alignment: pip install numpy (or pass --alignment / --srt)')

def ffmpeg_decode(path, sr=SR, mono=True):
    np = need_numpy()
    cmd = ['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1' if mono else '2', '-ar', str(sr), '-']
    raw = subprocess.run(cmd, capture_output=True, check=True).stdout
    a = np.frombuffer(raw, dtype=np.float32).copy()
    return a if mono else a.reshape(-1, 2)

def write_wav(path, x, sr=SR):
    np = need_numpy()
    x = np.clip(x, -1, 1)
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    with wave.open(path, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((x * 32767).astype('<i2').tobytes())

# ------------------------------------------------------------------ init
STARTER = {
    "version": 6,
    "scaleMode": "realistic",
    "title": "My Cinematic Short",
    "logline": "One-line premise.",
    "aspect": "9:16",
    "fps": 30,
    "style": {
        "caption": {"size": 48, "y": 0.78},
        "characterStyle": "stylized-realistic",
    },
    "cast": {"hero": {"preset": "boy"}},
    "shots": [
        {
            "set": "classroom",
            "mood": "warm-interior",
            "emotion": "mysterious",
            "lines": [
                {"text": "[mysterious] One classroom.", "emotion": "mysterious"},
                {"text": "[short pause] [whispers] One strange rule.", "emotion": "whispers"},
            ],
            "cast": {"hero": {"spot": "center", "expr": "mysterious"}},
            "camera": {"on": "hero", "shot": "medium", "lens": "50mm", "move": "push"},
        }
    ],
}

def cmd_init(proj):
    for d in ['audio', 'sfx', 'build', 'out']:
        os.makedirs(os.path.join(proj, d), exist_ok=True)
    p = os.path.join(proj, 'story.json')
    if not os.path.exists(p):
        with open(p, 'w', encoding='utf-8') as f:
            json.dump(STARTER, f, indent=2, ensure_ascii=False)
    print(f'project ready: {proj}\n  story.json   (v6.0 template — edit me)\n  audio/       put vo.mp3 (voice-over) and optional music.mp3 (overrides the built-in music) here\n  sfx/         optional: custom SFX files matching event names')

# ------------------------------------------------------------------ VO script export (v6 emotion-aware)
def cmd_script(proj):
    st = load_story(proj)
    L = lines_of(st)
    B = os.path.join(proj, 'build')
    os.makedirs(B, exist_ok=True)

    shots_tagged, shots_v2, shots_clean = {}, {}, {}
    meta_lines = []
    for idx, l in enumerate(L):
        si = l['shot']
        raw = l['rawText']
        # If emotion was provided structurally without inline tag, prepend for tagged/v3 export only
        t_str = tagged_plain(raw)
        if not TAG_RE.search(t_str) and l.get('emotion') and l['captionText']:
            t_str = f"[{l['emotion']}] {t_str}"
        v2_str = to_v2_breaks(raw)
        c_str = l['captionText']
        if t_str:
            shots_tagged.setdefault(si, []).append(t_str)
        if v2_str:
            shots_v2.setdefault(si, []).append(v2_str)
        if c_str:
            shots_clean.setdefault(si, []).append(c_str)
        meta_lines.append({
            'index': idx,
            'shot': si,
            'tagged': t_str,
            'spoken': c_str,
            'emotionTags': l['emotionTags'],
            'pauseTags': l['pauseTags'],
            'explicitEmotion': l.get('emotion'),
            'pauseAfter': l.get('pause', 0),
        })

    shot_keys = sorted(set(list(shots_tagged.keys()) + list(shots_clean.keys()) + [s_i for s_i in range(len(st['shots']))]))
    v3_tagged = '\n'.join(' '.join(shots_tagged.get(k, [])).strip() for k in shot_keys if shots_tagged.get(k))
    v2_breaks = ' <break time="0.35s" /> '.join(' '.join(shots_v2.get(k, [])).strip() for k in shot_keys if shots_v2.get(k))
    clean_transcript = ' '.join(' '.join(shots_clean.get(k, [])).strip() for k in shot_keys if shots_clean.get(k)).strip()
    clean_by_shot = '\n'.join(' '.join(shots_clean.get(k, [])).strip() for k in shot_keys if shots_clean.get(k)).strip()

    # Check tag-free integrity in clean transcript
    leaked = TAG_RE.findall(clean_transcript)
    if leaked:
        print(f'WARNING: emotion tag leakage detected in clean transcript: {leaked}')

    emotion_meta = {
        'title': st.get('title', ''),
        'version': st.get('version', 6),
        'logline': st.get('logline', ''),
        'language': st.get('language', 'auto'),
        'wordCount': len(clean_transcript.split()),
        'totalPauseSec': round(sum(p['dur'] for m in meta_lines for p in m['pauseTags']) + sum(m.get('pauseAfter', 0) for m in meta_lines), 2),
        'lines': meta_lines,
    }

    outputs = {
        'vo_script.txt': v3_tagged + '\n',                # ElevenLabs v3/v4 native emotion tags
        'vo_script_tagged.txt': v3_tagged + '\n',         # explicit tagged master copy
        'vo_script_v2_breaks.txt': v2_breaks + '\n',      # Multilingual v2 / Flash SSML breaks (no unsupported tags)
        'vo_transcript.txt': clean_transcript + '\n',     # pure spoken transcript (zero tags)
        'vo_transcript_lines.txt': clean_by_shot + '\n',  # spoken transcript grouped by shot
    }
    for name, content in outputs.items():
        with open(os.path.join(B, name), 'w', encoding='utf-8') as f:
            f.write(content)
    with open(os.path.join(B, 'emotion_metadata.json'), 'w', encoding='utf-8') as f:
        json.dump(emotion_meta, f, indent=2, ensure_ascii=False)

    # Generate structured 8-section script breakdown markdown
    md = [
        f"# {st.get('title', 'Untitled Short')}",
        "",
        f"**Premise:** {st.get('logline', '')}",
        "",
        "## Complete Emotion-Tagged Narration",
        "",
        v3_tagged,
        "",
        "## Clean Spoken Transcript (Captions / Non-Tag TTS)",
        "",
        clean_transcript,
        "",
        "## Shot-by-Shot Breakdown",
        "",
    ]
    for si, sh in enumerate(st['shots']):
        s_lines = [m for m in meta_lines if m['shot'] == si]
        emo = sh.get('emotion') or (s_lines[0]['emotionTags'][0] if s_lines and s_lines[0]['emotionTags'] else 'neutral')
        cam = sh.get('camera', {})
        md.append(f"### Shot {si + 1} · Set: `{sh.get('set', 'studio')}` · Emotion: `{emo}`")
        if sh.get('visual'):
            md.append(f"- **Visual:** {sh['visual']}")
        if sh.get('bodyLanguage'):
            md.append(f"- **Emotion & Body Language:** {sh['bodyLanguage']}")
        md.append(f"- **Camera:** `{cam.get('shot', 'full')}` · `{cam.get('angle', 'eye')}` · `{cam.get('move', 'push')}`" + (f" · `{cam['lens']}`" if cam.get('lens') else ""))
        for m in s_lines:
            md.append(f"- **Line:** {m['tagged']}")
        if sh.get('soundCue'):
            md.append(f"- **Sound / Silence Cue:** {sh['soundCue']}")
        md.append("")
    words = len(clean_transcript.split())
    pause_sec = emotion_meta['totalPauseSec']
    est_dur = words / 2.6 + pause_sec
    md.append(f"**Estimated Duration:** ~{est_dur:.1f}s ({words} spoken words + {pause_sec:.1f}s scripted pauses)")
    with open(os.path.join(B, 'script_breakdown.md'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(md) + '\n')

    print('wrote build/vo_script.txt (v3/v4 native emotion tags), build/vo_script_tagged.txt,')
    print('      build/vo_script_v2_breaks.txt (v2/Flash SSML breaks, no emotion words),')
    print('      build/vo_transcript.txt (clean spoken only), build/emotion_metadata.json, build/script_breakdown.md')
    print(f'{words} spoken words  + {pause_sec:.1f}s pauses  ~{est_dur:.1f}s cinematic narration pace\n')
    print(v3_tagged)

# ------------------------------------------------------------------ estimate (no VO)
def est_line(text, speed=1.0, pause_tags=None):
    p = plain(text).strip()
    extra_pause = sum(x['dur'] for x in (pause_tags or []))
    if not p:
        return max(0.35, extra_pause or 0.5)
    words = len(p.split())
    d = 0.14 + words * 0.30
    if re.search(r'[.!?।]["\']?$', p):
        d += 0.16
    if re.search(r'(\.\.\.|…)$', p):
        d += 0.24
    if p.endswith(','):
        d += 0.08
    return max(0.35, d / speed + extra_pause * 0.85)

def cmd_estimate(proj, opt):
    st = load_story(proj)
    L = lines_of(st)
    speed = float(opt.get('speed', st.get('speed', 1.0)))
    t = st.get('lead', 0)
    out = []
    for si, sh in enumerate(st['shots']):
        ls = [l for l in L if l['shot'] == si]
        for l in ls:
            d = l.get('dur') or est_line(l['rawText'], speed, l['pauseTags'])
            out.append({
                'text': l['captionText'],
                'taggedText': l['rawText'],
                'emotionTags': l['emotionTags'],
                'pauseTags': l['pauseTags'],
                'start': round(t, 3),
                'end': round(t + d, 3),
            })
            t += d + l.get('pause', 0)
        t += sh.get('hold', 0) if ls else sh.get('dur', 1)
    save_timing(proj, out, 'estimate', None)

def save_timing(proj, lines, source, total, words=None):
    os.makedirs(os.path.join(proj, 'build'), exist_ok=True)
    d = {'source': source, 'lines': lines}
    if total:
        d['total'] = round(total, 3)
    if words:
        d['words'] = words
    with open(os.path.join(proj, 'build', 'timing.json'), 'w', encoding='utf-8') as f:
        json.dump(d, f, indent=2, ensure_ascii=False)
    print(f'build/timing.json  ({source}, {len(lines)} lines' + (f', audio {total:.2f}s' if total else '') + ')')
    for i, l in enumerate(lines):
        tags = f" [{', '.join(l['emotionTags'])}]" if l.get('emotionTags') else ''
        print(f'  {i:2d}  {l["start"]:6.2f}–{l["end"]:6.2f}  {l["text"]}{tags}')

# ------------------------------------------------------------------ alignment (Unicode + Devanagari + emotion-tag safe)
def tokens(text):
    clean = plain(text).replace('—', ' ').replace('-', ' ')
    return [w for w in TOKEN_RE.findall(clean) if w.strip()]

def syllables(word):
    # Support Devanagari akshara-like estimation as well as Latin vowel groups
    if re.search(r'[\u0900-\u097F]', word):
        consonants = re.findall(r'[\u0915-\u0939\u0958-\u095F\u0905-\u0914]', word)
        viramas = len(re.findall(r'\u094D', word))
        return max(1.0, len(consonants) - viramas * 0.5 + 0.15)
    w = re.sub(r"[^a-z]", '', word.lower())
    if not w:
        return 1.0
    groups = re.findall(r'[aeiouy]+', w)
    n = len(groups)
    if w.endswith('e') and n > 1 and not w.endswith(('le', 'ee')):
        n -= 1
    if re.search(r'\d', word):
        n = max(n, len(word))
    return max(1, n) + 0.15 * len(w) / 4

def speech_segments(x, sr=16000):
    np = need_numpy()
    hop = int(sr * .01); win = int(sr * .03)
    n = max(1, (len(x) - win) // hop)
    e = np.array([np.sqrt(np.mean(x[i * hop:i * hop + win] ** 2) + 1e-12) for i in range(n)])
    db = 20 * np.log10(e + 1e-9)
    k = 5; dbs = np.convolve(db, np.ones(k) / k, mode='same')
    floor = np.percentile(dbs, 10); peak = np.percentile(dbs, 95)
    thr = floor + max(6, (peak - floor) * .28)
    act = dbs > thr
    segs = []; i = 0
    while i < n:
        if act[i]:
            j = i
            while j < n and act[j]:
                j += 1
            segs.append([i * .01, j * .01]); i = j
        else:
            i += 1
    merged = []
    for s in segs:
        if merged and s[0] - merged[-1][1] < .07:
            merged[-1][1] = s[1]
        else:
            merged.append(s)
    return [s for s in merged if s[1] - s[0] > .05], thr

def align_by_energy(words, x, sr=16000):
    np = need_numpy()
    segs, _ = speech_segments(x, sr)
    if not segs:
        sys.exit('no speech detected in the audio')
    wts = [syllables(w['w']) for w in words]
    cum = np.cumsum([0] + wts); total_w = cum[-1]
    seg_d = [b - a for a, b in segs]; Ts = sum(seg_d)
    gaps = []; acc = 0
    for i in range(len(segs) - 1):
        acc += seg_d[i]
        gaps.append({'s': acc / Ts, 'len': segs[i + 1][0] - segs[i][1], 'i': i})
    K = len(words) - 1
    bpos = [cum[k + 1] / total_w for k in range(K)]
    J = len(gaps); INF = 1e9
    def bscore(k):
        w = words[k]['w']
        if re.search(r'(\.\.\.|…|[.!?।])$', w): return 1.0
        if w.endswith(','): return .6
        if words[k].get('lineEnd'): return .35
        return .08
    BS = [bscore(k) for k in range(K)]
    GS = [min(g['len'], .5) / .5 for g in gaps]
    A = float(os.environ.get('BS_ALIGN_A', 60))
    dp = np.full((J + 1, K + 1), INF); bt = np.zeros((J + 1, K + 1), dtype=np.int8); dp[0, 0] = 0
    for i in range(J + 1):
        for k in range(K + 1):
            if i == 0 and k == 0:
                continue
            best = INF; how = 0
            if i > 0 and k > 0:
                c = dp[i - 1, k - 1] + A * (bpos[k - 1] - gaps[i - 1]['s']) ** 2 - float(os.environ.get('BS_BONUS', 1.2)) * GS[i - 1] * BS[k - 1]
                if c < best: best, how = c, 1
            if k > 0:
                c = dp[i, k - 1] + float(os.environ.get('BS_MISS', .9)) * BS[k - 1]
                if c < best: best, how = c, 2
            if i > 0:
                c = dp[i - 1, k] + float(os.environ.get('BS_EXTRA0', .25)) + float(os.environ.get('BS_EXTRA', 1.0)) * GS[i - 1]
                if c < best: best, how = c, 3
            dp[i, k] = best; bt[i, k] = how
    anchors = {}; i, k = J, K
    while i > 0 or k > 0:
        h = bt[i, k]
        if h == 1: anchors[k - 1] = gaps[i - 1]; i -= 1; k -= 1
        elif h == 2: k -= 1
        else: i -= 1
    def speech_to_real(s):
        s = min(max(s, 0), 1) * Ts; acc = 0
        for a, b in segs:
            d = b - a
            if s <= acc + d + 1e-9:
                return a + (s - acc)
            acc += d
        return segs[-1][1]
    keys = sorted(anchors)
    pts = [(-1, 0.0)] + [(k, anchors[k]['s']) for k in keys] + [(K, 1.0)]
    bs = []
    for k in range(K):
        if k in anchors:
            bs.append(anchors[k]['s']); continue
        lo = max(p for p in pts if p[0] < k); hi = min(p for p in pts if p[0] > k)
        wlo = cum[lo[0] + 1] if lo[0] >= 0 else 0; whi = cum[hi[0] + 1] if hi[0] < K else total_w
        f = (cum[k + 1] - wlo) / max(1e-9, whi - wlo)
        bs.append(lo[1] + (hi[1] - lo[1]) * f)
    out = []
    for i, w in enumerate(words):
        if i == 0: st = segs[0][0]
        elif (i - 1) in anchors: st = segs[anchors[i - 1]['i'] + 1][0]
        else: st = speech_to_real(bs[i - 1])
        if i == K: en = segs[-1][1]
        elif i in anchors: en = segs[anchors[i]['i']][1]
        else: en = speech_to_real(bs[i])
        out.append({'w': w['w'], 'start': round(st, 3), 'end': round(max(en, st + .05), 3)})
    return out, segs, len(anchors)

def norm(w):
    return re.sub(r"[^\w\u0900-\u097F\u0980-\u0D7F]", '', w.lower().replace('’', "'"))

def words_from_eleven(js, words):
    """Accepts ElevenLabs /with-timestamps or /forced-alignment JSON; ignores any [emotion] tokens."""
    if 'words' in js and js['words'] and 'start' in js['words'][0]:
        src = [{'w': x['text'], 'start': x['start'], 'end': x['end']} for x in js['words'] if x['text'].strip() and not TAG_RE.fullmatch(x['text'].strip())]
    else:
        al = js.get('normalized_alignment') or js.get('alignment') or js
        ch = al['characters']
        s = al.get('character_start_times_seconds') or [x / 1000 for x in al['char_start_times_ms']]
        e = al.get('character_end_times_seconds') or [x / 1000 for x in al['char_end_times_ms']]
        src = []; cur = None; in_tag = False
        for c, a, b in zip(ch, s, e):
            if c == '[':
                if cur: src.append(cur); cur = None
                in_tag = True; continue
            if c == ']':
                in_tag = False; continue
            if in_tag:
                continue
            if c.strip() == '' or c in '<>':
                if cur: src.append(cur); cur = None
                continue
            if cur is None: cur = {'w': c, 'start': a, 'end': b}
            else: cur['w'] += c; cur['end'] = b
        if cur: src.append(cur)
        src = [x for x in src if norm(x['w'])]
    return match_words(words, src)

def match_words(words, src):
    out = []; j = 0
    for w in words:
        target = norm(w['w']); found = None
        for k in range(j, min(len(src), j + 8)):
            sn = norm(src[k]['w'])
            if sn == target or (target and sn.startswith(target[:4])):
                found = k; break
        if found is None and j < len(src):
            found = j
        if found is None:
            t0 = out[-1]['end'] if out else 0
            out.append({'w': w['w'], 'start': t0, 'end': t0 + .2}); continue
        out.append({'w': w['w'], 'start': src[found]['start'], 'end': src[found]['end']}); j = found + 1
    return out

def words_from_srt(path, words):
    txt = open(path, encoding='utf-8').read(); cues = []
    for b in re.split(r'\n\s*\n', txt.strip()):
        m = re.search(r'(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)', b)
        if not m: continue
        g = list(map(int, m.groups()))
        a = g[0] * 3600 + g[1] * 60 + g[2] + g[3] / 1000
        e = g[4] * 3600 + g[5] * 60 + g[6] + g[7] / 1000
        body = ' '.join(b.split('\n')[2:]) if re.match(r'^\d+$', b.split('\n')[0].strip()) else ' '.join(b.split('\n')[1:])
        toks = tokens(body); wt = [syllables(x) for x in toks]; tot = sum(wt) or 1; t = a
        for x, ww in zip(toks, wt):
            d = (e - a) * ww / tot
            cues.append({'w': x, 'start': t, 'end': t + d}); t += d
    return match_words(words, cues)

def cmd_align(proj, opt):
    st = load_story(proj); L = lines_of(st)
    words = []
    for li, l in enumerate(L):
        toks = tokens(l['spokenText'])
        for k, t in enumerate(toks):
            words.append({'w': t, 'line': li, 'lineEnd': k == len(toks) - 1})
    if not words:
        sys.exit('story has no spoken words (after removing emotion tags)')

    total = None
    if opt.get('alignment'):
        with open(opt['alignment'] if os.path.isabs(opt['alignment']) else os.path.join(proj, opt['alignment']), encoding='utf-8') as f:
            js = json.load(f)
        aligned = words_from_eleven(js, words); source = 'elevenlabs'
        if aligned:
            total = aligned[-1]['end'] + 0.25
    elif opt.get('srt'):
        aligned = words_from_srt(opt['srt'] if os.path.isabs(opt['srt']) else os.path.join(proj, opt['srt']), words)
        source = 'srt'
        if aligned:
            total = aligned[-1]['end'] + 0.25
    else:
        audio = opt.get('audio') or (next((os.path.join('audio', f) for f in sorted(os.listdir(os.path.join(proj, 'audio'))) if f.lower().startswith('vo') and f.lower().endswith(('.mp3', '.wav', '.m4a', '.ogg', '.flac', '.aac'))), None) if os.path.isdir(os.path.join(proj, 'audio')) else None)
        if not audio:
            sys.exit('no voice-over found: put it at audio/vo.mp3 or pass --audio')
        apath = audio if os.path.isabs(audio) else os.path.join(proj, audio)
        x16 = ffmpeg_decode(apath, 16000); total = len(x16) / 16000
        aligned, segs, nanch = align_by_energy(words, x16); source = 'energy'
        print(f'speech segments: {len(segs)}, anchored pauses: {nanch}/{max(0, len(segs) - 1)}')

    # If an audio file exists alongside --alignment/--srt and ffmpeg is available, read its exact duration
    audio_dir = os.path.join(proj, 'audio')
    if total is None or (opt.get('audio') and shutil.which('ffmpeg') and has_numpy()):
        ap = opt.get('audio')
        if ap:
            apath = ap if os.path.isabs(ap) else os.path.join(proj, ap)
            if os.path.exists(apath):
                total = len(ffmpeg_decode(apath, 16000)) / 16000
    void_dir = audio_dir
    del void_dir

    for w, a in zip(words, aligned):
        w.update(start=round(a['start'], 3), end=round(a['end'], 3))
    out = []
    for li, l in enumerate(L):
        ws = [w for w in words if w['line'] == li]
        if ws:
            out.append({
                'text': l['captionText'],
                'taggedText': l['rawText'],
                'emotionTags': l['emotionTags'],
                'pauseTags': l['pauseTags'],
                'start': ws[0]['start'],
                'end': ws[-1]['end'],
            })
        else:
            out.append({
                'text': l['captionText'],
                'taggedText': l['rawText'],
                'emotionTags': l['emotionTags'],
                'pauseTags': l['pauseTags'],
                'start': None,
                'end': None,
            })
    for i, o in enumerate(out):
        if o['start'] is None:
            prev_end = next((out[k]['end'] for k in range(i - 1, -1, -1) if out[k]['end'] is not None), 0)
            nxt = next((out[k]['start'] for k in range(i + 1, len(out)) if out[k]['start'] is not None), prev_end + (L[i].get('dur') or .5))
            o['start'] = prev_end; o['end'] = max(prev_end + .05, nxt)
    for i in range(1, len(out)):
        if out[i]['start'] < out[i - 1]['start'] + .05:
            out[i]['start'] = round(out[i - 1]['start'] + .05, 3)
        out[i]['end'] = max(out[i]['end'], out[i]['start'] + .05)
    save_timing(proj, out, source, total, words=[{k: w[k] for k in ('w', 'start', 'end', 'line')} for w in words])
    if source == 'energy':
        print('\nCheck the times above against the audio. For exact timing use ElevenLabs timestamps (--alignment) or an SRT (--srt).')

# ------------------------------------------------------------------ SFX library + mixer (numpy + pure-stdlib fallback)
def sfx_dirs(proj):
    return [os.path.join(proj, 'sfx'), os.path.join(SKILL, 'assets', 'sfx')]

def find_sfx(name, proj):
    for d in sfx_dirs(proj):
        if not os.path.isdir(d): continue
        files = sorted(f for f in os.listdir(d) if re.match(rf'^{re.escape(name)}(_\d+)?\.(wav|mp3|ogg|m4a|flac|aiff?)$', f, re.I))
        if files: return [os.path.join(d, f) for f in files]
    return []

def read_wav_stdlib(path, target_sr=SR):
    with wave.open(path, 'rb') as w:
        nch = w.getnchannels(); sw = w.getsampwidth(); sr = w.getframerate(); nf = w.getnframes()
        raw = w.readframes(nf)
    if sw != 2:
        raise ValueError(f'only 16-bit PCM WAV supported in stdlib fallback: {path}')
    s = array.array('h'); s.frombytes(raw)
    if nch == 2:
        mono = [0.5 * (s[i] + s[i + 1]) / 32768.0 for i in range(0, len(s), 2)]
    else:
        mono = [v / 32768.0 for v in s]
    if sr != target_sr and len(mono) > 1:
        ratio = sr / target_sr
        n_out = int(len(mono) / ratio)
        mono = [mono[min(len(mono) - 1, int(i * ratio))] for i in range(n_out)]
    return mono

def cmd_mix_stdlib(proj, opt):
    """Zero-dependency WAV SFX mixer fallback when numpy/ffmpeg are unavailable."""
    B = os.path.join(proj, 'build')
    ev_path = os.path.join(B, 'events.json'); rj = os.path.join(B, 'render.json'); inf = os.path.join(B, 'info.json')
    if not os.path.exists(ev_path): sys.exit('build/events.json missing — run: node scripts/render.mjs check <project>')
    events = json.load(open(ev_path, encoding='utf-8'))
    dur = json.load(open(rj))['duration'] if os.path.exists(rj) else json.load(open(inf))['duration']
    n = int(math.ceil(dur * SR))
    mix = [0.0] * n
    db = lambda x: 10 ** (float(x) / 20)
    cache = {}; rnd = random.Random(7); missing = set(); placed = 0
    if not opt.get('no-sfx'):
        for e in events:
            files = cache.get(e['sfx'])
            if files is None:
                paths = [p for p in find_sfx(e['sfx'], proj) if p.lower().endswith('.wav')]
                files = [read_wav_stdlib(p) for p in paths]
                cache[e['sfx']] = files
            if not files:
                missing.add(e['sfx']); continue
            x = files[rnd.randrange(len(files))]
            start = int(e['t'] * SR)
            g = float(e.get('gain', 1)) * db(opt.get('sfx-db', 0)) * 0.72
            for k in range(min(len(x), max(0, n - start))):
                mix[start + k] += x[k] * g
            placed += 1
    peak = max((abs(v) for v in mix), default=0.0) + 1e-9
    scale = min(1.0, 0.89 / peak) if peak > 0.89 else 1.0
    out_wav = os.path.join(B, 'mix.wav')
    pcm = array.array('h')
    for v in mix:
        q = max(-32767, min(32767, int(v * scale * 32767)))
        pcm.append(q); pcm.append(q)
    with wave.open(out_wav, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    if not opt.get('no-music') and music_candidates(proj, opt):
        print('warning: background music needs numpy + ffmpeg; this fallback mix has NO music (run scripts/setup.sh)')
    print(f'SFX: {placed} placed' + (f'; no WAV for: {", ".join(sorted(missing))}' if missing else ''))
    print(f'mix: build/mix.wav ({dur:.2f}s, pure-stdlib fallback; install numpy+ffmpeg for VO MP3/loudnorm)')

# ------------------------------------------------------------------ background music (voice-first mix)
MUSIC_EXT = ('.mp3', '.wav', '.m4a', '.aac', '.ogg', '.flac', '.aif', '.aiff')
MUSIC_PAUSE_LU = 8.0       # music sits this far under the voice in pauses (slightly noticeable)
MUSIC_SPEECH_LU = 18.0     # ...and this far under it while the narrator speaks
MUSIC_SOLO_LUFS = -20.0    # level when there is no voice-over
MUSIC_DB_REF = -20.0       # --music-db is a trim around this value (-24 = 4 dB quieter)

def default_music():
    """assets/music/default.<ext> if present, else the first audio file in assets/music/."""
    d = os.path.join(SKILL, 'assets', 'music')
    if not os.path.isdir(d): return None
    files = sorted((f for f in os.listdir(d) if f.lower().endswith(MUSIC_EXT) and not f.startswith('.')),
                   key=lambda f: (os.path.splitext(f)[0].lower() != 'default', f.lower()))
    return os.path.join(d, files[0]) if files else None

def music_candidates(proj, opt):
    """Priority: --no-music > --music > <project>/audio/music.mp3 > built-in default."""
    if opt.get('no-music'): return []
    out = []
    cli = opt.get('music')
    if cli is True:
        print('warning: --music needs a file path; ignoring it')
    elif cli:
        if not os.path.isabs(cli) and not os.path.exists(cli): cli = os.path.join(proj, cli)
        out.append(('--music', cli))
    local = os.path.join(proj, 'audio', 'music.mp3')
    if os.path.exists(local): out.append(('project', local))
    if default_music(): out.append(('built-in default', default_music()))
    return out

def lufs(x):
    """Integrated loudness (EBU R128) of a float32 mono or stereo array; None if unmeasurable."""
    ch = 1 if x.ndim == 1 else x.shape[1]
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', 'pipe:0',
                        '-af', 'ebur128', '-f', 'null', '-'], input=x.astype('<f4').tobytes(), capture_output=True, check=True)
    found = re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr.decode('utf-8', 'ignore'))
    val = float(found[-1]) if found else None
    return val if val is not None and val > -69 else None

def repair_glitches(m, path):
    """Damaged MP3 frames decode as huge spikes. Dip those spots briefly instead of playing a bang."""
    np = need_numpy()
    bad = np.nonzero(~(np.abs(m).max(axis=1) <= 1.5))[0]
    if not len(bad): return m
    m = np.nan_to_num(m); pad, ramp = int(SR * 0.05), int(SR * 0.03)
    gain = np.ones(len(m), dtype=np.float32)
    spots = np.split(bad, np.nonzero(np.diff(bad) > pad * 2)[0] + 1)
    for spot in spots:
        a, b = max(0, spot[0] - pad), min(len(m), spot[-1] + pad)
        gain[a:b] = 0
        k = min(ramp, a); gain[a - k:a] = np.minimum(gain[a - k:a], np.linspace(1, 0, k))
        k = min(ramp, len(m) - b); gain[b:b + k] = np.minimum(gain[b:b + k], np.linspace(0, 1, k))
        print(f'warning: damaged audio in {os.path.basename(path)} near {a / SR:.1f}s was muted for {(b - a) / SR:.2f}s')
    return np.clip(m * gain[:, None], -1, 1)

def load_music(proj, opt):
    """First usable candidate as (stereo array, loudness, source, path); bad files warn and fall through."""
    for source, path in music_candidates(proj, opt):
        if not os.path.isfile(path):
            print(f'warning: {source} music not found: {path}'); continue
        if not path.lower().endswith(MUSIC_EXT):
            print(f'warning: unsupported music format ({source}): {path}; use one of {", ".join(MUSIC_EXT)}'); continue
        try:
            m = repair_glitches(ffmpeg_decode(path, mono=False), path)
            level = lufs(m) if len(m) >= SR else None
        except (subprocess.CalledProcessError, ValueError):
            print(f'warning: cannot decode {source} music: {path}'); continue
        if level is None:
            print(f'warning: {source} music is silent or shorter than 1 s: {path}'); continue
        return m, level, source, path
    return None

def loop_music(m, n, xfade_s=2.0):
    """Trim edge silence, then repeat with an equal-power crossfade until exactly n samples."""
    np = need_numpy()
    a = np.abs(m).max(axis=1)
    loud = np.nonzero(a > max(float(a.max()) * 0.006, 1e-4))[0]   # about -44 dB under peak
    if len(loud): m = m[loud[0]:loud[-1] + 1]
    if len(m) >= n: return m[:n].copy()
    hop = SR // 2                                                 # looping: cut a fade-out ending, else each repeat dips
    lv = np.array([np.sqrt(np.mean(m[i:i + hop] ** 2)) for i in range(0, len(m), hop)])
    full = np.nonzero(lv > np.median(lv) * 0.5)[0]                # within 6 dB of typical level
    if len(full): m = m[:max((int(full[-1]) + 1) * hop, len(m) // 2)]
    if len(m) >= n: return m[:n].copy()
    f = min(int(SR * xfade_s), len(m) // 4)
    t = np.linspace(0, np.pi / 2, f, dtype=np.float32)[:, None]
    up, down = np.sin(t), np.cos(t)
    step = len(m) - f
    out = np.zeros((n + len(m), 2), dtype=np.float32)
    for k, start in enumerate(range(0, n, step)):
        seg = m.copy()
        if k: seg[:f] *= up
        seg[-f:] *= down
        out[start:start + len(seg)] += seg
    return out[:n]

def duck_envelope(vo, n, pause_gain_db, speech_gain_db, attack=0.25, release=0.6, min_gap=0.35):
    """Per-sample music gain (dB). Ramps down before speech starts and eases up after it ends."""
    np = need_numpy(); hop = SR // 100
    v = np.zeros(n, dtype=np.float32); v[:min(n, len(vo))] = vo[:n]
    rms = np.array([np.sqrt(np.mean(v[i:i + hop] ** 2)) for i in range(0, n, hop)])
    db_ = 20 * np.log10(rms + 1e-9)
    top = np.percentile(db_, 95); floor = np.percentile(db_, 10)
    thr = max(top - 32, min(floor + 8, top - 18))   # adapts to quiet or noisy recordings
    on = db_ > thr
    idx = np.nonzero(on)[0]
    for a, b in zip(idx[:-1], idx[1:]):              # gaps between words do not count as pauses
        if 1 < b - a <= int(min_gap * 100): on[a:b] = True
    depth = pause_gain_db - speech_gain_db
    env = np.full(len(on), pause_gain_db, dtype=np.float64)
    down = depth / (attack * 100); up = depth / (release * 100)
    env[on] = speech_gain_db
    for i in range(len(env) - 2, -1, -1): env[i] = min(env[i], env[i + 1] + down)   # look-ahead attack
    for i in range(1, len(env)): env[i] = min(env[i], env[i - 1] + up)              # release
    k = np.hanning(11); k /= k.sum()                                                # round the corners
    env = np.convolve(np.pad(env, 5, mode='edge'), k, mode='valid')
    return np.interp(np.arange(n), np.arange(len(env)) * hop + hop // 2, env)

def build_music_bed(track, n, vo, opt):
    np = need_numpy(); m, level, source, path = track
    bed = loop_music(m, n)
    trim = float(opt.get('music-db', MUSIC_DB_REF)) - MUSIC_DB_REF
    voice = lufs(vo) if vo is not None else None
    if voice is not None:
        gain = duck_envelope(vo, n, voice - MUSIC_PAUSE_LU - level + trim, voice - MUSIC_SPEECH_LU - level + trim)
        bed *= (10 ** (gain / 20)).astype(np.float32)[:, None]
    else:
        bed *= 10 ** ((MUSIC_SOLO_LUFS - level + trim) / 20)
    ramp = lambda k: (0.5 - 0.5 * np.cos(np.linspace(0, np.pi, k))).astype(np.float32)[:, None]
    fin = min(int(SR * 1.0), n // 4); fout = min(int(SR * 1.5), n // 4)
    bed[:fin] *= ramp(fin); bed[n - fout:] *= ramp(fout)[::-1]
    print(f'music: {path} ({source}; ' + ('ducked under voice' if voice is not None else 'no voice-over, steady level') + ')')
    return bed

def master_with_music(mix, B, target=-14.0):
    """Static gain + peak limiter. Dynamic loudnorm would pump the music up in pauses and undo the ducking."""
    np = need_numpy(); n = len(mix)
    mix = mix * min(1.0, 0.98 / (float(np.abs(mix).max()) + 1e-9))
    raw = os.path.join(B, 'mix_raw.wav'); write_wav(raw, mix)
    out = os.path.join(B, 'mix.wav')
    level = lufs(mix); gain = 0.0 if level is None else target - level
    for _ in range(2):   # second pass makes up what the limiter removed
        af = (f'volume={gain:.3f}dB,aresample=176400,alimiter=limit=0.84:attack=5:release=80:level=false,'
              f'aresample={SR},apad,atrim=end_sample={n}')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', raw, '-af', af, '-c:a', 'pcm_s16le', out], check=True)
        got = lufs(ffmpeg_decode(out, mono=False))
        if got is None or abs(target - got) < 0.3: break
        gain += target - got

def cmd_mix(proj, opt):
    if not has_numpy() or not shutil.which('ffmpeg'):
        print('note: numpy or ffmpeg missing — using pure-stdlib WAV SFX mixer fallback')
        return cmd_mix_stdlib(proj, opt)
    np = need_numpy(); B = os.path.join(proj, 'build')
    ev_path = os.path.join(B, 'events.json'); rj = os.path.join(B, 'render.json'); inf = os.path.join(B, 'info.json')
    if not os.path.exists(ev_path): sys.exit('build/events.json missing — run: node scripts/render.mjs check <project>')
    events = json.load(open(ev_path, encoding='utf-8'))
    dur = json.load(open(rj))['duration'] if os.path.exists(rj) else json.load(open(inf))['duration']
    n = int(math.ceil(dur * SR)) + SR // 2; mix = np.zeros(n, dtype=np.float32)
    db = lambda x: 10 ** (float(x) / 20)
    vo = None
    vo_path = opt.get('vo') or (next((os.path.join(proj, 'audio', f) for f in sorted(os.listdir(os.path.join(proj, 'audio'))) if f.lower().startswith('vo') and f.lower().endswith(('.mp3', '.wav', '.m4a', '.ogg', '.flac', '.aac'))), None) if os.path.isdir(os.path.join(proj, 'audio')) else None)
    if vo_path and not opt.get('no-vo'):
        vo = ffmpeg_decode(vo_path) * db(opt.get('vo-db', 0)); vo = vo[:n]; mix[:len(vo)] += vo
        print(f'VO: {os.path.relpath(vo_path, proj)} ({len(vo) / SR:.2f}s)')
    cache = {}; rnd = random.Random(7); missing = set(); placed = 0
    if not opt.get('no-sfx'):
        for e in events:
            files = cache.get(e['sfx'])
            if files is None:
                paths = find_sfx(e['sfx'], proj); files = [ffmpeg_decode(p) for p in paths]; cache[e['sfx']] = files
            if not files: missing.add(e['sfx']); continue
            x = files[rnd.randrange(len(files))]
            if len(files) == 1 and e['sfx'] in ('clap', 'pop_small', 'blip', 'tick'):
                r = rnd.uniform(.93, 1.07); x = np.interp(np.arange(0, len(x), r), np.arange(len(x)), x).astype(np.float32)
            i = int(e['t'] * SR); g = float(e.get('gain', 1)) * db(opt.get('sfx-db', 0)) * (0.55 if vo is not None else 0.8)
            seg = x[:max(0, n - i)] * g; mix[i:i + len(seg)] += seg; placed += 1
    print(f'SFX: {placed} placed' + (f'; no file for: {", ".join(sorted(missing))}' if missing else ''))
    out = os.path.join(B, 'mix.wav')
    track = load_music(proj, opt)
    if track:
        r = json.load(open(rj)) if os.path.exists(rj) else {}
        video = r['frames'] / r['fps'] if r.get('frames') and r.get('fps') else dur
        total = int(round(video * SR))
        voice = vo[:total] if vo is not None else None
        fx = np.zeros(total, dtype=np.float32); fx[:min(total, len(mix))] = mix[:total]
        master_with_music(build_music_bed(track, total, voice, opt) + fx[:, None], B)
        print(f'mix: build/mix.wav ({video:.2f}s stereo, -14 LUFS target, peak limited)')
        return
    if not opt.get('no-music'): print('warning: no usable background music; mixing without it')
    peak = np.max(np.abs(mix)) + 1e-9
    if peak > .98: mix = np.tanh(mix * 1.1) / np.tanh(1.1)
    raw = os.path.join(B, 'mix_raw.wav'); write_wav(raw, mix[:int(dur * SR)])
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', raw, '-af', 'loudnorm=I=-14:TP=-1.0:LRA=11', '-ar', str(SR), out], check=True)
    print(f'mix: build/mix.wav ({dur:.2f}s, normalized to -14 LUFS)')

def cmd_encode(proj, opt):
    B = os.path.join(proj, 'build'); rj = json.load(open(os.path.join(B, 'render.json')))
    frames = os.path.join(B, 'frames'); count = len([f for f in os.listdir(frames) if f.endswith('.jpg')])
    if count < rj['frames']: sys.exit(f'only {count}/{rj["frames"]} frames rendered — run render.mjs frames again first')
    st = load_story(proj); title = re.sub(r'[^\w-]+', '_', st.get('title', 'short')).strip('_').lower() or 'short'
    out = opt.get('out') or os.path.join(proj, 'out', f'{title}.mp4'); os.makedirs(os.path.dirname(out), exist_ok=True)
    cmd = ['ffmpeg', '-v', 'error', '-y', '-framerate', str(rj['fps']), '-i', os.path.join(frames, '%05d.jpg')]
    mix = os.path.join(B, 'mix.wav'); audio = os.path.exists(mix) and not opt.get('no-audio')
    if audio: cmd += ['-i', mix]
    cmd += ['-c:v', 'libx264', '-preset', opt.get('preset', 'medium'), '-crf', str(opt.get('crf', 18)), '-pix_fmt', 'yuv420p', '-movflags', '+faststart']
    if audio: cmd += ['-c:a', 'aac', '-b:a', '192k', '-shortest']
    cmd += [out]; subprocess.run(cmd, check=True)
    print(f'video: {out}  ({rj["width"]}x{rj["height"]} @ {rj["fps"]}fps, {rj["duration"]:.2f}s, audio: {"yes" if audio else "no"})')

def main():
    if len(sys.argv) < 2: print(__doc__); return
    cmd = sys.argv[1]; pos, opt = args_of(sys.argv[2:])
    if cmd == 'sfx-pack':
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import sfx_synth
        sfx_synth.build(opt.get('out') or os.path.join(SKILL, 'assets', 'sfx')); return
    if not pos: print(__doc__); return
    proj = os.path.abspath(pos[0])
    {'init': lambda: cmd_init(proj), 'script': lambda: cmd_script(proj), 'estimate': lambda: cmd_estimate(proj, opt), 'align': lambda: cmd_align(proj, opt),
     'mix': lambda: cmd_mix(proj, opt), 'encode': lambda: cmd_encode(proj, opt)}.get(cmd, lambda: print(__doc__))()

if __name__ == '__main__': main()
