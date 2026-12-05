// Dil desteği (i18n): sitenin dilini belirler ve arayüz metinlerini verir.
//
// İki tür metin var:
//   - Arayüz metinleri (düğmeler, ipuçları, ekran okuyucu etiketleri) → data/i18n/<dil>.json,
//     kodda t('anahtar') ile kullanılır.
//   - İçerik (bölümler, projeler…) → data/content.<dil>.json; yapısı iki dilde aynı.
//
// Dil şu sırayla belirlenir:
//   1. Adresteki ?lang=en (paylaşılan link)  2. Kullanıcının daha önceki seçimi (localStorage)
//   3. Tarayıcı dili: Türkçe ise tr, değilse en
// Dil değişince sayfa aynı adreste yeniden yüklenir (görseller önbellekte olduğu için anlık).

export const LANGUAGES = ['tr', 'en'];
const FALLBACK = 'tr'; // bir dosya ya da anahtar eksikse Türkçesi kullanılır
const STORAGE_KEY = 'lang';

let current = FALLBACK;
let strings = {};
let fallbackStrings = {};

export function detectLanguage() {
  const fromUrl = new URLSearchParams(window.location.search).get('lang');
  if (LANGUAGES.includes(fromUrl)) return fromUrl;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (LANGUAGES.includes(saved)) return saved;
  } catch {
    // depolama kullanılamıyor (ör. gizli pencere); tarayıcı diline bakarız
  }
  const browser = (navigator.languages?.[0] || navigator.language || '').toLowerCase();
  return browser.startsWith('tr') ? 'tr' : 'en';
}

export function getLanguage() {
  return current;
}

// Seçilen dilin arayüz metinlerini yükler. Dosya yoksa ya da bir anahtar eksikse Türkçesine düşer.
// Türkçe (yedek) ve seçilen dil aynı anda istenir; sırayla istemek yavaş bağlantıda ilk ekranı
// bir gidiş-dönüş daha geciktirirdi.
export async function loadLanguage(lang) {
  const chosen = lang !== FALLBACK
    ? fetchJson(`data/i18n/${lang}.json`).catch(() => null) // yoksa site Türkçe kalır
    : null;
  fallbackStrings = await fetchJson(`data/i18n/${FALLBACK}.json`);
  const chosenStrings = await chosen;
  strings = chosenStrings ?? fallbackStrings;
  current = chosenStrings ? lang : FALLBACK; // sayfa dili de tr kalsın, büyük harfler doğru çıksın
  document.documentElement.lang = current; // ekran okuyucu ve büyük harf dönüşümü (i → İ / I) için
}

// İçerik dosyası: seçilen dilde yoksa Türkçesi. Dil metinlerini beklemeden, onlarla aynı anda
// istenebilsin diye dil parametre olarak verilir.
export function loadContent(lang) {
  return fetchJson(`data/content.${lang}.json`)
    .catch(() => fetchJson(`data/content.${FALLBACK}.json`));
}

// Sohbet verisi (hazır sorular, ileride cevaplar): seçilen dilde yoksa Türkçesi.
export function loadChat() {
  return fetchJson(`data/chat.${current}.json`)
    .catch(() => fetchJson(`data/chat.${FALLBACK}.json`));
}

// t('shelf.back') → "← Salona dön"
// t('shelf.up', { title: 'Projeler' }) → "Üst kata çık: Projeler" (metindeki {title} doldurulur)
export function t(key, params = {}) {
  const text = strings[key] ?? fallbackStrings[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in params ? params[name] : match));
}

// Dili değiştirir: seçimi kaydeder ve sayfayı aynı sahnede, yeni dille yeniden yükler.
// Adrese ?lang= yazılır; böylece link paylaşılırsa da aynı dilde açılır.
export function setLanguage(lang) {
  if (!LANGUAGES.includes(lang) || lang === current) return;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // önemli değil: adresteki ?lang= yine çalışır
  }
  window.location.replace(`${window.location.pathname}?lang=${lang}${window.location.hash}`);
}

async function fetchJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} (${response.status})`);
  return response.json();
}
