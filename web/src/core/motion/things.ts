// Made by tools/motion/things.py from things.txt and places.txt: every picture that comes with the app and the words it stands for.
// kind: 1 a thing cut out, 2 a moving picture that fills the screen, 3 both. Words: English, Hindi, Kannada, Tamil, Telugu, Malayalam.
const L = `phone|1|phone smartphone mobile cellphone iphone android|फोन मोबाइल|ಫೋನ್ ಮೊಬೈಲ್|போன் மொபைல் கைபேசி|ఫోన్ మొబైల్|ഫോൺ മൊബൈൽ
laptop|3|laptop computer pc macbook|लैपटॉप कंप्यूटर|ಲ್ಯಾಪ್‌ಟಾಪ್ ಕಂಪ್ಯೂಟರ್ ಗಣಕಯಂತ್ರ|லேப்டாப் கணினி கம்ப்யூட்டர்|ల్యాప్‌టాప్ కంప్యూటర్|ലാപ്ടോപ്പ് കമ്പ്യൂട്ടർ
camera|1|camera dslr photo photography photographer|कैमरा फोटो|ಕ್ಯಾಮೆರಾ ಕ್ಯಾಮರಾ ಫೋಟೋ|கேமரா போட்டோ புகைப்பட|కెమెరా ఫోటో|ക്യാമറ ഫോട്ടോ
cinecamera|3|film movie cinema filmmaker cinematic shoot|फिल्म सिनेमा मूवी शूट|ಸಿನಿಮಾ ಚಿತ್ರ ಫಿಲ್ಮ್ ಶೂಟ್|சினிமா படம் திரைப்பட|సినిమా చిత్రం షూట్|സിനിമ ചിത്രം
clapper|1|action scene director take|सीन डायरेक्टर|ದೃಶ್ಯ ನಿರ್ದೇಶಕ|காட்சி இயக்குநர்|దర్శకుడు సీన్|സംവിധായക
microphone|1|microphone mic podcast voice speak singer sing|माइक आवाज़ पॉडकास्ट|ಮೈಕ್ ಧ್ವನಿ ಪಾಡ್‌ಕಾಸ್ಟ್|மைக் குரல் பாட்காஸ்ட்|మైక్ వాయిస్ పాడ్‌కాస్ట్ గొంతు|മൈക്ക് ശബ്ദം
headphones|1|headphones headphone earphones listen music song|हेडफोन संगीत गाना|ಹೆಡ್‌ಫೋನ್ ಸಂಗೀತ ಹಾಡು|ஹெட்போன் இசை பாடல்|హెడ్‌ఫోన్ సంగీతం పాట|ഹെഡ്ഫോൺ സംഗീതം പാട്ട്
guitar|1|guitar guitarist band|गिटार|ಗಿಟಾರ್|கிட்டார்|గిటార్|ഗിറ്റാർ
drum|1|drum drums beat|ढोल|ಡೋಲು ಡ್ರಮ್|டிரம் மேளம்|డ్రమ్ డోలు|ചെണ്ട ഡ്രം
tv|1|tv television channel show netflix|टीवी चैनल|ಟಿವಿ ಚಾನೆಲ್ ದೂರದರ್ಶನ|டிவி சேனல் தொலைக்காட்சி|టీవీ ఛానల్|ടിവി ചാനൽ
radio|1|radio|रेडियो|ರೇಡಿಯೋ|ரேடியோ வானொலி|రేడియో|റേഡിയോ
typewriter|1|typewriter write writing writer script|लिखना लिखने स्क्रिप्ट|ಬರೆಯ ಬರವಣಿಗೆ ಸ್ಕ್ರಿಪ್ಟ್|எழுத ஸ்கிரிப்ட்|రాయడం స్క్రిప్ట్|എഴുത് സ്ക്രിപ്റ്റ്
book|3|book books read reading study|किताब पढ़ना पढ़ाई पुस्तक|ಪುಸ್ತಕ ಓದು|புத்தக படிக்க|పుస్తకం చదువు|പുസ്തകം വായന
notebook|1|notes notebook|नोट्स|ನೋಟ್ಸ್|குறிப்பு|నోట్స్|
pencil|1|pencil draw drawing sketch|पेंसिल|ಪೆನ್ಸಿಲ್|பென்சில்|పెన్సిల్|പെൻസിൽ
letter|1|letter mail email envelope|चिट्ठी ईमेल मेल|ಪತ್ರ ಇಮೇಲ್|கடிதம் ஈமெயில்|ఉత్తరం ఈమెయిల్|കത്ത് ഇമെയിൽ
newspaper|1|news newspaper headline article media|खबर समाचार अखबार|ಸುದ್ದಿ ಪತ್ರಿಕೆ|செய்தி நாளிதழ்|వార్త పత్రిక న్యూస్|വാർത്ത പത്രം
bulb|1|idea ideas bulb light inspiration creative creativity|आइडिया विचार बल्ब|ಐಡಿಯಾ ಯೋಚನೆ ಆಲೋಚನೆ|யோசனை ஐடியா|ఐడియా ఆలోచన|ഐഡിയ ആശയം
brain|1|brain mind think thinking smart memory|दिमाग सोच|ಮೆದುಳು ಮನಸ್ಸು|மூளை மனசு|మెదడు మనసు|തലച്ചോറ് മനസ്സ്
heart|1|heart love loved passion|दिल प्यार|ಹೃದಯ ಪ್ರೀತಿ|இதயம் காதல் அன்பு|గుండె ప్రేమ|ഹൃദയം സ്നേഹം
eye|1|eye eyes vision watch|आंख आँख नज़र|ಕಣ್ಣು|கண்|కన్ను కళ్ళు|കണ്ണ്
hand|1|hand hands help|हाथ मदद|ಕೈ ಸಹಾಯ|கை உதவி|చేయి సహాయం|കൈ സഹായം
clock|3|clock alarm time minute minutes hour hours morning early|समय घंटा घंटे मिनट वक्त सुबह|ಸಮಯ ಗಂಟೆ ನಿಮಿಷ ಟೈಮ್ ಬೆಳಿಗ್ಗೆ|நேரம் மணி நிமிட|సమయం గంట నిమిష టైమ్|സമയം മണിക്കൂർ മിനിറ്റ്
hourglass|1|wait waiting patience deadline|इंतज़ार सब्र|ಕಾಯ ತಾಳ್ಮೆ|காத்திரு பொறுமை|వేచి ఓపిక|കാത്തിരി ക്ഷമ
calendar|1|calendar day days week weeks month months daily|दिन हफ्ता महीना रोज़|ದಿನ ವಾರ ತಿಂಗಳು|நாள் வாரம் மாதம்|రోజు వారం నెల|ദിവസം ആഴ്ച മാസം
money|3|money cash rich income salary earn earning earnings paid|पैसा पैसे कमाई सैलरी रुपये|ಹಣ ದುಡ್ಡು ಸಂಬಳ|பணம் காசு சம்பளம்|డబ్బు జీతం|പണം കാശ് ശമ്പളം
coin|1|coin coins gold price cost|सोना कीमत सिक्का|ಚಿನ್ನ ಬೆಲೆ ನಾಣ್ಯ|தங்கம் விலை|బంగారం ధర|സ്വർണം വില
wallet|1|wallet spend spending save saving savings|बचत खर्च बटुआ|ಉಳಿತಾಯ ಖರ್ಚು|சேமிப்பு செலவு|పొదుపు ఖర్చు|സമ്പാദ്യം ചെലവ്
piggy|1|bank invest investing investment|बैंक निवेश|ಬ್ಯಾಂಕ್ ಹೂಡಿಕೆ|வங்கி முதலீடு|బ్యాంక్ పెట్టుబడి|ബാങ്ക് നിക്ഷേപം
card|1|card credit loan debt payment pay|कार्ड लोन कर्ज़|ಕಾರ್ಡ್ ಸಾಲ|கார்டு கடன்|కార్డ్ అప్పు|കാർഡ് കടം വായ്പ
cart|3|shopping shop buy buying cart order ecommerce market bazaar|खरीद शॉपिंग बाज़ार|ಖರೀದಿ ಶಾಪಿಂಗ್ ಮಾರುಕಟ್ಟೆ ಪೇಟೆ|வாங்க ஷாப்பிங் சந்தை|కొనుగోలు షాపింగ్ మార్కెట్|ഷോപ്പിംഗ് ചന്ത
bag|1|sale sales sell selling discount offer|सेल बेचना ऑफर|ಮಾರಾಟ ಆಫರ್ ಸೇಲ್|விற்பனை சலுகை|అమ్మకం ఆఫర్|വിൽപ്പന ഓഫർ
box|1|box package delivery product products|डिब्बा प्रोडक्ट|ಪೆಟ್ಟಿಗೆ ಪ್ರಾಡಕ್ಟ್ ಉತ್ಪನ್ನ|பெட்டி பொருள்|పెట్టె ప్రొడక్ట్|പെട്ടി ഉൽപ്പന്നം
gift|1|gift present surprise free bonus|तोहफा गिफ्ट मुफ्त फ्री|ಉಡುಗೊರೆ ಗಿಫ್ಟ್ ಉಚಿತ ಫ್ರೀ|பரிசு இலவச|బహుమతి ఉచిత గిఫ్ట్|സമ്മാനം സൗജന്യ
trophy|1|trophy win winner winning success successful award best|जीत सफलता सफल|ಗೆಲುವು ಯಶಸ್ಸು ಬಹುಮಾನ|வெற்றி விருது|విజయం గెలుపు అవార్డు|വിജയം അവാർഡ്
medal|1|medal champion first|मेडल|ಪದಕ|பதக்கம்|పతకం|മെഡൽ
crown|1|crown king queen boss|राजा रानी ताज|ರಾಜ ರಾಣಿ ಕಿರೀಟ|ராஜா ராணி கிரீடம்|రాజు రాణి కిరీటం|രാജാവ് റാണി കിരീടം
target|1|target goal goals focus aim|लक्ष्य फोकस|ಗುರಿ ಫೋಕಸ್|இலக்கு|లక్ష్యం ఫోకస్|ലക്ഷ്യം
rocket|3|rocket launch startup|रॉकेट स्टार्टअप|ರಾಕೆಟ್ ಸ್ಟಾರ್ಟಪ್|ராக்கெட்|రాకెట్ ఎదుగుదల స్టార్టప్|റോക്കറ്റ്
ladder|1|ladder climb level step career|सीढ़ी करियर|ಏಣಿ ಮೆಟ್ಟಿಲು ವೃತ್ತಿ|ஏணி படி|నిచ్చెన మెట్టు కెరీర్|ഏണി
key|1|key secret unlock solution access|चाबी राज़ समाधान|ಕೀಲಿ ರಹಸ್ಯ ಪರಿಹಾರ|சாவி ரகசிய தீர்வு|తాళంచెవి రహస్య పరిష్కారం|താക്കോൽ രഹസ്യം പരിഹാരം
lock|1|lock locked security secure password privacy private safe|ताला सुरक्षा पासवर्ड|ಬೀಗ ಭದ್ರತೆ ಪಾಸ್‌ವರ್ಡ್ ಸುರಕ್ಷ|பூட்டு பாதுகாப்பு|తాళం భద్రత పాస్‌వర్డ్|പൂട്ട് സുരക്ഷ
shield|1|shield protect protection defend|बचाव रक्षा|ರಕ್ಷಣೆ|கவசம்|రక్షణ|സംരക്ഷണം
magnifier|1|search find looking research discover google|खोज ढूंढ|ಹುಡುಕ ಸಂಶೋಧನೆ|தேட ஆராய்ச்சி|వెతుకు పరిశోధన|തിരയ ഗവേഷണം
telescope|1|telescope future explore curiosity curious|भविष्य|ಭವಿಷ್ಯ ಕುತೂಹಲ|எதிர்கால|భవిష్యత్|ഭാവി
glasses|1|glasses spectacles|चश्मा|ಕನ್ನಡಕ|கண்ணாடி|కళ్ళజోడు|കണ്ണട
magnet|1|magnet attract audience followers|फॉलोअर्स|ಫಾಲೋವರ್ಸ್|ஃபாலோயர்ஸ்|ఫాలోవర్స్|ഫോളോവേഴ്സ്
megaphone|1|announce announcement loud marketing promote advertising viral|मार्केटिंग वायरल|ಮಾರ್ಕೆಟಿಂಗ್ ಪ್ರಚಾರ ವೈರಲ್|விளம்பரம் வைரல்|మార్కెటింగ్ ప్రచారం వైరల్|പരസ്യം വൈറൽ
bell|1|bell notification subscribe reminder|घंटी सब्सक्राइब|ಗಂಟೆಮಣಿ ಸಬ್‌ಸ್ಕ್ರೈಬ್|சப்ஸ்கிரைப்|గంటమోగు సబ్‌స్క్రైబ్|സബ്സ്ക്രൈബ്
robot|3|robot ai artificial automation bot chatgpt|रोबोट एआई|ರೋಬೋಟ್ ಎಐ|ரோபோ ஏஐ|రోబో ఏఐ|റോബോട്ട് എഐ
gear|1|gear settings system process machine engine|मशीन सिस्टम|ಯಂತ್ರ ವ್ಯವಸ್ಥೆ|இயந்திர|యంత్రం వ్యవస్థ|യന്ത്രം
tools|1|tool tools fix repair build building|औज़ार ठीक|ಉಪಕರಣ ರಿಪೇರಿ|கருவி|పనిముట్టు రిపేర్|ഉപകരണം
hammer|1|hammer hard|हथौड़ा|ಸುತ್ತಿಗೆ|சுத்தியல்|సుత్తి|ചുറ്റിക
scissors|1|cut cutting edit editing editor trim|एडिटिंग एडिट काट|ಎಡಿಟಿಂಗ್ ಎಡಿಟ್ ಕತ್ತರಿ|எடிட்டிங் வெட்ட|ఎడిటింగ్ కత్తెర|എഡിറ്റിംഗ് കത്രിക
filmroll|1|reel reels clip clips footage|रील|ರೀಲ್ಸ್ ರೀಲ್|ரீல்|రీల్|റീൽ
paint|1|paint painting art artist design designer color colour|कला डिज़ाइन रंग|ಕಲೆ ಡಿಸೈನ್ ಬಣ್ಣ|கலை வண்ணம் டிசைன்|కళ రంగు డిజైన్|കല നിറം ഡിസൈൻ
puzzle|1|puzzle problem problems complicated confusing|समस्या परेशानी|ಸಮಸ್ಯೆ ತೊಂದರೆ|பிரச்சனை|సమస్య|പ്രശ്നം
chess|1|strategy chess game move|रणनीति शतरंज|ತಂತ್ರ ಚದುರಂಗ|உத்தி சதுரங்க|వ్యూహం చదరంగం|തന്ത്രം ചെസ്സ്
gamepad|3|gaming gamer games play playing console|गेम खेल|ಗೇಮ್ ಆಟ|கேம் விளையாட்டு|గేమ్ ఆట|ഗെയിം കളി
dice|1|luck lucky chance risk random|किस्मत जोखिम|ಅದೃಷ್ಟ|அதிர்ஷ்ட|అదృష్టం|ഭാഗ്യം
bomb|1|bomb explode explosion|बम|ಬಾಂಬ್|குண்டு|బాంబు|ബോംബ്
fire|3|fire hot burn trending|आग|ಬೆಂಕಿ|நெருப்பு தீ|నిప్పు మంట|തീ
trash|1|trash garbage delete waste useless|कचरा बेकार|ಕಸ ವ್ಯರ್ಥ|குப்பை வீண்|చెత్త వ్యర్థ|മാലിന്യം
battery|1|battery energy charge power tired|बैटरी ऊर्जा एनर्जी|ಬ್ಯಾಟರಿ ಶಕ್ತಿ|பேட்டரி சக்தி|బ్యాటరీ శక్తి|ബാറ്ററി ഊർജം
plug|1|electricity electric|बिजली|ವಿದ್ಯುತ್ ಕರೆಂಟ್|மின்சார இணைய|విద్యుత్ కరెంట్|വൈദ്യുതി
globe|1|world globe global earth international country|दुनिया देश विश्व|ಪ್ರಪಂಚ ಜಗತ್ತು ದೇಶ|உலக நாடு|ప్రపంచం దేశం|ലോകം രാജ്യം
compass|1|direction compass guide lost|दिशा|ದಿಕ್ಕು|திசை|దిశ|ദിശ
map|1|map location place route|जगह नक्शा|ಜಾಗ ಸ್ಥಳ ನಕ್ಷೆ|இடம் வரைபடம்|స్థలం ప్రదేశం మ్యాప్|സ്ഥലം മാപ്പ്
suitcase|3|travel traveling trip vacation holiday tour|यात्रा सफर छुट्टी|ಪ್ರವಾಸ ಪ್ರಯಾಣ ಟ್ರಿಪ್ ರಜೆ|பயணம் சுற்றுலா விடுமுறை|ప్రయాణం ట్రిప్ సెలవు|യാത്ര അവധി
backpack|3|backpack hiking trek trekking hike adventure|ट्रेकिंग|ಟ್ರೆಕ್ಕಿಂಗ್ ಚಾರಣ ಸಾಹಸ|மலையேற்றம் சாகச|ట్రెక్కింగ్ సాహసం|ട്രെക്കിംഗ് സാഹസികത
plane|3|plane flight airplane airport fly flying abroad|हवाई जहाज़ उड़ान विदेश|ವಿಮಾನ ವಿದೇಶ|விமான வெளிநாடு|విమానం విదేశ|വിമാനം വിദേശ
car|3|car drive driving cars|गाड़ी कार|ಕಾರು ಗಾಡಿ|கார் வண்டி|కారు బండి|കാർ വണ്ടി
motorbike|3|bike motorcycle motorbike ride riding rider|बाइक|ಬೈಕ್|பைக்|బైక్|ബൈക്ക്
bicycle|1|bicycle cycling cycle|साइकिल|ಸೈಕಲ್|சைக்கிள் மிதிவண்டி|సైకిల్|സൈക്കിൾ
rickshaw|1|auto rickshaw|ऑटो रिक्शा|ಆಟೋ ರಿಕ್ಷಾ|ஆட்டோ|ఆటో|ഓട്ടോ
bus|1|bus|बस|ಬಸ್|பஸ் பேருந்து|బస్సు|ബസ്
train|3|train railway metro|ट्रेन रेल|ರೈಲು ಟ್ರೈನ್ ಮೆಟ್ರೋ|ரயில்|రైలు ట్రైన్|ട്രെയിൻ തീവണ്ടി
ship|1|ship boat sail|जहाज़ नाव|ಹಡಗು ದೋಣಿ|கப்பல் படகு|ఓడ పడవ|കപ്പൽ വള്ളം
drone|1|drone aerial|ड्रोन|ಡ್ರೋನ್|ட்ரோன்|డ్రోన్|ഡ്രോൺ
house|3|house home rent apartment property|घर मकान किराया|ಮನೆ ಬಾಡಿಗೆ|வீடு வாடகை|ఇల్లు అద్దె|വീട് വാടക
building|3|office company business corporate building|ऑफिस कंपनी बिज़नेस व्यापार|ಆಫೀಸ್ ಕಂಪನಿ ವ್ಯಾಪಾರ ಬಿಸಿನೆಸ್ ಕಚೇರಿ|அலுவலக நிறுவன வியாபார|ఆఫీస్ కంపెనీ వ్యాపారం|ഓഫീസ് കമ്പനി ബിസിനസ്
castle|3|castle palace dream dreams imagination|सपना महल|ಕನಸು ಅರಮನೆ|கனவு அரண்மனை|కల కోట|സ്വപ്നം കൊട്ടാരം
temple|3|temple god pray|मंदिर भगवान|ದೇವಸ್ಥಾನ ದೇವರು|கோவில் கடவுள்|గుడి దేవుడు|ക്ഷേത്രം ദൈവം
briefcase|3|job jobs work working interview office career client|नौकरी काम जॉब इंटरव्यू|ಕೆಲಸ ಉದ್ಯೋಗ ಜಾಬ್ ಇಂಟರ್ವ್ಯೂ|வேலை|ఉద్యోగం పని జాబ్|ജോലി
gradcap|3|school college student students learn learning degree education teacher course|स्कूल कॉलेज सीखना शिक्षा छात्र|ಶಾಲೆ ಕಾಲೇಜು ಕಲಿಯ ಶಿಕ್ಷಣ ವಿದ್ಯಾರ್ಥಿ|பள்ளி கல்லூரி கற்க கல்வி|స్కూల్ కాలేజీ నేర్చు విద్య|സ്കൂൾ കോളേജ് പഠന വിദ്യാർഥി
microscope|1|science scientist lab experiment test testing|विज्ञान टेस्ट|ವಿಜ್ಞಾನ ಪರೀಕ್ಷೆ|அறிவியல் சோதனை|విజ్ఞాన పరీక్ష సైన్స్|ശാസ്ത്രം പരീക്ഷണം
scale|1|balance compare comparison versus fair law justice|तुलना संतुलन न्याय|ಹೋಲಿಕೆ ಸಮತೋಲನ ನ್ಯಾಯ|ஒப்பீடு சமநிலை நீதி|పోలిక సమతుల్యత న్యాయం|താരതമ്യം നീതി
stairs|1|stairs steps progress improve improvement better|सुधार बेहतर|ಸುಧಾರಣೆ ಪ್ರಗತಿ|முன்னேற்றம்|మెరుగు ప్రగతి|പുരോഗതി
mountain|3|mountain mountains peak hill hills|पहाड़|ಬೆಟ್ಟ ಪರ್ವತ ಗುಡ್ಡ|மலை|కొండ పర్వతం|മല പർവതം
tree|3|tree trees forest nature|पेड़ जंगल प्रकृति|ಮರ ಕಾಡು ಪ್ರಕೃತಿ|மரம் காடு இயற்கை|చెట్టు అడవి ప్రకృతి|മരം കാട് പ്രകൃതി
plant|1|plant seed garden start beginning|पौधा बीज शुरुआत|ಗಿಡ ಬೀಜ ಆರಂಭ|செடி விதை தொடக்கம்|మొక్క విత్తనం ప్రారంభం|ചെടി വിത്ത് തുടക്കം
flower|1|flower flowers lotus beauty beautiful|फूल सुंदर|ಹೂವು ಸುಂದರ|பூ அழகு|పువ్వు అందం|പൂവ് സൗന്ദര്യം
sun|1|sun sunny summer|सूरज गर्मी|ಸೂರ್ಯ ಬಿಸಿಲು|சூரிய வெயில்|సూర్యుడు ఎండ|സൂര്യൻ വെയിൽ
moon|3|moon night sleep star stars space universe|चांद रात नींद तारे अंतरिक्ष|ಚಂದ್ರ ರಾತ್ರಿ ನಿದ್ದೆ ನಿದ್ರೆ ನಕ್ಷತ್ರ ಬಾಹ್ಯಾಕಾಶ|நிலா இரவு தூக்கம் நட்சத்திர விண்வெளி|చంద్రుడు రాత్రి నిద్ర నక్షత్రం అంతరిక్షం|ചന്ദ്രൻ രാത്രി ഉറക്കം നക്ഷത്രം ബഹിരാകാശം
cloud|1|cloud weather sky|बादल मौसम आसमान|ಮೋಡ ಹವಾಮಾನ ಆಕಾಶ|மேகம் வானம்|మేఘం వాతావరణం ఆకాశం|മേഘം ആകാശം
umbrella|3|umbrella rain rainy monsoon|छाता बारिश|ಛತ್ರಿ ಮಳೆ|குடை மழை|గొడుగు వర్షం|കുട മഴ
water|1|water drink hydrate|पानी|ನೀರು|தண்ணீர்|నీళ్ళు నీరు|വെള്ളം
tea|3|tea chai break|चाय|ಚಹಾ ಟೀ|தேநீர் டீ|టీ చాయ్|ചായ
coffee|3|coffee cafe caffeine|कॉफी|ಕಾಫಿ|காபி|కాఫీ|കാപ്പി
food|3|food eat eating lunch dinner hungry restaurant|खाना भोजन|ಊಟ ತಿನ್ನ ಆಹಾರ|சாப்பாடு உணவு|భోజనం తిను ఆహారం|ഭക്ഷണം ഊണ്
dosa|1|dosa breakfast idli|डोसा नाश्ता|ದೋಸೆ ತಿಂಡಿ ಇಡ್ಲಿ|தோசை இட்லி|దోసె ఇడ్లీ టిఫిన్|ദോശ ഇഡ്ഡലി
burger|1|burger junk fastfood|बर्गर|ಬರ್ಗರ್|பர்கர்|బర్గర్|ബർഗർ
pizza|1|pizza|पिज़्ज़ा|ಪಿಜ್ಜಾ|பீட்சா|పిజ్జా|പിസ്സ
apple|1|fruit apple healthy diet nutrition|फल सेब|ಹಣ್ಣು ಸೇಬು|பழம் ஆப்பிள்|పండు యాపిల్|പഴം ആപ്പിൾ
cooking|1|cook cooking recipe kitchen chef|पकाना रेसिपी रसोई|ಅಡುಗೆ ರೆಸಿಪಿ|சமையல்|వంట రెసిపీ|പാചകം അടുക്കള
cake|1|cake birthday celebrate celebration party|जन्मदिन केक पार्टी|ಹುಟ್ಟುಹಬ್ಬ ಕೇಕ್ ಪಾರ್ಟಿ|பிறந்தநாள் கேக்|పుట్టినరోజు కేక్ పార్టీ|പിറന്നാൾ കേക്ക്
diya|3|diwali festival lamp diya|दिवाली त्योहार दीया|ದೀಪಾವಳಿ ಹಬ್ಬ ದೀಪ|தீபாவளி திருவிழா விளக்கு|దీపావళి పండుగ దీపం|ദീപാവലി ഉത്സവം വിളക്ക്
balloon|1|balloon happy fun joy happiness|खुशी खुश मज़ा|ಖುಷಿ ಸಂತೋಷ ಮಜಾ|மகிழ்ச்சி சந்தோஷ|సంతోషం ఆనందం సరదా|സന്തോഷം
dumbbell|3|gym workout fitness exercise strong strength muscle train training|जिम कसरत फिटनेस|ಜಿಮ್ ವ್ಯಾಯಾಮ ಫಿಟ್‌ನೆಸ್|ஜிம் உடற்பயிற்சி|జిమ్ వ్యాయామం|ജിം വ്യായാമം
shoes|3|run running shoes walk walking marathon|दौड़ जूते चलना|ಓಟ ಶೂ ನಡೆಯ|ஓட்டம் காலணி நடை|పరుగు షూ నడక|ഓട്ടം ഷൂ നടത്തം
cricket|3|cricket ipl batsman|क्रिकेट|ಕ್ರಿಕೆಟ್|கிரிக்கெட்|క్రికెట్|ക്രിക്കറ്റ്
football|1|football soccer sport sports|फुटबॉल|ಫುಟ್‌ಬಾಲ್ ಕ್ರೀಡೆ|கால்பந்து|ఫుట్‌బాల్ క్రీడ|ഫുട്ബോൾ
stethoscope|3|doctor health hospital medical disease|डॉक्टर सेहत अस्पताल स्वास्थ्य|ವೈದ್ಯ ಆರೋಗ್ಯ ಆಸ್ಪತ್ರೆ ಡಾಕ್ಟರ್|மருத்துவ ஆரோக்கிய|డాక్టర్ ఆరోగ్యం ఆసుపత్రి|ഡോക്ടർ ആരോഗ്യം ആശുപത്രി
pills|1|medicine medicines pill tablet|दवा दवाई|ಔಷಧ ಮಾತ್ರೆ|மருந்து|మందు|മരുന്ന്
dog|1|dog dogs pet puppy|कुत्ता|ನಾಯಿ|நாய்|కుక్క|നായ
cat|1|cat cats kitten|बिल्ली|ಬೆಕ್ಕು|பூனை|పిల్లి|പൂച്ച
elephant|1|elephant big huge|हाथी|ಆನೆ|யானை|ఏనుగు|ആന
tiger|1|tiger wild wildlife|बाघ|ಹುಲಿ|புலி|పులి|കടുവ
lion|1|lion brave courage confident confidence fear|शेर हिम्मत डर|ಸಿಂಹ ಧೈರ್ಯ ಭಯ|சிங்க தைரிய பயம்|సింహం ధైర్యం భయం|സിംഹം ധൈര്യം ഭയം
bird|1|bird birds freedom free|पक्षी आज़ादी|ಹಕ್ಕಿ ಸ್ವಾತಂತ್ರ್ಯ|பறவை சுதந்திர|పక్షి స్వేచ్ఛ|പക്ഷി സ്വാതന്ത്ര്യം
fish|1|fish|मछली|ಮೀನು|மீன்|చేప|മീൻ
snail|1|slow slowly|धीरे धीमा|ನಿಧಾನ|மெதுவா|నెమ్మది|പതുക്കെ
cheetah|1|fast faster quick quickly speed|तेज़ जल्दी स्पीड|ವೇಗ ಬೇಗ ಸ್ಪೀಡ್|வேகம் சீக்கிரம்|వేగం త్వరగా స్పీడ్|വേഗം പെട്ടെന്ന്
shirt|1|clothes fashion shirt dress style outfit|कपड़े फैशन|ಬಟ್ಟೆ ಫ್ಯಾಷನ್|உடை ஆடை ஃபேஷன்|బట్టలు ఫ్యాషన్|വസ്ത്രം ഫാഷൻ
watch|1|watches wristwatch luxury|घड़ी|ಗಡಿಯಾರ ವಾಚ್|கடிகாரம்|గడియారం వాచ్|വാച്ച് ഘടികാരം
diamond|1|diamond value valuable quality premium|हीरा क्वालिटी|ವಜ್ರ ಗುಣಮಟ್ಟ ಕ್ವಾಲಿಟಿ|வைரம் தரம்|వజ్రం నాణ్యత|വജ്രം ഗുണനിലവാരം
sofa|3|sofa room furniture relax comfortable lazy|कमरा सोफा आराम|ಕೋಣೆ ಸೋಫಾ ಆರಾಮ|அறை சோபா ஓய்வு|గది సోఫా విశ్రాంతి|മുറി സോഫ വിശ്രമം
door|3|door open opportunity opportunities|दरवाज़ा मौका अवसर|ಬಾಗಿಲು ಅವಕಾಶ|கதவு வாய்ப்பு|తలుపు అవకాశం|വാതിൽ അവസരം
mirror|1|mirror yourself myself self|आईना खुद|ಕನ್ನಡಿ|முகக்கண்ணாடி|అద్దం|കണ്ണാടി
chain|1|habit habits chain stuck addiction|आदत|ಅಭ್ಯಾಸ|பழக்கம்|అలవాటు|ശീലം
handshake|1|deal partner agreement collaboration trust|भरोसा|ನಂಬಿಕೆ|நம்பிக்கை|నమ్మకం|സുഹൃത്ത് വിശ്വാസം
chat|1|chat message messages comment comments talk conversation whatsapp|मैसेज बात कमेंट|ಸಂದೇಶ ಮಾತು ಕಾಮೆಂಟ್ ಮೆಸೇಜ್|செய்தியனுப்பு பேச்சு கமெண்ட்|మెసేజ్ మాట కామెంట్|സന്ദേശം സംസാര കമന്റ്
server|3|server data database code coding software developer programming website app|डेटा सॉफ्टवेयर कोडिंग वेबसाइट ऐप|ಡೇಟಾ ಸಾಫ್ಟ್‌ವೇರ್ ಕೋಡಿಂಗ್ ವೆಬ್‌ಸೈಟ್ ಆ್ಯಪ್|டேட்டா மென்பொருள் கோடிங்|డేటా సాఫ్ట్‌వేర్ కోడింగ్ యాప్|ഡാറ്റ സോഫ്റ്റ്‌വെയർ കോഡിംഗ് ആപ്പ്
keyboard|1|keyboard type typing shortcut|कीबोर्ड|ಕೀಬೋರ್ಡ್|கீபோர்டு|కీబోర్డ్|കീബോർഡ്
stage|3|stage perform performance dance dancing drama theatre|नाच मंच|ನೃತ್ಯ ವೇದಿಕೆ ನಾಟಕ|நடனம் மேடை நாடகம்|నృత్యం వేదిక నాటకం|നൃത്തം വേദി നാടകം
arrowup|1|growth grow growing increase increased rising profit boost|ग्रोथ बढ़ना बढ़त मुनाफा तरक्की|ಬೆಳವಣಿಗೆ ಹೆಚ್ಚಳ ಲಾಭ|வளர்ச்சி லாபம்|వృద్ధి లాభం|വളർച്ച ലാഭം
arrowdown|1|loss losses lose losing decrease drop fall falling|नुकसान घाटा गिरावट|ನಷ್ಟ ಇಳಿಕೆ|நஷ்டம் இழப்பு|నష్టం|നഷ്ടം
play|1|video videos youtube vlog|वीडियो यूट्यूब|ವಿಡಿಯೋ ವೀಡಿಯೊ ಯೂಟ್ಯೂಬ್|வீடியோ யூடியூப்|వీడియో యూట్యూబ్|വീഡിയോ യൂട്യൂബ്
team|1|team teams group friend friends family together community customer customers|टीम दोस्त परिवार ग्राहक|ತಂಡ ಸ್ನೇಹಿತ ಗೆಳೆಯ ಕುಟುಂಬ ಗ್ರಾಹಕ|குழு நண்பர் குடும்ப வாடிக்கையாளர்|జట్టు స్నేహితుడు కుటుంబం|ടീം സുഹൃത്ത് കുടുംബം
warning|1|warning danger dangerous careful mistake mistakes error wrong|खतरा सावधान गलती|ಅಪಾಯ ಎಚ್ಚರಿಕೆ ತಪ್ಪು|ஆபத்து எச்சரிக்கை தவறு|ప్రమాదం జాగ్రత్త తప్పు|അപകടം മുന്നറിയിപ്പ് തെറ്റ്
checklist|1|list checklist plan planning todo task tasks|योजना प्लान सूची|ಯೋಜನೆ ಪ್ಲಾನ್ ಪಟ್ಟಿ|திட்டம் பட்டியல்|ప్రణాళిక ప్లాన్ జాబితా|പദ്ധതി പ്ലാൻ പട്ടിക
wifi|1|internet wifi network online connection|इंटरनेट ऑनलाइन|ಇಂಟರ್ನೆಟ್ ಆನ್‌ಲೈನ್|இணையம் ஆன்லைன்|ఇంటర్నెట్ ఆన్‌లైన్|ഇന്റർനെറ്റ് ഓൺലൈൻ
thumbsup|1|like likes liked support great|लाइक|ಲೈಕ್ ಬೆಂಬಲ|லைக் ஆதரவு|లైక్ మద్దతు|ലൈക്ക് പിന്തുണ
city|2|city bangalore bengaluru mumbai delhi chennai hyderabad town urban|शहर बेंगलुरु मुंबई दिल्ली|ನಗರ ಬೆಂಗಳೂರು ಸಿಟಿ ಮೈಸೂರು|நகரம் சென்னை பெங்களூர்|నగరం హైదరాబాద్ సిటీ|നഗരം കൊച്ചി ബാംഗ്ലൂർ
traffic|2|traffic jam road street commute|सड़क ट्रैफिक|ರಸ್ತೆ ಟ್ರಾಫಿಕ್|சாலை டிராஃபிக்|రోడ్డు ట్రాఫిక్|റോഡ് ട്രാഫിക്
village|2|village rural|गांव|ಹಳ್ಳಿ ಊರು|கிராம ஊர்|గ్రామం పల్లె ఊరు|ഗ്രാമം നാട്
beach|2|beach sea ocean wave waves|समुद्र|ಸಮುದ್ರ ಕಡಲು ಬೀಚ್|கடல் கடற்கரை|సముద్రం బీచ్|കടൽ ബീച്ച്
river|2|river lake|नदी झील|ನದಿ ಕೆರೆ|ஆறு ஏரி|నది చెరువు|പുഴ കായൽ
waterfall|2|waterfall falls|झरना|ಜಲಪಾತ|அருவி நீர்வீழ்ச்சி|జలపాతం|വെള്ളച്ചാട്ടം
crowd|2|crowd people audience everyone million millions|लोग भीड़|ಜನ ಜನರು|மக்கள் கூட்டம்|ప్రజలు జనం|ആളുകൾ ജനങ്ങൾ
sunrise|2|sunrise sunset tomorrow hope|सूर्योदय कल उम्मीद|ಸೂರ್ಯೋದಯ ನಾಳೆ|சூரிய உதயம் நாளை|సూర్యోదయం రేపు|സൂര്യോദയം നാളെ
farm|2|farm farmer agriculture crop|खेत किसान|ಹೊಲ ರೈತ ಕೃಷಿ|விவசாய வயல்|పొలం రైతు వ్యవసాయం|കൃഷി കർഷക വയൽ`;
export interface Thing { id: string; kind: number; words: string[][] }
export const THINGS: Thing[] = L.split('\n').map((l) => { const [id, kind, ...w] = l.split('|'); return { id, kind: +kind, words: w.map((x) => x.split(' ').filter(Boolean)) }; });
