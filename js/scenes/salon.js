// Salon sahnesi: tam ekran salon görseli ve üzerine yüzde koordinatla yerleşen tıklanabilir alanlar.

const HINT_SEEN_KEY = 'salonHintSeen';

export function renderSalon(element, { content, hotspots }) {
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
      <source media="(orientation: portrait)" srcset="assets/img/mobile/salon.jpg">
      <img class="scene-image" src="assets/img/desktop/salon.jpg"
           alt="Ahşap raflarla dolu büyük kütüphane salonu; sağda yeşil lambalı bir çalışma masası">
    </picture>
  `;
  frame.append(
    createHotspotLayer(hotspots.salon.desktop, 'desktop', targets),
    createHotspotLayer(hotspots.salon.mobile, 'mobile', targets),
  );
  element.append(frame);
  element.append(createIntro(content.site));
}

// Sol alttaki karşılama bloğu: ad, unvan ve (ilk girişte) ipucu.
// Metinler content.json'dan gelir; değiştirmek için koda dokunmak gerekmez.
function createIntro(site) {
  const intro = document.createElement('header');
  intro.className = 'salon-intro';

  const name = document.createElement('h1');
  name.className = 'salon-name';
  name.textContent = site.name;

  const tagline = document.createElement('p');
  tagline.className = 'salon-tagline';
  tagline.textContent = site.tagline;

  intro.append(name, tagline);

  if (shouldShowHint()) {
    const hint = document.createElement('p');
    hint.className = 'salon-hint';
    hint.textContent = 'Masaya oturun ya da raflara yaklaşın.';
    intro.append(hint);
  }
  return intro;
}

// Masaüstü ve mobil için ayrı bir katman oluşturur. Hangisinin görüneceğine CSS karar verir
// (ekran yönüne göre), böylece ekran döndürülünce JS'e gerek kalmadan doğru alanlar görünür.
function createHotspotLayer(items, device, targets) {
  const layer = document.createElement('div');
  layer.className = `hotspots hotspots--${device}`;

  for (const item of items) {
    // Gerçek bir <a>: klavyeyle Tab ile ulaşılır, Enter ile açılır, ekran okuyucu okur.
    const link = document.createElement('a');
    link.className = 'hotspot';
    link.href = targets[item.action];
    link.setAttribute('aria-label', item.label);
    // Konum ve boyut CSS değişkenleri olarak verilir; hesaplamayı CSS yapar.
    link.style.setProperty('--x', item.x);
    link.style.setProperty('--y', item.y);
    link.style.setProperty('--w', item.w);
    link.style.setProperty('--h', item.h);

    const label = document.createElement('span');
    label.className = 'hotspot-label';
    label.textContent = item.label;
    label.setAttribute('aria-hidden', 'true'); // aria-label zaten okunuyor, iki kez okunmasın
    link.append(label);

    layer.append(link);
  }
  return layer;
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
