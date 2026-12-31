// What Epic Cut is built with, for the screen "About and licences". The only place where names of models and libraries are shown.
// `packs`: npm packages it stands for ("*" at the end: all that begin so). tests/plainwords.test.ts checks that none is missing.
export interface Credit { name: string; by?: string; use: string; licence: string; packs?: string[] }
const APACHE = 'Apache 2.0', OFL = 'SIL Open Font License 1.1';
export const CREDITS: { title: string; items: Credit[] }[] = [
  { title: 'Models', items: [
    { name: 'EdgeTAM', by: 'Meta', use: 'Remove BG', licence: APACHE },
    { name: 'Selfie segmenter', by: 'Google MediaPipe', use: 'Remove background, quick', licence: APACHE },
    { name: 'Face, body and hand landmarks', by: 'Google MediaPipe', use: 'Tracking', licence: APACHE },
    { name: 'YuNet', by: 'Shiqi Yu', use: 'Follow, faces', licence: 'MIT' },
    { name: 'VitTrack', by: 'OpenCV', use: 'Follow, objects', licence: APACHE },
    { name: 'TinyASR', by: 'Telegram', use: 'Captions in Kannada, Tamil, Telugu, Malayalam, Hindi and English', licence: APACHE },
    { name: 'YODAS v3', by: 'ESPnet', use: 'Recorded talk that taught TinyASR', licence: 'CC BY 3.0' },
    { name: 'Silero VAD', by: 'Silero Team', use: 'Finding speech for captions', licence: 'MIT' },
    { name: 'Omnilingual ASR CTC 300M', by: 'Meta', use: 'Captions in Indian languages', licence: APACHE },
    { name: 'Whisper base.en', by: 'OpenAI', use: 'Captions in English', licence: APACHE },
    { name: 'Sangraha', by: 'AI4Bharat', use: 'Spelling in captions', licence: 'CC BY 4.0' },
    { name: 'Goldfish kan_knda_1000mb', by: 'the Goldfish authors', use: 'Judging whole sentences in Kannada captions', licence: APACHE },
    { name: 'SPRING-INX', by: 'SPRING Lab, IIT Madras', use: 'Recorded talk that taught the Kannada captions', licence: 'CC BY 4.0' },
    { name: 'FLEURS', by: 'Google', use: 'Recorded reading that taught the Kannada captions', licence: 'CC BY 4.0' },
    { name: 'MILE Kannada speech corpus', by: 'MILE Lab, IISc Bangalore, with the Department of Kannada and Culture', use: 'Recorded reading that taught the Kannada captions', licence: 'CC BY 2.0' },
    { name: 'Simple Voice Questions', by: 'Google', use: 'Recorded questions that taught the Kannada captions', licence: 'CC BY 4.0' },
    { name: 'Aksharantar', by: 'AI4Bharat', use: 'English words in Kannada letters', licence: 'CC0 and CC BY' },
    { name: 'RNNoise', by: 'Jean-Marc Valin, Mozilla and the Xiph.Org Foundation', use: 'Reduce noise', licence: 'BSD 3-Clause' },
    { name: 'PP-OCRv4 and PP-OCRv5', by: 'PaddleOCR', use: 'Texts in a video', licence: `${APACHE}, package MIT`, packs: ['@gutenye/ocr-models'] },
    { name: 'Tesseract language data', by: 'Tesseract OCR', use: 'Texts in a video, Indian scripts', licence: `${APACHE}, package MIT`, packs: ['@tesseract.js-data/*'] },
  ] },
  { title: 'Libraries', items: [
    { name: 'React', by: 'Meta', use: 'Screens', licence: 'MIT', packs: ['react', 'react-dom'] },
    { name: 'Mediabunny and its AAC encoder', by: 'Vanilagy', use: 'Reading and writing videos', licence: 'MPL 2.0', packs: ['mediabunny', '@mediabunny/aac-encoder'] },
    { name: 'ONNX Runtime Web', by: 'Microsoft', use: 'Runs the models', licence: 'MIT', packs: ['onnxruntime-web'] },
    { name: 'Tesseract core', by: 'Tesseract.js', use: 'Texts in a video', licence: APACHE, packs: ['tesseract.js-core'] },
    { name: 'SCOWL word list', by: 'Kevin Atkinson', use: 'Spelling in English', licence: 'its own free licence' },
  ] },
  { title: 'Pictures', items: [
    { name: 'Photos on the filter cards', by: 'their photographers, by way of Wikimedia Commons; each one is listed in previews/sources.json', use: 'Filters', licence: 'CC0 1.0' },
    { name: 'Photo of the hills on the first screen', by: 'a photographer of Wikimedia Commons', use: 'Shown until the first project is made', licence: 'CC0 1.0' },
    { name: 'Photos of the effects and transitions', by: 'photographers of Wikimedia Commons', use: 'Pictures in the pickers, cut out and set on plain grounds', licence: 'CC0 1.0' },
  ] },
  { title: 'Fonts', items: [
    { name: 'Permanent Marker', by: 'Font Diner', use: 'Text', licence: APACHE, packs: ['@fontsource/permanent-marker'] },
    { name: 'Special Elite, Rock Salt', by: 'Astigmatic, Sideshow', use: 'Text', licence: APACHE },
    { name: 'All other fonts that come with the app', by: 'their authors, by way of Fontsource; Junicode from its own repository', use: 'Text', licence: OFL, packs: ['@fontsource/*', '@fontsource-variable/*'] },
  ] },
];
