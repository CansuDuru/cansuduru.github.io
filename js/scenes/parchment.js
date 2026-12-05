// Parşömen sahnesi: masanın üstünde açılan parşömen ve içinde bir bölümün bir sayfası.
// Aynı parşömen CV'nin klasik görünümünü de (#/cv) gösterir: tüm bölümlerin tek sayfalık özeti.
//
// Parşömen üç parçadan oluşur: üst rulo, kâğıt, alt rulo. Üçü de aynı parsomen.webp'yi
// farklı yerlerinden gösterir (ayrıntılar css/scroll.css'te). Açılma, sayfa değiştirme
// ve kapanma animasyonları; .scroll elemanına eklenen bir sınıfla tetiklenir:
//   is-opening → kâğıt 0'dan tam boya açılır
//   is-turning → kâğıt yarıya kadar sarılıp yeniden açılır (aynı bölümde sayfa değişimi)
//   is-switching → kâğıt tamamen sarılıp yeni bölümle açılır (bölüm değişimi)
//   is-closing → kâğıt sarılır, parşömen kaybolur, kullanıcı geldiği yere döner
//
// Oklar bölüm sınırında durmaz: bir bölümün son sayfasından sonraki bölüme (kat sırasıyla:
// Hakkımda → Deneyim → …), ilk sayfasından önceki bölümün son sayfasına geçilir. Bölüm
// değiştiren okun yanında gidilecek bölümün adı yazar.
import { getReturnHash } from '../router.js';
import { t } from '../i18n.js';
import { createLink, safeLinks } from '../links.js';
import { setBackLabel } from '../back-link.js';

// Sayfa/bölüm değişiminde yeni içerik, kâğıt en çok sarıldığı anda yazılır (animasyonun ortası).
const TURN_SWAP_MS = 400;
const SWITCH_SWAP_MS = 600;

const CV_ID = '__cv'; // "shown" içinde CV sayfasını bölümlerden ayırmak için

let shown = null; // ekranda olan sayfa: { sectionId, pageIndex }
let turnTimer = null;
let isClosing = false;

export function renderParchment(element, { route, content, wasActive }) {
  if (route.cv) {
    renderCv(element, content, wasActive);
    return;
  }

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

  const sections = readingOrder(content);
  const sameSection = shown && shown.sectionId === section.id;
  const fromSection = shown && shown.sectionId !== CV_ID;
  if (wasActive && sameSection && shown.pageIndex !== route.pageIndex) {
    // Parşömen zaten açık, sadece sayfa değişiyor: yarıya kadar sar, içeriği değiştir, aç.
    playAnimation(scroll, 'is-turning');
    turnTimer = setTimeout(
      () => fillPage(element, sections, section, route.pageIndex),
      prefersReducedMotion() ? 0 : TURN_SWAP_MS,
    );
  } else if (wasActive && !sameSection && fromSection) {
    // Oklarla başka bölüme geçildi: tamamen sar, yeni bölümü yaz, yeniden aç.
    playAnimation(scroll, 'is-switching');
    turnTimer = setTimeout(
      () => fillPage(element, sections, section, route.pageIndex),
      prefersReducedMotion() ? 0 : SWITCH_SWAP_MS,
    );
  } else if (!wasActive || !sameSection) {
    // Parşömen yeni geliyor: içeriği yaz, baştan aç.
    fillPage(element, sections, section, route.pageIndex);
    playAnimation(scroll, 'is-opening');
    // Odak metne gelir (ekran okuyucu okumaya buradan başlar, ok tuşları metni kaydırır).
    // focusVisible: false → açılışta kesikli odak çerçevesi çizilmesin; Tab ile gelince çizilir.
    element.querySelector('.scroll-content').focus({ preventScroll: true, focusVisible: false });
  }
  if (!element.contains(document.activeElement)) {
    // Parşömen açıkken üstündeki İçindekiler kartından başka bir yer seçildi: kart kapandı ve
    // odak kayboldu. Odak metne gelir (oklarla gezinirken odak okta kaldığı için buraya girilmez).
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
        <source media="(orientation: portrait)" srcset="assets/img/mobile/masa-yakin.webp">
        <img class="scene-image" src="assets/img/desktop/masa-yakin.webp" alt="">
      </picture>
    </div>

    <!-- Sol üstte "← Rafa dön" gibi açık bir geri düğmesi: kapat (×) ile aynı işi yapar.
         Etiketi dönülecek yere göre değişir (setBackLink). -->
    <a class="scroll-back"></a>

    <div class="scroll">
      <div class="scroll-roll scroll-roll--top" aria-hidden="true"></div>
      <div class="scroll-paper">
        <div class="scroll-inner">
          <!-- Üst satır: bölüm adı ve kapat düğmesi aynı flex satırında, kendiliğinden hizalı.
               Kaydırılan metnin dışında olduğu için uzun metinde de hep görünür kalır. -->
          <div class="scroll-header">
            <h1 class="scroll-section"></h1>
            <a class="scroll-close">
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
            <ul class="scroll-links"></ul>
            <div class="scroll-body"></div>
            <div class="scroll-groups"></div>
            <div class="scroll-entries"></div>
            <ul class="scroll-meta"></ul>
          </article>

          <!-- Bölüm değiştiren okta, okun yanında gidilecek bölümün adı görünür (scroll-arrow-label). -->
          <nav class="scroll-nav">
            <a class="scroll-arrow scroll-arrow--prev"><span class="scroll-arrow-icon" aria-hidden="true">←</span><span class="scroll-arrow-label"></span></a>
            <span class="scroll-indicator"></span>
            <a class="scroll-arrow scroll-arrow--next"><span class="scroll-arrow-label"></span><span class="scroll-arrow-icon" aria-hidden="true">→</span></a>
          </nav>
        </div>
      </div>
      <div class="scroll-roll scroll-roll--bottom" aria-hidden="true"></div>
    </div>
  `;

  // Ekran okuyucu etiketleri dil dosyasından; şablona eklenmez, burada yazılır.
  // (Okların etiketi sayfaya göre değiştiği için setArrow'da yazılır.)
  for (const [selector, key] of [
    ['.scroll-close', 'parchment.close'],
    ['.scroll-links', 'parchment.links'],
    ['.scroll-meta', 'parchment.tags'],
    ['.scroll-nav', 'parchment.pages'],
  ]) {
    element.querySelector(selector).setAttribute('aria-label', t(key));
  }

  const scroll = element.querySelector('.scroll');

  // Kapat (×) ve geri düğmesi: önce kapanma animasyonu, sonra geldiğimiz yere dönüş.
  for (const selector of ['.scroll-close', '.scroll-back']) {
    element.querySelector(selector).addEventListener('click', (event) => {
      event.preventDefault();
      closeParchment(scroll);
    });
  }

  // Kapanma animasyonunun son parçası bitince adresi değiştir.
  scroll.addEventListener('animationend', (event) => {
    if (event.animationName === 'scroll-fade-out') {
      window.location.hash = closeHash();
    }
  });

  // Klavye: ← → sayfa değiştirir, Esc kapatır (yalnızca parşömen açıkken; üstünde İçindekiler
  // kartı açıksa parşömen inert'tir ve tuşlar karta aittir).
  document.addEventListener('keydown', (event) => {
    if (!element.classList.contains('is-active') || element.inert || isClosing) return;
    if (event.key === 'ArrowRight') followArrow(element, '.scroll-arrow--next');
    if (event.key === 'ArrowLeft') followArrow(element, '.scroll-arrow--prev');
    if (event.key === 'Escape') closeParchment(scroll);
  });
}

// Sayfanın içeriğini parşömene yazar. Metinler textContent ile yazılır (HTML olarak değil),
// böylece içerikteki özel karakterler sayfayı bozamaz.
function fillPage(element, sections, section, index) {
  const page = section.pages[index];
  const total = section.pages.length;
  const find = (selector) => element.querySelector(selector);

  element.querySelector('.scroll').classList.remove('is-cv');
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

  renderLinks(find('.scroll-links'), page.links || []);

  // Sayfa göstergesi bölüm içidir ("2 / 4"); bölüm değişince yeniden 1'den başlar.
  find('.scroll-indicator').textContent = total > 1 ? `${index + 1} / ${total}` : '';
  const position = sections.indexOf(section);
  const previous = sections[position - 1];
  const next = sections[position + 1];
  setArrow(find('.scroll-arrow--prev'), index > 0
    ? { hash: pageHash(section, index - 1), label: t('parchment.prev') }
    : previous && {
      hash: pageHash(previous, previous.pages.length - 1),
      label: t('parchment.prevSection', { section: previous.title }),
      section: previous.title,
    });
  setArrow(find('.scroll-arrow--next'), index < total - 1
    ? { hash: pageHash(section, index + 1), label: t('parchment.next') }
    : next && {
      hash: pageHash(next, 0),
      label: t('parchment.nextSection', { section: next.title }),
      section: next.title,
    });
  setBackLinks(element, closeHash(section.id));

  // Yeni sayfa en baştan okunsun.
  find('.scroll-content').scrollTop = 0;

  // Odak, artık gizlenen bir okun üstünde kaldıysa metne taşı (klavye kullanıcısı kaybolmasın).
  if (document.activeElement?.classList.contains('is-disabled')) {
    find('.scroll-content').focus({ preventScroll: true });
  }
}

// Bağlantı listesini çizer. Güvenlik kontrolü ve bağlantı türleri: js/links.js.
function renderLinks(container, links) {
  const allowed = safeLinks(links);
  container.replaceChildren(...allowed.map((link) => {
    const li = document.createElement('li');
    li.append(createLink(link));
    return li;
  }));
  container.hidden = allowed.length === 0;
}

// ---------- CV (klasik görünüm) ----------

function renderCv(element, content, wasActive) {
  if (!element.dataset.ready) {
    element.dataset.ready = 'true';
    buildParchment(element);
  }
  const scroll = element.querySelector('.scroll');
  clearTimeout(turnTimer);
  isClosing = false;

  // Parşömen zaten CV'yi gösteriyorsa yeniden açmaya gerek yok.
  if (!(wasActive && shown?.sectionId === CV_ID)) {
    fillCv(element, content);
    playAnimation(scroll, 'is-opening');
    element.querySelector('.scroll-content').focus({ preventScroll: true, focusVisible: false });
  }
  shown = { sectionId: CV_ID, pageIndex: 0 };
}

// CV sayfası: üstte ad, unvan, "PDF olarak indir" ve iletişim bağlantıları; altında her bölümün
// kısa özeti. Bölümün sayfa yapısına göre özet biçimi seçilir:
//   - content.cv.summaries'te bölüm için kısa özet varsa (ör. Hakkımda) → o özet
//   - tek sayfalık düz metin → tüm paragraflar (kapanış notu hariç: o siteye özel)
//   - gruplar (Yetenekler) → "Başlık: öğe · öğe · öğe" satırları
//   - kayıtlar (Eğitim) → başlık, bilgi satırı, kısa metin
//   - diğer sayfalar (Deneyim, Projeler) → başlık, alt başlık, ilk paragraf, etiketler
// İletişim bölümü (content.cv.contactSection) özete eklenmez; bağlantıları en üstte durur.
function fillCv(element, content) {
  const find = (selector) => element.querySelector(selector);
  const { cv, site } = content;
  const contact = content.sections.find((section) => section.id === cv.contactSection);
  const contactLinks = (contact?.pages[0]?.links || [])
    .filter((link) => !link.url.toLowerCase().endsWith('.pdf') && !link.url.startsWith('#'));

  element.querySelector('.scroll').classList.add('is-cv');
  find('.scroll-section').textContent = t('cv.title');
  find('.scroll-heading').textContent = site.name;
  find('.scroll-subheading').textContent = site.tagline;
  find('.scroll-subheading').hidden = false;
  // PDF görünümü: yeni sekmede, tarayıcının PDF görüntüleyicisinde (görüntüle, indir, yazdır).
  // PDF indir: doğrudan indirme. Gömülü PDF yerine yeni sekme: telefonda gömülü PDF'ler
  // çoğu zaman yalnızca ilk sayfayı gösterir ya da hiç açılmaz.
  renderLinks(find('.scroll-links'), [
    { label: t('cv.pdfView'), url: cv.pdf, open: true },
    { label: t('cv.pdfDownload'), url: cv.pdf },
    ...contactLinks,
  ]);

  const sections = [...content.sections]
    .sort((a, b) => a.floor - b.floor)
    .filter((section) => section.id !== cv.contactSection);
  find('.scroll-body').replaceChildren(
    ...sections.map((section) => createCvSection(section, cv.summaries?.[section.id])),
  );

  // CV tek sayfa: gruplar, kayıtlar ve etiketler gövdenin içinde; ayrı alanlar boş kalır.
  for (const selector of ['.scroll-groups', '.scroll-entries', '.scroll-meta']) {
    find(selector).replaceChildren();
    find(selector).hidden = true;
  }
  find('.scroll-indicator').textContent = '';
  setArrow(find('.scroll-arrow--prev'), null);
  setArrow(find('.scroll-arrow--next'), null);
  setBackLinks(element, closeHash(CV_ID));
  find('.scroll-content').scrollTop = 0;
}

function createCvSection(section, summary) {
  const box = createElement('section', 'cv-section');
  box.append(createElement('h3', 'cv-section-title', section.title));
  // CV için ayrıca yazılmış kısa özet varsa sayfaların yerine o kullanılır.
  if (summary) {
    box.append(createElement('p', 'cv-text', summary));
    return box;
  }
  const isSingleText = section.pages.length === 1
    && !section.pages[0].groups && !section.pages[0].entries;

  for (const page of section.pages) {
    if (page.entries) {
      for (const entry of page.entries) {
        box.append(createCvEntry(entry.title, entry.meta, entry.text));
      }
    } else if (page.groups) {
      for (const group of page.groups) {
        const line = createElement('p', 'cv-group');
        line.append(createElement('strong', '', `${group.label}: `), group.items.join(' · '));
        box.append(line);
      }
    } else if (isSingleText) {
      box.append(...allParagraphs(page.body).map((text) => createElement('p', 'cv-text', text)));
    } else {
      box.append(createCvEntry(page.heading, page.subheading, firstParagraph(page.body), page.meta));
    }
  }
  return box;
}

function createCvEntry(title, meta, text, tags) {
  const entry = createElement('div', 'cv-entry');
  entry.append(createElement('h4', 'cv-entry-title', title));
  if (meta) entry.append(createElement('p', 'cv-entry-meta', meta));
  if (text) entry.append(createElement('p', 'cv-entry-text', text));
  if (tags?.length) entry.append(createElement('p', 'cv-entry-tags', tags.join(' · ')));
  return entry;
}

// Gövdenin paragrafları (body dizi ya da \n\n ile ayrılmış metin olabilir).
function allParagraphs(body) {
  const parts = Array.isArray(body) ? body : (body || '').split(/\n\s*\n/);
  return parts.filter(Boolean);
}

function firstParagraph(body) {
  return allParagraphs(body)[0] || '';
}

// Ok bağlantısını ayarlar: { hash, label, section? } ya da null (ilk bölümün ilk sayfası /
// son bölümün son sayfası: ok gizlenir). "section" varsa ok başka bölüme geçer; okun yanında
// o bölümün adı görünür.
function setArrow(arrow, target) {
  const label = arrow.querySelector('.scroll-arrow-label');
  label.textContent = target?.section ?? '';
  arrow.classList.toggle('has-label', Boolean(target?.section));
  if (target) {
    arrow.href = target.hash;
    arrow.setAttribute('aria-label', target.label);
    arrow.classList.remove('is-disabled');
  } else {
    arrow.removeAttribute('href');
    arrow.removeAttribute('aria-label');
    arrow.classList.add('is-disabled');
  }
}

// Kapat (×) ve geri düğmesi aynı yere götürür. Geri düğmesinin yazısı o yeri söyler.
function setBackLinks(element, hash) {
  element.querySelector('.scroll-close').href = hash;
  const back = element.querySelector('.scroll-back');
  back.href = hash;
  let key = 'parchment.back';
  if (hash.startsWith('#/raf/')) key = 'parchment.back.shelf';
  else if (hash === '#/menu') key = 'parchment.back.menu';
  else if (hash === '#/sohbet') key = 'parchment.back.chat';
  else if (hash === '#/salon') key = 'parchment.back.salon';
  setBackLabel(back, t(key));
}

// Okuma sırası: raftaki gibi kat sırası. Sayfası olmayan bölüm atlanır.
function readingOrder(content) {
  return [...content.sections]
    .filter((section) => section.pages.length > 0)
    .sort((a, b) => a.floor - b.floor);
}

// Parşömen kapanınca gidilecek adres. Genelde gelinen yer (menü, sohbet, salon). Raftan
// gelindiyse ve oklarla başka bölüme geçildiyse, o an okunan bölümün katına dönülür:
// okunan kitap kendi rafına konur gibi. CV'de (bölüm yok) gelinen yere.
function closeHash(sectionId = shown?.sectionId) {
  const origin = getReturnHash();
  if (origin.startsWith('#/raf/') && sectionId && sectionId !== CV_ID) {
    return `#/raf/${sectionId}`;
  }
  return origin;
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
  scroll.classList.remove('is-opening', 'is-turning', 'is-switching', 'is-closing');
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
