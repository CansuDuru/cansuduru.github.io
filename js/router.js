// Hash router: adresteki "#/..." kısmını okuyup hangi sahnenin gösterileceğini söyler.
// Neden hash? Sunucu ayarı gerektirmez (GitHub Pages'te de çalışır), tarayıcının
// geri/ileri tuşları kendiliğinden çalışır ve her sahnenin paylaşılabilir bir linki olur.

const DEFAULT_HASH = '#/salon';
const RETURN_HASH_KEY = 'returnHash';

// Parşömen kapanınca kullanıcının geldiği yere (menü ya da raftaki kat) dönmesi için
// parşömen dışındaki son adresi hatırlarız. sessionStorage sayesinde sayfa yenilense de kalır.
// Güvenlik: depodan okunan değer yalnızca site içi bir sahne adresiyse (#/...) kullanılır.
const SAFE_HASH = /^#\/[\w\-/]*$/;

let returnHash = DEFAULT_HASH;
try {
  const saved = sessionStorage.getItem(RETURN_HASH_KEY);
  if (saved && SAFE_HASH.test(saved)) returnHash = saved;
} catch {
  // depolama kullanılamıyor (ör. gizli pencere); bellekteki değerle devam ederiz
}

export function getReturnHash() {
  return returnHash;
}

function rememberReturnHash(hash) {
  if (!SAFE_HASH.test(hash)) return;
  returnHash = hash;
  try {
    sessionStorage.setItem(RETURN_HASH_KEY, hash);
  } catch {
    // önemli değil
  }
}

// "#/parsomen/projeler/2" → { scene: 'parchment', sectionId: 'projeler', pageIndex: 2 }
// Tanınmayan bir adres gelirse null döner.
export function parseHash(hash) {
  // Baştaki "#/" kısmını at, kalan parçaları "/" ile ayır, boş parçaları temizle.
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const [name, ...params] = parts;

  if (name === 'salon' && params.length === 0) {
    return { scene: 'salon' };
  }
  if (name === 'menu' && params.length === 0) {
    return { scene: 'menu' };
  }
  if (name === 'raf' && params.length === 1) {
    return { scene: 'shelf', sectionId: params[0] };
  }
  // Sohbet: avatar ve "bana soru sor" paneli.
  if (name === 'sohbet' && params.length === 0) {
    return { scene: 'chat' };
  }
  // CV (klasik görünüm): tüm bölümlerin özeti, parşömen görünümünde tek sayfa.
  if (name === 'cv' && params.length === 0) {
    return { scene: 'parchment', cv: true };
  }
  if (name === 'parsomen' && params.length === 2) {
    // Sayfa numarası 0, 1, 2... gibi negatif olmayan bir tam sayı olmalı.
    if (!/^\d+$/.test(params[1])) return null;
    return { scene: 'parchment', sectionId: params[0], pageIndex: Number(params[1]) };
  }
  return null;
}

// Router'ı başlatır.
// - isValidSection(id): bölüm içerik dosyasında (data/content.<dil>.json) var mı? (yoksa salona yönlendiririz)
// - onRoute(route): geçerli bir rota bulunduğunda çağrılır; sahneyi göstermek main.js'in işi.
export function startRouter({ isValidSection, onRoute }) {
  function handleChange() {
    const route = parseHash(window.location.hash);
    const sectionMissing = route?.sectionId !== undefined && !isValidSection(route.sectionId);

    if (!route || sectionMissing) {
      // replace: hatalı adresi geçmişe yazmaz, böylece "geri" tuşu kullanıcıyı
      // tekrar hatalı adrese (ve sonsuz yönlendirmeye) götürmez.
      // Hash değişince "hashchange" yeniden tetiklenir ve salon gösterilir.
      window.location.replace(DEFAULT_HASH);
      return;
    }
    if (route.scene !== 'parchment') {
      rememberReturnHash(window.location.hash);
    }
    onRoute(route);
  }

  // Link tıklaması, geri/ileri tuşu veya adres çubuğuna elle yazma: hepsi bu olayı tetikler.
  window.addEventListener('hashchange', handleChange);
  // Sayfa ilk açıldığında da mevcut adresi işle (paylaşılan bir linkle gelinmiş olabilir).
  handleChange();
}
