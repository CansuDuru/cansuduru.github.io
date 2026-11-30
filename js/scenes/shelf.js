// Raf sahnesi: bir bölümün katı. Kat görseli tam ekran; üzerinde altın harfli bölüm başlığı,
// yavaşça parlayan bir nesne ve görseldeki merdiven var.
//   - Başlığa ya da nesneye tıklanınca → o bölümün parşömeni
//   - Merdivenin üst yarısı → bir üst kat, alt yarısı → bir alt kat
//   - Fare tekerleği, ↑ ↓ tuşları ve (mobilde) yukarı/aşağı kaydırma da kat değiştirir
//
// Kat değişiminde görsel dikey kayar: eski kat bir yöne çıkarken yenisi öbür yönden girer.
// Her kat kendi "sahne katmanında" (.shelf-stage) durur; geçiş sırasında ikisi birlikte görünür.
//
// Görsel ve koordinatlar data/hotspots.json → "shelf" → kat numarası altında tutulur.
// Şimdilik yalnızca masaüstü koordinatları var (mobil, yol haritasının 10. adımında).

const SLIDE_MS = 700; // bir kat geçişinin süresi
const EXTRA_MS_PER_FLOOR = 150; // birden fazla kat atlanırsa (8. adım, fener) her ek kat için
const AFTER_SLIDE_PAUSE_MS = 250; // geçiş bitince kısa bir bekleme: art arda kat atlamasın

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
  }

  // "← Salona dön" bir kez oluşturulur, katlar değişse de yerinde kalır.
  let back = element.querySelector('.shelf-back');
  if (!back) {
    back = document.createElement('a');
    back.className = 'shelf-back';
    back.href = '#/salon';
    back.textContent = '← Salona dön';
    element.replaceChildren(back);
    if (shouldShowHint()) element.append(createHint());
  }

  // Klavyeyle merdiven kullanılıyorsa, yeni katta odağı yine merdivene vereceğiz.
  const focusedDirection = document.activeElement?.dataset?.direction;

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

  element.insertBefore(stage, back);

  if (focusedDirection) {
    const ladder = stage.querySelector(`.shelf-ladder[data-direction="${focusedDirection}"]`)
      || stage.querySelector('.shelf-ladder');
    ladder?.focus({ preventScroll: true });
  }

  preloadNeighbours(index, hotspots);
}

// Bir katın sahne katmanı: görsel + başlık + parlayan nesne + merdiven.
function buildStage(index, hotspots) {
  const section = floors[index];
  const floor = hotspots.shelf[section.floor];
  const box = floor.desktop;
  const parchmentHash = `#/parsomen/${section.id}/0`;

  const stage = document.createElement('div');
  stage.className = 'shelf-stage';

  // scene-frame--desktop: mobil görsel/koordinat gelene kadar dikey ekranda da masaüstü
  // görselinin oranını ve koordinatlarını kullan (görsel bozulmasın, alanlar kaymasın).
  // Görsel süs; asıl bilgi başlıkta. Bu yüzden alt metni boş, ekran okuyucu atlar.
  const frame = document.createElement('div');
  frame.className = 'scene-frame scene-frame--desktop';
  frame.innerHTML = `
    <picture>
      <img class="scene-image" src="assets/img/desktop/${floor.image}" alt="">
    </picture>
  `;

  const layer = document.createElement('div');
  layer.className = 'hotspots hotspots--desktop';
  layer.append(
    createTitle(section.title, box.title, parchmentHash),
    createObject(section.title, box.object, parchmentHash),
    ...createLadder(index, box.ladder),
  );
  frame.append(layer);
  stage.append(frame);
  return stage;
}

// Altın harfli başlık: fener hizasındaki 2. raftaki boş alanda, tıklanabilir.
function createTitle(title, box, href) {
  const link = document.createElement('a');
  link.className = 'shelf-title';
  link.href = href;
  link.setAttribute('aria-label', `${title} bölümünü aç`);
  setBox(link, box);

  const text = document.createElement('span');
  text.className = 'shelf-title-text';
  text.textContent = title;
  text.setAttribute('aria-hidden', 'true'); // aria-label zaten okunuyor
  link.append(text);
  return link;
}

// Parıldayan nesne: görseldeki nesnenin üstünde yavaşça "nefes alan" bir ışık.
// Salondaki tıklanabilir alanlarla aynı "hotspot" görünümünü (hover etiketi) kullanır.
function createObject(title, box, href) {
  const link = document.createElement('a');
  link.className = 'hotspot shelf-object';
  link.href = href;
  link.setAttribute('aria-label', `${title} bölümünü aç (${box.name})`);
  setBox(link, box);
  link.append(createLabel(`${title} bölümünü aç`));
  return link;
}

// Merdiven: görseldeki merdivenin üst yarısı bir üst kata, alt yarısı bir alt kata götürür.
// Merdiven görselde eğik durduğu için (üst ucu daha solda) iki yarının alanı ayrı tanımlıdır;
// böylece etiketler merdivenin her iki yarısında da ortada durur.
// En üst katta "yukarı", en alt katta "aşağı" alanı hiç oluşturulmaz (pasif).
function createLadder(index, ladder) {
  const parts = [
    { direction: 'up', target: floors[index + 1], box: ladder.up, verb: 'Üst kata çık', arrow: '↑' },
    { direction: 'down', target: floors[index - 1], box: ladder.down, verb: 'Alt kata in', arrow: '↓' },
  ];
  return parts.filter((part) => part.target).map((part) => {
    const link = document.createElement('a');
    link.className = 'hotspot shelf-ladder';
    link.href = `#/raf/${part.target.id}`;
    link.dataset.direction = part.direction;
    link.setAttribute('aria-label', `${part.verb}: ${part.target.title}`);
    setBox(link, part.box);
    link.append(createLadderCue(part.direction), createLabel(`${part.arrow} ${part.target.title}`));
    return link;
  });
}

// Merdivendeki kalıcı yön oku (⌃ / ⌄): merdivenin tıklanabilir olduğunu üstüne gelmeden
// belli eder. Çizgiyle çizilir (SVG), böylece tam ortalanır. Nesnedeki ışıkla aynı ritimde
// nefes alır; üstüne gelince yerini metin etiketine bırakır.
function createLadderCue(direction) {
  const cue = document.createElement('span');
  cue.className = 'shelf-ladder-cue';
  cue.setAttribute('aria-hidden', 'true');
  const path = direction === 'up' ? 'M3 11 8 5 13 11' : 'M3 5 8 11 13 5';
  cue.innerHTML = `<svg viewBox="0 0 16 16"><path d="${path}"/></svg>`;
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
      new Image().src = `assets/img/desktop/${hotspots.shelf[neighbour.floor].image}`;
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
  const isActive = () => element.classList.contains('is-active');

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
  hint.innerHTML = '<strong>Merdivenle katlar arasında gezinin</strong>';
  const detail = document.createElement('span');
  detail.textContent = hasMouse
    ? 'Fare tekerleği ve ↑ ↓ tuşları da çalışır · Bölümü açmak için başlığa tıklayın'
    : 'Yukarı-aşağı kaydırarak da gezebilirsiniz · Bölümü açmak için başlığa dokunun';
  hint.append(detail);
  // Kaybolunca tamamen kaldır (yoksa sahne yeniden görününce animasyon baştan oynar).
  hint.addEventListener('animationend', (event) => {
    if (event.animationName === 'hint-out') hint.remove();
  });
  return hint;
}

// İpucu oturum başına bir kez. sessionStorage kullanılamazsa yine de gösterilir.
function shouldShowHint() {
  try {
    if (sessionStorage.getItem('shelfHintSeen')) return false;
    sessionStorage.setItem('shelfHintSeen', 'true');
  } catch {
    // depolama kullanılamıyor; sorun değil
  }
  return true;
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
