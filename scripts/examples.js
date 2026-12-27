// English example sentences are in examples/en.json (with meaning-specific overrides in examples/other-meanings.json).
// English phrase/collocation example sentences live in examples/phrases.json (displayed on the typing page; skipped in Sentence mode).
// Japanese JLPT examples live in examples/ja.json (keyed by "name\tnotation" to separate homophones).
// AI-generated collocations & memory tips live in examples/notes.json (and c/m in examples/ja.json), served lazily from /notes/.
// The app downloads only the files of the dictionary in use. See examples/README.md.
const { listDictionaries, readJson, readWords } = require('./dictionaries')
const { generatedFilesPlugin } = require('./generatedFiles')

const LIBRARY = 'examples/en.json'
const OTHER_MEANINGS = 'examples/other-meanings.json'
const PHRASES = 'examples/phrases.json'
const NOTES = 'examples/notes.json'
const JA_LIBRARY = 'examples/ja.json'

const KANA_IDS = new Set(['japanese-hiragana', 'japanese-katakana'])
/** Dictionaries whose phrase meanings have been verified for examples/phrases.json (pilot scope). */
const PHRASE_DICT_IDS = new Set([
  'phrasal-verbs-core',
  'golden-collocations',
  'academic-paper-writing',
  'finance-accounting-core',
  'product-design-growth',
  'legal-contracts-compliance',
  'travel-survival-english',
  'study-abroad-campus-life',
  'health-clinic-fitness',
  'global-media-idioms',
  'security-devsecops-arch',
  'ai-llm-agent',
  'modern-fullstack-cloud',
  'cet-phrases',
  'kaoyan-phrases',
  'ielts-phrases',
  'senior-phrases',
  'junior-phrases',
  'job-interview-career',
  'cross-border-ecommerce',
  '2025KaoYanHongBaoShu',
  'Common-Phrases-FCE-Unofficial',
  'Common-Phrases-PTE-Unofficial',
  'DuckCircle_IELTS',
  'English_II',
  'IELTS-807',
  'IELTSKingLu807',
  'IELTSXDF7000',
  'IELTS_tinglichangjing',
  'Oxford3000',
  'Oxford5000',
  'SHjuniormiddleOxford',
  'TOEIC',
  'adult-bachelor-english',
  'bec-higher',
  'bec-preliminary',
  'bec-vantage',
  'bec3',
  'bnu-2024-ba1',
  'bnu-2024-ba2',
  'bnu-2024-jiu1',
  'bnu-2024-liu1',
  'bnu-2024-qi1',
  'bnu-2024-qi2',
  'bnu-2024-san1',
  'bnu-2024-san2',
  'bnu-2024-si1',
  'bnu-2024-si2',
  'bnu-2024-wu1',
  'fltrp-2024-ba1',
  'fltrp-2024-ba2',
  'fltrp-2024-jiu1',
  'fltrp-2024-liu1',
  'fltrp-2024-qi1',
  'fltrp-2024-qi2',
  'fltrp-2024-san1',
  'fltrp-2024-san2',
  'fltrp-2024-si1',
  'fltrp-2024-si2',
  'fltrp-2024-wu1',
  'gaokao3500',
  'hujiao-2024-ba1',
  'hujiao-2024-ba2',
  'hujiao-2024-jiu1',
  'hujiao-2024-liu1',
  'hujiao-2024-qi1',
  'hujiao-2024-qi2',
  'hujiao-2024-san1',
  'hujiao-2024-san2',
  'hujiao-2024-si1',
  'hujiao-2024-si2',
  'hujiao-2024-wu1',
  'ieltsWang11',
  'ieltsWang5',
  'jijiao-2024-ba2',
  'jijiao-2024-jiu1',
  'jijiao-2024-liu1',
  'jijiao-2024-qi2',
  'jijiao-2024-san1',
  'jijiao-2024-san2',
  'jijiao-2024-si1',
  'jijiao-2024-si2',
  'jijiao-2024-wu1',
  'kaoyan-exam-words',
  'kaoyan-outline',
  'ket',
  'minjiao-2024-liu1',
  'minjiao-2024-san1',
  'minjiao-2024-san2',
  'minjiao-2024-si1',
  'minjiao-2024-si2',
  'minjiao-2024-wu1',
  'nce-new-1',
  'nce-new-2',
  'nce-new-3',
  'nce-new-4',
  'nce1',
  'nce2',
  'nce3',
  'nce4',
  'pep-2024-ba1',
  'pep-2024-ba2',
  'pep-2024-jiu1',
  'pep-2024-liu1',
  'pep-2024-qi1',
  'pep-2024-qi2',
  'pep-2024-san1',
  'pep-2024-san2',
  'pep-2024-si1',
  'pep-2024-si2',
  'pep-2024-wu1',
  'pet-2024',
  'renai-2024-ba1',
  'renai-2024-ba2',
  'renai-2024-jiu1',
  'renai-2024-qi1',
  'renai-2024-qi2',
  'self-study_English3',
  'self-taught-english1',
  'senior-words-shuffled',
  'tingshuokaoshi',
  'toeic-3500',
  'yilin-2024-ba1',
  'yilin-2024-ba2',
  'yilin-2024-jiu1',
  'yilin-2024-liu1',
  'yilin-2024-qi1',
  'yilin-2024-qi2',
  'yilin-2024-san1',
  'yilin-2024-san2',
  'yilin-2024-si1',
  'yilin-2024-si2',
  'yilin-2024-wu1',
  'zhongkaohexin',
])

const listEnglishDictionaries = () => listDictionaries().filter(({ language }) => language === 'en')
const listPhraseDictionaries = () => listEnglishDictionaries().filter(({ id }) => PHRASE_DICT_IDS.has(id))
const listJapaneseDictionaries = () =>
  listDictionaries().filter(({ id, language }) => (language === 'romaji' || language === 'ja') && !KANA_IDS.has(id))

/** Stable lookup key for Japanese dictionaries (romaji + notation), avoiding homophone collisions. */
const jaWordKey = ({ name, notation }) => `${(name || '').trim()}\t${(notation || '').trim()}`

/** What identifies a meaning: its Chinese characters, so parts of speech and punctuation do not matter. */
const meaningKey = (trans) => {
  const text = [].concat(trans || []).join('；')
  return text.replace(/[^\u4e00-\u9fff]/g, '') || text.trim()
}

/** The sentence that fits a word or phrase as the dictionary explains it, or nothing. */
const pickExample = (library, otherMeanings, phrases, { name, trans }) => {
  const key = meaningKey(trans)
  const other =
    Object.hasOwn(otherMeanings, name) && otherMeanings[name].find((meaning) => meaning.for.some((text) => meaningKey(text) === key))
  if (other) {
    const { for: _, ...example } = other
    return example.en ? example : undefined
  }
  if (Object.hasOwn(library, name)) return library[name]
  if (phrases && Object.hasOwn(phrases, name)) {
    const phrase = phrases[name]
    const phraseOther = phrase.other?.find((meaning) => meaning.for.some((text) => meaningKey(text) === key))
    if (phraseOther) {
      const { for: _, ...example } = phraseOther
      return example.en ? example : undefined
    }
    const { other: _, ...example } = phrase
    return example.en ? example : undefined
  }
  return undefined
}

/** The examples of the words of an English dictionary, as JSON, or nothing when no word has one. */
const pickExamples = (library, otherMeanings, phrases, { url }) => {
  const examples = new Map()
  readWords(url).forEach((word) => {
    const example = pickExample(library, otherMeanings, phrases, word)
    // A word that is listed with several meanings has one example at most, which has to fit all of them.
    const fits = !examples.has(word.name) || JSON.stringify(examples.get(word.name)) === JSON.stringify(example)
    examples.set(word.name, fits ? example : undefined)
  })
  const json = JSON.stringify(Object.fromEntries(examples))
  return json === '{}' ? undefined : json
}

/** Resolve a Japanese entry in jaLibrary, preferring a meaning-specific `other` override when matched. */
const resolveJapaneseEntry = (jaLibrary, word) => {
  const key = jaWordKey(word)
  if (!Object.hasOwn(jaLibrary, key)) return undefined
  const item = jaLibrary[key]
  if (!item) return undefined
  if (Array.isArray(item.other)) {
    const mk = meaningKey(word.trans)
    const matched = item.other.find((o) => o.for.some((text) => meaningKey(text) === mk))
    if (matched) return matched
  }
  return item
}

/** The examples of a Japanese dictionary, keyed by "name\tnotation", or nothing when no word has one. */
const pickJapaneseExamples = (jaLibrary, { url }) => {
  const examples = new Map()
  readWords(url).forEach((word) => {
    const key = jaWordKey(word)
    const item = resolveJapaneseEntry(jaLibrary, word)
    if (!item || !item.ja || !item.zh) return
    examples.set(key, { en: '', ja: item.ja, zh: item.zh })
  })
  const json = JSON.stringify(Object.fromEntries(examples))
  return json === '{}' ? undefined : json
}

/** Per-dictionary collocations & memory tips for English/Coder dictionaries (includes phrases without examples). */
const pickEnglishNotes = (notes, { url }) => {
  const picked = new Map()
  readWords(url).forEach((word) => {
    const key = (word.name || '').trim().toLowerCase()
    if (!key || !Object.hasOwn(notes, key)) return
    const item = notes[key]
    if (!item || (!(item.c && item.c.length > 0) && !item.m)) return
    picked.set(word.name, item)
  })
  const json = JSON.stringify(Object.fromEntries(picked))
  return json === '{}' ? undefined : json
}

/** Per-dictionary collocations & usage notes for Japanese dictionaries, keyed by "name\tnotation". */
const pickJapaneseNotes = (jaLibrary, { url }) => {
  const picked = new Map()
  readWords(url).forEach((word) => {
    const key = jaWordKey(word)
    const item = resolveJapaneseEntry(jaLibrary, word)
    if (!item) return
    const note = {}
    if (item.c && item.c.length > 0) note.c = item.c
    if (item.m) note.m = item.m
    if (note.c || note.m) picked.set(key, note)
  })
  const json = JSON.stringify(Object.fromEntries(picked))
  return json === '{}' ? undefined : json
}

/** Vite plugin that serves lean /examples/<dictionary id>.<version>.json, and tells the app the version. */
const examplesPlugin = () => {
  const library = readJson(LIBRARY)
  const otherMeanings = readJson(OTHER_MEANINGS)
  const phrases = readJson(PHRASES)
  const jaLibrary = readJson(JA_LIBRARY)
  const files = new Map()
  const without = []

  const allDicts = listDictionaries()
  const englishAndCoder = allDicts.filter(({ id, language }) => language === 'en' || id === 'coder')
  englishAndCoder.forEach((dictionary) => {
    // Only apply phrase examples to verified pilot dictionaries so polysemous phrasal verbs never mismatch other dicts.
    const dictPhrases = PHRASE_DICT_IDS.has(dictionary.id) ? phrases : undefined
    const json = pickExamples(library, otherMeanings, dictPhrases, dictionary)
    if (json) files.set(dictionary.id, json)
    else without.push(dictionary.id)
  })

  listJapaneseDictionaries().forEach((dictionary) => {
    const json = pickJapaneseExamples(jaLibrary, dictionary)
    if (json) files.set(dictionary.id, json)
    else without.push(dictionary.id)
  })

  return generatedFilesPlugin('examples', files, (version) => ({ EXAMPLES: JSON.stringify({ version, without }) }))
}

/** Vite plugin that serves lazy-loaded /notes/<dictionary id>.<version>.json for collocations & memory tips. */
const notesPlugin = () => {
  const notes = readJson(NOTES)
  const jaLibrary = readJson(JA_LIBRARY)
  const files = new Map()
  const without = []

  const allDicts = listDictionaries()
  const englishAndCoder = allDicts.filter(({ id, language }) => language === 'en' || id === 'coder')
  englishAndCoder.forEach((dictionary) => {
    const json = pickEnglishNotes(notes, dictionary)
    if (json) files.set(dictionary.id, json)
    else without.push(dictionary.id)
  })

  listJapaneseDictionaries().forEach((dictionary) => {
    const json = pickJapaneseNotes(jaLibrary, dictionary)
    if (json) files.set(dictionary.id, json)
    else without.push(dictionary.id)
  })

  return generatedFilesPlugin('notes', files, (version) => ({ WORD_NOTES: JSON.stringify({ version, without }) }))
}

module.exports = {
  LIBRARY,
  OTHER_MEANINGS,
  PHRASES,
  NOTES,
  JA_LIBRARY,
  jaWordKey,
  meaningKey,
  listEnglishDictionaries,
  listPhraseDictionaries,
  listJapaneseDictionaries,
  examplesPlugin,
  notesPlugin,
}
