// What Epic Cut is built with, for the screen "About and licences". The only place where names of models and libraries are shown.
// `packs`: npm packages it stands for ("*" at the end: all that begin so). tests/plainwords.test.ts checks that none is missing.
export interface Credit { name: string; by?: string; use: string; licence: string; packs?: string[] }
const APACHE = 'Apache 2.0', OFL = 'SIL Open Font License 1.1';
export const CREDITS: { title: string; items: Credit[] }[] = [
  { title: 'Models', items: [
    { name: 'EdgeTAM', by: 'Meta', use: 'Cut out', licence: APACHE },
    { name: 'Selfie segmenter', by: 'Google MediaPipe', use: 'Remove background, quick', licence: APACHE },
    { name: 'Face, body and hand landmarks', by: 'Google MediaPipe', use: 'Follow', licence: APACHE },
    { name: 'YuNet', by: 'Shiqi Yu', use: 'Follow, faces', licence: 'MIT' },
    { name: 'VitTrack', by: 'OpenCV', use: 'Follow, objects', licence: APACHE },
    { name: 'Omnilingual ASR CTC 300M', by: 'Meta', use: 'Captions in Indian languages', licence: APACHE },
    { name: 'Whisper base.en', by: 'OpenAI', use: 'Captions in English', licence: APACHE },
    { name: 'Sangraha', by: 'AI4Bharat', use: 'Spelling in captions', licence: 'CC BY 4.0' },
    { name: 'Goldfish kan_knda_1000mb', by: 'the Goldfish authors', use: 'Judging whole sentences in Kannada captions', licence: APACHE },
    { name: 'SPRING-INX', by: 'SPRING Lab, IIT Madras', use: 'Recorded talk that taught the Kannada captions', licence: 'CC BY 4.0' },
    { name: 'FLEURS', by: 'Google', use: 'Recorded reading that taught the Kannada captions', licence: 'CC BY 4.0' },
    { name: 'Aksharantar', by: 'AI4Bharat', use: 'English words in Kannada letters', licence: 'CC0 and CC BY' },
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
  { title: 'Fonts', items: [
    { name: 'Permanent Marker', by: 'Font Diner', use: 'Text', licence: APACHE, packs: ['@fontsource/permanent-marker'] },
    { name: 'Special Elite, Rock Salt', by: 'Astigmatic, Sideshow', use: 'Text', licence: APACHE },
    { name: 'All other fonts that come with the app', by: 'their authors, by way of Fontsource; Junicode from its own repository', use: 'Text', licence: OFL, packs: ['@fontsource/*', '@fontsource-variable/*'] },
  ] },
  { title: 'Pictures in the pickers', items: [ // where each is from and what was changed: docs/preview-footage.md
    { name: 'Two filmed people', by: 'Intel, sample-videos', use: 'Loops of effects and filters; cut, brightened, other backdrop', licence: 'CC BY 4.0' },
    { name: 'Surfer girl; Squamish Kite Surfers 2', by: 'João Trindade; andy_c (Flickr)', use: 'Loops; cropped and moved', licence: 'CC BY 2.0' },
    { name: 'Two lovely hikerettes checking out Twin Peaks; Palace of Westminster at night', by: 'Frank Kovalchek; mrdoubtfire (Flickr)', use: 'Loops; cropped and moved', licence: 'CC BY 2.0' },
    { name: 'Latte with a dsign; Strawberry Pancakes; God could not be everywhere…', by: 'Joanna Bourne; Rain Rannu; Pratik Kadam (Flickr)', use: 'Loops; cropped and moved', licence: 'CC BY 2.0' },
    { name: 'Matabuey, flower and fruit and various stages of ripeness', by: 'U.S. Fish and Wildlife Service Southeast Region (Flickr)', use: 'Loop; cropped and moved', licence: 'CC BY 2.0' },
  ] },
];
