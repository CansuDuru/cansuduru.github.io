// Raf sahnesi: bir bölümün katı. Kat görseli tam ekran; üzerinde altın harfli bölüm başlığı,
// yavaşça parlayan bir nesne ve görseldeki merdiven var.
//   - Başlığa ya da nesneye tıklanınca → o bölümün parşömeni
//   - Merdivenin üst yarısı → bir üst kat, alt yarısı → bir alt kat
//   - Soldaki fener → tüm katların listesi; seçilen kata doğrudan geçilir
//   - Fare tekerleği, ↑ ↓ tuşları ve (mobilde) yukarı/aşağı kaydırma da kat değiştirir
//
// Kat değişiminde görsel dikey kayar: eski kat bir yöne çıkarken yenisi öbür yönden girer.
// Her kat kendi "sahne katmanında" (.shelf-stage) durur; geçiş sırasında ikisi birlikte görünür.
//
// Görsel ve koordinatlar data/hotspots.json → "shelf" → kat numarası altında tutulur;
// yatay ekran için "desktop", dikey ekran için "mobile" (görseller de assets/img/desktop|mobile).

import { t } from '../i18n.js';
import { setBackLabel } from '../back-link.js';

const SLIDE_MS = 700; // bir kat geçişinin süresi
const EXTRA_MS_PER_FLOOR = 150; // birden fazla kat atlanırsa (8. adım, fener) her ek kat için
const AFTER_SLIDE_PAUSE_MS = 250; // geçiş bitince kısa bir bekleme: art arda kat atlamasın
const LANTERN_PEEK_KEY = 'lanternPeekSeen'; // fener listesi tanıtımı oturum başına bir kez
const LANTERN_PEEK_DELAY_MS = 900; // kat yerine oturduktan bu kadar sonra açılsın
const LANTERN_PEEK_SHOW_MS = 2600; // açık kalma süresi

// Modül durumu: kat sırası, şu anki kat ve yeni geçişin ne zaman serbest olduğu.
let floors = []; // bölümler, kat numarasına göre sıralı (0 = en alt kat)
let currentIndex = -1;
let lockedUntil = 0;
let inputsReady = false;

export function renderShelf(element, { route, content, hotspots, wasActive }) {
  floors = [...content.sections].sort((a, b) => a.floor - b.floor);
  const index = floors.findIndex((item) => item.id === route.sectionId);
  const previousIndex = currentIndex;
  currentIndex = index;

  if (!inputsReady) {
    inputsReady = true;
    setupInputs(element);
    // Ekran yönü değişince (dikey ↔ yatay) öbür katman görünür olur; onun başlığı da sığdırılır.
    window.addEventListener('resize', () => {
      const current = element.querySelector('.shelf-stage:not(.is-leaving)');
      if (current) fitTitles(current);
    });
  }

  // "← Salona dön" bir kez oluşturulur, katlar değişse de yerinde kalır.
  let back = element.querySelector('.shelf-back');
  if (!back) {
    back = document.createElement('a');
    back.className = 'shelf-back';
    back.href = '#/salon';
    setBackLabel(back, t('shelf.back'));
    // Ekran okuyucu için görünmez sahne başlığı ve kat değişince yeni katı söyleyen duyuru alanı.
    const heading = document.createElement('h1');
    heading.className = 'visually-hidden shelf-heading';
    heading.tabIndex = -1; // Tab sırasına girmez; sahneye gelince JS odağı buraya taşır
    const status = document.createElement('p');
    status.className = 'visually-hidden shelf-status';
    status.setAttribute('role', 'status');
    element.replaceChildren(heading, status, back);
    if (shouldShowOnce('shelfHintSeen')) element.append(createHint());
  }
  const section = floors[index];
  const floorName = t('shelf.floorName', { section: section.title, floor: section.floor });
  element.querySelector('.shelf-heading').textContent = t('shelf.heading', { floor: floorName });
  // Fener tanıtımı yalnızca Hakkımda katına (en alt kat) oturumdaki ilk gelişte.
  const peekLantern = index === 0 && !element.dataset.lanternPeeked
    && shouldShowOnce(LANTERN_PEEK_KEY);
  if (peekLantern) element.dataset.lanternPeeked = 'true';

  // Klavyeyle merdiven ya da fener kullanılıyorsa, yeni katta odağı yine oraya vereceğiz.
  const focusedDirection = document.activeElement?.dataset?.direction;
  const focusedLantern = !!document.activeElement?.closest?.('.lantern');

  const stage = buildStage(index, hotspots);
  const oldStage = element.querySelector('.shelf-stage:not(.is-leaving)');
  // Önceki bir geçiş yarıda kaldıysa onun artıklarını temizle.
  element.querySelectorAll('.shelf-stage.is-leaving').forEach((node) => node.remove());

  const shouldSlide = wasActive && oldStage && previousIndex !== -1
    && previousIndex !== index && !prefersReducedMotion();

  if (shouldSlide) {
    const goingUp = index > previousIndex;
    const duration = SLIDE_MS + EXTRA_MS_PER_FLOOR * (Math.abs(index - previousIndex) - 1);
    element.style.setProperty('--slide-ms', `${duration}ms`);

    // Yukarı çıkarken yeni kat yukarıdan iner, eski kat aşağı kayar (aşağı inerken tersi).
    oldStage.classList.add('is-leaving', goingUp ? 'slide-out-down' : 'slide-out-up');
    oldStage.inert = true; // kayarken tıklanamasın, Tab ile ulaşılamasın
    oldStage.addEventListener('animationend', (event) => {
      if (event.target === oldStage) oldStage.remove();
    });
    stage.classList.add(goingUp ? 'slide-in-from-top' : 'slide-in-from-bottom');
    lockedUntil = performance.now() + duration + AFTER_SLIDE_PAUSE_MS;
  } else if (oldStage) {
    oldStage.remove();
  }

  // Kat yerine oturana kadar fener listesi kesin kapalı kalsın (is-entering, CSS). Safari kayma
  // sırasındaki bulanıklıkta gizli listeyi bir anlığına çizebiliyor.
  stage.classList.add('is-entering');
  const finishEntering = () => {
    stage.classList.remove('is-entering');
    if (peekLantern) peekLanternMenu(stage);
  };
  if (shouldSlide) {
    stage.addEventListener('animationend', (event) => {
      if (event.target === stage) finishEntering();
    });
  } else {
    requestAnimationFrame(() => requestAnimationFrame(finishEntering));
  }

  element.insertBefore(stage, back);
  fitTitles(stage);

  const layer = visibleLayer(stage);
  if (!wasActive) {
    // Başka bir sahneden gelindi: odak sahne başlığına (ekran okuyucu "Kütüphane turu: …" okur).
    // focusVisible: false → fareyle gelende odak çerçevesi çizilmesin.
    element.querySelector('.shelf-heading').focus({ preventScroll: true, focusVisible: false });
  } else if (previousIndex !== index) {
    // Aynı sahnede kat değişti (tekerlek, ok tuşları, merdiven, fener): yeni katı duyur.
    element.querySelector('.shelf-status').textContent = floorName;
  }
  if (focusedLantern) {
    layer.querySelector('.lantern-button')?.focus({ preventScroll: true });
  } else if (focusedDirection) {
    const ladder = layer.querySelector(`.shelf-ladder[data-direction="${focusedDirection}"]`)
      || layer.querySelector('.shelf-ladder');
    ladder?.focus({ preventScroll: true });
  }

  preloadNeighbours(index, hotspots);
}

// İlk girişte fener listesi kendiliğinden kısa bir süre açılıp kapanır: ziyaretçi fenerin bir
// kat seçici olduğunu görür. Yalnızca görsel bir tanıtım (is-peek); odak ve aria değişmez.
// Kullanıcı bu sırada katı değiştirirse eski sahne kaldırıldığı için kendiliğinden biter.
function peekLanternMenu(stage) {
  const lanterns = stage.querySelectorAll('.lantern');
  setTimeout(() => {
    lanterns.forEach((lantern) => lantern.classList.add('is-peek'));
    setTimeout(() => {
      lanterns.forEach((lantern) => lantern.classList.remove('is-peek'));
    }, LANTERN_PEEK_SHOW_MS);
  }, LANTERN_PEEK_DELAY_MS);
}

// Bir katın sahne katmanı: görsel + başlık + parlayan nesne + merdiven.
function buildStage(index, hotspots) {
  const section = floors[index];
  const floor = hotspots.shelf[section.floor];

  const stage = document.createElement('div');
  stage.className = 'shelf-stage';

  // Salondaki gibi: dikey ekranda mobil görsel, yatayda masaüstü görseli (<picture>).
  // Görsel süs; asıl bilgi başlıkta. Bu yüzden alt metni boş, ekran okuyucu atlar.
  const frame = document.createElement('div');
  frame.className = 'scene-frame';
  frame.innerHTML = `
    <picture>
      <source media="(orientation: portrait)">
      <img class="scene-image" alt="">
    </picture>
  `;
  // Görsel adı veri dosyasından gelir; şablona eklenmez, nitelik olarak yazılır.
  frame.querySelector('source').srcset = `assets/img/mobile/${floor.image}`;
  frame.querySelector('img').src = `assets/img/desktop/${floor.image}`;
  // İki katman: hangisinin görüneceğine CSS ekran yönüne göre karar verir.
  frame.append(
    buildLayer(index, floor.desktop, 'desktop'),
    buildLayer(index, floor.mobile, 'mobile'),
  );
  stage.append(frame);
  return stage;
}

// Bir cihaz türü (desktop / mobile) için başlık, nesne, merdiven ve fener.
function buildLayer(index, box, device) {
  const section = floors[index];
  const parchmentHash = `#/parsomen/${section.id}/0`;
  const layer = document.createElement('div');
  layer.className = `hotspots hotspots--${device}`;
  layer.append(
    createTitle(section, box.title, parchmentHash),
    createObject(section.title, box.object, parchmentHash),
    ...createLadder(index, box.ladder),
    createLantern(index, box.lantern, device),
  );
  return layer;
}

// Görünen katman (desktop ya da mobile); gizli katmandaki öğelere odak verilemez.
function visibleLayer(stage) {
  return [...stage.querySelectorAll('.hotspots')].find((layer) => layer.offsetParent !== null)
    || stage;
}

// Altın harfli başlık: fener hizasındaki 2. raftaki boş alanda, tıklanabilir.
function createTitle(section, box, href) {
  const link = document.createElement('a');
  link.className = 'shelf-title';
  link.href = href;
  link.setAttribute('aria-label', t('shelf.open', { section: section.title }));
  setBox(link, box);

  const text = document.createElement('span');
  text.className = 'shelf-title-text';
  // Raftaki başlık tek satırdır. Uzun bir ad iki satıra bölünecekse içerik dosyasında
  // "shelfTitle" ile ve "\n" ile nereden bölüneceği yazılır: "Skills &\nEducation".
  text.textContent = section.shelfTitle ?? section.title;
  // Uzun başlık dar bir boşluğa sığmıyorsa hotspots.json'da kat başına yazı boyutu verilebilir
  // ("size", görsel genişliğinin yüzdesi olarak; cqw).
  if (box.size) {
    text.style.fontSize = `${box.size}cqw`;
    text.dataset.baseSize = text.style.fontSize;
  }
  text.setAttribute('aria-hidden', 'true'); // aria-label zaten okunuyor
  link.append(text);
  return link;
}

// Başlık, rafta kendisine ayrılan kutuya sığmıyorsa (ör. İngilizce "EXPERIENCE" Türkçesinden
// uzun) yazı sığana kadar küçültülür; kutunun ortasında kalır, merdivene ya da kitaplara taşmaz.
// Yazı (cqw) ve kutu (%) görselle aynı oranda büyüyüp küçüldüğü için bir kez sığdırmak yeterli.
// Yalnızca görünen katman ölçülür; gizli katmanın genişliği yoktur.
function fitTitles(stage) {
  for (const link of stage.querySelectorAll('.shelf-title')) {
    if (!link.offsetParent) continue;
    const text = link.querySelector('.shelf-title-text');
    text.style.fontSize = text.dataset.baseSize ?? '';
    const available = link.clientWidth * 0.94; // kenarlarda biraz nefes payı
    const needed = text.offsetWidth;
    if (!available || needed <= available) continue;
    const frameWidth = link.closest('.scene-frame').clientWidth;
    const current = (parseFloat(getComputedStyle(text).fontSize) / frameWidth) * 100;
    text.style.fontSize = `${((current * available) / needed).toFixed(2)}cqw`;
  }
}

// Parıldayan nesne: görseldeki nesnenin üstünde yavaşça "nefes alan" bir ışık.
// Salondaki tıklanabilir alanlarla aynı "hotspot" görünümünü (hover etiketi) kullanır.
function createObject(title, box, href) {
  const link = document.createElement('a');
  link.className = 'hotspot shelf-object';
  link.href = href;
  link.setAttribute('aria-label', t('shelf.openWithObject', { section: title, object: t(`object.${box.name}`) }));
  setBox(link, box);
  link.append(createLabel(t('shelf.open', { section: title })));
  return link;
}

// Merdiven: görseldeki merdivenin üst yarısı bir üst kata, alt yarısı bir alt kata götürür.
// Merdiven görselde eğik durduğu için (üst ucu daha solda) iki yarının alanı ayrı tanımlıdır;
// böylece etiketler merdivenin her iki yarısında da ortada durur.
// En üst katta "yukarı", en alt katta "aşağı" alanı hiç oluşturulmaz (pasif).
function createLadder(index, ladder) {
  const parts = [
    { direction: 'up', target: floors[index + 1], box: ladder.up, labelKey: 'shelf.up', arrow: '↑' },
    { direction: 'down', target: floors[index - 1], box: ladder.down, labelKey: 'shelf.down', arrow: '↓' },
  ];
  return parts.filter((part) => part.target).map((part) => {
    const link = document.createElement('a');
    link.className = 'hotspot shelf-ladder';
    link.href = `#/raf/${part.target.id}`;
    link.dataset.direction = part.direction;
    link.setAttribute('aria-label', t(part.labelKey, { section: part.target.title }));
    setBox(link, part.box);
    link.append(createLadderCue(part.direction), createLabel(`${part.arrow} ${part.target.title}`));
    return link;
  });
}

// Fener kat seçicisi: soldaki duvar fenerinin üstünde bir düğme ve yanında açılan kat listesi.
//   - Fareyle üzerine gelince açılır (CSS :hover), uzaklaşınca kapanır.
//   - Tıklayınca / dokununca / Enter ile "sabitlenir" (is-open); dışarı tıklayınca, Esc ile ya da
//     bir kat seçince kapanır.
//   - Liste rafların sırasıyla aynı: en üst kat en üstte. Bulunulan kat işaretlidir.
function createLantern(index, box, device) {
  const lantern = document.createElement('div');
  lantern.className = 'lantern';
  setBox(lantern, box);

  const menuId = `lantern-menu-${floors[index].id}-${device}`;
  const button = document.createElement('button');
  button.type = 'button';
  // shelf-object: raftaki parlayan nesnelerle aynı "nefes alan" parıltı (fener zaten bir ışık).
  button.className = 'hotspot shelf-object lantern-button';
  button.setAttribute('aria-label', t('shelf.lantern'));
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', menuId);
  // Görünür etiket yok: fenerin parıltısı ve açılan liste yeterli. Ekran okuyucu aria-label'ı okur.

  const menu = document.createElement('nav');
  menu.className = 'lantern-menu';
  menu.id = menuId;
  menu.setAttribute('aria-label', t('shelf.floors'));
  const list = document.createElement('ol');
  for (let i = floors.length - 1; i >= 0; i--) {
    const section = floors[i];
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = `#/raf/${section.id}`;
    link.innerHTML = `<span class="lantern-floor" aria-hidden="true">${i + 1}</span>`;
    link.append(section.title);
    if (i === index) link.setAttribute('aria-current', 'page');
    link.addEventListener('click', () => setLanternOpen(lantern, false));
    item.append(link);
    list.append(item);
  }
  menu.append(list);
  lantern.append(button, menu);

  button.addEventListener('click', (event) => {
    const open = !lantern.classList.contains('is-open');
    setLanternOpen(lantern, open);
    // Fenere tekrar tıklayıp kapatınca fare hâlâ üstünde: hover listeyi hemen yeniden açmasın.
    // is-dismissed fare fenerden ayrılınca kalkar; sonraki hover yine açar.
    lantern.classList.toggle('is-dismissed', !open);
    if (!open) {
      lantern.addEventListener('mouseleave', () => lantern.classList.remove('is-dismissed'), { once: true });
    }
    // Klavyeyle açıldıysa (Enter/Space → event.detail 0) odak listedeki bulunulan kata gider.
    if (open && event.detail === 0) {
      menu.querySelector('[aria-current]')?.focus();
    }
  });

  // Liste içinde ↑ ↓ ile gezinme, Esc ile kapatma. stopPropagation: aynı tuşlar listede
  // değilken kat değiştiriyor; burada yalnızca liste içinde dolaşsın.
  lantern.addEventListener('keydown', (event) => {
    const links = [...menu.querySelectorAll('a')];
    const current = links.indexOf(document.activeElement);
    if (event.key === 'Escape' && lantern.classList.contains('is-open')) {
      event.stopPropagation();
      setLanternOpen(lantern, false);
      button.focus();
    } else if (current !== -1 && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      event.stopPropagation();
      const next = event.key === 'ArrowDown' ? current + 1 : current - 1;
      links[(next + links.length) % links.length].focus();
    }
  });
  return lantern;
}

function setLanternOpen(lantern, open) {
  lantern.classList.toggle('is-open', open);
  lantern.querySelector('.lantern-button').setAttribute('aria-expanded', String(open));
}

// Merdivendeki kalıcı yön oku (⌃ / ⌄): merdivenin tıklanabilir olduğunu üstüne gelmeden
// belli eder. Çizgiyle çizilir (SVG), böylece tam ortalanır. Nesnedeki ışıkla aynı ritimde
// nefes alır; üstüne gelince yerini metin etiketine bırakır.
function createLadderCue(direction) {
  const cue = document.createElement('span');
  cue.className = 'shelf-ladder-cue';
  cue.setAttribute('aria-hidden', 'true');
  const path = direction === 'up' ? 'M3 11 8 5 13 11' : 'M3 5 8 11 13 5';
  // İki çizgi: arkada koyu ve kalın (kenar), önde altın.
  cue.innerHTML = `<svg viewBox="0 0 16 16"><path class="cue-shade" d="${path}"/><path d="${path}"/></svg>`;
  return cue;
}

// Üzerine gelince görünen küçük etiket (ekran okuyucu aria-label'ı okuduğu için gizli).
function createLabel(text) {
  const label = document.createElement('span');
  label.className = 'hotspot-label';
  label.textContent = text;
  label.setAttribute('aria-hidden', 'true');
  return label;
}

// Konum ve boyutu yüzde olarak CSS değişkenlerine yazar (hesabı CSS yapar).
function setBox(node, box) {
  node.style.setProperty('--x', box.x);
  node.style.setProperty('--y', box.y);
  node.style.setProperty('--w', box.w);
  node.style.setProperty('--h', box.h);
}

// Komşu katların görsellerini önceden indir: kayarken yeni kat boş görünmesin.
function preloadNeighbours(index, hotspots) {
  for (const neighbour of [floors[index + 1], floors[index - 1]]) {
    if (neighbour) {
      const folder = window.matchMedia('(orientation: portrait)').matches ? 'mobile' : 'desktop';
      new Image().src = `assets/img/${folder}/${hotspots.shelf[neighbour.floor].image}`;
    }
  }
}

// Bir kat yukarı (+1) ya da aşağı (−1). Geçiş sürerken ya da hemen ardından gelen
// istekler yok sayılır; böylece tek hareket tek kat olur.
function moveFloor(step) {
  const target = floors[currentIndex + step];
  if (!target || performance.now() < lockedUntil) return;
  window.location.hash = `#/raf/${target.id}`;
}

// Fare tekerleği, ok tuşları ve dokunmatik kaydırma. Bir kez kurulur; yalnızca raf sahnesi
// açıkken çalışır.
function setupInputs(element) {
  // İçindekiler kartı rafın üstünde açıkken (inert) raf tuş ve tekerleği dinlemez.
  const isActive = () => element.classList.contains('is-active') && !element.inert;

  // Tekerlek / touchpad: bir "hareket" birçok küçük olaydan oluşur (özellikle touchpad'de,
  // parmak kalktıktan sonra da devam eder). Olaylar 200 ms kesilene kadar hepsi tek hareket
  // sayılır ve en fazla bir kez kat değiştirir.
  let wheelSum = 0;
  let wheelUsed = false;
  let wheelTimer = null;
  element.addEventListener('wheel', (event) => {
    if (!isActive()) return;
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => { wheelSum = 0; wheelUsed = false; }, 200);
    if (wheelUsed) return;
    wheelSum += event.deltaY;
    if (Math.abs(wheelSum) >= 40) {
      wheelUsed = true;
      // Tekerleği aşağı çevirmek (deltaY > 0) → alt kat; yukarı → üst kat.
      moveFloor(wheelSum > 0 ? -1 : 1);
    }
  }, { passive: true });

  // Fener listesi sabitlenmişse (is-open), dışarıya tıklanınca kapanır.
  document.addEventListener('click', (event) => {
    if (event.target.closest('.lantern')) return;
    element.querySelectorAll('.lantern.is-open').forEach((lantern) => setLanternOpen(lantern, false));
  });

  // Ok tuşları: ↑ üst kat, ↓ alt kat.
  document.addEventListener('keydown', (event) => {
    if (!isActive()) return;
    if (event.key === 'ArrowUp') { event.preventDefault(); moveFloor(1); }
    if (event.key === 'ArrowDown') { event.preventDefault(); moveFloor(-1); }
  });

  // Dokunmatik: parmağı yukarı kaydırmak (içerik yukarı gider) → alt kat;
  // aşağı kaydırmak → üst kat. Yatay hareketler ve kısa dokunuşlar yok sayılır.
  let touchStart = null;
  element.addEventListener('touchstart', (event) => {
    const touch = event.touches[0];
    touchStart = { x: touch.clientX, y: touch.clientY };
  }, { passive: true });
  element.addEventListener('touchend', (event) => {
    if (!touchStart || !isActive()) return;
    const touch = event.changedTouches[0];
    const dy = touchStart.y - touch.clientY;
    const dx = touchStart.x - touch.clientX;
    touchStart = null;
    if (Math.abs(dy) > 50 && Math.abs(dy) > Math.abs(dx)) {
      moveFloor(dy > 0 ? -1 : 1);
    }
  }, { passive: true });
}

// Rafa ilk girişte bir kez gösterilen ipucu: merdiveni ve diğer gezinme yollarını anlatır.
// Fareli cihazda tekerlek ve ok tuşlarından, dokunmatikte kaydırmadan söz eder.
// Kat katmanlarının dışında durur, böylece kat değişse de kaymaz.
function createHint() {
  const hasMouse = window.matchMedia('(hover: hover)').matches;
  const hint = document.createElement('p');
  hint.className = 'shelf-hint';
  const title = document.createElement('strong');
  title.textContent = t('shelf.hint.title');
  const detail = document.createElement('span');
  detail.textContent = t(hasMouse ? 'shelf.hint.mouse' : 'shelf.hint.touch');
  hint.append(title, detail);
  // Kaybolunca tamamen kaldır (yoksa sahne yeniden görününce animasyon baştan oynar).
  hint.addEventListener('animationend', (event) => {
    if (event.animationName === 'hint-out') hint.remove();
  });
  return hint;
}

// İpucu levhası ve fener tanıtımı oturum başına bir kez. sessionStorage kullanılamazsa
// yine de gösterilir.
function shouldShowOnce(key) {
  try {
    if (sessionStorage.getItem(key)) return false;
    sessionStorage.setItem(key, 'true');
  } catch {
    // depolama kullanılamıyor; sorun değil
  }
  return true;
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
