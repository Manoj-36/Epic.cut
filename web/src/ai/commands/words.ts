// The word list: which everyday words stand for which idea. One line per idea, phrases parted by |.
// Several languages share the ideas, so the rules in understand.ts never see a language.
// In Indian scripts an entry also matches words that begin with it, because endings carry the grammar (ವಿಡಿಯೋ, ವಿಡಿಯೋವನ್ನು).
// In Latin letters a star does the same (serisu*). A question mark marks a word that only counts when
// the sentence clearly is in that language, because it is also English or very short (is?, ye?).

const EN = `
and: and|then|also|plus|after that|and then|and also|next|afterwards|finally|&|as well as
to: to|till|until|up to|through|upto
from: from|between|starting at|starting from
after: after|past|following
before: before|prior to
at: at|@|around
per: each|every|per
without: without|with no
no: no|not|dont|don't|do not|never|doesnt|cant
except: except|except for|but not|other than|apart from|besides
only: only|just|nothing but
add: add|stick|slap|plop|stick on|lay|bring me|i would like some|import|insert|put|place|apply|give|include|attach|throw in|drop in|overlay|bring in|i need|i want|set up|superimpose|paste
remove: remove|delete|throw out|throw|clean out|weed out|cut loose|dont need|don't need|do not need|dont want|don't want|toss|toss out|ditch|trash|bin|chuck|chuck out|wipe|dump|axe|do away with|snip out|leave out|erase|get rid of|take out|take away|take off|drop|clear|eliminate|strip|throw away|discard|lose|kill|hide|cancel|turn off|switch off|disable|rid|omit|exclude|wipe out|cut out|edit out|chop out|chop off|cut off|cut away|rip out|scrap
cut: cut|chop|slice|snip|tighten|tighten it|tighten it up|tighter
make: make|set|change|turn|turn into|convert|switch|adjust|do|create|get|generate|let|become|transform|put in|update|modify|edit
up: increase|raise|boost|turn up|higher|up|more|bump up|crank up|bigger|larger|enlarge|grow|amplify|add more|strengthen|stronger
down: decrease|reduce|lower|turn down|down|less|smaller|shrink|dim|soften|weaken|weaker|lessen|minimize|minimise|tone down|cut down|bring down
bit: a bit|a little|little|slightly|bit|a touch|somewhat|slight|a tad|a little bit|gently|subtle|subtly
lot: a lot|much|lots|very|really|heavily|way|super|extremely|strongly|strong|a whole lot|significantly|massively|extra|heavy|hugely|highly
too: too|overly|not enough
full: maximum|max|full|fully|completely|totally
split: split|divide|separate into|break|slit|cut in half|cut in two|cut in 2|break up|break apart
trim: trim|shorten|crop the time|clip off|shave|shave off|trim off|trim down
keep: keep|save only|only save|i only want|only want|i just want|just want|only need|leave only|retain|leave|preserve
move: move|shift|bring|take|reorder|rearrange|drag|send|reposition
swap: swap|exchange|switch places|trade places|switch the order|interchange
copy: duplicate|copy|repeat|clone|again|replicate|double up
loop: loop|loop it|play again
order_: order|sequence
shuffle: shuffle|mix up|random order|randomize|randomise|jumble
undo: undo|take that back|take it back|take this back|never mind|nevermind|forget that|change it back|go back|take back|revert|undo that|undo last|step back|oops|ctrl z|put it back|bring it back|that was wrong|roll back
redo: redo|do it again|put back again|ctrl y|redo that
play: play|preview|watch|start playing|play back|playback|run
pause: pause|stop|stop playing|halt
go: go to|jump to|seek to|go|jump|seek|skip to|playhead to|move the playhead to|take me to|show me
export: export|save|download|render|share|save the video|save video|export video|save to phone|save to gallery|save as mp4|finish and save
open: open|show|bring up|go into
write: write|type|says|saying|that says|which says|say|reading|reads|called|titled|named|with the words|with the word|with text|with the text|labelled|labeled
crop: crop|crop out|crop off|cut the edges
rotate: rotate|turn the video sideways|turn the clip sideways|on its side|rotated|turn around|turn it|tilt|spin it|turn sideways|quarter turn
flip: flip|mirror|flipped|mirrored|flip it|mirror image
vert: upside down|vertically|top to bottom|up and down
hori: horizontally|left to right|side to side|sideways
reverse: reverse|reversed|backwards|backward|play backwards|play in reverse|rewind|in reverse
freeze: freeze|hold this frame|hold this picture|hold the picture|hold this shot|hold the image|hold on this frame|stand still|freeze frame|still frame|hold the frame|pause the picture|freezeframe
detach: detach|extract|separate|unlink|pull out|split off
mute: mute|silence it|no sound|without sound|turn off the sound|make silent|shut up|silent video
unmute: unmute|turn the sound back on|sound on|turn on the sound|sound back
fit: fit|show whole|whole picture|letterbox|fit in|fit inside|show everything
fill: fill|fill the screen|fill the frame|full screen|fullscreen|remove black bars|remove the black bars|no black bars|cover|zoom to fill|fill in|fills
select: select|choose|pick|highlight the clip
fix: white balance|fix|enhance|improve|correct|auto adjust|balance|make better|look better|beautify|make it look good|make it look better|auto enhance|better|nicer|look good|clean up|autofix|auto fix|repair
reset: reset|restore|original|back to normal|default|as it was|start over
rename: rename|project name|call the project|name the project|call this project|name this project
help: help|what can you do|what can i type|what can i say|commands|examples|how does this work|show commands|what do you do
animate: animate|animation|animations|animated
follow: follow the person|follow me|track the person|reframe|auto reframe|autoreframe|keep the person in view|keep me in view|follow the subject|keep the subject|keep the person|keep me in frame|follow the face|keep me in the middle|keep the person in the middle|follow
marker: marker|bookmark|mark this|mark here|drop a marker
silence: silence|silent|silences|pause parts|pauses|quiet parts|silent parts|silent part|silent bits|dead air|dead space|gaps|gap|awkward pauses|empty parts|quiet part|quiet bits|nobody talks|no one talks|no one is talking|nobody is talking|nobody speaks|no talking|no speech|not talking|blank parts|breaths|quiet moments|silent gaps|where i dont talk|where i don't talk|where im not talking|jump cut|jump cuts|jumpcut|jumpcuts|silent section|silent sections|tighten|tighten it|tighten it up|tighter
filler: filler|fillers|filler words|filler sounds|filler word|ums|umms|uhs|um|uh|umm|uhh|erm|ehm|ums and uhs|uhs and ums|um and uh|ums and ahs
repeats: words i repeated|words i repeat|words i keep repeating|what i said twice|things i said twice|repeated words|repeated word|repeating words|repeat words|repeats|repetition|repetitions|repeated parts|double words|duplicate words|duplicated words|words said twice|words i say twice|words i said twice|stutters|stutter|stuttering|stammering|stammer
boring: boring|boring parts|useless parts|bad parts|bad takes|mistakes|unwanted parts|unnecessary parts|bad part|worst parts|bloopers|boring bits
best: best parts|best moments|highlights|highlight|best bits|good parts|best shots|best part|best clips
noise: noise|noisy|noises|noisy parts|noisy part|loud noise|loud noises|background noise|hiss|hum|humming|static noise|wind noise|traffic|traffic noise|wind sound|fan noise|fan sound|noisy bits|disturbance|noisy sections|noisy section|background noises|buzzing|buzz|denoise|noise reduction|noise removal|remove noise|clean the audio|clean audio|clean up the audio|clean up the sound|noisey
caption: caption|captions|subtitle|subtitles|subs|auto captions|closed captions|auto caption|auto subtitles|speech to text|transcribe|transcript|transcription|cc|write what is said|write what i say|words i say|captioning
music: music|song|songs|tune|soundtrack|background music|bgm|background song|bg music|backing track|melody|instrumental|musical|theme music
sound: sound|audio|volume|sounds|loudness|sound level|audio level|original sound|original audio|audio track
sfx: sound effect|sound effects|sfx|sound fx|audio effect
voice: voice|voiceover|voice over|my voice|speech|vocal|vocals|talking|speaking|narration
vofx: make me sound|make me sound like|sound like a|sounds like a|voice changer|voice effect|voice effects|change my voice|change the voice
loud: louder|loud|make louder|too quiet|too soft|cant hear|can't hear|hard to hear
soft: quieter|softer|quiet|soft|too loud|less loud
clip: clip|clips|segment|part|parts|piece|pieces|scene|scenes|shot|shots|section|bit|one
video: video|videos|movie|film|footage|vid|project|timeline|edit|whole thing
photo: photo|photos|picture|pictures|image|images|pic|pics|photograph|slide|slides
text: text|texts|title|titles|heading|headline|words|word|label|letters|lettering|writing|lower third|font size|textbox|text box|intro text|name tag
font: font|typeface|fonts
bold: bold|thick|bolder
italic: italic|italics|slanted
upper: uppercase|upper case|capitals|capital letters|all caps|caps|capital|in caps
box: box behind|background box|with a box|text background|box|bar behind|highlighted box
sticker: sticker|stickers|emoji|emojis|icon|gif|shape|smiley|smileys
filter: filter|filters|colour filter|color filter|lut|preset
effect: effect|effects|fx|vfx|video effect|video effects|visual effect|visual effects|special effect|special effects
transition: transition|transitions|between clips|between the clips|between every clip|between all clips|between each clip|between scenes|between shots|between cuts|between them
background: background|backdrop|behind me|back ground|behind the person|behind us|bg|surroundings|backround|backgroud
person: person|people|me|myself|subject|face|us
face_: face|faces|my face|his face|her face|the face|the faces|everyones face|heads
bright: bright|brighter|brightness|brighten|lighter|exposure|light|lighten|brighten up|light up|lighting|illuminate
dark: dark|darker|darken|darkness
contrast: contrast|contrasty|punchy|punchier
saturate: saturation|bring out the colours|bring out the colors|bring the colours out|bring the colors out|richer|saturated|vibrant|vibrance|colourful|colorful|colour strength|vivid colours|vivid colors|more colour|more color|richer colours|richer colors|colours pop|colors pop|make the colours pop|make the colors pop|vivider
desaturate: desaturate|muted colours|muted colors|less colour|less color|dull|faded colours|faded colors|washed out|wash out
colour: colour|color|colours|colors|grading|colour grading|color grading|colour grade|color grade|colour correction|color correction|tones
warm: warm|warmer|warmth|yellowish|temperature|orange tint
cool: cool down|cool it down|cooler|cold|colder|bluish|cool tone|cool tones|cooler tones|blue tint|cool colours|cool colors
tint: tint|pinkish|greenish
highlights: bright areas|highlight level|light areas|the highlights
shadows: shadows|shadow|dark areas
sharp: sharp|sharper|sharpen|sharpness|crisp|crisper|clearer|clarity|clear|less blurry|hd quality
vignette: vignette|dark edges|dark corners|darken the edges|darken edges|vignetting
grain: grain|film grain|grainy
faded: matte|washed look|faded look|faded
mono: black and white|black & white|b&w|bnw|monochrome|grayscale|greyscale|black n white|b & w|b/w|bw|gray scale|grey scale|colourless|colorless|black white|no colour|no color|without colour|without color|remove the colour|remove the color|remove colour|remove color|remove all colour|remove all color
blur: blur|blurred|blurry|blured|out of focus|unfocus|blurring|blury|bokeh background
greenscreen: green screen|greenscreen|chroma key|chroma|chromakey|blue screen|bluescreen|key out|green colour|green color|green background|blue background screen
mask: mask|masking
overlay_: overlay|overlays|layer|on top|over the top
pip: picture in picture|pip|corner video|small in the corner|facecam|face cam|reaction video|in the corner|in a corner|small window|floating window
blend: blend|blending|blend mode|screen mode|multiply|double exposure
opacity: opacity|transparent|transparency|see through|see-through|translucent|opaque|half transparent|semi transparent
zoom: zoom|zooming|zoom in|zoom out|punch in|ken burns|zooms|push in|zoomed|closeup|close up
slowly: slowly|bit by bit|little by little|step by step|over the clip|over the whole clip|slow zoom|gradually|smoothly|over time|steadily|slow
in_: zoom in|punch in|push in|closer|in
out_: zoom out|out|pull out|zoom back|further away|wider
speed: speed|pace|tempo|playback speed|speed rate
fast: fast|faster|speed up|quicker|quick|accelerate|hurry up|speed it up|speedup|timelapse|time lapse|time-lapse|hyperlapse|sped up|quickly|fast forward|fast motion|too slow|speeded up
slow: slow|slower|slow down|slow motion|slow mo|slowmo|slow-mo|slow-motion|slowed|slow it down|slowmotion|slow it|too fast|slowdown
curve: speed ramp|ramp|speed curve|velocity|velocity edit|speed ramping|ramping|speed ramps|curve|montage speed|bullet time
normal: normal|regular|usual|real time|natural
shape: aspect ratio|ratio|format|canvas|frame size|dimensions|video size|screen size|aspect|orientation
vertical: vertical|portrait|tall|upright|instagram reel|instagram reels|reels|reel|tiktok|tik tok|shorts|youtube shorts|youtube short|insta reel|insta reels|instagram story|instagram stories|whatsapp status|snapchat|phone size|phone screen|for phones|for phone|mobile size|9 by 16|9x16|status video|story format|insta story|moj|josh|for mobile|vertically shaped|for a reel|for reels
wide: horizontal|landscape|widescreen|youtube|wide|wide screen|16 by 9|16x9|tv|for tv|for youtube|youtube video|laptop size|wide video
square: square|1 by 1|1x1|squared
feed: 4 by 5|4x5|instagram post|instagram feed|insta post|feed post|facebook post
classic: 4 by 3|4x3|old tv|classic tv
threefour: 3 by 4|3x4
ultra: 21 by 9|21x9|ultrawide|ultra wide|cinemascope|cinema screen|cinema size
bars: black bars|bars|empty space|black space|empty sides|sides|black borders|borders|black sides|empty area
fade: fade|fade in|fade out|fading|fade-in|fade-out|fadein|fadeout|fades|fade to black|fade from black|fade up
beat: beat|cuts to the song|cuts to the music|cuts match the music|cuts match the song|match the song|to the song|with the song|on the music|beats|rhythm|on the beat|to the beat|beat sync|sync to the music|sync to music|match the music|in time with the music|sync with the music|with the music|beatsync|match the beat|to the music|sync the cuts|to the rhythm|synced to the music
template: template|templates|reuse this edit|as a template|save the style
reel: automatic reel|auto reel|make a reel|make me a reel|create a reel|highlight reel|montage|auto edit|autoedit|edit it for me|edit this for me|edit my video for me|edit automatically|automatic edit|make a short|make an edit|make a video from my clips|make a montage|do the edit|edit for me|make a highlight reel|make a trailer|trailer|a reel
frame: frame|frames|this frame
position: position|placement|corner
start_: intro|start|beginning|begin|front|opening|the start|very beginning
end_: outro|end|ending|finish|the end|very end|back
middle: middle|center|centre|half way|halfway|midpoint|centered|centred
top: top|above|upper part|up top|the top
bottom: bottom|below|underneath|lower part|at the bottom
left: left|left side|left hand side
right: right|right side|right hand side
here: here|now|this point|playhead|this moment|current position|right here|this spot|current time|cursor|this place|where i am|this time
this: this|selected|current|this one|selected one|the selected|these|highlighted
it: it|that|them|those
all: all|everything|every|whole|entire|every clip|all clips|all the clips|each clip|all of them|everywhere|throughout|complete|each one|both|all of it|the rest|overall|whole video|entire video|full video
other: other|others|every other|remaining|other clips
first: first|1st|opening clip|initial
last: last|final|latest
nextc: next clip|clip after this one|clip after this|following clip|the next one
prevc: previous clip|clip before this one|clip before this|the previous one|previous one|last one before
half: half|halves|in half|half of
double: double|twice|2x|two times|doubled
triple: triple|thrice|three times|3x
sec: second|seconds|sec|secs|s|sek|seconds long
min: minute|minutes|min|mins|m
ms: ms|millisecond|milliseconds
hour: hour|hours|hr|hrs
percent: percent|%|per cent|percentage
long: long|length|duration|lasts|last for|total length|longer|in length|short|shorter
longer: longer than|more than|over|bigger than|at least|above
equal: equal|equally|equal parts|evenly|same size|same length
fps: fps|frames per second|frame rate|framerate|frames a second
where: part where|part when|bit where|bit when|moment when|moment where|scene where|clip where|section where|the time when|clip with|part with|scene with|bit with|parts where|parts when|scenes where|clips where|parts with|clips with
how: how do i|how can i|how to|how do you|how could i|where do i|is it possible to|is there a way to
please: please|can you|could you|would you|i want to|i'd like to|i would like to|i want you to|i want it to|kindly|hey|ok|okay|hi|hello app|help me|help me to|lets|let's|go ahead and|try to|i need to|pls|plz|will you|can u|just|need to|want to|you|should|should be|must be|must|be|would|like|feel|looks|look|look like|looking|it looks|feels|sound like|i think|maybe|actually|instead|now make
stab: stabilise|stabilize|steady|shaky|less shaky|stabilization|stabilisation|smooth out the shake|remove shake|remove the shake|unshake|anti shake|shakiness
tts: read aloud|text to speech|tts|read it out|ai voice|read out|speak the text|robot narrator|voice generator|say this text|read this text|read the text
translate: translate|translation|dub|dubbing|dubbed|into another language|translated
watermark: watermark|logo|object|objects|remove the logo|stranger|photobomber|remove a person|remove the person|erase the person|timestamp on it
upscale: upscale|higher quality|better quality|improve quality|increase quality|increase the quality|improve the quality|increase resolution|increase the resolution|unblur|deblur|hd|make it 4k|ultra hd|full hd|super resolution|quality
download_: from youtube|from instagram|from tiktok|from the internet|from google|from spotify|from pinterest|online|stock|stock footage|internet|web
post: post it|upload|post to|publish|post on|upload to|post this|send to|share to|share on|share with
genai: generate a video|generate an image|ai video|ai image|deepfake|face swap|swap my face|swap faces|change my face|avatar|make me look younger|clone my voice|swap my face|create an image|generate a picture|ai generated|shirt|clothes|dress colour|dress color|hair colour|hair color|change my hair|outfit
beauty: beauty|smooth skin|skin smoothing|slim|slimmer|makeup|face lift|retouch|whiten teeth|bigger eyes|remove pimples|pimples|acne|remove acne|fairer
camera_: record|camera|record my screen|screen record|take a video|film me|record me|record my voice|record a voice over|record voice|record a voiceover|record voiceover
scenecut: scene changes|scene change|every scene|each scene|by scene|by scenes|at every scene|scene detection|detect scenes|at scene changes|shot changes
separate: separate vocals|vocals from the music|isolate vocals|remove vocals|karaoke version|separate the vocals|voice from the music|remove the vocals|voice from music
isolate_: isolate voice|isolate the voice|isolate my voice|only my voice|only the voice|voice only|separate voice|separate the voice|separate my voice|voice from the noise|voice from noise|voice from the background|voice and background|separate background noise|separate the background noise
ducking: while people talk|when people speak|while people speak|while people are talking|when people are talking|while there is speech|during talking|when there is talking|under the speech|whenever i talk|whenever i speak|whenever someone speaks|whenever someone talks|under my speech|while speaking|while talking|during speech|when speaking|when talking|while someone talks|while someone speaks|when somebody speaks|when somebody talks|while somebody speaks|when there is speech|under the talking|when i am talking|when i am speaking|under my voice|under the voice|when i talk|when i speak|while i talk|while i speak|under speech|when someone speaks|when people talk|duck|ducking|when im talking|under my talking
speak: speech|talk|talking|speak|speaking|spoken
`;

// Hindi. The first part of a line is in Devanagari, the second in Latin letters.
const HI = `
and: और|फिर|उसके बाद|साथ में|aur|phir|fir|uske baad
from_post: से|se?
to_post: तक|tak
remove: हटा*|निकाल|मिटा|डिलीट|हटाओ|hatao|hata do|hata|hatado|hatana|hataiye|nikalo|nikal do|nikaal do|nikaalo|mita do|mitao|delete karo|remove karo|hata dijiye
cut: काट*|कट*|kato|kaato|kaat do|kaat|kat do|cut karo|kaatna|kaatiye
add: जोड़*|डाल*|लगा*|jodo|jod do|jodiye|dalo|daalo|daal do|dal do|lagao|laga do|add karo|lagaiye|lagado|chahiye
make: कर*|बना|बदल|karo|kar do|kardo|kar?|banao|bana do|banado|badlo|badal do|kijiye|karna|kar dijiye|ho?|do?
up: बढ़ा|ज्यादा|अधिक|badhao|badha do|badhado|zyada|jyada|barhao
down: घटा|कम|ghatao|ghata do|kam karo|kam kar do|kam
bit: थोड़|thoda|thodi|thoda sa|zara
lot: बहुत|bahut|bohot
silence: खामोशी|चुप्पी|सन्नाटा|मौन|साइलेंस|khamoshi|shaant|shant|shaanti|chuppi|sannata|maun|khali hissa|silence wala|chup wale
noise: शोर|नॉइज|shor|shor sharaba
caption: कैप्शन|सबटाइटल|उपशीर्षक|caption|upshirshak
music: संगीत|म्यूजिक|म्यूज़िक|गाना|गाने|sangeet|gaana|gana|gane|gaane
sound: आवाज|ऑडियो|वॉल्यूम|साउंड|awaaz|awaz|aawaz|avaaz|awaj
voice: मेरी आवाज|meri awaaz|meri awaz
text: टेक्स्ट|शीर्षक|लिखावट|sheershak
write: लिख|likho|likh do|likhna|likhiye
video: वीडियो|विडियो|फिल्म
clip: क्लिप|हिस्स|भाग|टुकड़|hissa|hisse|hisso|bhaag|tukda|tukde
photo: फोटो|तस्वीर|tasveer
background: बैकग्राउंड|पृष्ठभूमि|पीछे का|peeche ka|piche ka|pichhe ka|prishthabhumi
transition: ट्रांजिशन|ट्रांजीशन|ट्रांज़िशन
effect: इफेक्ट|प्रभाव
filter: फिल्टर|फ़िल्टर
sticker: स्टिकर|इमोजी
fast: तेज|tez|tej|tezz|jaldi
slow: धीमा|धीमी|धीरे|स्लो|dheema|dhima|dheemi|dhimi|dheere|dhire
reverse: उल्टा|उलटा|रिवर्स|ulta|ulta chalao|ulti
mono: ब्लैक एंड व्हाइट|श्वेत श्याम|काला सफेद|ब्लैक एंड वाइट|kala safed|kaala safed|shwet shyam
bright: चमक|रोशनी|उजला|ब्राइटनेस|chamak|roshni|ujala|roshan
dark: अंधेरा|गहरा|andhera
undo: वापस|अनडू|पहले जैसा|wapas|vapas|wapis|undo karo|pehle jaisa
export: सेव|एक्सपोर्ट|सहेज|डाउनलोड|save karo|save kar do|export karo|sahejo
play: चला|प्ले|chalao|chala do|play karo
pause: रोक|roko|rok do|ruko
first: पहला|पहले|पहली|शुरु|शुरू|pehla|pehle|pehli|pahla|pahle|pahli|shuru ke|shuru
last: आखिरी|अंतिम|आख़िरी|aakhri|akhri|aakhiri|akhiri|antim
second_: दूसरा|दूसरी|दूसरे|dusra|dusri|doosra|doosri|dusre
third_: तीसरा|तीसरी|तीसरे|teesra|teesri|tisra|tisri
sec: सेकंड|सेकेंड|सैकंड|sekand|second
min: मिनट|minat
this: यह|इस|ये|इसे|yeh|ye?|is?|isko|ise|yah
all: सब|सभी|पूरा|पूरी|पूरे|सारे|sab|sabhi|pura|poora|puri|poori|pure?|saare|sare
vertical: वर्टिकल|खड़ा|रील|khada|reel ke liye|reels ke liye|reel jaisa
wide: यूट्यूब|youtube ke liye
split: बांट|बाँट|baanto|baant do|banto|bant do|दो टुकड़े|दो भाग|दो हिस्से|स्प्लिट|do tukde|do hisse|do bhaag|split karo
only: सिर्फ|केवल|बस|sirf|bas|keval
face_: चेहरा|चेहरे|मुंह|chehra|chehre|chehero
blur: धुंधला|ब्लर|धुंधली|dhundhla|dhundla|blur karo
mute: म्यूट|बंद|mute karo|awaaz band|awaz band|awaaz band karo
half: आधा|आधी|aadha|adha|aadhi
double: दोगुना|दुगना|dugna|duguna|doguna
zoom: ज़ूम|जूम
template: टेम्पलेट|टेम्प्लेट
copy: कॉपी|दोहरा|dohrao
freeze: फ्रीज
beat: बीट|ताल|beat pe|beat par
end_: अंत|ant mein|ant me|end mein|end me
top: ऊपर|upar|oopar
bottom: नीचे|neeche|niche
here: यहां|यहाँ|yahan|yaha|yahaan
please: कृपया|मुझे|दो|दीजिए|दें|को|का|के|की|में|पर|kripya|mujhe|ko|ka|ke|ki|mein|me?|par?|pe?|wala|wale|wali|na?|bhai|yaar|sa?|liye|hai|hain
`;

// Kannada.
const KN = `
and: ಮತ್ತು|ಮತ್ತೆ|ನಂತರ|ಆಮೇಲೆ|ಜೊತೆಗೆ|mattu|matthu|matte|nantara|aamele|amele
from_post: ಇಂದ|ರಿಂದ|ದಿಂದ|inda|rinda|dinda
to_post: ವರೆಗೆ|ತನಕ|varege|vargu|tanaka
remove: ತೆಗೆ|ಅಳಿಸು|ಅಳಿಸಿ|ತೆಗಿ|ಡಿಲೀಟ್|ತೆಗೆದುಹಾಕ|tegedu haaku|tegedu haaki|tegeduhaku*|tegedhaaku|tegeduhaaki|tegeyiri|tegi|tege|teg*|alisu|alisi|delete maadi|remove maadi|tegibidi
cut: ಕತ್ತರಿಸ|ಕಟ್|kattarisu*|kattarisi*|cut maadi|cut madi|cut maadu|cut madu
add: ಸೇರಿಸ|ಹಾಕು|ಹಾಕಿ|ಸೇರಿಸು|ಕೊಡಿ|serisu*|serisi*|haaku|haaki|haku|haki|add maadi|add madi|add maadu|add madu|beku|ಬೇಕು
make: ಮಾಡ|ಬದಲಾ|ಬದಲಿಸ|maadi|madi|maadu|madu|maadiri|badalayisi|badalisu*|badalisi*|madbeku
up: ಹೆಚ್ಚ|ಜಾಸ್ತಿ|ಏರಿಸ|hechchu|hechchisu*|hechchisi*|hecchu|hecchisu*|hecchisi*|jaasti|jasti
down: ಕಡಿಮೆ|ತಗ್ಗಿಸ|ಇಳಿಸ|kadime|kadme|kammi|taggisu*
bit: ಸ್ವಲ್ಪ|swalpa|svalpa|solpa
lot: ತುಂಬಾ|ಬಹಳ|tumba|thumba|bahala
silence: ಮೌನ|ನಿಶ್ಶಬ್ದ|ನಿಶಬ್ದ|ಸೈಲೆನ್ಸ್|ಸದ್ದಿಲ್ಲದ|ಮಾತಿಲ್ಲದ|mouna|mauna|nishyabda|nishabda|nisshabda|maathillada|matillada|saddillada
noise: ಗದ್ದಲ|ಗಲಾಟೆ|ಕಿರಿಕಿರಿ|gaddala|galaate|galate|kirikiri
caption: ಕ್ಯಾಪ್ಷನ್|ಉಪಶೀರ್ಷಿಕೆ|ಸಬ್‌ಟೈಟಲ್|ಸಬ್ಟೈಟಲ್|ಅಡಿಬರಹ|upasheershike|adibaraha
music: ಸಂಗೀತ|ಮ್ಯೂಸಿಕ್|ಹಾಡು|ಹಾಡನ್ನು|sangeeta|sangeetha|haadu|haadannu|hadu
sound: ಶಬ್ದ|ಧ್ವನಿ|ದನಿ|ಸೌಂಡ್|ಆಡಿಯೋ|ಸದ್ದು|ವಾಲ್ಯೂಮ್|shabda|dhwani|dhvani|saddu
text: ಪಠ್ಯ|ಟೆಕ್ಸ್ಟ್|ಶೀರ್ಷಿಕೆ|ಬರಹ|ಅಕ್ಷರ|sheershike|baraha|akshara
write: ಬರೆ|ಬರಿ|bare?|bareyiri|baredu|bareyi
video: ವಿಡಿಯೋ|ವೀಡಿಯೋ|ವಿಡಿಯೊ|ವೀಡಿಯೊ|ಚಿತ್ರವನ್ನ
clip: ಕ್ಲಿಪ್|ಭಾಗ|ತುಣುಕ|bhaaga|bhaga|bhaagag*|bhagag*|tunuku
photo: ಫೋಟೋ|ಚಿತ್ರ|chitra
background: ಹಿನ್ನೆಲೆ|ಬ್ಯಾಕ್‌ಗ್ರೌಂಡ್|ಬ್ಯಾಕ್ಗ್ರೌಂಡ್|ಹಿಂಭಾಗ|hinnele|hinnelle|himbhaga
transition: ಪರಿವರ್ತನೆ|ಟ್ರಾನ್ಸಿಷನ್|parivartane
effect: ಎಫೆಕ್ಟ್|ಪರಿಣಾಮ
filter: ಫಿಲ್ಟರ್
sticker: ಸ್ಟಿಕ್ಕರ್|ಸ್ಟಿಕರ್|ಇಮೋಜಿ
fast: ವೇಗ|ಸ್ಪೀಡ್|ಫಾಸ್ಟ್|ಬೇಗ|vega|vegavaagi|vegavagi|bega
slow: ನಿಧಾನ|ಸ್ಲೋ|nidhaana|nidhana|nidhaanavaagi|nidhanavagi|nidaana
reverse: ಹಿಮ್ಮುಖ|ಉಲ್ಟಾ|ರಿವರ್ಸ್|ತಿರುಗಾ|himmukha|ulta maadi|ultaa
mono: ಕಪ್ಪು ಬಿಳುಪು|ಕಪ್ಪು ಬಿಳಿ|ಕಪ್ಪು ಬಿಳುಪಿಗೆ|kappu bilupu|kappu bili
bright: ಬೆಳಕು|ಹೊಳಪು|ಪ್ರಕಾಶ|ಬ್ರೈಟ್|ಬೆಳಕನ್ನು|belaku|holapu|prakasha
dark: ಕತ್ತಲೆ|ಕತ್ತಲು|kattale|kattalu
undo: ರದ್ದು|ಹಿಂದಿನಂತೆ|ಅನ್‌ಡು|ಅನ್ಡು|ವಾಪಸ್|raddu|hindinante|vaapas|undo maadi
export: ಉಳಿಸ|ಸೇವ್|ಎಕ್ಸ್‌ಪೋರ್ಟ್|ಡೌನ್‌ಲೋಡ್|ulisu*|ulisi*|save maadi|save madi|export maadi
play: ಪ್ಲೇ|ಓಡಿಸ|play maadi|play madi
pause: ನಿಲ್ಲಿಸ|nillisu*|nillisi*
first: ಮೊದಲ|modala|modalane|modalina|modalu
last: ಕೊನೆ|koneya|koney|kone|konege
second_: ಎರಡನೇ|ಎರಡನೆ|eradane|eradaneya|yeradane
third_: ಮೂರನೇ|ಮೂರನೆ|moorane|murane
sec: ಸೆಕೆಂಡ್|ಸೆಕೆಂಡು|ಕ್ಷಣ|kshana|sekend
min: ನಿಮಿಷ|nimisha
this: ಈ|ಇದು|ಇದನ್ನ|ಇದನ್ನು|ee?|idu|idannu|idanna|idu?
all: ಎಲ್ಲ|ಪೂರ್ತಿ|ಸಂಪೂರ್ಣ|ಇಡೀ|ella|ellaa|poorthi|purti|poorti|sampoorna|idee|idi?
vertical: ಲಂಬ|ವರ್ಟಿಕಲ್|ರೀಲ್ಸ್|ಉದ್ದ|lamba|reels ge|reelsge
wide: ಅಡ್ಡ|ಯೂಟ್ಯೂಬ್|adda
split: ಎರಡು ಭಾಗ|ವಿಭಜಿಸ|ಎರಡು ಭಾಗವಾಗಿ|ಸ್ಪ್ಲಿಟ್|eradu bhaaga|eradu bhaga|vibhajisu*|vibhajisi*|split maadi
only: ಮಾತ್ರ|maatra|matra
face_: ಮುಖ|mukha|mukhada|mukhavannu
blur: ಮಸುಕು|ಬ್ಲರ್|masuku|blur maadi
mute: ಮ್ಯೂಟ್|mute maadi|mute madi
half: ಅರ್ಧ|ardha
double: ದುಪ್ಪಟ್ಟು|ಎರಡರಷ್ಟು|duppattu
zoom: ಜೂಮ್
template: ಟೆಂಪ್ಲೇಟ್
beat: ಬೀಟ್|ತಾಳ|taala
end_: ಕೊನೆಯಲ್ಲಿ|koneyalli
top: ಮೇಲೆ|mele
bottom: ಕೆಳಗೆ|kelage
here: ಇಲ್ಲಿ|illi
please: ದಯವಿಟ್ಟು|ನನಗೆ|ಅನ್ನು|ಗಳನ್ನು|ಇರುವ|ಗೆ|dayavittu|nanage|annu|anna|galannu|iruva|ge?|alli|ivannu|nanna|olle
`;

// Tamil.
const TA = `
and: மற்றும்|பிறகு|அப்புறம்|பின்|matrum|matturum|piragu|appuram|apram
from_post: இருந்து|லிருந்து|முதல்|irundhu|irunthu|lirundhu|mudhal|muthal
to_post: வரை|varai|varaikkum
remove: நீக்க|அகற்ற|எடுத்து விடு|அழி|டெலிட்|neekku|neeku|neekkavum|neekunga|agatru|agattru|eduthudu|eduthuru|azhi|delete pannu|delete pannunga|remove pannu|remove pannunga|eduthu vidu
cut: வெட்ட|கட்|vettu|vettavum|cut pannu|cut pannunga
add: சேர்|போடு|போடவும்|வை|serkavum|serkkavum|serthu|sekkavum|sethukko|serunga|podu|podunga|podavum|add pannu|add pannunga|venum|வேண்டும்
make: செய்|பண்ணு|மாற்ற|ஆக்க|pannu|pannunga|pannavum|seiyavum|seyyavum|maatru|maatrunga|maathu|mathu|aakku|aakkavum
up: அதிக|கூட்ட|உயர்த்த|adhigam|athigam|adhigama|kootu|koottu|jaasthi|jasthi|uyarthu
down: குறை|kurai|kuraikkavum|kurainga|korai|koranga|kammi pannu
bit: கொஞ்ச|சிறிது|konjam|konjham
lot: ரொம்ப|மிகவும்|romba
silence: அமைதி|மௌன|நிசப்த|சைலன்ஸ்|பேசாத|amaidhi|amaithi|mounam|mownam|nisaptham|pesaadha|pesatha
noise: இரைச்சல்|iraichal|irachal
caption: வசன வரி|வசனம்|துணைத் தலைப்பு|துணைத்தலைப்பு|கேப்ஷன்|சப்டைட்டில்|vasanam|thunai thalaippu
music: இசை|பாட்டு|பாடல்|மியூசிக்|isai|paattu|paatu|paadal|padal
sound: ஒலி|சத்தம்|சத்தத்தை|குரல்|ஆடியோ|satham|sattham|saththam|oli|kural
text: உரை|தலைப்பு|டெக்ஸ்ட்|எழுத்து|thalaippu|ezhuthu
write: எழுது|எழுதவும்|ezhudhu|eludhu|ezhuthavum
video: வீடியோ|காணொளி|படத்தை|kaanoli
clip: கிளிப்|பகுதி|துண்டு|pagudhi|paguthi|thundu
photo: போட்டோ|புகைப்பட|pugaipadam
background: பின்னணி|பேக்ரவுண்ட்|பின்புற|pinnani|pinnaani|pinpuram
transition: டிரான்சிஷன்|மாற்றம்
effect: எஃபெக்ட்|விளைவு
filter: ஃபில்டர்|பில்டர்
sticker: ஸ்டிக்கர்|எமோஜி
fast: வேக|ஸ்பீட்|vegam|vegama|vegamaaga|vegamaga|speed ah|fast ah|seekiram
slow: மெதுவா|ஸ்லோ|medhuva|methuva|medhuvaaga|methuvaga|slow ah
reverse: தலைகீழ|பின்னோக்கி|ரிவர்ஸ்|thalaikeezh*|thalaikizh*|pinnokki
mono: கருப்பு வெள்ளை|கறுப்பு வெள்ளை|karuppu vellai|karupu vellai
bright: வெளிச்ச|பிரகாச|ஒளி|velicham|velichcham|pragaasam|prakasam
dark: இருட்ட|இருள்|iruttu|irutu
undo: செயல்தவிர்|திரும்ப|பழையபடி|அன்டூ|thirumba|pazhayapadi|undo pannu|undo pannunga
export: சேமி|சேவ்|ஏற்றுமதி|semikkavum|semi pannu|save pannu|save pannunga|export pannu|export pannunga
play: ப்ளே|இயக்கு|play pannu|play pannunga
pause: நிறுத்து|niruthu|niruththu
first: முதல்|முதலாவது|mudhal|muthal|mudhalaavadhu
last: கடைசி|இறுதி|kadaisi|kadasi|iruthi
second_: இரண்டாவது|இரண்டாம்|rendavathu|irandavathu|rendaavadhu|irandaavadhu|rendavadhu
third_: மூன்றாவது|மூன்றாம்|moonavathu|moondravathu|moonaavadhu|moonraavadhu
sec: விநாடி|வினாடி|நொடி|செகண்ட்|vinaadi|vinadi|nodi
min: நிமிட|nimidam|nimisham
this: இந்த|இது|இதை|indha|intha|idhu|idha|idhai|ithai
all: எல்லா|அனைத்து|முழு|ellaa|ellam|ellaathaiyum|anaithu|muzhu|muzhusa|muluvathum|ella?
vertical: செங்குத்து|ரீல்ஸ்|senguthu|reels ku|reelsku
wide: கிடைமட்ட|யூடியூப்|kidaimattam
split: இரண்டாக|பிரி|ஸ்ப்ளிட்|irandaaga|rendaaga|rendu paguthi|piri|split pannu|split pannunga
blur: மங்கல|மங்கலாக்கு|ப்ளர்|mangal*|blur pannu|blur pannunga
mute: மியூட்|mute pannu|mute pannunga
half: பாதி|paadhi|pathi
double: இரட்டிப்பு|இருமடங்கு|irumadangu
zoom: ஜூம்
template: டெம்ப்ளேட்
beat: பீட்|தாளம்|thaalam
top: மேலே|mela|mele
bottom: கீழே|keezha|keela|keezhe
here: இங்கே|inga|inge
please: தயவுசெய்து|எனக்கு|உள்ள|களை|dhayavu seidhu|enakku|ulla|ah|va|ku?|la?|ellathayum
`;

// Telugu.
const TE = `
and: మరియు|తర్వాత|ఆ తర్వాత|ఇంకా|mariyu|tarvata|tharvatha|taruvatha|inka
from_post: నుండి|నుంచి|nundi|nunchi
to_post: వరకు|దాకా|varaku|daaka
remove: తొలగించ|తీసేయ|తీసివేయ|తీసెయ్|డిలీట్|tolaginchu*|tholaginchu*|teseyi|theseyi|teeseyi|theeseyi|teesey|teeseyandi|teseyandi|theeseyandi|delete cheyyi|delete cheyi|delete cheyandi|remove cheyyi|remove cheyi|remove cheyandi
cut: కత్తిరించ|కట్|kattirinchu*|katthirinchu*|cut cheyyi|cut cheyi|cut cheyandi
add: జోడించ|చేర్చ|పెట్ట|వేయి|jodinchu*|cherchu*|pettu|pettandi|add cheyyi|add cheyi|add cheyandi|veyyi|veyandi|kavali|కావాలి
make: చేయ|మార్చ|చెయ్|cheyyi|cheyi|cheyandi|cheyyandi|marchu|maarchu|marchandi|maarchandi
up: పెంచ|ఎక్కువ|penchu|penchandi|ekkuva|ekkuva cheyyi
down: తగ్గించ|తక్కువ|tagginchu*|thagginchu*|takkuva|thakkuva
bit: కొంచెం|కొద్దిగా|konchem|koncham|koddiga
lot: చాలా|chala|chaala
silence: నిశ్శబ్ద|మౌన|సైలెన్స్|మాట్లాడని|nishabdam|nishshabdam|nissabdam|mounam|matladani|maatladani
noise: గోల|రొద|నాయిస్|గోలను|gola|roda
caption: ఉపశీర్షిక|క్యాప్షన్|సబ్‌టైటిల్|సబ్టైటిల్|upasheershika*|upashirshika*
music: సంగీత|మ్యూజిక్|పాట|sangeetham|sangeetam|paata|pata
sound: శబ్ద|ధ్వని|సౌండ్|ఆడియో|గొంతు|వాల్యూమ్|shabdam|sabdam|dhwani|gonthu
text: వచన|టెక్స్ట్|శీర్షిక|అక్షరాల|sheershika|aksharalu
write: రాయి|రాయండి|raayi|rayi|rayandi|raayandi
video: వీడియో
clip: క్లిప్|భాగ|ముక్క|bhaagam|bhagam|bhagalu|bhaagalu|mukka
photo: ఫోటో|చిత్ర|chitram
background: నేపథ్య|బ్యాక్‌గ్రౌండ్|బ్యాక్గ్రౌండ్|వెనుక ఉన్న|nepathyam|nepadhyam|nepathya
transition: ట్రాన్సిషన్|పరివర్తన
effect: ఎఫెక్ట్|ప్రభావ
filter: ఫిల్టర్
sticker: స్టిక్కర్|ఎమోజి
fast: వేగ|స్పీడ్|ఫాస్ట్|vegam|vegamga|veganga|vegangaa|thondaraga|speed ga|fast ga
slow: నెమ్మది|స్లో|nemmadi|nemmadiga|nemmadhiga|slow ga
reverse: వెనుకకు|వెనక్కి|రివర్స్|తిరగేసి|venukaku|venakki|reverse cheyyi
mono: నలుపు తెలుపు|బ్లాక్ అండ్ వైట్|nalupu telupu
bright: ప్రకాశ|వెలుగు|కాంతి|బ్రైట్|velugu|prakasham|kaanthi
dark: చీకటి|cheekati|chikati
undo: రద్దు|అన్‌డు|అన్డు|raddu cheyyi|raddu|undo cheyyi|undo cheyandi
export: సేవ్|ఎగుమతి|భద్రపరచ|save cheyyi|save cheyi|save cheyandi|export cheyyi|export cheyandi
play: ప్లే|play cheyyi|play cheyandi
pause: ఆపు|ఆపండి|aapu|aapandi
first: మొదటి|తొలి|modati|modhati
last: చివరి|ఆఖరి|chivari|aakhari
second_: రెండవ|రెండో|rendava|rendo|rendova
third_: మూడవ|మూడో|moodava|moodo
sec: సెకను|సెకన్ల|సెకండ్|క్షణ|sekanla|sekandla|sekanlu
min: నిమిష|nimisham|nimishalu
this: ఈ|ఇది|దీన్ని|దీనిని|idi|deenni|dinni|dheenni|ee?
all: అన్ని|అంతా|మొత్తం|పూర్తి|anni|antha|anta|mottham|mothham|motham|poorthi
vertical: నిలువు|రీల్స్|niluvu|reels ki
wide: అడ్డం|యూట్యూబ్|addam
split: రెండు భాగాలు|రెండు ముక్కలు|విభజించ|స్ప్లిట్|rendu bhagalu|rendu mukkalu|vibhajinchu*|split cheyyi|split cheyandi
blur: అస్పష్ట|మసక|బ్లర్|masaka|aspashtam|blur cheyyi|blur cheyandi
mute: మ్యూట్|mute cheyyi|mute cheyandi
half: సగం|sagam
double: రెట్టింపు|rettimpu
zoom: జూమ్
template: టెంప్లేట్
beat: బీట్|తాళం
top: పైన|paina
bottom: కింద|kinda|kindha
here: ఇక్కడ|ikkada
please: దయచేసి|నాకు|లను|ను|ని|ఉన్న|లో|dayachesi|naaku|naku|ni?|nu?|ga?|unna|lo?|lanu
`;

// Malayalam.
const ML = `
and: പിന്നെ|കൂടാതെ|അതിനുശേഷം|എന്നിട്ട്|pinne|koodathe|ennittu
from_post: മുതൽ|നിന്ന്|muthal|mudal
to_post: വരെ|vare|vareyulla
remove: നീക്ക|കളയ|ഒഴിവാക്ക|മായ്ക്ക|ഡിലീറ്റ്|neekkuka|neekku|neekkam cheyyuka|neekkoo|kalayuka|kalayoo|kalayu|ozhivaakkuka|ozhivakkuka|ozhivakku|delete cheyyuka|delete cheyyu|remove cheyyuka|remove cheyyu
cut: മുറിക്ക|മുറിച്ച|കട്ട്|murikkuka|murikku|murikkoo|cut cheyyuka|cut cheyyu
add: ചേർക്ക|ഇടുക|ഇടൂ|ചേര്‍ക്ക|cherkkuka|cherkku|cherkkoo|cherkuka|iduka|idoo|add cheyyuka|add cheyyu|venam|വേണം
make: ആക്ക|ചെയ്യ|മാറ്റ|aakkuka|aakku|aakkoo|cheyyuka|cheyyu|cheyyoo|maattuka|maattu|mattuka
up: കൂട്ട|കൂടുതൽ|കൂടുതല്‍|koottuka|koottu|koottoo|kooduthal
down: കുറയ്ക്ക|കുറക്ക|കുറവ്|kuraykkuka|kurakkuka|kurakku|kuraykku|kurakkoo|kuravu
bit: കുറച്ച്|അല്പം|kurachu|kurachhu|alpam
lot: വളരെ|ഒരുപാട്|valare|orupaadu
silence: നിശബ്ദ|നിശ്ശബ്ദ|മൗന|സൈലൻസ്|സംസാരിക്കാത്ത|nishabdatha|nishabda|nishshabda|maunam|mounam|samsarikkatha
noise: ബഹള|ഒച്ചപ്പാട്|നോയ്സ്|bahalam|ochappadu
caption: അടിക്കുറിപ്പ്|ക്യാപ്ഷ|സബ്ടൈറ്റിൽ|സബ്‌ടൈറ്റിൽ|ഉപശീർഷക|adikkurippu*
music: സംഗീത|മ്യൂസിക്|പാട്ട്|sangeetham|paattu|pattu
sound: ശബ്ദ|ഒച്ച|ഓഡിയോ|സൗണ്ട്|വോളിയം|shabdam|sabdam|shabdham|ocha
text: ടെക്സ്റ്റ്|തലക്കെട്ട്|എഴുത്ത്|thalakkettu
write: എഴുത|ezhuthuka|ezhuthu|ezhuthoo
video: വീഡിയോ|വിഡിയോ
clip: ക്ലിപ്പ്|ക്ലിപ്|ഭാഗ|കഷണ|bhaagam|bhagam|bhaagangal|kashanam
photo: ഫോട്ടോ|ചിത്ര|chithram
background: പശ്ചാത്തല|ബാക്ക്ഗ്രൗണ്ട്|pashchathalam|paschathalam|pachathalam|pashchathala
transition: ട്രാൻസിഷൻ
effect: ഇഫക്റ്റ്|എഫക്റ്റ്|ഇഫക്ട്
filter: ഫിൽട്ടർ
sticker: സ്റ്റിക്കർ|ഇമോജി
fast: വേഗ|സ്പീഡ്|ഫാസ്റ്റ്|vegathil|vegam|vegatha|vegathayil|speedil
slow: പതുക്കെ|സാവധാന|സ്ലോ|മെല്ലെ|pathukke|patukke|saavadhanam|savadhanam|melle
reverse: പിന്നോട്ട്|റിവേഴ്സ്|തിരിച്ച്|pinnottu|thirichu
mono: കറുപ്പും വെളുപ്പും|കറുപ്പ് വെളുപ്പ്|ബ്ലാക്ക് ആൻഡ് വൈറ്റ്|karuppum veluppum|karuppu veluppu
bright: തെളിച്ച|വെളിച്ച|പ്രകാശ|velicham|thelicham|prakasham
dark: ഇരുട്ട്|ഇരുണ്ട|iruttu
undo: പഴയപടി|അൺഡു|പഴയതുപോലെ|pazhayapadi|pazhayathu pole|undo cheyyuka|undo cheyyu
export: സേവ്|എക്സ്പോർട്ട്|സൂക്ഷിക്ക|save cheyyuka|save cheyyu|export cheyyuka|export cheyyu
play: പ്ലേ|play cheyyuka|play cheyyu
pause: നിർത്ത|nirthuka|nirthu
first: ആദ്യ|aadya|aadyathe|adyathe|adya
last: അവസാന|avasana|avasanathe|avasaanathe|avasaana
second_: രണ്ടാമത്തെ|രണ്ടാം|randamathe|randaamathe|randam
third_: മൂന്നാമത്തെ|മൂന്നാം|moonnamathe|moonamathe|moonnaamathe
sec: സെക്കൻഡ്|സെക്കന്റ്|സെക്കന്‍ഡ്|നിമിഷ|sekkand|secondu
min: മിനിറ്റ്|മിനിട്ട്|minittu
this: ഈ|ഇത്|ഇതിനെ|ithu|ithine|ee?
all: എല്ലാ|മുഴുവൻ|മുഴുവന്‍|ellaam|ellam|muzhuvan|mothham|ella?
vertical: ലംബ|കുത്തനെ|റീൽസ്|kuthane|reelsinu
wide: തിരശ്ചീന|യൂട്യൂബ്|thirashcheenam
split: രണ്ടായി|വിഭജിക്ക|സ്പ്ലിറ്റ്|randaayi|randayi|vibhajikkuka|split cheyyuka|split cheyyu
blur: മങ്ങ|ബ്ലർ|mangiya|blur cheyyuka|blur cheyyu|blur aakkuka
mute: മ്യൂട്ട്|mute cheyyuka|mute cheyyu
half: പകുതി|pakuthi
double: ഇരട്ടി|iratti
zoom: സൂം
template: ടെംപ്ലേറ്റ്
beat: ബീറ്റ്|താളം
top: മുകളിൽ|mukalil
bottom: താഴെ|thaazhe|thazhe
here: ഇവിടെ|ivide
please: ദയവായി|എനിക്ക്|ഉള്ള|ന്റെ|dayavayi|enikku|ulla|ulla
`;

/** Number words. Tens and units add up (twenty five). */
export const NUMBERS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, couple: 2, few: 3, several: 4,
  एक: 1, दो: 2, तीन: 3, चार: 4, पांच: 5, पाँच: 5, दस: 10, पंद्रह: 15, बीस: 20, तीस: 30, paanch: 5, panch: 5, teen: 3, char: 4, chaar: 4, dus: 10, bees: 20, tees: 30, pandrah: 15,
  ಒಂದು: 1, ಎರಡು: 2, ಮೂರು: 3, ನಾಲ್ಕು: 4, ಐದು: 5, ಹತ್ತು: 10, ಹದಿನೈದು: 15, ಇಪ್ಪತ್ತು: 20, ಮೂವತ್ತು: 30, ondu: 1, eradu: 2, mooru: 3, muru: 3, naalku: 4, nalku: 4, aidu: 5, hattu: 10, ippattu: 20,
  ஒரு: 1, ஒன்று: 1, இரண்டு: 2, மூன்று: 3, நான்கு: 4, ஐந்து: 5, பத்து: 10, இருபது: 20, முப்பது: 30, rendu: 2, irandu: 2, moonu: 3, naalu: 4, anju: 5, aindhu: 5, pathu: 10, irubadhu: 20,
  ఒక: 1, రెండు: 2, మూడు: 3, నాలుగు: 4, ఐదు: 5, పది: 10, ఇరవై: 20, ముప్పై: 30, moodu: 3, nalugu: 4, aidhu: 5, padi: 10, iravai: 20,
  ഒരു: 1, ഒന്ന്: 1, രണ്ട്: 2, മൂന്ന്: 3, നാല്: 4, അഞ്ച്: 5, പത്ത്: 10, ഇരുപത്: 20, മുപ്പത്: 30, randu: 2, moonnu: 3, anchu: 5, irupathu: 20,
};
export const ORDINALS: Record<string, number> = { second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, sixt: 6, penultimate: -2 };

export const COLOURS: Record<string, string> = {
  red: '#e5383b', green: '#3fcf8e', blue: '#4d8be0', yellow: '#ffd23f', orange: '#ff8c3b', pink: '#ff7eb6', purple: '#8264e6', violet: '#8264e6', white: '#ffffff', black: '#000000', grey: '#9aa0a8', gray: '#9aa0a8', silver: '#c9ced6', brown: '#8a5a3b', gold: '#e7b75f', golden: '#e7b75f',
  cyan: '#35d0e0', teal: '#2b8c91', turquoise: '#3fd0c0', magenta: '#e03fa8', maroon: '#7a1f2b', navy: '#1d2f5f', beige: '#e8d9c5', cream: '#fff6e0', lime: '#a8e02b', mint: '#a8f0d0', peach: '#ffc09f', coral: '#ff6a4d', lavender: '#c5b3f0', skyblue: '#87c9f5',
  लाल: '#e5383b', नीला: '#4d8be0', नीले: '#4d8be0', पीला: '#ffd23f', पीले: '#ffd23f', हरा: '#3fcf8e', सफेद: '#ffffff', काला: '#000000', laal: '#e5383b', neela: '#4d8be0', neele: '#4d8be0', peela: '#ffd23f', peele: '#ffd23f', hara: '#3fcf8e', safed: '#ffffff', kaala: '#000000',
  ಕೆಂಪು: '#e5383b', ನೀಲಿ: '#4d8be0', ಹಳದಿ: '#ffd23f', ಹಸಿರು: '#3fcf8e', ಬಿಳಿ: '#ffffff', ಕಪ್ಪು: '#000000', kempu: '#e5383b', neeli: '#4d8be0', haladi: '#ffd23f', hasiru: '#3fcf8e', bili: '#ffffff', kappu: '#000000',
  சிவப்பு: '#e5383b', நீலம்: '#4d8be0', மஞ்சள்: '#ffd23f', பச்சை: '#3fcf8e', வெள்ளை: '#ffffff', கருப்பு: '#000000', sivappu: '#e5383b', manjal: '#ffd23f', pachai: '#3fcf8e', vellai: '#ffffff', karuppu: '#000000',
  ఎరుపు: '#e5383b', నీలం: '#4d8be0', పసుపు: '#ffd23f', ఆకుపచ్చ: '#3fcf8e', తెలుపు: '#ffffff', నలుపు: '#000000', erupu: '#e5383b', pasupu: '#ffd23f', telupu: '#ffffff', nalupu: '#000000',
  ചുവപ്പ്: '#e5383b', നീല: '#4d8be0', മഞ്ഞ: '#ffd23f', പച്ച: '#3fcf8e', വെള്ള: '#ffffff', കറുപ്പ്: '#000000', chuvappu: '#e5383b', manja: '#ffd23f', pacha: '#3fcf8e', vella: '#ffffff',
};

/** Words that carry nothing for a command. They never count as "not understood". */
export const FILLER = new Set(('a an the of my our your in on with for by as so if is are was be been being am im i we me you he she they do does did done there here\'s its it\'s thing things stuff some any same new nice good great cool please thanks thank kind sort type way time times amount level levels too very bit '
  + 'into onto off over under again back out up down which who what when where why how this that these those then than from to at and or but while whole mode style quality size look looks looking feel version have has had having want wanted wants need needs needed like liked kinda sorta gonna wanna gotta really quite pretty more most less least much many few lot lots right left just even still yet already also only own other another each every both either neither can could will would shall should may might must '
  + 'every kindly app using mp4 file files screen use used via little small big large huge tiny effect them their his her us ones one\'s im\' ve re ll whenever wherever because since during across along around near next actually basically simply everything anything something nothing sir madam bro dude man yo hey hi hello hii heyy namaskara namaskar vanakkam x degree degrees deg order track tracks mode number exactly sync synchronise synchronize earlier later sooner forward onward onwards kannada hindi tamil telugu malayalam english marathi bengali gujarati punjabi urdu free about position gradient clockwise anticlockwise counterclockwise').split(' '));

export type Lang = 'en' | 'hi' | 'kn' | 'ta' | 'te' | 'ml';
export interface Entry { c: Set<string>; weak: Set<string>; langs: Set<Lang> }

/** Lower case, one form for every way of writing the same letter, no marks that only change the look. */
export const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\u093c/g, '').replace(/[’‘`´]/g, "'");

export const PHRASES = new Map<string, Entry>();
/** Beginnings of words, by their first two letters. */
export const STEMS = new Map<string, { stem: string; e: Entry }[]>();
/** Single words by length, for finding typing mistakes. */
export const BY_LENGTH: string[][] = [];
export let LONGEST = 1;
const known = new Set<string>();
export const teach = (w: string) => { if (/^[a-z]+$/.test(w) && w.length > 3 && !known.has(w)) { known.add(w); (BY_LENGTH[w.length] ??= []).push(w); } };
export const isKnown = (w: string) => known.has(w);

const entry = (w: string) => { let e = PHRASES.get(w); if (!e) { e = { c: new Set(), weak: new Set(), langs: new Set() }; PHRASES.set(w, e); LONGEST = Math.max(LONGEST, w.split(' ').length); } return e; };
const read = (table: string, lang: Lang) => {
  for (const line of table.trim().split('\n')) {
    const i = line.indexOf(':'), c = line.slice(0, i).trim();
    for (const raw of line.slice(i + 1).split('|')) {
      let w = norm(raw.trim()); if (!w) continue;
      const weak = w.endsWith('?') && w.length > 1, stem = w.endsWith('*'); if (weak || stem) w = w.slice(0, -1);
      const e = entry(w); e.langs.add(lang); (weak ? e.weak : e.c).add(c);
      const indic = /[\u0900-\u0d7f]/.test(w);
      if ((stem || (indic && [...w].length >= 3)) && !w.includes(' ')) { const k = w.slice(0, 2), l = STEMS.get(k) ?? []; if (!l.some((x) => x.stem === w)) l.push({ stem: w, e }); STEMS.set(k, l); }
      if (lang === 'en' || w.length > 4) for (const x of w.split(' ')) teach(x);
    }
  }
};
read(EN, 'en'); read(HI, 'hi'); read(KN, 'kn'); read(TA, 'ta'); read(TE, 'te'); read(ML, 'ml');
for (const l of STEMS.values()) l.sort((a, b) => b.stem.length - a.stem.length);
for (const w of [...Object.keys(NUMBERS), ...Object.keys(ORDINALS), ...Object.keys(COLOURS)]) teach(w);
for (const w of FILLER) if (w.length > 3) known.add(w); // never "corrected", never a correction
