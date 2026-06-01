export const CITIES = [
  "adana", "adıyaman", "afyon", "afyonkarahisar", "ağrı", "amasya", "ankara", "antalya", 
  "artvin", "aydın", "balıkesir", "bilecik", "bingöl", "bitlis", "bolu", "burdur", "bursa", 
  "çanakkale", "çankırı", "çorum", "denizli", "diyarbakır", "edirne", "elazığ", "erzincan", 
  "erzurum", "eskişehir", "gaziantep", "giresun", "gümüşhane", "hakkari", "hatay", "ısparta", 
  "mersin", "istanbul", "izmir", "kars", "kastamonu", "kayseri", "kırklareli", "kırşehir", 
  "kocaeli", "konya", "kütahya", "malatya", "manisa", "kahramanmaraş", "mardin", "muğla", 
  "muş", "nevşehir", "niğde", "ordu", "rize", "sakarya", "samsun", "siirt", "sinop", "sivas", 
  "tekirdağ", "tokat", "trabzon", "tunceli", "şanlıurfa", "urfa", "uşak", "van", "yozgat", 
  "zonguldak", "aksaray", "bayburt", "karaman", "kırıkkale", "batman", "şırnak", "bartın", 
  "ardahan", "ığdır", "yalova", "karabük", "kilis", "osmaniye", "düzce"
];

export async function checkWordValid(word: string, category: string, letter: string): Promise<boolean> {
  const w = word.trim().toLocaleLowerCase('tr-TR');
  const startL = letter.toLocaleLowerCase('tr-TR');
  
  if (!w) return false;
  if (!w.startsWith(startL)) return false;
  
  // Gibberish check: Check if word has more than 3 consecutive consonants
  const consonants = "bcçdfgğhjklmnprsştvyzqwxy";
  let consecCons = 0;
  for (const char of w) {
    if (consonants.includes(char)) {
      consecCons++;
      if (consecCons >= 4) return false; // invalid gibberish like 'astanklı'
    } else {
      consecCons = 0;
    }
  }
  
  // Check for same letter repeated 3 times like "aaa"
  if (/(.)\1\1/.test(w)) return false;

  // Length check
  if (w.length < 2) return false;
  
  if (category === "sehir") {
    // if it exactly matches a Turkish city, it's valid
    if (CITIES.includes(w)) return true;
    // else we just let it pass if it looks okay (foreign cities)
  }
  
  // If we had a dictionary API we would check here.
  // For now, heuristic is enough to stop obvious gibberish.
  return true;
}
