// Salon sahnesi: tam ekran salon görseli ve üzerine yüzde koordinatla yerleşen tıklanabilir alanlar.
import { t } from '../i18n.js';
import { createAvatar, layoutAvatar, loadAvatarImage, startAvatarCycle, stopAvatarCycle } from './salon-avatar.js';
import { whenImageReady } from '../image-ready.js';

// Info levhası oturum başına bir kez gösterilir; bu anahtar "gösterildi" bilgisini tutar.
const HINT_SEEN_KEY = 'salonInfoSeen';

export function renderSalon(element, { route, content, hotspots, wasActive }) {
  // Salona her dönüşte (ör. raftan geri tuşuyla) yakınlaşmış hâlden çıkıp normale dön.
  element.classList.remove('is-zooming');

  // Menü kapandı (salon zaten açıktı ve odak menüdeydi): odak menüyü açan "Masaya otur"a döner,
  // klavye kullanıcısı kaldığı yerden devam eder. Menü sahnesi henüz gizlenmediği için odak
  // hâlâ onun içinde görünür.
  if (wasActive && document.activeElement?.closest('[data-scene="menu"]')) {
    const desk = [...element.querySelectorAll('.hotspot[data-action="menu"]')]
      .find((link) => link.getClientRects().length);
    desk?.focus({ preventScroll: true });
  }

  // Avatar yalnızca salon tek başına açıkken gelir; masa menüsü açılınca hemen çekilir.
  if (route.scene === 'salon') {
    startAvatarCycle(element);
  } else {
    stopAvatarCycle(element);
  }

  // Salon yalnızca bir kez kurulur. Masa menüsü açılıp kapanırken salon da görünür kaldığı için
  // bu fonksiyon tekrar çağrılır; her seferinde baştan çizmek gereksiz olurdu.
  if (element.dataset.ready) return;
  element.dataset.ready = 'true';

  // Her "action" bir adrese karşılık gelir. Raflar en alttaki kattan (en küçük floor) başlar.
  const firstSection = [...content.sections].sort((a, b) => a.floor - b.floor)[0];
  const targets = {
    menu: '#/menu',
    shelves: `#/raf/${firstSection.id}`,
  };

  // Görseli ve tıklanabilir alanları aynı "frame" içine koyuyoruz. Frame görselin oranını
  // koruduğu için yüzde koordinatlar her ekran boyutunda görselin aynı noktasına denk gelir.
  const frame = document.createElement('div');
  frame.className = 'scene-frame';
  frame.innerHTML = `
    <picture>
      <!-- Dikey ekranda mobil görsel, aksi hâlde masaüstü görseli seçilir. -->
      <source media="(orientation: portrait)" srcset="assets/img/mobile/salon.webp">
      <img class="scene-image" src="assets/img/desktop/salon.webp" alt="">
    </picture>
  `;
  frame.querySelector('.scene-image').alt = t('salon.alt');
  frame.append(
    createHotspotLayer(hotspots.salon.desktop, 'desktop', targets, element),
    createHotspotLayer(hotspots.salon.mobile, 'mobile', targets, element),
  );
  element.append(frame);
  element.append(createIntro(content.site));
  const avatar = createAvatar();
  element.append(avatar);
  // Avatar görseli, salon görseli (ilk ekranın asıl görseli) indikten sonra istenir.
  whenImageReady(frame.querySelector('.scene-image')).then(() => loadAvatarImage(avatar));
  if (shouldShowHint()) element.append(createInfo(element));

  // Ekran boyutu ya da yönü değişince avatar yeniden ismin üstüne hizalansın.
  window.addEventListener('resize', () => layoutAvatar(element, element.querySelector('.salon-avatar')));
}

// Sol alttaki karşılama bloğu: ad, unvan ve konum / uygunluk satırı.
// Metinler içerik dosyasından (data/content.<dil>.json) gelir; değiştirmek için koda dokunmak gerekmez.
function createIntro(site) {
  const intro = document.createElement('header');
  intro.className = 'salon-intro';

  // İsim sohbet sahnesine götüren bir bağlantı. Avatar ara sıra gelip gittiği için sohbete
  // her zaman ulaşılabilen (klavye ve ekran okuyucu dahil) yol budur.
  const name = document.createElement('h1');
  name.className = 'salon-name';
  const link = document.createElement('a');
  link.className = 'salon-name-link';
  link.href = '#/sohbet';
  link.textContent = site.name;
  link.setAttribute('aria-label', t('salon.nameLink', { name: site.name }));
  name.append(link);

  const tagline = document.createElement('p');
  tagline.className = 'salon-tagline';
  tagline.textContent = site.tagline;

  intro.append(name, tagline);

  // Konum ve uygunluk ("İzmir · İstanbul · … · Hemen başlayabilir"): işe alımcının ilk
  // baktığı bilgi; küçük ve soluk, unvanın altında. İçerikte yoksa satır hiç eklenmez.
  if (site.status) {
    const status = document.createElement('p');
    status.className = 'salon-status';
    // Dar ekranda satır yalnızca "·" ayraçlarında kırılsın ("Hemen / başlayabilir" bölünmesin):
    // her parça ayrı, kendi içinde kırılmayan bir span.
    site.status.split('·').map((part) => part.trim()).filter(Boolean).forEach((part, index) => {
      if (index > 0) status.append(' · ');
      const item = document.createElement('span');
      item.className = 'salon-status-item';
      item.textContent = part;
      status.append(item);
    });
    intro.append(status);
  }
  return intro;
}

// Alttaki info levhası: iki gezinme yolunu ve farklarını anlatır. Salon sitenin giriş
// kapısı olduğu için kendiliğinden kaybolmaz; kullanıcı bir alana (masa ya da raflar)
// tıklayınca solup kaldırılır. Oturum başına bir kez gösterilir.
function createInfo(scene) {
  const info = document.createElement('div');
  info.className = 'salon-info';
  for (const [title, text] of [
    [t('salon.info.desk'), t('salon.info.deskText')],
    [t('salon.info.shelves'), t('salon.info.shelvesText')],
  ]) {
    const line = document.createElement('p');
    const strong = document.createElement('strong');
    strong.textContent = title;
    line.append(strong, ` ${text}`);
    info.append(line);
  }

  const dismiss = (event) => {
    if (!event.target.closest('.hotspot')) return;
    scene.removeEventListener('click', dismiss);
    info.classList.add('is-hiding');
    info.addEventListener('animationend', (endEvent) => {
      if (endEvent.animationName === 'hint-out') info.remove();
    });
  };
  scene.addEventListener('click', dismiss);
  return info;
}

// Masaüstü ve mobil için ayrı bir katman oluşturur. Hangisinin görüneceğine CSS karar verir
// (ekran yönüne göre), böylece ekran döndürülünce JS'e gerek kalmadan doğru alanlar görünür.
function createHotspotLayer(items, device, targets, scene) {
  const layer = document.createElement('div');
  layer.className = `hotspots hotspots--${device}`;

  const seenActions = new Set();
  for (const item of items) {
    // Gerçek bir <a>: klavyeyle Tab ile ulaşılır, Enter ile açılır, ekran okuyucu okur.
    const link = document.createElement('a');
    link.className = 'hotspot';
    link.dataset.action = item.action;
    link.href = targets[item.action];
    // Etiket ve açıklama eyleme göre dil dosyasından gelir (salon.menu, salon.shelves.detail…).
    const labelText = t(`salon.${item.action}`);
    const detailText = t(`salon.${item.action}.detail`);
    link.setAttribute('aria-label', `${labelText} (${detailText})`);
    // Aynı yere giden ikinci alan (ör. sağ galerideki raflar) fareyle tıklanabilir kalır ama
    // klavye ve ekran okuyucu onu atlar: aynı bağlantı iki kez okunmasın.
    if (seenActions.has(item.action)) {
      link.tabIndex = -1;
      link.setAttribute('aria-hidden', 'true');
    }
    seenActions.add(item.action);
    // Konum ve boyut CSS değişkenleri olarak verilir; hesaplamayı CSS yapar.
    link.style.setProperty('--x', item.x);
    link.style.setProperty('--y', item.y);
    link.style.setProperty('--w', item.w);
    link.style.setProperty('--h', item.h);

    // Kalıcı ışık noktası: alanın tıklanabilir olduğunu üstüne gelmeden belli eder.
    // Yeri hotspots.json'da görsele göre verilir; burada alanın içine göre yüzdeye çevrilir.
    if (item.cue) {
      const cue = document.createElement('span');
      cue.className = 'hotspot-cue';
      cue.setAttribute('aria-hidden', 'true');
      cue.style.left = `${((item.cue.x - item.x) / item.w) * 100}%`;
      cue.style.top = `${((item.cue.y - item.y) / item.h) * 100}%`;
      link.append(cue);
    }

    const label = document.createElement('span');
    label.className = 'hotspot-label';
    // Etiket iki satır: ne yapılacağı ve altında küçük bir açıklama (ör. "hızlı bakış").
    label.textContent = labelText;
    const detail = document.createElement('small');
    detail.textContent = detailText;
    label.append(detail);
    label.setAttribute('aria-hidden', 'true'); // aria-label zaten okunuyor, iki kez okunmasın
    link.append(label);

    // Raflar: hemen geçmek yerine önce tıklanan noktaya doğru yakınlaş.
    if (item.action === 'shelves') {
      link.addEventListener('click', (event) => zoomIntoShelves(event, link, scene));
    }

    layer.append(link);
  }
  return layer;
}

// Raflara yakınlaşma: salon görseli tıklanan noktayı merkez alarak büyür, bulanıklaşır ve
// kararır (animasyon CSS'te). Animasyon bitince raf sahnesinin adresine geçilir.
function zoomIntoShelves(event, link, scene) {
  // Hareket azaltma açıksa animasyon yok: link normal çalışır, doğrudan rafa geçilir.
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  event.preventDefault();
  if (scene.classList.contains('is-zooming')) return; // çift tıklamada iki kez başlamasın

  // Yakınlaşmanın merkezi:
  //   - fare / dokunma: tıklanan nokta (event.detail > 0 → gerçek bir tıklama)
  //   - klavye (Enter): tıklanan nokta yok, alanın ortası
  let x;
  let y;
  if (event.detail > 0) {
    x = event.clientX;
    y = event.clientY;
  } else {
    const box = link.getBoundingClientRect();
    x = box.left + box.width / 2;
    y = box.top + box.height / 2;
  }

  // transform-origin, çerçevenin sol üst köşesine göre verilir. Ölçek bu noktadan uygulandığı
  // için tıklanan nokta ekranda yerinde kalır, çevresi "üstümüze gelir".
  const frame = scene.querySelector('.scene-frame');
  const frameBox = frame.getBoundingClientRect();
  frame.style.transformOrigin = `${x - frameBox.left}px ${y - frameBox.top}px`;

  // animationend, çerçevenin içindeki başka animasyonlardan da "kabarcık" gibi gelebilir;
  // yalnızca yakınlaşma animasyonu bitince geçiş yap.
  const onZoomEnd = (endEvent) => {
    if (endEvent.animationName !== 'salon-zoom') return;
    frame.removeEventListener('animationend', onZoomEnd);
    window.location.hash = link.getAttribute('href');
  };
  frame.addEventListener('animationend', onZoomEnd);
  scene.classList.add('is-zooming');
}

// İpucu oturum başına bir kez gösterilir. sessionStorage gizli pencerede hata verebilir,
// o durumda ipucunu yine de gösteririz.
function shouldShowHint() {
  try {
    if (sessionStorage.getItem(HINT_SEEN_KEY)) return false;
    sessionStorage.setItem(HINT_SEEN_KEY, 'true');
  } catch {
    // depolama kullanılamıyor; sorun değil
  }
  return true;
}
