// Giriş noktası: içeriği yükler, router'ı başlatır ve doğru sahneyi gösterir.
import { parseHash, startRouter } from './router.js';
import { detectLanguage, getLanguage, loadLanguage, loadContent, setLanguage, t } from './i18n.js';
import { renderSalon } from './scenes/salon.js';
import { closeMenuOverlay, isMenuOverlayOpen, openMenuOverlay, renderMenu } from './scenes/menu.js';
import { renderShelf } from './scenes/shelf.js';
import { renderParchment } from './scenes/parchment.js';
import { renderChat } from './scenes/chat.js';
import { whenImageReady } from './image-ready.js';

// Sahne adı → o sahneyi çizen fonksiyon. Adlar index.html'deki data-scene ile aynı.
const SCENE_RENDERERS = {
  salon: renderSalon,
  menu: renderMenu,
  shelf: renderShelf,
  parchment: renderParchment,
  chat: renderChat,
};

async function loadJson(path) {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`${path} yüklenemedi (${response.status})`);
  }
  return response.json();
}

// Sekme başlığı her sahnede o sahneyi anlatır: tarayıcı geçmişinde, sekmede ve ekran okuyucuda
// kullanıcı nerede olduğunu görür. Ör. "MovieRecAI (MoodReel) · Projeler · Cansu Duru".
function pageTitle(route, content) {
  const name = content.site.name;
  const section = content.sections.find((item) => item.id === route.sectionId);
  if (route.cv) return t('title.cv', { name });
  if (route.scene === 'menu') return t('title.menu', { name });
  if (route.scene === 'chat') return t('title.chat', { name });
  if (route.scene === 'shelf') return t('title.shelf', { section: section.title, floor: section.floor, name });
  if (route.scene === 'parchment') {
    const page = section.pages[route.pageIndex];
    return t('title.page', { heading: page?.heading ?? section.title, section: section.title, name });
  }
  return t('title.salon', { name });
}

function showRoute(route, content, hotspots) {
  // Adres değişti (karttan bir yer seçildi ya da geri tuşu): İçindekiler katmanı açıksa kapanır.
  closeMenuOverlay({ restoreFocus: false });
  document.title = pageTitle(route, content);
  // #/menu adresinde kart açık: köşedeki İçindekiler düğmesi de "açık" durumunu bildirir.
  document.querySelector('.contents-corner').setAttribute('aria-expanded', String(route.scene === 'menu'));
  // Masa menüsü salonun ÜSTÜNDE açılan bir katman; bu yüzden menüdeyken salon da görünür kalır.
  const visibleScenes = route.scene === 'menu' ? ['salon', 'menu'] : [route.scene];
  // CV görünümündeyken köşedeki "CV" bağlantısı gizlenir (zaten oradayız).
  document.body.classList.toggle('route-cv', Boolean(route.cv));

  document.querySelectorAll('.scene').forEach((element) => {
    const name = element.dataset.scene;
    const isVisible = visibleScenes.includes(name);
    // Sahne bu değişiklikten önce de açık mıydı? (ör. parşömende sayfa değişimi)
    const wasActive = element.classList.contains('is-active');
    element.classList.toggle('is-active', isVisible);
    // Menü açıkken salon görünür ama etkileşime kapalı olsun (inert): fareyle tıklanamaz,
    // Tab ile ulaşılamaz. Böylece klavye kullanıcısı menünün arkasına "kaçmaz".
    if (name === 'salon') {
      element.inert = route.scene === 'menu';
    }
    if (isVisible) {
      // Her sahne aynı "bağlam" nesnesini alır; ihtiyacı olanı kullanır.
      SCENE_RENDERERS[name](element, { route, content, hotspots, wasActive });
    }
  });
}

// İlk sahne çizildikten sonra, tarayıcı boştayken sonraki olası sahnelerin görsellerini önceden
// indirir: masa (parşömen arka planı), parşömen ve ilk raf katı. Tıklayınca beklenmesin.
// Yalnızca ekran yönüne uyan klasör (mobil / masaüstü) indirilir.
function warmUpImages(hotspots) {
  const folder = window.matchMedia('(orientation: portrait)').matches ? 'mobile' : 'desktop';
  const firstFloor = Object.keys(hotspots.shelf).sort((a, b) => a - b)[0];
  const paths = [
    `assets/img/${folder}/masa-yakin.webp`,
    'assets/img/parsomen.webp',
    `assets/img/${folder}/${hotspots.shelf[firstFloor].image}`,
  ];
  const load = () => paths.forEach((path) => { new Image().src = path; });
  // Safari'de requestIdleCallback yok; orada kısa bir gecikmeyle başlat.
  if ('requestIdleCallback' in window) {
    requestIdleCallback(load, { timeout: 3000 });
  } else {
    setTimeout(load, 1500);
  }
}

// Sağ üstteki TR | EN düğmesi: seçili dil işaretlenir; diğerine basınca sayfa aynı sahnede,
// yeni dille yeniden yüklenir (setLanguage).
function setupLanguageSwitch() {
  for (const button of document.querySelectorAll('.lang-switch button')) {
    const isCurrent = button.dataset.lang === getLanguage();
    button.setAttribute('aria-pressed', String(isCurrent));
    button.addEventListener('click', () => setLanguage(button.dataset.lang));
  }
}

// Köşedeki "İçindekiler": katalog kartını (masa menüsüyle aynı kart) bulunulan sahnenin üstünde,
// adresi değiştirmeden açar. Kart açıkken basılırsa kapatır. #/menu adresindeyken (masadan
// açılmışsa) kapatmak salona dönmek demektir.
function setupContentsButton(content) {
  const button = document.querySelector('.contents-corner');
  const menu = document.querySelector('.scene[data-scene="menu"]');
  button.addEventListener('click', () => {
    if (isMenuOverlayOpen()) closeMenuOverlay();
    else if (parseHash(window.location.hash)?.scene === 'menu') window.location.hash = '#/salon';
    else openMenuOverlay(menu, content, button);
  });
}

// Odak çerçeveleri yalnızca gerçekten klavyeyle gezinilirken görünsün.
// Chrome, fareyle tıklanıp odakta kalan bir öğede herhangi bir tuşa (ör. uygulama değiştirmek
// için ⌘+Tab) basılınca da çerçeveyi açar. Bu yüzden <html>'e "keyboard-nav" sınıfını yalnızca
// gezinme tuşlarında (Tab, oklar, Enter, Esc…) ekliyor, fare/dokunma ile kaldırıyoruz.
// CSS'teki :focus-visible kuralları bu sınıfa bağlı.
function setupInputModality() {
  const root = document.documentElement;
  const MODIFIER_KEYS = ['Meta', 'Control', 'Alt', 'Shift', 'CapsLock', 'OS'];
  document.addEventListener('keydown', (event) => {
    if (MODIFIER_KEYS.includes(event.key) || event.metaKey || event.ctrlKey || event.altKey) return;
    root.classList.add('keyboard-nav');
  }, true);
  document.addEventListener('pointerdown', () => root.classList.remove('keyboard-nav'), true);
}

setupInputModality();

// Dil metinleri, içerik ve koordinatlar aynı anda istenir (dil adresten / tarayıcıdan hemen
// bilinir). Sırayla istemek yavaş bağlantıda ilk ekranı her dosya için bir gidiş-dönüş geciktirirdi.
// index.html bu dosyaların bir kısmını zaten önceden istemeye başlar (preload).
const language = detectLanguage();
const dataReady = Promise.all([loadContent(language), loadJson('data/hotspots.json')]);
dataReady.catch(() => {}); // hata aşağıdaki zincirde ele alınır; burada "yakalanmadı" uyarısı çıkmasın

loadLanguage(language)
  .then(() => {
    document.querySelector('.loading').textContent = t('app.loading');
    document.querySelector('.cv-corner').setAttribute('aria-label', t('app.cvCorner'));
    const contents = document.querySelector('.contents-corner');
    contents.setAttribute('aria-label', t('app.contents'));
    contents.querySelector('.contents-full').textContent = t('app.contents');
    contents.querySelector('.contents-short').textContent = t('app.contentsShort');
    setupLanguageSwitch();
    return dataReady;
  })
  .then(([content, hotspots]) => {
    document.querySelector('.loading').remove();
    setupContentsButton(content);
    startRouter({
      isValidSection: (id) => content.sections.some((section) => section.id === id),
      onRoute: (route) => showRoute(route, content, hotspots),
    });
    // Sonraki sahnelerin görselleri, ilk sahnenin görseli (ilk ekranın asıl görseli) indikten
    // ve sayfa yüklendikten sonra istenir. "load" olayı tek başına yetmez: görsel, sahne JS ile
    // kurulduğu için load'dan sonra da inmeye devam edebilir; yavaş bağlantıda ~770 KB'lık
    // ön yükleme onunla yarışır ve ilk ekran saniyelerce gecikirdi.
    const pageLoaded = document.readyState === 'complete'
      ? Promise.resolve()
      : new Promise((resolve) => window.addEventListener('load', resolve, { once: true }));
    const firstImage = document.querySelector('.scene.is-active .scene-image');
    Promise.all([pageLoaded, whenImageReady(firstImage)]).then(() => warmUpImages(hotspots));
  })
  .catch((error) => {
    console.error(error);
    document.querySelector('.loading').textContent = t('app.error');
  });
