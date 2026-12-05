// Masa menüsü: eski bir kütüphane katalog kartı görünümündeki katman. İki yoldan açılır:
//   1. Salondaki masa → #/menu adresi: kart salonun üstünde açılır, kapanınca salona dönülür.
//   2. Köşedeki "İçindekiler" düğmesi → adres değişmez: aynı kart, o an hangi sahnedeyse (raf,
//      parşömen, sohbet, salon) onun üstünde açılır; kapanınca o sahne olduğu gibi kalır ve
//      odak düğmeye döner. Bu "katman modu"nda alttaki sahne inert yapılır (tıklanamaz, Tab ve
//      ok tuşları ona ulaşmaz).
import { t } from '../i18n.js';

const CLOSE_HASH = '#/salon';

// Katman modunda açıksa: { element, opener, covered } (covered: inert yapılan sahneler).
let overlay = null;

export function renderMenu(element, { content }) {
  ensureBuilt(element, content);
  // Klavye ve ekran okuyucu kullanıcıları menünün açıldığını fark etsin diye odak karta gelir.
  element.querySelector('.menu-card').focus();
}

// Kart bir kez kurulur; iki açılış yolu da aynı kartı kullanır.
function ensureBuilt(element, content) {
  if (!element.dataset.ready) {
    element.dataset.ready = 'true';
    buildMenu(element, content);
  }
}

// "İçindekiler": kartı adresi değiştirmeden, görünen sahnenin üstünde açar.
export function openMenuOverlay(element, content, opener) {
  if (overlay || element.classList.contains('is-active')) return;
  ensureBuilt(element, content);
  const covered = [...document.querySelectorAll('.scene.is-active')]
    .filter((scene) => scene !== element && !scene.inert);
  covered.forEach((scene) => { scene.inert = true; });
  overlay = { element, opener, covered };
  element.classList.add('is-active', 'is-overlay');
  opener.setAttribute('aria-expanded', 'true');
  element.querySelector('.menu-card').focus();
}

// Katmanı kapatır. restoreFocus: Esc, ×, dışarı tıklama → odak açan düğmeye döner;
// karttan bir bağlantı seçildiyse odağı gidilen sahne belirler.
export function closeMenuOverlay({ restoreFocus = true } = {}) {
  if (!overlay) return;
  const { element, opener, covered } = overlay;
  overlay = null;
  element.classList.remove('is-active', 'is-overlay');
  covered.forEach((scene) => { scene.inert = false; });
  opener.setAttribute('aria-expanded', 'false');
  if (restoreFocus) opener.focus();
}

export function isMenuOverlayOpen() {
  return overlay !== null;
}

// ×, Esc ve dışarı tıklama: katman modundaysa katmanı kapatır, #/menu adresindeyse salona döner.
function closeMenu() {
  if (overlay) closeMenuOverlay();
  else window.location.hash = CLOSE_HASH;
}

function buildMenu(element, content) {
  // role="dialog": ekran okuyucuya bunun açılır bir pencere olduğunu söyler.
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-modal', 'true');
  element.setAttribute('aria-labelledby', 'menu-title');

  const firstSection = [...content.sections].sort((a, b) => a.floor - b.floor)[0];

  // Pirinç çerçeve (menu-frame) → içinde kart (menu-card). İskelet sabit HTML; içine hiçbir veri
  // eklenmez. Metinler textContent, adresler ve etiketler setAttribute ile aşağıda yazılır
  // (güvenlik: içerikteki bir metin HTML olarak yorumlanamaz).
  // tabindex="-1": kart Tab sırasına girmez ama JS ile odaklanabilir.
  element.innerHTML = `
    <div class="menu-frame">
      <div class="menu-card" tabindex="-1">
        <a class="menu-close">×</a>
        <header class="menu-header">
          <h2 class="menu-title" id="menu-title"></h2>
          <p class="menu-tagline"></p>
        </header>
        <!-- CV: menünün en görünür yeri. Kırmızı mürekkepli, damga gibi çift çizgili bir kutu.
             Üst satırda klasik görünüm (parşömende tek sayfa), alt satırda PDF: yeni sekmede
             görüntüle ya da indir. -->
        <div class="menu-cv">
          <a class="menu-link" href="#/cv"></a>
          <div class="menu-cv-pdf">
            <span class="menu-cv-pdf-label" aria-hidden="true"></span>
            <a class="menu-pdf menu-pdf--view" target="_blank" rel="noopener noreferrer"></a>
            <span class="menu-cv-dot" aria-hidden="true">·</span>
            <a class="menu-pdf menu-pdf--download" download></a>
          </div>
        </div>
        <nav>
          <ul class="menu-list"></ul>
        </nav>
        <!-- Siteyi gezmenin diğer yolları: raf turu ve avatarla sohbet. -->
        <a class="menu-link menu-tour"></a>
        <a class="menu-link menu-chat" href="#/sohbet"></a>
      </div>
    </div>
  `;
  const find = (selector) => element.querySelector(selector);
  const close = find('.menu-close');
  close.href = CLOSE_HASH;
  close.setAttribute('aria-label', t('menu.close'));
  find('.menu-title').textContent = content.site.name;
  find('.menu-tagline').textContent = content.site.tagline;
  find('.menu-cv .menu-link').textContent = t('menu.cv');
  // PDF bağlantılarının görünen yazısı kısa ("görüntüle ↗"); ekran okuyucu ne yapacağını
  // tam cümleyle duysun diye aria-label verilir.
  find('.menu-cv-pdf-label').textContent = t('menu.pdfLabel');
  for (const [selector, key] of [['.menu-pdf--view', 'menu.pdfView'], ['.menu-pdf--download', 'menu.pdfDownload']]) {
    const link = find(selector);
    link.href = content.cv.pdf;
    link.textContent = t(key);
    link.setAttribute('aria-label', t(`${key}Label`));
  }
  find('nav').setAttribute('aria-label', t('menu.sections'));
  find('.menu-tour').href = `#/raf/${firstSection.id}`;
  find('.menu-tour').textContent = t('menu.tour');
  find('.menu-chat').textContent = t('menu.chat');

  // Bölüm satırları: her biri o bölümün ilk parşömen sayfasına giden bir link.
  // Numara, katalog kartlarındaki "yer numarası" gibi soluk renkte durur.
  find('.menu-list').append(...content.sections.map((section, index) => {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.className = 'menu-link';
    link.href = `#/parsomen/${section.id}/0`;
    const number = document.createElement('span');
    number.className = 'menu-number';
    number.setAttribute('aria-hidden', 'true');
    number.textContent = String(index + 1).padStart(2, '0');
    link.append(number, ` ${section.title}`);
    item.append(link);
    return item;
  }));

  // Kartın dışına (karartılmış alana) tıklanınca kapan. Kartın içindeki tıklamalar
  // buraya da ulaşır ama event.target o zaman katmanın kendisi olmaz.
  element.addEventListener('click', (event) => {
    if (event.target === element) {
      closeMenu();
      return;
    }
    if (!overlay) return;
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    // Katman modunda ×: adrese gitmeden yalnızca katman kapanır.
    if (link === close) {
      event.preventDefault();
      closeMenuOverlay();
      return;
    }
    // Karttan bir yer seçildi: katman kapanır, gezinme normal sürer. Zaten o adresteysek
    // (ör. sohbetteyken "Benimle sohbet et") adres değişmez; odak düğmeye döner.
    closeMenuOverlay({ restoreFocus: link.getAttribute('href') === window.location.hash });
  });

  // Esc tuşu menüyü kapatır (yalnızca menü açıkken). Alttaki sahnenin Esc'i (ör. parşömeni
  // kapatma) aynı tuşla tetiklenmesin diye olay burada durdurulur.
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && element.classList.contains('is-active')) {
      event.stopImmediatePropagation();
      closeMenu();
    }
  });
}
