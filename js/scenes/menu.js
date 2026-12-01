// Masa menüsü: salonun üstünde açılan, eski bir kütüphane katalog kartı görünümündeki katman.
import { t } from '../i18n.js';

const CLOSE_HASH = '#/salon';

export function renderMenu(element, { content }) {
  // Kart bir kez kurulur. Her açılışta yalnızca odağı karta taşırız.
  if (!element.dataset.ready) {
    element.dataset.ready = 'true';
    buildMenu(element, content);
  }
  // Klavye ve ekran okuyucu kullanıcıları menünün açıldığını fark etsin diye odak karta gelir.
  element.querySelector('.menu-card').focus();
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
        <!-- CV: klasik görünüm (parşömende tek sayfa) ve doğrudan PDF indirme. -->
        <div class="menu-cv">
          <a class="menu-link" href="#/cv"></a>
          <a class="menu-pdf" download></a>
        </div>
        <nav>
          <ul class="menu-list"></ul>
        </nav>
        <a class="menu-link menu-tour"></a>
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
  find('.menu-pdf').href = content.cv.pdf;
  find('.menu-pdf').textContent = t('menu.pdf');
  find('nav').setAttribute('aria-label', t('menu.sections'));
  find('.menu-tour').href = `#/raf/${firstSection.id}`;
  find('.menu-tour').textContent = t('menu.tour');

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
      window.location.hash = CLOSE_HASH;
    }
  });

  // Esc tuşu menüyü kapatır (yalnızca menü açıkken).
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && element.classList.contains('is-active')) {
      window.location.hash = CLOSE_HASH;
    }
  });
}
