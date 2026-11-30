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

  // Bölüm satırları: her biri o bölümün ilk parşömen sayfasına giden bir link.
  // Numara, katalog kartlarındaki "yer numarası" gibi soluk renkte durur.
  const sectionItems = content.sections
    .map((section, index) => `
      <li>
        <a class="menu-link" href="#/parsomen/${section.id}/0">
          <span class="menu-number" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
          ${section.title}
        </a>
      </li>`)
    .join('');

  // Pirinç çerçeve (menu-frame) → içinde kart (menu-card).
  // tabindex="-1": kart Tab sırasına girmez ama JS ile odaklanabilir.
  element.innerHTML = `
    <div class="menu-frame">
      <div class="menu-card" tabindex="-1">
        <a class="menu-close" href="${CLOSE_HASH}" aria-label="${t('menu.close')}">×</a>
        <header class="menu-header">
          <h2 class="menu-title" id="menu-title">${content.site.name}</h2>
          <p class="menu-tagline">${content.site.tagline}</p>
        </header>
        <!-- CV: klasik görünüm (parşömende tek sayfa) ve doğrudan PDF indirme. -->
        <div class="menu-cv">
          <a class="menu-link" href="#/cv">${t('menu.cv')}</a>
          <a class="menu-pdf" href="${content.cv.pdf}" download>${t('menu.pdf')}</a>
        </div>
        <nav aria-label="${t('menu.sections')}">
          <ul class="menu-list">${sectionItems}</ul>
        </nav>
        <a class="menu-link menu-tour" href="#/raf/${firstSection.id}">${t('menu.tour')}</a>
      </div>
    </div>
  `;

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
