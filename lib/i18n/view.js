// Small screen texts from the server for the five newer languages: the body-picture words ("where does it hurt")
// and the weekly BP / sugar sentence on the elder's health page. Written by the team's AI assistant, to be read by a native speaker.
export const REGION = {
  bn: { head: 'মাথা', neck: 'ঘাড় / কাঁধ', chest: 'বুক', stomach: 'পেট', back: 'কোমর / পিঠ', arm: 'হাত', knee: 'হাঁটু', leg: 'পা' },
  mr: { head: 'डोकं', neck: 'मान / खांदा', chest: 'छाती', stomach: 'पोट', back: 'कंबर / पाठ', arm: 'हात', knee: 'गुडघा', leg: 'पाय' },
  te: { head: 'తల', neck: 'మెడ / భుజం', chest: 'ఛాతీ', stomach: 'కడుపు', back: 'నడుము / వీపు', arm: 'చేయి', knee: 'మోకాలు', leg: 'కాలు' },
  ta: { head: 'தலை', neck: 'கழுத்து / தோள்', chest: 'நெஞ்சு', stomach: 'வயிறு', back: 'இடுப்பு / முதுகு', arm: 'கை', knee: 'முழங்கால்', leg: 'கால்' },
  gu: { head: 'માથું', neck: 'ગરદન / ખભો', chest: 'છાતી', stomach: 'પેટ', back: 'કમર / પીઠ', arm: 'હાથ', knee: 'ઘૂંટણ', leg: 'પગ' },
};

export const VIEW = {
  bn: { bp: 'BP', sugar: 'সুগার', out: 'আপনার {name} এই সপ্তাহে {n} বার নির্ধারিত সীমার বাইরে ছিল। ডাক্তার ও পরিবার জানেন।', fine: 'আপনার {name} এই সপ্তাহে ঠিক ছিল ✅' },
  mr: { bp: 'BP', sugar: 'शुगर', out: 'तुमचा {name} या आठवड्यात {n} वेळा ठरलेल्या मर्यादेबाहेर होता. डॉक्टर आणि कुटुंबाला माहीत आहे.', fine: 'तुमचा {name} या आठवड्यात ठीक होता ✅' },
  te: { bp: 'BP', sugar: 'షుగర్', out: 'మీ {name} ఈ వారం {n} సార్లు నిర్ణీత పరిధి దాటింది. మీ డాక్టర్‌కి, కుటుంబానికి తెలుసు.', fine: 'మీ {name} ఈ వారం సాధారణంగా ఉంది ✅' },
  ta: { bp: 'BP', sugar: 'சர்க்கரை', out: 'உங்கள் {name} இந்த வாரம் {n} முறை நிர்ணயித்த வரம்பைத் தாண்டியது. உங்கள் மருத்துவருக்கும் குடும்பத்துக்கும் தெரியும்.', fine: 'உங்கள் {name} இந்த வாரம் நன்றாக இருந்தது ✅' },
  gu: { bp: 'BP', sugar: 'સુગર', out: 'તમારું {name} આ અઠવાડિયે {n} વાર નક્કી કરેલી મર્યાદાની બહાર હતું. ડૉક્ટર અને પરિવાર જાણે છે.', fine: 'તમારું {name} આ અઠવાડિયે બરાબર હતું ✅' },
};
