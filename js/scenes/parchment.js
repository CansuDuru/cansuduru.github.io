// Parşömen sahnesi: masanın üstünde açılan parşömen ve içinde bir bölümün bir sayfası.
//
// Parşömen üç parçadan oluşur: üst rulo, kâğıt, alt rulo. Üçü de aynı parsomen.png'yi
// farklı yerlerinden gösterir (ayrıntılar css/scroll.css'te). Açılma, sayfa değiştirme
// ve kapanma animasyonları; .scroll elemanına eklenen bir sınıfla tetiklenir:
//   is-opening → kâğıt 0'dan tam boya açılır
//   is-turning → kâğıt yarıya kadar sarılıp yeniden açılır (sayfa değişimi)
//   is-closing → kâğıt sarılır, parşömen kaybolur, kullanıcı geldiği yere döner
import { getReturnHash } from '../router.js';

// Sayfa değişiminde yeni içerik, kâğıt en çok sarıldığı anda yazılır (animasyonun ortası).
const TURN_SWAP_MS = 400;

let shown = null; // ekranda olan sayfa: { sectionId, pageIndex }
let turnTimer = null;
let isClosing = false;

export function renderParchment(element, { route, content, wasActive }) {
  const section = content.sections.find((item) => item.id === route.sectionId);
  const pages = section.pages;

  // Bölümün sayfası yoksa ya da sayfa numarası fazla büyükse geçerli bir adrese yönlendir.
  if (pages.length === 0) {
    window.location.replace(getReturnHash());
    return;
  }
  if (route.pageIndex >= pages.length) {
    window.location.replace(pageHash(section, pages.length - 1));
    return;
  }

  if (!element.dataset.ready) {
    element.dataset.ready = 'true';
    buildParchment(element);
  }

  const scroll = element.querySelector('.scroll');
  clearTimeout(turnTimer);
  isClosing = false;

  const sameSection = shown && shown.sectionId === section.id;
  if (wasActive && sameSection && shown.pageIndex !== route.pageIndex) {
    // Parşömen zaten açık, sadece sayfa değişiyor: yarıya kadar sar, içeriği değiştir, aç.
    playAnimation(scroll, 'is-turning');
    turnTimer = setTimeout(
      () => fillPage(element, section, route.pageIndex),
      prefersReducedMotion() ? 0 : TURN_SWAP_MS,
    );
  } else if (!wasActive || !sameSection) {
    // Parşömen yeni geliyor: içeriği yaz, baştan aç.
    fillPage(element, section, route.pageIndex);
    playAnimation(scroll, 'is-opening');
    // Odak metne gelir (ekran okuyucu okumaya buradan başlar, ok tuşları metni kaydırır).
    // focusVisible: false → açılışta kesikli odak çerçevesi çizilmesin; Tab ile gelince çizilir.
    element.querySelector('.scroll-content').focus({ preventScroll: true, focusVisible: false });
  }

  shown = { sectionId: section.id, pageIndex: route.pageIndex };
}

function buildParchment(element) {
  // Arka plan (masa) salondaki gibi bir "frame" içinde; parşömen onun üstünde ortalanır.
  // Masa görseli süs olduğu için alt metni boş (alt=""): ekran okuyucu atlar.
  element.innerHTML = `
    <div class="scene-frame">
      <picture>
        <source media="(orientation: portrait)" srcset="assets/img/mobile/masa-yakin.jpg">
        <img class="scene-image" src="assets/img/desktop/masa-yakin.jpg" alt="">
      </picture>
    </div>

    <div class="scroll">
      <div class="scroll-roll scroll-roll--top" aria-hidden="true"></div>
      <div class="scroll-paper">
        <div class="scroll-inner">
          <!-- Üst satır: bölüm adı ve kapat düğmesi aynı flex satırında, kendiliğinden hizalı.
               Kaydırılan metnin dışında olduğu için uzun metinde de hep görünür kalır. -->
          <div class="scroll-header">
            <p class="scroll-section"></p>
            <a class="scroll-close" aria-label="Parşömeni kapat">
              <!-- × işareti çizgiyle çizilir: yazı karakteri gibi aşağı kaymaz, tam ortalanır. -->
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3 13 13M13 3 3 13"/></svg>
            </a>
          </div>

          <!-- tabindex="0": metin uzunsa klavyeyle de (ok tuşları / boşluk) kaydırılabilsin. -->
          <article class="scroll-content" tabindex="0" aria-labelledby="scroll-heading">
            <h2 class="scroll-heading" id="scroll-heading"></h2>
            <p class="scroll-subheading"></p>
            <!-- Bağlantılar başlığın hemen altında: en önemli eylem (GitHub, e-posta, CV)
                 metin ne kadar uzun olursa olsun, mobilde bile kaydırmadan görünsün. -->
            <ul class="scroll-links" aria-label="Bağlantılar"></ul>
            <div class="scroll-body"></div>
            <div class="scroll-groups"></div>
            <div class="scroll-entries"></div>
            <ul class="scroll-meta" aria-label="Etiketler"></ul>
          </article>

          <nav class="scroll-nav" aria-label="Sayfalar">
            <a class="scroll-arrow scroll-arrow--prev" aria-label="Önceki sayfa">←</a>
            <span class="scroll-indicator"></span>
            <a class="scroll-arrow scroll-arrow--next" aria-label="Sonraki sayfa">→</a>
          </nav>
        </div>
      </div>
      <div class="scroll-roll scroll-roll--bottom" aria-hidden="true"></div>
    </div>
  `;

  const scroll = element.querySelector('.scroll');

  // Kapat düğmesi: önce kapanma animasyonu, sonra geldiğimiz yere dönüş.
  element.querySelector('.scroll-close').addEventListener('click', (event) => {
    event.preventDefault();
    closeParchment(scroll);
  });

  // Kapanma animasyonunun son parçası bitince adresi değiştir.
  scroll.addEventListener('animationend', (event) => {
    if (event.animationName === 'scroll-fade-out') {
      window.location.hash = getReturnHash();
    }
  });

  // Klavye: ← → sayfa değiştirir, Esc kapatır (yalnızca parşömen açıkken).
  document.addEventListener('keydown', (event) => {
    if (!element.classList.contains('is-active') || isClosing) return;
    if (event.key === 'ArrowRight') followArrow(element, '.scroll-arrow--next');
    if (event.key === 'ArrowLeft') followArrow(element, '.scroll-arrow--prev');
    if (event.key === 'Escape') closeParchment(scroll);
  });
}

// Sayfanın içeriğini parşömene yazar. Metinler textContent ile yazılır (HTML olarak değil),
// böylece içerikteki özel karakterler sayfayı bozamaz.
function fillPage(element, section, index) {
  const page = section.pages[index];
  const total = section.pages.length;
  const find = (selector) => element.querySelector(selector);

  find('.scroll-section').textContent = section.title;
  find('.scroll-heading').textContent = page.heading;

  const subheading = find('.scroll-subheading');
  subheading.textContent = page.subheading || '';
  subheading.hidden = !page.subheading;

  // Gövde iki biçimde yazılabilir:
  //   - dizi: her eleman bir paragraf  → ["Paragraf 1", "Paragraf 2"]
  //   - tek metin: boş satırla (\n\n) ayrılan parçalar ayrı paragraf olur
  const bodyParts = Array.isArray(page.body) ? page.body : (page.body || '').split(/\n\s*\n/);
  const paragraphs = bodyParts.filter(Boolean).map((text) => {
    const p = document.createElement('p');
    p.textContent = text;
    return p;
  });
  // İsteğe bağlı kapanış notu: metnin sonunda, ayrı ve italik durur.
  if (page.closingNote) {
    const note = document.createElement('p');
    note.className = 'scroll-closing-note';
    note.textContent = page.closingNote;
    paragraphs.push(note);
  }
  find('.scroll-body').replaceChildren(...paragraphs);

  // Gruplar (isteğe bağlı): her grubun bir başlığı ve altında etiket listesi var.
  //   "groups": [{ "label": "Diller", "items": ["Java", "Python"] }]
  const groups = find('.scroll-groups');
  groups.replaceChildren(...(page.groups || []).map((group) => {
    const box = createElement('section', 'scroll-group');
    const list = createElement('ul', 'scroll-tags');
    list.append(...group.items.map((item) => createElement('li', '', item)));
    box.append(createElement('h3', 'scroll-group-label', group.label), list);
    return box;
  }));
  groups.hidden = groups.children.length === 0;

  // Kayıtlar (isteğe bağlı): başlık, alt bilgi satırı ve kısa metin (ör. okullar).
  //   "entries": [{ "title": "...", "meta": "...", "text": "..." }]
  const entries = find('.scroll-entries');
  entries.replaceChildren(...(page.entries || []).map((entry) => {
    const box = createElement('section', 'scroll-entry');
    box.append(createElement('h3', 'scroll-entry-title', entry.title));
    if (entry.meta) box.append(createElement('p', 'scroll-entry-meta', entry.meta));
    if (entry.text) box.append(createElement('p', 'scroll-entry-text', entry.text));
    return box;
  }));
  entries.hidden = entries.children.length === 0;

  const meta = find('.scroll-meta');
  meta.replaceChildren(...(page.meta || []).map((tag) => {
    const li = document.createElement('li');
    li.textContent = tag;
    return li;
  }));
  meta.hidden = meta.children.length === 0;

  const links = find('.scroll-links');
  links.replaceChildren(...(page.links || []).map((link) => {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = link.url;
    a.textContent = link.label;
    // Bağlantı türüne göre davranış ve yanındaki işaret (CSS'te) değişir:
    if (link.url.startsWith('mailto:')) {
      // E-posta: e-posta uygulamasını açar; yeni sekme açmaya gerek yok (boş sekme kalırdı).
      a.className = 'link-mail';
    } else if (link.url.toLowerCase().endsWith('.pdf')) {
      // PDF: tarayıcıda açmak yerine indirilir.
      a.className = 'link-download';
      a.download = '';
    } else {
      // Dış web adresi: yeni sekmede açılsın, site kapanmasın.
      a.className = 'link-external';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    li.append(a);
    return li;
  }));
  links.hidden = links.children.length === 0;

  find('.scroll-indicator').textContent = total > 1 ? `${index + 1} / ${total}` : '';
  setArrow(find('.scroll-arrow--prev'), index > 0 ? pageHash(section, index - 1) : null);
  setArrow(find('.scroll-arrow--next'), index < total - 1 ? pageHash(section, index + 1) : null);
  find('.scroll-close').href = getReturnHash();

  // Yeni sayfa en baştan okunsun.
  find('.scroll-content').scrollTop = 0;

  // Odak, artık gizlenen bir okun üstünde kaldıysa metne taşı (klavye kullanıcısı kaybolmasın).
  if (document.activeElement?.classList.contains('is-disabled')) {
    find('.scroll-content').focus({ preventScroll: true });
  }
}

// Ok bağlantısını açar ya da (ilk/son sayfada) gizler.
function setArrow(arrow, hash) {
  if (hash) {
    arrow.href = hash;
    arrow.classList.remove('is-disabled');
  } else {
    arrow.removeAttribute('href');
    arrow.classList.add('is-disabled');
  }
}

function followArrow(element, selector) {
  const arrow = element.querySelector(selector);
  if (arrow.hasAttribute('href')) {
    window.location.hash = arrow.getAttribute('href');
  }
}

function closeParchment(scroll) {
  if (isClosing) return;
  isClosing = true;
  clearTimeout(turnTimer);
  playAnimation(scroll, 'is-closing');
}

// Animasyon sınıfını değiştirir. Aynı sınıf tekrar eklense bile animasyonun baştan
// oynaması için araya bir "reflow" (offsetWidth okuması) koyarız.
function playAnimation(scroll, className) {
  scroll.classList.remove('is-opening', 'is-turning', 'is-closing');
  void scroll.offsetWidth;
  scroll.classList.add(className);
}

// Küçük yardımcı: etiket adı, sınıf ve metinle bir öğe oluşturur (metin textContent ile yazılır).
function createElement(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function pageHash(section, index) {
  return `#/parsomen/${section.id}/${index}`;
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
